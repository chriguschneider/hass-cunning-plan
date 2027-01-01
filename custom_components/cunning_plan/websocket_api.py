"""Websocket commands for the card and the page (ADR-0006, ADR-0010).

``cunning_plan/config`` reads types, calendars and the page's settings;
``cunning_plan/settings/save`` writes the settings, for those who may.
"""

from __future__ import annotations

from collections.abc import Mapping
from functools import partial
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
    CONF_CALENDARS,
    CONF_COLOR,
    CONF_DAILY_ROUTINE,
    CONF_FIELDS,
    CONF_FIRST_TAB,
    CONF_ICON,
    CONF_ID,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_OPTIONS,
    CONF_PERSON,
    CONF_PRESENCE,
    CONF_SETTINGS_ACCESS,
    CONF_SHOWN,
    CONF_SIDEBAR_TITLE,
    DATA_ENTITIES,
    DOMAIN,
    FIRST_TABS,
    SETTINGS_ACCESS,
    SETTINGS_ACCESS_EVERYONE,
)

WS_CONFIG = f"{DOMAIN}/config"
WS_SETTINGS_SAVE = f"{DOMAIN}/settings/save"
WS_SETTINGS_CALENDARS = f"{DOMAIN}/settings/calendars"

_LOOKS = (CONF_PERSON, CONF_COLOR, CONF_ICON, CONF_NAME)


@callback
def async_setup_websocket_api(hass: HomeAssistant) -> None:
    """Register the commands; called once per HA run from ``async_setup``."""
    websocket_api.async_register_command(hass, ws_config)
    websocket_api.async_register_command(hass, ws_settings_save)
    websocket_api.async_register_command(hass, ws_settings_calendars)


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
        result["foreign"] = _foreign(hass, loaded, connection.user)
        result["order"] = _order(hass, loaded, connection.user)
    connection.send_result(msg["id"], result)


def _stored_calendars(entry: ConfigEntry) -> list[dict[str, Any]]:
    """The stored list, without rows that are not objects with a string id."""
    stored = entry.options.get(CONF_CALENDARS)
    if not isinstance(stored, list):
        return []
    return [
        row
        for row in stored
        if isinstance(row, dict) and isinstance(row.get(CONF_ID), str)
    ]


def _entity_id_of(hass: HomeAssistant, stored_id: str) -> str | None:
    """The entity id a stored id stands for; None if nothing has it any more."""
    registry = er.async_get(hass)
    if (reg := registry.async_get(stored_id)) is not None:
        return reg.entity_id
    # No registry entry: the id is the entity id itself.
    if "." in stored_id and hass.states.get(stored_id) is not None:
        return stored_id
    return None


def _id_for(hass: HomeAssistant, entity_id: str) -> str:
    """The id to store: the registry id, else the entity id."""
    reg = er.async_get(hass).async_get(entity_id)
    return reg.id if reg is not None else entity_id


def _is_hidden(hass: HomeAssistant, entity_id: str) -> bool:
    reg = er.async_get(hass).async_get(entity_id)
    return reg is not None and reg.hidden_by is not None


def _looks_by_entity(
    hass: HomeAssistant, entry: ConfigEntry
) -> dict[str, dict[str, Any]]:
    """Stored rows by the entity id they stand for now."""
    rows: dict[str, dict[str, Any]] = {}
    for row in _stored_calendars(entry):
        if (entity_id := _entity_id_of(hass, row[CONF_ID])) is not None:
            rows.setdefault(entity_id, row)
    return rows


def _foreign_ids(hass: HomeAssistant, user: User) -> list[str]:
    """Other calendars the user may read, not hidden, by entity id."""
    own = hass.data.get(DATA_ENTITIES, {})
    return sorted(
        entity_id
        for entity_id in hass.states.async_entity_ids(Platform.CALENDAR)
        if entity_id not in own
        and not _is_hidden(hass, entity_id)
        and user.permissions.check_entity(entity_id, POLICY_READ)
    )


def _foreign(
    hass: HomeAssistant, entry: ConfigEntry, user: User
) -> dict[str, dict[str, Any]]:
    """Every other calendar the user may read, with the looks stored for it."""
    rows = _looks_by_entity(hass, entry)
    registry = er.async_get(hass)
    result: dict[str, dict[str, Any]] = {}
    for entity_id in _foreign_ids(hass, user):
        row = rows.get(entity_id, {})
        reg = registry.async_get(entity_id)
        state = hass.states.get(entity_id)
        fallback = (
            ((reg.options or {}).get(Platform.CALENDAR) or {}).get("color")
            if reg
            else None
        )
        result[entity_id] = {
            "name": row.get(CONF_NAME)
            or (state.name if state is not None else entity_id),
            "person": row.get(CONF_PERSON),
            "color": row.get(CONF_COLOR) or fallback,
            "icon": row.get(CONF_ICON),
            "control": user.permissions.check_entity(entity_id, POLICY_CONTROL),
        }
    return result


