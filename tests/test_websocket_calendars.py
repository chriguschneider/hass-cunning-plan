"""``cunning_plan/calendar/save``: calendars saved from the page (#118)."""

from __future__ import annotations

import datetime
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser

SAVE = "cunning_plan/calendar/save"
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
async def entry(hass: HomeAssistant, config_entry: MockConfigEntry) -> MockConfigEntry:
    """Two types; Alex has every value set, Sam allows every type."""
    hass.states.async_set("person.alex", "home")
    hass.states.async_set("person.sam", "home")
    for subentry in (
        _subentry("type_sleep", "event_type", "Sleep", key="sleep", name="Sleep"),
        _subentry("type_school", "event_type", "School", key="school", name="School"),
        _subentry(
            "cal_alex",
            "calendar",
            "Alex",
            name="Alex",
            types=["sleep", "school"],
            default_type="sleep",
            person="person.alex",
            color="#112233",
            icon="mdi:bed",
        ),
        _subentry("cal_sam", "calendar", "Sam", name="Sam", types=[]),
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
    return response["result"]["subentry_id"]


def _error(response: dict[str, Any], code: str) -> None:
    assert not response["success"], response
    assert response["error"]["code"] == code, response


def _data(entry: MockConfigEntry, subentry_id: str) -> dict[str, Any]:
    return dict(entry.subentries[subentry_id].data)


def _calendars(entry: MockConfigEntry) -> int:
    return sum(1 for s in entry.subentries.values() if s.subentry_type == "calendar")


@pytest.fixture
def user_who_controls(hass_read_only_user: MockUser) -> MockUser:
    """Not an administrator, may change every entity."""
    hass_read_only_user.mock_policy({"entities": True})
    return hass_read_only_user


def _everyone(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "settings_access": "everyone"}
    )


async def test_create_is_an_empty_calendar(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    sub_id = _ok(
        await _save(
            hass,
            client,
            name="  Front lawn ",
            types=["school"],
            default_type="school",
            person="person.sam",
            color="#FF8800",
            icon="mdi:grass",
        )
    )

    assert _data(entry, sub_id) == {
        "name": "Front lawn",
        "types": ["school"],
        "default_type": "school",
        "person": "person.sam",
        "color": "#ff8800",
        "icon": "mdi:grass",
    }
    assert entry.subentries[sub_id].title == "Front lawn"
    # After the reload the entity exists and has no events.
    entity = hass.data[DATA_COMPONENT].get_entity("calendar.front_lawn")
    assert entity.unique_id == sub_id
    assert (
        await entity.async_get_events(
            hass,
            dt_util.as_local(datetime.datetime(2027, 1, 1)),
            dt_util.as_local(datetime.datetime(2028, 1, 1)),
        )
        == []
    )


async def test_create_needs_a_name(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _error(await _save(hass, client, icon="mdi:grass"), "invalid_format")
    _error(await _save(hass, client, name="   "), "invalid_format")
    assert _calendars(entry) == 2


async def test_change_one_value_keeps_the_rest(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    before = _data(entry, "cal_alex")

    assert _ok(await _save(hass, client, entity_id=ALEX, color="#445566")) == "cal_alex"

    assert _data(entry, "cal_alex") == {**before, "color": "#445566"}


async def test_clear_person_color_and_icon(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, entity_id=ALEX, person=None, color=None, icon=None))

    assert _data(entry, "cal_alex") == {
        "name": "Alex",
        "types": ["sleep", "school"],
        "default_type": "sleep",
    }


async def test_clear_default_type(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, entity_id=ALEX, default_type=None))

    assert "default_type" not in _data(entry, "cal_alex")


async def test_limit_the_types_and_lift_the_limit(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, entity_id=SAM, types=["school", "school"]))
    assert _data(entry, "cal_sam")["types"] == ["school"]

    _ok(await _save(hass, client, entity_id=SAM, types=[]))
    assert _data(entry, "cal_sam")["types"] == []
    # No limit: any default type is allowed.
    _ok(await _save(hass, client, entity_id=SAM, default_type="sleep"))
    assert _data(entry, "cal_sam")["default_type"] == "sleep"


