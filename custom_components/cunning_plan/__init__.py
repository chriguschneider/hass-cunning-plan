"""The Cunning Plan integration, with its own dashboard card and page."""

from __future__ import annotations

import hashlib
import logging
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from homeassistant.components import frontend, panel_custom
from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_AUTO_DONE,
    CONF_KEY,
    CONF_PRESENCE,
    CONF_SIDEBAR,
    CONF_SIDEBAR_TITLE,
    DEFAULT_SIDEBAR,
    DOMAIN,
    SUBENTRY_EVENT_TYPE,
    VERSION,
)
from .follower import Follower
from .services import async_setup_services
from .store import remove_all_files
from .websocket_api import async_setup_websocket_api

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [Platform.CALENDAR]

CARD_FILENAME = "cunning-plan-card.js"
CARD_URL_BASE = f"/{DOMAIN}/frontend"
FRONTEND_DIR = Path(__file__).parent / "frontend"
_STATIC_PATH_REGISTERED = f"{DOMAIN}_card_static_path"
# The query of every module in frontend/, computed once per HA run like the
# static path: a panel config that changed over a reload would no longer be
# recognised as ours (_our_panel).
_CARD_QUERY = f"{DOMAIN}_card_query"

# The page in the sidebar (ADR-0010), served from the same folder as the card.
PANEL_URL_PATH = DOMAIN
PANEL_ELEMENT = "cunning-plan-panel"
PANEL_FILENAME = "cunning-plan-panel.js"
# The own symbol (#139), defined by the icon set of ICONS_FILENAME. The
# sidebar is drawn on every page before any panel module loads, so the set is
# the one module besides the card that goes through add_extra_js_url.
PANEL_ICON = f"{DOMAIN}:{DOMAIN}"
ICONS_FILENAME = "cunning-plan-icons.js"
# A key of the frontend's own panel names, so each user reads it in their
# language ("Calendar", "Kalender").
PANEL_DEFAULT_TITLE = "calendar"


@dataclass
class CunningPlanData:
    """Everything a loaded entry needs, stored on ``entry.runtime_data``."""

    # Event type subentry data by type key (ADR-0003).
    types: dict[str, Mapping[str, Any]] = field(default_factory=dict)
    follower: Follower | None = None
    # The subentries this setup was built from; a change of the options
    # alone leaves them equal and needs no reload.
    subentries: dict[str, Any] = field(default_factory=dict)
    # Set while a reload is under way or another part reloads by itself
    # (``cunning_plan/type/save``): the update listener leaves it then. Home
    # Assistant starts the listener eagerly with every single change, so a
    # message that changes several subentries would reload once per change.
    reloading: bool = False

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
    url = card_url(hass)
    entry.async_on_unload(lambda: remove_extra_js_url(hass, url))
    await _async_sync_panel(hass, entry)

    entry.runtime_data = CunningPlanData(
        types={
            sub.data[CONF_KEY]: sub.data
            for sub in entry.subentries.values()
            if sub.subentry_type == SUBENTRY_EVENT_TYPE and CONF_KEY in sub.data
        },
        subentries=_subentries_snapshot(entry),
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
    """Unload a config entry.

    Every changed type reloads the entry, and a moment without the panel sends
    an open page away for good (docs/upstream.md). So the panel stays, unless
    the entry is being disabled (``disabled_by`` is already set then).
    """
    if (follower := entry.runtime_data.follower) is not None:
        follower.async_stop()
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if entry.disabled_by is not None:
        _async_remove_panel(hass)
    return unloaded


async def async_remove_entry(
    hass: HomeAssistant, entry: CunningPlanConfigEntry
) -> None:
    """Delete the calendar files once the whole integration is removed.

    Removing a single calendar subentry keeps its file (ADR-0002).
    """
    _async_remove_panel(hass)
    await hass.async_add_executor_job(remove_all_files, hass)


def frontend_hash(folder: Path) -> str:
    """A short hash of all files the browser loads from ``folder``.

    Names and contents of the modules and the icon, so a change of any of them
    gives a new one. Reads the disk, so not on the loop.
    """
    digest = hashlib.sha256()
    for path in sorted(folder.iterdir()):
        if path.suffix in (".js", ".svg"):
            content = hashlib.sha256(path.read_bytes()).hexdigest()
            digest.update(f"{path.name}:{content}\n".encode())
    return digest.hexdigest()[:16]


def card_query(digest: str) -> str:
    """The query of the URLs of the card, the page and the symbol.

    The files are read from disk on every request and served without cache
    headers, so browsers may keep an old copy. ``v`` and ``h`` make them fetch
    it again after an update, also when a file changed and the version not.
    The modules import each other beside themselves with their own query.
    """
    return f"?v={VERSION}&h={digest}"


@callback
def card_url(hass: HomeAssistant) -> str:
    """The card's URL for this HA run, once ``_async_register_card`` ran."""
    return f"{CARD_URL_BASE}/{CARD_FILENAME}{hass.data[_CARD_QUERY]}"


@callback
def panel_module_url(hass: HomeAssistant) -> str:
    """The page's module URL, with the card's query.

    The page imports the card beside itself with its own query, so both must
    match or the browser loads the card a second time, perhaps an old copy.
    """
    return f"{CARD_URL_BASE}/{PANEL_FILENAME}{hass.data[_CARD_QUERY]}"


@callback
def icons_url(hass: HomeAssistant) -> str:
    """The URL of the icon set of the sidebar entry, with the card's query."""
    return f"{CARD_URL_BASE}/{ICONS_FILENAME}{hass.data[_CARD_QUERY]}"


async def _async_register_card(hass: HomeAssistant) -> None:
    """Serve frontend/ and load the card on every dashboard.

    HA cannot unregister a static path and registering one twice raises, so
    the path is added once per HA run. The module URL is added on every setup
    and removed on every unload, so a reload neither loses nor doubles it.
    """
    if _CARD_QUERY not in hass.data:
        digest = await hass.async_add_executor_job(frontend_hash, FRONTEND_DIR)
        hass.data[_CARD_QUERY] = card_query(digest)
    if not hass.data.get(_STATIC_PATH_REGISTERED):
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    CARD_URL_BASE,
                    str(FRONTEND_DIR),
                    cache_headers=False,
                )
            ]
        )
        hass.data[_STATIC_PATH_REGISTERED] = True
    add_extra_js_url(hass, card_url(hass))


