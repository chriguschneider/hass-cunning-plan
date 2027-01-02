"""Editing and deleting a series keeps what is recorded (ADR-0004, 2026-12-31).

Every case runs through the actions and through the calendar panel's
websocket command (``async_update_event``), on a nightly series with a done,
a running and a skipped occurrence and a planned one moved on its own.
"""

from __future__ import annotations

import datetime
from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from types import MappingProxyType
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.event import Event
from ical.types import ExtraProperty, Recur
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.cunning_plan.calendar import CunningPlanEntity
from custom_components.cunning_plan.const import DOMAIN
from custom_components.cunning_plan.model import (
    METADATA_PROPERTY,
    PROGRESS_DONE,
    PROGRESS_PLANNED,
    PROGRESS_RUNNING,
    PROGRESS_SKIPPED,
    Metadata,
    dump_metadata,
    read_metadata,
)

ALEX = "calendar.alex"
ALEX_ID = "subentry_alex"
UID = "series-sleep"
FOREIGN = ExtraProperty(name="x-other-app", value='keep; me, "as is"')
FIELDS = {"note": "Alex"}
NEW_FIELDS = {"note": "Sam"}
RRULE = "FREQ=DAILY;COUNT=9"  # 11 to 19 January 2027
FIRST_DAY = 11
DT = datetime.datetime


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
    """A sleep type with a text field and Alex's calendar."""
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry(
            "t_sleep",
            "event_type",
            "Sleep",
            key="sleep",
            name="Sleep",
            fields=[{"key": "note", "name": "Note", "kind": "text"}],
        ),
        _subentry(
            ALEX_ID, "calendar", "Alex", name="Alex", types=[], default_type="sleep"
        ),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


def _path(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(".storage", f"cunning_plan.{ALEX_ID}.ics"))


def _extras(**metadata: Any) -> list[ExtraProperty]:
    meta = Metadata(event_type="sleep", fields=dict(FIELDS), **metadata)
    return [FOREIGN, ExtraProperty(name=METADATA_PROPERTY, value=dump_metadata(meta))]


def _night(day: int, hour: int = 21, minute: int = 0) -> DT:
    return DT(2027, 1, day, hour, minute)


def _override(day: int, start: DT, end: DT, **metadata: Any) -> Event:
    return Event(
        uid=UID,
        recurrence_id=_night(day).strftime("%Y%m%dT%H%M%S"),
        summary="Sleep",
        start=start,
        end=end,
        extras=_extras(**metadata),
    )


# The occurrences that have their own component, by day.
DONE, RUNNING, SKIPPED, MOVED = 13, 14, 15, 16
RECORDED = {DONE: PROGRESS_DONE, RUNNING: PROGRESS_RUNNING, SKIPPED: PROGRESS_SKIPPED}
OVERRIDES = {
    DONE: _override(
        DONE,
        _night(DONE, 21, 30),
        _night(DONE + 1, 6, 45),
        progress=PROGRESS_DONE,
        planned_start=_night(DONE),
        planned_end=_night(DONE + 1, 7),
    ),
    RUNNING: _override(
        RUNNING,
        _night(RUNNING, 21, 10),
        _night(RUNNING + 1, 7),
        progress=PROGRESS_RUNNING,
        planned_start=_night(RUNNING),
        planned_end=_night(RUNNING + 1, 7),
    ),
    SKIPPED: _override(
        SKIPPED,
        _night(SKIPPED),
        _night(SKIPPED + 1, 7),
        progress=PROGRESS_SKIPPED,
        reason="Ill",
    ),
    MOVED: _override(MOVED, _night(MOVED, 22), _night(MOVED + 1, 8)),
}


def _write(hass: HomeAssistant, *events: Event) -> None:
    calendar = Calendar()
    calendar.events.extend(events)
    path = _path(hass)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(IcsCalendarStream.calendar_to_ics(calendar), encoding="utf-8")


def _series(rrule: str = RRULE, **kwargs: Any) -> Event:
    return Event(
        uid=UID,
        summary="Sleep",
        start=kwargs.pop("start", _night(FIRST_DAY)),
        end=kwargs.pop("end", _night(FIRST_DAY + 1, 7)),
        rrule=Recur.from_rrule(rrule),
        extras=_extras(),
        **kwargs,
    )


