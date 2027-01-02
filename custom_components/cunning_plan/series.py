"""Every change to an event that repeats (ADR-0004).

The amendment of 2026-12-31 says what happens to occurrences that have their
own component when their series changes. ical's ``EventStore`` treats series
differently per version and loses days and records on 14.x
(docs/upstream.md), so every edit and delete of a uid that has a series,
single occurrences included, builds the new components here and never goes
through the store.

A series is every component of its uid: one or more parts with an ``RRULE``
(a "this and future" edit splits off a part with ``RECURRENCE-ID`` and
``RRULE``, as ical 14.x does) and the overrides. Reading and writing agree on
two helpers: ``override_of`` (same uid and recurrence id, **no** ``RRULE``)
and ``part_for`` (the part that holds an occurrence). An occurrence without
an override takes type, fields, title and length from the part that holds
it.

An ``EXDATE`` of a part on the day of an override means "replaced by the
override"; any other ``EXDATE`` means the user deleted that day, and it stays
with the series even where the rule has no occurrence.

Lengths are wall-clock time (``duration``); the length ical computes itself
is elapsed time from 15.0.0 on (docs/upstream.md).

Imports nothing from Home Assistant; every time is compared as floating
local time, like the store keeps them.
"""

from __future__ import annotations

import copy
from collections.abc import Callable, Iterable, Mapping
from datetime import UTC, date, datetime, time, timedelta, tzinfo
from typing import Any

from ical.calendar import Calendar
from ical.event import Event
from ical.exceptions import CalendarParseError
from ical.store import EventStoreError
from ical.types import Range, Recur, RecurrenceId
from ical.types.recur import Frequency, Weekday, WeekdayValue
from ical.util import uid_factory

from .model import (
    PROGRESS_DONE,
    PROGRESS_PLANNED,
    PROGRESS_RUNNING,
    PROGRESS_SKIPPED,
    Metadata,
    find_metadata_property,
    read_metadata,
    replace_metadata,
)

RECORDED = frozenset({PROGRESS_RUNNING, PROGRESS_DONE, PROGRESS_SKIPPED})

# What an edit anchored on an occurrence with its own component passes on to
# it when the series keeps its times (ADR-0004): title and description; type
# and fields come through the metadata.
_ANCHOR_KEYS = ("summary", "description")

# Keys of ``changes`` that reschedule; everything else is copied to each part.
_SCHEDULE_KEYS = ("dtstart", "dtend", "rrule")

# Keys an edit of one occurrence never takes from ``changes``.
_IDENTITY_KEYS = ("uid", "recurrence_id", "rrule")

# Python's weekday() order.
_WEEKDAYS = (
    Weekday.MONDAY,
    Weekday.TUESDAY,
    Weekday.WEDNESDAY,
    Weekday.THURSDAY,
    Weekday.FRIDAY,
    Weekday.SATURDAY,
    Weekday.SUNDAY,
)


class UnreadableSeriesMetadataError(Exception):
    """The series carries metadata this version cannot read (ADR-0002)."""


class SeriesDayError(Exception):
    """The repetition cannot follow the series to another day (ADR-0004)."""

    def __init__(self, uid: str) -> None:
        """Name the series."""
        super().__init__(uid)
        self.uid = uid


# --- reading -----------------------------------------------------------------


def has_series(calendar: Calendar, uid: str) -> bool:
    """Return whether any component of ``uid`` repeats."""
    return any(e.uid == uid and e.rrule is not None for e in calendar.events)


def is_series_edit(
    calendar: Calendar, uid: str, recurrence_id: str | None, recurrence_range: Range
) -> bool:
    """Return whether an edit or delete names a series, not one occurrence."""
    if recurrence_id is not None and recurrence_range is not Range.THIS_AND_FUTURE:
        return False
    return has_series(calendar, uid)


def duration(event: Event, tz: tzinfo) -> timedelta:
    """The length of ``event`` on the wall clock.

    21:00 to 07:00 is ten hours, also on the night the clock changes.
    """
    if event.dtend is None:
        if event.duration is not None:
            return event.duration
        if isinstance(event.dtstart, datetime):
            return timedelta()
        return timedelta(days=1)
    return _as_datetime(_plain(event.dtend, tz)) - _as_datetime(
        _plain(event.dtstart, tz)
    )


def override_of(
    components: Iterable[Event], start: datetime, tz: tzinfo
) -> Event | None:
    """The override of the occurrence that originally starts at ``start``."""
    for event in components:
        if (
            event.rrule is None
            and event.recurrence_id
            and _rid_start(str(event.recurrence_id), tz) == start
        ):
            return event
    return None


