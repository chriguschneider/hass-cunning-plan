"""The card's read-only websocket command ``cunning_plan/config``."""

from __future__ import annotations

from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser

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
            "default_type": "sleep",
            "person": "person.alex",
            "color": "#ff8800",
            "icon": "mdi:bed",
            "control": True,
        },
        SAM: {
            "name": "Sam",
            "types": [],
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
