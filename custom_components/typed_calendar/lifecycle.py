"""Plan and actual times: the rules of ADR-0004 as pure functions.

Imports nothing from Home Assistant except ``CalendarEvent`` (through
``model``) and ``homeassistant.util.dt``, so it is tested without a running
instance. The functions read events as the calendar shows them and say what
the one occurrence becomes; writing it is up to the caller.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from homeassistant.util import dt as dt_util

from .model import (
    PROGRESS_DONE,
    PROGRESS_PLANNED,
    PROGRESS_RUNNING,
    PROGRESS_SKIPPED,
    TypedCalendarEvent,
)

# All three values are set by ADR-0004.
DEFAULT_TOLERANCE = timedelta(hours=3)
UNPLANNED_DURATION = timedelta(hours=1)
MIN_DURATION = timedelta(minutes=1)


@dataclass(frozen=True, kw_only=True)
class Change:
    """What one occurrence becomes: its times and the progress metadata."""

    start: datetime | date
    end: datetime | date
    progress: str
    planned_start: datetime | date | None
    planned_end: datetime | date | None
    reason: str | None


@dataclass(frozen=True, kw_only=True)
class ProgressChange:
    """One occurrence whose stored progress was changed by a write.

    ``event`` is the occurrence as the calendar shows it afterwards. Both
    progresses are the stored ones, never the computed ``auto_done``; an
    untyped event counts as ``planned`` and a newly added one has ``None``.
    """

    event: TypedCalendarEvent
    from_progress: str | None
    to_progress: str


EDGE_START = "start"
EDGE_END = "end"


def edge_time(event: TypedCalendarEvent, edge: str) -> datetime | None:
    """The moment the event starts or ends for the triggers (ADR-0005).

    It is the earlier of the planned and the actual time, so an event that
    is started or finished late keeps its planned edge, and one that is
    started or finished early moves its edge forward. ``start``/``end`` are
    the plan until something is recorded, so they cover both. A skipped
    event has no edges; an all-day event's edge is local midnight.
    """
    if event.progress == PROGRESS_SKIPPED:
        return None
    if edge == EDGE_START:
        shown, planned = event.start, event.planned_start
    else:
        shown, planned = event.end, event.planned_end
    moment = as_datetime(shown)
    if planned is not None:
        moment = min(moment, as_datetime(planned))
    return moment


def matches(
    event: TypedCalendarEvent,
    event_type: str | None,
    fields: Mapping[str, str] | None = None,
) -> bool:
    """Whether the event has the type and every one of the field values."""
    if event_type is not None and event.event_type != event_type:
        return False
    return all(event.fields.get(key) == value for key, value in (fields or {}).items())


def pick_to_start(
    events: Iterable[TypedCalendarEvent],
    at: datetime,
    tolerance: timedelta = DEFAULT_TOLERANCE,
) -> TypedCalendarEvent | None:
    """Return the ``planned`` event to start or skip at ``at``.

    A candidate starts within ``tolerance`` of ``at`` or covers ``at``; the
    one whose planned start is closest wins, the earlier one on a tie.
    """
    candidates = []
    for event in events:
        if event.progress != PROGRESS_PLANNED:
            continue
        start, end = as_datetime(event.start), as_datetime(event.end)
        if abs(start - at) <= tolerance or start <= at < end:
            candidates.append((abs(start - at), start, event))
    if not candidates:
        return None
    return min(candidates, key=lambda item: (item[0], item[1]))[2]


def pick_to_finish(events: Iterable[TypedCalendarEvent]) -> TypedCalendarEvent | None:
    """Return the ``running`` event that was started most recently."""
    running = [event for event in events if event.progress == PROGRESS_RUNNING]
    if not running:
        return None
    return max(running, key=lambda event: as_datetime(event.start))


def start(event: TypedCalendarEvent, at: datetime) -> Change | None:
    """Start the event at ``at``; ``None`` if it is running or done already.

    The plan is stored once: an event that carries one keeps it. If ``at``
    is at or after the planned end, the end moves to ``at`` plus the
    planned duration. An all-day event becomes a timed one.
    """
    if event.progress in (PROGRESS_RUNNING, PROGRESS_DONE):
        return None
    planned_start, planned_end = _plan(event)
    end = as_datetime(event.end)
    if at >= end:
        end = at + (as_datetime(planned_end) - as_datetime(planned_start))
    return Change(
        start=at,
        end=end,
        progress=PROGRESS_RUNNING,
        planned_start=planned_start,
        planned_end=planned_end,
        reason=None,
    )


def finish(event: TypedCalendarEvent, at: datetime) -> Change | None:
    """Finish the event at ``at``; ``None`` if it is done already.

    The actual start stays; an event that was never started keeps its
    planned start as the best known one. A finished event lasts at least
    one minute.
    """
    if event.progress == PROGRESS_DONE:
        return None
    planned_start, planned_end = _plan(event)
    actual_start = as_datetime(event.start)
    return Change(
        start=actual_start,
        end=max(at, actual_start + MIN_DURATION),
        progress=PROGRESS_DONE,
        planned_start=planned_start,
        planned_end=planned_end,
        reason=None,
    )


def skip(event: TypedCalendarEvent, reason: str | None) -> Change | None:
    """Skip the event; times and a stored plan stay as they are.

    ``None`` if it is skipped already and no new reason is given.
    """
    if event.progress == PROGRESS_SKIPPED and reason in (None, event.reason):
        return None
    return Change(
        start=event.start,
        end=event.end,
        progress=PROGRESS_SKIPPED,
        planned_start=event.planned_start,
        planned_end=event.planned_end,
        reason=reason,
    )


def unplanned(at: datetime) -> tuple[datetime, datetime]:
    """Start and provisional end of an event started with nothing planned."""
    return at, at + UNPLANNED_DURATION


def as_datetime(value: datetime | date) -> datetime:
    """Return a local aware datetime; a date is the start of that day."""
    if isinstance(value, datetime):
        return dt_util.as_local(value)
    return dt_util.start_of_local_day(value)


def _plan(event: TypedCalendarEvent) -> tuple[datetime | date, datetime | date]:
    """The stored plan, or the event's times while none is stored."""
    if event.planned_start is not None and event.planned_end is not None:
        return event.planned_start, event.planned_end
    return event.start, event.end
