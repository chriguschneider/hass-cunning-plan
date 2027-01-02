"""The card's rule for "this and future ones" in core's Local Calendar (#237).

The cases are shared with tests/foreign-count.test.js, which checks that the
card sends exactly `sent`. Here Local Calendar (and its `ical` library) gets
that rule through Home Assistant's own `calendar/event/update` command, and
the series must then have exactly the listed occurrences from the edited one
on. An untouched rule with COUNT keeps the total of the whole series.
"""

from __future__ import annotations

import datetime
import json
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.typing import WebSocketGenerator

TABLE = json.loads(
    (Path(__file__).parent / "foreign_count_cases.json").read_text(encoding="utf-8")
)
TZ = TABLE["time_zone"]
ENTITY = "calendar.household"


def _time(item: dict[str, Any], local: str, *, end: bool = False) -> str:
    """What the card sends: a date (the day after for an all-day end) or the zone's offset."""
    if item["all_day"]:
        day = datetime.date.fromisoformat(local)
        return (day + datetime.timedelta(days=1) if end else day).isoformat()
    return datetime.datetime.fromisoformat(local).replace(tzinfo=ZoneInfo(TZ)).isoformat()


def _series_end(item: dict[str, Any]) -> str:
    """The end of the series' first event, as long as the edited one."""
    if item["all_day"]:
        return _time(item, item["series_start"], end=True)
    length = datetime.datetime.fromisoformat(item["end"]) - datetime.datetime.fromisoformat(
        item["start"]
    )
    first = datetime.datetime.fromisoformat(item["series_start"]) + length
    return _time(item, first.isoformat(sep=" "))


@pytest.fixture
async def household(hass: HomeAssistant) -> MockConfigEntry:
    """An empty Local Calendar in Zurich."""
    await hass.config.async_set_time_zone(TZ)
    Path(hass.config.path(".storage")).mkdir(parents=True, exist_ok=True)
    local =MockConfigEntry(
        domain="local_calendar",
        title="Household",
        data={"calendar_name": "Household", "storage_key": "household"},
    )
    local.add_to_hass(hass)
    assert await hass.config_entries.async_setup(local.entry_id)
    await hass.async_block_till_done()
    return local


async def _send(client: Any, message: dict[str, Any]) -> None:
    await client.send_json_auto_id(message)
    answer = await client.receive_json()
    assert answer["success"], answer


async def _occurrences(hass: HomeAssistant) -> list[Any]:
    entity = hass.data[DATA_COMPONENT].get_entity(ENTITY)
    zone = dt_util.get_default_time_zone()
    return await entity.async_get_events(
        hass,
        datetime.datetime(2020, 1, 1, tzinfo=zone),
        datetime.datetime(2040, 1, 1, tzinfo=zone),
    )


def _day(value: datetime.date | datetime.datetime) -> str:
    if isinstance(value, datetime.datetime):
        return dt_util.as_local(value).date().isoformat()
    return value.isoformat()


async def _split(
    hass: HomeAssistant, client: Any, item: dict[str, Any], rrule: str
) -> list[str]:
    """Create the stored series, change it from the edited one on; the days from there."""
    await _send(
        client,
        {
            "type": "calendar/event/create",
            "entity_id": ENTITY,
            "event": {
                "summary": "Front lawn",
                "dtstart": _time(item, item["series_start"]),
                "dtend": _series_end(item),
                "rrule": item["stored"],
            },
        },
    )
    before = await _occurrences(hass)
    edited = [e for e in before if e.recurrence_id == item["recurrence_id"]]
    assert len(edited) == 1, [e.recurrence_id for e in before]
    await _send(
        client,
        {
            "type": "calendar/event/update",
            "entity_id": ENTITY,
            "uid": edited[0].uid,
            "recurrence_id": item["recurrence_id"],
            "recurrence_range": "THISANDFUTURE",
            "event": {
                "summary": "Back lawn",
                "dtstart": _time(item, item["start"]),
                "dtend": _time(item, item["end"], end=True),
                "rrule": rrule,
            },
        },
    )
    after = await _occurrences(hass)
    first = item["start"][:10]
    assert [_day(e.start) for e in after if _day(e.start) < first] == [
        _day(e.start) for e in before if _day(e.start) < first
    ]
    return [_day(e.start) for e in after if _day(e.start) >= first]


@pytest.mark.parametrize("item", TABLE["cases"], ids=[c["name"] for c in TABLE["cases"]])
async def test_sent_rule_gives_n_from_here(
    hass: HomeAssistant,
    household: MockConfigEntry,
    hass_ws_client: WebSocketGenerator,
    item: dict[str, Any],
) -> None:
    """The last day the card sends gives exactly the listed occurrences."""
    client = await hass_ws_client(hass)
    assert await _split(hass, client, item, item["sent"]) == item["days"]
    assert len(item["days"]) == item["change"]["count"]


@pytest.mark.parametrize("item", TABLE["cases"], ids=[c["name"] for c in TABLE["cases"]])
async def test_count_would_be_the_total(
    hass: HomeAssistant,
    household: MockConfigEntry,
    hass_ws_client: WebSocketGenerator,
    item: dict[str, Any],
) -> None:
    """Why the card does not send COUNT: Local Calendar counts the earlier ones too."""
    client = await hass_ws_client(hass)
    count = item["change"]["count"]
    rrule = item["sent"].rsplit(";UNTIL=", 1)[0] + f";COUNT={count}"
    assert len(await _split(hass, client, item, rrule)) < count


async def test_untouched_rule_keeps_the_total(
    hass: HomeAssistant,
    household: MockConfigEntry,
    hass_ws_client: WebSocketGenerator,
) -> None:
    """The stored rule sent as it was: the series keeps its total, earlier ones included."""
    item = TABLE["untouched"]
    client = await hass_ws_client(hass)
    from_here = await _split(hass, client, item, item["stored"])
    assert len(from_here) == item["total"] - item["before"]
