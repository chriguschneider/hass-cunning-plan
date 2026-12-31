"""Calendar entities: storage, the calendar panel's commands and the API."""

from __future__ import annotations

import datetime
from http import HTTPStatus
from pathlib import Path
from types import MappingProxyType
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigEntryState, ConfigSubentry
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import Event as HassEvent
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.event import Event
from ical.types import ExtraProperty, Recur
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.cunning_plan.calendar import CunningPlanEntity
from custom_components.cunning_plan.const import (
    signal_calendar_changed,
    signal_progress_changed,
)
from custom_components.cunning_plan.model import (
    METADATA_PROPERTY,
    PROGRESS_DONE,
    PROGRESS_PLANNED,
    Metadata,
    dump_metadata,
)

ALEX = "calendar.alex"
SAM = "calendar.sam"
ALEX_ID = "subentry_alex"
SAM_ID = "subentry_sam"
SERIES_UID = "series-sleep"
FOREIGN = ExtraProperty(name="x-other-app", value='keep; me, "as is"')
SLEEP = Metadata(event_type="sleep", fields={"person": "person.alex"})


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
    """Two types and two calendars; Alex's calendar defaults to sleep."""
    entry = MockConfigEntry(domain="cunning_plan", title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry("type_sleep", "event_type", "Sleep", key="sleep", name="Sleep"),
        _subentry(
            "type_school",
            "event_type",
            "School",
            key="school",
            name="School",
            auto_done=True,
        ),
        _subentry(
            ALEX_ID,
            "calendar",
            "Alex",
            name="Alex",
            types=[],
            default_type="sleep",
        ),
        _subentry(SAM_ID, "calendar", "Sam", name="Sam", types=[]),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


def _path(hass: HomeAssistant, subentry_id: str) -> Path:
    return Path(hass.config.path(".storage", f"cunning_plan.{subentry_id}.ics"))


def _write_series(hass: HomeAssistant) -> None:
    """Alex's file: a typed daily series that also carries a foreign property."""
    calendar = Calendar()
    calendar.events.append(
        Event(
            uid=SERIES_UID,
            summary="Sleep",
            start=datetime.datetime(2027, 1, 11, 21, 0),
            end=datetime.datetime(2027, 1, 12, 7, 0),
            rrule=Recur.from_rrule("FREQ=DAILY;COUNT=5"),
            extras=[
                FOREIGN,
                ExtraProperty(name=METADATA_PROPERTY, value=dump_metadata(SLEEP)),
            ],
        )
    )
    path = _path(hass, ALEX_ID)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(IcsCalendarStream.calendar_to_ics(calendar), encoding="utf-8")


async def _setup(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _ws(hass_ws_client, hass: HomeAssistant, **msg: Any) -> dict[str, Any]:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(msg)
    return await client.receive_json()


async def _api_events(
    hass_client, entity_id: str, start: str, end: str
) -> list[dict[str, Any]]:
    client = await hass_client()
    response = await client.get(
        f"/api/calendars/{entity_id}", params={"start": start, "end": end}
    )
    assert response.status == HTTPStatus.OK
    return await response.json()


async def _january(hass_client) -> list[dict[str, Any]]:
    return await _api_events(
        hass_client, ALEX, "2027-01-01T00:00:00Z", "2027-02-01T00:00:00Z"
    )


def _entity(hass: HomeAssistant, entity_id: str) -> CunningPlanEntity:
    entity = hass.data[DATA_COMPONENT].get_entity(entity_id)
    assert isinstance(entity, CunningPlanEntity)
    return entity


def _file_text(hass: HomeAssistant, subentry_id: str = ALEX_ID) -> str:
    return _path(hass, subentry_id).read_text(encoding="utf-8")


def _assert_every_component_keeps_foreign(hass: HomeAssistant) -> None:
    text = _file_text(hass)
    components = text.count("BEGIN:VEVENT")
    assert components
    unfolded = text.replace("\r\n ", "").replace("\n ", "")
    assert unfolded.count(f"X-OTHER-APP:{FOREIGN.value}") == components


async def test_entities_per_calendar_subentry(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)

    registry = er.async_get(hass)
    alex = registry.async_get(ALEX)
    assert alex.unique_id == ALEX_ID
    assert alex.config_subentry_id == ALEX_ID
    assert hass.states.get(SAM).state == "off"
    assert hass.states.get(SAM).attributes["revision"] == 0


async def test_events_survive_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_ws_client, hass_client
) -> None:
    await _setup(hass, config_entry)
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/create",
        entity_id=ALEX,
        event={
            "summary": "Nap",
            "dtstart": "2027-01-12T13:00:00",
            "dtend": "2027-01-12T14:00:00",
        },
    )
    assert result["success"], result

    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()

    [event] = await _january(hass_client)
    assert event["summary"] == "Nap"
    # Created in the panel without metadata: the calendar's default type.
    assert event["event_type"] == "sleep"
    assert event["fields"] == {}
    assert event["progress"] == PROGRESS_PLANNED


