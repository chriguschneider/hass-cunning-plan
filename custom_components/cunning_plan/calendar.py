"""Calendar entities, one per ``calendar`` subentry (ADR-0002, ADR-0003)."""

from __future__ import annotations

import logging
from collections.abc import Callable, Mapping
from datetime import date, datetime, timedelta, tzinfo
from typing import Any

from homeassistant.components.calendar import (
    EVENT_END,
    EVENT_RRULE,
    EVENT_START,
    EVENT_SUMMARY,
    CalendarEntity,
    CalendarEntityFeature,
    CalendarEventStatus,
)
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util
from ical.calendar import Calendar
from ical.event import Event
from ical.exceptions import CalendarParseError
from ical.store import EventStore, EventStoreError
from ical.timeline import Timeline, materialize_timeline
from ical.types import Range, Recur, RecurrenceId

from . import CunningPlanConfigEntry
from .const import (
    ATTR_REVISION,
    CONF_DEFAULT_TYPE,
    CONF_NAME,
    CONF_TYPES,
    DATA_ENTITIES,
    DOMAIN,
    SUBENTRY_CALENDAR,
    signal_calendar_changed,
    signal_progress_changed,
)
from .lifecycle import Change, ProgressChange, as_datetime
from .model import (
    PROGRESS_PLANNED,
    Metadata,
    TypedEvent,
    find_metadata_property,
    read_metadata,
    replace_metadata,
)
from .model import typed_event as build_typed_event
from .series import (
    UnreadableSeriesMetadataError,
    delete_series_range,
    edit_series,
    is_series_edit,
)
from .store import CalendarFileError, CalendarStore, calendar_path

_LOGGER = logging.getLogger(__name__)

