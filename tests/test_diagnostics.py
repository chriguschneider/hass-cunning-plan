"""Diagnostics are downloadable and leak nothing about the household."""

from __future__ import annotations

import json
from types import MappingProxyType

from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)

PRIVATE = "Alex bedroom"


async def test_diagnostics_carry_counts_not_names(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    hass.config_entries.async_add_subentry(
        config_entry,
        ConfigSubentry(
            data=MappingProxyType({"name": PRIVATE}),
            subentry_type="calendar",
            title=PRIVATE,
            unique_id=None,
        ),
    )
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()

    result = await get_diagnostics_for_config_entry(hass, hass_client, config_entry)

    assert result["subentries"] == {"calendar": 1}
    assert PRIVATE not in json.dumps(result)