async def test_default_type_not_allowed(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    before = _data(entry, "cal_alex")

    _error(
        await _save(hass, client, entity_id=ALEX, types=["school"]),
        "default_type_not_allowed",
    )
    _error(
        await _save(
            hass, client, entity_id=ALEX, types=["sleep"], default_type="school"
        ),
        "default_type_not_allowed",
    )
    assert _data(entry, "cal_alex") == before


async def test_unknown_type_and_person(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    before = _data(entry, "cal_sam")

    _error(await _save(hass, client, entity_id=SAM, types=["nope"]), "unknown_type")
    _error(
        await _save(hass, client, entity_id=SAM, default_type="nope"), "unknown_type"
    )
    _error(
        await _save(hass, client, entity_id=SAM, person="person.nobody"),
        "unknown_person",
    )
    _error(
        await _save(hass, client, entity_id=SAM, person="light.kitchen"),
        "unknown_person",
    )
    assert _data(entry, "cal_sam") == before
    assert _calendars(entry) == 2


async def test_invalid_color_is_refused(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)

    _error(await _save(hass, client, entity_id=SAM, color="red"), "invalid_format")


async def test_foreign_calendar_is_refused(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    hass.states.async_set("calendar.google", "off", {"friendly_name": "Google"})
    client = await _client(hass, hass_ws_client)

    _error(
        await _save(hass, client, entity_id="calendar.google", name="Mine"),
        "unknown_calendar",
    )
    _error(
        await _save(hass, client, entity_id="calendar.missing", name="Mine"),
        "unknown_calendar",
    )


async def test_rename_keeps_entity_and_events(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    entity = hass.data[DATA_COMPONENT].get_entity(ALEX)
    await entity.async_create_event(
        summary="Nap",
        dtstart=datetime.datetime(2027, 1, 11, 13, 0),
        dtend=datetime.datetime(2027, 1, 11, 14, 0),
    )
    client = await _client(hass, hass_ws_client)

    _ok(await _save(hass, client, entity_id=ALEX, name="Alexander"))

    assert entry.subentries["cal_alex"].title == "Alexander"
    entity = hass.data[DATA_COMPONENT].get_entity(ALEX)
    assert entity is not None
    assert entity.name == "Alexander"
    events = await entity.async_get_events(
        hass,
        dt_util.as_local(datetime.datetime(2027, 1, 11)),
        dt_util.as_local(datetime.datetime(2027, 1, 12)),
    )
    assert [event.summary for event in events] == ["Nap"]


async def test_unchanged_save_does_not_reload(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    runtime = entry.runtime_data

    _ok(await _save(hass, client, entity_id=ALEX, color="#112233"))

    assert entry.runtime_data is runtime
    assert not runtime.reloading


async def test_answer_comes_before_the_reload(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    runtime = entry.runtime_data

    await client.send_json_auto_id({"type": SAVE, "name": "Front lawn"})
    response = await client.receive_json()
    assert response["success"]
    await hass.async_block_till_done()

    assert entry.runtime_data is not runtime


# Rights.


async def test_default_is_for_administrators_only(
    hass: HomeAssistant,
    hass_ws_client,
    entry: MockConfigEntry,
    user_who_controls: MockUser,
) -> None:
    client = await _client(hass, hass_ws_client, user_who_controls)

    _error(await _save(hass, client, name="New"), "unauthorized")
    _error(await _save(hass, client, entity_id=SAM, name="New"), "unauthorized")
    assert _calendars(entry) == 2


async def test_everyone_may_save_calendars_they_control(
    hass: HomeAssistant,
    hass_ws_client,
    entry: MockConfigEntry,
    user_who_controls: MockUser,
) -> None:
    _everyone(hass, entry)
    client = await _client(hass, hass_ws_client, user_who_controls)

    _ok(await _save(hass, client, entity_id=SAM, color="#010203"))
    sub_id = _ok(await _save(hass, client, name="New"))

    assert _data(entry, "cal_sam")["color"] == "#010203"
    assert sub_id in entry.subentries


async def test_changing_needs_control_of_that_calendar(
    hass: HomeAssistant,
    hass_ws_client,
    entry: MockConfigEntry,
    hass_read_only_user: MockUser,
) -> None:
    _everyone(hass, entry)
    # May control Sam, may only read Alex.
    hass_read_only_user.mock_policy(
        {
            "entities": {
                "entity_ids": {
                    SAM: {"read": True, "control": True},
                    ALEX: {"read": True},
                }
            }
        }
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)

    _error(await _save(hass, client, entity_id=ALEX, color="#010203"), "unauthorized")
    assert _data(entry, "cal_alex")["color"] == "#112233"
    _ok(await _save(hass, client, entity_id=SAM, color="#010203"))


async def test_calendar_the_user_cannot_read_is_not_named(
    hass: HomeAssistant,
    hass_ws_client,
    entry: MockConfigEntry,
    hass_read_only_user: MockUser,
) -> None:
    _everyone(hass, entry)
    hass_read_only_user.mock_policy(
        {"entities": {"entity_ids": {SAM: {"read": True, "control": True}}}}
    )
    client = await _client(hass, hass_ws_client, hass_read_only_user)

    _error(
        await _save(hass, client, entity_id=ALEX, color="#010203"), "unknown_calendar"
    )


# --- a deleted type in the allowed types (#212) -----------------------------


async def _delete_type(
    hass: HomeAssistant, entry: MockConfigEntry, subentry_id: str
) -> None:
    hass.config_entries.async_remove_subentry(entry, subentry_id)
    await hass.async_block_till_done()


async def _calendar_config(client, entity_id: str) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "cunning_plan/config"})
    response = await client.receive_json()
    assert response["success"], response
    return response["result"]["calendars"][entity_id]


async def test_deleted_type_does_not_block_saving(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    """The old key is not given out, and leaves with the next save."""
    client = await _client(hass, hass_ws_client)
    await _delete_type(hass, entry, "type_school")
    assert _data(entry, "cal_alex")["types"] == ["sleep", "school"]

    config = await _calendar_config(client, ALEX)
    assert config["types"] == ["sleep"]
    assert config["limited"] is True
    # Only reading stored nothing.
    assert _data(entry, "cal_alex")["types"] == ["sleep", "school"]

    # An old page still sends the deleted key.
    _ok(await _save(hass, client, entity_id=ALEX, types=["sleep", "school"]))
    assert _data(entry, "cal_alex")["types"] == ["sleep"]


async def test_type_save_allow_in_drops_deleted_type(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    await _delete_type(hass, entry, "type_school")

    await client.send_json_auto_id(
        {"type": "cunning_plan/type/save", "name": "Piano", "allow_in": [ALEX]}
    )
    response = await client.receive_json()
    await hass.async_block_till_done()

    assert response["success"], response
    assert _data(entry, "cal_alex")["types"] == ["sleep", "piano"]


async def test_switching_a_type_off_with_a_deleted_one_stored(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    await _delete_type(hass, entry, "type_school")

    config = await _calendar_config(client, ALEX)
    assert config["types"] == ["sleep"]
    # Allowing a second type and switching it off again.
    await client.send_json_auto_id(
        {"type": "cunning_plan/type/save", "name": "Piano", "allow_in": [ALEX]}
    )
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    _ok(await _save(hass, client, entity_id=ALEX, types=["sleep"]))

    assert _data(entry, "cal_alex")["types"] == ["sleep"]


async def test_calendar_with_only_deleted_types_stays_limited(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    hass.config_entries.async_update_subentry(
        entry,
        entry.subentries["cal_alex"],
        data={"name": "Alex", "types": ["school"], "person": "person.alex"},
    )
    await hass.async_block_till_done()
    await _delete_type(hass, entry, "type_school")

    config = await _calendar_config(client, ALEX)
    assert config["types"] == []
    assert config["limited"] is True

    # Saving something else, or the list as an old page has it, stays limited.
    _ok(await _save(hass, client, entity_id=ALEX, name="Alex B"))
    _ok(await _save(hass, client, entity_id=ALEX, types=["school"]))
    assert _data(entry, "cal_alex")["types"] == ["school"]
    assert (await _calendar_config(client, ALEX))["limited"] is True

    # The next real choice stores a clean list.
    _ok(await _save(hass, client, entity_id=ALEX, types=["sleep"]))
    assert _data(entry, "cal_alex")["types"] == ["sleep"]


async def test_unknown_type_never_stored_is_still_refused(
    hass: HomeAssistant, hass_ws_client, entry: MockConfigEntry
) -> None:
    client = await _client(hass, hass_ws_client)
    await _delete_type(hass, entry, "type_school")

    _error(
        await _save(hass, client, entity_id=ALEX, types=["sleep", "ghost"]),
        "unknown_type",
    )
    _error(
        await _save(hass, client, entity_id=SAM, types=["school"]), "unknown_type"
    )
    assert _data(entry, "cal_alex")["types"] == ["sleep", "school"]
