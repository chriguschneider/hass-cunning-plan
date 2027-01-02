"""Websocket commands for the card and the page (ADR-0006, ADR-0010).

``cunning_plan/config`` reads types, calendars and the page's settings;
``cunning_plan/settings/save`` writes the settings and
``cunning_plan/type/save`` an event type and ``cunning_plan/calendar/save``
one of our calendars, for those who may.
"""

from __future__ import annotations

from collections.abc import Mapping
from functools import partial
from types import MappingProxyType
from typing import Any

import voluptuous as vol
from homeassistant.auth.models import User
from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry, ConfigSubentry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er

from .const import (
    CONF_AUTO_DONE,
    CONF_CALENDARS,
    CONF_COLOR,
    CONF_DAILY_ROUTINE,
    CONF_DEFAULT_TYPE,
    CONF_FIELDS,
    CONF_FIRST_TAB,
    CONF_HIDDEN_USERS,
    CONF_ICON,
    CONF_ID,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_NO_HUMOR,
    CONF_OPTIONS,
    CONF_PERSON,
    CONF_PRESENCE,
    CONF_REPLACE_CALENDAR,
    CONF_SETTINGS_ACCESS,
    CONF_SETUP_DONE,
    CONF_SETUP_LEFT_OUT,
    CONF_SETUP_STEP,
    CONF_SHOWN,
    CONF_SIDEBAR,
    CONF_SIDEBAR_TITLE,
    CONF_TYPES,
    DATA_ENTITIES,
    DEFAULT_REPLACE_CALENDAR,
    DEFAULT_SIDEBAR,
    DOMAIN,
    FIELD_KINDS,
    FIRST_TABS,
    SETTINGS_ACCESS,
    SETTINGS_ACCESS_EVERYONE,
    SETUP_LEFT_OUT_STEPS,
    SETUP_STEPS,
    SUBENTRY_CALENDAR,
    SUBENTRY_EVENT_TYPE,
)
from .definitions import (
    ERROR_FIELD_KEY_CHANGED,
    calendar_data,
    clean_allowed_types,
    event_type_data,
    field_key_changed,
    unique_key,
    without_type,
)
from .model import TYPE_PRESENCE_VALUES
from .viewers import (
    DATA_VIEWERS,
    async_sync_quietly,
    hidden_users,
    listed_users,
    may_see_page,
)

WS_CONFIG = f"{DOMAIN}/config"
WS_VIEWERS = f"{DOMAIN}/viewers"
WS_VIEWERS_SAVE = f"{DOMAIN}/viewers/save"
WS_ENTRY = f"{DOMAIN}/entry"
WS_SETTINGS_SAVE = f"{DOMAIN}/settings/save"
WS_SETTINGS_CALENDARS = f"{DOMAIN}/settings/calendars"
WS_TYPE_SAVE = f"{DOMAIN}/type/save"
WS_CALENDAR_SAVE = f"{DOMAIN}/calendar/save"
WS_TYPE_DELETE = f"{DOMAIN}/type/delete"
WS_CALENDAR_DELETE = f"{DOMAIN}/calendar/delete"
WS_SETUP_SAVE = f"{DOMAIN}/setup/save"
WS_SETUP_CREATE = f"{DOMAIN}/setup/create"

# Error codes of cunning_plan/type/save, next to the dialogs' error keys.
ERR_UNKNOWN_TYPE = "unknown_type"
ERR_UNKNOWN_CALENDAR = "unknown_calendar"
ERR_UNKNOWN_PERSON = "unknown_person"

_COLOR = vol.All(str, vol.Match(r"^#[0-9a-fA-F]{6}$"))

_FIELD_ROW = vol.Schema(
    {
        # Empty on a new row: the key is generated from the name.
        vol.Optional(CONF_KEY): vol.Any(None, str),
        vol.Required(CONF_NAME): str,
        vol.Required(CONF_KIND): vol.In(FIELD_KINDS),
        vol.Optional(CONF_OPTIONS): [str],
    }
)

_LOOKS = (CONF_PERSON, CONF_COLOR, CONF_ICON, CONF_NAME)

# Settings only an administrator may send, whatever settings_access says:
# who may change settings, and the sidebar and /calendar of every user (#194).
_ADMIN_ONLY_SETTINGS = (CONF_SETTINGS_ACCESS, CONF_SIDEBAR, CONF_REPLACE_CALENDAR)

# What the card's "New type" sends to cunning_plan/type/save; a user who may
# not see the page keeps exactly this (#204).
_CARD_TYPE_SAVE = frozenset(
    {"type", "id", CONF_NAME, CONF_ICON, CONF_COLOR, "allow_in"}
)


