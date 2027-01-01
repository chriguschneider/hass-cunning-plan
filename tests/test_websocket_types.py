"""``cunning_plan/type/save``: event types saved from the page (#117)."""

from __future__ import annotations

from types import MappingProxyType
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser

import custom_components.cunning_plan as integration

SAVE = "cunning_plan/type/save"
ALEX = "calendar.alex"
SAM = "calendar.sam"
KIM = "calendar.kim"

SLEEP_FIELDS = [
    {"key": "person", "name": "Person", "kind": "person", "options": []},
    {"key": "quality", "name": "Quality", "kind": "choice", "options": ["good", "bad"]},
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
async def entry(hass: HomeAssistant, config_entry: MockConfigEntry) -> MockConfigEntry:
    """Two types; Alex and Kim limit their types, Sam allows every type."""
    for subentry in (
        _subentry(
            "type_sleep",
            "event_type",
            "Sleep",
            key="sleep",
            name="Sleep",
            icon="mdi:sleep",
            color="#3f51b5",
            auto_done=False,
            daily_routine=True,
            presence="home",
            fields=SLEEP_FIELDS,
        ),
        _subentry("type_school", "event_type", "School", key="school", name="School"),
        _subentry("cal_alex", "calendar", "Alex", name="Alex", types=["sleep"]),
        _subentry("cal_sam", "calendar", "Sam", name="Sam", types=[]),
        _subentry("cal_kim", "calendar", "Kim", name="Kim", types=["school"]),
    ):
        hass.config_entries.async_add_subentry(config_entry, subentry)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    return config_entry


async def _client(hass: HomeAssistant, hass_ws_client, user: MockUser | None = None):
    if user is None:
        return await hass_ws_client(hass)
    refresh = await hass.auth.async_create_refresh_token(user, "http://example.com")
    return await hass_ws_client(hass, hass.auth.async_create_access_token(refresh))


async def _save(hass: HomeAssistant, client, **values: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": SAVE, **values})
    response = await client.receive_json()
    await hass.async_block_till_done()
    return response


def _ok(response: dict[str, Any]) -> str:
    assert response["success"], response
    return response["result"]["key"]


def _error(response: dict[str, Any], code: str) -> None:
    assert not response["success"], response
    assert response["error"]["code"] == code, response


def _type(entry: MockConfigEntry, key: str) -> ConfigSubentry:
    return next(
        sub
        for sub in entry.subentries.values()
        if sub.subentry_type == "event_type" and sub.data.get("key") == key
    )


def _types(entry: MockConfigEntry) -> list[str]:
    return sorted(
        sub.data["key"]
        for sub in entry.subentries.values()
        if sub.subentry_type == "event_type"
    )


def _allowed(entry: MockConfigEntry, subentry_id: str) -> list[str]:
    return list(entry.subentries[subentry_id].data["types"])


@pytest.fixture
def user_who_controls(hass_read_only_user: MockUser) -> MockUser:
    """Not an administrator, may change every entity."""
    hass_read_only_user.mock_policy({"entities": True})
    return hass_read_only_user


def _everyone(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "settings_access": "everyone"}
    )


# Create.


async def test_create_without_fields(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    key = _ok(await _save(hass, client, name="  Mowing  "))

    assert key == "mowing"
    sub = _type(entry, "mowing")
    assert sub.title == "Mowing"
    assert dict(sub.data) == {
        "key": "mowing",
        "name": "Mowing",
        "auto_done": False,
        "daily_routine": False,
        "fields": [],
    }
    # The loaded entry knows it after the reload.
    assert "mowing" in entry.runtime_data.types


async def test_create_with_fields_and_every_value(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    key = _ok(
        await _save(
            hass,
            client,
            name="Heating",
            icon="mdi:radiator",
            color="#FF8800",
            auto_done=True,
            daily_routine=True,
            presence="away",
            fields=[
                {"name": "Room", "kind": "area"},
                {"name": "Level", "kind": "choice", "options": [" low ", "high", ""]},
                {"name": "Level", "kind": "text", "options": ["ignored"]},
            ],
        )
    )

    assert dict(_type(entry, key).data) == {
        "key": "heating",
        "name": "Heating",
        "icon": "mdi:radiator",
        "color": "#ff8800",
        "auto_done": True,
        "daily_routine": True,
        "presence": "away",
        "fields": [
            {"key": "room", "name": "Room", "kind": "area", "options": []},
            {
                "key": "level",
                "name": "Level",
                "kind": "choice",
                "options": ["low", "high"],
            },
            {"key": "level_2", "name": "Level", "kind": "text", "options": []},
        ],
    }


async def test_same_name_twice_gets_two_keys(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    assert _ok(await _save(hass, client, name="Sleep")) == "sleep_2"
    assert _ok(await _save(hass, client, name="Sleep")) == "sleep_3"
    assert _types(entry) == ["school", "sleep", "sleep_2", "sleep_3"]


# Change.


async def test_change_one_value_keeps_the_rest(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    before = dict(_type(entry, "sleep").data)
    client = await _client(hass, hass_ws_client)

    assert _ok(await _save(hass, client, key="sleep", auto_done=True)) == "sleep"

    assert dict(_type(entry, "sleep").data) == {**before, "auto_done": True}
    assert entry.runtime_data.types["sleep"]["auto_done"] is True


async def test_null_clears_color_icon_and_presence(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, key="sleep", color=None))
    data = _type(entry, "sleep").data
    assert "color" not in data
    assert data["icon"] == "mdi:sleep"
    assert data["presence"] == "home"

    _ok(await _save(hass, client, key="sleep", icon=None, presence=None))
    data = _type(entry, "sleep").data
    assert "icon" not in data
    assert "presence" not in data
    assert data["daily_routine"] is True


async def test_rename_type_and_field_keeps_the_keys(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    key = _ok(
        await _save(
            hass,
            client,
            key="sleep",
            name="Night",
            fields=[
                {"key": "person", "name": "Sleeper", "kind": "person"},
                {
                    "key": "quality",
                    "name": "Quality",
                    "kind": "choice",
                    "options": ["ok"],
                },
                {"name": "Night light", "kind": "text"},
            ],
        )
    )

    assert key == "sleep"
    sub = _type(entry, "sleep")
    assert sub.title == "Night"
    assert sub.data["name"] == "Night"
    assert sub.data["fields"] == [
        {"key": "person", "name": "Sleeper", "kind": "person", "options": []},
        {"key": "quality", "name": "Quality", "kind": "choice", "options": ["ok"]},
        {"key": "night_light", "name": "Night light", "kind": "text", "options": []},
    ]
    assert _types(entry) == ["school", "sleep"]


# Refused: nothing is stored.


@pytest.mark.parametrize(
    ("values", "code"),
    [
        ({"key": "cooking", "name": "Cooking"}, "unknown_type"),
        (
            {
                "key": "sleep",
                "fields": [{"key": "mood", "name": "Mood", "kind": "text"}],
            },
            "field_key_changed",
        ),
        (
            {"name": "Chores", "fields": [{"name": "Who", "kind": "choice"}]},
            "choice_without_options",
        ),
        (
            {
                "name": "Chores",
                "fields": [
                    {"key": "who", "name": "Who", "kind": "text"},
                    {"key": "who", "name": "Whom", "kind": "text"},
                ],
            },
            "duplicate_field_key",
        ),
        ({"icon": "mdi:broom"}, "invalid_format"),
        ({"name": "   "}, "invalid_format"),
        ({"name": "Chores", "color": "orange"}, "invalid_format"),
        ({"name": "Chores", "presence": "nowhere"}, "invalid_format"),
        (
            {"name": "Chores", "fields": [{"name": "Who", "kind": "date"}]},
            "invalid_format",
        ),
        ({"key": "sleep", "auto_done": None}, "invalid_format"),
        ({"name": "Chores", "allow_in": ["calendar.nobody"]}, "unknown_calendar"),
        ({"name": "Chores", "allow_in": ["sensor.alex"]}, "unknown_calendar"),
    ],
)
async def test_refused_cases_store_nothing(
    hass: HomeAssistant,
    hass_ws_client,
    entry: MockConfigEntry,
    values: dict[str, Any],
    code: str,
) -> None:
    before = {sub_id: dict(sub.data) for sub_id, sub in entry.subentries.items()}
    client = await _client(hass, hass_ws_client)

    _error(await _save(hass, client, **values), code)

    assert {
        sub_id: dict(sub.data) for sub_id, sub in entry.subentries.items()
    } == before


async def test_a_foreign_calendar_is_unknown(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    hass.states.async_set("calendar.holidays", "off")
    client = await _client(hass, hass_ws_client)

    _error(
        await _save(hass, client, name="Chores", allow_in=["calendar.holidays"]),
        "unknown_calendar",
    )
    assert _types(entry) == ["school", "sleep"]


async def test_without_a_loaded_entry(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    client = await _client(hass, hass_ws_client)

    _error(await _save(hass, client, name="Chores"), "not_found")


# allow_in.


async def test_allow_in_adds_to_limited_calendars_only(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    key = _ok(await _save(hass, client, name="Chores", allow_in=[ALEX, SAM, ALEX]))

    assert _allowed(entry, "cal_alex") == ["sleep", "chores"]
    # Without a limit it allows every type already, and stays so.
    assert _allowed(entry, "cal_sam") == []
    assert _allowed(entry, "cal_kim") == ["school"]
    entity = hass.data["cunning_plan_entities"][ALEX]
    assert key in entity.allowed_types


async def test_allow_in_an_existing_type_is_not_doubled(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, key="sleep", allow_in=[ALEX, KIM]))

    assert _allowed(entry, "cal_alex") == ["sleep"]
    assert _allowed(entry, "cal_kim") == ["school", "sleep"]


async def test_allow_in_a_calendar_without_the_right(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    entry: MockConfigEntry,
) -> None:
    _everyone(hass, entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {ALEX: True, KIM: {"read": True}}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)

    _error(
        await _save(hass, client, name="Chores", allow_in=[ALEX, KIM]), "unauthorized"
    )
    # Sam cannot even be read: it is not named.
    _error(
        await _save(hass, client, name="Chores", allow_in=[ALEX, SAM]),
        "unknown_calendar",
    )
    assert _types(entry) == ["school", "sleep"]
    assert _allowed(entry, "cal_alex") == ["sleep"]

    _ok(await _save(hass, client, name="Chores", allow_in=[ALEX]))
    assert _allowed(entry, "cal_alex") == ["sleep", "chores"]


async def test_one_reload_for_a_type_and_two_calendars(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    setup = integration.async_setup_entry
    unload = integration.async_unload_entry
    with (
        patch.object(integration, "async_setup_entry", wraps=setup) as setups,
        patch.object(integration, "async_unload_entry", wraps=unload) as unloads,
    ):
        response = await _save(hass, client, name="Chores", allow_in=[ALEX, KIM])
        await hass.async_block_till_done()

    key = _ok(response)
    assert setups.call_count == 1
    assert unloads.call_count == 1
    assert key in entry.runtime_data.types
    entities = hass.data["cunning_plan_entities"]
    assert key in entities[ALEX].allowed_types
    assert key in entities[KIM].allowed_types
    assert entry.runtime_data.reloading is False


async def test_a_message_that_changes_nothing_does_not_reload(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    data = entry.runtime_data
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, key="sleep", auto_done=False, allow_in=[ALEX]))

    assert entry.runtime_data is data


# Rights, as for the settings (#114), asked again with each call.


async def test_a_normal_user_is_refused_with_admin(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    entry: MockConfigEntry,
) -> None:
    client = await _client(hass, hass_ws_client, user_who_controls)

    _error(await _save(hass, client, name="Chores"), "unauthorized")
    _error(await _save(hass, client, key="sleep", name="Night"), "unauthorized")
    assert _types(entry) == ["school", "sleep"]
    assert _type(entry, "sleep").data["name"] == "Sleep"


async def test_a_normal_user_with_everyone_and_back(
    hass: HomeAssistant,
    hass_ws_client,
    user_who_controls: MockUser,
    entry: MockConfigEntry,
) -> None:
    _everyone(hass, entry)
    client = await _client(hass, hass_ws_client, user_who_controls)

    assert _ok(await _save(hass, client, name="Chores")) == "chores"

    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "settings_access": "admin"}
    )
    await hass.async_block_till_done()
    _error(await _save(hass, client, key="chores", name="Tasks"), "unauthorized")
    assert _type(entry, "chores").data["name"] == "Chores"


async def test_a_read_only_user_is_refused_with_everyone(
    hass: HomeAssistant,
    hass_ws_client,
    hass_read_only_user: MockUser,
    entry: MockConfigEntry,
) -> None:
    _everyone(hass, entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {ALEX: {"read": True}}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)

    _error(await _save(hass, client, name="Chores"), "unauthorized")
    assert _types(entry) == ["school", "sleep"]
