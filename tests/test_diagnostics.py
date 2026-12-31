"""Diagnostics are downloadable and leak nothing about the household."""

from __future__ import annotations

import datetime
import json
from types import MappingProxyType

from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)

from custom_components.cunning_plan.model import Metadata

PRIVATE = "Alex bedroom"
EVENT_TEXT = "Alex sleeps over at Sam's"
FIELD_VALUE = "Front lawn tent"


async def test_diagnostics_carry_counts_not_names(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    hass.config_entries.async_add_subentry(
        config_entry,
        ConfigSubentry(
            data=MappingProxyType(
                {
                    "name": PRIVATE,
                    "person": "person.private_alex",
                    "color": "#12ab34",
                }
            ),
            subentry_type="calendar",
            title=PRIVATE,
            unique_id=None,
        ),
    )
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()

    entity = hass.data[DATA_COMPONENT].get_entity("calendar.alex_bedroom")
    await entity.async_create_event(
        summary=EVENT_TEXT,
        description=EVENT_TEXT,
        dtstart=datetime.datetime(2027, 1, 11, 21, 17),
        dtend=datetime.datetime(2027, 1, 12, 6, 43),
    )
    [event] = await entity.async_get_events(
        hass,
        dt_util.as_local(datetime.datetime(2027, 1, 11)),
        dt_util.as_local(datetime.datetime(2027, 1, 13)),
    )
    await entity.async_set_metadata(
        event.uid, Metadata(event_type="sleep", fields={"room": FIELD_VALUE})
    )

    result = await get_diagnostics_for_config_entry(hass, hass_client, config_entry)

    assert result["subentries"] == {"calendar": 1}
    dumped = json.dumps(result)
    for private in (
        PRIVATE,
        "person.private_alex",
        "12ab34",
        EVENT_TEXT,
        FIELD_VALUE,
        "21:17",
        "06:43",
        "2027",
    ):
        assert private not in dumped
