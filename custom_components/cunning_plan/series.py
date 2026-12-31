"""Edits and deletes of a whole series or "this and future" (ADR-0004).

The amendment of 2026-12-31 says what happens to occurrences that have their
own component (an override, ``RECURRENCE-ID`` without ``RRULE``) when their
series changes. ical's ``EventStore.edit`` treats series edits differently
per version and loses days on 14.x (docs/upstream.md), so a series edit
builds the new components here and never goes through the store.

A series is every component of its uid: one or more parts with an ``RRULE``
(a "this and future" edit splits off a part with ``RECURRENCE-ID`` and
``RRULE``, as ical 14.x does) and the overrides. An ``EXDATE`` of a part on
the day of an override means "replaced by the override"; any other
``EXDATE`` means the user deleted that day.

Imports nothing from Home Assistant; every time is compared as floating
local time, like the store keeps them.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping
from datetime import UTC, date, datetime, time, timedelta, tzinfo
from typing import Any

from ical.calendar import Calendar
from ical.event import Event
from ical.exceptions import CalendarParseError
from ical.store import EventStoreError
from ical.types import Range, Recur, RecurrenceId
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
    metadata in place. Raises ``EventStoreError`` and
    ``UnreadableSeriesMetadataError``; the calendar is unchanged then.
    """
    del recurrence_range  # every caller only gets here for a series range
    components = [e for e in calendar.events if e.uid == uid]
    parts = sorted(
        (e for e in components if e.rrule is not None), key=lambda e: _start(e, tz)
    )
    if not parts:
        raise EventStoreError(f"No series with uid {uid}")
    overrides = [e for e in components if e.rrule is None and e.recurrence_id]
    replaced = {_rid_start(str(o.recurrence_id), tz) for o in overrides}

    anchor_start = None if recurrence_id is None else _rid_start(recurrence_id, tz)
    anchor = next(
        (
            o
            for o in overrides
            if anchor_start is not None
            and _rid_start(str(o.recurrence_id), tz) == anchor_start
        ),
        None,
    )

    # The part the edit refers to and its occurrence that the given times
    # describe: the anchor, or the first occurrence for "all".
    if anchor_start is None:
        reference = parts[0]
        first = _rid_start(_rid_for(reference.dtstart), tz)
        shown = next(
            (o for o in overrides if _rid_start(str(o.recurrence_id), tz) == first),
            None,
        )
        anchor_value: datetime | date = reference.dtstart
    else:
        reference = _part_for(parts, anchor_start, tz)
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
            assert rrule is not None
            first_part = edited[0]
            if new_times:
                first_part = _moved([first_part], changes, tz)[0]
            edited = [first_part.copy_and_validate(update={"rrule": rrule})]
        else:
            edited = _moved(edited, changes, tz)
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
        edited = [
            part.copy_and_validate(update={"exdate": _on_days(part, excluded, tz)})
            for part in edited
        ]

    result = [*before, *edited, *kept]
    _clear_series_records(result)
    _replace_components(calendar, components, result)


def delete_series_range(
    calendar: Calendar, uid: str, recurrence_id: str, tz: tzinfo
) -> None:
    """Remove what a "this and future" delete leaves of the range.

    Runs after ``EventStore.delete``, which only removes the override of the
    named occurrence itself; later ones would stay as orphans.
    """
    start = _rid_start(recurrence_id, tz)
    calendar.events[:] = [
        e
        for e in calendar.events
        if not (
            e.uid == uid
            and e.recurrence_id
            and _rid_start(str(e.recurrence_id), tz) >= start
        )
    ]


def clear_record(metadata: Metadata) -> None:
    """Remove what only a single occurrence may carry (ADR-0004)."""
    metadata.progress = PROGRESS_PLANNED
    metadata.reason = None
    metadata.planned_start = None
    metadata.planned_end = None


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
        update["dtend"] = anchor_value + part.computed_duration
    return head, part.copy_and_validate(update=update)


def _moved(parts: list[Event], changes: Mapping[str, Any], tz: tzinfo) -> list[Event]:
    """Move every part to the new time of day; the first to the given times.

    The day offset and the time of day come from the first part, so a part
    split off earlier keeps its own days.
    """
    reference = parts[0]
    old_start = _plain(reference.dtstart, tz)
    new_start = changes.get("dtstart") or old_start
    new_end = changes.get("dtend") or new_start + reference.computed_duration
    if isinstance(new_start, datetime) != isinstance(new_end, datetime):
        raise EventStoreError("Start and end must both be dates or both times")
    duration = new_end - new_start
    day_offset = _day(new_start) - _day(old_start)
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
            update["dtend"] = value + duration
        else:
            update["duration"] = duration
        if part.rrule is not None and part.rrule.until is not None:
            update["rrule"] = part.rrule.model_copy(
                update={"until": _shifted_until(part.rrule, value, shift, tz)}
            )
        moved.append(part.copy_and_validate(update=update))
    return moved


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


def _on_days(part: Event, days: set[date], tz: tzinfo) -> list[datetime | date]:
    """Every occurrence of ``part`` on one of the local ``days``."""
    if not days:
        return []
    last = max(days)
    found = []
    for value in _instances(part):
        day = _local(value, tz).date()
        if day > last:
            break
        if day in days:
            found.append(value)
    return found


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
    pairs: list[tuple[Any, Any]] = [(occurrence, occurrence + part.computed_duration)]
    if shown is not None:
        pairs.append((shown.dtstart, shown.dtstart + shown.computed_duration))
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


def _part_for(parts: list[Event], anchor_start: datetime, tz: tzinfo) -> Event:
    """The series part that holds the edited occurrence."""
    holding = [e for e in parts if _start(e, tz) <= anchor_start]
    return holding[-1] if holding else parts[0]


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