def part_for(parts: list[Event], start: datetime, tz: tzinfo) -> Event:
    """The part that holds the occurrence originally starting at ``start``.

    ``parts`` are sorted by start. The latest part that starts at or before
    ``start`` and has an occurrence there; failing that, the latest that
    starts before it, or the first part.
    """
    candidates = [p for p in parts if _start(p, tz) <= start]
    for part in reversed(candidates):
        if _instance_at(part, start, tz) is not None:
            return part
    return candidates[-1] if candidates else parts[0]


def stored_event(
    calendar: Calendar, uid: str, recurrence_id: str | None, tz: tzinfo
) -> Event:
    """Return the stored component an edit of uid/recurrence_id starts from.

    The override of the occurrence, or the part that holds it. Raises
    ``EventStoreError`` for an unknown uid.
    """
    components = _components(calendar, uid)
    if not components:
        raise EventStoreError(f"No existing event with uid {uid}")
    parts = _parts(components, tz)
    if not parts:
        for event in components:
            if recurrence_id is not None and event.recurrence_id == recurrence_id:
                return event
        return next((e for e in components if e.recurrence_id is None), components[0])
    if recurrence_id is None:
        return parts[0]
    start = _rid_start(recurrence_id, tz)
    return override_of(components, start, tz) or part_for(parts, start, tz)


class WallClock:
    """Gives every expanded occurrence the wall-clock length of its part.

    ical 15.0.0 and later expand a series with elapsed time, so the night of
    a clock change would end an hour early or late (docs/upstream.md).
    """

    def __init__(self, events: Iterable[Event], tz: tzinfo) -> None:
        """Index the parts of every series in ``events``."""
        self._tz = tz
        self._parts: dict[str, list[Event]] = {}
        for event in events:
            if event.rrule is not None:
                self._parts.setdefault(event.uid, []).append(event)
        for parts in self._parts.values():
            parts.sort(key=lambda e: _start(e, tz))

    def __call__(self, event: Event) -> Event:
        """Return ``event`` with its end on the wall clock."""
        if (
            event.rrule is None
            or event.dtend is None
            or not isinstance(event.dtstart, datetime)
            or not (parts := self._parts.get(event.uid))
        ):
            return event
        start = _local(event.dtstart, self._tz)
        # By start only: walking every rule per occurrence would be quadratic.
        holding = [p for p in parts if _start(p, self._tz) <= start]
        part = holding[-1] if holding else parts[0]
        end = event.dtstart + duration(part, self._tz)
        if end == event.dtend:
            return event
        return event.model_copy(update={"dtend": end})


# --- one occurrence ------------------------------------------------------------


def edit_occurrence(
    calendar: Calendar,
    uid: str,
    recurrence_id: str,
    changes: Mapping[str, Any],
    *,
    tz: tzinfo,
    extras: list[Any] | None = None,
) -> None:
    """Change one occurrence of a series; the rest stays as it is.

    ``changes`` are keyword arguments of an ical ``Event`` with times already
    floating local; an ``rrule`` equal to the part's is ignored, as the panel
    sends it. ``extras`` replace the occurrence's. Raises ``EventStoreError``;
    the calendar is unchanged then.
    """
    components = _components(calendar, uid)
    parts = _parts(components, tz)
    if not parts:
        raise EventStoreError(f"No series with uid {uid}")
    start = _rid_start(recurrence_id, tz)
    part = part_for(parts, start, tz)
    rrule = changes.get("rrule")
    if rrule and part.rrule and rrule.as_rrule_str() != part.rrule.as_rrule_str():
        raise EventStoreError(f"Can't update single instance with rrule {rrule}")

    update = {k: v for k, v in changes.items() if k not in _IDENTITY_KEYS}
    if extras is not None:
        update["extras"] = extras
    replaced: dict[int, Event] = {}
    added: list[Event] = []
    current = override_of(components, start, tz)
    new_override = current is None
    if current is None:
        value = _instance_at(part, start, tz)
        if value is None or _excluded(part, value, tz):
            raise EventStoreError(
                f"No existing item with uid/recurrence_id: {uid}/{recurrence_id}"
            )
        current = _occurrence(part, value, tz)
        # As ical writes it: the part names the day it no longer shows.
        replaced[id(part)] = part.copy_and_validate(
            update={"exdate": [*part.exdate, value]}
        )
    if "dtend" in update and current.dtend is None:
        update["duration"] = None
    try:
        changed = current.copy_and_validate(update=update)
    except (CalendarParseError, ValueError) as err:
        raise EventStoreError(f"Invalid event: {err}") from err
    if new_override:
        added.append(changed)
    else:
        replaced[id(current)] = changed
    result = [replaced.get(id(e), e) for e in components] + added
    _replace_components(calendar, components, result)