async def test_calendar_without_default_type_creates_untyped_events(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_ws_client, hass_client
) -> None:
    await _setup(hass, config_entry)
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/create",
        entity_id=SAM,
        event={"summary": "Read", "dtstart": "2027-01-12", "dtend": "2027-01-13"},
    )
    assert result["success"], result

    [event] = await _api_events(
        hass_client, SAM, "2027-01-01T00:00:00Z", "2027-02-01T00:00:00Z"
    )
    assert event["event_type"] is None
    assert event["progress"] is None
    assert METADATA_PROPERTY.upper() not in _file_text(hass, SAM_ID)


async def test_series_edits_keep_type_fields_and_foreign_properties(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_ws_client, hass_client
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    events = await _january(hass_client)
    assert len(events) == 5

    # The whole series.
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/update",
        entity_id=ALEX,
        uid=SERIES_UID,
        event={
            "summary": "Night",
            "dtstart": "2027-01-11T21:30:00",
            "dtend": "2027-01-12T07:00:00",
            "rrule": "FREQ=DAILY;COUNT=5",
        },
    )
    assert result["success"], result
    # Only this one: the second night.
    second = (await _january(hass_client))[1]
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/update",
        entity_id=ALEX,
        uid=SERIES_UID,
        recurrence_id=second["recurrence_id"],
        event={
            "summary": "Late night",
            "dtstart": "2027-01-12T23:00:00",
            "dtend": "2027-01-13T07:00:00",
        },
    )
    assert result["success"], result
    # This and future: from the fourth night on.
    fourth = (await _january(hass_client))[3]
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/update",
        entity_id=ALEX,
        uid=SERIES_UID,
        recurrence_id=fourth["recurrence_id"],
        recurrence_range="THISANDFUTURE",
        event={
            "summary": "Early night",
            "dtstart": "2027-01-14T20:00:00",
            "dtend": "2027-01-15T06:00:00",
            "rrule": "FREQ=DAILY",
        },
    )
    assert result["success"], result

    events = await _january(hass_client)
    assert [e["summary"] for e in events[:5]] == [
        "Night",
        "Late night",
        "Night",
        "Early night",
        "Early night",
    ]
    for event in events:
        assert event["event_type"] == "sleep"
        assert event["fields"] == {"person": "person.alex"}
    _assert_every_component_keeps_foreign(hass)

    # Delete only the third night; the others stay typed.
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/delete",
        entity_id=ALEX,
        uid=SERIES_UID,
        recurrence_id=events[2]["recurrence_id"],
    )
    assert result["success"], result
    events = await _january(hass_client)
    assert "Night" not in [e["summary"] for e in events[1:]]
    assert all(e["fields"] == {"person": "person.alex"} for e in events)


