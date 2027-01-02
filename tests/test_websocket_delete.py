"""``cunning_plan/type/delete`` and ``cunning_plan/calendar/delete`` (#218)."""

from __future__ import annotations

import datetime
from pathlib import Path
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser

from custom_components.cunning_plan.model import Metadata
from custom_components.cunning_plan.store import calendar_path

TYPE_DELETE = "cunning_plan/type/delete"
CALENDAR_DELETE = "cunning_plan/calendar/delete"
ALEX = "calendar.alex"
SAM = "calendar.sam"
LAWN = "calendar.lawn"
FOREIGN = "calendar.google"

START = datetime.datetime(2027, 1, 11, 13, 0)
END = datetime.datetime(2027, 1, 11, 14, 0)


def _subentry(subentry_id: str, subentry_type: str, title: str, **data: Any):
    return ConfigSubentry(
        data=MappingProxyType(data),
        subentry_id=subentry_id,
        subentry_type=subentry_type,
        title=title,
        unique_id=None,
    )


def _ics(hass: HomeAssistant, subentry_id: str) -> Path:
    return calendar_path(hass, subentry_id)


@pytest.fixture
async def entry(hass: HomeAssistant, config_entry: MockConfigEntry) -> MockConfigEntry:
    """Three types; Alex is limited to two, Lawn only to mowing, Sam is unreadable."""
    for subentry in (
        _subentry("type_sleep", "event_type", "Sleep", key="sleep", name="Sleep"),
        _subentry("type_school", "event_type", "School", key="school", name="School"),
        _subentry("type_mow", "event_type", "Mowing", key="mowing", name="Mowing"),
        _subentry(
            "cal_alex",
            "calendar",
            "Alex",
            name="Alex",
            types=["sleep", "school"],
            default_type="sleep",
        ),
        _subentry(
            "cal_lawn",
            "calendar",
            "Lawn",
            name="Lawn",
            types=["mowing"],
            default_type="mowing",
        ),
        _subentry("cal_sam", "calendar", "Sam", name="Sam", types=[]),
    ):
        hass.config_entries.async_add_subentry(config_entry, subentry)
    hass.states.async_set(FOREIGN, "off")
    path = _ics(hass, "cal_sam")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nnot ical", encoding="utf-8")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    return config_entry


async def _client(hass: HomeAssistant, hass_ws_client, user: MockUser | None = None):
    if user is None:
        return await hass_ws_client(hass)
    refresh = await hass.auth.async_create_refresh_token(user, "http://example.com")
    return await hass_ws_client(hass, hass.auth.async_create_access_token(refresh))


async def _send(hass: HomeAssistant, client, **msg: Any) -> dict[str, Any]:
    await client.send_json_auto_id(msg)
    response = await client.receive_json()
    await hass.async_block_till_done()
    return response


def _error(response: dict[str, Any], code: str) -> None:
    assert not response["success"], response
    assert response["error"]["code"] == code, response


def _entity(hass: HomeAssistant, entity_id: str):
    return hass.data[DATA_COMPONENT].get_entity(entity_id)


async def _add(hass: HomeAssistant, entity_id: str, type_key: str | None, **event):
    event = {"summary": "x", "dtstart": START, "dtend": END, **event}
    return await _entity(hass, entity_id).async_create_typed_event(
        event, Metadata(event_type=type_key) if type_key else None
    )


async def _readable_calendars(hass: HomeAssistant) -> None:
    """Make Sam readable: the unreadable file is replaced and the entry reloaded."""
    _ics(hass, "cal_sam").write_text("", encoding="utf-8")


# Dry run.