def delete_occurrence(
    calendar: Calendar, uid: str, recurrence_id: str, tz: tzinfo
) -> None:
    """Remove the occurrence's override and leave an ``EXDATE`` in its part."""
    components = _components(calendar, uid)
    parts = _parts(components, tz)
    if not parts:
        raise EventStoreError(f"No series with uid {uid}")
    start = _rid_start(recurrence_id, tz)
    override = override_of(components, start, tz)
    part = part_for(parts, start, tz)
    value = _instance_at(part, start, tz)
    if override is None and (value is None or _excluded(part, value, tz)):
        raise EventStoreError(
            f"No existing item with uid/recurrence_id: {uid}/{recurrence_id}"
        )
    result = []
    for event in components:
        if event is override:
            continue
        if event is part and value is not None and not _excluded(part, value, tz):
            event = part.copy_and_validate(update={"exdate": [*part.exdate, value]})
        result.append(event)
    _replace_components(calendar, components, result)


def delete_from(calendar: Calendar, uid: str, recurrence_id: str, tz: tzinfo) -> None:
    """Delete "this and future": everything of the series from the anchor on.

    The part that holds the anchor ends before it, later parts go, and so
    does every override from the anchor on, recorded ones too (ADR-0004).
    Days the user deleted earlier stay excluded.
    """
    components = _components(calendar, uid)
    parts = _parts(components, tz)
    if not parts:
        raise EventStoreError(f"No series with uid {uid}")
    anchor = _rid_start(recurrence_id, tz)
    if override_of(components, anchor, tz) is None and all(
        _instance_at(p, anchor, tz) is None for p in parts
    ):
        raise EventStoreError(
            f"No existing item with uid/recurrence_id: {uid}/{recurrence_id}"
        )
    overrides = {
        id(e): _rid_start(str(e.recurrence_id), tz)
        for e in components
        if e.rrule is None and e.recurrence_id
    }
    removed = {start for start in overrides.values() if start >= anchor}
    result = []
    for event in components:
        if event.rrule is None:
            if overrides.get(id(event), anchor - timedelta(seconds=1)) < anchor:
                result.append(event)
        elif _start(event, tz) >= anchor:
            continue
        elif not _any_from(event, anchor, tz):
            result.append(event)
        else:
            head, _ = _split(event, _like(anchor, event.dtstart, tz), anchor, tz)
            assert head is not None
            result.append(
                head.copy_and_validate(
                    update={
                        "exdate": [
                            x for x in event.exdate if _local(x, tz) not in removed
                        ]
                    }
                )
            )
    _replace_components(calendar, components, result)


def delete_series(calendar: Calendar, uid: str) -> None:
    """Delete every component of ``uid``."""
    calendar.events[:] = [e for e in calendar.events if e.uid != uid]


# --- the whole series or "this and future" -------------------------------------


