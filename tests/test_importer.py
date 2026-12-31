"""Import a Local Calendar into a typed calendar (ADR-0002)."""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any

import pytest
from homeassistant.config_entries import SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.cunning_plan.const import (
    SUBENTRY_CALENDAR,
    SUBENTRY_EVENT_TYPE,
)

FIXTURE = Path(__file__).parent / "fixtures" / "local_calendar_household.ics"
STORAGE_KEY = "household"


@pytest.fixture
async def entry(hass: HomeAssistant, config_entry: MockConfigEntry) -> MockConfigEntry:
    """The typed calendar entry, set up."""
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    return config_entry


def _source_file(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(".storage", f"local_calendar.{STORAGE_KEY}.ics"))


@pytest.fixture
async def local_calendar(hass: HomeAssistant) -> MockConfigEntry:
    """Core's Local Calendar, loaded from the fixture."""
    source = _source_file(hass)
    source.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(FIXTURE, source)
    local = MockConfigEntry(
        domain="local_calendar",
        title="Household",
        data={"calendar_name": "Household", "storage_key": STORAGE_KEY},
    )
    local.add_to_hass(hass)
    assert await hass.config_entries.async_setup(local.entry_id)
    await hass.async_block_till_done()
    return local


async def _start(hass: HomeAssistant, entry: MockConfigEntry) -> dict[str, Any]:
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_CALENDAR), context={"source": SOURCE_USER}
    )
    assert result["type"] is FlowResultType.MENU
    assert result["menu_options"] == ["calendar", "from_local"]
    return await hass.config_entries.subentries.async_configure(
        result["flow_id"], {"next_step_id": "from_local"}
    )


async def _import(
    hass: HomeAssistant, entry: MockConfigEntry, user_input: dict[str, Any]
) -> dict[str, Any]:
    form = await _start(hass, entry)
    assert form["type"] is FlowResultType.FORM
    assert form["step_id"] == "from_local"
    result = await hass.config_entries.subentries.async_configure(
        form["flow_id"], user_input
    )
    await hass.async_block_till_done()
    return result


async def _events(hass: HomeAssistant, entity_id: str) -> list[tuple[str, str, str]]:
    response = await hass.services.async_call(
        "calendar",
        "get_events",
        {
            "entity_id": entity_id,
            "start_date_time": "2027-01-01T00:00:00",
            "end_date_time": "2028-01-01T00:00:00",
        },
        blocking=True,
        return_response=True,
    )
    return sorted(
        (e["start"], e["end"], e["summary"]) for e in response[entity_id]["events"]
    )


async def test_import_matches_local_calendar(
    hass: HomeAssistant, entry: MockConfigEntry, local_calendar: MockConfigEntry
) -> None:
    source = _source_file(hass)
    before = source.read_bytes()

    result = await _import(
        hass, entry, {"source": local_calendar.entry_id, "name": "Copy"}
    )

    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "imported"
    assert result["description_placeholders"] == {"count": "4"}
    assert source.read_bytes() == before

    expected = await _events(hass, "calendar.household")
    assert len(expected) > 40
    assert await _events(hass, "calendar.copy") == expected
    # The parts the file is meant to cover are in the comparison.
    summaries = {summary for _, _, summary in expected}
    assert "Mowing \U0001f331 front lawn" in summaries
    assert any(start == "2027-07-12" for start, _, _ in expected)  # all day
    # Starts carry the UTC offset of the test time zone; the wall time is the point.
    mowing = [start[:19] for start, _, s in expected if s.startswith("Mowing")]
    assert "2027-03-16T09:00:00" in mowing  # moved occurrence
    assert "2027-03-15T09:00:00" not in mowing
    assert max(mowing) == "2027-11-29T09:00:00"  # UNTIL
    lessons = [start[:19] for start, _, s in expected if s == "Piano lesson"]
    assert "2027-01-12T16:00:00" not in lessons  # EXDATE