async def test_type_dry_run_counts_and_changes_nothing(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    # A series counts once; an untyped event and another type do not count.
    await _add(hass, ALEX, "sleep", rrule="FREQ=DAILY;COUNT=3")
    await _add(hass, ALEX, "sleep")
    await _add(hass, ALEX, "school")
    await _add(hass, ALEX, None)
    client = await _client(hass, hass_ws_client)
    before = {sid: dict(sub.data) for sid, sub in entry.subentries.items()}

    for extra in ({}, {"confirm": False}):
        response = await _send(hass, client, type=TYPE_DELETE, key="sleep", **extra)
        assert response["success"], response
        # Sam's file cannot be read.
        assert response["result"] == {"events": None, "only_type_in": []}
    response = await _send(hass, client, type=TYPE_DELETE, key="mowing")
    assert response["result"]["only_type_in"] == [LAWN]
    assert {sid: dict(sub.data) for sid, sub in entry.subentries.items()} == before


async def test_type_dry_run_counts_when_every_calendar_is_readable(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    await _readable_calendars(hass)
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    await _add(hass, ALEX, "sleep", rrule="FREQ=DAILY;COUNT=3")
    await _add(hass, ALEX, "sleep")
    await _add(hass, SAM, "sleep")
    await _add(hass, ALEX, "school")
    client = await _client(hass, hass_ws_client)

    response = await _send(hass, client, type=TYPE_DELETE, key="sleep")

    assert response["result"] == {"events": 3, "only_type_in": []}


async def test_calendar_dry_run_counts_series_once_and_null_if_unreadable(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    await _add(hass, ALEX, "sleep", rrule="FREQ=DAILY;COUNT=3")
    await _add(hass, ALEX, None)
    client = await _client(hass, hass_ws_client)

    response = await _send(hass, client, type=CALENDAR_DELETE, entity_id=ALEX)
    assert response["result"] == {"events": 2}
    response = await _send(
        hass, client, type=CALENDAR_DELETE, entity_id=ALEX, confirm=False
    )
    assert response["result"] == {"events": 2}
    response = await _send(hass, client, type=CALENDAR_DELETE, entity_id=SAM)
    assert response["result"] == {"events": None}
    assert "cal_alex" in entry.subentries


# Rights.


@pytest.mark.parametrize("confirm", [None, False, True])
@pytest.mark.parametrize("access", ["admin", "everyone"])
async def test_a_normal_user_is_refused(
    hass: HomeAssistant,
    hass_ws_client,
    entry: MockConfigEntry,
    hass_read_only_user: MockUser,
    access: str,
    confirm: bool | None,
) -> None:
    hass_read_only_user.mock_policy({"entities": True})
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "settings_access": access}
    )
    await hass.async_block_till_done()
    client = await _client(hass, hass_ws_client, hass_read_only_user)
    extra = {} if confirm is None else {"confirm": confirm}

    _error(
        await _send(hass, client, type=TYPE_DELETE, key="sleep", **extra),
        "unauthorized",
    )
    _error(
        await _send(hass, client, type=CALENDAR_DELETE, entity_id=ALEX, **extra),
        "unauthorized",
    )
    assert "type_sleep" in entry.subentries
    assert "cal_alex" in entry.subentries


# Deleting a type.


async def test_deleting_a_type_cleans_up_the_calendars(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    uid = await _add(hass, ALEX, "sleep")
    runtime = entry.runtime_data
    client = await _client(hass, hass_ws_client)

    response = await _send(hass, client, type=TYPE_DELETE, key="sleep", confirm=True)

    assert response["success"], response
    assert response["result"] == {}
    assert "type_sleep" not in entry.subentries
    assert dict(entry.subentries["cal_alex"].data) == {
        "name": "Alex",
        "types": ["school"],
    }
    # One reload, and the event keeps its type.
    assert entry.runtime_data is not runtime
    entity = _entity(hass, ALEX)
    assert entity.stored_metadata(uid, None).event_type == "sleep"
    # Everything else stays.
    assert dict(entry.subentries["cal_sam"].data) == {"name": "Sam", "types": []}
    assert "type_school" in entry.subentries


async def test_the_only_allowed_type_keeps_the_calendar_limited(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    response = await _send(hass, client, type=TYPE_DELETE, key="mowing", confirm=True)

    assert response["success"], response
    assert "type_mow" not in entry.subentries
    assert dict(entry.subentries["cal_lawn"].data) == {
        "name": "Lawn",
        "types": ["mowing"],
    }
    # Saving that calendar afterwards still works.
    await client.send_json_auto_id(
        {"type": "cunning_plan/calendar/save", "entity_id": LAWN, "name": "Lawn 2"}
    )
    saved = await client.receive_json()
    await hass.async_block_till_done()
    assert saved["success"], saved
    assert entry.subentries["cal_lawn"].data["types"] == ["mowing"]


async def test_an_event_from_the_dialog_has_no_type_after_the_default_is_deleted(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    await _send(hass, client, type=TYPE_DELETE, key="mowing", confirm=True)

    entity = _entity(hass, LAWN)
    assert entity.default_type is None
    await entity.async_create_event(summary="Cut", dtstart=START, dtend=END)
    events = await entity.async_get_events(
        hass,
        datetime.datetime(2027, 1, 11, tzinfo=datetime.UTC),
        datetime.datetime(2027, 1, 12, tzinfo=datetime.UTC),
    )
    assert [e.event_type for e in events] == [None]


async def test_unknown_key_and_unknown_calendar_change_nothing(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    before = {sid: dict(sub.data) for sid, sub in entry.subentries.items()}

    _error(
        await _send(hass, client, type=TYPE_DELETE, key="nope", confirm=True),
        "unknown_type",
    )
    for entity_id in (FOREIGN, "calendar.missing"):
        for confirm in (False, True):
            _error(
                await _send(
                    hass,
                    client,
                    type=CALENDAR_DELETE,
                    entity_id=entity_id,
                    confirm=confirm,
                ),
                "unknown_calendar",
            )
    assert {sid: dict(sub.data) for sid, sub in entry.subentries.items()} == before
    assert hass.states.get(FOREIGN) is not None


async def test_not_loaded(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.config_entries.async_unload(config_entry.entry_id)
    client = await _client(hass, hass_ws_client)
    _error(await _send(hass, client, type=TYPE_DELETE, key="sleep"), "not_found")
    _error(await _send(hass, client, type=CALENDAR_DELETE, entity_id=ALEX), "not_found")


# Deleting a calendar.


async def test_deleting_a_calendar_keeps_its_file(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    await _add(hass, ALEX, "sleep")
    registry = er.async_get(hass)
    alex_id = registry.async_get(ALEX).id
    lawn_id = registry.async_get(LAWN).id
    hass.config_entries.async_update_entry(
        entry,
        options={
            **entry.options,
            "calendars": [
                {"id": alex_id, "shown": False, "name": "A"},
                {"id": lawn_id, "shown": True},
            ],
        },
    )
    await hass.async_block_till_done()
    path = _ics(hass, "cal_alex")
    content = path.read_text(encoding="utf-8")
    assert content
    runtime = entry.runtime_data
    client = await _client(hass, hass_ws_client)

    response = await _send(
        hass, client, type=CALENDAR_DELETE, entity_id=ALEX, confirm=True
    )

    assert response["success"], response
    assert response["result"] == {}
    assert "cal_alex" not in entry.subentries
    assert registry.async_get(ALEX) is None
    assert hass.states.get(ALEX) is None
    assert entry.options["calendars"] == [{"id": lawn_id, "shown": True}]
    assert path.read_text(encoding="utf-8") == content
    assert entry.runtime_data is not runtime
    assert {"cal_lawn", "cal_sam"} <= set(entry.subentries)
    assert dict(entry.subentries["cal_lawn"].data)["types"] == ["mowing"]


async def test_an_unreadable_calendar_can_be_deleted(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    path = _ics(hass, "cal_sam")
    content = path.read_text(encoding="utf-8")
    client = await _client(hass, hass_ws_client)

    response = await _send(
        hass, client, type=CALENDAR_DELETE, entity_id=SAM, confirm=True
    )

    assert response["success"], response
    assert "cal_sam" not in entry.subentries
    assert path.read_text(encoding="utf-8") == content
