"""The card's read-only websocket command ``cunning_plan/config``."""

from __future__ import annotations

from types import MappingProxyType
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)

ALEX = "calendar.alex"
SAM = "calendar.sam"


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
    """Two types and two calendars."""
    entry = MockConfigEntry(domain="cunning_plan", title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry(
            "type_sleep",
            "event_type",
            "Sleep",
            key="sleep",
            name="Sleep",
            icon="mdi:sleep",
            color="#3f51b5",
            daily_routine=True,
            presence="home",
            fields=[
                {"key": "person", "name": "Person", "kind": "person", "options": []},
                {
                    "key": "quality",
                    "name": "Quality",
                    "kind": "choice",
                    "options": ["good", "bad"],
                },
            ],
        ),
        _subentry(
            "type_school",
            "event_type",
            "School",
            key="school",
            name="School",
            auto_done=True,
        ),
        _subentry(
            "subentry_alex",
            "calendar",
            "Alex",
            name="Alex",
            types=["sleep"],
            default_type="sleep",
            person="person.alex",
            color="#ff8800",
            icon="mdi:bed",
        ),
        # Stored before person, color and icon existed.
        _subentry("subentry_sam", "calendar", "Sam", name="Sam", types=[]),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


async def _config(hass: HomeAssistant, hass_ws_client) -> dict[str, Any]:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "cunning_plan/config"})
    response = await client.receive_json()
    assert response["success"], response
    return response["result"]


