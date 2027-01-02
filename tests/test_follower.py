"""Linked events follow their foreign calendar (ADR-0008, #61)."""

from __future__ import annotations

import datetime
import logging
from collections.abc import Callable
from pathlib import Path
from types import MappingProxyType
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from homeassistant.components.calendar import (
    DATA_COMPONENT,
    CalendarEntity,
    CalendarEvent,
)
from homeassistant.config_entries import ConfigSubentry
from homeassistant.const import EVENT_STATE_CHANGED
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.trigger import (
    async_initialize_triggers,
    async_validate_trigger_config,
)
from homeassistant.util import dt as dt_util
from ical.calendar_stream import IcsCalendarStream
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.cunning_plan.const import DOMAIN
from custom_components.cunning_plan.follower import (
    FOLLOW_AHEAD,
    MISSING_AFTER,
    FollowKind,
    ForeignEvent,
    Linked,
    pair,
    plan,
)
from custom_components.cunning_plan.model import read_metadata

UTC = datetime.UTC
ZURICH = ZoneInfo("Europe/Zurich")

# --- pairing, pure -----------------------------------------------------------


def _linked(
    start: datetime.datetime | datetime.date,
    *,
    uid: str = "ours",
    recurrence_id: str | None = None,
    end: datetime.datetime | datetime.date | None = None,
    progress: str = "planned",
    missing: bool = False,
    source_uid: str = "theirs",
    source_recurrence_id: str | None = None,
    location: str | None = None,
) -> Linked:
    if recurrence_id is None and isinstance(start, datetime.datetime):
        recurrence_id = start.strftime("%Y%m%dT%H%M%S")
    return Linked(
        uid=uid,
        recurrence_id=recurrence_id,
        start=start,
        end=end if end is not None else start + datetime.timedelta(hours=1),
        location=location,
        progress=progress,
        missing=missing,
        source_uid=source_uid,
        source_recurrence_id=source_recurrence_id,
    )


def _foreign(
    start: datetime.datetime | datetime.date,
    *,
    uid: str = "theirs",
    recurrence_id: str | None = "",
    end: datetime.datetime | datetime.date | None = None,
    location: str | None = None,
) -> ForeignEvent:
    if recurrence_id == "":
        # Google's own id of an occurrence: not a date to parse
        # (docs/upstream.md).
        recurrence_id = f"g7x_{start:%Y%m%dT%H%M%S}Z"
    return ForeignEvent(
        uid=uid,
        recurrence_id=recurrence_id,
        start=start,
        end=end if end is not None else start + datetime.timedelta(hours=1),
        location=location,
    )


def _at(day: int, hour: int, minute: int = 0, tz: datetime.tzinfo = UTC):
    return datetime.datetime(2027, 1, day, hour, minute, tzinfo=tz)


def _paired(ours: list[Linked], theirs: list[ForeignEvent], tz=UTC):
    result = pair(ours, theirs, tz)
    return {
        occurrence.start: (
            result[occurrence.key].start if occurrence.key in result else None
        )
        for occurrence in ours
    }


def test_pair_same_day_first() -> None:
    """Each day's occurrence follows the one of that day, moved or not."""
    ours = [_linked(_at(day, 9)) for day in (11, 12, 13)]
    theirs = [_foreign(_at(11, 9)), _foreign(_at(12, 15)), _foreign(_at(13, 7))]
    assert _paired(ours, theirs) == {
        _at(11, 9): _at(11, 9),
        _at(12, 9): _at(12, 15),
        _at(13, 9): _at(13, 7),
    }


def test_pair_moved_to_another_day() -> None:
    """Left over on both sides: the nearest start, at most three days apart."""
    ours = [_linked(_at(11, 9)), _linked(_at(12, 9)), _linked(_at(20, 9))]
    theirs = [_foreign(_at(11, 9)), _foreign(_at(14, 8)), _foreign(_at(26, 9))]
    assert _paired(ours, theirs) == {
        _at(11, 9): _at(11, 9),
        _at(12, 9): _at(14, 8),  # two days later
        _at(20, 9): None,  # six days apart
    }


def test_pair_same_day_wins_over_nearer_start() -> None:
    """The occurrence of the same day leads, even if another one is nearer."""
    ours = [_linked(_at(11, 23)), _linked(_at(12, 23))]
    theirs = [_foreign(_at(12, 1)), _foreign(_at(12, 22))]
    assert _paired(ours, theirs) == {
        _at(11, 23): _at(12, 1),
        _at(12, 23): _at(12, 22),
    }


