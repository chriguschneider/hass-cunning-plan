"""The server side of the guided setup (#195, ADR-0010)."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)

from . import test_websocket_api as api
from .test_websocket_api import _client, _loaded, _refused, _send, _settings_of

# Fixtures of the neighbouring module, registered under the same names.
config_entry = api.config_entry
user_who_controls = api.user_who_controls

SAVE = "cunning_plan/setup/save"
CREATE = "cunning_plan/setup/create"


def _entry(hass: HomeAssistant, **options: Any) -> MockConfigEntry:
    entry = MockConfigEntry(
        domain="cunning_plan", title="Cunning Plan", data={}, options=options
    )
    entry.add_to_hass(hass)
    return entry


async def test_a_new_entry_is_not_done(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(
        "cunning_plan", context={"source": "user"}
    )
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["options"] == {"setup_done": False}


async def test_an_entry_without_the_option_is_done(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    assert (await _settings_of(client))["setup"] == {
        "done": True,
        "step": 1,
        "left_out": [],
    }


async def test_unknown_stored_values_fall_back(
    hass: HomeAssistant, hass_ws_client
) -> None:
    entry = _entry(hass, setup_done="x", setup_step=9, setup_left_out=[3, 7, "a", 3])
    await _loaded(hass, entry)
    client = await _client(hass, hass_ws_client)
    assert (await _settings_of(client))["setup"] == {
        "done": True,
        "step": 1,
        "left_out": [3],
    }


async def test_save_and_read(hass: HomeAssistant, hass_ws_client) -> None:
    entry = _entry(hass, setup_done=False)
    await _loaded(hass, entry)
    client = await _client(hass, hass_ws_client)
    assert (await _settings_of(client))["setup"]["done"] is False

    response = await _send(client, type=SAVE, step=3, left_out=[4, 2, 2])
    assert response["success"], response
    assert response["result"]["setup"] == {
        "done": False,
        "step": 3,
        "left_out": [2, 4],
    }
    response = await _send(client, type=SAVE, done=True)
    assert response["result"]["setup"] == {
        "done": True,
        "step": 3,
        "left_out": [2, 4],
    }
    assert (await _settings_of(client))["setup"]["done"] is True


async def test_save_refuses_out_of_range(hass: HomeAssistant, hass_ws_client) -> None:
    await _loaded(hass, _entry(hass, setup_done=False))
    client = await _client(hass, hass_ws_client)
    for values in ({"step": 6}, {"step": 0}, {"left_out": [5]}):
        response = await _send(client, type=SAVE, **values)
        assert not response["success"]
        assert response["error"]["code"] == "invalid_format"


async def test_setup_commands_are_for_administrators_only(
    hass: HomeAssistant, hass_ws_client, user_who_controls: MockUser
) -> None:
    entry = _entry(hass, setup_done=False, settings_access="everyone")
    await _loaded(hass, entry)
    client = await _client(hass, hass_ws_client, user_who_controls)

    _refused(await _send(client, type=SAVE, done=True))
    _refused(await _send(client, type=CREATE, types=[{"name": "Mowing"}]))
    assert entry.options["setup_done"] is False
    assert not entry.subentries


async def test_options_dialog_keeps_the_setup_options(
    hass: HomeAssistant,
) -> None:
    entry = _entry(hass, setup_done=False, setup_step=4, setup_left_out=[2])
    await _loaded(hass, entry)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"sidebar": False}
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options["setup_done"] is False
    assert entry.options["setup_step"] == 4
    assert entry.options["setup_left_out"] == [2]


def _kinds(entry: MockConfigEntry, kind: str) -> list[dict[str, Any]]:
    return [
        dict(sub.data) for sub in entry.subentries.values() if sub.subentry_type == kind
    ]


async def test_create_calendars_and_types_reloads_once(
    hass: HomeAssistant, hass_ws_client
) -> None:
    hass.states.async_set("person.alex", "home")
    entry = _entry(hass, setup_done=False)
    await _loaded(hass, entry)
    client = await _client(hass, hass_ws_client)
    message = {
        "calendars": [
            {"name": "Alex", "person": "person.alex", "color": "#FF8800"},
            {"name": "Household"},
        ],
        "types": [
            {
                "name": "Mowing",
                "icon": "mdi:grass",
                "color": "#00aa00",
                "fields": [{"name": "Area", "kind": "text"}],
            },
            {"name": "Sleep", "daily_routine": True, "presence": "home"},
        ],
    }

    with patch.object(
        hass.config_entries, "async_reload", wraps=hass.config_entries.async_reload
    ) as reload:
        response = await _send(client, type=CREATE, **message)
        await hass.async_block_till_done()
    assert response["success"], response
    assert len(response["result"]["calendars"]) == 2
    assert response["result"]["types"] == ["mowing", "sleep"]
    assert reload.call_count == 1

    calendars = _kinds(entry, "calendar")
    assert {c["name"] for c in calendars} == {"Alex", "Household"}
    assert all(c["types"] == [] for c in calendars)
    assert next(c for c in calendars if c["name"] == "Alex")["color"] == "#ff8800"
    mowing = next(t for t in _kinds(entry, "event_type") if t["key"] == "mowing")
    assert mowing["fields"][0]["key"] == "area"

    # The same message again creates nothing and does not reload.
    with patch.object(
        hass.config_entries, "async_reload", wraps=hass.config_entries.async_reload
    ) as reload:
        response = await _send(client, type=CREATE, **message)
        await hass.async_block_till_done()
    assert response["result"] == {"calendars": [], "types": []}
    reload.assert_not_called()
    assert len(_kinds(entry, "calendar")) == 2
    assert len(_kinds(entry, "event_type")) == 2


async def test_create_skips_what_is_there_in_other_case(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    hass.states.async_set("person.alex", "home")
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    response = await _send(
        client,
        type=CREATE,
        # Alex is there by person, Sam (no person) by name.
        calendars=[
            {"name": "Someone else", "person": "person.alex"},
            {"name": "SAM"},
        ],
        types=[{"name": "sleep"}, {"name": "Piano"}, {"name": "piano"}],
    )
    await hass.async_block_till_done()
    assert response["success"], response
    assert response["result"]["calendars"] == []
    assert response["result"]["types"] == ["piano"]


async def test_an_invalid_row_stores_nothing(
    hass: HomeAssistant, hass_ws_client
) -> None:
    hass.states.async_set("person.alex", "home")
    entry = _entry(hass, setup_done=False)
    await _loaded(hass, entry)
    client = await _client(hass, hass_ws_client)

    bad = [
        {"calendars": [{"name": "Ok"}, {"name": "Ghost", "person": "person.ghost"}]},
        {"calendars": [{"name": "Ok"}, {"name": "Plain", "person": "light.lamp"}]},
        {"calendars": [{"name": "Ok"}, {"name": "Red", "color": "red"}]},
        {"calendars": [{"name": "Ok"}, {"name": "  "}]},
        {"types": [{"name": "Fine"}, {"name": "Bad", "color": "#12"}]},
        {
            "types": [
                {"name": "Fine"},
                {"name": "Pick", "fields": [{"name": "X", "kind": "choice"}]},
            ]
        },
    ]
    with patch.object(hass.config_entries, "async_reload") as reload:
        for message in bad:
            response = await _send(client, type=CREATE, **message)
            assert not response["success"], message
        await hass.async_block_till_done()
    reload.assert_not_called()
    assert not entry.subentries


async def test_diagnostics_hold_no_names_from_setup(
    hass: HomeAssistant, hass_ws_client, hass_client
) -> None:
    entry = _entry(hass, setup_done=False)
    await _loaded(hass, entry)
    client = await _client(hass, hass_ws_client)
    response = await _send(
        client,
        type=CREATE,
        calendars=[{"name": "Moonlit Calendar"}],
        types=[{"name": "Moonlit Type"}],
    )
    assert response["success"], response
    await hass.async_block_till_done()
    await _send(client, type=SAVE, step=2, left_out=[3])

    text = str(await get_diagnostics_for_config_entry(hass, hass_client, entry))
    assert "Moonlit" not in text
    assert "setup_left_out" not in text
