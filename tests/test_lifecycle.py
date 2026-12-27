"""The rules of ADR-0004, without a running Home Assistant."""

from __future__ import annotations

from datetime import date, datetime, timedelta

import pytest
from homeassistant.util import dt as dt_util

from custom_components.typed_calendar import lifecycle
from custom_components.typed_calendar.model import TypedCalendarEvent

UTC = dt_util.UTC


def _at(day: int, hour: int, minute: int = 0, second: int = 0) -> datetime:
    return datetime(2027, 1, day, hour, minute, second, tzinfo=UTC)


def _event(
    start: datetime | date,
    end: datetime | date,
    progress: str | None = "planned",
    *,
    uid: str = "e1",
    event_type: str | None = "sleep",
    fields: dict[str, str] | None = None,
    planned_start: datetime | date | None = None,
    planned_end: datetime | date | None = None,
    reason: str | None = None,
) -> TypedCalendarEvent:
    return TypedCalendarEvent(
        start=start,
        end=end,
        summary="Sleep",
        uid=uid,
        event_type=event_type,
        fields=fields or {},
        progress=progress,
        planned_start=planned_start,
        planned_end=planned_end,
        reason=reason,
    )


# Night sleep, planned 21:00 to 07:00.
PLAN_START = _at(11, 21)
PLAN_END = _at(12, 7)
NIGHT = _event(PLAN_START, PLAN_END)


# --- start -----------------------------------------------------------------


@pytest.mark.parametrize("at", [_at(11, 20, 30), _at(11, 21, 40)])
def test_early_and_late_start(at: datetime) -> None:
    """``start`` becomes the actual start, ``end`` stays the plan."""
    change = lifecycle.start(NIGHT, at)
    assert change == lifecycle.Change(
        start=at,
        end=PLAN_END,
        progress="running",
        planned_start=PLAN_START,
        planned_end=PLAN_END,
        reason=None,
    )


@pytest.mark.parametrize("at", [_at(12, 7), _at(12, 8, 30)])
def test_start_at_or_after_the_planned_end_keeps_the_duration(at: datetime) -> None:
    """The end moves to the actual start plus the planned duration."""
    change = lifecycle.start(NIGHT, at)
    assert change is not None
    assert change.start == at
    assert change.end == at + timedelta(hours=10)
    assert (change.planned_start, change.planned_end) == (PLAN_START, PLAN_END)


@pytest.mark.parametrize("progress", ["running", "done"])
def test_repeated_start_changes_nothing(progress: str) -> None:
    """Starting a running (or finished) event is harmless."""
    started = _event(
        _at(11, 21, 10),
        PLAN_END,
        progress,
        planned_start=PLAN_START,
        planned_end=PLAN_END,
    )
    assert lifecycle.start(started, _at(11, 22)) is None


def test_start_keeps_a_stored_plan() -> None:
    """The plan is stored once: a plan already there is never replaced."""
    moved = _event(
        _at(11, 22),
        _at(12, 8),
        planned_start=PLAN_START,
        planned_end=PLAN_END,
    )
    change = lifecycle.start(moved, _at(11, 22, 5))
    assert change is not None
    assert (change.planned_start, change.planned_end) == (PLAN_START, PLAN_END)
    assert change.end == _at(12, 8)


def test_start_of_a_skipped_event_clears_the_reason() -> None:
    """It took place after all."""
    skipped = _event(PLAN_START, PLAN_END, "skipped", reason="ill")
    change = lifecycle.start(skipped, _at(11, 21))
    assert change is not None
    assert change.progress == "running"
    assert change.reason is None


def test_start_with_a_time_in_the_past() -> None:
    """A reported time is used as given, also long before now."""
    change = lifecycle.start(NIGHT, _at(11, 21, 5))
    assert change is not None
    assert change.start == _at(11, 21, 5)


def test_start_of_an_all_day_event_makes_it_timed() -> None:
    """ical needs both ends of the same kind; the plan keeps the dates."""
    day = _event(date(2027, 1, 11), date(2027, 1, 12))
    change = lifecycle.start(day, _at(11, 9))
    assert change is not None
    assert change.start == _at(11, 9)
    assert change.end == dt_util.start_of_local_day(date(2027, 1, 12))
    assert change.planned_start == date(2027, 1, 11)
    assert change.planned_end == date(2027, 1, 12)