# Same bounded look-ahead as core's local_calendar: the state is computed
# from a materialized timeline without walking recurrence rules on the loop.
MAX_LOOKAHEAD_EVENTS = 20
MAX_LOOKAHEAD_TIME = timedelta(days=365)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: CunningPlanConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Add one entity per calendar subentry."""
    for subentry in entry.subentries.values():
        if subentry.subentry_type != SUBENTRY_CALENDAR:
            continue
        store = CalendarStore(hass, calendar_path(hass, subentry.subentry_id))
        try:
            await store.async_load()
        except CalendarFileError as err:
            # Only this calendar becomes unavailable; its file stays as it is.
            _LOGGER.error("Calendar %s is unavailable: %s", subentry.title, err)
        async_add_entities(
            [CunningPlanEntity(entry, subentry, store)],
            update_before_add=True,
            config_subentry_id=subentry.subentry_id,
        )


class CunningPlanEntity(CalendarEntity):
    """A calendar whose events carry a type, fields and progress."""

    _attr_has_entity_name = True
    _attr_supported_features = (
        CalendarEntityFeature.CREATE_EVENT
        | CalendarEntityFeature.DELETE_EVENT
        | CalendarEntityFeature.UPDATE_EVENT
    )
    # Only open cards need it; the recorder would store a new row per change.
    _unrecorded_attributes = frozenset({ATTR_REVISION})

    def __init__(
        self,
        entry: CunningPlanConfigEntry,
        subentry: ConfigSubentry,
        store: CalendarStore,
    ) -> None:
        """Initialize the entity for one calendar subentry."""
        self._entry = entry
        self._subentry_id = subentry.subentry_id
        self._default_type: str | None = subentry.data.get(CONF_DEFAULT_TYPE)
        self._allowed_types: list[str] = list(subentry.data.get(CONF_TYPES) or [])
        self._store = store
        self._timeline: Timeline | None = None
        self._revision = 0
        self._attr_name = subentry.data.get(CONF_NAME, subentry.title)
        self._attr_unique_id = subentry.subentry_id
        self._attr_available = store.calendar is not None

    @property
    def event(self) -> TypedEvent | None:
        """Return the current or next upcoming event."""
        if self._timeline is None:
            return None
        now = dt_util.now()
        if event := next(self._timeline.active_after(now), None):
            return self._typed_event(event, now)
        return None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return ``revision``, which changes with every change to the events.

        The state often stays the same after an edit; open cards only see
        state changes, so they need an attribute that moves.
        """
        return {ATTR_REVISION: self._revision}

    async def async_get_events(
        self, hass: HomeAssistant, start_date: datetime, end_date: datetime
    ) -> list[TypedEvent]:
        """Return all events in a time frame."""
        calendar = self._loaded_calendar()

        def events_in_range() -> list[TypedEvent]:
            now = dt_util.now()
            events = calendar.timeline_tz(start_date.tzinfo).overlapping(
                start_date, end_date
            )
            return [self._typed_event(event, now) for event in events]

        return await hass.async_add_executor_job(events_in_range)

    async def async_update(self) -> None:
        """Materialize the upcoming events for the state."""
        if (calendar := self._store.calendar) is None:
            return

        def get_timeline() -> Timeline:
            now = dt_util.now()
            return materialize_timeline(
                calendar.timeline_tz(now.tzinfo),
                start=now,
                stop=now + MAX_LOOKAHEAD_TIME,
                max_number_of_events=MAX_LOOKAHEAD_EVENTS,
            )

        self._timeline = await self.hass.async_add_executor_job(get_timeline)

    async def async_create_event(self, **kwargs: Any) -> None:
        """Add an event; without metadata it gets the calendar's default type."""
        extras = []
        if self._default_type:
            extras = replace_metadata([], Metadata(event_type=self._default_type))
        event = _parse_event(kwargs, extras=extras)
        await self._async_change(lambda calendar: EventStore(calendar).add(event))

    async def async_update_event(
        self,
        uid: str,
        event: dict[str, Any],
        recurrence_id: str | None = None,
        recurrence_range: str | None = None,
    ) -> None:
        """Change an event from the calendar panel.

        The panel sends no ``extras``, and ``EventStore.edit`` keeps the
        existing ones then (docs/upstream.md): type, fields and foreign
        properties survive, also for one occurrence and this-and-future.
        """
        new_event = _parse_event(event)
        changes = _event_kwargs(event)

        def change(calendar: Calendar) -> None:
            if is_series_edit(calendar, uid, recurrence_id, _range(recurrence_range)):
                edit_series(
                    calendar,
                    uid,
                    changes,
                    recurrence_id=recurrence_id,
                    recurrence_range=_range(recurrence_range),
                    tz=dt_util.get_default_time_zone(),
                )
                return
            EventStore(calendar).edit(
                uid,
                new_event,
                recurrence_id=recurrence_id,
                recurrence_range=_range(recurrence_range),
            )

        await self._async_change(change)

    async def async_delete_event(
        self,
        uid: str,
        recurrence_id: str | None = None,
        recurrence_range: str | None = None,
    ) -> None:
        """Delete an event, one occurrence, or this and the following ones.

        "This and future" also deletes the recorded occurrences in the range
        (ADR-0004).
        """

        def change(calendar: Calendar) -> None:
            EventStore(calendar).delete(
                uid,
                recurrence_id=recurrence_id,
                recurrence_range=_range(recurrence_range),
            )
            if recurrence_id and _range(recurrence_range) is Range.THIS_AND_FUTURE:
                delete_series_range(
                    calendar, uid, recurrence_id, dt_util.get_default_time_zone()
                )

        await self._async_change(change)

    async def async_added_to_hass(self) -> None:
        """Make the entity findable by the actions."""
        await super().async_added_to_hass()
        self.hass.data.setdefault(DATA_ENTITIES, {})[self.entity_id] = self
        # Triggers attached before this entity existed read its events now.
        async_dispatcher_send(self.hass, signal_calendar_changed(self._subentry_id))

    async def async_will_remove_from_hass(self) -> None:
        """Stop answering the actions and the triggers."""
        self.hass.data.get(DATA_ENTITIES, {}).pop(self.entity_id, None)
        async_dispatcher_send(self.hass, signal_calendar_changed(self._subentry_id))
        await super().async_will_remove_from_hass()

    @property
    def types(self) -> Mapping[str, Mapping[str, Any]]:
        """The event types of the entry by key (ADR-0003)."""
        return self._entry.runtime_data.types

    @property
    def allowed_types(self) -> list[str]:
        """Keys of the types this calendar allows; empty means every type."""
        return list(self._allowed_types)

    @property
    def default_type(self) -> str | None:
        """Key of the type given to events that name none."""
        return self._default_type

    def stored_metadata(self, uid: str, recurrence_id: str | None) -> Metadata | None:
        """Return the metadata an edit of uid/recurrence_id starts from.

        ``None`` for an untyped event. Raises ``EventStoreError`` for an
        unknown uid and ``UnreadableMetadataError`` if the event carries
        metadata this version cannot read: it must not be replaced.
        """
        current = _stored_event(self._loaded_calendar(), uid, recurrence_id)
        if (
            find_metadata_property(current.extras)
            and read_metadata(current.extras) is None
        ):
            raise UnreadableMetadataError(uid)
        return read_metadata(current.extras)

    async def async_create_typed_event(
        self, event: dict[str, Any], metadata: Metadata | None
    ) -> str:
        """Add an event with its metadata and return its uid.

        A typed single event created as already recorded tells the
        progress_changed triggers, as ``start_event`` does when nothing was
        planned; a planned or untyped one, or a series, tells nothing.
        """
        extras = replace_metadata([], metadata) if metadata else []
        new_event = _parse_event(event, extras=extras)
        progress: list[ProgressChange] = []
        recorded = (
            metadata is not None
            and metadata.event_type is not None
            and metadata.progress != PROGRESS_PLANNED
            and new_event.rrule is None
        )

        def change(calendar: Calendar) -> None:
            EventStore(calendar).add(new_event)
            if not recorded or metadata is None:
                return
            added = Occurrences(calendar, self._typed_event).get(new_event.uid, None)
            progress.append(
                ProgressChange(
                    event=added, from_progress=None, to_progress=metadata.progress
                )
            )

        await self._async_change(change)
        self._send_progress(progress)
        return new_event.uid

    async def async_update_typed_event(
        self,
        uid: str,
        event: dict[str, Any],
        change_metadata: Callable[[Metadata], None] | None,
        recurrence_id: str | None = None,
        recurrence_range: str | None = None,
    ) -> None:
        """Change only the given core properties and metadata of an event.

        ``change_metadata`` edits a copy of the stored metadata in place.
        Everything not given stays, including foreign ``X-`` properties and
        the other occurrences of a series.
        """
        _parse_event(event)  # reject invalid input before touching the file
        progress: list[ProgressChange] = []

        def change(calendar: Calendar) -> None:
            if is_series_edit(calendar, uid, recurrence_id, _range(recurrence_range)):
                # Names no single occurrence, so no progress_changed either.
                try:
                    edit_series(
                        calendar,
                        uid,
                        _event_kwargs(event),
                        recurrence_id=recurrence_id,
                        recurrence_range=_range(recurrence_range),
                        tz=dt_util.get_default_time_zone(),
                        change_metadata=change_metadata,
                    )
                except UnreadableSeriesMetadataError as err:
                    raise UnreadableMetadataError(uid) from err
                return
            extras = None
            before = after = None
            if change_metadata is not None:
                current = _stored_event(calendar, uid, recurrence_id)
                metadata = read_metadata(current.extras)
                if metadata is None:
                    if find_metadata_property(current.extras):
                        raise UnreadableMetadataError(uid)
                    metadata = Metadata()
                before = metadata.progress
                change_metadata(metadata)
                after = metadata.progress
                extras = replace_metadata(current.extras, metadata)
            times = {}
            if _range(recurrence_range) is Range.NONE:
                times = _occurrence_times(calendar, uid, recurrence_id)
            EventStore(calendar).edit(
                uid,
                _parse_event(event, extras=extras, times=times),
                recurrence_id=recurrence_id,
                recurrence_range=_range(recurrence_range),
            )
            # A change to a whole series or "this and future" names no single
            # occurrence, so progress_changed only covers single ones.
            if after is None or after == before or recurrence_range:
                return
            try:
                changed = Occurrences(calendar, self._typed_event).get(
                    uid, recurrence_id
                )
            except EventStoreError, OccurrenceRequiredError:
                return
            progress.append(
                ProgressChange(event=changed, from_progress=before, to_progress=after)
            )

        await self._async_change(change)
        self._send_progress(progress)

    async def async_set_metadata(
        self, uid: str, metadata: Metadata, recurrence_id: str | None = None
    ) -> None:
        """Replace the metadata of an event or of one occurrence.

        Every other ``X-`` property of the event is carried over.
        """

        def change(calendar: Calendar) -> None:
            current = _stored_event(calendar, uid, recurrence_id)
            extras = replace_metadata(current.extras, metadata)
            times = _occurrence_times(calendar, uid, recurrence_id)
            EventStore(calendar).edit(
                uid, Event(extras=extras, **times), recurrence_id=recurrence_id
            )

        await self._async_change(change)

    def _loaded_calendar(self) -> Calendar:
        if (calendar := self._store.calendar) is None:
            raise HomeAssistantError(
                f"Calendar {self.entity_id} is unavailable: its file cannot be read"
            )
        return calendar

    async def async_record(
        self, record: Callable[[Occurrences], tuple[str, str | None]]
    ) -> TypedEvent:
        """Find, change and read back one occurrence in a single locked step.

        ``record`` runs in the executor and returns the uid and recurrence id
        of the occurrence it changed or added; that occurrence is returned
        as the calendar now shows it.
        """

        progress: list[ProgressChange] = []

        def change(calendar: Calendar) -> TypedEvent:
            occurrences = Occurrences(calendar, self._typed_event)
            uid, recurrence_id = record(occurrences)
            event = occurrences.get(uid, recurrence_id)
            progress.extend(
                ProgressChange(event=event, from_progress=before, to_progress=after)
                for before, after in occurrences.progress_changes
            )
            return event

        event = await self._async_change(change)
        self._send_progress(progress)
        return event

    def _send_progress(self, progress: list[ProgressChange]) -> None:
        """Tell the progress_changed triggers, after the file is written."""
        if progress:
            async_dispatcher_send(
                self.hass, signal_progress_changed(self._subentry_id), progress
            )

    async def _async_change[T](self, change: Callable[[Calendar], T]) -> T:
        """Apply a change, write the file and tell everyone who listens."""
        self._loaded_calendar()

        def apply(calendar: Calendar) -> T:
            try:
                return change(calendar)
            except EventStoreError as err:
                raise ServiceValidationError(
                    translation_domain=DOMAIN,
                    translation_key="cannot_change_event",
                    translation_placeholders={"error": str(err)},
                ) from err

        result = await self._store.async_change(apply)
        self._revision += 1
        await self.async_update_ha_state(force_refresh=True)
        async_dispatcher_send(self.hass, signal_calendar_changed(self._subentry_id))
        return result

    def _typed_event(self, event: Event, now: datetime) -> TypedEvent:
        return _get_typed_event(event, self._entry.runtime_data.auto_done_types, now)