def edit_series(
    calendar: Calendar,
    uid: str,
    changes: Mapping[str, Any],
    *,
    recurrence_id: str | None,
    recurrence_range: Range,
    tz: tzinfo,
    change_metadata: Callable[[Metadata], None] | None = None,
) -> None:
    """Edit a whole series (no ``recurrence_id``) or "this and future".

    ``changes`` are the keyword arguments of an ical ``Event``, with times
    already floating local. ``change_metadata`` edits a copy of the series'
    metadata in place. Raises ``EventStoreError``, ``SeriesDayError`` and
    ``UnreadableSeriesMetadataError``; the calendar is unchanged then.
    """
    del recurrence_range  # every caller only gets here for a series range
    components = _components(calendar, uid)
    parts = _parts(components, tz)
    if not parts:
        raise EventStoreError(f"No series with uid {uid}")
    overrides = [e for e in components if e.rrule is None and e.recurrence_id]
    replaced = {_rid_start(str(o.recurrence_id), tz) for o in overrides}

    anchor_start = None if recurrence_id is None else _rid_start(recurrence_id, tz)
    anchor = None if anchor_start is None else override_of(overrides, anchor_start, tz)

    # The part the edit refers to and its occurrence that the given times
    # describe: the anchor, or the first occurrence for "all".
    if anchor_start is None:
        reference = parts[0]
        first = _rid_start(_rid_for(reference.dtstart), tz)
        shown = override_of(overrides, first, tz)
        anchor_value: datetime | date = reference.dtstart
    else:
        reference = part_for(parts, anchor_start, tz)
        shown = anchor
        found = _instance_at(reference, anchor_start, tz)
        if found is None:
            if anchor is None:
                raise EventStoreError(
                    f"No existing item with uid/recurrence_id: {uid}/{recurrence_id}"
                )
            found = _like(anchor_start, reference.dtstart, tz)
        anchor_value = found

    new_times = _new_times(changes, reference, anchor_value, shown, tz)
    rrule = changes.get("rrule") or None
    new_rrule = (
        rrule is not None
        and reference.rrule is not None
        and rrule.as_rrule_str() != reference.rrule.as_rrule_str()
    )

    # Split the part that holds the anchor; ``scope`` is what the edit changes.
    before: list[Event] = []
    scope = parts
    if anchor_start is not None and anchor_start > _start(parts[0], tz):
        index = next(i for i, p in enumerate(parts) if p is reference)
        before = parts[:index]
        scope = parts[index + 1 :]
        head, tail = _split(reference, anchor_value, anchor_start, tz)
        if head is not None:
            before.append(head)
        if tail is not None:
            scope.insert(0, tail)
        if not scope:
            raise EventStoreError(f"Nothing of the series {uid} from {recurrence_id}")
        if new_rrule and head is not None:
            rrule = _count_kept(rrule, reference, tail)

    def in_scope(override: Event) -> bool:
        return (
            anchor_start is None
            or _rid_start(str(override.recurrence_id), tz) >= anchor_start
        )

    properties = {k: v for k, v in changes.items() if k not in _SCHEDULE_KEYS}
    edited = [_with_properties(p, properties, change_metadata) for p in scope]
    kept: list[Event] = []
    if not (new_times or new_rrule):
        for override in overrides:
            if in_scope(override):
                override = _kept(override, override is anchor, changes, change_metadata)
            kept.append(override)
    else:
        # Days the user deleted stay deleted; replaced ones show the series
        # again unless their record is kept as a single event.
        excluded = {
            _local(value, tz).date()
            for part in scope
            for value in part.exdate
            if _local(value, tz) not in replaced
        }
        if new_rrule:
            # A new repetition keeps the deleted days by date.
            assert rrule is not None
            first_part = edited[0]
            if new_times:
                first_part = _moved([first_part], changes, tz)[0]
            edited = [first_part.copy_and_validate(update={"rrule": rrule})]
        else:
            # A move by days takes the deleted days of the occurrences it
            # moves along.
            offset = _day_offset(scope[0], changes, tz)
            if offset:
                moving = _instance_days(scope, excluded, tz)
                excluded = {d + offset if d in moving else d for d in excluded}
            edited = _moved(edited, changes, tz, uid=uid)
        for override in overrides:
            if not in_scope(override):
                kept.append(override)
            elif _recorded(override):
                kept.append(
                    override.copy_and_validate(
                        update={"uid": uid_factory(), "recurrence_id": None}
                    )
                )
                excluded.add(_rid_start(str(override.recurrence_id), tz).date())
            # A planned occurrence moved on its own follows the new series.
        edited = _with_exdates(edited, excluded, tz)

    result = [*before, *edited, *kept]
    _clear_series_records(result)
    _replace_components(calendar, components, result)


def change_links(
    calendar: Calendar,
    uid: str,
    recurrence_id: str | None,
    change: Callable[[Metadata], None],
    *,
    tz: tzinfo,
    create: bool,
) -> None:
    """Change ``source`` and ``group`` of an event (ADR-0008).

    Without ``recurrence_id`` every component of ``uid`` changes: the parts
    and the overrides, whose record stays. With one, only that occurrence;
    in a series it gets its own override. ``create`` gives an event without
    metadata an empty one first, otherwise it is left alone. Raises
    ``EventStoreError`` and ``UnreadableSeriesMetadataError``; the calendar is
    unchanged then.
    """
    components = _components(calendar, uid)
    if not components:
        raise EventStoreError(f"No existing event with uid {uid}")

    def changed_extras(event: Event) -> list[Any] | None:
        metadata = read_metadata(event.extras)
        if metadata is None:
            if find_metadata_property(event.extras):
                raise UnreadableSeriesMetadataError(uid)
            if not create:
                return None
            metadata = Metadata()
        before = copy.deepcopy((metadata.source, metadata.group, metadata.not_same))
        change(metadata)
        after = (metadata.source, metadata.group, metadata.not_same)
        if after == before and not create:
            return None
        return replace_metadata(event.extras, metadata)

    if recurrence_id is not None and has_series(calendar, uid):
        occurrence_times(calendar, uid, recurrence_id, tz)  # raises if unknown
        current = stored_event(calendar, uid, recurrence_id, tz)
        if (extras := changed_extras(current)) is not None:
            edit_occurrence(calendar, uid, recurrence_id, {}, tz=tz, extras=extras)
        return
    if recurrence_id is not None and not any(
        e.recurrence_id == recurrence_id for e in components
    ):
        raise EventStoreError(
            f"No existing item with uid/recurrence_id: {uid}/{recurrence_id}"
        )
    result = []
    any_changed = False
    for event in components:
        if (extras := changed_extras(event)) is not None:
            event = event.copy_and_validate(update={"extras": extras})
            any_changed = True
        result.append(event)
    if any_changed:
        _replace_components(calendar, components, result)