def test_pair_more_foreign_occurrences() -> None:
    """Extra foreign occurrences are not added to ours."""
    ours = [_linked(_at(11, 9)), _linked(_at(13, 9))]
    theirs = [_foreign(_at(day, 9)) for day in (11, 12, 13, 14)]
    result = pair(ours, theirs, UTC)
    assert len(result) == 2
    assert _paired(ours, theirs) == {_at(11, 9): _at(11, 9), _at(13, 9): _at(13, 9)}


def test_pair_fewer_foreign_occurrences() -> None:
    """An occurrence without a partner is missing."""
    ours = [_linked(_at(day, 9)) for day in (11, 12, 13)]
    theirs = [_foreign(_at(11, 9)), _foreign(_at(13, 9))]
    assert _paired(ours, theirs) == {
        _at(11, 9): _at(11, 9),
        _at(12, 9): None,
        _at(13, 9): _at(13, 9),
    }


def test_pair_only_the_linked_uid() -> None:
    ours = [_linked(_at(11, 9))]
    theirs = [_foreign(_at(11, 9), uid="someone-else")]
    assert _paired(ours, theirs) == {_at(11, 9): None}


def test_pair_a_single_event_wherever_it_moves() -> None:
    """A foreign single event has one uid: it is followed by its uid."""
    ours = [_linked(_at(11, 9), recurrence_id=None)]
    ours = [
        Linked(**{**ours[0].__dict__, "recurrence_id": None})  # a single event
    ]
    theirs = [_foreign(_at(25, 9), recurrence_id=None)]
    assert _paired(ours, theirs) == {_at(11, 9): _at(25, 9)}


def test_pair_one_occurrence_by_its_recurrence_id() -> None:
    """Linked to one occurrence: exactly that one, compared as text."""
    target = _foreign(_at(14, 9))
    ours = [
        _linked(_at(11, 9), source_recurrence_id=target.recurrence_id),
        _linked(_at(11, 9), uid="other-event", source_recurrence_id="g7x_unknown"),
    ]
    theirs = [_foreign(_at(11, 9)), target]
    result = pair(ours, theirs, UTC)
    assert result == {ours[0].key: target}


def test_pair_a_week_with_a_clock_change() -> None:
    """21:00 local every night is 20:00 UTC before and 19:00 UTC after."""
    days = range(25, 32)  # the clock moves forward on 2027-03-28

    def local(day: int, hour: int) -> datetime.datetime:
        return datetime.datetime(2027, 3, day, hour, tzinfo=ZURICH)

    ours = [_linked(local(day, 21)) for day in days]
    theirs = [
        _foreign(
            local(day, 21).astimezone(UTC),
            end=(local(day, 7) + datetime.timedelta(days=1)).astimezone(UTC),
        )
        for day in days
    ]
    # The last night moves to 22:00.
    theirs[-1] = _foreign(local(31, 22).astimezone(UTC))
    assert _paired(ours, theirs, ZURICH) == {
        local(day, 21): (local(day, 21) if day != 31 else local(31, 22)) for day in days
    }
    ours = [
        Linked(
            **{**o.__dict__, "end": local(o.start.day, 7) + datetime.timedelta(days=1)}
        )
        for o in ours
    ]
    changes, missing = plan(
        ours,
        theirs,
        missing_since={},
        now=local(24, 12),
        tz=ZURICH,
    )
    assert missing == {}
    assert [(c.kind, c.start) for c in changes] == [
        (FollowKind.MOVE, local(31, 22).astimezone(UTC))
    ]


def test_plan_follows_only_planned() -> None:
    ours = [
        _linked(_at(11, 9), progress="planned"),
        _linked(_at(12, 9), progress="running"),
        _linked(_at(13, 9), progress="done"),
        _linked(_at(14, 9), progress="skipped"),
    ]
    theirs = [_foreign(_at(day, 10)) for day in (11, 12, 13, 14)]
    changes, _ = plan(ours, theirs, missing_since={}, now=_at(10, 0), tz=UTC)
    assert [(c.kind, c.recurrence_id, c.start) for c in changes] == [
        (FollowKind.MOVE, "20270111T090000", _at(11, 10))
    ]


def test_plan_nothing_changed_nothing_to_do() -> None:
    ours = [_linked(_at(11, 9), location="Front lawn")]
    theirs = [_foreign(_at(11, 9), location="Front lawn")]
    assert plan(ours, theirs, missing_since={}, now=_at(10, 0), tz=UTC) == ([], {})


