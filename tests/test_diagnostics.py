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
FOREIGN_CALENDAR = "calendar.alex_private_google"
FOREIGN_NAME = "Alex private Google"
FOREIGN_UID = "alex-dentist@google.com"
NOT_SAME_UID = "alex-other-dentist@google.com"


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
        event.uid,
        Metadata(event_type="sleep", fields={"room": FIELD_VALUE}, presence="away"),
    )
    hass.states.async_set(FOREIGN_CALENDAR, "off", {"friendly_name": FOREIGN_NAME})
    await hass.services.async_call(
        "cunning_plan",
        "link_event",
        {
            "entity_id": "calendar.alex_bedroom",
            "uid": event.uid,
            "with_calendar": FOREIGN_CALENDAR,
            "with_uid": FOREIGN_UID,
        },
        blocking=True,
    )

    await hass.services.async_call(
        "cunning_plan",
        "keep_apart",
        {
            "entity_id": "calendar.alex_bedroom",
            "uid": event.uid,
            "with_calendar": FOREIGN_CALENDAR,
            "with_uid": NOT_SAME_UID,
        },
        blocking=True,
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
        "alex_private_google",
        FOREIGN_NAME,
        FOREIGN_UID,
        NOT_SAME_UID,
        "not_same",
        event.uid,
        "@",
        "21:17",
        "06:43",
        "2027",
        # When a home is empty (ADR-0003, amendment 2027-01-01).
        "presence",
        "away",
    ):
        assert private not in dumped