def occurrence_times(
    calendar: Calendar, uid: str, recurrence_id: str | None, tz: tzinfo
) -> tuple[datetime | date, datetime | date]:
    """Start and end the occurrence shows, as stored (floating local).

    Without ``recurrence_id`` the first occurrence of a series. Raises
    ``EventStoreError`` for an unknown event or occurrence.
    """
    components = _components(calendar, uid)
    if not components:
        raise EventStoreError(f"No existing event with uid {uid}")
    parts = _parts(components, tz)
    event: Event | None
    if not parts:
        event = next(
            (e for e in components if e.recurrence_id == recurrence_id),
            None if recurrence_id is not None else components[0],
        )
    elif recurrence_id is None:
        event = parts[0]
    else:
        start = _rid_start(recurrence_id, tz)
        event = override_of(components, start, tz)
        if event is None:
            part = part_for(parts, start, tz)
            value = _instance_at(part, start, tz)
            if value is not None and not _excluded(part, value, tz):
                return value, value + duration(part, tz)
    if event is None:
        raise EventStoreError(
            f"No existing item with uid/recurrence_id: {uid}/{recurrence_id}"
        )
    return event.dtstart, event.dtstart + duration(event, tz)


def new_times(
    changes: Mapping[str, Any],
    times: tuple[datetime | date, datetime | date],
    tz: tzinfo,
) -> bool:
    """Whether the start or end in ``changes`` differs from ``times``."""
    return any(
        changes.get(key) and not _same(changes[key], value, tz)
        for key, value in zip(("dtstart", "dtend"), times, strict=True)
    )


def clear_record(metadata: Metadata) -> None:
    """Remove what only a single occurrence may carry (ADR-0004)."""
    metadata.progress = PROGRESS_PLANNED
    metadata.reason = None
    metadata.planned_start = None
    metadata.planned_end = None


# --- helpers -------------------------------------------------------------------


def _components(calendar: Calendar, uid: str) -> list[Event]:
    return [e for e in calendar.events if e.uid == uid]


def _parts(components: Iterable[Event], tz: tzinfo) -> list[Event]:
    return sorted(
        (e for e in components if e.rrule is not None), key=lambda e: _start(e, tz)
    )


def _occurrence(part: Event, value: datetime | date, tz: tzinfo) -> Event:
    """A new override of ``part`` for its occurrence at ``value``."""
    update: dict[str, Any] = {
        "dtstart": value,
        "recurrence_id": _rid_for(value),
        "rrule": None,
        "rdate": [],
        "exdate": [],
    }
    if part.dtend is not None:
        update["dtend"] = value + duration(part, tz)
    return part.copy_and_validate(update=update)


def _excluded(part: Event, value: datetime | date, tz: tzinfo) -> bool:
    local = _local(value, tz)
    return any(_local(x, tz) == local for x in part.exdate)


def _any_from(part: Event, start: datetime, tz: tzinfo) -> bool:
    """Whether ``part`` has an occurrence at or after ``start``."""
    return any(_local(value, tz) >= start for value in _instances(part))


def _with_properties(
    part: Event,
    properties: Mapping[str, Any],
    change_metadata: Callable[[Metadata], None] | None,
) -> Event:
    update = dict(properties)
    if change_metadata is not None:
        update["extras"] = _changed_extras(part, change_metadata)
    return part.copy_and_validate(update=update) if update else part