# --- finish ----------------------------------------------------------------

RUNNING = _event(
    _at(11, 21, 10),
    PLAN_END,
    "running",
    planned_start=PLAN_START,
    planned_end=PLAN_END,
)


@pytest.mark.parametrize("at", [_at(12, 6, 15), _at(12, 7, 45)])
def test_early_and_late_finish(at: datetime) -> None:
    """Both times are actual; the plan stays."""
    change = lifecycle.finish(RUNNING, at)
    assert change == lifecycle.Change(
        start=_at(11, 21, 10),
        end=at,
        progress="done",
        planned_start=PLAN_START,
        planned_end=PLAN_END,
        reason=None,
    )


@pytest.mark.parametrize("at", [_at(11, 21, 10), _at(11, 21, 10, 30), _at(11, 21, 5)])
def test_finish_within_a_minute_lasts_one_minute(at: datetime) -> None:
    """A finished event lasts at least one minute."""
    change = lifecycle.finish(RUNNING, at)
    assert change is not None
    assert change.end == _at(11, 21, 11)


def test_repeated_finish_changes_nothing() -> None:
    """Finishing a done event is harmless."""
    done = _event(
        _at(11, 21, 10),
        _at(12, 6, 15),
        "done",
        planned_start=PLAN_START,
        planned_end=PLAN_END,
    )
    assert lifecycle.finish(done, _at(12, 7)) is None


def test_finish_of_an_event_never_started_stores_the_plan() -> None:
    """With a uid, a planned event can be finished; its start stays the plan."""
    change = lifecycle.finish(NIGHT, _at(12, 6))
    assert change is not None
    assert change.start == PLAN_START
    assert change.end == _at(12, 6)
    assert (change.planned_start, change.planned_end) == (PLAN_START, PLAN_END)


# --- skip ------------------------------------------------------------------


def test_skip_keeps_the_times_and_stores_no_plan() -> None:
    """Skipping changes progress and reason only."""
    change = lifecycle.skip(NIGHT, "ill")
    assert change == lifecycle.Change(
        start=PLAN_START,
        end=PLAN_END,
        progress="skipped",
        planned_start=None,
        planned_end=None,
        reason="ill",
    )
    assert lifecycle.skip(NIGHT, None) is not None


def test_repeated_skip() -> None:
    """The same skip again changes nothing; a new reason replaces the old one."""
    skipped = _event(PLAN_START, PLAN_END, "skipped", reason="ill")
    assert lifecycle.skip(skipped, None) is None
    assert lifecycle.skip(skipped, "ill") is None
    change = lifecycle.skip(skipped, "away")
    assert change is not None
    assert change.reason == "away"


# --- finding the event -----------------------------------------------------


def test_nothing_planned() -> None:
    """No candidate: start creates a running event of one hour."""
    assert lifecycle.pick_to_start([], _at(11, 21)) is None
    assert lifecycle.pick_to_finish([]) is None
    assert lifecycle.unplanned(_at(11, 14)) == (_at(11, 14), _at(11, 15))


def test_two_candidates_closest_wins() -> None:
    """The planned start closest to the time wins, on both sides."""
    nap = _event(_at(11, 19), _at(11, 20), uid="nap")
    night = _event(PLAN_START, PLAN_END, uid="night")
    assert lifecycle.pick_to_start([nap, night], _at(11, 20, 10)) is night
    assert lifecycle.pick_to_start([nap, night], _at(11, 19, 50)) is nap
    # On a tie the earlier one wins.
    assert lifecycle.pick_to_start([night, nap], _at(11, 20)) is nap


def test_tolerance() -> None:
    """Three hours by default, inclusive; a given tolerance replaces it."""
    assert lifecycle.pick_to_start([NIGHT], _at(11, 18)) is NIGHT
    assert lifecycle.pick_to_start([NIGHT], _at(11, 17, 59)) is None
    narrow = timedelta(minutes=30)
    assert lifecycle.pick_to_start([NIGHT], _at(11, 20, 30), narrow) is NIGHT
    assert lifecycle.pick_to_start([NIGHT], _at(11, 20, 29), narrow) is None