class UnreadableMetadataError(ServiceValidationError):
    """The event carries metadata this version cannot read (ADR-0002)."""

    def __init__(self, uid: str) -> None:
        """Name the event; it is left as it is."""
        super().__init__(
            translation_domain=DOMAIN,
            translation_key="metadata_unreadable",
            translation_placeholders={"uid": uid},
        )


class OccurrenceRequiredError(ServiceValidationError):
    """A uid of a series names no single occurrence."""

    def __init__(self, uid: str) -> None:
        """Name the series."""
        super().__init__(
            translation_domain=DOMAIN,
            translation_key="occurrence_required",
            translation_placeholders={"uid": uid},
        )


class Occurrences:
    """The occurrences of one calendar, read and changed inside a store change.

    Runs in the executor with the store's lock held, so finding an
    occurrence and writing it cannot interleave with another change.
    """

    def __init__(
        self,
        calendar: Calendar,
        typed_event: Callable[[Event, datetime], TypedEvent],
    ) -> None:
        """Wrap the loaded calendar; ``now`` is fixed for the whole step."""
        self._calendar = calendar
        self._typed_event = typed_event
        self.now = dt_util.now()
        # (from, to) of every stored progress that apply() or add() changed.
        self.progress_changes: list[tuple[str | None, str]] = []

    def overlapping(self, start: datetime, end: datetime) -> list[TypedEvent]:
        """Return the occurrences active in ``[start, end)``."""
        timeline = self._calendar.timeline_tz(self.now.tzinfo)
        return [
            self._typed_event(event, self.now)
            for event in timeline.overlapping(start, end)
        ]

    def started_until(self, instant: datetime) -> list[TypedEvent]:
        """Return every occurrence that starts at or before ``instant``."""
        result = []
        for event in self._calendar.timeline_tz(self.now.tzinfo):
            typed = self._typed_event(event, self.now)
            if as_datetime(typed.start) > instant:
                break
            result.append(typed)
        return result

    def get(self, uid: str, recurrence_id: str | None) -> TypedEvent:
        """Return one occurrence as the calendar shows it.

        Raises ``EventStoreError`` for an unknown uid or occurrence and
        ``OccurrenceRequiredError`` for a series without ``recurrence_id``.
        """
        components = [event for event in self._calendar.events if event.uid == uid]
        if not components:
            raise EventStoreError(f"No existing event with uid {uid}")
        if recurrence_id is None:
            series = next((e for e in components if e.recurrence_id is None), None)
            if series is not None and series.rrule is not None:
                raise OccurrenceRequiredError(uid)
            anchor = (series or components[0]).start
        else:
            override = next(
                (e for e in components if e.recurrence_id == recurrence_id), None
            )
            anchor = override.start if override else _recurrence_start(recurrence_id)
        # The window only has to contain the occurrence's start, which may
        # differ from the anchor by a UTC offset; a day is plenty.
        around = _localize(anchor, self.now.tzinfo)
        for event in self.overlapping(around - _DAY, around + _DAY):
            if event.uid == uid and event.recurrence_id == recurrence_id:
                return event
        raise EventStoreError(f"No occurrence {recurrence_id} of the event {uid}")

    def apply(self, event: TypedEvent, change: Change) -> None:
        """Write a lifecycle change to exactly this occurrence.

        Type, fields, unknown metadata keys and foreign ``X-`` properties
        stay; the other occurrences of a series are not touched.
        """
        uid = str(event.uid)
        current = _stored_event(self._calendar, uid, event.recurrence_id)
        metadata = read_metadata(current.extras)
        if metadata is None:
            if find_metadata_property(current.extras):
                raise UnreadableMetadataError(uid)
            metadata = Metadata()
        before = metadata.progress
        if change.progress != before:
            self.progress_changes.append((before, change.progress))
        metadata.progress = change.progress
        metadata.reason = change.reason
        metadata.planned_start = change.planned_start
        metadata.planned_end = change.planned_end
        new_times: dict[str, Any] = {}
        if (change.start, change.end) != (event.start, event.end):
            new_times = {EVENT_START: change.start, EVENT_END: change.end}
        EventStore(self._calendar).edit(
            uid,
            _parse_event(
                new_times,
                extras=replace_metadata(current.extras, metadata),
                times=_occurrence_times(self._calendar, uid, event.recurrence_id),
            ),
            recurrence_id=event.recurrence_id,
        )

    def add(
        self, summary: str, start: datetime, end: datetime, metadata: Metadata
    ) -> str:
        """Add a single event and return its uid."""
        event = _parse_event(
            {EVENT_SUMMARY: summary, EVENT_START: start, EVENT_END: end},
            extras=replace_metadata([], metadata),
        )
        EventStore(self._calendar).add(event)
        self.progress_changes.append((None, metadata.progress))
        return event.uid


