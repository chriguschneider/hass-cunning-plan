"""Calendar entities, one per ``calendar`` subentry (ADR-0002, ADR-0003)."""

from __future__ import annotations

import copy
import dataclasses
import logging
from collections.abc import Callable, Mapping
from datetime import date, datetime, timedelta, tzinfo
from typing import Any

from homeassistant.components.calendar import (
    EVENT_END,
    EVENT_LOCATION,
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
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util
from ical.calendar import Calendar
from ical.event import Event
from ical.exceptions import CalendarParseError
from ical.store import EventStore, EventStoreError
from ical.timeline import Timeline, materialize_timeline
from ical.types import Range, Recur

from . import CunningPlanConfigEntry
from .const import (
    ATTR_REVISION,
    CONF_COLOR,
    CONF_DEFAULT_TYPE,
    CONF_ICON,
    CONF_NAME,
    CONF_PERSON,
    CONF_TYPES,
    DATA_ENTITIES,
    DOMAIN,
    SUBENTRY_CALENDAR,
    signal_calendar_changed,
    signal_progress_changed,
)
from .follower import Follow, FollowKind, Linked
from .lifecycle import Change, ProgressChange, as_datetime
from .model import (
    PROGRESS_PLANNED,
    PROGRESS_SKIPPED,
    SOURCE_CALENDAR,
    SOURCE_MISSING,
    SOURCE_RECURRENCE_ID,
    SOURCE_UID,
    Metadata,
    TypedEvent,
    find_metadata_property,
    read_metadata,
    replace_metadata,
)
from .model import typed_event as build_typed_event
from .series import (
    SeriesDayError,
    UnreadableSeriesMetadataError,
    WallClock,
    change_links,
    delete_from,
    delete_occurrence,
    delete_series,
    edit_occurrence,
    edit_series,
    has_series,
    is_series_edit,
    new_times,
    occurrence_times,
    stored_event,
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
        self._person: str | None = subentry.data.get(CONF_PERSON)
        self._color: str | None = subentry.data.get(CONF_COLOR)
        self._icon: str | None = subentry.data.get(CONF_ICON)
        self._store = store
        self._timeline: Timeline | None = None
        self._wall_clock: WallClock | None = None
        self._revision = 0
        self._attr_name = subentry.data.get(CONF_NAME, subentry.title)
        self._attr_unique_id = subentry.subentry_id
        self._attr_available = store.calendar is not None

    @property
    def event(self) -> TypedEvent | None:
        """Return the current or next upcoming event."""
        if self._timeline is None or self._wall_clock is None:
            return None
        now = dt_util.now()
        if event := next(self._timeline.active_after(now), None):
            return self._typed_event(self._wall_clock(event), now)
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
            wall_clock = WallClock(calendar.events, _tz())
            events = calendar.timeline_tz(start_date.tzinfo).overlapping(
                start_date, end_date
            )
            return [self._typed_event(wall_clock(event), now) for event in events]

        return await hass.async_add_executor_job(events_in_range)

    async def async_update(self) -> None:
        """Materialize the upcoming events for the state."""
        if (calendar := self._store.calendar) is None:
            return

        def get_timeline() -> tuple[Timeline, WallClock]:
            now = dt_util.now()
            timeline = materialize_timeline(
                calendar.timeline_tz(now.tzinfo),
                start=now,
                stop=now + MAX_LOOKAHEAD_TIME,
                max_number_of_events=MAX_LOOKAHEAD_EVENTS,
            )
            return timeline, WallClock(calendar.events, _tz())

        (
            self._timeline,
            self._wall_clock,
        ) = await self.hass.async_add_executor_job(get_timeline)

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

        The panel sends no ``extras``, so the existing ones stay: type,
        fields and foreign properties survive, also for one occurrence and
        this-and-future.
        """
        new_event = _parse_event(event)
        changes = _event_kwargs(event)

        def change(calendar: Calendar) -> None:
            self._refuse_new_times(calendar, uid, recurrence_id, changes)
            if is_series_edit(calendar, uid, recurrence_id, _range(recurrence_range)):
                edit_series(
                    calendar,
                    uid,
                    changes,
                    recurrence_id=recurrence_id,
                    recurrence_range=_range(recurrence_range),
                    tz=_tz(),
                )
                return
            if recurrence_id is not None and has_series(calendar, uid):
                edit_occurrence(calendar, uid, recurrence_id, changes, tz=_tz())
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
            if not has_series(calendar, uid):
                EventStore(calendar).delete(
                    uid,
                    recurrence_id=recurrence_id,
                    recurrence_range=_range(recurrence_range),
                )
            elif recurrence_id is None:
                delete_series(calendar, uid)
            elif _range(recurrence_range) is Range.THIS_AND_FUTURE:
                delete_from(calendar, uid, recurrence_id, _tz())
            else:
                delete_occurrence(calendar, uid, recurrence_id, _tz())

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

    @property
    def person(self) -> str | None:
        """Entity id of the calendar's person, if any."""
        return self._person

    @property
    def color(self) -> str | None:
        """Hex color of the calendar, if any."""
        return self._color

    @property
    def icon_name(self) -> str | None:
        """Icon chosen for the calendar, if any (the entity's own icon is unset)."""
        return self._icon

    async def async_count_events(self, event_type: str | None = None) -> int | None:
        """Count distinct uids (a series counts once), off the event loop.

        With ``event_type`` only events of that type; ``None`` if the file
        could not be read.
        """
        if (calendar := self._store.calendar) is None:
            return None

        def count() -> int:
            uids: set[str] = set()
            for event in calendar.events:
                if event_type is not None:
                    metadata = read_metadata(event.extras)
                    if metadata is None or metadata.event_type != event_type:
                        continue
                uids.add(event.uid)
            return len(uids)

        return await self.hass.async_add_executor_job(count)

    def stored_metadata(self, uid: str, recurrence_id: str | None) -> Metadata | None:
        """Return the metadata an edit of uid/recurrence_id starts from.

        ``None`` for an untyped event. Raises ``EventStoreError`` for an
        unknown uid and ``UnreadableMetadataError`` if the event carries
        metadata this version cannot read: it must not be replaced.
        """
        current = stored_event(self._loaded_calendar(), uid, recurrence_id, _tz())
        if (
            find_metadata_property(current.extras)
            and read_metadata(current.extras) is None
        ):
            raise UnreadableMetadataError(uid)
        return read_metadata(current.extras)

    def component_metadata(self, uid: str) -> list[Metadata]:
        """The readable metadata of every stored component of ``uid``.

        The parts and the overrides of a series alike: a link or a
        ``not_same`` entry may sit on any of them. Raises ``EventStoreError``
        for an unknown uid.
        """
        components = [e for e in self._loaded_calendar().events if e.uid == uid]
        if not components:
            raise EventStoreError(f"No existing event with uid {uid}")
        return [m for e in components if (m := read_metadata(e.extras)) is not None]

    def entity_id_of(self, calendar: str) -> str:
        """The current entity id of a calendar stored by registry id."""
        return self._entity_id_of(calendar)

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
            self._refuse_new_times(calendar, uid, recurrence_id, _event_kwargs(event))
            if is_series_edit(calendar, uid, recurrence_id, _range(recurrence_range)):
                # Names no single occurrence, so no progress_changed either.
                try:
                    edit_series(
                        calendar,
                        uid,
                        _event_kwargs(event),
                        recurrence_id=recurrence_id,
                        recurrence_range=_range(recurrence_range),
                        tz=_tz(),
                        change_metadata=change_metadata,
                    )
                except UnreadableSeriesMetadataError as err:
                    raise UnreadableMetadataError(uid) from err
                return
            extras = None
            before = after = None
            if change_metadata is not None:
                current = stored_event(calendar, uid, recurrence_id, _tz())
                metadata = read_metadata(current.extras)
                if metadata is None:
                    if find_metadata_property(current.extras):
                        raise UnreadableMetadataError(uid)
                    metadata = Metadata()
                before = metadata.progress
                change_metadata(metadata)
                after = metadata.progress
                extras = replace_metadata(current.extras, metadata)
            if recurrence_id is not None and has_series(calendar, uid):
                edit_occurrence(
                    calendar,
                    uid,
                    recurrence_id,
                    _event_kwargs(event),
                    tz=_tz(),
                    extras=extras,
                )
            else:
                EventStore(calendar).edit(
                    uid,
                    _parse_event(event, extras=extras),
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
            if not has_series(calendar, uid):
                current = stored_event(calendar, uid, recurrence_id, _tz())
                extras = replace_metadata(current.extras, metadata)
                EventStore(calendar).edit(
                    uid, Event(extras=extras), recurrence_id=recurrence_id
                )
            elif recurrence_id is None:
                edit_series(
                    calendar,
                    uid,
                    {},
                    recurrence_id=None,
                    recurrence_range=Range.NONE,
                    tz=_tz(),
                    change_metadata=lambda stored: _overwrite(stored, metadata),
                )
            else:
                current = stored_event(calendar, uid, recurrence_id, _tz())
                extras = replace_metadata(current.extras, metadata)
                edit_occurrence(
                    calendar, uid, recurrence_id, {}, tz=_tz(), extras=extras
                )

        await self._async_change(change)

    async def async_change_links(
        self,
        uid: str,
        recurrence_id: str | None,
        change_metadata: Callable[[Metadata], None],
        *,
        create: bool,
    ) -> None:
        """Change ``source`` and ``group`` of an event or one occurrence.

        Without ``recurrence_id`` the whole series (ADR-0008).
        """
        await self.async_check_event(uid, recurrence_id)

        def change(calendar: Calendar) -> None:
            try:
                change_links(
                    calendar,
                    uid,
                    recurrence_id,
                    change_metadata,
                    tz=_tz(),
                    create=create,
                )
            except UnreadableSeriesMetadataError as err:
                raise UnreadableMetadataError(uid) from err

        await self._async_change(change)

    async def async_check_event(self, uid: str, recurrence_id: str | None) -> None:
        """Raise if the event or the occurrence does not exist."""
        calendar = self._loaded_calendar()
        try:
            await self.hass.async_add_executor_job(
                occurrence_times, calendar, uid, recurrence_id, _tz()
            )
        except EventStoreError as err:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="event_not_found",
                translation_placeholders={"uid": uid, "calendar": self.entity_id},
            ) from err

    async def async_group_uids(self, group: str) -> set[str]:
        """The uids of every event in this calendar with ``group``."""
        if (calendar := self._store.calendar) is None:
            return set()

        def uids() -> set[str]:
            return {
                event.uid
                for event in calendar.events
                if (metadata := read_metadata(event.extras)) is not None
                and metadata.group == group
            }

        return await self.hass.async_add_executor_job(uids)

    async def async_change_group(self, group: str, new_group: str | None) -> None:
        """Give every component with ``group`` the group ``new_group``."""
        if not await self.async_group_uids(group):
            return

        def change(calendar: Calendar) -> None:
            for index, event in enumerate(calendar.events):
                metadata = read_metadata(event.extras)
                if metadata is None or metadata.group != group:
                    continue
                metadata.group = new_group
                calendar.events[index] = event.copy_and_validate(
                    update={"extras": replace_metadata(event.extras, metadata)}
                )

        await self._async_change(change)

    async def async_sources(self) -> set[tuple[str, str, str | None]]:
        """Every ``source`` in this calendar: stored calendar id, uid, rid."""
        if (calendar := self._store.calendar) is None:
            return set()

        def sources() -> set[tuple[str, str, str | None]]:
            return {
                (
                    metadata.source[SOURCE_CALENDAR],
                    metadata.source[SOURCE_UID],
                    metadata.source.get(SOURCE_RECURRENCE_ID),
                )
                for event in calendar.events
                if (metadata := read_metadata(event.extras)) is not None
                and metadata.source is not None
            }

        return await self.hass.async_add_executor_job(sources)

    async def async_linked(
        self,
        foreign_id: str,
        start: datetime,
        end: datetime,
        *,
        wide: tuple[datetime, datetime] | None = None,
        gone: bool = False,
    ) -> tuple[list[Linked], list[Linked]]:
        """The occurrences that follow ``foreign_id``, see ``_linked``."""
        if (calendar := self._store.calendar) is None:
            return [], []
        return await self.hass.async_add_executor_job(
            _linked,
            Occurrences(calendar, self._typed_event),
            foreign_id,
            start,
            end,
            wide,
            gone,
        )

    async def async_follow(
        self,
        foreign_id: str,
        start: datetime,
        end: datetime,
        compute: Callable[
            [list[Linked], list[Linked]],
            tuple[list[Follow], dict[tuple[str, str | None], datetime]],
        ],
        reason: str,
        *,
        wide: tuple[datetime, datetime] | None = None,
        gone: bool = False,
    ) -> dict[tuple[str, str | None], datetime]:
        """Let the occurrences that follow ``foreign_id`` follow (ADR-0008).

        ``compute`` runs with the calendar locked, on the occurrences as they
        are then (``_linked``); its changes are written in one step. Returns
        what ``compute`` says is still missing.
        """
        progress: list[ProgressChange] = []

        def change(calendar: Calendar) -> dict[tuple[str, str | None], datetime]:
            occurrences = Occurrences(calendar, self._typed_event)
            changes, still_missing = compute(
                *_linked(occurrences, foreign_id, start, end, wide, gone)
            )
            if not changes:
                # Changed in between; raising keeps the file unwritten.
                raise _NothingToFollow(still_missing)
            for follow in changes:
                before = _follow_occurrence(calendar, follow, reason)
                if follow.kind is FollowKind.MOVE:
                    continue
                progress.append(
                    ProgressChange(
                        event=Occurrences(calendar, self._typed_event).get(
                            follow.uid, follow.recurrence_id
                        ),
                        from_progress=before,
                        to_progress=(
                            PROGRESS_SKIPPED
                            if follow.kind is FollowKind.SKIP
                            else PROGRESS_PLANNED
                        ),
                    )
                )
            return still_missing

        try:
            still_missing = await self._async_change(change)
        except _NothingToFollow as nothing:
            return nothing.still_missing
        self._send_progress(progress)
        return still_missing

    def _refuse_new_times(
        self,
        calendar: Calendar,
        uid: str,
        recurrence_id: str | None,
        changes: Mapping[str, Any],
    ) -> None:
        """Refuse new times for an event a foreign calendar leads (ADR-0008)."""
        if not (changes.get(EVENT_START) or changes.get(EVENT_END)):
            return
        try:
            current = stored_event(calendar, uid, recurrence_id, _tz())
        except EventStoreError:
            return  # the edit itself says that the event is unknown
        metadata = read_metadata(current.extras)
        if metadata is None or metadata.source is None:
            return
        try:
            times = occurrence_times(calendar, uid, recurrence_id, _tz())
        except EventStoreError:
            return
        if not new_times(changes, times, _tz()):
            return
        calendar_id = self._entity_id_of(metadata.source[SOURCE_CALENDAR])
        state = self.hass.states.get(calendar_id)
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="linked_times",
            translation_placeholders={
                "calendar": state.name if state is not None else calendar_id
            },
        )

    def _entity_id_of(self, calendar: str) -> str:
        """The current entity id of a calendar stored by registry id."""
        entry = er.async_get(self.hass).async_get(calendar)
        return entry.entity_id if entry is not None else calendar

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
            except SeriesDayError as err:
                raise ServiceValidationError(
                    translation_domain=DOMAIN,
                    translation_key="series_day_needs_repetition",
                    translation_placeholders={"uid": err.uid},
                ) from err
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
        data = self._entry.runtime_data
        typed = _get_typed_event(
            event, data.auto_done_types, now, type_presence=data.type_presence
        )
        if typed.source is not None:
            # Stored by registry id, shown by the id automations know.
            typed.source[SOURCE_CALENDAR] = self._entity_id_of(
                typed.source[SOURCE_CALENDAR]
            )
        for item in typed.not_same:
            item[SOURCE_CALENDAR] = self._entity_id_of(item[SOURCE_CALENDAR])
        return typed


class UnreadableMetadataError(ServiceValidationError):
    """The event carries metadata this version cannot read (ADR-0002)."""

    def __init__(self, uid: str) -> None:
        """Name the event; it is left as it is."""
        super().__init__(
            translation_domain=DOMAIN,
            translation_key="metadata_unreadable",
            translation_placeholders={"uid": uid},
        )


class _NothingToFollow(Exception):
    """A follow found nothing to change once the calendar was locked."""

    def __init__(self, still_missing: dict[tuple[str, str | None], datetime]):
        super().__init__()
        self.still_missing = still_missing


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
        wall_clock = WallClock(self._calendar.events, _tz())
        return [
            self._typed_event(wall_clock(event), self.now)
            for event in timeline.overlapping(start, end)
        ]

    def started_until(self, instant: datetime) -> list[TypedEvent]:
        """Return every occurrence that starts at or before ``instant``."""
        result = []
        wall_clock = WallClock(self._calendar.events, _tz())
        for event in self._calendar.timeline_tz(self.now.tzinfo):
            typed = self._typed_event(wall_clock(event), self.now)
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
            if any(e.rrule is not None for e in components):
                raise OccurrenceRequiredError(uid)
            anchor = components[0].start
        else:
            stored = stored_event(self._calendar, uid, recurrence_id, _tz())
            if stored.rrule is None and stored.recurrence_id:
                anchor = stored.start  # an override, possibly moved
            else:
                anchor = _recurrence_start(recurrence_id)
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
        current = stored_event(self._calendar, uid, event.recurrence_id, _tz())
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
        extras = replace_metadata(current.extras, metadata)
        if event.recurrence_id is not None and has_series(self._calendar, uid):
            _parse_event(new_times)  # reject invalid times before the change
            edit_occurrence(
                self._calendar,
                uid,
                event.recurrence_id,
                _event_kwargs(new_times),
                tz=_tz(),
                extras=extras,
            )
            return
        EventStore(self._calendar).edit(
            uid,
            _parse_event(new_times, extras=extras),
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


def _linked(
    occurrences: Occurrences,
    foreign_id: str,
    start: datetime,
    end: datetime,
    wide: tuple[datetime, datetime] | None = None,
    gone: bool = False,
) -> tuple[list[Linked], list[Linked]]:
    """The occurrences whose source is ``foreign_id``: those to follow, others.

    To follow are those in ``[start, end)`` and, with ``gone``, those in
    ``wide`` skipped because their source is gone. The others are the rest
    of ``wide``: they only keep their partners in the pairing.
    """

    def linked(window_start: datetime, window_end: datetime) -> list[Linked]:
        return [
            Linked(
                uid=str(event.uid),
                recurrence_id=event.recurrence_id,
                start=event.start,
                end=event.end,
                location=event.location,
                progress=event.progress,
                missing=bool(event.source.get(SOURCE_MISSING)),
                source_uid=event.source[SOURCE_UID],
                source_recurrence_id=event.source.get(SOURCE_RECURRENCE_ID),
            )
            for event in occurrences.overlapping(window_start, window_end)
            if event.source is not None and event.source[SOURCE_CALENDAR] == foreign_id
        ]

    ours = linked(start, end)
    if wide is None:
        return ours, []
    keys = {o.key for o in ours}
    others: list[Linked] = []
    for occurrence in linked(*wide):
        if occurrence.key in keys:
            continue
        keys.add(occurrence.key)
        if gone and occurrence.progress == PROGRESS_SKIPPED and occurrence.missing:
            ours.append(occurrence)
        else:
            others.append(occurrence)
    return ours, others


def _follow_occurrence(calendar: Calendar, follow: Follow, reason: str) -> str:
    """Write one ``Follow`` to its occurrence; return the progress before.

    Type, fields, title and foreign ``X-`` properties stay; the plan block
    goes with a return to ``planned`` (ADR-0004 amendment).
    """
    uid, recurrence_id = follow.uid, follow.recurrence_id
    current = stored_event(calendar, uid, recurrence_id, _tz())
    metadata = read_metadata(current.extras)
    if metadata is None or metadata.source is None:
        raise EventStoreError(f"Event {uid} follows no calendar")
    before = metadata.progress
    source = dict(metadata.source)
    times: dict[str, Any] = {}
    if follow.kind is FollowKind.SKIP:
        metadata.progress = PROGRESS_SKIPPED
        metadata.reason = reason
        source[SOURCE_MISSING] = True
    else:
        metadata.progress = PROGRESS_PLANNED
        metadata.reason = None
        metadata.planned_start = metadata.planned_end = None
        source[SOURCE_MISSING] = False
        assert follow.start is not None and follow.end is not None
        times = _event_kwargs({EVENT_START: follow.start, EVENT_END: follow.end})
        times[EVENT_LOCATION] = follow.location
    metadata.source = source
    extras = replace_metadata(current.extras, metadata)
    if recurrence_id is not None and has_series(calendar, uid):
        edit_occurrence(calendar, uid, recurrence_id, times, tz=_tz(), extras=extras)
        return before
    for index, event in enumerate(calendar.events):
        if event.uid != uid or event.recurrence_id != recurrence_id:
            continue
        update: dict[str, Any] = {**times, "extras": extras}
        if EVENT_END in times and event.dtend is None:
            update["duration"] = None
        try:
            calendar.events[index] = event.copy_and_validate(update=update)
        except (CalendarParseError, ValueError) as err:
            raise EventStoreError(f"Invalid event: {err}") from err
        return before
    raise EventStoreError(f"No existing event with uid {uid}")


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


def _tz() -> tzinfo:
    """The zone floating times are read in."""
    return dt_util.get_default_time_zone()


def _overwrite(stored: Metadata, metadata: Metadata) -> None:
    """Make ``stored`` a copy of ``metadata``, in place."""
    for item in dataclasses.fields(Metadata):
        setattr(stored, item.name, copy.deepcopy(getattr(metadata, item.name)))


def _parse_event(event: dict[str, Any], extras: list[Any] | None = None) -> Event:
    """Turn the panel's event into an ical event, as core's local_calendar does.

    Times are stored as floating local times: ical does not return proper
    recurrence ids for start times with a time zone
    (home-assistant/core#87759, docs/upstream.md).
    """
    event = _event_kwargs(event)
    if extras:
        event["extras"] = extras
    try:
        return Event(**event)
    except (CalendarParseError, ValueError) as err:
        raise HomeAssistantError(f"Invalid event: {err}") from err


def _event_kwargs(event: Mapping[str, Any]) -> dict[str, Any]:
    """The panel's event as keyword arguments of an ical ``Event``."""
    event = dict(event)
    if (rrule := event.get(EVENT_RRULE)) and not isinstance(rrule, Recur):
        try:
            event[EVENT_RRULE] = Recur.from_rrule(rrule)
        except (AttributeError, TypeError, ValueError, CalendarParseError) as err:
            # ical raises AttributeError for text without "=" parts.
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="invalid_rrule",
                translation_placeholders={"rrule": str(rrule)},
            ) from err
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


def reliable_created(event: Event) -> datetime | None:
    """Return ``CREATED`` only where ical's store keeps it true (docs/upstream.md).

    The store sets ``CREATED`` to the previous ``DTSTAMP`` on every change, so
    it is the real creation only up to the first change (``SEQUENCE`` 0 or 1).
    A single changed occurrence of a series gets the series' ``DTSTAMP``, not
    its own. Anything else, and a file without the property, gives ``None``.
    """
    created = event.created
    if created is None or event.sequence not in (0, 1):
        return None
    if event.recurrence_id is not None and event.rrule is None:
        return None
    if created.tzinfo is None:
        return None
    return created.astimezone(dt_util.UTC)


def _get_typed_event(
    event: Event,
    auto_done_types: frozenset[str],
    now: datetime,
    *,
    type_presence: Mapping[str, str] | None = None,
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
        type_presence=type_presence,
        summary=event.summary or "",
        start=start,
        end=end,
        description=event.description,
        uid=event.uid,
        rrule=event.rrule.as_rrule_str() if event.rrule else None,
        recurrence_id=event.recurrence_id,
        location=event.location,
        status=_get_status(event),
        created=reliable_created(event),
    )