def _changed_extras(
    part: Event, change_metadata: Callable[[Metadata], None]
) -> list[Any]:
    metadata = read_metadata(part.extras)
    if metadata is None:
        if find_metadata_property(part.extras):
            raise UnreadableSeriesMetadataError(part.uid)
        metadata = Metadata()
    change_metadata(metadata)
    clear_record(metadata)
    return replace_metadata(part.extras, metadata)


def _kept(
    override: Event,
    is_anchor: bool,
    changes: Mapping[str, Any],
    change_metadata: Callable[[Metadata], None] | None,
) -> Event:
    """The override as it was; the anchor also takes title and type."""
    if not is_anchor:
        return override
    update: dict[str, Any] = {k: changes[k] for k in _ANCHOR_KEYS if k in changes}
    metadata = read_metadata(override.extras)
    if change_metadata is not None and metadata is not None:
        record = (
            metadata.progress,
            metadata.reason,
            metadata.planned_start,
            metadata.planned_end,
        )
        change_metadata(metadata)
        (
            metadata.progress,
            metadata.reason,
            metadata.planned_start,
            metadata.planned_end,
        ) = record
        update["extras"] = replace_metadata(override.extras, metadata)
    return override.copy_and_validate(update=update) if update else override


def _recorded(event: Event) -> bool:
    """Running, done or skipped; unreadable metadata counts too, to keep it."""
    metadata = read_metadata(event.extras)
    if metadata is None:
        return find_metadata_property(event.extras) is not None
    return metadata.progress in RECORDED


def _clear_series_records(events: list[Event]) -> None:
    for event in events:
        if event.rrule is None:
            continue
        metadata = read_metadata(event.extras)
        if metadata is None or (
            metadata.progress == PROGRESS_PLANNED
            and metadata.reason is None
            and metadata.planned_start is None
            and metadata.planned_end is None
        ):
            continue
        clear_record(metadata)
        event.extras = replace_metadata(event.extras, metadata)


def _split(
    part: Event, anchor_value: datetime | date, anchor_start: datetime, tz: tzinfo
) -> tuple[Event | None, Event | None]:
    """Cut ``part`` before the anchor: the head keeps the earlier days.

    ``COUNT`` and ``UNTIL`` are set here so that both halves together hold
    exactly the occurrences of ``part``; ical 14.x miscounts when the new
    start is later (docs/upstream.md).
    """
    assert part.rrule is not None
    earlier = []
    for value in _instances(part):
        if _local(value, tz) >= anchor_start:
            break
        earlier.append(value)
    if not earlier:
        return None, part
    rrule = part.rrule
    if rrule.count:
        head_rrule = rrule.model_copy(update={"count": len(earlier), "until": None})
        rest = rrule.count - len(earlier)
        tail_rrule = rrule.model_copy(update={"count": rest}) if rest > 0 else None
    else:
        last = earlier[-1]
        if isinstance(last, datetime) and last.tzinfo is not None:
            last = last.astimezone(UTC)
        head_rrule = rrule.model_copy(update={"until": last})
        tail_rrule = rrule.model_copy()
    head = part.copy_and_validate(
        update={
            "rrule": head_rrule,
            "exdate": [x for x in part.exdate if _local(x, tz) < anchor_start],
        }
    )
    if tail_rrule is None or (
        rrule.until is not None and _local(rrule.until, tz) < anchor_start
    ):
        return head, None
    update: dict[str, Any] = {
        "dtstart": anchor_value,
        "recurrence_id": _rid_for(anchor_value),
        "rrule": tail_rrule,
        "exdate": [x for x in part.exdate if _local(x, tz) >= anchor_start],
    }
    if part.dtend is not None:
        update["dtend"] = anchor_value + duration(part, tz)
    return head, part.copy_and_validate(update=update)


def _count_kept(rrule: Recur | None, part: Event, tail: Event | None) -> Recur | None:
    """The new rule of "this and future" with ``COUNT`` read as the card does.

    The card sends the count it showed, which is the split part's total. An
    unchanged count keeps that total, earlier occurrences included, so the new
    rule takes what is left; another number counts from the anchor on.
    """
    if rrule is None or part.rrule is None:
        return rrule
    if not rrule.count or rrule.count != part.rrule.count:
        return rrule
    left = tail.rrule.count if tail is not None and tail.rrule is not None else 0
    if not left:
        return rrule
    return rrule.model_copy(update={"count": left})


def _day_offset(reference: Event, changes: Mapping[str, Any], tz: tzinfo) -> timedelta:
    """How many days the edit moves the first occurrence of ``reference``."""
    old_start = _plain(reference.dtstart, tz)
    new_start = changes.get("dtstart") or old_start
    return _day(new_start) - _day(old_start)