_DAY = timedelta(days=1)


def _recurrence_start(recurrence_id: str) -> datetime | date:
    """The original start an occurrence's recurrence id names."""
    try:
        if "T" in recurrence_id:
            return datetime.strptime(recurrence_id.rstrip("Z"), "%Y%m%dT%H%M%S")
        return datetime.strptime(recurrence_id, "%Y%m%d").date()
    except ValueError as err:
        raise EventStoreError(f"Invalid recurrence id {recurrence_id}") from err


def _localize(value: datetime | date, tzinfo: tzinfo | None) -> datetime:
    """Read a stored start as an aware datetime; floating times are local."""
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=tzinfo)
        return value
    return dt_util.start_of_local_day(value)


def _range(recurrence_range: str | None) -> Range:
    if recurrence_range == Range.THIS_AND_FUTURE:
        return Range.THIS_AND_FUTURE
    return Range.NONE


def _stored_event(calendar: Calendar, uid: str, recurrence_id: str | None) -> Event:
    """Return the stored component an edit of uid/recurrence_id starts from.

    An occurrence that was edited before is its own component; any other
    occurrence still reads its properties from the series.
    """
    series: Event | None = None
    for event in calendar.events:
        if event.uid != uid:
            continue
        if recurrence_id is not None and event.recurrence_id == recurrence_id:
            return event
        if event.recurrence_id is None:
            series = event
    if series is None:
        raise EventStoreError(f"No existing event with uid {uid}")
    return series