def test_plan_gone_twice_fifteen_minutes_apart() -> None:
    ours = [_linked(_at(11, 9)), _linked(_at(12, 9), progress="done")]
    first = _at(10, 0)
    changes, missing = plan(ours, [], missing_since={}, now=first, tz=UTC)
    assert changes == []
    assert missing == {ours[0].key: first}  # recorded ones are never missed

    soon = first + datetime.timedelta(minutes=5)
    changes, missing = plan(ours, [], missing_since=missing, now=soon, tz=UTC)
    assert changes == []
    assert missing == {ours[0].key: first}

    later = first + MISSING_AFTER
    changes, missing = plan(ours, [], missing_since=missing, now=later, tz=UTC)
    assert [(c.kind, c.recurrence_id) for c in changes] == [
        (FollowKind.SKIP, "20270111T090000")
    ]
    assert missing == {}


def test_plan_back_in_between_starts_over() -> None:
    ours = [_linked(_at(11, 9))]
    first = _at(10, 0)
    _, missing = plan(ours, [], missing_since={}, now=first, tz=UTC)
    _, missing = plan(
        ours,
        [_foreign(_at(11, 9))],
        missing_since=missing,
        now=first + MISSING_AFTER,
        tz=UTC,
    )
    assert missing == {}
    changes, _ = plan(
        ours, [], missing_since=missing, now=first + 2 * MISSING_AFTER, tz=UTC
    )
    assert changes == []


def test_plan_returns_what_was_skipped_as_gone() -> None:
    ours = [
        _linked(_at(11, 9), progress="skipped", missing=True),
        _linked(_at(12, 9), progress="skipped"),  # skipped by the user
    ]
    theirs = [_foreign(_at(11, 9)), _foreign(_at(12, 10))]
    changes, _ = plan(ours, theirs, missing_since={}, now=_at(10, 0), tz=UTC)
    assert [(c.kind, c.start) for c in changes] == [(FollowKind.RETURN, _at(11, 9))]


def test_plan_others_keep_their_partners() -> None:
    """Read wide, a deleted occurrence is not taken for its neighbour's."""
    gone = _linked(_at(13, 9), progress="skipped", missing=True)
    others = [_linked(_at(day, 9), progress="done") for day in (12, 14)]
    theirs = [_foreign(_at(12, 9)), _foreign(_at(14, 9))]
    changes, _ = plan([gone], theirs, missing_since={}, now=_at(20, 0), tz=UTC)
    assert [c.kind for c in changes] == [FollowKind.RETURN]  # the neighbour
    changes, _ = plan(
        [gone], theirs, missing_since={}, now=_at(20, 0), tz=UTC, others=others
    )
    assert changes == []


def test_pair_a_series_read_over_years() -> None:
    """Three years of a daily series pair day by day, and quickly."""
    start = datetime.datetime(2027, 1, 1, 9, tzinfo=UTC)
    days = [start + datetime.timedelta(days=n) for n in range(3 * 365)]
    ours = [_linked(day) for day in days]
    theirs = [_foreign(day + datetime.timedelta(hours=2)) for day in days]
    result = pair(ours, theirs, UTC)
    assert len(result) == len(ours)
    assert all(
        result[o.key].start == o.start + datetime.timedelta(hours=2) for o in ours
    )


def test_pair_never_before_the_series_began() -> None:
    """A dropped first day is gone, not moved back into the past (#243)."""
    ours = [_linked(_at(day, 9)) for day in (13, 14)]
    theirs = [_foreign(_at(day, 9)) for day in (10, 11, 12, 14)]
    assert _paired(ours, theirs) == {_at(13, 9): None, _at(14, 9): _at(14, 9)}


def test_pair_first_days_moved_forward_together() -> None:
    """Two days in a row moved two days forward are followed, not gone."""
    ours = [_linked(_at(day, 9)) for day in (12, 13, 19, 20)]
    theirs = [_foreign(_at(day, 9)) for day in (10, 11, 17, 18)]
    assert None not in _paired(ours, theirs).values()
    # Only the first week moved; the second pairs by its days.
    theirs = [_foreign(_at(day, 9)) for day in (10, 11, 19, 20)]
    assert None not in _paired(ours, theirs).values()


def test_pair_a_first_day_moved_forward() -> None:
    """The first day of a series moved to the day before is still followed."""
    ours = [_linked(_at(day, 9)) for day in (13, 20)]
    theirs = [_foreign(_at(day, 9)) for day in (6, 12, 20)]
    assert _paired(ours, theirs) == {_at(13, 9): _at(12, 9), _at(20, 9): _at(20, 9)}