def _moved(
    parts: list[Event],
    changes: Mapping[str, Any],
    tz: tzinfo,
    *,
    uid: str | None = None,
) -> list[Event]:
    """Move every part to the new time of day; the first to the given times.

    The day offset and the time of day come from the first part, so a part
    split off earlier keeps its own days. With ``uid``, a weekly ``BYDAY``
    rule follows the first part to its new weekday; a rule that cannot
    raises ``SeriesDayError``.
    """
    reference = parts[0]
    old_start = _plain(reference.dtstart, tz)
    new_start = changes.get("dtstart") or old_start
    new_end = changes.get("dtend") or new_start + duration(reference, tz)
    if isinstance(new_start, datetime) != isinstance(new_end, datetime):
        raise EventStoreError("Start and end must both be dates or both times")
    length = new_end - new_start
    day_offset = _day(new_start) - _day(old_start)
    old_day = _day(old_start)
    moved = []
    for part in parts:
        start = _plain(part.dtstart, tz)
        if isinstance(new_start, datetime):
            value: datetime | date = datetime.combine(
                _day(start) + day_offset, new_start.time()
            )
        else:
            value = _day(start) + day_offset
        shift = _as_datetime(value) - _as_datetime(start)
        if isinstance(value, datetime) and isinstance(part.dtstart, datetime):
            value = _like(value, part.dtstart, tz)
        update: dict[str, Any] = {"dtstart": value}
        if part.recurrence_id:
            update["recurrence_id"] = _rid_for(value)
        if part.dtend is not None or part.duration is None:
            update["dtend"] = value + length
        else:
            update["duration"] = length
        rrule = part.rrule
        if rrule is not None and uid is not None and day_offset:
            adapted = _adapted_rule(rrule, old_day, old_day + day_offset)
            if adapted is None:
                if part is reference:
                    raise SeriesDayError(uid)
            else:
                rrule = adapted
        if rrule is not None and rrule.until is not None:
            rrule = rrule.model_copy(
                update={"until": _shifted_until(rrule, value, shift, tz)}
            )
        if rrule is not part.rrule:
            update["rrule"] = rrule
        moved.append(part.copy_and_validate(update=update))
    return moved


def _adapted_rule(rrule: Recur, old_day: date, new_day: date) -> Recur | None:
    """``rrule`` for a series moved from ``old_day`` to ``new_day``.

    A rule without ``BY`` parts follows its start by itself. A weekly
    ``BYDAY`` rule swaps the old weekday for the new one and keeps the
    others. Anything else cannot be adapted: ``None``.
    """
    others = (
        rrule.by_month_day,
        rrule.by_month,
        rrule.by_setpos,
        rrule.by_year_day,
        rrule.by_week_no,
    )
    if not rrule.by_weekday and not any(others):
        return rrule
    if rrule.freq is not Frequency.WEEKLY or any(others):
        return None
    if old_day.weekday() == new_day.weekday():
        return rrule
    old = _WEEKDAYS[old_day.weekday()]
    new = _WEEKDAYS[new_day.weekday()]
    if any(v.occurrence for v in rrule.by_weekday) or all(
        v.weekday != old for v in rrule.by_weekday
    ):
        return None
    weekdays: list[Weekday] = []
    for value in rrule.by_weekday:
        weekday = new if value.weekday == old else value.weekday
        if weekday not in weekdays:
            weekdays.append(weekday)
    return rrule.model_copy(
        update={"by_weekday": [WeekdayValue(weekday=w) for w in weekdays]}
    )


def _shifted_until(
    rrule: Recur, start: datetime | date, shift: timedelta, tz: tzinfo
) -> datetime | date:
    """``UNTIL`` moved with the start, so it keeps the same days."""
    until = rrule.until
    assert until is not None
    if not isinstance(start, datetime):
        return _day(_as_datetime(_plain(until, tz)) + shift)
    if isinstance(until, datetime):
        return until + shift
    value = datetime.combine(until, time()) + shift
    if start.tzinfo is not None:
        return value.replace(tzinfo=tz).astimezone(UTC)
    return value


def _instance_days(parts: list[Event], days: set[date], tz: tzinfo) -> set[date]:
    """The local ``days`` on which one of ``parts`` has an occurrence."""
    if not days:
        return set()
    last = max(days)
    found = set()
    for part in parts:
        for value in _instances(part):
            day = _local(value, tz).date()
            if day > last:
                break
            if day in days:
                found.add(day)
    return found