def _occurrence_times(
    calendar: Calendar, uid: str, recurrence_id: str | None
) -> dict[str, Any]:
    """Return the stored start and end an edit of one occurrence must carry.

    ``EventStore.edit`` of ical 14.x copies the series' own ``DTSTART`` and
    ``DTEND`` into a new override when the edit names no times, so the
    occurrence would jump to the first day of the series (docs/upstream.md).
    Empty when there is nothing to fork: no occurrence named, not a series,
    or an occurrence that already is its own component (which keeps its,
    possibly moved, times).
    """
    if recurrence_id is None:
        return {}
    stored = _stored_event(calendar, uid, recurrence_id)
    if stored.recurrence_id == recurrence_id or stored.rrule is None:
        return {}
    try:
        start = RecurrenceId.to_value(recurrence_id)
    except CalendarParseError, ValueError:
        return {}  # ical's edit reports the invalid id
    series_start = stored.dtstart
    if isinstance(start, datetime) and isinstance(series_start, datetime):
        # Aligned like ical matches a recurrence id against the series.
        if start.tzinfo is None and series_start.tzinfo is not None:
            start = start.replace(tzinfo=series_start.tzinfo)
        elif start.tzinfo is not None and series_start.tzinfo is not None:
            start = start.astimezone(series_start.tzinfo)
    if stored.dtend is None:
        # A DURATION is copied into the override and keeps the end right;
        # setting DTEND as well would be rejected.
        return {EVENT_START: start}
    return {EVENT_START: start, EVENT_END: start + stored.computed_duration}