# --- with Home Assistant -----------------------------------------------------

ALEX = "calendar.alex"
ALEX_ID = "subentry_alex"
FAMILY = "calendar.family"
GOOGLE_UID = "g7x@google.com"


class FakeCalendar(CalendarEntity):
    """A calendar of another integration, as Google's would answer."""

    _attr_name = "Family"
    _attr_should_poll = False

    def __init__(self) -> None:
        self.entity_id = FAMILY
        self.events: list[CalendarEvent] = []
        self.error: Exception | None = None
        self.reads = 0
        self.windows: list[tuple[datetime.datetime, datetime.datetime]] = []

    @property
    def event(self) -> CalendarEvent | None:
        return None

    async def async_get_events(
        self,
        hass: HomeAssistant,
        start_date: datetime.datetime,
        end_date: datetime.datetime,
    ) -> list[CalendarEvent]:
        self.reads += 1
        self.windows.append((start_date, end_date))
        if self.error is not None:
            raise self.error
        return [
            event
            for event in self.events
            if event.start_datetime_local < end_date
            and event.end_datetime_local > start_date
        ]


def _subentry(subentry_id: str, subentry_type: str, title: str, **data: Any):
    return ConfigSubentry(
        data=MappingProxyType(data),
        subentry_id=subentry_id,
        subentry_type=subentry_type,
        title=title,
        unique_id=None,
    )


@pytest.fixture
def config_entry(hass: HomeAssistant) -> MockConfigEntry:
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry("t_mowing", "event_type", "Mowing", key="mowing", name="Mowing"),
        _subentry(ALEX_ID, "calendar", "Alex", name="Alex", types=[]),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


@pytest.fixture
async def loaded(hass: HomeAssistant, config_entry: MockConfigEntry, freezer) -> None:
    """The entry is set up at 08:00 UTC on 2027-01-12."""
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2027-01-12T08:00:00+00:00")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()


@pytest.fixture
async def family(hass: HomeAssistant, loaded: None) -> FakeCalendar:
    """The foreign calendar, loaded."""
    fake = FakeCalendar()
    await hass.data[DATA_COMPONENT].async_add_entities([fake])
    await hass.async_block_till_done()
    return fake


def _event(
    start: datetime.datetime | datetime.date,
    end: datetime.datetime | datetime.date,
    *,
    recurrence_id: str | None = None,
    location: str | None = None,
) -> CalendarEvent:
    return CalendarEvent(
        start=start,
        end=end,
        summary="Family thing",
        uid=GOOGLE_UID,
        recurrence_id=recurrence_id,
        location=location,
    )


async def _settle(hass: HomeAssistant) -> None:
    await hass.async_block_till_done(wait_background_tasks=True)


async def _later(hass: HomeAssistant, freezer, minutes: int = 15) -> None:
    """Let the 15-minute read run."""
    now = dt_util.utcnow() + datetime.timedelta(minutes=minutes)
    freezer.move_to(now)
    async_fire_time_changed(hass, now)
    await _settle(hass)


async def _call(hass: HomeAssistant, service: str, **data: Any) -> Any:
    response = await hass.services.async_call(
        DOMAIN,
        service,
        {"entity_id": ALEX, **data},
        blocking=True,
        return_response=service in ("create_event", "get_events", "start_event"),
    )
    await _settle(hass)
    return response


async def _mowing(hass: HomeAssistant, start: str, end: str, **data: Any) -> str:
    response = await _call(
        hass,
        "create_event",
        summary="Mow",
        event_type="mowing",
        start_date_time=start,
        end_date_time=end,
        **data,
    )
    return response["uid"]


async def _link(hass: HomeAssistant, uid: str, **data: Any) -> None:
    await _call(
        hass, "link_event", uid=uid, with_calendar=FAMILY, with_uid=GOOGLE_UID, **data
    )


async def _ours(hass: HomeAssistant) -> list[dict[str, Any]]:
    response = await _call(
        hass,
        "get_events",
        start_date_time="2027-01-01 00:00:00",
        end_date_time="2027-03-01 00:00:00",
    )
    return response[ALEX]["events"]


def _revision(hass: HomeAssistant) -> int:
    return hass.states.get(ALEX).attributes["revision"]


def _file(hass: HomeAssistant):
    path = Path(hass.config.path(".storage", f"cunning_plan.{ALEX_ID}.ics"))
    return IcsCalendarStream.calendar_from_ics(path.read_text(encoding="utf-8"))


