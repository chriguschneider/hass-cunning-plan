"""Editing and deleting a series keeps what is recorded (ADR-0004, 2026-12-31).

Every case runs through the actions and through the calendar panel's
websocket command (``async_update_event``), on a nightly series with a done,
a running and a skipped occurrence and a planned one moved on its own.
"""

from __future__ import annotations

import datetime
from dataclasses import dataclass, field
from pathlib import Path
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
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


def _assert_file(hass: HomeAssistant) -> None:
    calendar = IcsCalendarStream.calendar_from_ics(
        _path(hass).read_text(encoding="utf-8")
    )
    for component in calendar.events:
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