def _parse_event(
    event: dict[str, Any],
    extras: list[Any] | None = None,
    times: Mapping[str, Any] | None = None,
) -> Event:
    """Turn the panel's event into an ical event, as core's local_calendar does.

    Times are stored as floating local times: ical does not return proper
    recurrence ids for start times with a time zone
    (home-assistant/core#87759, docs/upstream.md).

    ``times`` are stored times (``_occurrence_times``), used as they are and
    only if ``event`` names neither start nor end.
    """
    event = _event_kwargs(event)
    if times and EVENT_START not in event and EVENT_END not in event:
        event.update(times)
    if extras:
        event["extras"] = extras
    try:
        return Event(**event)
    except (CalendarParseError, ValueError) as err:
        raise HomeAssistantError(f"Invalid event: {err}") from err


def _event_kwargs(event: Mapping[str, Any]) -> dict[str, Any]:
    """The panel's event as keyword arguments of an ical ``Event``."""
    event = dict(event)
    if rrule := event.get(EVENT_RRULE):
        event[EVENT_RRULE] = Recur.from_rrule(rrule)
    for key in (EVENT_START, EVENT_END):
        if (
            (value := event.get(key))
            and isinstance(value, datetime)
            and value.tzinfo is not None
        ):
            event[key] = dt_util.as_local(value).replace(tzinfo=None)
    if (rrule_obj := event.get(EVENT_RRULE)) and isinstance(rrule_obj, Recur):
        if isinstance(rrule_obj.until, datetime) and rrule_obj.until.tzinfo is not None:
            rrule_obj.until = dt_util.as_local(rrule_obj.until).replace(tzinfo=None)
    return event


def _get_status(event: Event) -> CalendarEventStatus | None:
    """Map ical's status to the ones a calendar entity reports."""
    if event.status is None:
        return None
    try:
        return CalendarEventStatus(event.status.value.lower())
    except ValueError:
        return None


def _get_typed_event(
    event: Event, auto_done_types: frozenset[str], now: datetime
) -> TypedEvent:
    """Return the entity's event for a timeline event, as local_calendar does."""
    start: datetime | date
    end: datetime | date
    if isinstance(event.start, datetime) and isinstance(event.end, datetime):
        start = dt_util.as_local(event.start)
        end = dt_util.as_local(event.end)
        if (end - start) <= timedelta(seconds=0):
            end = start + timedelta(minutes=30)
    else:
        start = event.start
        end = event.end
        if (end - start) < timedelta(days=0):
            end = start + timedelta(days=1)

    return build_typed_event(
        read_metadata(event.extras),
        auto_done_types=auto_done_types,
        now=now,
        summary=event.summary or "",
        start=start,
        end=end,
        description=event.description,
        uid=event.uid,
        rrule=event.rrule.as_rrule_str() if event.rrule else None,
        recurrence_id=event.recurrence_id,
        location=event.location,
        status=_get_status(event),
    )
