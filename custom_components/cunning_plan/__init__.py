"""The Cunning Plan integration, with its own dashboard card."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_AUTO_DONE,
    CONF_KEY,
    CONF_PRESENCE,
    DOMAIN,
    SUBENTRY_EVENT_TYPE,
    VERSION,
)
from .follower import Follower
from .services import async_setup_services
from .store import remove_all_files
from .websocket_api import async_setup_websocket_api

PLATFORMS: list[Platform] = [Platform.CALENDAR]

CARD_FILENAME = "cunning-plan-card.js"
CARD_URL_BASE = f"/{DOMAIN}/frontend"
# The file is read from disk on every request; ?v= makes browsers fetch it
# again after an update instead of running a cached old card.
CARD_URL = f"{CARD_URL_BASE}/{CARD_FILENAME}?v={VERSION}"
_STATIC_PATH_REGISTERED = f"{DOMAIN}_card_static_path"


@dataclass
class CunningPlanData:
    """Everything a loaded entry needs, stored on ``entry.runtime_data``."""

    # Event type subentry data by type key (ADR-0003).
    types: dict[str, Mapping[str, Any]] = field(default_factory=dict)
    follower: Follower | None = None

    @property
    def auto_done_types(self) -> frozenset[str]:
        """Keys of the types whose planned events read as done once over."""
        return frozenset(
            key for key, data in self.types.items() if data.get(CONF_AUTO_DONE)
        )

    @property
    def type_presence(self) -> dict[str, str]:
        """Presence by type key, for the types that have one."""
        return {
            key: data[CONF_PRESENCE]
            for key, data in self.types.items()
            if data.get(CONF_PRESENCE)
        }


type CunningPlanConfigEntry = ConfigEntry[CunningPlanData]


CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the actions and the card's websocket command.

    The actions answer with an error while no entry is loaded.
    """
    async_setup_services(hass)
    async_setup_websocket_api(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: CunningPlanConfigEntry) -> bool:
    """Set up Cunning Plan from a config entry."""
    await _async_register_card(hass)
    entry.async_on_unload(lambda: remove_extra_js_url(hass, CARD_URL))

    entry.runtime_data = CunningPlanData(
        types={
            sub.data[CONF_KEY]: sub.data
            for sub in entry.subentries.values()
            if sub.subentry_type == SUBENTRY_EVENT_TYPE and CONF_KEY in sub.data
        }
    )

    # Event types and calendars are config subentries (ADR-0003); adding,
    # changing or removing one calls this listener too.
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # Linked events follow their foreign calendar (ADR-0008); started once
    # our calendars exist, stopped before they go.
    follower = entry.runtime_data.follower = Follower(hass, entry)
    follower.async_start()
    entry.async_on_unload(follower.async_stop)
    return True


async def async_unload_entry(
    hass: HomeAssistant, entry: CunningPlanConfigEntry
) -> bool:
    """Unload a config entry."""
    if (follower := entry.runtime_data.follower) is not None:
        follower.async_stop()
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_remove_entry(
    hass: HomeAssistant, entry: CunningPlanConfigEntry
) -> None:
    """Delete the calendar files once the whole integration is removed.

    Removing a single calendar subentry keeps its file (ADR-0002).
    """
    await hass.async_add_executor_job(remove_all_files, hass)


async def _async_register_card(hass: HomeAssistant) -> None:
    """Serve frontend/ and load the card on every dashboard.

    HA cannot unregister a static path and registering one twice raises, so
    the path is added once per HA run. The module URL is added on every setup
    and removed on every unload, so a reload neither loses nor doubles it.
    """
    if not hass.data.get(_STATIC_PATH_REGISTERED):
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    CARD_URL_BASE,
                    str(Path(__file__).parent / "frontend"),
                    cache_headers=False,
                )
            ]
        )
        hass.data[_STATIC_PATH_REGISTERED] = True
    add_extra_js_url(hass, CARD_URL)


async def _async_update_listener(
    hass: HomeAssistant, entry: CunningPlanConfigEntry
) -> None:
    """Reload the entry so changed types and calendars take effect."""
    await hass.config_entries.async_reload(entry.entry_id)
