"""Websocket commands for the card and the page (ADR-0006, ADR-0010).

``cunning_plan/config`` reads types, calendars and the page's settings;
``cunning_plan/settings/save`` writes the settings, for those who may.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import voluptuous as vol
from homeassistant.auth.models import User
from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er

from .const import (
    CONF_AUTO_DONE,
    CONF_COLOR,
    CONF_DAILY_ROUTINE,
    CONF_FIELDS,
    CONF_FIRST_TAB,
    CONF_ICON,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_OPTIONS,
    CONF_PRESENCE,
    CONF_SETTINGS_ACCESS,
    CONF_SIDEBAR_TITLE,
    DATA_ENTITIES,
    DOMAIN,
    FIRST_TABS,
    SETTINGS_ACCESS,
    SETTINGS_ACCESS_EVERYONE,
)

WS_CONFIG = f"{DOMAIN}/config"
WS_SETTINGS_SAVE = f"{DOMAIN}/settings/save"


@callback
def async_setup_websocket_api(hass: HomeAssistant) -> None:
    """Register the commands; called once per HA run from ``async_setup``."""
    websocket_api.async_register_command(hass, ws_config)
    websocket_api.async_register_command(hass, ws_settings_save)


def _choice(options: Mapping[str, Any], key: str, allowed: list[str]) -> str:
    """A stored choice, or the first allowed one if missing or unknown."""
    value = options.get(key)
    return value if value in allowed else allowed[0]


def _sidebar_title(options: Mapping[str, Any]) -> str:
    """The stored name of the page; empty means the translated "Calendar"."""
    title = options.get(CONF_SIDEBAR_TITLE)
    return title.strip() if isinstance(title, str) else ""


@callback
def may_edit_settings(hass: HomeAssistant, entry: ConfigEntry, user: User) -> bool:
    """Whether ``user`` may change the page's settings (ADR-0010).

    Every command that writes settings asks this; hiding the tab in the page
    is only convenience. It reads the options each time, so a switch back to
    ``admin`` applies to the very next message.
    """
    if user.is_admin:
        return True
    if (
        _choice(entry.options, CONF_SETTINGS_ACCESS, SETTINGS_ACCESS)
        != SETTINGS_ACCESS_EVERYONE
    ):
        return False
    # "Everyone" is everyone who may change at least one of our calendars.
    return any(
        user.permissions.check_entity(reg.entity_id, POLICY_CONTROL)
        for reg in er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
        if reg.domain == Platform.CALENDAR
    )


def _settings(hass: HomeAssistant, entry: ConfigEntry, user: User) -> dict[str, Any]:
    """The page's settings and what this user may do with them."""
    options = entry.options
    return {
        CONF_FIRST_TAB: _choice(options, CONF_FIRST_TAB, FIRST_TABS),
        CONF_SETTINGS_ACCESS: _choice(options, CONF_SETTINGS_ACCESS, SETTINGS_ACCESS),
        CONF_SIDEBAR_TITLE: _sidebar_title(options),
        "can_edit": may_edit_settings(hass, entry, user),
        # Who may change settings is itself for administrators only.
        "can_edit_access": user.is_admin,
    }


def _loaded_entry(hass: HomeAssistant) -> ConfigEntry | None:
    """The one loaded entry (``single_config_entry``), or None."""
    return next(iter(hass.config_entries.async_loaded_entries(DOMAIN)), None)


@websocket_api.websocket_command({vol.Required("type"): WS_CONFIG})
@callback
def ws_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the event types, the calendars the user may read and the settings."""
    types: dict[str, dict[str, Any]] = {}
    entry_id: str | None = None
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        entry_id = entry.entry_id
        for key, data in entry.runtime_data.types.items():
            types[key] = _type_config(key, data)

    permissions = connection.user.permissions
    calendars: dict[str, dict[str, Any]] = {}
    for entity_id, entity in sorted(hass.data.get(DATA_ENTITIES, {}).items()):
        if not permissions.check_entity(entity_id, POLICY_READ):
            continue
        calendars[entity_id] = {
            "name": entity.name,
            "types": entity.allowed_types,
            "default_type": entity.default_type,
            "person": entity.person,
            "color": entity.color,
            "icon": entity.icon_name,
            # The card offers no buttons to users who may only read.
            "control": permissions.check_entity(entity_id, POLICY_CONTROL),
        }

    result: dict[str, Any] = {"types": types, "calendars": calendars}
    # The subentry flow the card starts for "New type" is admin-only in Home
    # Assistant (docs/upstream.md); others do not get the id at all.
    if entry_id and connection.user.is_admin:
        result["entry_id"] = entry_id
    if (loaded := _loaded_entry(hass)) is not None:
        result["settings"] = _settings(hass, loaded, connection.user)
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SETTINGS_SAVE,
        vol.Optional(CONF_FIRST_TAB): vol.In(FIRST_TABS),
        vol.Optional(CONF_SETTINGS_ACCESS): vol.In(SETTINGS_ACCESS),
        vol.Optional(CONF_SIDEBAR_TITLE): str,
    }
)
@callback
def ws_settings_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Store the page's settings and answer with them.

    A message is stored whole or not at all: one part the user may not change
    refuses all of it. Options alone do not reload the entry; the update
    listener renames the panel in place.
    """
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return
    user = connection.user
    if not may_edit_settings(hass, entry, user) or (
        CONF_SETTINGS_ACCESS in msg and not user.is_admin
    ):
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return
    options = dict(entry.options)
    for key in (CONF_FIRST_TAB, CONF_SETTINGS_ACCESS):
        if key in msg:
            options[key] = msg[key]
    if CONF_SIDEBAR_TITLE in msg:
        options[CONF_SIDEBAR_TITLE] = msg[CONF_SIDEBAR_TITLE].strip()
    hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(msg["id"], _settings(hass, entry, user))


def _type_config(key: str, data: Any) -> dict[str, Any]:
    """One event type as the card needs it, with defaults filled in."""
    return {
        "key": key,
        "name": data.get(CONF_NAME) or key,
        "icon": data.get(CONF_ICON),
        "color": data.get(CONF_COLOR),
        "auto_done": bool(data.get(CONF_AUTO_DONE)),
        "daily_routine": bool(data.get(CONF_DAILY_ROUTINE)),
        "presence": data.get(CONF_PRESENCE),
        "fields": [
            {
                "key": row.get(CONF_KEY),
                "name": row.get(CONF_NAME) or row.get(CONF_KEY),
                "kind": row.get(CONF_KIND),
                "options": list(row.get(CONF_OPTIONS) or []),
            }
            for row in data.get(CONF_FIELDS) or []
        ],
    }