@pytest.fixture
async def entity(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> CunningPlanEntity:
    """Alex's calendar with the series and its four overrides."""
    await hass.config.async_set_time_zone("UTC")
    _write(hass, _series(), *(o.model_copy(deep=True) for o in OVERRIDES.values()))
    return await _setup(hass, config_entry)


async def _setup(hass: HomeAssistant, entry: MockConfigEntry) -> CunningPlanEntity:
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    entity = hass.data[DATA_COMPONENT].get_entity(ALEX)
    assert isinstance(entity, CunningPlanEntity)
    return entity


async def _events(hass: HomeAssistant) -> list[Any]:
    entity = hass.data[DATA_COMPONENT].get_entity(ALEX)
    return await entity.async_get_events(
        hass,
        DT(2027, 1, 1, tzinfo=datetime.UTC),
        DT(2027, 2, 1, tzinfo=datetime.UTC),
    )


def _rid(day: int) -> str:
    return _night(day).strftime("%Y%m%dT%H%M%S")


# --- the edit, through either path -------------------------------------------


@dataclass
class Edit:
    """One edit of the series, in the words of the actions."""

    anchor: int | None = None  # day of a "this and future" edit
    summary: str | None = None
    fields: dict[str, str] | None = None
    start: DT | None = None  # new times
    end: DT | None = None
    rrule: str | None = None  # new repetition

    @property
    def reschedules(self) -> bool:
        return self.start is not None or self.rrule is not None


async def _edit_by_action(hass: HomeAssistant, edit: Edit) -> None:
    data: dict[str, Any] = {"entity_id": ALEX, "uid": UID}
    if edit.anchor is not None:
        data["recurrence_id"] = _rid(edit.anchor)
        data["recurrence_range"] = "THISANDFUTURE"
    if edit.summary is not None:
        data["summary"] = edit.summary
    if edit.fields is not None:
        data["fields"] = edit.fields
    if edit.start is not None:
        data["start_date_time"] = edit.start
        data["end_date_time"] = edit.end
    if edit.rrule is not None:
        data["rrule"] = edit.rrule
    await hass.services.async_call(DOMAIN, "update_event", data, blocking=True)


async def _edit_in_panel(hass: HomeAssistant, hass_ws_client, edit: Edit) -> None:
    """The panel sends the whole event: the shown times and repetition."""
    shown = next(
        e
        for e in await _events(hass)
        if e.start.day == (edit.anchor or FIRST_DAY) and e.uid == UID
    )
    event: dict[str, Any] = {
        "summary": edit.summary or shown.summary,
        "dtstart": (edit.start or shown.start.replace(tzinfo=None)).isoformat(),
        "dtend": (edit.end or shown.end.replace(tzinfo=None)).isoformat(),
    }
    if rrule := edit.rrule or shown.rrule:
        event["rrule"] = rrule
    message: dict[str, Any] = {
        "type": "calendar/event/update",
        "entity_id": ALEX,
        "uid": UID,
        "event": event,
    }
    if edit.anchor is not None:
        message["recurrence_id"] = _rid(edit.anchor)
        message["recurrence_range"] = "THISANDFUTURE"
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(message)
    result = await client.receive_json()
    assert result["success"], result


# --- what each day must show afterwards --------------------------------------


@dataclass
class Shown:
    """What the calendar shows for one night."""

    summary: str
    start: DT
    end: DT
    progress: str
    in_series: bool  # still an occurrence of the series (has a recurrence id)
    fields: dict[str, Any] = field(default_factory=lambda: dict(FIELDS))
    planned: tuple[DT | None, DT | None] = (None, None)
    reason: str | None = None


def _shown(event: Any) -> Shown:
    def naive(value: Any) -> Any:
        return value.replace(tzinfo=None) if isinstance(value, DT) else value

    return Shown(
        summary=event.summary,
        start=naive(event.start),
        end=naive(event.end),
        progress=event.progress,
        in_series=event.recurrence_id is not None,
        fields=event.fields,
        planned=(naive(event.planned_start), naive(event.planned_end)),
        reason=event.reason,
    )


def _as_stored(day: int) -> Shown:
    override = OVERRIDES[day]
    meta = read_metadata(override.extras)
    assert meta is not None
    return Shown(
        summary="Sleep",
        start=override.start,
        end=override.end,
        progress=meta.progress,
        in_series=True,
        planned=(meta.planned_start, meta.planned_end),
        reason=meta.reason,
    )


def _expected(edit: Edit, last_day: int = 19) -> dict[int, Shown]:
    """The rules of the amendment, day by day."""
    start = edit.start.time() if edit.start else datetime.time(21)
    end = edit.end.time() if edit.end else datetime.time(7)
    result: dict[int, Shown] = {}
    for day in range(FIRST_DAY, last_day + 1):
        in_range = edit.anchor is None or day >= edit.anchor
        series_night = Shown(
            summary=(edit.summary or "Sleep") if in_range else "Sleep",
            start=DT.combine(
                _night(day).date(), start if in_range else datetime.time(21)
            ),
            end=DT.combine(
                _night(day + 1).date(), end if in_range else datetime.time(7)
            ),
            progress=PROGRESS_PLANNED,
            in_series=True,
            fields=dict((edit.fields or FIELDS) if in_range else FIELDS),
        )
        if day not in OVERRIDES or (
            in_range and edit.reschedules and day not in RECORDED
        ):
            # A planned one moved on its own follows the new series.
            result[day] = series_night
            continue
        stored = _as_stored(day)
        if in_range and edit.reschedules:
            stored.in_series = False  # a single event of its own now
        elif in_range and day == edit.anchor:
            stored.summary = edit.summary or stored.summary
            stored.fields = dict(edit.fields or FIELDS)
        result[day] = stored
    return result


async def _assert_result(hass: HomeAssistant, expected: dict[int, Shown]) -> None:
    events = await _events(hass)
    days = [e.start.day for e in events]
    assert sorted(days) == sorted(expected), "every night shows up exactly once"
    for event in events:
        assert _shown(event) == expected[event.start.day], event.start.day
    _assert_file(hass)

    # Written, reloaded from disk, and read the same.
    entries = hass.config_entries.async_entries(DOMAIN)
    assert await hass.config_entries.async_reload(entries[0].entry_id)
    await hass.async_block_till_done()
    assert [_shown(e) for e in await _events(hass)] == [_shown(e) for e in events]


def _assert_file(hass: HomeAssistant, *, foreign: bool = True) -> None:
    calendar = IcsCalendarStream.calendar_from_ics(
        _path(hass).read_text(encoding="utf-8")
    )
    for component in calendar.events:
        if foreign:
            assert FOREIGN.name in [p.name for p in component.extras], component.uid
        if component.rrule is None:
            continue
        # Only single occurrences carry a record.
        meta = read_metadata(component.extras)
        assert meta is not None
        assert meta.progress == PROGRESS_PLANNED
        assert meta.reason is None
        assert meta.planned_start is None
        assert meta.planned_end is None


async def _run(hass: HomeAssistant, hass_ws_client, via: str, edit: Edit) -> None:
    if via == "action":
        await _edit_by_action(hass, edit)
    else:
        await _edit_in_panel(hass, hass_ws_client, edit)


VIA = pytest.mark.parametrize("via", ["action", "panel"])
NEW_TIMES = {"start": _night(FIRST_DAY, 21, 30), "end": _night(FIRST_DAY + 1, 7)}


async def test_the_setup_shows_every_night_once(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    await _assert_result(hass, _expected(Edit()))


@VIA
async def test_all_title_only_keeps_every_override(
    hass: HomeAssistant, entity: CunningPlanEntity, hass_ws_client, via: str
) -> None:
    edit = Edit(summary="Night")
    await _run(hass, hass_ws_client, via, edit)
    await _assert_result(hass, _expected(edit))


async def test_all_fields_only_keeps_every_override(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    edit = Edit(fields=NEW_FIELDS)
    await _edit_by_action(hass, edit)
    await _assert_result(hass, _expected(edit))


@VIA
async def test_all_new_times_detach_the_recorded_ones(
    hass: HomeAssistant, entity: CunningPlanEntity, hass_ws_client, via: str
) -> None:
    edit = Edit(summary="Night", **NEW_TIMES)
    await _run(hass, hass_ws_client, via, edit)
    await _assert_result(hass, _expected(edit))
    # The detached ones are single events with a uid of their own.
    singles = [e for e in await _events(hass) if e.recurrence_id is None]
    assert {e.start.day for e in singles} == set(RECORDED)
    assert len({e.uid for e in singles} | {UID}) == len(RECORDED) + 1


@VIA
async def test_all_new_repetition_detach_the_recorded_ones(
    hass: HomeAssistant, entity: CunningPlanEntity, hass_ws_client, via: str
) -> None:
    edit = Edit(rrule="FREQ=DAILY;COUNT=10")
    await _run(hass, hass_ws_client, via, edit)
    await _assert_result(hass, _expected(edit, last_day=20))


@VIA
@pytest.mark.parametrize(
    "anchor",
    [DONE - 1, DONE, SKIPPED + 2],
    ids=["day_before", "on_recorded", "day_after"],
)
@pytest.mark.parametrize("new_times", [False, True], ids=["title", "times"])
async def test_this_and_future(
    hass: HomeAssistant,
    entity: CunningPlanEntity,
    hass_ws_client,
    via: str,
    anchor: int,
    new_times: bool,
) -> None:
    times = {}
    if new_times:
        times = {"start": _night(anchor, 21, 30), "end": _night(anchor + 1, 7)}
    edit = Edit(anchor=anchor, summary="Night", **times)
    await _run(hass, hass_ws_client, via, edit)
    await _assert_result(hass, _expected(edit))


async def test_this_and_future_with_fields_on_a_recorded_one(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    """Type and fields reach the anchor; its progress and plan stay."""
    edit = Edit(anchor=DONE, fields=NEW_FIELDS)
    await _edit_by_action(hass, edit)
    await _assert_result(hass, _expected(edit))


@VIA
async def test_this_and_future_on_the_moved_one(
    hass: HomeAssistant, entity: CunningPlanEntity, hass_ws_client, via: str
) -> None:
    """The panel sends the moved times; they do not move the rest."""
    edit = Edit(anchor=MOVED, summary="Night")
    await _run(hass, hass_ws_client, via, edit)
    await _assert_result(hass, _expected(edit))


async def test_two_edits_in_a_row(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    """A detached day stays single when the series moves again."""
    await _edit_by_action(hass, Edit(**NEW_TIMES))
    later = {"start": _night(FIRST_DAY, 22), "end": _night(FIRST_DAY + 1, 7)}
    edit = Edit(**later)
    await _edit_by_action(hass, edit)
    await _assert_result(hass, _expected(edit))


# --- deleting ----------------------------------------------------------------


async def test_deleting_the_series_deletes_the_recorded_ones(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    await hass.services.async_call(
        DOMAIN, "delete_event", {"entity_id": ALEX, "uid": UID}, blocking=True
    )
    assert await _events(hass) == []


@VIA
async def test_deleting_this_and_future_deletes_the_recorded_ones_in_range(
    hass: HomeAssistant, entity: CunningPlanEntity, hass_ws_client, via: str
) -> None:
    if via == "action":
        await hass.services.async_call(
            DOMAIN,
            "delete_event",
            {
                "entity_id": ALEX,
                "uid": UID,
                "recurrence_id": _rid(RUNNING),
                "recurrence_range": "THISANDFUTURE",
            },
            blocking=True,
        )
    else:
        client = await hass_ws_client(hass)
        await client.send_json_auto_id(
            {
                "type": "calendar/event/delete",
                "entity_id": ALEX,
                "uid": UID,
                "recurrence_id": _rid(RUNNING),
                "recurrence_range": "THISANDFUTURE",
            }
        )
        assert (await client.receive_json())["success"]
    expected = {d: s for d, s in _expected(Edit()).items() if d < RUNNING}
    await _assert_result(hass, expected)


# --- other kinds of series ---------------------------------------------------


async def _single_done(
    hass: HomeAssistant, config_entry: MockConfigEntry, series: Event, day: Any
) -> CunningPlanEntity:
    """A series whose occurrence on ``day`` is done, one hour late."""
    await hass.config.async_set_time_zone("UTC")
    if isinstance(day, DT):
        start = day + datetime.timedelta(hours=1)
        end = day + datetime.timedelta(hours=10)
        rid = day.strftime("%Y%m%dT%H%M%S")
    else:
        start, end = day, day + datetime.timedelta(days=1)
        rid = day.strftime("%Y%m%d")
    done = Event(
        uid=UID,
        recurrence_id=rid,
        summary="Sleep",
        start=start,
        end=end,
        extras=_extras(progress=PROGRESS_DONE),
    )
    _write(hass, series, done)
    return await _setup(hass, config_entry)


def _days(events: list[Any]) -> list[datetime.date]:
    def day(value: Any) -> datetime.date:
        return value.date() if isinstance(value, DT) else value

    return [day(e.start) for e in events]


async def test_weekly_series(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _single_done(hass, config_entry, _series("FREQ=WEEKLY;COUNT=4"), _night(18))
    await _edit_by_action(hass, Edit(**NEW_TIMES))

    events = await _events(hass)
    # The fourth night, 1 February, is outside the window.
    assert _days(events) == [datetime.date(2027, 1, d) for d in (11, 18, 25)]
    [done] = [e for e in events if e.progress == PROGRESS_DONE]
    assert done.recurrence_id is None
    assert done.start.replace(tzinfo=None) == _night(18, 22)
    _assert_file(hass)


async def test_series_with_exdate_keeps_the_excluded_day(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    series = _series(exdate=[_night(12)])
    await _single_done(hass, config_entry, series, _night(DONE))
    await _edit_by_action(hass, Edit(**NEW_TIMES))

    days = [d.day for d in _days(await _events(hass))]
    assert sorted(days) == [d for d in range(11, 20) if d != 12]
    _assert_file(hass)


@pytest.mark.parametrize(
    "edit",
    [Edit(summary="Night"), Edit(rrule="FREQ=DAILY;COUNT=10")],
    ids=["title", "repetition"],
)
async def test_all_day_series(
    hass: HomeAssistant, config_entry: MockConfigEntry, edit: Edit
) -> None:
    series = _series(start=datetime.date(2027, 1, 11), end=datetime.date(2027, 1, 12))
    await _single_done(hass, config_entry, series, datetime.date(2027, 1, DONE))
    await _edit_by_action(hass, edit)

    events = await _events(hass)
    days = [d.day for d in _days(events)]
    assert sorted(days) == list(range(11, 21 if edit.rrule else 20))
    [done] = [e for e in events if e.progress == PROGRESS_DONE]
    assert done.start == datetime.date(2027, 1, DONE)
    assert (done.recurrence_id is None) == (edit.rrule is not None)
    _assert_file(hass)


# --- recorded through the actions (#51) --------------------------------------
#
# The tests above write their overrides by hand. On ical 14.x the store adds
# an EXDATE for every occurrence it edits on its own, so a file the
# integration wrote itself looks different: each recorded day is an override
# *and* an EXDATE of the series.

MOW_UID = "series-mow"
MOW_FIELDS = {"note": "front", "mood": "good"}


@dataclass(frozen=True)
class Variant:
    """A five-occurrence mowing series."""

    rrule: str
    days: tuple[datetime.date, ...]
    all_day: bool = False

    @property
    def longer(self) -> str:
        """A new repetition: the same frequency, seven times."""
        frequency = self.rrule.split(";")[0]
        return f"{frequency};COUNT=7"

    def rid(self, index: int) -> str:
        day = self.days[index]
        return day.strftime("%Y%m%d" if self.all_day else "%Y%m%dT090000")

    def day(self, index: int) -> str:
        return self.days[index].isoformat()


def _dates(*days: tuple[int, int]) -> tuple[datetime.date, ...]:
    return tuple(datetime.date(2027, month, day) for month, day in days)


DAILY = _dates((1, 11), (1, 12), (1, 13), (1, 14), (1, 15))
VARIANTS = {
    "daily": Variant("FREQ=DAILY;COUNT=5", DAILY),
    "weekly": Variant(
        "FREQ=WEEKLY;COUNT=5", _dates((1, 11), (1, 18), (1, 25), (2, 1), (2, 8))
    ),
    "all_day": Variant("FREQ=DAILY;COUNT=5", DAILY, all_day=True),
    "until": Variant("FREQ=DAILY;UNTIL=20270115T090000", DAILY),
}
BY_VARIANT = pytest.mark.parametrize("variant", VARIANTS)


@pytest.fixture
async def mowing(hass: HomeAssistant, variant: str) -> Variant:
    """Alex's calendar with only the mowing series, before anything is recorded."""
    shape = VARIANTS[variant]
    await hass.config.async_set_time_zone("UTC")
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry(
            "t_mowing",
            "event_type",
            "Mowing",
            key="mowing",
            name="Mowing",
            fields=[
                {"key": "note", "name": "Note", "kind": "text"},
                {
                    "key": "mood",
                    "name": "Mood",
                    "kind": "choice",
                    "options": ["good", "tired"],
                },
            ],
        ),
        _subentry(
            ALEX_ID,
            "calendar",
            "Alex",
            name="Alex",
            types=["mowing"],
            default_type="mowing",
        ),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    first = shape.days[0]
    if shape.all_day:
        start: Any = first
        end: Any = first + datetime.timedelta(days=1)
    else:
        start = DT.combine(first, datetime.time(9))
        end = DT.combine(first, datetime.time(10))
    meta = Metadata(event_type="mowing", fields=dict(MOW_FIELDS))
    _write(
        hass,
        Event(
            uid=MOW_UID,
            summary="Mow",
            start=start,
            end=end,
            rrule=Recur.from_rrule(shape.rrule),
            extras=[
                FOREIGN,
                ExtraProperty(name=METADATA_PROPERTY, value=dump_metadata(meta)),
            ],
        ),
    )
    await _setup(hass, entry)
    return shape


async def _action(hass: HomeAssistant, service: str, **data: Any) -> Any:
    return await hass.services.async_call(
        DOMAIN,
        service,
        {"entity_id": ALEX, **data},
        blocking=True,
        return_response=service
        in ("get_events", "start_event", "finish_event", "skip_event"),
    )


async def _all(hass: HomeAssistant) -> list[dict[str, Any]]:
    response = await _action(
        hass,
        "get_events",
        start_date_time="2027-01-01 00:00:00",
        end_date_time="2027-03-01 00:00:00",
    )
    return response[ALEX]["events"]


def _key(event: Mapping[str, Any]) -> tuple[Any, ...]:
    """Title, times, progress, plan, reason and fields of one occurrence."""
    return (
        event["summary"],
        event["start"][:16],
        event["end"][:16],
        event["progress"],
        (event["planned_start"] or "")[:16],
        (event["planned_end"] or "")[:16],
        event["reason"],
        tuple(sorted(event["fields"].items())),
    )


def _at(shape: Variant, index: int, clock: str) -> str:
    return f"{shape.day(index)}T{clock}:00+00:00"


async def _record(hass: HomeAssistant, freezer, shape: Variant) -> None:
    """The first done, the second running, the third skipped, the fourth moved."""
    freezer.move_to(_at(shape, 0, "09:05"))
    await _action(hass, "start_event", uid=MOW_UID, recurrence_id=shape.rid(0))
    freezer.move_to(_at(shape, 0, "09:50"))
    await _action(hass, "finish_event", uid=MOW_UID, recurrence_id=shape.rid(0))
    await _action(
        hass, "skip_event", uid=MOW_UID, recurrence_id=shape.rid(2), reason="rain"
    )
    await _action(
        hass,
        "update_event",
        uid=MOW_UID,
        recurrence_id=shape.rid(3),
        start_date_time=f"{shape.day(3)} 15:00:00",
        end_date_time=f"{shape.day(3)} 16:00:00",
    )
    freezer.move_to(_at(shape, 1, "09:03"))
    await _action(hass, "start_event", uid=MOW_UID, recurrence_id=shape.rid(1))


def _new_times(shape: Variant, index: int) -> dict[str, str]:
    return {
        "start_date_time": f"{shape.day(index)} 10:00:00",
        "end_date_time": f"{shape.day(index)} 11:00:00",
    }


async def _assert_reloaded_the_same(
    hass: HomeAssistant, after: list[dict[str, Any]]
) -> None:
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert sorted(map(_key, await _all(hass))) == sorted(map(_key, after))


# anchor occurrence (None = all), what is changed
CASES = {
    "all-title": (None, "title"),
    "all-fields": (None, "fields"),
    "all-times": (None, "times"),
    "all-rrule": (None, "rrule"),
    "tf1-title": (0, "title"),
    "tf2-title": (1, "title"),
    "tf2-times": (1, "times"),
    "tf3-title": (2, "title"),
    "tf3-times": (2, "times"),
    "tf4-title": (3, "title"),
    "tf4-times": (3, "times"),
    "tf1-times": (0, "times"),
    "tf5-times": (4, "times"),
}


async def _edit_recorded_by_action(
    hass: HomeAssistant, shape: Variant, anchor: int | None, what: str
) -> None:
    index = anchor or 0
    data: dict[str, Any] = {
        "title": {"summary": "New"},
        "fields": {"fields": {"mood": "tired"}},
        "times": _new_times(shape, index),
        "rrule": {"rrule": shape.longer},
    }[what]
    if anchor is not None:
        data |= {
            "recurrence_id": shape.rid(anchor),
            "recurrence_range": "THISANDFUTURE",
        }
    await _action(hass, "update_event", uid=MOW_UID, **data)


async def _edit_recorded_in_panel(
    hass: HomeAssistant, shape: Variant, anchor: int | None, what: str
) -> None:
    """The panel sends the series' times and repetition as it shows them."""
    day = shape.days[anchor or 0]
    if what == "times":
        start: Any = DT.combine(day, datetime.time(10))
        end: Any = DT.combine(day, datetime.time(11))
    elif shape.all_day:
        start, end = day, day + datetime.timedelta(days=1)
    else:
        start = DT.combine(day, datetime.time(9))
        end = DT.combine(day, datetime.time(10))
    event = {
        "summary": "New" if what == "title" else "Mow",
        "dtstart": start,
        "dtend": end,
        "rrule": shape.longer if what == "rrule" else shape.rrule,
    }
    entity = hass.data[DATA_COMPONENT].get_entity(ALEX)
    await entity.async_update_event(
        MOW_UID,
        event,
        recurrence_id=None if anchor is None else shape.rid(anchor),
        recurrence_range=None if anchor is None else "THISANDFUTURE",
    )
    await hass.async_block_till_done()


@BY_VARIANT
@VIA
@pytest.mark.parametrize("case", CASES)
async def test_recorded_by_actions_survive_a_series_edit(
    hass: HomeAssistant, mowing: Variant, freezer, case: str, via: str
) -> None:
    shape = mowing
    anchor, what = CASES[case]
    if via == "panel" and what == "fields":
        pytest.skip("the panel has no fields")
    await _record(hass, freezer, shape)
    before = {e["start"][:10]: e for e in await _all(hass)}
    assert [before[shape.day(i)]["progress"] for i in range(5)] == [
        "done",
        "running",
        "skipped",
        "planned",
        "planned",
    ]

    if via == "action":
        await _edit_recorded_by_action(hass, shape, anchor, what)
    else:
        await _edit_recorded_in_panel(hass, shape, anchor, what)

    after = await _all(hass)
    per_day = Counter(e["start"][:10] for e in after)
    assert max(per_day.values()) == 1, per_day
    assert len(after) == (7 if what == "rrule" else 5)
    shown = {e["start"][:10]: e for e in after}
    for index in range(3):
        day = shape.day(index)
        old, new = _key(before[day]), _key(shown[day])
        assert old[1:7] == new[1:7], (day, old, new)
        if index != anchor:
            assert old == new or (what == "fields" and old[:7] == new[:7]), (
                day,
                old,
                new,
            )
    for event in [shown[day] for day in sorted(shown)][3:]:
        assert event["progress"] == "planned", event
        assert not event["planned_start"], event
        assert not event["reason"], event
    moved = _key(shown[shape.day(3)])[1:3]
    if what in ("title", "fields") and anchor != 3:
        assert moved == (f"{shape.day(3)}T15:00", f"{shape.day(3)}T16:00")
    if what == "title":
        assert shown[shape.day(4)]["summary"] == "New"
    if what == "times":
        assert shown[shape.day(4)]["start"][11:16] == "10:00"
    assert "X-OTHER-APP" in _path(hass).read_text(encoding="utf-8").upper()
    await _assert_reloaded_the_same(hass, after)


@BY_VARIANT
@pytest.mark.parametrize("what", ["title", "times", "rrule"])
async def test_all_after_a_split_keeps_every_day(
    hass: HomeAssistant, mowing: Variant, freezer, what: str
) -> None:
    """ "All" on a series that "this and future" had split before."""
    shape = mowing
    await _record(hass, freezer, shape)
    await _action(
        hass,
        "update_event",
        uid=MOW_UID,
        recurrence_id=shape.rid(4),
        recurrence_range="THISANDFUTURE",
        summary="Late",
    )
    assert len(await _all(hass)) == 5
    data = {
        "title": {"summary": "New"},
        "times": _new_times(shape, 0),
        "rrule": {"rrule": shape.longer},
    }[what]
    await _action(hass, "update_event", uid=MOW_UID, **data)

    after = await _all(hass)
    per_day = Counter(e["start"][:10] for e in after)
    assert {shape.day(i) for i in range(5)} <= set(per_day), per_day
    assert max(per_day.values()) == 1, per_day
    assert [e["progress"] for e in after[:3]] == ["done", "running", "skipped"]
    if what == "title":
        last = next(e for e in after if e["start"][:10] == shape.day(4))
        assert last["summary"] == "New"
    await _assert_reloaded_the_same(hass, after)


@BY_VARIANT
async def test_deleted_days_stay_deleted(
    hass: HomeAssistant, mowing: Variant, freezer
) -> None:
    """An EXDATE without an override is a deleted day, also after a move."""
    shape = mowing
    await _record(hass, freezer, shape)
    await _action(hass, "delete_event", uid=MOW_UID, recurrence_id=shape.rid(4))
    expected = [shape.day(i) for i in range(4)]

    await _action(hass, "update_event", uid=MOW_UID, summary="New")
    assert [e["start"][:10] for e in await _all(hass)] == expected

    await _action(hass, "update_event", uid=MOW_UID, **_new_times(shape, 0))
    assert [e["start"][:10] for e in await _all(hass)] == expected


# --- after a split or a skip (#55) -------------------------------------------
#
# Each case was found by tests/test_series_random.py and is recorded through
# the actions on a series created by them: FREQ=DAILY;COUNT=5 from Monday
# 11 January 2027, 21:00 to 07:00, unless the test says otherwise. "TF" is
# recurrence_range THISANDFUTURE.

ZURICH = ZoneInfo("Europe/Zurich")
FIRST_NIGHT = _night(FIRST_DAY)
TEN_HOURS = datetime.timedelta(hours=10)


@pytest.fixture
async def sleep(hass: HomeAssistant, config_entry: MockConfigEntry, freezer) -> None:
    """Alex's empty calendar in Zurich, on a day after every night below."""
    await hass.config.async_set_time_zone("Europe/Zurich")
    freezer.move_to("2027-06-01T12:00:00+00:00")
    await _setup(hass, config_entry)


async def _create_series(
    hass: HomeAssistant,
    rrule: str = "FREQ=DAILY;COUNT=5",
    start: DT = FIRST_NIGHT,
    length: datetime.timedelta = TEN_HOURS,
) -> str:
    response = await hass.services.async_call(
        DOMAIN,
        "create_event",
        {
            "entity_id": ALEX,
            "summary": "Sleep",
            "start_date_time": start,
            "end_date_time": start + length,
            "rrule": rrule,
            "fields": dict(FIELDS),
        },
        blocking=True,
        return_response=True,
    )
    return response["uid"]


async def _by_start(
    hass: HomeAssistant, start: str = "2027-01-01", end: str = "2027-03-01"
) -> dict[str, dict[str, Any]]:
    """Every shown event by its local start, "2027-01-11 21:00"."""
    response = await _action(
        hass,
        "get_events",
        start_date_time=f"{start} 00:00:00",
        end_date_time=f"{end} 00:00:00",
    )
    events = response[ALEX]["events"]
    starts = [e["start"][:16].replace("T", " ") for e in events]
    assert len(set(starts)) == len(starts), starts
    return dict(zip(starts, events, strict=True))


def _clock(event: Mapping[str, Any]) -> tuple[str, str]:
    """Start and end of an event as local wall-clock "HH:MM"."""
    return event["start"][11:16], event["end"][11:16]


@pytest.mark.parametrize("started", [False, True], ids=["finished", "started"])
async def test_first_day_of_a_split_keeps_its_record(
    hass: HomeAssistant, sleep: None, started: bool
) -> None:
    """1: the split-off part and the override share the recurrence id."""
    uid = await _create_series(hass)
    rid = _rid(13)
    await _action(
        hass,
        "update_event",
        uid=uid,
        recurrence_id=rid,
        recurrence_range="THISANDFUTURE",
        summary="Late",
    )
    start = _night(13, 21, 30) if started else _night(13)
    if started:
        await _action(hass, "start_event", uid=uid, recurrence_id=rid, time=start)
    await _action(hass, "finish_event", uid=uid, recurrence_id=rid, time=_night(14, 6))
    await _action(hass, "update_event", uid=uid, recurrence_id=rid, summary="Bad night")

    night = (await _by_start(hass))[start.strftime("%Y-%m-%d %H:%M")]
    assert night["summary"] == "Bad night"
    assert night["progress"] == PROGRESS_DONE
    assert night["end"][:16] == "2027-01-14T06:00"
    assert night["planned_start"][:16] == "2027-01-13T21:00"
    assert night["planned_end"][:16] == "2027-01-14T07:00"
    assert [e["summary"] for e in (await _by_start(hass)).values()] == [
        "Sleep",
        "Sleep",
        "Bad night",
        "Late",
        "Late",
    ]
    _assert_file(hass, foreign=False)


@pytest.mark.parametrize("first", ["skip", "rename"])
@pytest.mark.parametrize("day", [13, FIRST_DAY], ids=["third", "first"])
async def test_this_and_future_delete_after_a_change_of_that_day(
    hass: HomeAssistant, sleep: None, first: str, day: int
) -> None:
    """2: the EXDATE next to the override does not hide the rest."""
    uid = await _create_series(hass)
    if first == "skip":
        await _action(hass, "skip_event", uid=uid, recurrence_id=_rid(day))
    else:
        await _action(
            hass, "update_event", uid=uid, recurrence_id=_rid(day), summary="Nap"
        )
    await _action(
        hass,
        "delete_event",
        uid=uid,
        recurrence_id=_rid(day),
        recurrence_range="THISANDFUTURE",
    )
    assert list(await _by_start(hass)) == [
        f"2027-01-{d} 21:00" for d in range(FIRST_DAY, day)
    ]
    text = _path(hass).read_text(encoding="utf-8")
    assert text.count("BEGIN:VEVENT") == (day > FIRST_DAY)


async def test_single_changes_read_the_part_that_holds_them(
    hass: HomeAssistant, sleep: None
) -> None:
    """3: fields and length come from the split-off part."""
    uid = await _create_series(hass)
    await _action(
        hass,
        "update_event",
        uid=uid,
        recurrence_id=_rid(13),
        recurrence_range="THISANDFUTURE",
        fields=NEW_FIELDS,
        start_date_time=_night(13, 22),
        end_date_time=_night(14, 5),
    )
    later = _night(14, 22).strftime("%Y%m%dT%H%M%S")
    await _action(
        hass, "start_event", uid=uid, recurrence_id=later, time=_night(14, 22, 10)
    )
    last = _night(15, 22).strftime("%Y%m%dT%H%M%S")
    await _action(hass, "skip_event", uid=uid, recurrence_id=last)

    shown = await _by_start(hass)
    started, skipped = shown["2027-01-14 22:10"], shown["2027-01-15 22:00"]
    assert started["progress"] == PROGRESS_RUNNING
    assert skipped["progress"] == PROGRESS_SKIPPED
    for night in (started, skipped):
        assert night["fields"] == NEW_FIELDS
        assert _clock(night)[1] == "05:00"
    assert shown["2027-01-12 21:00"]["fields"] == FIELDS
    _assert_file(hass, foreign=False)


@pytest.mark.parametrize("anchor", [None, 18], ids=["all", "this_and_future"])
async def test_a_byday_series_follows_to_another_weekday(
    hass: HomeAssistant, sleep: None, anchor: int | None
) -> None:
    """4: BYDAY=MO becomes BYDAY=TU from the moved day on."""
    uid = await _create_series(hass, "FREQ=WEEKLY;COUNT=4;BYDAY=MO")
    day = anchor or FIRST_DAY
    data: dict[str, Any] = {
        "start_date_time": _night(day + 1),
        "end_date_time": _night(day + 2, 7),
    }
    if anchor is not None:
        data |= {"recurrence_id": _rid(anchor), "recurrence_range": "THISANDFUTURE"}
    await _action(hass, "update_event", uid=uid, **data)

    tuesdays = ["2027-01-19 21:00", "2027-01-26 21:00", "2027-02-02 21:00"]
    first = "2027-01-12 21:00" if anchor is None else "2027-01-11 21:00"
    assert list(await _by_start(hass)) == [first, *tuesdays]


async def test_a_rule_that_cannot_follow_is_refused(
    hass: HomeAssistant, sleep: None
) -> None:
    """4: a monthly BYMONTHDAY rule needs a new repetition to move."""
    uid = await _create_series(hass, "FREQ=MONTHLY;COUNT=3;BYMONTHDAY=11")
    before = _path(hass).read_bytes()
    with pytest.raises(ServiceValidationError) as err:
        await _action(
            hass,
            "update_event",
            uid=uid,
            start_date_time=_night(12),
            end_date_time=_night(13, 7),
        )
    assert err.value.translation_key == "series_day_needs_repetition"
    assert _path(hass).read_bytes() == before


async def test_excluded_days_stay_when_the_series_moves_there_and_back(
    hass: HomeAssistant, sleep: None
) -> None:
    """5: the skipped 18th shows once, the deleted 25th stays deleted."""
    uid = await _create_series(hass, "FREQ=WEEKLY;COUNT=4")
    await _action(hass, "skip_event", uid=uid, recurrence_id=_rid(18))
    await _action(hass, "delete_event", uid=uid, recurrence_id=_rid(25))
    await _action(
        hass,
        "update_event",
        uid=uid,
        start_date_time=_night(12),
        end_date_time=_night(13, 7),
    )
    assert list(await _by_start(hass)) == [
        "2027-01-12 21:00",
        "2027-01-18 21:00",  # the skipped one, now a single event
        "2027-01-19 21:00",
        "2027-02-02 21:00",
    ]
    await _action(
        hass,
        "update_event",
        uid=uid,
        start_date_time=_night(11),
        end_date_time=_night(12, 7),
    )
    shown = await _by_start(hass)
    assert list(shown) == ["2027-01-11 21:00", "2027-01-18 21:00", "2027-02-01 21:00"]
    assert shown["2027-01-18 21:00"]["progress"] == PROGRESS_SKIPPED


@pytest.fixture
def elapsed_durations(monkeypatch: pytest.MonkeyPatch) -> None:
    """Make ``computed_duration`` elapsed time, as from ical 15.0.0 on.

    docs/upstream.md: from 15.0.0 a series' length is elapsed time over a
    clock change. Core pins 14.3.1, which this suite runs on; the patch gives
    the same lengths, so the test also holds for the later versions.
    """

    def computed_duration(event: Event) -> datetime.timedelta:
        if event.duration is not None:
            return event.duration
        start, end = event.dtstart, event.end
        if not isinstance(start, DT) or not isinstance(end, DT):
            return end - start
        start, end = (v if v.tzinfo else v.replace(tzinfo=ZURICH) for v in (start, end))
        return end.astimezone(datetime.UTC) - start.astimezone(datetime.UTC)

    monkeypatch.setattr(Event, "computed_duration", property(computed_duration))


@pytest.mark.parametrize("step", ["title_from_there", "skip", "start", "rename"])
async def test_the_night_of_a_clock_change_keeps_wall_clock_times(
    hass: HomeAssistant, sleep: None, elapsed_durations: None, step: str
) -> None:
    """6: 21:00 to 07:00 on every night, the one of 27 to 28 March too."""
    uid = await _create_series(hass, start=DT(2027, 3, 26, 21))
    change = "20270327T210000"  # the clock moves forward that night
    if step == "title_from_there":
        await _action(
            hass,
            "update_event",
            uid=uid,
            recurrence_id=change,
            recurrence_range="THISANDFUTURE",
            summary="Late",
        )
    elif step == "skip":
        await _action(hass, "skip_event", uid=uid, recurrence_id=change)
    elif step == "start":
        await _action(
            hass,
            "start_event",
            uid=uid,
            recurrence_id=change,
            time=DT(2027, 3, 27, 21, 30),
        )
    else:
        await _action(
            hass, "update_event", uid=uid, recurrence_id=change, summary="Nap"
        )

    shown = await _by_start(hass, "2027-03-20", "2027-04-10")
    assert len(shown) == 5
    for start, night in shown.items():
        assert _clock(night)[1] == "07:00", (start, night["end"])
    if step == "start":
        assert shown["2027-03-27 21:30"]["planned_end"][11:16] == "07:00"


# --- links (ADR-0008) ----------------------------------------------------------

FAMILY = "calendar.family"


def _without_links(event: Any) -> tuple[Any, ...]:
    return (
        event.start,
        event.end,
        event.summary,
        event.progress,
        event.reason,
        event.planned_start,
        event.planned_end,
        event.fields,
    )


async def _link(hass: HomeAssistant, **data: Any) -> None:
    hass.states.async_set(FAMILY, "off")
    await _action(
        hass, "link_event", with_calendar=FAMILY, with_uid="abc123@google.com", **data
    )


async def test_link_and_unlink_a_whole_series(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    """Every occurrence follows, the recorded ones too; their record stays."""
    before = [_without_links(e) for e in await _events(hass)]
    await _link(hass, uid=UID)

    events = await _events(hass)
    assert [_without_links(e) for e in events] == before
    assert len(events) == 9
    for event in events:
        assert event.source is not None
        assert event.source["calendar"] == FAMILY
        assert event.source["recurrence_id"] is None
    progress = {e.start.day: e.progress for e in events}
    assert progress[DONE] == PROGRESS_DONE
    assert progress[SKIPPED] == PROGRESS_SKIPPED
    _assert_file(hass)

    await _action(hass, "unlink_event", uid=UID)
    events = await _events(hass)
    assert [_without_links(e) for e in events] == before
    assert all(e.source is None and e.group is None for e in events)
    _assert_file(hass)


@pytest.mark.parametrize("day", [12, DONE, MOVED])
async def test_link_and_unlink_only_one_occurrence(
    hass: HomeAssistant, entity: CunningPlanEntity, day: int
) -> None:
    before = [_without_links(e) for e in await _events(hass)]
    await _link(hass, uid=UID, recurrence_id=_rid(day), with_recurrence_id="g_12")

    events = await _events(hass)
    assert [_without_links(e) for e in events] == before
    linked = [e for e in events if e.source is not None]
    assert [e.recurrence_id for e in linked] == [_rid(day)]
    assert linked[0].source["recurrence_id"] == "g_12"

    await _action(hass, "unlink_event", uid=UID, recurrence_id=_rid(day))
    events = await _events(hass)
    assert [_without_links(e) for e in events] == before
    assert all(e.source is None for e in events)


async def test_unlink_one_occurrence_of_a_linked_series(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    await _link(hass, uid=UID)
    before = [_without_links(e) for e in await _events(hass)]

    await _action(hass, "unlink_event", uid=UID, recurrence_id=_rid(DONE))

    events = await _events(hass)
    assert [_without_links(e) for e in events] == before
    unlinked = [e.recurrence_id for e in events if e.source is None]
    assert unlinked == [_rid(DONE)]
    done = next(e for e in events if e.recurrence_id == _rid(DONE))
    assert done.progress == PROGRESS_DONE
    assert done.planned_start == _night(DONE)


async def test_a_linked_series_refuses_new_times_for_one_night(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    await _link(hass, uid=UID)
    with pytest.raises(ServiceValidationError) as err:
        await _action(
            hass,
            "update_event",
            uid=UID,
            recurrence_id=_rid(12),
            start_date_time="2027-01-12 22:00:00",
            end_date_time="2027-01-13 07:00:00",
        )
    assert err.value.translation_key == "linked_times"
    # A state without friendly_name is named after its object id.
    assert err.value.translation_placeholders == {"calendar": "family"}
    with pytest.raises(ServiceValidationError):
        await _action(
            hass,
            "update_event",
            uid=UID,
            recurrence_id=_rid(12),
            recurrence_range="THISANDFUTURE",
            start_date_time="2027-01-12 22:00:00",
        )
    await _action(hass, "update_event", uid=UID, fields=NEW_FIELDS)
    assert {e.fields["note"] for e in await _events(hass)} >= {NEW_FIELDS["note"]}


# --- keep_apart (ADR-0008, amendment 2027-01-01) ---------------------------


async def _keep_apart(hass: HomeAssistant) -> None:
    hass.states.async_set(FAMILY, "off")
    await _action(
        hass,
        "keep_apart",
        uid=UID,
        with_calendar=FAMILY,
        with_uid="abc123@google.com",
    )


def _all_keep_it(events: list[Any]) -> None:
    assert len(events) == 9
    for event in events:
        assert event.not_same == [{"calendar": FAMILY, "uid": "abc123@google.com"}], (
            event.recurrence_id
        )


async def test_keep_apart_covers_every_occurrence_of_a_series(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    """The overrides too, the recorded ones included; nothing else changes."""
    before = [_without_links(e) for e in await _events(hass)]
    await _keep_apart(hass)

    events = await _events(hass)
    _all_keep_it(events)
    assert [_without_links(e) for e in events] == before
    assert all(e.source is None and e.group is None for e in events)
    _assert_file(hass)


@pytest.mark.parametrize(
    "edit",
    [
        Edit(summary="Nap", fields=NEW_FIELDS),
        Edit(**NEW_TIMES),
        Edit(anchor=17, **{"start": _night(17, 22), "end": _night(18, 7)}),
        Edit(anchor=14, rrule="FREQ=DAILY;COUNT=3"),
    ],
)
async def test_not_same_survives_edits_and_splits_of_the_series(
    hass: HomeAssistant, entity: CunningPlanEntity, edit: Edit
) -> None:
    await _keep_apart(hass)
    await _edit_by_action(hass, edit)

    events = await _events(hass)
    assert events
    for event in events:
        assert event.not_same == [{"calendar": FAMILY, "uid": "abc123@google.com"}]
    _assert_file(hass)


async def test_not_same_survives_moving_and_recording_an_occurrence(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    await _keep_apart(hass)
    await _action(
        hass,
        "update_event",
        uid=UID,
        recurrence_id=_rid(12),
        start_date_time="2027-01-12 22:00:00",
        end_date_time="2027-01-13 08:00:00",
    )
    await _action(hass, "skip_event", uid=UID, recurrence_id=_rid(17))
    await _action(hass, "skip_event", uid=UID, recurrence_id=_rid(18))

    events = await _events(hass)
    _all_keep_it(events)
    progress = {e.recurrence_id: e.progress for e in events}
    assert progress[_rid(17)] == PROGRESS_SKIPPED
    assert progress[_rid(18)] == PROGRESS_SKIPPED
    assert progress[_rid(DONE)] == PROGRESS_DONE
    _assert_file(hass)


async def test_link_removes_not_same_from_the_whole_series(
    hass: HomeAssistant, entity: CunningPlanEntity
) -> None:
    await _keep_apart(hass)
    await _link(hass, uid=UID, recurrence_id=_rid(12))

    events = await _events(hass)
    assert all(e.not_same == [] for e in events)
    assert [e.recurrence_id for e in events if e.source is not None] == [_rid(12)]


# --- monthly and yearly (#224) ---------------------------------------------
#
# 11 January 2027 is a Monday, so 18 January is the third Monday and 25
# January the last; 1 February and 1 March are Mondays too. Europe/Zurich
# changes its clocks on 28 March and 31 October 2027.


def _starts(shown: Mapping[str, Any]) -> list[str]:
    return [start[:10] for start in shown]


@pytest.mark.parametrize(
    ("rrule", "start", "expected"),
    [
        (
            "FREQ=MONTHLY;COUNT=3",
            _night(15),
            ["2027-01-15", "2027-02-15", "2027-03-15"],
        ),
        (
            "FREQ=MONTHLY;BYDAY=3MO;COUNT=3",
            _night(18),
            ["2027-01-18", "2027-02-15", "2027-03-15"],
        ),
        (
            "FREQ=MONTHLY;BYDAY=-1MO;COUNT=3",
            _night(25),
            ["2027-01-25", "2027-02-22", "2027-03-29"],
        ),
        (
            "FREQ=MONTHLY;INTERVAL=2;COUNT=3",
            _night(15),
            ["2027-01-15", "2027-03-15", "2027-05-15"],
        ),
        (
            "FREQ=MONTHLY;UNTIL=20270515T235959",
            _night(15),
            ["2027-01-15", "2027-02-15", "2027-03-15", "2027-04-15", "2027-05-15"],
        ),
        (
            "FREQ=MONTHLY;COUNT=4",
            _night(31),
            ["2027-01-31", "2027-03-31", "2027-05-31", "2027-07-31"],
        ),
        (
            "FREQ=YEARLY;COUNT=3",
            DT(2027, 3, 15, 21),
            ["2027-03-15", "2028-03-15", "2029-03-15"],
        ),
        (
            "FREQ=YEARLY;COUNT=2",
            DT(2028, 2, 29, 21),
            ["2028-02-29", "2032-02-29"],
        ),
    ],
    ids=[
        "date",
        "third_monday",
        "last_monday",
        "interval",
        "until",
        "31st",
        "yearly",
        "29_february",
    ],
)
async def test_monthly_and_yearly_series(
    hass: HomeAssistant, sleep: None, rrule: str, start: DT, expected: list[str]
) -> None:
    """Each rule the form writes expands as RFC 5545 says; missing days are left out."""
    await _create_series(hass, rrule, start=start)
    shown = await _by_start(hass, "2027-01-01", "2033-01-01")
    assert _starts(shown) == expected
    assert all(_clock(e) == ("21:00", "07:00") for e in shown.values())


async def test_monthly_series_keeps_the_wall_clock_across_both_clock_changes(
    hass: HomeAssistant, sleep: None
) -> None:
    """The last Saturday night, 21:00 to 07:00, in March and October too."""
    await _create_series(
        hass, "FREQ=MONTHLY;BYDAY=-1SA;COUNT=8", start=DT(2027, 3, 27, 21)
    )
    shown = await _by_start(hass, "2027-03-01", "2027-12-01")
    assert _starts(shown) == [
        "2027-03-27",
        "2027-04-24",
        "2027-05-29",
        "2027-06-26",
        "2027-07-31",
        "2027-08-28",
        "2027-09-25",
        "2027-10-30",
    ]
    assert all(_clock(e) == ("21:00", "07:00") for e in shown.values())


async def test_all_day_monthly_series_until_a_date(
    hass: HomeAssistant, sleep: None
) -> None:
    """All-day: UNTIL is a date, BYDAY works the same."""
    await _action(
        hass,
        "create_event",
        summary="Mowing",
        start_date="2027-01-18",
        end_date="2027-01-19",
        rrule="FREQ=MONTHLY;BYDAY=3MO;UNTIL=20270315",
    )
    shown = await _by_start(hass, "2027-01-01", "2028-01-01")
    assert list(shown) == ["2027-01-18", "2027-02-15", "2027-03-15"]


@pytest.mark.parametrize(
    ("count", "expected"),
    [(10, 10), (5, 7)],
    ids=["unchanged_keeps_the_total", "changed_counts_from_there"],
)
async def test_this_and_future_with_a_count(
    hass: HomeAssistant, sleep: None, count: int, expected: int
) -> None:
    """Case 5: 10 times, the third one becomes "third Monday" from there."""
    uid = await _create_series(hass, "FREQ=MONTHLY;COUNT=10", start=_night(15))
    rid = DT(2027, 3, 15, 21).strftime("%Y%m%dT%H%M%S")
    await _action(
        hass,
        "update_event",
        uid=uid,
        recurrence_id=rid,
        recurrence_range="THISANDFUTURE",
        rrule=f"FREQ=MONTHLY;BYDAY=3MO;COUNT={count}",
    )
    shown = await _by_start(hass, "2027-01-01", "2029-01-01")
    starts = _starts(shown)
    assert len(starts) == expected
    # 19 April is the third Monday of April 2027.
    assert starts[:4] == ["2027-01-15", "2027-02-15", "2027-03-15", "2027-04-19"]
    _assert_file(hass, foreign=False)

    # "All" after the split: the count counts from the series' first day.
    await _action(hass, "update_event", uid=uid, rrule="FREQ=MONTHLY;COUNT=4")
    shown = await _by_start(hass, "2027-01-01", "2029-01-01")
    assert _starts(shown) == ["2027-01-15", "2027-02-15", "2027-03-15", "2027-04-15"]


async def test_a_recorded_occurrence_of_a_monthly_series_survives_a_new_rule(
    hass: HomeAssistant, sleep: None
) -> None:
    """Case 8 (ADR-0004): the done February night stays, as a single event."""
    uid = await _create_series(hass, "FREQ=MONTHLY;COUNT=4", start=_night(15))
    rid = DT(2027, 2, 15, 21).strftime("%Y%m%dT%H%M%S")
    await _action(
        hass, "start_event", uid=uid, recurrence_id=rid, time=DT(2027, 2, 15, 21, 30)
    )
    await _action(
        hass, "finish_event", uid=uid, recurrence_id=rid, time=DT(2027, 2, 16, 6)
    )
    await _action(
        hass, "update_event", uid=uid, rrule="FREQ=MONTHLY;INTERVAL=2;COUNT=3"
    )

    shown = await _by_start(hass, "2027-01-01", "2028-01-01")
    assert list(shown) == [
        "2027-01-15 21:00",
        "2027-02-15 21:30",
        "2027-03-15 21:00",
        "2027-05-15 21:00",
    ]
    done = shown["2027-02-15 21:30"]
    assert done["progress"] == PROGRESS_DONE
    assert done["planned_start"][:16] == "2027-02-15T21:00"


@pytest.mark.parametrize("service", ["create_event", "update_event"])
@pytest.mark.parametrize(
    "rrule", ["every month", "FREQ=SOMETIMES", "FREQ=MONTHLY;BYDAY=9XX"]
)
async def test_an_unreadable_rule_is_refused(
    hass: HomeAssistant, sleep: None, service: str, rrule: str
) -> None:
    """Case 11: a translated error, and the file stays as it was."""
    uid = await _create_series(hass, "FREQ=MONTHLY;COUNT=3", start=_night(15))
    before = _path(hass).read_bytes()
    data: dict[str, Any] = {"rrule": rrule}
    if service == "update_event":
        data["uid"] = uid
    else:
        data |= {"start_date_time": _night(20), "end_date_time": _night(21, 7)}
    with pytest.raises(ServiceValidationError) as err:
        await _action(hass, service, **data)
    assert err.value.translation_key == "invalid_rrule"
    assert _path(hass).read_bytes() == before
