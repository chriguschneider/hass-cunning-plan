"""Event types and calendars are added and changed as subentries (ADR-0003)."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.config_entries import SOURCE_RECONFIGURE, SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType, InvalidData
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.cunning_plan.config_flow import (
    clean_fields,
    hex_to_rgb,
    rgb_to_hex,
    unique_key,
)
from custom_components.cunning_plan.const import (
    SUBENTRY_CALENDAR,
    SUBENTRY_EVENT_TYPE,
)

SLEEP_FIELDS = [
    {"name": "Person", "kind": "person"},
    {"name": "Room", "kind": "area"},
    {"name": "Quality", "kind": "choice", "options": ["Good", " Bad ", ""]},
]


@pytest.fixture
async def entry(hass: HomeAssistant, config_entry: MockConfigEntry) -> MockConfigEntry:
    """The entry, set up, so that subentry changes reload it."""
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    return config_entry


async def _add(
    hass: HomeAssistant, entry: MockConfigEntry, kind: str, user_input: dict[str, Any]
) -> dict[str, Any]:
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, kind), context={"source": SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    # A calendar flow without a Local Calendar to import goes straight to the form.
    assert result["step_id"] == ("calendar" if kind == SUBENTRY_CALENDAR else "user")
    result = await hass.config_entries.subentries.async_configure(
        result["flow_id"], user_input
    )
    await hass.async_block_till_done()
    return result


async def _reconfigure(
    hass: HomeAssistant,
    entry: MockConfigEntry,
    kind: str,
    subentry_id: str,
    user_input: dict[str, Any],
) -> dict[str, Any]:
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, kind),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": subentry_id},
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "reconfigure"
    result = await hass.config_entries.subentries.async_configure(
        result["flow_id"], user_input
    )
    await hass.async_block_till_done()
    return result


def _subentry(entry: MockConfigEntry, kind: str, title: str):
    return next(
        sub
        for sub in entry.subentries.values()
        if sub.subentry_type == kind and sub.title == title
    )


async def _add_type(
    hass: HomeAssistant, entry: MockConfigEntry, name: str, **user_input: Any
):
    result = await _add(hass, entry, SUBENTRY_EVENT_TYPE, {"name": name, **user_input})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    return _subentry(entry, SUBENTRY_EVENT_TYPE, name)


# --- event types -----------------------------------------------------------


async def test_add_event_type(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    sub = await _add_type(
        hass,
        entry,
        "Sleep",
        icon="mdi:sleep",
        color=[255, 136, 0],
        auto_done=True,
        daily_routine=True,
        fields=SLEEP_FIELDS,
    )

    assert dict(sub.data) == {
        "key": "sleep",
        "name": "Sleep",
        "icon": "mdi:sleep",
        "color": "#ff8800",
        "auto_done": True,
        "daily_routine": True,
        "fields": [
            {"key": "person", "name": "Person", "kind": "person", "options": []},
            {"key": "room", "name": "Room", "kind": "area", "options": []},
            {
                "key": "quality",
                "name": "Quality",
                "kind": "choice",
                "options": ["Good", "Bad"],
            },
        ],
    }
    # The reloaded entry knows the new type.
    assert entry.runtime_data.auto_done_types == {"sleep"}


async def test_add_event_type_minimal(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "Mowing")
    assert dict(sub.data) == {
        "key": "mowing",
        "name": "Mowing",
        "auto_done": False,
        "daily_routine": False,
        "fields": [],
    }


async def test_type_keys_are_unique(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    await _add_type(hass, entry, "School")
    result = await _add(hass, entry, SUBENTRY_EVENT_TYPE, {"name": "school!"})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"]["key"] == "school_2"


async def test_reconfigure_event_type_keeps_keys(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "Sleep", fields=SLEEP_FIELDS)
    rows = [dict(field) for field in sub.data["fields"]]
    rows[0]["name"] = "Sleeper"
    rows.append({"name": "Note", "kind": "text"})

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {"name": "Night", "color": [0, 0, 16], "fields": rows},
    )

    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reconfigure_successful"
    sub = entry.subentries[sub.subentry_id]
    assert sub.title == "Night"
    assert sub.data["key"] == "sleep"
    assert sub.data["name"] == "Night"
    assert sub.data["color"] == "#000010"
    assert [(f["key"], f["name"]) for f in sub.data["fields"]] == [
        ("person", "Sleeper"),
        ("room", "Room"),
        ("quality", "Quality"),
        ("note", "Note"),
    ]
    assert entry.runtime_data.types.keys() == {"sleep"}


async def test_reconfigure_form_shows_key_and_stored_values(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "Sleep", color=[255, 136, 0])
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_EVENT_TYPE),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": sub.subentry_id},
    )
    assert result["description_placeholders"] == {"key": "sleep"}
    suggested = {
        str(marker): marker.description["suggested_value"]
        for marker in result["data_schema"].schema
        if marker.description
    }
    assert suggested["name"] == "Sleep"
    assert suggested["color"] == [255, 136, 0]


async def test_reconfigure_shows_daily_routine_and_turns_it_off(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "School", daily_routine=True)
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_EVENT_TYPE),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": sub.subentry_id},
    )
    suggested = {
        str(marker): marker.description["suggested_value"]
        for marker in result["data_schema"].schema
        if marker.description
    }
    assert suggested["daily_routine"] is True

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {"name": "School", "daily_routine": False},
    )
    assert result["reason"] == "reconfigure_successful"
    assert entry.subentries[sub.subentry_id].data["daily_routine"] is False


@pytest.mark.parametrize("presence", ["away", "home"])
async def test_add_event_type_with_presence(
    hass: HomeAssistant, entry: MockConfigEntry, presence: str
) -> None:
    sub = await _add_type(hass, entry, "School", presence=presence)
    assert sub.data["presence"] == presence
    assert entry.runtime_data.type_presence == {"school": presence}


async def test_add_event_type_without_presence_stores_nothing(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "Mowing")
    assert "presence" not in sub.data
    assert entry.runtime_data.type_presence == {}


async def test_add_event_type_refuses_an_unknown_presence(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_EVENT_TYPE), context={"source": SOURCE_USER}
    )
    with pytest.raises(InvalidData):
        await hass.config_entries.subentries.async_configure(
            result["flow_id"], {"name": "School", "presence": "none"}
        )


async def test_reconfigure_shows_presence_and_unsets_it(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "School", presence="away")
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_EVENT_TYPE),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": sub.subentry_id},
    )
    suggested = {
        str(marker): marker.description["suggested_value"]
        for marker in result["data_schema"].schema
        if marker.description
    }
    assert suggested["presence"] == "away"

    result = await _reconfigure(
        hass, entry, SUBENTRY_EVENT_TYPE, sub.subentry_id, {"name": "School"}
    )
    assert result["reason"] == "reconfigure_successful"
    assert "presence" not in entry.subentries[sub.subentry_id].data
    assert entry.runtime_data.type_presence == {}

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {"name": "School", "presence": "home"},
    )
    assert entry.subentries[sub.subentry_id].data["presence"] == "home"
    assert entry.runtime_data.type_presence == {"school": "home"}


async def test_new_field_does_not_take_an_existing_key(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    # A renamed field keeps "room"; a new field named Room gets room_2.
    sub = await _add_type(
        hass,
        entry,
        "Sleep",
        fields=[{"name": "Bedroom", "kind": "area", "key": "room"}],
    )
    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {
            "name": "Sleep",
            "fields": [
                {"name": "Room", "kind": "text"},
                *sub.data["fields"],
            ],
        },
    )
    assert result["reason"] == "reconfigure_successful"
    keys = [f["key"] for f in entry.subentries[sub.subentry_id].data["fields"]]
    assert keys == ["room_2", "room"]


async def test_reconfigure_refuses_a_changed_field_key(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "Sleep", fields=SLEEP_FIELDS)
    rows = [dict(field) for field in sub.data["fields"]]
    rows[0]["key"] = "sleeper"

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {"name": "Sleep", "fields": rows},
    )

    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"fields": "field_key_changed"}
    assert [f["key"] for f in entry.subentries[sub.subentry_id].data["fields"]] == [
        "person",
        "room",
        "quality",
    ]


async def test_reconfigure_accepts_rename_add_remove_and_reorder(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    sub = await _add_type(hass, entry, "Sleep", fields=SLEEP_FIELDS)
    person, room, quality = (dict(f) for f in sub.data["fields"])
    room["name"] = "Bedroom"
    rows = [quality, room, {"name": "Note", "kind": "text"}]  # person removed

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {"name": "Sleep", "fields": rows},
    )

    assert result["reason"] == "reconfigure_successful"
    fields = entry.subentries[sub.subentry_id].data["fields"]
    assert [(f["key"], f["name"]) for f in fields] == [
        ("quality", "Quality"),
        ("room", "Bedroom"),
        ("note", "Note"),
    ]


@pytest.mark.parametrize(
    ("fields", "error"),
    [
        (
            [
                {"name": "Room", "kind": "area", "key": "room"},
                {"name": "Other room", "kind": "area", "key": "room"},
            ],
            "duplicate_field_key",
        ),
        ([{"name": "Quality", "kind": "choice"}], "choice_without_options"),
        (
            [{"name": "Quality", "kind": "choice", "options": [" "]}],
            "choice_without_options",
        ),
    ],
)
async def test_event_type_errors(
    hass: HomeAssistant,
    entry: MockConfigEntry,
    fields: list[dict[str, Any]],
    error: str,
) -> None:
    result = await _add(
        hass, entry, SUBENTRY_EVENT_TYPE, {"name": "Sleep", "fields": fields}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"fields": error}

    # The same check guards the reconfigure form.
    sub = await _add_type(hass, entry, "School")
    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_EVENT_TYPE,
        sub.subentry_id,
        {"name": "School", "fields": fields},
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"fields": error}
    assert entry.subentries[sub.subentry_id].data["fields"] == []


# --- calendars -------------------------------------------------------------


async def test_add_calendar_creates_entity(
    hass: HomeAssistant, entry: MockConfigEntry, entity_registry: er.EntityRegistry
) -> None:
    await _add_type(hass, entry, "Sleep")
    await _add_type(hass, entry, "School")

    result = await _add(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        {"name": "Alex", "types": ["sleep", "school"], "default_type": "sleep"},
    )

    assert result["type"] is FlowResultType.CREATE_ENTRY
    sub = _subentry(entry, SUBENTRY_CALENDAR, "Alex")
    assert dict(sub.data) == {
        "name": "Alex",
        "types": ["sleep", "school"],
        "default_type": "sleep",
    }
    # No restart: the entry reloaded and the entity is there.
    entity_id = entity_registry.async_get_entity_id(
        "calendar", "cunning_plan", sub.subentry_id
    )
    assert entity_id == "calendar.alex"
    assert hass.states.get(entity_id) is not None


async def test_add_calendar_minimal(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    result = await _add(hass, entry, SUBENTRY_CALENDAR, {"name": "Sam"})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == {"name": "Sam", "types": []}


async def test_add_calendar_with_person_color_and_icon(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    result = await _add(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        {
            "name": "Alex",
            "person": "person.alex",
            "color": [255, 136, 0],
            "icon": "mdi:bed",
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert dict(_subentry(entry, SUBENTRY_CALENDAR, "Alex").data) == {
        "name": "Alex",
        "types": [],
        "person": "person.alex",
        "color": "#ff8800",
        "icon": "mdi:bed",
    }


async def test_reconfigure_calendar_shows_color_as_rgb_and_clears_fields(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    await _add(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        {
            "name": "Alex",
            "person": "person.alex",
            "color": [255, 136, 0],
            "icon": "mdi:bed",
        },
    )
    sub = _subentry(entry, SUBENTRY_CALENDAR, "Alex")

    form = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_CALENDAR),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": sub.subentry_id},
    )
    suggested = {
        str(key): key.description["suggested_value"]
        for key in form["data_schema"].schema
        if key.description
    }
    assert suggested["person"] == "person.alex"
    assert suggested["color"] == [255, 136, 0]
    assert suggested["icon"] == "mdi:bed"

    # A cleared field is missing from the submitted form.
    result = await hass.config_entries.subentries.async_configure(
        form["flow_id"], {"name": "Alex"}
    )
    await hass.async_block_till_done()
    assert result["reason"] == "reconfigure_successful"
    assert dict(entry.subentries[sub.subentry_id].data) == {"name": "Alex", "types": []}


async def test_calendar_form_offers_types_by_name(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    await _add_type(hass, entry, "Sleep")
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_CALENDAR), context={"source": SOURCE_USER}
    )
    selector = result["data_schema"].schema["types"]
    assert selector.config["options"] == [{"value": "sleep", "label": "Sleep"}]


async def test_default_type_must_be_allowed(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    await _add_type(hass, entry, "Sleep")
    await _add_type(hass, entry, "School")

    result = await _add(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        {"name": "Alex", "types": ["school"], "default_type": "sleep"},
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"default_type": "default_type_not_allowed"}

    # With no allowed types every type is allowed, so any default is.
    result = await _add(
        hass, entry, SUBENTRY_CALENDAR, {"name": "Alex", "default_type": "sleep"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY


async def test_rename_calendar_keeps_entity_and_events(
    hass: HomeAssistant, entry: MockConfigEntry, entity_registry: er.EntityRegistry
) -> None:
    await _add_type(hass, entry, "Sleep")
    await _add_type(hass, entry, "School")
    await _add(hass, entry, SUBENTRY_CALENDAR, {"name": "Alex"})
    sub = _subentry(entry, SUBENTRY_CALENDAR, "Alex")
    await hass.services.async_call(
        "calendar",
        "create_event",
        {
            "entity_id": "calendar.alex",
            "summary": "Sleep",
            "start_date_time": "2027-01-11T21:00:00",
            "end_date_time": "2027-01-12T07:00:00",
        },
        blocking=True,
    )

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        sub.subentry_id,
        {"name": "Alex B", "types": ["school"], "default_type": "school"},
    )

    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reconfigure_successful"
    sub = entry.subentries[sub.subentry_id]
    assert sub.title == "Alex B"
    assert dict(sub.data) == {
        "name": "Alex B",
        "types": ["school"],
        "default_type": "school",
    }
    assert (
        entity_registry.async_get_entity_id("calendar", "cunning_plan", sub.subentry_id)
        == "calendar.alex"
    )
    state = hass.states.get("calendar.alex")
    assert state.attributes["friendly_name"] == "Alex B"
    events = await hass.services.async_call(
        "calendar",
        "get_events",
        {
            "entity_id": "calendar.alex",
            "start_date_time": "2027-01-11T00:00:00",
            "end_date_time": "2027-01-13T00:00:00",
        },
        blocking=True,
        return_response=True,
    )
    assert [e["summary"] for e in events["calendar.alex"]["events"]] == ["Sleep"]


async def test_reconfigure_calendar_error(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    await _add_type(hass, entry, "Sleep")
    await _add_type(hass, entry, "School")
    await _add(hass, entry, SUBENTRY_CALENDAR, {"name": "Alex"})
    sub = _subentry(entry, SUBENTRY_CALENDAR, "Alex")

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        sub.subentry_id,
        {"name": "Alex", "types": ["school"], "default_type": "sleep"},
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"default_type": "default_type_not_allowed"}


async def test_calendar_keeps_a_deleted_type(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    """A stored key whose type is gone stays selectable under its raw key."""
    sleep = await _add_type(hass, entry, "Sleep")
    await _add(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        {"name": "Alex", "types": ["sleep"], "default_type": "sleep"},
    )
    sub = _subentry(entry, SUBENTRY_CALENDAR, "Alex")
    hass.config_entries.async_remove_subentry(entry, sleep.subentry_id)
    await hass.async_block_till_done()

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        sub.subentry_id,
        {"name": "Alex", "types": ["sleep"], "default_type": "sleep"},
    )
    assert result["reason"] == "reconfigure_successful"


async def test_calendar_dialog_drops_deleted_type_next_to_a_known_one(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    """The dialog offers the old key; saving it unchanged cleans the list (#212)."""
    await _add_type(hass, entry, "Sleep")
    school = await _add_type(hass, entry, "School")
    await _add(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        {"name": "Alex", "types": ["sleep", "school"]},
    )
    sub = _subentry(entry, SUBENTRY_CALENDAR, "Alex")
    hass.config_entries.async_remove_subentry(entry, school.subentry_id)
    await hass.async_block_till_done()

    result = await _reconfigure(
        hass,
        entry,
        SUBENTRY_CALENDAR,
        sub.subentry_id,
        {"name": "Alex", "types": ["sleep", "school"]},
    )
    assert result["reason"] == "reconfigure_successful"
    assert _subentry(entry, SUBENTRY_CALENDAR, "Alex").data["types"] == ["sleep"]


# --- kind labels -----------------------------------------------------------


def _kind_options(schema: Any) -> list[dict[str, str]]:
    """The kind options of the field rows selector in a form schema."""
    selector = next(
        validator for key, validator in schema.schema.items() if key == "fields"
    )
    return selector.config["fields"]["kind"]["selector"].config["options"]


@pytest.mark.parametrize(
    ("language", "labels"),
    [
        ("en", ["Text", "Choice", "Person", "Area"]),
        ("de", ["Text", "Auswahl", "Person", "Bereich"]),
    ],
)
async def test_kind_options_are_labelled(
    hass: HomeAssistant, entry: MockConfigEntry, language: str, labels: list[str]
) -> None:
    hass.config.language = language
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_EVENT_TYPE), context={"source": SOURCE_USER}
    )
    options = _kind_options(result["data_schema"])
    assert [o["value"] for o in options] == ["text", "choice", "person", "area"]
    assert [o["label"] for o in options] == labels