async def test_import_keeps_foreign_properties(
    hass: HomeAssistant, entry: MockConfigEntry, local_calendar: MockConfigEntry
) -> None:
    await _import(hass, entry, {"source": local_calendar.entry_id, "name": "Copy"})
    sub = next(
        s for s in entry.subentries.values() if s.subentry_type == SUBENTRY_CALENDAR
    )
    text = Path(
        hass.config.path(".storage", f"cunning_plan.{sub.subentry_id}.ics")
    ).read_text(encoding="utf-8")
    assert text.count("X-ROOM-NOTE:Garden, east side") == 2  # series + override
    assert "RECURRENCE-ID:20270315T090000" in text
    assert "EXDATE:20270112T160000" in text
    assert "Alex mows\\; bring the long cable\\, then rake." in text


async def test_import_applies_default_type(
    hass: HomeAssistant, entry: MockConfigEntry, local_calendar: MockConfigEntry
) -> None:
    flow = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_EVENT_TYPE), context={"source": SOURCE_USER}
    )
    await hass.config_entries.subentries.async_configure(
        flow["flow_id"], {"name": "Chore"}
    )
    await hass.async_block_till_done()

    await _import(
        hass,
        entry,
        {
            "source": local_calendar.entry_id,
            "name": "Typed",
            "types": ["chore"],
            "default_type": "chore",
        },
    )
    await _import(hass, entry, {"source": local_calendar.entry_id, "name": "Plain"})

    typed = await _event_types(hass, "calendar.typed")
    plain = await _event_types(hass, "calendar.plain")
    assert typed and set(typed) == {"chore"}
    assert plain and set(plain) == {None}


async def _event_types(hass: HomeAssistant, entity_id: str) -> list[str | None]:
    response = await hass.services.async_call(
        "cunning_plan",
        "get_events",
        {
            "entity_id": entity_id,
            "start_date_time": "2027-01-01T00:00:00",
            "end_date_time": "2028-01-01T00:00:00",
        },
        blocking=True,
        return_response=True,
    )
    return [e.get("event_type") for e in response[entity_id]["events"]]


@pytest.mark.parametrize("damage", ["missing", "broken", "cut_off"])
async def test_unreadable_source_creates_nothing(
    hass: HomeAssistant,
    entry: MockConfigEntry,
    local_calendar: MockConfigEntry,
    damage: str,
) -> None:
    source = _source_file(hass)
    if damage == "missing":
        source.unlink()
    elif damage == "cut_off":
        # Valid lines, but the END lines are missing; ical 14.x reads this
        # as an empty calendar.
        text = source.read_text("utf-8")
        source.write_text(text[: text.index("END:VEVENT")], "utf-8")
    else:
        source.write_text("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nnot ical", "utf-8")
    before = source.read_bytes() if source.exists() else None

    result = await _import(
        hass, entry, {"source": local_calendar.entry_id, "name": "Copy"}
    )

    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"source": "cannot_read_source"}
    assert not [
        s for s in entry.subentries.values() if s.subentry_type == SUBENTRY_CALENDAR
    ]
    assert not list(Path(hass.config.path(".storage")).glob("cunning_plan.*.ics"))
    assert hass.states.get("calendar.copy") is None
    if before is not None:
        assert source.read_bytes() == before


async def test_import_not_offered_without_local_calendar(
    hass: HomeAssistant, entry: MockConfigEntry
) -> None:
    result = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_CALENDAR), context={"source": SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "calendar"
    assert "source" not in result["data_schema"].schema


async def test_import_keeps_person_color_and_icon(
    hass: HomeAssistant, entry: MockConfigEntry, local_calendar: MockConfigEntry
) -> None:
    await _import(
        hass,
        entry,
        {
            "source": local_calendar.entry_id,
            "name": "Alex",
            "person": "person.alex",
            "color": [255, 136, 0],
            "icon": "mdi:bed",
        },
    )
    sub = next(
        s for s in entry.subentries.values() if s.subentry_type == SUBENTRY_CALENDAR
    )
    assert sub.data["person"] == "person.alex"
    assert sub.data["color"] == "#ff8800"
    assert sub.data["icon"] == "mdi:bed"
