"""Edits and deletes of a whole series or "this and future" (ADR-0004).

The amendment of 2026-12-31 says what happens to occurrences that have their
own component (an override, ``RECURRENCE-ID`` without ``RRULE``) when their
series changes. ical's ``EventStore`` treats them differently per version
(docs/upstream.md), so they are taken out of the calendar before the store
edits the series, and put back, detached or dropped here afterwards.

Imports nothing from Home Assistant; every time is compared as floating
local time, like the store keeps them.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping
from datetime import date, datetime, time, tzinfo
from typing import Any

from ical.calendar import Calendar
from ical.event import Event
from ical.exceptions import CalendarParseError
from ical.store import EventStore, EventStoreError
from ical.types import Range, RecurrenceId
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


class UnreadableSeriesMetadataError(Exception):
    """The series carries metadata this version cannot read (ADR-0002)."""


def is_series_edit(
    calendar: Calendar, uid: str, recurrence_id: str | None, recurrence_range: Range
) -> bool:
    """Return whether an edit or delete names a series, not one occurrence."""
    if recurrence_id is not None and recurrence_range is not Range.THIS_AND_FUTURE:
        return False
    return any(e.uid == uid and e.rrule is not None for e in calendar.events)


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
    metadata in place. Raises ``EventStoreError`` from the store and
    ``UnreadableSeriesMetadataError``; the calendar is unchanged then.
    """
    components = [e for e in calendar.events if e.uid == uid]
    parts = [e for e in components if e.rrule is not None]
    overrides = [e for e in components if e.rrule is None and e.recurrence_id]
    anchor_start = None if recurrence_id is None else _rid_start(recurrence_id, tz)
    part = _part_for(parts, anchor_start, tz)
    anchor = next(
        (o for o in overrides if recurrence_id and o.recurrence_id == recurrence_id),
        None,
    )
    in_scope = [
        o
        for o in overrides
        if anchor_start is None or _rid_start(str(o.recurrence_id), tz) >= anchor_start
    ]

    new_times = _new_times(changes, part, recurrence_id, anchor, tz)
    new_rrule = (
        (rrule := changes.get("rrule")) is not None
        and part.rrule is not None
        and rrule.as_rrule_str() != part.rrule.as_rrule_str()
    )
    reschedules = new_times or new_rrule

    store_changes = dict(changes)
    if not new_times:
        # The panel always sends times: of a moved occurrence they would move
        # the whole rest of the series.
        store_changes.pop("dtstart", None)
        store_changes.pop("dtend", None)
    new_whole_rrule = None
    if not new_rrule:
        store_changes.pop("rrule", None)
    elif recurrence_id is None:
        # ical 14.x refuses a new RRULE for the whole series (docs/upstream.md);
        # it is set on the edited series below instead.
        new_whole_rrule = store_changes.pop("rrule")
    if change_metadata is not None:
        store_changes["extras"] = _changed_extras(part, change_metadata)

    # Days excluded in the edited range stay excluded when the times move.
    excluded_days = [
        day
        for day in (_local(value, tz).date() for value in part.exdate)
        if anchor_start is None or day >= anchor_start.date()
    ]

    count = None if new_rrule else _count_from(part, anchor_start, tz)

    snapshot = list(calendar.events)
    copies = {id(e): e.model_copy(deep=True) for e in components}
    try:
        _replace(calendar, [e for e in calendar.events if id(e) not in _ids(overrides)])
        known = _ids(calendar.events)
        EventStore(calendar).edit(
            uid,
            Event(**store_changes),
            recurrence_id=recurrence_id,
            recurrence_range=recurrence_range,
        )
        new_parts = [
            e for e in calendar.events if id(e) not in known and e.rrule is not None
        ]
        if not new_parts:
            raise EventStoreError(f"Editing the series {uid} left no series")
        # "This and future" may fork a part with a new uid (ical 16); the
        # latest new part is the one that holds the edited range.
        target = max(new_parts, key=lambda e: _part_start(e, tz))
        if new_whole_rrule is not None:
            target.rrule = new_whole_rrule.model_copy(deep=True)
        elif count is not None and target.rrule is not None and target.rrule.count:
            target.rrule.count = count
        if new_times and changes.get("dtend") and target.dtend is not None:
            # ical 14.x realigns the end of "this and future" to the old
            # duration and drops the new end (docs/upstream.md).
            target.dtend = changes["dtend"]

        for override in overrides:
            if id(override) not in _ids(in_scope):
                calendar.events.append(override)
            elif not reschedules:
                calendar.events.append(
                    _kept(
                        override,
                        target.uid,
                        override is anchor,
                        changes,
                        change_metadata,
                    )
                )
            elif _recorded(override):
                calendar.events.append(
                    override.copy_and_validate(
                        update={"uid": uid_factory(), "recurrence_id": None}
                    )
                )
                _exclude_day(
                    target,
                    _rid_start(str(override.recurrence_id), tz).date(),
                    tz,
                )
            # A planned occurrence moved on its own follows the new series.
        if reschedules:
            for day in excluded_days:
                _exclude_day(target, day, tz)
        _clear_series_records(calendar, {uid, target.uid})
    except BaseException:
        _replace(calendar, [copies.get(id(e), e) for e in snapshot])
        raise