async def test_kind_options_fall_back_to_the_value(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    with patch(
        "custom_components.cunning_plan.config_flow.async_get_translations",
        return_value={},
    ):
        result = await hass.config_entries.subentries.async_init(
            (entry.entry_id, SUBENTRY_EVENT_TYPE), context={"source": SOURCE_USER}
        )
    options = _kind_options(result["data_schema"])
    assert [o["label"] for o in options] == ["text", "choice", "person", "area"]


# --- helpers ---------------------------------------------------------------


def test_unique_key() -> None:
    assert unique_key("Front lawn", [], "type") == "front_lawn"
    assert unique_key("Front lawn", ["front_lawn", "front_lawn_2"], "type") == (
        "front_lawn_3"
    )
    assert unique_key("", [], "field") == "field"
    assert unique_key("!!", ["field"], "field") == "field_2"
    assert unique_key("Unknown", [], "field") == "unknown"


def test_clean_fields_keeps_options_only_for_choice() -> None:
    fields, error = clean_fields(
        [{"name": "Note", "kind": "text", "options": ["ignored"]}]
    )
    assert error is None
    assert fields == [{"key": "note", "name": "Note", "kind": "text", "options": []}]


def test_color_round_trip() -> None:
    assert rgb_to_hex([0, 128, 255]) == "#0080ff"
    assert hex_to_rgb("#0080ff") == [0, 128, 255]