async def _async_update_listener(
    hass: HomeAssistant, entry: CunningPlanConfigEntry
) -> None:
    """Reload the entry so changed types and calendars take effect.

    A change of the options alone applies at once, without a reload. Several
    changes in a row reload the entry once.
    """
    data: CunningPlanData | None = getattr(entry, "runtime_data", None)
    if data is None or data.reloading:
        return
    if _subentries_snapshot(entry) == data.subentries:
        await _async_sync_panel(hass, entry)
        return
    data.reloading = True
    await hass.config_entries.async_reload(entry.entry_id)


def _subentries_snapshot(entry: ConfigEntry) -> dict[str, Any]:
    """What of the subentries a setup depends on, comparable by value."""
    return {
        sub_id: (sub.subentry_type, sub.title, sub.unique_id, dict(sub.data))
        for sub_id, sub in entry.subentries.items()
    }


def panel_title(options: Mapping[str, Any]) -> str:
    """The name in the sidebar: the one typed in, or the translated default."""
    title = options.get(CONF_SIDEBAR_TITLE)
    if isinstance(title, str) and title.strip():
        return title.strip()
    return PANEL_DEFAULT_TITLE


@callback
def panel_config(hass: HomeAssistant) -> dict[str, Any]:
    """The panel's config, exactly as ``panel_custom`` builds it.

    Nothing in it changes in use: another config builds an open page anew
    (docs/upstream.md).
    """
    return {
        "_panel_custom": {
            "name": PANEL_ELEMENT,
            "embed_iframe": False,
            "trust_external": False,
            # Home Assistant keeps the edges of a phone free around the page.
            "handle_safe_area": False,
            "module_url": panel_module_url(hass),
        }
    }


@callback
def _our_panel(hass: HomeAssistant) -> frontend.Panel | None:
    """The panel at our address, or None; a panel someone else put there is not ours."""
    if _CARD_QUERY not in hass.data:
        # No setup ran in this HA run, so nothing of ours was added.
        return None
    panel = hass.data.get(frontend.DATA_PANELS, {}).get(PANEL_URL_PATH)
    if panel is None or panel.config != panel_config(hass):
        return None
    return panel


async def _async_sync_panel(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Show, rename or remove the page in the sidebar as the options say.

    A new name never removes and adds the panel: an open page would go to the
    default dashboard. With the update it keeps its address, but the frontend
    builds it anew (docs/upstream.md).
    A name an administrator set with ``frontend/update_panel`` is kept apart
    by the frontend and keeps winning.
    """
    if not entry.options.get(CONF_SIDEBAR, DEFAULT_SIDEBAR):
        _async_remove_panel(hass)
        return
    title = panel_title(entry.options)
    if (panel := _our_panel(hass)) is not None:
        # Kept over a reload with the panel; only added when it is missing.
        _async_add_icons(hass)
        if panel.sidebar_title != title:
            # panel_custom has no update.
            frontend.async_register_built_in_panel(
                hass,
                component_name="custom",
                sidebar_title=title,
                sidebar_icon=PANEL_ICON,
                frontend_url_path=PANEL_URL_PATH,
                config=panel_config(hass),
                require_admin=False,
                update=True,
            )
        return
    if frontend.async_panel_exists(hass, PANEL_URL_PATH):
        _LOGGER.warning(
            "Another panel is registered at /%s; the calendar page is not added",
            PANEL_URL_PATH,
        )
        _async_remove_icons(hass)
        return
    # Before the panel, so an open frontend has the set when it draws the
    # entry; the module redraws the entry when it comes later all the same.
    _async_add_icons(hass)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title=title,
        sidebar_icon=PANEL_ICON,
        module_url=panel_module_url(hass),
        embed_iframe=False,
        require_admin=False,
        handle_safe_area=False,
    )


@callback
def _async_remove_panel(hass: HomeAssistant) -> None:
    """Take the page and its symbol out of the sidebar, if it is ours and there."""
    if _our_panel(hass) is not None:
        frontend.async_remove_panel(hass, PANEL_URL_PATH)
    _async_remove_icons(hass)


@callback
def _async_add_icons(hass: HomeAssistant) -> None:
    """Load the icon set of the sidebar entry on every page, once."""
    # Adding it again would tell every open frontend to load it again.
    url = icons_url(hass)
    if url not in hass.data[frontend.DATA_EXTRA_MODULE_URL].urls:
        add_extra_js_url(hass, url)


@callback
def _async_remove_icons(hass: HomeAssistant) -> None:
    if _CARD_QUERY not in hass.data:
        return  # Never set up in this run, so never added.
    url = icons_url(hass)
    if url in hass.data[frontend.DATA_EXTRA_MODULE_URL].urls:
        remove_extra_js_url(hass, url)