def _order(hass: HomeAssistant, entry: ConfigEntry, user: User) -> list[str]:
    """Entity ids to show on the page: the listed ones, then the new ones by name."""
    own = hass.data.get(DATA_ENTITIES, {})
    names: dict[str, str] = {
        entity_id: entity.name or entity_id for entity_id, entity in own.items()
    }
    foreign = _foreign(hass, entry, user)
    names.update({entity_id: data["name"] for entity_id, data in foreign.items()})
    readable = {
        entity_id
        for entity_id in names
        if user.permissions.check_entity(entity_id, POLICY_READ)
    }
    order: list[str] = []
    listed: set[str] = set()
    for row in _stored_calendars(entry):
        entity_id = _entity_id_of(hass, row[CONF_ID])
        if entity_id is None or entity_id in listed:
            continue
        listed.add(entity_id)
        if entity_id in readable and row.get(CONF_SHOWN, True) is not False:
            order.append(entity_id)
    rest = sorted(readable - listed, key=lambda e: (names[e].casefold(), e))
    return order + rest


def _refuse(
    connection: websocket_api.ActiveConnection, msg_id: int, entity_id: str, text: str
) -> None:
    connection.send_error(
        msg_id, websocket_api.ERR_INVALID_FORMAT, f"{text}: {entity_id}"
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SETTINGS_CALENDARS,
        vol.Required("calendars"): [
            vol.Schema(
                {
                    vol.Required("entity_id"): str,
                    vol.Required(CONF_SHOWN): bool,
                    vol.Optional(CONF_PERSON): vol.Any(None, str),
                    vol.Optional(CONF_COLOR): vol.Any(
                        None, vol.All(str, vol.Match(r"^#[0-9a-fA-F]{6}$"))
                    ),
                    vol.Optional(CONF_ICON): vol.Any(None, str),
                    vol.Optional(CONF_NAME): vol.Any(None, str),
                }
            )
        ],
    }
)
@callback
def ws_settings_calendars(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Store the order and looks of all calendars, as a whole or not at all."""
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return
    user = connection.user
    if not may_edit_settings(hass, entry, user):
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return

    own = hass.data.get(DATA_ENTITIES, {})
    registry = er.async_get(hass)
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in msg["calendars"]:
        entity_id = item["entity_id"]

        refuse = partial(_refuse, connection, msg["id"], entity_id)

        if entity_id.split(".", 1)[0] != Platform.CALENDAR:
            refuse("Not a calendar")
            return
        known = (
            hass.states.get(entity_id) is not None
            or registry.async_get(entity_id) is not None
        )
        if not known or not user.permissions.check_entity(entity_id, POLICY_READ):
            refuse("Unknown calendar")
            return
        if entity_id in seen:
            refuse("Listed twice")
            return
        seen.add(entity_id)
        row: dict[str, Any] = {
            CONF_ID: _id_for(hass, entity_id),
            CONF_SHOWN: item[CONF_SHOWN],
        }
        for key in _LOOKS:
            value = item.get(key)
            if isinstance(value, str):
                value = value.strip()
            if not value:
                continue
            if entity_id in own:
                refuse("Looks are set in the calendar's own settings")
                return
            if key == CONF_PERSON and value.split(".", 1)[0] != "person":
                refuse(f"Not a person ({value})")
                return
            row[key] = value.lower() if key == CONF_COLOR else value
        rows.append(row)

    # What this user cannot read, or that is gone, is not theirs to drop.
    kept_from = _stored_calendars(entry)
    submitted = {row[CONF_ID] for row in rows}
    for old in kept_from:
        if old[CONF_ID] in submitted:
            continue
        entity_id = _entity_id_of(hass, old[CONF_ID])
        if entity_id is None or not user.permissions.check_entity(
            entity_id, POLICY_READ
        ):
            rows.append(old)
    options = dict(entry.options)
    options[CONF_CALENDARS] = rows
    hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(
        msg["id"],
        {
            "foreign": _foreign(hass, entry, user),
            "order": _order(hass, entry, user),
        },
    )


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