async def test_config_returns_types_and_calendars(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()

    result = await _config(hass, hass_ws_client)

    assert result["types"] == {
        "sleep": {
            "key": "sleep",
            "name": "Sleep",
            "icon": "mdi:sleep",
            "color": "#3f51b5",
            "auto_done": False,
            "daily_routine": True,
            "presence": "home",
            "fields": [
                {"key": "person", "name": "Person", "kind": "person", "options": []},
                {
                    "key": "quality",
                    "name": "Quality",
                    "kind": "choice",
                    "options": ["good", "bad"],
                },
            ],
        },
        "school": {
            "key": "school",
            "name": "School",
            "icon": None,
            "color": None,
            "auto_done": True,
            "daily_routine": False,
            # Stored without it: says nothing.
            "presence": None,
            "fields": [],
        },
    }
    assert result["calendars"] == {
        ALEX: {
            "name": "Alex",
            "types": ["sleep"],
            "limited": True,
            "default_type": "sleep",
            "person": "person.alex",
            "color": "#ff8800",
            "icon": "mdi:bed",
            "control": True,
        },
        SAM: {
            "name": "Sam",
            "types": [],
            "limited": False,
            "default_type": None,
            "person": None,
            "color": None,
            "icon": None,
            "control": True,
        },
    }


async def test_config_leaves_out_calendars_the_user_may_not_read(
    hass: HomeAssistant,
    hass_ws_client,
    hass_admin_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    hass_admin_user.groups = []
    hass_admin_user.mock_policy({"entities": {"entity_ids": {SAM: True}}})

    result = await _config(hass, hass_ws_client)

    assert list(result["calendars"]) == [SAM]
    assert set(result["types"]) == {"sleep", "school"}


async def test_config_says_which_calendars_the_user_may_control(
    hass: HomeAssistant,
    hass_ws_client,
    hass_admin_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    hass_admin_user.groups = []
    hass_admin_user.mock_policy(
        {"entities": {"entity_ids": {ALEX: {"read": True}, SAM: True}}}
    )

    result = await _config(hass, hass_ws_client)

    assert result["calendars"][ALEX]["control"] is False
    assert result["calendars"][SAM]["control"] is True


async def test_config_gives_the_entry_id_to_administrators_only(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    hass_admin_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    hass_read_only_user.mock_policy({"entities": {"entity_ids": {ALEX: True}}})

    assert (await _config(hass, hass_ws_client))["entry_id"] == config_entry.entry_id

    client = await hass_ws_client(hass, await _token(hass, hass_read_only_user))
    await client.send_json_auto_id({"type": "cunning_plan/config"})
    response = await client.receive_json()
    assert response["success"], response
    assert "entry_id" not in response["result"]
    assert list(response["result"]["calendars"]) == [ALEX]


async def _token(hass: HomeAssistant, user: MockUser) -> str:
    refresh = await hass.auth.async_create_refresh_token(user, "http://example.com")
    return hass.auth.async_create_access_token(refresh)


async def test_config_without_a_loaded_entry_is_empty(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()

    assert await _config(hass, hass_ws_client) == {"types": {}, "calendars": {}}


# The page's settings and who may change them (ADR-0010, #114).

SAVE = "cunning_plan/settings/save"


async def _loaded(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _client(hass: HomeAssistant, hass_ws_client, user: MockUser | None = None):
    if user is None:
        return await hass_ws_client(hass)
    return await hass_ws_client(hass, await _token(hass, user))


async def _send(client, **msg: Any) -> dict[str, Any]:
    await client.send_json_auto_id(msg)
    return await client.receive_json()


async def _save(hass: HomeAssistant, client, **values: Any) -> dict[str, Any]:
    response = await _send(client, type=SAVE, **values)
    await hass.async_block_till_done()
    return response


async def _settings_of(client) -> dict[str, Any]:
    response = await _send(client, type="cunning_plan/config")
    assert response["success"], response
    return response["result"]["settings"]


def _refused(response: dict[str, Any]) -> None:
    assert not response["success"], response
    assert response["error"]["code"] == "unauthorized"


@pytest.fixture
def user_who_controls(hass_read_only_user: MockUser) -> MockUser:
    """Not an administrator, may change every entity."""
    hass_read_only_user.mock_policy({"entities": True})
    return hass_read_only_user


async def test_settings_default(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    assert await _settings_of(client) == {
        "page": True,
        "first_tab": "calendar",
        "settings_access": "admin",
        "sidebar_title": "",
        "no_humor": False,
        "sidebar": True,
        "replace_calendar": False,
        "setup": {"done": True, "step": 1, "left_out": []},
        "can_edit": True,
        "can_edit_access": True,
    }


async def test_unknown_stored_values_count_as_the_default(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    hass.config_entries.async_update_entry(
        config_entry,
        options={"first_tab": "setup", "settings_access": 1, "sidebar_title": 5},
    )
    await _loaded(hass, config_entry)
    settings = await _settings_of(await _client(hass, hass_ws_client))
    assert settings["first_tab"] == "calendar"
    assert settings["settings_access"] == "admin"
    assert settings["sidebar_title"] == ""


async def test_humor_is_saved_without_a_reload_by_whoever_may_edit(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_access_token: str,
    config_entry: MockConfigEntry,
) -> None:
    await _loaded(hass, config_entry)
    data = config_entry.runtime_data
    client = await _client(hass, hass_ws_client)
    with patch.object(hass.config_entries, "async_reload") as reload:
        response = await _save(hass, client, no_humor=True)
        assert response["success"], response
        assert response["result"]["no_humor"] is True
    reload.assert_not_called()
    assert config_entry.runtime_data is data
    assert config_entry.options["no_humor"] is True
    assert (await _settings_of(client))["no_humor"] is True
    assert not (await _save(hass, client, no_humor="yes"))["success"]

    reader = await hass_ws_client(hass, hass_read_only_access_token)
    _refused(await _save(hass, reader, no_humor=False))
    assert config_entry.options["no_humor"] is True


async def test_an_administrator_saves_both(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    response = await _save(hass, client, first_tab="today", settings_access="everyone")
    assert response["success"], response
    assert response["result"] == {
        "page": True,
        "first_tab": "today",
        "settings_access": "everyone",
        "sidebar_title": "",
        "no_humor": False,
        "sidebar": True,
        "replace_calendar": False,
        "setup": {"done": True, "step": 1, "left_out": []},
        "can_edit": True,
        "can_edit_access": True,
    }
    assert config_entry.options["first_tab"] == "today"
    assert config_entry.options["settings_access"] == "everyone"
    assert (await _settings_of(client))["first_tab"] == "today"


@pytest.mark.parametrize(
    "values",
    [
        {"first_tab": "setup"},
        {"settings_access": "nobody"},
        {"sidebar_title": 5},
        {"unknown": True},
    ],
)
async def test_invalid_values_are_refused_by_the_schema(
    hass: HomeAssistant,
    hass_ws_client,
    config_entry: MockConfigEntry,
    values: dict[str, Any],
) -> None:
    await _loaded(hass, config_entry)
    response = await _save(hass, await _client(hass, hass_ws_client), **values)
    assert not response["success"]
    assert response["error"]["code"] == "invalid_format"
    assert dict(config_entry.options) == {}


async def test_a_normal_user_is_refused_with_admin(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client, user_who_controls)
    settings = await _settings_of(client)
    assert settings["can_edit"] is False
    assert settings["can_edit_access"] is False
    _refused(await _save(hass, client, first_tab="today"))
    assert "first_tab" not in config_entry.options


async def test_a_normal_user_with_everyone(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    hass.config_entries.async_update_entry(
        config_entry, options={"settings_access": "everyone"}
    )
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client, user_who_controls)
    settings = await _settings_of(client)
    assert settings["can_edit"] is True
    assert settings["can_edit_access"] is False

    response = await _save(hass, client, first_tab="today")
    assert response["success"], response
    assert response["result"]["first_tab"] == "today"
    assert config_entry.options["first_tab"] == "today"

    # Not even the value it has already.
    _refused(await _save(hass, client, settings_access="everyone"))
    # A message with both stores nothing of it.
    _refused(await _save(hass, client, first_tab="calendar", settings_access="admin"))
    assert dict(config_entry.options) == {
        "settings_access": "everyone",
        "first_tab": "today",
    }


async def test_a_read_only_user_is_refused_with_everyone(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    hass.config_entries.async_update_entry(
        config_entry, options={"settings_access": "everyone"}
    )
    await _loaded(hass, config_entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {ALEX: {"read": True}, SAM: {"read": True}}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)
    assert (await _settings_of(client))["can_edit"] is False
    _refused(await _save(hass, client, first_tab="today"))
    assert "first_tab" not in config_entry.options


async def test_control_of_another_integration_does_not_count(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    hass.config_entries.async_update_entry(
        config_entry, options={"settings_access": "everyone"}
    )
    await _loaded(hass, config_entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {ALEX: {"read": True}, "light.lamp": True}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)
    _refused(await _save(hass, client, first_tab="today"))


async def test_one_calendar_the_user_controls_is_enough(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    hass.config_entries.async_update_entry(
        config_entry, options={"settings_access": "everyone"}
    )
    await _loaded(hass, config_entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {ALEX: {"read": True}, SAM: True}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)
    assert (await _save(hass, client, first_tab="today"))["success"]


async def test_switching_back_to_admin_applies_at_once(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    await _loaded(hass, config_entry)
    admin = await _client(hass, hass_ws_client)
    user = await _client(hass, hass_ws_client, user_who_controls)

    assert (await _save(hass, admin, settings_access="everyone"))["success"]
    assert (await _save(hass, user, first_tab="today"))["success"]
    assert (await _save(hass, admin, settings_access="admin"))["success"]
    # The same open connection, asked again.
    _refused(await _save(hass, user, first_tab="calendar"))
    assert (await _settings_of(user))["can_edit"] is False
    assert config_entry.options["first_tab"] == "today"


async def test_sidebar_title_saved_cleared_and_refused(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    await _loaded(hass, config_entry)
    panels = hass.data["frontend_panels"]
    config = panels["cunning_plan"].config
    admin = await _client(hass, hass_ws_client)

    response = await _save(hass, admin, sidebar_title="  Family plan ")
    assert response["success"], response
    assert response["result"]["sidebar_title"] == "Family plan"
    assert config_entry.options["sidebar_title"] == "Family plan"
    assert panels["cunning_plan"].sidebar_title == "Family plan"
    assert panels["cunning_plan"].config == config

    user = await _client(hass, hass_ws_client, user_who_controls)
    _refused(await _save(hass, user, sidebar_title="Ours"))
    assert panels["cunning_plan"].sidebar_title == "Family plan"

    response = await _save(hass, admin, sidebar_title="")
    assert response["success"], response
    assert response["result"]["sidebar_title"] == ""
    assert config_entry.options["sidebar_title"] == ""
    assert panels["cunning_plan"].sidebar_title == "calendar"


async def test_saving_does_not_reload_and_keeps_sidebar(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    hass.config_entries.async_update_entry(config_entry, options={"sidebar": False})
    await _loaded(hass, config_entry)
    data = config_entry.runtime_data
    client = await _client(hass, hass_ws_client)
    with patch.object(hass.config_entries, "async_reload") as reload:
        response = await _save(
            hass, client, first_tab="today", settings_access="everyone"
        )
        assert response["success"], response
    reload.assert_not_called()
    assert config_entry.runtime_data is data
    assert config_entry.options["sidebar"] is False
    # Off, the page stays at its address, out of the sidebar (#194).
    assert hass.data["frontend_panels"]["cunning_plan"].show_in_sidebar is False


async def test_an_administrator_saves_sidebar_and_replace(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    data = config_entry.runtime_data
    panels = hass.data["frontend_panels"]
    client = await _client(hass, hass_ws_client)
    with patch.object(hass.config_entries, "async_reload") as reload:
        response = await _save(hass, client, sidebar=False, replace_calendar=True)
        assert response["success"], response
        assert response["result"]["sidebar"] is False
        assert response["result"]["replace_calendar"] is True
        assert panels["cunning_plan"].show_in_sidebar is False
        assert panels["calendar"].component_name == "calendar"

        response = await _save(hass, client, sidebar=True)
        assert response["success"], response
        # The stored replacement takes effect with the sidebar.
        assert panels["calendar"].component_name == "custom"
        assert panels["cunning_plan"].show_in_sidebar is False
    reload.assert_not_called()
    assert config_entry.runtime_data is data
    assert config_entry.options["sidebar"] is True
    assert config_entry.options["replace_calendar"] is True
    settings = await _settings_of(client)
    assert settings["sidebar"] is True
    assert settings["replace_calendar"] is True


@pytest.mark.parametrize(
    "values",
    [
        {"sidebar": False},
        {"replace_calendar": True},
        {"first_tab": "today", "sidebar": True},
        {"first_tab": "today", "replace_calendar": False},
    ],
)
async def test_sidebar_and_replace_are_for_administrators_only(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
    values: dict[str, Any],
) -> None:
    hass.config_entries.async_update_entry(
        config_entry, options={"settings_access": "everyone"}
    )
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client, user_who_controls)
    # Even the values they have already, and the rest of the message with it.
    _refused(await _save(hass, client, **values))
    assert dict(config_entry.options) == {"settings_access": "everyone"}
    settings = await _settings_of(client)
    assert settings["sidebar"] is True
    assert settings["replace_calendar"] is False


@pytest.mark.parametrize("key", ["sidebar", "replace_calendar"])
async def test_sidebar_and_replace_must_be_booleans(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, key: str
) -> None:
    await _loaded(hass, config_entry)
    response = await _save(hass, await _client(hass, hass_ws_client), **{key: "yes"})
    assert not response["success"]
    assert response["error"]["code"] == "invalid_format"
    assert dict(config_entry.options) == {}


async def test_the_options_dialog_keeps_the_page_settings(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    await _save(hass, client, first_tab="today", settings_access="everyone")

    result = await hass.config_entries.options.async_init(config_entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"sidebar": True, "sidebar_title": "Plan"}
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert config_entry.options["first_tab"] == "today"
    assert config_entry.options["settings_access"] == "everyone"
    assert config_entry.options["sidebar_title"] == "Plan"


async def test_save_without_a_loaded_entry(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    response = await _save(hass, await _client(hass, hass_ws_client), first_tab="today")
    assert not response["success"]
    assert response["error"]["code"] == "not_found"


async def test_diagnostics_hold_no_settings_or_user_ids(
    hass: HomeAssistant,
    hass_ws_client,
    hass_client,
    hass_admin_user: MockUser,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    await _loaded(hass, config_entry)
    admin = await _client(hass, hass_ws_client)
    await _save(hass, admin, settings_access="everyone", sidebar_title="Family plan")
    user = await _client(hass, hass_ws_client, user_who_controls)
    assert (await _save(hass, user, first_tab="today"))["success"]

    text = str(await get_diagnostics_for_config_entry(hass, hass_client, config_entry))
    assert hass_admin_user.id not in text
    assert user_who_controls.id not in text
    assert "Family plan" not in text
    assert "everyone" not in text


# Order and looks of all calendars (ADR-0010, #115).

CALENDARS = "cunning_plan/settings/calendars"
HOLIDAYS = "calendar.holidays"
WORK = "calendar.work"
HIDDEN = "calendar.hidden"


def _foreign_calendars(hass: HomeAssistant) -> dict[str, str]:
    """Three foreign calendars; Work and Hidden have registry entries."""
    registry = er.async_get(hass)
    work = registry.async_get_or_create(
        "calendar",
        "google",
        "work-1",
        suggested_object_id="work",
        original_name="Work",
    )
    registry.async_update_entity_options(
        work.entity_id, "calendar", {"color": "#00aa00"}
    )
    hidden = registry.async_get_or_create(
        "calendar", "google", "hidden-1", suggested_object_id="hidden"
    )
    registry.async_update_entity(hidden.entity_id, hidden_by=er.RegistryEntryHider.USER)
    hass.states.async_set(WORK, "off", {"friendly_name": "Work"})
    hass.states.async_set(HIDDEN, "off", {"friendly_name": "Hidden"})
    hass.states.async_set(HOLIDAYS, "off", {"friendly_name": "Holidays"})
    return {"work": work.id}


def _registry_id(hass: HomeAssistant, entity_id: str) -> str:
    reg = er.async_get(hass).async_get(entity_id)
    assert reg is not None
    return reg.id


async def _calendars(client, *rows: dict[str, Any]) -> dict[str, Any]:
    return await _send(client, type=CALENDARS, calendars=list(rows))


def _invalid(response: dict[str, Any]) -> None:
    assert not response["success"], response
    assert response["error"]["code"] == "invalid_format"


def _options(hass: HomeAssistant, entry: MockConfigEntry) -> dict[str, Any]:
    current = hass.config_entries.async_get_entry(entry.entry_id)
    assert current is not None
    return dict(current.options)


async def test_calendars_default_without_an_option(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    result = await _config(hass, hass_ws_client)

    # Nothing listed: everything by name, hidden ones left out.
    assert result["order"] == [ALEX, HOLIDAYS, SAM, WORK]
    assert result["foreign"] == {
        HOLIDAYS: {
            "name": "Holidays",
            "person": None,
            "color": None,
            "icon": None,
            "control": True,
        },
        # No color of its own: the one of the entity registry.
        WORK: {
            "name": "Work",
            "person": None,
            "color": "#00aa00",
            "icon": None,
            "control": True,
        },
    }


async def test_calendars_order_and_hidden_ones(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    ids = _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    response = await _calendars(
        client,
        {"entity_id": WORK, "shown": True, "color": "#AA0000", "name": "Job"},
        {"entity_id": SAM, "shown": False},
        {"entity_id": ALEX, "shown": True},
    )
    assert response["success"], response
    assert response["result"]["order"] == [WORK, ALEX, HOLIDAYS]
    assert response["result"]["foreign"][WORK]["name"] == "Job"
    assert response["result"]["foreign"][WORK]["color"] == "#aa0000"

    assert _options(hass, config_entry)["calendars"] == [
        {"id": ids["work"], "shown": True, "color": "#aa0000", "name": "Job"},
        {"id": _registry_id(hass, ALEX), "shown": True},
        # Hidden, so it stays where it was: behind Alex.
        {"id": _registry_id(hass, SAM), "shown": False},
    ]
    assert (await _config(hass, hass_ws_client))["order"] == [WORK, ALEX, HOLIDAYS]


async def test_a_renamed_entity_keeps_its_settings(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    assert (
        await _calendars(
            client,
            {"entity_id": WORK, "shown": True, "icon": "mdi:briefcase"},
            {"entity_id": ALEX, "shown": True},
        )
    )["success"]

    er.async_get(hass).async_update_entity(WORK, new_entity_id="calendar.job")
    hass.states.async_remove(WORK)
    hass.states.async_set("calendar.job", "off", {"friendly_name": "Work"})

    result = await _config(hass, hass_ws_client)
    assert result["order"][0] == "calendar.job"
    assert result["foreign"]["calendar.job"]["icon"] == "mdi:briefcase"


async def test_an_entity_without_a_registry_entry_is_stored_by_entity_id(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    assert (
        await _calendars(
            client,
            {"entity_id": HOLIDAYS, "shown": True, "person": "person.alex"},
        )
    )["success"]
    assert _options(hass, config_entry)["calendars"] == [
        {"id": HOLIDAYS, "shown": True, "person": "person.alex"}
    ]
    result = await _config(hass, hass_ws_client)
    assert result["order"][0] == HOLIDAYS
    assert result["foreign"][HOLIDAYS]["person"] == "person.alex"


async def test_a_new_calendar_comes_after_the_listed_ones(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    assert (await _calendars(client, {"entity_id": WORK, "shown": True}))["success"]

    hass.states.async_set("calendar.abc", "off", {"friendly_name": "Abc"})
    result = await _config(hass, hass_ws_client)
    assert result["order"] == [WORK, "calendar.abc", ALEX, HOLIDAYS, SAM]


async def test_rows_of_vanished_calendars_are_not_reported_and_go_on_save(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    hass.config_entries.async_update_entry(
        config_entry,
        options={
            "calendars": [
                {"id": "calendar.gone", "shown": True, "name": "Gone"},
                {"no_id": True},
                "junk",
                {"id": HOLIDAYS, "shown": True},
            ]
        },
    )
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    result = await _config(hass, hass_ws_client)
    assert result["order"][0] == HOLIDAYS
    assert "calendar.gone" not in result["order"]
    assert "calendar.gone" not in result["foreign"]

    assert (await _calendars(client, {"entity_id": HOLIDAYS, "shown": True}))["success"]
    # Neither in the registry nor with a state: gone for good.
    assert _options(hass, config_entry)["calendars"] == [
        {"id": HOLIDAYS, "shown": True}
    ]


async def test_looks_of_a_calendar_hidden_in_home_assistant_are_kept(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    registry = er.async_get(hass)
    registry.async_update_entity(HIDDEN, hidden_by=None)
    hass.states.async_set("person.alex", "home")
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    looks = {
        "person": "person.alex",
        "color": "#aa0000",
        "icon": "mdi:eye-off",
        "name": "Secret",
    }
    assert (
        await _calendars(
            client,
            {"entity_id": HIDDEN, "shown": True, **looks},
            {"entity_id": WORK, "shown": True},
        )
    )["success"]
    before = (await _config(hass, hass_ws_client))["foreign"][HIDDEN]

    # Hidden in Home Assistant: the page no longer sends it.
    registry.async_update_entity(HIDDEN, hidden_by=er.RegistryEntryHider.USER)
    result = await _config(hass, hass_ws_client)
    assert HIDDEN not in result["foreign"]
    assert HIDDEN not in result["order"]
    assert (
        await _calendars(
            client,
            {"entity_id": ALEX, "shown": True},
            {"entity_id": WORK, "shown": True},
        )
    )["success"]

    # Shown again: the looks are as before.
    registry.async_update_entity(HIDDEN, hidden_by=None)
    result = await _config(hass, hass_ws_client)
    assert result["foreign"][HIDDEN] == before
    assert before["name"] == "Secret"
    assert before["person"] == "person.alex"

    # Removed from Home Assistant: the next save drops its row.
    hidden_id = _registry_id(hass, HIDDEN)
    registry.async_remove(HIDDEN)
    hass.states.async_remove(HIDDEN)
    assert (await _calendars(client, {"entity_id": WORK, "shown": True}))["success"]
    stored = _options(hass, config_entry)["calendars"]
    assert hidden_id not in {row["id"] for row in stored}


async def test_foreign_calendars_and_control_per_user(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {WORK: {"read": True}, HOLIDAYS: True}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)
    result = (await _send(client, type="cunning_plan/config"))["result"]
    assert list(result["foreign"]) == [HOLIDAYS, WORK]
    assert result["foreign"][HOLIDAYS]["control"] is True
    assert result["foreign"][WORK]["control"] is False
    assert result["order"] == [HOLIDAYS, WORK]


async def test_calendars_rights_are_those_of_the_settings(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client, user_who_controls)
    _refused(await _calendars(client, {"entity_id": WORK, "shown": True}))

    hass.config_entries.async_update_entry(
        config_entry, options={"settings_access": "everyone"}
    )
    assert (await _calendars(client, {"entity_id": WORK, "shown": True}))["success"]


async def test_settings_of_calendars_the_user_cannot_read_are_kept(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    config_entry: MockConfigEntry,
) -> None:
    ids = _foreign_calendars(hass)
    hass.config_entries.async_update_entry(
        config_entry,
        options={
            "settings_access": "everyone",
            "calendars": [
                {"id": ids["work"], "shown": True, "name": "Job"},
                {"id": HOLIDAYS, "shown": True, "name": "Days off"},
            ],
        },
    )
    await _loaded(hass, config_entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {HOLIDAYS: True, ALEX: True}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)
    assert (
        await _calendars(client, {"entity_id": HOLIDAYS, "shown": False, "name": "H"})
    )["success"]
    assert _options(hass, config_entry)["calendars"] == [
        {"id": HOLIDAYS, "shown": False, "name": "H"},
        {"id": ids["work"], "shown": True, "name": "Job"},
    ]
    # Naming one it cannot read is refused.
    _invalid(await _calendars(client, {"entity_id": WORK, "shown": True}))


async def test_a_calendar_shown_again_returns_to_its_place(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)

    async def save(*rows: tuple[str, bool]) -> list[str]:
        """Send the rows as the page does: the shown ones first."""
        response = await _calendars(
            client, *({"entity_id": e, "shown": shown} for e, shown in rows)
        )
        assert response["success"], response
        return response["result"]["order"]

    # Nothing stored yet: the place is the one the page showed, by name.
    start = (await _config(hass, hass_ws_client))["order"]
    first, second, third, fourth = start[:4]
    rest = [(e, True) for e in start[4:]]
    await save((first, True), (third, True), (fourth, True), *rest, (second, False))
    assert (
        await save((first, True), (third, True), (fourth, True), *rest, (second, True))
        == start
    )

    # A stored order, with the others moved while one is hidden.
    await save((first, True), (second, True), (fourth, True), *rest, (third, False))
    await save((second, True), (first, True), (fourth, True), *rest, (third, False))
    order = await save(
        (second, True), (first, True), (fourth, True), *rest, (third, True)
    )
    assert order[:4] == [second, third, first, fourth]

    # The first of the list comes back to the top.
    await save((third, True), (first, True), (fourth, True), *rest, (second, False))
    order = await save(
        (third, True), (first, True), (fourth, True), *rest, (second, True)
    )
    assert order[0] == second


async def test_calendars_refused_cases(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    hass.states.async_set("person.alex", "home")
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    before = _options(hass, config_entry)

    for rows in (
        [{"entity_id": "calendar.nowhere", "shown": True}],
        [{"entity_id": "light.lamp", "shown": True}],
        [{"entity_id": WORK, "shown": True}, {"entity_id": WORK, "shown": False}],
        [{"entity_id": WORK, "shown": True, "person": "light.lamp"}],
        [{"entity_id": ALEX, "shown": True, "person": "person.alex"}],
        [{"entity_id": ALEX, "shown": True, "color": "#ffffff"}],
        [{"entity_id": ALEX, "shown": True, "icon": "mdi:bed"}],
        [{"entity_id": ALEX, "shown": True, "name": "Mine"}],
    ):
        _invalid(await _calendars(client, *rows))
    # Not a color: the schema refuses it.
    response = await _calendars(
        client, {"entity_id": WORK, "shown": True, "color": "red"}
    )
    assert not response["success"]
    assert _options(hass, config_entry) == before

    # Own calendars may carry order and shown.
    assert (await _calendars(client, {"entity_id": ALEX, "shown": False}))["success"]


async def test_calendars_without_a_loaded_entry(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _loaded(hass, config_entry)
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    client = await _client(hass, hass_ws_client)
    response = await _calendars(client, {"entity_id": WORK, "shown": True})
    assert response["error"]["code"] == "not_found"


async def test_diagnostics_hold_no_calendar_settings(
    hass: HomeAssistant, hass_client, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    _foreign_calendars(hass)
    await _loaded(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    assert (
        await _calendars(
            client,
            {
                "entity_id": WORK,
                "shown": True,
                "name": "Secret job",
                "person": "person.alex",
            },
        )
    )["success"]
    text = str(await get_diagnostics_for_config_entry(hass, hass_client, config_entry))
    assert "Secret job" not in text
    assert "person.alex" not in text
    assert WORK not in text
    assert "calendars" not in text