async def test_metadata_change_keeps_foreign_properties(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_client
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    entity = _entity(hass, ALEX)

    second = (await _january(hass_client))[1]
    sam = Metadata(event_type="sleep", fields={"person": "person.sam"})
    await entity.async_set_metadata(
        SERIES_UID, sam, recurrence_id=second["recurrence_id"]
    )
    events = await _january(hass_client)
    assert [e["fields"]["person"] for e in events] == [
        "person.alex",
        "person.sam",
        "person.alex",
        "person.alex",
        "person.alex",
    ]
    # The moved occurrence kept its times.
    assert events[1]["start"] == second["start"]
    _assert_every_component_keeps_foreign(hass)

    await entity.async_set_metadata(SERIES_UID, Metadata(event_type="nap"))
    events = await _january(hass_client)
    assert events[0]["event_type"] == "nap"
    _assert_every_component_keeps_foreign(hass)


async def test_api_returns_the_extra_attributes(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_client
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)

    event = (await _january(hass_client))[0]
    assert event["event_type"] == "sleep"
    assert event["fields"] == {"person": "person.alex"}
    assert event["progress"] == PROGRESS_PLANNED
    assert event["planned_start"] is None
    assert event["reason"] is None


async def test_auto_done_reads_as_done_once_over(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_client
) -> None:
    await _setup(hass, config_entry)
    entity = _entity(hass, SAM)
    await entity.async_create_event(
        summary="School",
        dtstart=datetime.datetime(2020, 1, 6, 8, 0),
        dtend=datetime.datetime(2020, 1, 6, 12, 0),
    )
    [stored] = await _api_events(
        hass_client, SAM, "2020-01-01T00:00:00Z", "2020-02-01T00:00:00Z"
    )
    await entity.async_set_metadata(stored["uid"], Metadata(event_type="school"))

    [event] = await _api_events(
        hass_client, SAM, "2020-01-01T00:00:00Z", "2020-02-01T00:00:00Z"
    )
    assert event["progress"] == PROGRESS_DONE
    # Computed when reading, never written.
    assert '"progress":"planned"' in _file_text(hass, SAM_ID)


async def test_every_change_bumps_revision_and_notifies(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    signals: list[None] = []
    async_dispatcher_connect(
        hass, signal_calendar_changed(ALEX_ID), lambda: signals.append(None)
    )
    entity = _entity(hass, ALEX)

    await entity.async_create_event(
        summary="Nap",
        dtstart=datetime.datetime(2027, 1, 12, 13, 0),
        dtend=datetime.datetime(2027, 1, 12, 14, 0),
    )
    await hass.async_block_till_done()
    assert hass.states.get(ALEX).attributes["revision"] == 1
    assert len(signals) == 1
    # Sam's calendar did not change.
    assert hass.states.get(SAM).attributes["revision"] == 0


async def test_failed_write_keeps_the_event_in_memory_and_file(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    entity = _entity(hass, ALEX)
    before = _file_text(hass)
    signals: list[None] = []
    async_dispatcher_connect(
        hass, signal_calendar_changed(ALEX_ID), lambda: signals.append(None)
    )

    with (
        patch("custom_components.cunning_plan.store.os.replace", side_effect=OSError),
        pytest.raises(OSError),
    ):
        await entity.async_delete_event(SERIES_UID)
    await hass.async_block_till_done()

    assert _file_text(hass) == before
    assert not signals
    assert hass.states.get(ALEX).attributes["revision"] == 0
    assert [e.uid for e in entity._store.calendar.events] == [SERIES_UID]

    # A later successful change does not carry the failed delete along.
    await entity.async_create_event(
        summary="Nap",
        dtstart=datetime.datetime(2027, 1, 12, 13, 0),
        dtend=datetime.datetime(2027, 1, 12, 14, 0),
    )
    assert SERIES_UID in {e.uid for e in entity._store.calendar.events}
    assert _file_text(hass).count("BEGIN:VEVENT") == 2


async def test_change_that_raises_leaves_memory_and_file_untouched(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    entity = _entity(hass, ALEX)
    before = _file_text(hass)
    progress: list[Any] = []
    async_dispatcher_connect(
        hass, signal_progress_changed(ALEX_ID), lambda changes: progress.append(changes)
    )
    live = entity._store.calendar
    snapshot = IcsCalendarStream.calendar_to_ics(live)

    def change(calendar: Calendar) -> None:
        calendar.events[0].summary = "Changed"
        raise RuntimeError("half way")

    with pytest.raises(RuntimeError):
        await entity._store.async_change(change)
    with pytest.raises(RuntimeError):
        await entity.async_record(
            lambda occurrences: (_ for _ in ()).throw(RuntimeError("half way"))
        )
    await hass.async_block_till_done()

    assert entity._store.calendar is live
    assert IcsCalendarStream.calendar_to_ics(live) == snapshot
    assert _file_text(hass) == before
    assert not progress
    assert hass.states.get(ALEX).attributes["revision"] == 0


async def test_successful_change_replaces_the_calendar_object(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    entity = _entity(hass, ALEX)
    old = entity._store.calendar

    await entity.async_create_event(
        summary="Nap",
        dtstart=datetime.datetime(2027, 1, 12, 13, 0),
        dtend=datetime.datetime(2027, 1, 12, 14, 0),
    )

    assert entity._store.calendar is not old
    assert len(old.events) == 1
    assert len(entity._store.calendar.events) == 2


async def test_revision_is_not_recorded(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    assert "revision" in _entity(hass, ALEX)._unrecorded_attributes


# Core's trigger polls every 15 minutes and stays attached until shutdown.
@pytest.mark.parametrize("expected_lingering_timers", [True])
async def test_builtin_trigger_sees_fields(
    hass: HomeAssistant, config_entry: MockConfigEntry, freezer
) -> None:
    """Core's calendar trigger reads ``trigger.calendar_event.fields.<key>``."""
    freezer.move_to("2027-01-11T20:00:00+00:00")
    await _setup(hass, config_entry)
    entity = _entity(hass, SAM)
    start = dt_util.now() + datetime.timedelta(minutes=5)
    await entity.async_create_event(
        summary="Sleep",
        dtstart=start,
        dtend=start + datetime.timedelta(hours=8),
    )
    uid = (
        await entity.async_get_events(hass, start, start + datetime.timedelta(hours=1))
    )[0].uid
    await entity.async_set_metadata(uid, SLEEP)

    fired: list[HassEvent] = []

    @callback
    def record(event: HassEvent) -> None:
        fired.append(event)

    hass.bus.async_listen("typed_test", record)
    assert await async_setup_component(
        hass,
        "automation",
        {
            "automation": {
                "triggers": {"trigger": "calendar", "entity_id": SAM, "event": "start"},
                "actions": {
                    "event": "typed_test",
                    "event_data": {
                        "person": "{{ trigger.calendar_event.fields.person }}",
                        "type": "{{ trigger.calendar_event.event_type }}",
                    },
                },
            }
        },
    )
    await hass.async_block_till_done()

    freezer.tick(datetime.timedelta(minutes=6))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()

    assert len(fired) == 1
    assert fired[0].data == {"person": "person.alex", "type": "sleep"}


async def test_broken_file_makes_only_that_calendar_unavailable(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_ws_client, hass_client
) -> None:
    path = _path(hass, ALEX_ID)
    path.parent.mkdir(parents=True, exist_ok=True)
    broken = b"BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:not a date\r\n"
    path.write_bytes(broken)

    await _setup(hass, config_entry)
    assert config_entry.state is ConfigEntryState.LOADED
    assert hass.states.get(ALEX).state == STATE_UNAVAILABLE

    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/create",
        entity_id=ALEX,
        event={"summary": "Nap", "dtstart": "2027-01-12", "dtend": "2027-01-13"},
    )
    assert not result["success"]

    # The other calendar works.
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/create",
        entity_id=SAM,
        event={"summary": "Read", "dtstart": "2027-01-12", "dtend": "2027-01-13"},
    )
    assert result["success"], result
    assert (
        len(
            await _api_events(
                hass_client, SAM, "2027-01-01T00:00:00Z", "2027-02-01T00:00:00Z"
            )
        )
        == 1
    )

    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert path.read_bytes() == broken


async def test_cut_off_file_makes_the_calendar_unavailable(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_ws_client
) -> None:
    """A file whose END lines are missing is never read as an empty calendar."""
    _write_series(hass)
    path = _path(hass, ALEX_ID)
    text = path.read_text(encoding="utf-8")
    cut_off = text[: text.index("END:VEVENT")].encode("utf-8")
    path.write_bytes(cut_off)

    await _setup(hass, config_entry)
    assert hass.states.get(ALEX).state == STATE_UNAVAILABLE
    assert hass.states.get(SAM).state != STATE_UNAVAILABLE

    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/create",
        entity_id=ALEX,
        event={"summary": "Nap", "dtstart": "2027-01-12", "dtend": "2027-01-13"},
    )
    assert not result["success"]
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert path.read_bytes() == cut_off


@pytest.mark.parametrize("content", ["", "\r\n"])
async def test_empty_file_is_an_empty_calendar(
    hass: HomeAssistant, config_entry: MockConfigEntry, content: str
) -> None:
    path = _path(hass, ALEX_ID)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    await _setup(hass, config_entry)
    assert hass.states.get(ALEX).state == "off"


async def test_event_across_a_clock_change_keeps_local_times(
    hass: HomeAssistant, config_entry: MockConfigEntry, hass_ws_client, hass_client
) -> None:
    """Europe moves the clock forward in the night to 28 March 2027."""
    await hass.config.async_set_time_zone("Europe/Zurich")
    await _setup(hass, config_entry)

    client = await hass_ws_client(hass)
    for event in (
        {
            "summary": "Night of the change",
            "dtstart": "2027-03-27T22:00:00",
            "dtend": "2027-03-28T07:00:00",
        },
        {
            "summary": "Series",
            "dtstart": "2027-04-02T21:00:00",
            "dtend": "2027-04-02T22:00:00",
        },
    ):
        await client.send_json_auto_id(
            {"type": "calendar/event/create", "entity_id": ALEX, "event": event}
        )
        result = await client.receive_json()
        assert result["success"], result
    # A daily series across the change: every start stays at 21:00 local.
    result = await _ws(
        hass_ws_client,
        hass,
        type="calendar/event/create",
        entity_id=SAM,
        event={
            "summary": "Bedtime",
            "dtstart": "2027-03-26T21:00:00",
            "dtend": "2027-03-26T21:30:00",
            "rrule": "FREQ=DAILY;COUNT=3",
        },
    )
    assert result["success"], result

    # Floating local times in the file, like core's local_calendar.
    text = _file_text(hass)
    assert "DTSTART:20270327T220000" in text
    assert "DTEND:20270328T070000" in text

    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    span = ("2027-03-20T00:00:00Z", "2027-03-31T00:00:00Z")
    [night] = await _api_events(hass_client, ALEX, *span)
    assert night["start"]["dateTime"] == "2027-03-27T22:00:00+01:00"
    assert night["end"]["dateTime"] == "2027-03-28T07:00:00+02:00"
    assert night["event_type"] == "sleep"

    series = await _api_events(hass_client, SAM, *span)
    assert [(e["start"]["dateTime"], e["end"]["dateTime"]) for e in series] == [
        ("2027-03-26T21:00:00+01:00", "2027-03-26T21:30:00+01:00"),
        ("2027-03-27T21:00:00+01:00", "2027-03-27T21:30:00+01:00"),
        ("2027-03-28T21:00:00+02:00", "2027-03-28T21:30:00+02:00"),
    ]


async def test_removing_a_calendar_keeps_its_file(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    before = _path(hass, ALEX_ID).read_bytes()

    assert hass.config_entries.async_remove_subentry(config_entry, ALEX_ID)
    await hass.async_block_till_done()

    assert config_entry.state is ConfigEntryState.LOADED
    assert hass.states.get(ALEX) is None or (
        hass.states.get(ALEX).state == STATE_UNAVAILABLE
    )
    assert _path(hass, ALEX_ID).read_bytes() == before


async def test_removing_the_integration_deletes_its_files(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _write_series(hass)
    await _setup(hass, config_entry)
    await _entity(hass, SAM).async_create_event(
        summary="Read",
        dtstart=datetime.date(2027, 1, 12),
        dtend=datetime.date(2027, 1, 13),
    )
    # A calendar removed earlier left its file behind; it goes too.
    assert hass.config_entries.async_remove_subentry(config_entry, ALEX_ID)
    await hass.async_block_till_done()
    assert _path(hass, ALEX_ID).exists()
    assert _path(hass, SAM_ID).exists()
    unrelated = _path(hass, "unrelated").with_name("local_calendar.alex.ics")
    unrelated.write_text("keep", encoding="utf-8")

    await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()

    assert not _path(hass, ALEX_ID).exists()
    assert not _path(hass, SAM_ID).exists()
    assert unrelated.read_text(encoding="utf-8") == "keep"