def delete_series_range(
    calendar: Calendar, uid: str, recurrence_id: str, tz: tzinfo
) -> None:
    """Remove what a "this and future" delete leaves of the range.

    Runs after ``EventStore.delete``, which only removes the override of the
    named occurrence itself; later ones would stay as orphans.
    """
    start = _rid_start(recurrence_id, tz)
    _replace(
        calendar,
        [
            e
            for e in calendar.events
            if not (
                e.uid == uid
                and e.recurrence_id
                and _rid_start(str(e.recurrence_id), tz) >= start
            )
        ],
    )


def clear_record(metadata: Metadata) -> None:
    """Remove what only a single occurrence may carry (ADR-0004)."""
    metadata.progress = PROGRESS_PLANNED
    metadata.reason = None
    metadata.planned_start = None
    metadata.planned_end = None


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
    uid: str,
    is_anchor: bool,
    changes: Mapping[str, Any],
    change_metadata: Callable[[Metadata], None] | None,
) -> Event:
    """The override as it was, linked to the series that now holds its day."""
    update: dict[str, Any] = {}
    if override.uid != uid:
        update["uid"] = uid
    if is_anchor:
        update.update({k: changes[k] for k in _ANCHOR_KEYS if k in changes})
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


def _clear_series_records(calendar: Calendar, uids: set[str]) -> None:
    for event in calendar.events:
        if event.uid not in uids or event.rrule is None:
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


def _count_from(part: Event, anchor_start: datetime | None, tz: tzinfo) -> int | None:
    """The ``COUNT`` a "this and future" part needs to keep every occurrence.

    ical 14.x subtracts every occurrence before the part's *new* start, so a
    later time loses the last night (docs/upstream.md). ``None`` when there
    is nothing to correct.
    """
    if (
        anchor_start is None
        or part.rrule is None
        or not part.rrule.count
        or part.dtstart is None
    ):
        return None
    before = 0
    for value in part.rrule.as_rrule(part.dtstart):
        if _local(value, tz) >= anchor_start:
            break
        before += 1
    return part.rrule.count - before if part.rrule.count > before else None


def _exclude_day(series: Event, day: date, tz: tzinfo) -> None:
    """Add an ``EXDATE`` for every occurrence of ``series`` on a local day."""
    occurrences = series.as_rrule() or ()
    found = []
    for value in occurrences:
        current = _local(value, tz).date()
        if current > day:
            break
        if current == day:
            found.append(value)
    series.exdate.extend(found)


def _new_times(
    changes: Mapping[str, Any],
    part: Event,
    recurrence_id: str | None,
    anchor: Event | None,
    tz: tzinfo,
) -> bool:
    """Whether the given start/end differ from what the edited one shows."""
    given = {k: changes[k] for k in ("dtstart", "dtend") if changes.get(k)}
    if not given:
        return False
    shown: list[tuple[Any, Any]] = []
    if recurrence_id is None:
        shown.append((part.dtstart, part.dtstart + part.computed_duration))
    else:
        start = _rid_value(recurrence_id)
        if start is not None:
            shown.append((start, start + part.computed_duration))
        if anchor is not None:
            shown.append((anchor.dtstart, anchor.dtstart + anchor.computed_duration))
    return not any(
        all(
            _same(given[key], value, tz)
            for key, value in zip(("dtstart", "dtend"), pair, strict=True)
            if key in given
        )
        for pair in shown
    )


def _same(a: Any, b: Any, tz: tzinfo) -> bool:
    if isinstance(a, datetime) != isinstance(b, datetime):
        return False
    return _local(a, tz) == _local(b, tz)


def _part_for(parts: list[Event], anchor_start: datetime | None, tz: tzinfo) -> Event:
    """The series component that holds the edited occurrence."""
    ordered = sorted(parts, key=lambda e: _part_start(e, tz))
    if anchor_start is None:
        return next((e for e in ordered if e.recurrence_id is None), ordered[0])
    holding = [e for e in ordered if _part_start(e, tz) <= anchor_start]
    return holding[-1] if holding else ordered[0]


def _part_start(event: Event, tz: tzinfo) -> datetime:
    if event.recurrence_id:
        return _rid_start(str(event.recurrence_id), tz)
    return _local(event.dtstart, tz)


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


def _ids(events: Iterable[Event]) -> set[int]:
    return {id(e) for e in events}


def _replace(calendar: Calendar, events: list[Event]) -> None:
    calendar.events[:] = events
