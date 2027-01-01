"""Read-only websocket command for the card: types and calendars (ADR-0006)."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import (
    CONF_AUTO_DONE,
    CONF_COLOR,
    CONF_DAILY_ROUTINE,
    CONF_FIELDS,
    CONF_ICON,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_OPTIONS,
    CONF_PRESENCE,
    DATA_ENTITIES,
    DOMAIN,
)

WS_CONFIG = f"{DOMAIN}/config"


@callback
def async_setup_websocket_api(hass: HomeAssistant) -> None:
    """Register the commands; called once per HA run from ``async_setup``."""
    websocket_api.async_register_command(hass, ws_config)


@websocket_api.websocket_command({vol.Required("type"): WS_CONFIG})
@callback
def ws_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the event types and the calendars the user may read."""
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
    connection.send_result(msg["id"], result)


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