def _utc(text: str) -> datetime.datetime:
    value = dt_util.parse_datetime(text)
    assert value is not None
    return value


async def test_time_and_location_follow(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = [
        _event(
            _utc("2027-01-13T09:00:00+00:00"),
            _utc("2027-01-13T10:00:00+00:00"),
            location="Front lawn",
        )
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")

    await _link(hass, uid)  # read right after linking
    [event] = await _ours(hass)
    assert event["location"] == "Front lawn"
    assert event["source"]["missing"] is False

    family.events = [
        _event(
            _utc("2027-01-13T11:00:00+00:00"),
            _utc("2027-01-13T12:30:00+00:00"),
            location="Back yard",
        )
    ]
    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert (event["start"], event["end"]) == (
        "2027-01-13T11:00:00+00:00",
        "2027-01-13T12:30:00+00:00",
    )
    assert event["location"] == "Back yard"
    # Ours stays ours.
    assert event["summary"] == "Mow"
    assert event["event_type"] == "mowing"
    assert event["progress"] == "planned"


async def test_nothing_is_written_when_nothing_changed(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    revision = _revision(hass)
    reads = family.reads

    await _later(hass, freezer)
    await _later(hass, freezer)
    assert family.reads == reads + 2
    assert _revision(hass) == revision


async def test_one_read_per_foreign_calendar(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    for day in (13, 14, 15):
        uid = await _mowing(hass, f"2027-01-{day} 09:00:00", f"2027-01-{day} 10:00:00")
        await _link(hass, uid)
    reads = family.reads
    await _later(hass, freezer)
    assert family.reads == reads + 1


async def test_all_day(hass: HomeAssistant, family: FakeCalendar, freezer) -> None:
    family.events = [_event(datetime.date(2027, 1, 14), datetime.date(2027, 1, 15))]
    uid = await _mowing(hass, "2027-01-14 09:00:00", "2027-01-14 10:00:00")
    await _link(hass, uid)
    [event] = await _ours(hass)
    assert (event["start"], event["end"]) == ("2027-01-14", "2027-01-15")

    family.events = [_event(datetime.date(2027, 1, 15), datetime.date(2027, 1, 17))]
    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert (event["start"], event["end"]) == ("2027-01-15", "2027-01-17")


def _google_series(days: range, hour: int = 9) -> list[CalendarEvent]:
    return [
        _event(
            _utc(f"2027-01-{day}T{hour:02}:00:00+00:00"),
            _utc(f"2027-01-{day}T{hour + 1:02}:00:00+00:00"),
            recurrence_id=f"g7x_202701{day}T{hour:02}0000Z",
        )
        for day in days
    ]


async def _series(hass: HomeAssistant) -> str:
    return await _mowing(
        hass,
        "2027-01-13 09:00:00",
        "2027-01-13 10:00:00",
        rrule="FREQ=DAILY;COUNT=5",
    )


async def test_single_occurrence_of_a_series_changed(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = _google_series(range(13, 18))
    uid = await _series(hass)
    await _link(hass, uid)
    revision = _revision(hass)

    family.events[2] = _event(
        _utc("2027-01-15T14:00:00+00:00"),
        _utc("2027-01-15T15:00:00+00:00"),
        recurrence_id="g7x_20270115T090000Z",
    )
    await _later(hass, freezer)
    assert _revision(hass) == revision + 1
    starts = {e["recurrence_id"]: e["start"] for e in await _ours(hass)}
    assert starts == {
        "20270113T090000": "2027-01-13T09:00:00+00:00",
        "20270114T090000": "2027-01-14T09:00:00+00:00",
        "20270115T090000": "2027-01-15T14:00:00+00:00",
        "20270116T090000": "2027-01-16T09:00:00+00:00",
        "20270117T090000": "2027-01-17T09:00:00+00:00",
    }
    # One override; the series itself keeps its times.
    components = [e for e in _file(hass).events if e.uid == uid]
    assert len(components) == 2

    # Followed already: the next read writes nothing.
    await _later(hass, freezer)
    assert _revision(hass) == revision + 1


async def test_recorded_occurrence_stays(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = _google_series(range(13, 18))
    uid = await _series(hass)
    await _link(hass, uid)
    await _call(
        hass,
        "start_event",
        uid=uid,
        recurrence_id="20270114T090000",
        time="2027-01-12 08:00:00",
    )

    family.events = _google_series(range(13, 18), hour=15)
    await _later(hass, freezer)
    events = {e["recurrence_id"]: e for e in await _ours(hass)}
    running = events.pop("20270114T090000")
    assert running["progress"] == "running"
    assert running["planned_start"] == "2027-01-14T09:00:00+00:00"
    for event in events.values():
        assert event["progress"] == "planned"
        assert event["start"].endswith("T15:00:00+00:00")


async def test_gone_once_twice_and_back(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    keep = _event(
        _utc("2027-01-20T09:00:00+00:00"),
        _utc("2027-01-20T10:00:00+00:00"),
        recurrence_id="g7x_other",
    )
    keep.uid = "someone-else"
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00")),
        keep,
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    progress = await _attach(hass, "progress_changed")

    family.events = [keep]
    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert event["progress"] == "planned"  # gone once: nothing changes
    assert event["source"]["missing"] is False

    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert event["progress"] == "skipped"
    assert event["reason"] == "Removed in Family"
    assert event["source"]["missing"] is True
    assert event["start"] == "2027-01-13T09:00:00+00:00"
    assert [(p["from_progress"], p["to_progress"]) for p in progress] == [
        ("planned", "skipped")
    ]

    family.events = [
        _event(_utc("2027-01-13T16:00:00+00:00"), _utc("2027-01-13T17:00:00+00:00")),
        keep,
    ]
    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert event["progress"] == "planned"
    assert event["reason"] is None
    assert event["source"]["missing"] is False
    assert event["start"] == "2027-01-13T16:00:00+00:00"
    assert [(p["from_progress"], p["to_progress"]) for p in progress] == [
        ("planned", "skipped"),
        ("skipped", "planned"),
    ]
    [metadata] = [read_metadata(e.extras) for e in _file(hass).events]
    assert metadata.reason is None
    assert metadata.planned_start is None


def _wide_reads(fake: FakeCalendar) -> int:
    """Reads over more than the 60 days ahead."""
    return sum(end - start > FOLLOW_AHEAD for start, end in fake.windows)


async def _ours_all(hass: HomeAssistant) -> list[dict[str, Any]]:
    response = await _call(
        hass,
        "get_events",
        start_date_time="2026-01-01 00:00:00",
        end_date_time="2029-01-01 00:00:00",
    )
    return response[ALEX]["events"]


def _other_event() -> CalendarEvent:
    """Someone else's event, so a read within 60 days is never empty."""
    other = _event(
        _utc("2027-01-20T09:00:00+00:00"),
        _utc("2027-01-20T10:00:00+00:00"),
        recurrence_id="g7x_other",
    )
    other.uid = "someone-else"
    return other


async def test_moved_far_is_followed_and_never_gone(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    other = _other_event()
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00")),
        other,
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    progress = await _attach(hass, "progress_changed")
    assert _wide_reads(family) == 0

    # 100 days later: beyond the 60 days read every 15 minutes.
    family.events = [
        _event(_utc("2027-04-23T09:00:00+00:00"), _utc("2027-04-23T10:00:00+00:00")),
        other,
    ]
    await _later(hass, freezer)
    [event] = await _ours_all(hass)
    assert event["start"] == "2027-04-23T09:00:00+00:00"
    assert event["progress"] == "planned"
    assert event["source"]["missing"] is False
    assert _wide_reads(family) == 1

    for _ in range(3):
        await _later(hass, freezer)
    [event] = await _ours_all(hass)
    assert event["progress"] == "planned"
    assert event["start"] == "2027-04-23T09:00:00+00:00"
    assert progress == []
    assert _wide_reads(family) == 1


async def test_moved_far_is_followed_when_nothing_else_is_ahead(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    """No other event in the next 60 days: the wide window is still read (#243)."""
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    family.events = [
        _event(_utc("2027-04-23T09:00:00+00:00"), _utc("2027-04-23T10:00:00+00:00"))
    ]
    await _later(hass, freezer)
    [event] = await _ours_all(hass)
    assert event["start"] == "2027-04-23T09:00:00+00:00"
    assert event["progress"] == "planned"


async def test_deleted_is_gone_and_comes_back_when_found_far(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    other = _other_event()
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00")),
        other,
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)

    # Really deleted: looked for far away in both reads, then gone.
    family.events = [other]
    await _later(hass, freezer)
    assert _wide_reads(family) == 1
    await _later(hass, freezer)
    [event] = await _ours_all(hass)
    assert event["progress"] == "skipped"
    assert event["source"]["missing"] is True
    assert _wide_reads(family) == 2

    # Gone already: not looked for far away every 15 minutes.
    for _ in range(4):
        await _later(hass, freezer)
    assert _wide_reads(family) == 2

    # Back, far away, after our own day is over: found in the daily look.
    family.events = [
        _event(_utc("2027-04-23T09:00:00+00:00"), _utc("2027-04-23T10:00:00+00:00")),
        other,
    ]
    await _later(hass, freezer, minutes=25 * 60)
    assert dt_util.utcnow() > _utc("2027-01-13T10:00:00+00:00")
    [event] = await _ours_all(hass)
    assert event["progress"] == "planned"
    assert event["source"]["missing"] is False
    assert event["reason"] is None
    assert event["start"] == "2027-04-23T09:00:00+00:00"
    assert _wide_reads(family) == 3


@pytest.mark.parametrize("empty", [False, True], ids=["read error", "empty answer"])
async def test_wide_read_fails_nothing_counts_as_gone(
    hass: HomeAssistant, family: FakeCalendar, freezer, empty: bool
) -> None:
    other = _other_event()
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00")),
        other,
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    family.events = [other]

    narrow = FakeCalendar.async_get_events

    async def fail_wide(self, hass, start_date, end_date):
        if end_date - start_date > FOLLOW_AHEAD:
            self.windows.append((start_date, end_date))
            if empty:
                return []
            raise HomeAssistantError("timeout")
        return await narrow(self, hass, start_date, end_date)

    family.async_get_events = fail_wide.__get__(family)
    for _ in range(3):
        await _later(hass, freezer)
    [event] = await _ours_all(hass)
    assert event["progress"] == "planned"
    assert event["source"]["missing"] is False
    assert _wide_reads(family) == 3


async def test_skipped_by_the_user_does_not_return(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    await _call(hass, "skip_event", uid=uid, reason="Rain")
    family.events = [
        _event(_utc("2027-01-13T16:00:00+00:00"), _utc("2027-01-13T17:00:00+00:00"))
    ]
    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert event["progress"] == "skipped"
    assert event["reason"] == "Rain"
    assert event["start"] == "2027-01-13T09:00:00+00:00"


@pytest.mark.parametrize(
    "fail",
    [
        pytest.param(
            lambda fake: setattr(fake, "error", HomeAssistantError("500")),
            id="read error",
        ),
        pytest.param(lambda fake: setattr(fake, "events", []), id="empty answer"),
    ],
)
async def test_cannot_read_changes_nothing(
    hass: HomeAssistant,
    family: FakeCalendar,
    freezer,
    caplog: pytest.LogCaptureFixture,
    fail: Callable[[FakeCalendar], None],
) -> None:
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    revision = _revision(hass)

    fail(family)
    caplog.clear()
    with caplog.at_level(logging.WARNING):
        for _ in range(4):
            await _later(hass, freezer)
    assert _revision(hass) == revision
    [event] = await _ours(hass)
    assert event["progress"] == "planned"
    assert event["start"] == "2027-01-13T09:00:00+00:00"
    warnings = [r for r in caplog.records if FAMILY in r.getMessage()]
    assert len(warnings) == 1  # one per outage, not one per read

    # Readable again, then a second outage: one more warning.
    family.error = None
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    await _later(hass, freezer)
    fail(family)
    with caplog.at_level(logging.WARNING):
        await _later(hass, freezer)
        await _later(hass, freezer)
    warnings = [
        r
        for r in caplog.records
        if FAMILY in r.getMessage() and r.levelno == logging.WARNING
    ]
    assert len(warnings) == 2


async def test_unavailable_at_start_and_there_later(
    hass: HomeAssistant, loaded: None, freezer, caplog: pytest.LogCaptureFixture
) -> None:
    hass.states.async_set(FAMILY, "unavailable")
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    await _later(hass, freezer)
    await _later(hass, freezer)
    [event] = await _ours(hass)
    assert event["progress"] == "planned"
    assert event["location"] is None
    assert "Cannot read linked calendar calendar.family" in caplog.text

    hass.states.async_remove(FAMILY)
    fake = FakeCalendar()
    fake.events = [
        _event(
            _utc("2027-01-13T10:00:00+00:00"),
            _utc("2027-01-13T11:00:00+00:00"),
            location="Front lawn",
        )
    ]
    await hass.data[DATA_COMPONENT].async_add_entities([fake])
    await _settle(hass)  # its first state is a state change
    [event] = await _ours(hass)
    assert event["start"] == "2027-01-13T10:00:00+00:00"
    assert event["location"] == "Front lawn"


async def test_foreign_state_change_reads_at_once(
    hass: HomeAssistant, family: FakeCalendar
) -> None:
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    family.events = [
        _event(_utc("2027-01-13T12:00:00+00:00"), _utc("2027-01-13T13:00:00+00:00"))
    ]
    family._attr_extra_state_attributes = {"changed": True}
    family.async_write_ha_state()
    await _settle(hass)
    [event] = await _ours(hass)
    assert event["start"] == "2027-01-13T12:00:00+00:00"


async def test_linked_occurrence_follows_exactly_its_partner(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    """One occurrence linked by recurrence id follows that one, not its day."""
    family.events = _google_series(range(13, 18))
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid, with_recurrence_id="g7x_20270116T090000Z")
    [event] = await _ours(hass)
    assert event["start"] == "2027-01-16T09:00:00+00:00"


REMOVERS: list[Callable[[], None]] = []


@pytest.fixture(autouse=True)
def _remove_triggers():
    yield
    while REMOVERS:
        REMOVERS.pop()()


async def _attach(hass: HomeAssistant, trigger: str, **options: Any):
    calls: list[dict[str, Any]] = []
    config = await async_validate_trigger_config(
        hass,
        [
            {
                "platform": f"{DOMAIN}.{trigger}",
                "target": {"entity_id": ALEX},
                "options": options,
            }
        ],
    )

    @callback
    def action(run_variables: dict[str, Any], context: Any = None) -> None:
        calls.append(run_variables["trigger"])

    remove = await async_initialize_triggers(
        hass, config, action, DOMAIN, "test", logging.getLogger(__name__).log
    )
    assert remove is not None
    REMOVERS.append(remove)
    await hass.async_block_till_done()
    return calls


async def _until(hass: HomeAssistant, freezer, when: str) -> None:
    target = _utc(when)
    step = datetime.timedelta(minutes=5)
    while (now := dt_util.utcnow()) < target:
        now = min(now + step, target)
        freezer.move_to(now)
        async_fire_time_changed(hass, now)
        await _settle(hass)


async def test_trigger_with_offset_fires_at_the_followed_time(
    hass: HomeAssistant, family: FakeCalendar, freezer
) -> None:
    family.events = [
        _event(_utc("2027-01-12T09:00:00+00:00"), _utc("2027-01-12T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-12 09:00:00", "2027-01-12 10:00:00")
    await _link(hass, uid)
    started = await _attach(hass, "event_started", offset="-00:10:00")

    family.events = [
        _event(_utc("2027-01-12T11:00:00+00:00"), _utc("2027-01-12T12:00:00+00:00"))
    ]
    await _later(hass, freezer)  # 08:15, read: now 11:00
    await _until(hass, freezer, "2027-01-12T10:49:00+00:00")
    assert started == []
    await _until(hass, freezer, "2027-01-12T10:50:00+00:00")
    assert [c["calendar_event"]["uid"] for c in started] == [uid]
    assert started[0]["calendar_event"]["start"] == "2027-01-12T11:00:00+00:00"


async def test_unload_and_reload_leave_nothing_behind(
    hass: HomeAssistant, config_entry: MockConfigEntry, family: FakeCalendar, freezer
) -> None:
    family.events = [
        _event(_utc("2027-01-13T09:00:00+00:00"), _utc("2027-01-13T10:00:00+00:00"))
    ]
    uid = await _mowing(hass, "2027-01-13 09:00:00", "2027-01-13 10:00:00")
    await _link(hass, uid)
    follower = config_entry.runtime_data.follower
    listeners = hass.bus.async_listeners().get(EVENT_STATE_CHANGED, 0)

    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await _settle(hass)
    assert follower._unsubs == []
    assert follower._unsub_states is None
    assert hass.bus.async_listeners().get(EVENT_STATE_CHANGED, 0) < listeners

    reads = family.reads
    family.events = [
        _event(_utc("2027-01-13T12:00:00+00:00"), _utc("2027-01-13T13:00:00+00:00"))
    ]
    family.async_write_ha_state()
    await _later(hass, freezer)
    await _later(hass, freezer)
    assert family.reads == reads  # nobody reads any more

    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await _settle(hass)
    assert family.reads == reads + 1  # once at start
    [event] = await _ours(hass)
    assert event["start"] == "2027-01-13T12:00:00+00:00"
    await _later(hass, freezer)
    assert family.reads == reads + 2  # one timer, not two
    assert hass.bus.async_listeners().get(EVENT_STATE_CHANGED, 0) == listeners