@callback
def async_setup_websocket_api(hass: HomeAssistant) -> None:
    """Register the commands; called once per HA run from ``async_setup``."""
    websocket_api.async_register_command(hass, ws_config)
    websocket_api.async_register_command(hass, ws_settings_save)
    websocket_api.async_register_command(hass, ws_settings_calendars)
    websocket_api.async_register_command(hass, ws_type_save)
    websocket_api.async_register_command(hass, ws_calendar_save)
    websocket_api.async_register_command(hass, ws_setup_save)
    websocket_api.async_register_command(hass, ws_setup_create)
    websocket_api.async_register_command(hass, ws_type_delete)
    websocket_api.async_register_command(hass, ws_calendar_delete)
    websocket_api.async_register_command(hass, ws_viewers)
    websocket_api.async_register_command(hass, ws_viewers_save)
    websocket_api.async_register_command(hass, ws_entry)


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
    """The page's settings and what this user may do with them.

    A user who may not see the page learns nothing of it, only what the card
    on a dashboard needs (#204).
    """
    if not may_see_page(entry, user):
        return {
            "page": False,
            "can_edit": may_edit_settings(hass, entry, user),
            "can_edit_access": False,
        }
    options = entry.options
    return {
        "page": True,
        CONF_FIRST_TAB: _choice(options, CONF_FIRST_TAB, FIRST_TABS),
        CONF_SETTINGS_ACCESS: _choice(options, CONF_SETTINGS_ACCESS, SETTINGS_ACCESS),
        CONF_SIDEBAR_TITLE: _sidebar_title(options),
        CONF_NO_HUMOR: options.get(CONF_NO_HUMOR) is True,
        CONF_SIDEBAR: bool(options.get(CONF_SIDEBAR, DEFAULT_SIDEBAR)),
        CONF_REPLACE_CALENDAR: bool(
            options.get(CONF_REPLACE_CALENDAR, DEFAULT_REPLACE_CALENDAR)
        ),
        "setup": _setup_state(options),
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
        stored = entity.allowed_types
        calendars[entity_id] = {
            "name": entity.name,
            # Deleted types are not given out. An empty list with "limited"
            # means no type is allowed, not every type.
            "types": [key for key in stored if key in types],
            "limited": bool(stored),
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
        # Only the page reads the order.
        if may_see_page(loaded, connection.user):
            result["order"] = _order(hass, loaded, connection.user)
    connection.send_result(msg["id"], result)


def _not_for_this_user(
    entry: ConfigEntry, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> bool:
    """Refuse a command only the page sends to a user who may not see it."""
    if may_see_page(entry, connection.user):
        return False
    connection.send_error(
        msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
    )
    return True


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


def _keep_places(
    hass: HomeAssistant,
    entry: ConfigEntry,
    user: User,
    rows: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """The submitted rows, by entity id, with hidden calendars in their old place.

    A page only orders the calendars it shows and sends a hidden or newly shown
    one at the end. Whoever is or was hidden goes back behind the calendar it
    followed; the others keep the submitted order.
    """
    previous: dict[str, bool] = {}
    for old in _stored_calendars(entry):
        if (entity_id := _entity_id_of(hass, old[CONF_ID])) is not None:
            previous.setdefault(entity_id, old.get(CONF_SHOWN, True) is not False)
    # Calendars not stored yet stand behind the stored ones, by name.
    for entity_id in _order(hass, entry, user):
        previous.setdefault(entity_id, True)
    anchored = {
        entity_id
        for entity_id, row in rows.items()
        if entity_id in previous and not (previous[entity_id] and row[CONF_SHOWN])
    }
    result = [entity_id for entity_id in rows if entity_id not in anchored]
    before: list[str] = []
    for entity_id in previous:
        if entity_id in anchored:
            at = next((result.index(e) + 1 for e in reversed(before) if e in result), 0)
            result.insert(at, entity_id)
        before.append(entity_id)
    return [rows[entity_id] for entity_id in result]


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
                    vol.Optional(CONF_COLOR): vol.Any(None, _COLOR),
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
    if _not_for_this_user(entry, connection, msg):
        return
    user = connection.user
    if not may_edit_settings(hass, entry, user):
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return

    own = hass.data.get(DATA_ENTITIES, {})
    registry = er.async_get(hass)
    submitted_rows: dict[str, dict[str, Any]] = {}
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
        if entity_id in submitted_rows:
            refuse("Listed twice")
            return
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
        submitted_rows[entity_id] = row

    rows = _keep_places(hass, entry, user, submitted_rows)
    # The page only sends what it shows: a calendar hidden in Home Assistant
    # or one this user cannot read keeps its row. Only a calendar that is
    # neither in the entity registry nor has a state is gone for good.
    submitted = {row[CONF_ID] for row in rows}
    for old in _stored_calendars(entry):
        if old[CONF_ID] in submitted:
            continue
        if _entity_id_of(hass, old[CONF_ID]) is not None:
            submitted.add(old[CONF_ID])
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
        vol.Optional(CONF_NO_HUMOR): bool,
        vol.Optional(CONF_SIDEBAR): bool,
        vol.Optional(CONF_REPLACE_CALENDAR): bool,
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
    if _not_for_this_user(entry, connection, msg):
        return
    user = connection.user
    if not may_edit_settings(hass, entry, user) or (
        not user.is_admin and any(key in msg for key in _ADMIN_ONLY_SETTINGS)
    ):
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return
    options = dict(entry.options)
    for key in (
        CONF_FIRST_TAB,
        CONF_SETTINGS_ACCESS,
        CONF_NO_HUMOR,
        CONF_SIDEBAR,
        CONF_REPLACE_CALENDAR,
    ):
        if key in msg:
            options[key] = msg[key]
    if CONF_SIDEBAR_TITLE in msg:
        options[CONF_SIDEBAR_TITLE] = msg[CONF_SIDEBAR_TITLE].strip()
    hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(msg["id"], _settings(hass, entry, user))


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_TYPE_SAVE,
        # Only to change a type; without it a new one is created.
        vol.Optional(CONF_KEY): str,
        vol.Optional(CONF_NAME): vol.All(str, vol.Strip, vol.Length(min=1)),
        # None clears the value: the type says nothing then.
        vol.Optional(CONF_ICON): vol.Any(None, str),
        vol.Optional(CONF_COLOR): vol.Any(None, _COLOR),
        vol.Optional(CONF_AUTO_DONE): bool,
        vol.Optional(CONF_DAILY_ROUTINE): bool,
        vol.Optional(CONF_PRESENCE): vol.Any(
            None, vol.In(sorted(TYPE_PRESENCE_VALUES))
        ),
        vol.Optional(CONF_FIELDS): [_FIELD_ROW],
        vol.Optional("allow_in"): [str],
    }
)
@callback
def ws_type_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Create or change an event type and allow it in some calendars.

    The same checks as the dialogs (``definitions.py``). Everything is checked
    before anything is stored, so a refused message stores nothing. The
    changes are made in one go without awaiting; the update listener then
    reloads the entry once, after this answer has been sent.
    """
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return
    # The card's "New type" stays for a user who may not see the page;
    # changing a type or anything more is the page's.
    if (CONF_KEY in msg or not _CARD_TYPE_SAVE.issuperset(msg)) and _not_for_this_user(
        entry, connection, msg
    ):
        return
    if not may_edit_settings(hass, entry, connection.user):
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return

    types = {
        sub.data.get(CONF_KEY): sub
        for sub in entry.subentries.values()
        if sub.subentry_type == SUBENTRY_EVENT_TYPE
    }
    subentry: ConfigSubentry | None = None
    values: dict[str, Any] = {}
    if CONF_KEY in msg:
        if (subentry := types.get(msg[CONF_KEY])) is None:
            connection.send_error(
                msg["id"], ERR_UNKNOWN_TYPE, f"Unknown type: {msg[CONF_KEY]}"
            )
            return
        # What the message leaves out stays as it is.
        values = dict(subentry.data)
        if CONF_FIELDS in msg and field_key_changed(subentry.data, msg[CONF_FIELDS]):
            connection.send_error(
                msg["id"], ERROR_FIELD_KEY_CHANGED, "A field key cannot change"
            )
            return
    elif CONF_NAME not in msg:
        connection.send_error(
            msg["id"], websocket_api.ERR_INVALID_FORMAT, "A new type needs a name"
        )
        return
    for key in (
        CONF_NAME,
        CONF_ICON,
        CONF_COLOR,
        CONF_AUTO_DONE,
        CONF_DAILY_ROUTINE,
        CONF_PRESENCE,
        CONF_FIELDS,
    ):
        if key in msg:
            values[key] = msg[key]
    data, error = event_type_data(values)
    if error:
        connection.send_error(msg["id"], error, f"Type refused: {error}")
        return
    if (calendars := _calendars_to_allow(entry, hass, connection, msg)) is None:
        return

    runtime = entry.runtime_data
    held = runtime.reloading
    # Each change below starts the update listener at once; it must not
    # reload before the last one is stored.
    runtime.reloading = True
    try:
        type_key, changed = _store_type(hass, entry, subentry, types, data, calendars)
    finally:
        runtime.reloading = held
    connection.send_result(msg["id"], {CONF_KEY: type_key})
    if changed and not held:
        runtime.reloading = True
        hass.config_entries.async_schedule_reload(entry.entry_id)


def _store_type(
    hass: HomeAssistant,
    entry: ConfigEntry,
    subentry: ConfigSubentry | None,
    types: Mapping[Any, ConfigSubentry],
    data: dict[str, Any],
    calendars: list[ConfigSubentry],
) -> tuple[str, bool]:
    """Add or update the type and allow it in the calendars; key and whether changed."""
    if subentry is None:
        type_key = unique_key(data[CONF_NAME], types, "type")
        changed = hass.config_entries.async_add_subentry(
            entry,
            ConfigSubentry(
                data=MappingProxyType({CONF_KEY: type_key, **data}),
                subentry_type=SUBENTRY_EVENT_TYPE,
                title=data[CONF_NAME],
                unique_id=None,
            ),
        )
    else:
        type_key = subentry.data[CONF_KEY]
        changed = hass.config_entries.async_update_subentry(
            entry, subentry, title=data[CONF_NAME], data={CONF_KEY: type_key, **data}
        )
    for calendar in calendars:
        # An empty list allows every type and stays without a limit.
        allowed = list(calendar.data.get(CONF_TYPES) or [])
        if not allowed:
            continue
        # Keys of deleted types go; this type is the one that is allowed now.
        known = {sub.data.get(CONF_KEY) for sub in types.values()} | {type_key}
        clean = [key for key in allowed if key in known]
        if type_key not in clean:
            clean.append(type_key)
        if clean != allowed:
            changed |= hass.config_entries.async_update_subentry(
                entry, calendar, data={**calendar.data, CONF_TYPES: clean}
            )
    return type_key, changed


def _calendars_to_allow(
    entry: ConfigEntry,
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> list[ConfigSubentry] | None:
    """The calendar subentries named in ``allow_in``; None once refused."""
    own = hass.data.get(DATA_ENTITIES, {})
    permissions = connection.user.permissions
    result: dict[str, ConfigSubentry] = {}
    for entity_id in msg.get("allow_in") or []:
        entity = own.get(entity_id)
        calendar = (
            entry.subentries.get(entity.unique_id) if entity is not None else None
        )
        # A calendar the user may not read is not even named.
        if (
            calendar is None
            or calendar.subentry_type != SUBENTRY_CALENDAR
            or not permissions.check_entity(entity_id, POLICY_READ)
        ):
            connection.send_error(
                msg["id"], ERR_UNKNOWN_CALENDAR, f"Unknown calendar: {entity_id}"
            )
            return None
        if not permissions.check_entity(entity_id, POLICY_CONTROL):
            connection.send_error(
                msg["id"],
                websocket_api.ERR_UNAUTHORIZED,
                f"Not allowed to change {entity_id}",
            )
            return None
        result.setdefault(calendar.subentry_id, calendar)
    return list(result.values())


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_CALENDAR_SAVE,
        # Only to change a calendar; without it a new, empty one is created.
        vol.Optional("entity_id"): str,
        vol.Optional(CONF_NAME): vol.All(str, vol.Strip, vol.Length(min=1)),
        # An empty list allows every type.
        vol.Optional(CONF_TYPES): vol.Any(None, [str]),
        # None clears the value.
        vol.Optional(CONF_DEFAULT_TYPE): vol.Any(None, str),
        vol.Optional(CONF_PERSON): vol.Any(None, str),
        vol.Optional(CONF_COLOR): vol.Any(None, _COLOR),
        vol.Optional(CONF_ICON): vol.Any(None, str),
    }
)
@callback
def ws_calendar_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Create or change one of our calendars; answer with its subentry id.

    The same checks as the dialog (``definitions.py``). A refused message
    stores nothing. The file and the entity id belong to the subentry id, so
    a new name changes neither. The entry reloads once, after the answer.
    """
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return
    if _not_for_this_user(entry, connection, msg):
        return
    user = connection.user
    if not may_edit_settings(hass, entry, user):
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return

    subentry: ConfigSubentry | None = None
    values: dict[str, Any] = {}
    if (entity_id := msg.get("entity_id")) is not None:
        entity = hass.data.get(DATA_ENTITIES, {}).get(entity_id)
        subentry = entry.subentries.get(entity.unique_id) if entity else None
        # A calendar the user may not read is not even named.
        if (
            subentry is None
            or subentry.subentry_type != SUBENTRY_CALENDAR
            or not user.permissions.check_entity(entity_id, POLICY_READ)
        ):
            connection.send_error(
                msg["id"], ERR_UNKNOWN_CALENDAR, f"Unknown calendar: {entity_id}"
            )
            return
        if not user.permissions.check_entity(entity_id, POLICY_CONTROL):
            connection.send_error(
                msg["id"],
                websocket_api.ERR_UNAUTHORIZED,
                f"Not allowed to change {entity_id}",
            )
            return
        # What the message leaves out stays as it is.
        values = dict(subentry.data)
    elif CONF_NAME not in msg:
        connection.send_error(
            msg["id"], websocket_api.ERR_INVALID_FORMAT, "A new calendar needs a name"
        )
        return
    for key in (
        CONF_NAME,
        CONF_TYPES,
        CONF_DEFAULT_TYPE,
        CONF_PERSON,
        CONF_COLOR,
        CONF_ICON,
    ):
        if key in msg:
            values[key] = msg[key]
    known = {
        sub.data.get(CONF_KEY)
        for sub in entry.subentries.values()
        if sub.subentry_type == SUBENTRY_EVENT_TYPE
    }
    if msg.get(CONF_TYPES):
        # A type deleted earlier is dropped from the list; a key that was
        # never stored here is left in, so it is refused below (ADR-0003).
        stored = (subentry.data.get(CONF_TYPES) if subentry else None) or []
        values[CONF_TYPES] = clean_allowed_types(msg[CONF_TYPES], stored, known)
        if (
            CONF_DEFAULT_TYPE not in msg
            and (stale := values.get(CONF_DEFAULT_TYPE))
            and stale not in known
            and stale not in values[CONF_TYPES]
        ):
            del values[CONF_DEFAULT_TYPE]
    data, error = calendar_data(values)
    if error:
        connection.send_error(msg["id"], error, f"Calendar refused: {error}")
        return

    # Only what this message sets is checked; keys of deleted types that the
    # calendar kept (all of them gone) pass.
    kept = set((subentry.data.get(CONF_TYPES) if subentry else None) or [])
    checks = [k for k in _as_list(values.get(CONF_TYPES)) if k not in kept] + _as_list(
        msg.get(CONF_DEFAULT_TYPE)
    )
    for type_key in checks:
        if type_key not in known:
            connection.send_error(
                msg["id"], ERR_UNKNOWN_TYPE, f"Unknown type: {type_key}"
            )
            return
    if (person := msg.get(CONF_PERSON)) and (
        person.split(".", 1)[0] != "person" or hass.states.get(person) is None
    ):
        connection.send_error(
            msg["id"], ERR_UNKNOWN_PERSON, f"Unknown person: {person}"
        )
        return

    runtime = entry.runtime_data
    held = runtime.reloading
    runtime.reloading = True
    try:
        if subentry is None:
            subentry = ConfigSubentry(
                data=MappingProxyType(data),
                subentry_type=SUBENTRY_CALENDAR,
                title=data[CONF_NAME],
                unique_id=None,
            )
            changed = hass.config_entries.async_add_subentry(entry, subentry)
        else:
            changed = hass.config_entries.async_update_subentry(
                entry, subentry, title=data[CONF_NAME], data=data
            )
    finally:
        runtime.reloading = held
    connection.send_result(msg["id"], {"subentry_id": subentry.subentry_id})
    if changed and not held:
        runtime.reloading = True
        hass.config_entries.async_schedule_reload(entry.entry_id)


def _admin_entry(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> ConfigEntry | None:
    """The loaded entry, or None once refused: administrators only (#218).

    Whatever ``settings_access`` says, and the dry run is locked too.
    """
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return None
    if not connection.user.is_admin:
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return None
    return entry


def _calendar_entities(
    hass: HomeAssistant, entry: ConfigEntry
) -> dict[str, tuple[ConfigSubentry, Any]]:
    """Our calendar subentries with their entities, by entity id."""
    own = hass.data.get(DATA_ENTITIES, {})
    result: dict[str, tuple[ConfigSubentry, Any]] = {}
    for entity_id, entity in own.items():
        subentry = entry.subentries.get(entity.unique_id)
        if subentry is not None and subentry.subentry_type == SUBENTRY_CALENDAR:
            result[entity_id] = (subentry, entity)
    return result


async def _count(entities: list[Any], event_type: str | None = None) -> int | None:
    """Distinct events over calendars; None if one of them cannot be read.

    Several calendars may hold the same uid, so they are summed by calendar.
    """
    total = 0
    for entity in entities:
        if (count := await entity.async_count_events(event_type)) is None:
            return None
        total += count
    return total


def _finish_delete(
    hass: HomeAssistant,
    entry: ConfigEntry,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
    change: Any,
) -> None:
    """Run ``change`` without awaiting, answer, then reload once."""
    runtime = entry.runtime_data
    held = runtime.reloading
    # Each change starts the update listener at once; it must not reload
    # before the last one is stored.
    runtime.reloading = True
    try:
        changed = change()
    finally:
        runtime.reloading = held
    connection.send_result(msg["id"], {})
    if changed and not held:
        runtime.reloading = True
        hass.config_entries.async_schedule_reload(entry.entry_id)


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_TYPE_DELETE,
        vol.Required(CONF_KEY): str,
        vol.Optional("confirm"): bool,
    }
)
@websocket_api.async_response
async def ws_type_delete(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Count what a type touches, or with ``confirm`` delete it (#218).

    Events are not touched (ADR-0002): they keep their type and values. The
    key leaves every calendar's ``types`` and ``default_type``, except that a
    calendar whose only allowed type it is stays limited.
    """
    if (entry := _admin_entry(hass, connection, msg)) is None:
        return
    subentry = next(
        (
            sub
            for sub in entry.subentries.values()
            if sub.subentry_type == SUBENTRY_EVENT_TYPE
            and sub.data.get(CONF_KEY) == msg[CONF_KEY]
        ),
        None,
    )
    if subentry is None:
        connection.send_error(
            msg["id"], ERR_UNKNOWN_TYPE, f"Unknown type: {msg[CONF_KEY]}"
        )
        return
    key = msg[CONF_KEY]
    calendars = _calendar_entities(hass, entry)
    cleaned = {
        entity_id: without_type(sub.data, key)
        for entity_id, (sub, _entity) in calendars.items()
    }
    if msg.get("confirm") is not True:
        events = await _count([entity for _sub, entity in calendars.values()], key)
        connection.send_result(
            msg["id"],
            {
                "events": events,
                "only_type_in": sorted(
                    entity_id for entity_id, (_data, only) in cleaned.items() if only
                ),
            },
        )
        return

    def change() -> bool:
        changed = False
        for entity_id, (sub, _entity) in calendars.items():
            data, _only = cleaned[entity_id]
            if data != dict(sub.data):
                changed |= hass.config_entries.async_update_subentry(
                    entry, sub, data=data
                )
        return (
            hass.config_entries.async_remove_subentry(entry, subentry.subentry_id)
            or changed
        )

    _finish_delete(hass, entry, connection, msg, change)


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_CALENDAR_DELETE,
        vol.Required("entity_id"): str,
        vol.Optional("confirm"): bool,
    }
)
@websocket_api.async_response
async def ws_calendar_delete(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Count the events of one of our calendars, or with ``confirm`` delete it.

    The ``.ics`` file stays in ``.storage`` (ADR-0002): a wrong click must not
    erase history. A foreign calendar is never deleted, only hidden.
    """
    if (entry := _admin_entry(hass, connection, msg)) is None:
        return
    entity_id = msg["entity_id"]
    found = _calendar_entities(hass, entry).get(entity_id)
    if found is None:
        connection.send_error(
            msg["id"], ERR_UNKNOWN_CALENDAR, f"Unknown calendar: {entity_id}"
        )
        return
    subentry, entity = found
    if msg.get("confirm") is not True:
        connection.send_result(msg["id"], {"events": await _count([entity])})
        return

    # The row is named by the registry id, which goes with the entity.
    gone = {entity_id, _id_for(hass, entity_id)}

    def change() -> bool:
        options = dict(entry.options)
        options[CONF_CALENDARS] = [
            row
            for row in options.get(CONF_CALENDARS) or []
            if not (isinstance(row, dict) and row.get(CONF_ID) in gone)
        ]
        hass.config_entries.async_update_entry(entry, options=options)
        hass.config_entries.async_remove_subentry(entry, subentry.subentry_id)
        return True

    _finish_delete(hass, entry, connection, msg, change)


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SETUP_SAVE,
        vol.Optional("done"): bool,
        vol.Optional("step"): vol.All(int, vol.Range(min=1, max=SETUP_STEPS)),
        vol.Optional("left_out"): [
            vol.All(int, vol.Range(min=1, max=SETUP_LEFT_OUT_STEPS))
        ],
    }
)
@callback
def ws_setup_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Store where the setup stands and answer with the settings (#195).

    Administrators only, whatever ``settings_access`` says.
    """
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return
    user = connection.user
    if not user.is_admin:
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return
    options = dict(entry.options)
    if "done" in msg:
        options[CONF_SETUP_DONE] = msg["done"]
    if "step" in msg:
        options[CONF_SETUP_STEP] = msg["step"]
    if "left_out" in msg:
        options[CONF_SETUP_LEFT_OUT] = sorted(set(msg["left_out"]))
    hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(msg["id"], _settings(hass, entry, user))


def _setup_state(options: Mapping[str, Any]) -> dict[str, Any]:
    """Where the setup stands; unknown stored values fall back to the default."""

    def whole(value: Any, low: int, high: int) -> bool:
        return (
            isinstance(value, int)
            and not isinstance(value, bool)
            and (low <= value <= high)
        )

    step = options.get(CONF_SETUP_STEP)
    left_out = options.get(CONF_SETUP_LEFT_OUT)
    return {
        # A missing value means done: installations from before never see
        # the first start.
        "done": options.get(CONF_SETUP_DONE) is not False,
        "step": step if whole(step, 1, SETUP_STEPS) else 1,
        "left_out": (
            sorted({n for n in left_out if whole(n, 1, SETUP_LEFT_OUT_STEPS)})
            if isinstance(left_out, list)
            else []
        ),
    }


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SETUP_CREATE,
        vol.Optional("calendars"): [
            vol.Schema(
                {
                    vol.Required(CONF_NAME): vol.All(str, vol.Strip, vol.Length(min=1)),
                    vol.Optional(CONF_PERSON): vol.Any(None, str),
                    vol.Optional(CONF_COLOR): vol.Any(None, _COLOR),
                }
            )
        ],
        vol.Optional("types"): [
            vol.Schema(
                {
                    vol.Required(CONF_NAME): vol.All(str, vol.Strip, vol.Length(min=1)),
                    vol.Optional(CONF_ICON): vol.Any(None, str),
                    vol.Optional(CONF_COLOR): vol.Any(None, _COLOR),
                    vol.Optional(CONF_DAILY_ROUTINE): bool,
                    vol.Optional(CONF_PRESENCE): vol.Any(
                        None, vol.In(sorted(TYPE_PRESENCE_VALUES))
                    ),
                    vol.Optional(CONF_FIELDS): [_FIELD_ROW],
                }
            )
        ],
    }
)
@callback
def ws_setup_create(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Create several calendars and event types in one go (#195).

    Administrators only. Everything is checked before anything is stored.
    What is already there is skipped, so going through the steps again
    loses and doubles nothing. The entry reloads once, after the answer.
    """
    if (entry := _loaded_entry(hass)) is None:
        connection.send_error(
            msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
        )
        return
    if not connection.user.is_admin:
        connection.send_error(
            msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed to change this"
        )
        return

    calendar_rows: list[dict[str, Any]] = []
    for row in msg.get("calendars") or []:
        data, error = calendar_data(row)
        if error:
            connection.send_error(msg["id"], error, f"Calendar refused: {error}")
            return
        if (person := data.get(CONF_PERSON)) and (
            person.split(".", 1)[0] != "person" or hass.states.get(person) is None
        ):
            connection.send_error(
                msg["id"], ERR_UNKNOWN_PERSON, f"Unknown person: {person}"
            )
            return
        calendar_rows.append(data)
    type_rows: list[dict[str, Any]] = []
    for row in msg.get("types") or []:
        data, error = event_type_data(row)
        if error:
            connection.send_error(msg["id"], error, f"Type refused: {error}")
            return
        type_rows.append(data)

    own = [
        sub.data
        for sub in entry.subentries.values()
        if sub.subentry_type == SUBENTRY_CALENDAR
    ]
    people = {data.get(CONF_PERSON) for data in own if data.get(CONF_PERSON)}
    names = {
        (data.get(CONF_NAME) or "").casefold()
        for data in own
        if not data.get(CONF_PERSON)
    }
    type_subs = [
        sub
        for sub in entry.subentries.values()
        if sub.subentry_type == SUBENTRY_EVENT_TYPE
    ]
    type_keys = {sub.data.get(CONF_KEY) for sub in type_subs}
    type_names = {(sub.data.get(CONF_NAME) or "").casefold() for sub in type_subs}

    runtime = entry.runtime_data
    held = runtime.reloading
    # Each add starts the update listener at once; it must not reload
    # before the last one is stored.
    runtime.reloading = True
    created_calendars: list[str] = []
    created_types: list[str] = []
    try:
        for data in calendar_rows:
            person = data.get(CONF_PERSON)
            name = data[CONF_NAME].casefold()
            if person:
                if person in people:
                    continue
                people.add(person)
            else:
                if name in names:
                    continue
                names.add(name)
            subentry = ConfigSubentry(
                data=MappingProxyType(data),
                subentry_type=SUBENTRY_CALENDAR,
                title=data[CONF_NAME],
                unique_id=None,
            )
            if hass.config_entries.async_add_subentry(entry, subentry):
                created_calendars.append(subentry.subentry_id)
        for data in type_rows:
            if (name := data[CONF_NAME].casefold()) in type_names:
                continue
            type_names.add(name)
            key = unique_key(data[CONF_NAME], type_keys, "type")
            type_keys.add(key)
            if hass.config_entries.async_add_subentry(
                entry,
                ConfigSubentry(
                    data=MappingProxyType({CONF_KEY: key, **data}),
                    subentry_type=SUBENTRY_EVENT_TYPE,
                    title=data[CONF_NAME],
                    unique_id=None,
                ),
            ):
                created_types.append(key)
    finally:
        runtime.reloading = held
    connection.send_result(
        msg["id"], {"calendars": created_calendars, "types": created_types}
    )
    if (created_calendars or created_types) and not held:
        runtime.reloading = True
        hass.config_entries.async_schedule_reload(entry.entry_id)


def _as_list(value: Any) -> list[str]:
    """A type key or a list of them as a list; None as empty."""
    if value is None:
        return []
    return [value] if isinstance(value, str) else list(value)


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


# Who sees the page (#204). The switch locks only the page's own commands;
# actions, entities and Home Assistant's calendar commands are not touched.


async def _viewers_result(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    """Every person with the switch and whether their entry is still to hide."""
    viewers = hass.data.get(DATA_VIEWERS)
    marked = await viewers.marked() if viewers is not None else set()
    users = []
    for user in await listed_users(hass):
        sees = may_see_page(entry, user)
        users.append(
            {
                "id": user.id,
                "name": user.name or "",
                "admin": user.is_admin,
                "sees": sees,
                # Switched off, but the browser has not sent its list yet.
                "pending": not sees and user.id not in marked,
            }
        )
    return {"users": users}


def _not_loaded(
    connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    connection.send_error(
        msg["id"], websocket_api.ERR_NOT_FOUND, "Cunning Plan is not loaded"
    )


@websocket_api.websocket_command({vol.Required("type"): WS_VIEWERS})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_viewers(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Who sees the page; administrators only."""
    if (entry := _loaded_entry(hass)) is None:
        _not_loaded(connection, msg)
        return
    connection.send_result(msg["id"], await _viewers_result(hass, entry))


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_VIEWERS_SAVE,
        vol.Required("changes"): [
            vol.Schema({vol.Required("user_id"): str, vol.Required("sees"): bool})
        ],
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_viewers_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Switch the page on or off for some users, as a whole or not at all."""
    if (entry := _loaded_entry(hass)) is None:
        _not_loaded(connection, msg)
        return
    users = {
        user.id: user
        for user in await hass.auth.async_get_users()
        if not user.system_generated
    }
    hidden = hidden_users(entry)
    for change in msg["changes"]:
        uid = change["user_id"]
        if (user := users.get(uid)) is None:
            connection.send_error(
                msg["id"], websocket_api.ERR_INVALID_FORMAT, f"Unknown user: {uid}"
            )
            return
        if user.is_admin and not change["sees"]:
            connection.send_error(
                msg["id"],
                websocket_api.ERR_INVALID_FORMAT,
                f"Administrators always see the page: {uid}",
            )
            return
        if change["sees"]:
            hidden = [other for other in hidden if other != uid]
        elif uid not in hidden:
            hidden.append(uid)
    if hidden != entry.options.get(CONF_HIDDEN_USERS, []):
        hass.config_entries.async_update_entry(
            entry, options={**entry.options, CONF_HIDDEN_USERS: hidden}
        )
    await async_sync_quietly(hass, entry)
    connection.send_result(msg["id"], await _viewers_result(hass, entry))


@websocket_api.websocket_command(
    {vol.Required("type"): WS_ENTRY, vol.Required("known"): [str]}
)
@websocket_api.async_response
async def ws_entry(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """The browser's own hidden pages, for this user only.

    Lets the server take the entry out where it has no list of its own yet.
    """
    if (entry := _loaded_entry(hass)) is None:
        _not_loaded(connection, msg)
        return
    await async_sync_quietly(
        hass, entry, only=connection.user.id, known=list(msg["known"])
    )
    connection.send_result(msg["id"])