def test_an_event_that_covers_the_time_is_a_candidate() -> None:
    """Outside the tolerance, but under way according to the plan."""
    assert lifecycle.pick_to_start([NIGHT], _at(12, 3)) is NIGHT
    assert lifecycle.pick_to_start([NIGHT], _at(12, 6, 59)) is NIGHT
    assert lifecycle.pick_to_start([NIGHT], _at(12, 3), timedelta(0)) is NIGHT
    # The planned end is exclusive.
    assert lifecycle.pick_to_start([NIGHT], _at(12, 7)) is None


def test_only_planned_events_are_started_or_skipped() -> None:
    """Running, done, skipped and untyped events are no candidates."""
    for progress in ("running", "done", "skipped", None):
        event = _event(PLAN_START, PLAN_END, progress)
        assert lifecycle.pick_to_start([event], PLAN_START) is None


def test_finish_takes_the_most_recently_started_running_event() -> None:
    """Planned and done events are ignored."""
    older = _event(_at(11, 20), _at(11, 23), "running", uid="older")
    newer = _event(_at(11, 21), _at(12, 7), "running", uid="newer")
    done = _event(_at(11, 22), _at(11, 23), "done", uid="done")
    planned = _event(_at(11, 22), _at(11, 23), uid="planned")
    assert lifecycle.pick_to_finish([newer, older, done, planned]) is newer


def test_matches_type_and_fields() -> None:
    """Every given field value has to match; other fields do not matter."""
    event = _event(PLAN_START, PLAN_END, fields={"who": "person.alex", "room": "kids"})
    assert lifecycle.matches(event, "sleep")
    assert lifecycle.matches(event, "sleep", {"who": "person.alex"})
    assert not lifecycle.matches(event, "sleep", {"who": "person.sam"})
    assert not lifecycle.matches(event, "mowing")
    assert lifecycle.matches(event, None, {"room": "kids"})


# --- trigger edges (ADR-0005) ----------------------------------------------


def _edges(event: TypedCalendarEvent) -> tuple[datetime | None, datetime | None]:
    return (
        lifecycle.edge_time(event, lifecycle.EDGE_START),
        lifecycle.edge_time(event, lifecycle.EDGE_END),
    )


def _applied(change: lifecycle.Change | None) -> TypedCalendarEvent:
    assert change is not None
    return _event(
        change.start,
        change.end,
        change.progress,
        planned_start=change.planned_start,
        planned_end=change.planned_end,
    )


def test_edges_of_a_planned_event_are_the_plan() -> None:
    assert _edges(NIGHT) == (PLAN_START, PLAN_END)


@pytest.mark.parametrize(
    ("actual_start", "actual_end", "edges"),
    [
        # Started late, finished late: the plan both times.
        (_at(11, 21, 20), _at(12, 7, 30), (PLAN_START, PLAN_END)),
        # Started early, finished early: the actual times.
        (_at(11, 20, 30), _at(12, 6, 30), (_at(11, 20, 30), _at(12, 6, 30))),
    ],
)
def test_edges_are_the_earlier_of_plan_and_actual(
    actual_start: datetime, actual_end: datetime, edges: tuple[datetime, datetime]
) -> None:
    running = _applied(lifecycle.start(NIGHT, actual_start))
    assert _edges(running) == (edges[0], PLAN_END)
    done = _applied(lifecycle.finish(running, actual_end))
    assert _edges(done) == edges


def test_started_after_the_planned_end_keeps_the_planned_edges() -> None:
    running = _applied(lifecycle.start(NIGHT, _at(12, 8)))
    assert _edges(running) == (PLAN_START, PLAN_END)


def test_skipped_event_has_no_edges() -> None:
    assert _edges(_event(PLAN_START, PLAN_END, "skipped")) == (None, None)


def test_untyped_event_edges_are_its_times() -> None:
    event = _event(PLAN_START, PLAN_END, None, event_type=None)
    assert _edges(event) == (PLAN_START, PLAN_END)


def test_all_day_edges_are_local_midnight() -> None:
    event = _event(date(2027, 1, 11), date(2027, 1, 12))
    assert _edges(event) == (
        dt_util.start_of_local_day(date(2027, 1, 11)),
        dt_util.start_of_local_day(date(2027, 1, 12)),
    )