def _with_exdates(parts: list[Event], days: set[date], tz: tzinfo) -> list[Event]:
    """Give each part an ``EXDATE`` for the excluded days in its range.

    A part's range runs from its first day to the next part's; days before
    the first part go to the first. Each value has the part's time of day,
    so it hides the occurrence if the rule has one on that day.
    """
    starts = [_start(p, tz).date() for p in parts]
    result = []
    for index, part in enumerate(parts):
        low = starts[index] if index else date.min
        high = starts[index + 1] if index + 1 < len(parts) else date.max
        values = [_exdate_on(part, d, tz) for d in sorted(days) if low <= d < high]
        result.append(part.copy_and_validate(update={"exdate": values}))
    return result


def _exdate_on(part: Event, day: date, tz: tzinfo) -> datetime | date:
    if not isinstance(part.dtstart, datetime):
        return day
    local = datetime.combine(day, _local(part.dtstart, tz).time())
    return _like(local, part.dtstart, tz)


def _instances(part: Event) -> Iterable[datetime | date]:
    """The occurrences of ``part`` before ``EXDATE`` takes any out."""
    return part.model_copy(update={"exdate": []}).as_rrule() or ()


def _instance_at(part: Event, start: datetime, tz: tzinfo) -> datetime | date | None:
    for value in _instances(part):
        local = _local(value, tz)
        if local == start:
            return value
        if local > start:
            return None
    return None


def _new_times(
    changes: Mapping[str, Any],
    part: Event,
    occurrence: datetime | date,
    shown: Event | None,
    tz: tzinfo,
) -> bool:
    """Whether the given start/end differ from what the edited one shows.

    The panel always sends times; of a moved occurrence they would move the
    whole rest of the series.
    """
    given = {k: changes[k] for k in ("dtstart", "dtend") if changes.get(k)}
    if not given:
        return False
    pairs: list[tuple[Any, Any]] = [(occurrence, occurrence + duration(part, tz))]
    if shown is not None:
        pairs.append((shown.dtstart, shown.dtstart + duration(shown, tz)))
    return not any(
        all(
            _same(given[key], value, tz)
            for key, value in zip(("dtstart", "dtend"), pair, strict=True)
            if key in given
        )
        for pair in pairs
    )


def _same(a: Any, b: Any, tz: tzinfo) -> bool:
    if isinstance(a, datetime) != isinstance(b, datetime):
        return False
    return _local(a, tz) == _local(b, tz)


def _start(event: Event, tz: tzinfo) -> datetime:
    return _local(event.dtstart, tz)


def _rid_for(value: datetime | date) -> str:
    """The recurrence id ical gives an occurrence: floating, as on the wall."""
    if isinstance(value, datetime):
        return value.replace(tzinfo=None).strftime("%Y%m%dT%H%M%S")
    return value.strftime("%Y%m%d")


def _rid_value(recurrence_id: str) -> datetime | date | None:
    try:
        return RecurrenceId.to_value(recurrence_id)
    except CalendarParseError, ValueError:
        return None


def _rid_start(recurrence_id: str, tz: tzinfo) -> datetime:
    value = _rid_value(recurrence_id)
    if value is None:
        raise EventStoreError(f"Invalid recurrence id {recurrence_id}")
    return _local(value, tz)


def _local(value: datetime | date, tz: tzinfo) -> datetime:
    """A naive local datetime; floating times already are local."""
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value
        return value.astimezone(tz).replace(tzinfo=None)
    return datetime.combine(value, time())


def _plain(value: datetime | date, tz: tzinfo) -> datetime | date:
    """A date stays a date; a datetime becomes naive local."""
    return _local(value, tz) if isinstance(value, datetime) else value


def _as_datetime(value: datetime | date) -> datetime:
    return value if isinstance(value, datetime) else datetime.combine(value, time())


def _day(value: datetime | date) -> date:
    return value.date() if isinstance(value, datetime) else value


def _like(value: datetime, template: datetime | date, tz: tzinfo) -> datetime | date:
    """A naive local ``value`` in the form of ``template``."""
    if not isinstance(template, datetime):
        return value.date()
    if template.tzinfo is None:
        return value
    return value.replace(tzinfo=tz).astimezone(template.tzinfo)


def _replace_components(calendar: Calendar, old: list[Event], new: list[Event]) -> None:
    """Swap the series' components in place of the first of them."""
    old_ids = {id(e) for e in old}
    events: list[Event] = []
    for event in calendar.events:
        if id(event) not in old_ids:
            events.append(event)
        elif new:
            events.extend(new)
            new = []
    calendar.events[:] = events
