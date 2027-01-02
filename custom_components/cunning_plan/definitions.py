"""Checking and cleaning an event type, shared by the dialogs and the page.

The subentry dialogs (``config_flow.py``) and the websocket command
``cunning_plan/type/save`` (``websocket_api.py``) both turn their input into
subentry data here, so a type saved on the page follows the same rules as one
saved in Home Assistant's dialog (ADR-0003, ADR-0010). Errors are the keys of
the dialogs' translations, so the page can translate them too.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

from homeassistant.util import slugify

from .const import (
    CONF_AUTO_DONE,
    CONF_COLOR,
    CONF_DAILY_ROUTINE,
    CONF_DEFAULT_TYPE,
    CONF_FIELDS,
    CONF_ICON,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_OPTIONS,
    CONF_PERSON,
    CONF_PRESENCE,
    CONF_TYPES,
    KIND_CHOICE,
    KIND_TEXT,
)
from .model import TYPE_PRESENCE_VALUES

# Error keys, as in strings.json.
ERROR_FIELD_KEY_CHANGED = "field_key_changed"
ERROR_DEFAULT_TYPE_NOT_ALLOWED = "default_type_not_allowed"


def event_type_data(values: Mapping[str, Any]) -> tuple[dict[str, Any], str | None]:
    """Subentry data without the type key, or the error key.

    ``values`` holds the color as ``#rrggbb``; an empty or missing icon, color
    or presence is left out, so the type says nothing.
    """
    fields, error = clean_fields(values.get(CONF_FIELDS) or [])
    if error:
        return {}, error
    data: dict[str, Any] = {CONF_NAME: (values.get(CONF_NAME) or "").strip()}
    if icon := values.get(CONF_ICON):
        data[CONF_ICON] = icon
    if color := values.get(CONF_COLOR):
        data[CONF_COLOR] = color.lower()
    data[CONF_AUTO_DONE] = bool(values.get(CONF_AUTO_DONE))
    data[CONF_DAILY_ROUTINE] = bool(values.get(CONF_DAILY_ROUTINE))
    if (presence := values.get(CONF_PRESENCE)) in TYPE_PRESENCE_VALUES:
        data[CONF_PRESENCE] = presence
    data[CONF_FIELDS] = fields
    return data, None


def calendar_data(values: Mapping[str, Any]) -> tuple[dict[str, Any], str | None]:
    """Subentry data of a calendar, or the error key.

    ``values`` holds the color as ``#rrggbb``; an empty or missing default
    type, person, color or icon is left out. An empty list of types allows
    every type, so any default is allowed then.
    """
    types = list(dict.fromkeys(values.get(CONF_TYPES) or []))
    default = values.get(CONF_DEFAULT_TYPE) or None
    if default and types and default not in types:
        return {}, ERROR_DEFAULT_TYPE_NOT_ALLOWED
    data: dict[str, Any] = {
        CONF_NAME: (values.get(CONF_NAME) or "").strip(),
        CONF_TYPES: types,
    }
    if default:
        data[CONF_DEFAULT_TYPE] = default
    if person := values.get(CONF_PERSON):
        data[CONF_PERSON] = person
    if color := values.get(CONF_COLOR):
        data[CONF_COLOR] = color.lower()
    if icon := values.get(CONF_ICON):
        data[CONF_ICON] = icon
    return data, None


def clean_allowed_types(
    types: Iterable[str], stored: Iterable[str], known: Iterable[str]
) -> list[str]:
    """Drop keys of deleted types that the calendar stored until now (ADR-0003).

    A key that is neither known nor stored stays, so the caller can refuse it.
    If only deleted keys are left the list stays as it is: an empty list would
    allow every type, and a calendar must not widen by itself.
    """
    types, stored, known = list(types), set(stored), set(known)
    kept = [key for key in types if key in known or key not in stored]
    return kept if kept else types


def without_type(data: Mapping[str, Any], key: str) -> tuple[dict[str, Any], bool]:
    """A calendar's data after type ``key`` was deleted; whether it was the only type.

    The key leaves ``types`` and is no longer the default. If it is the only
    allowed type, ``types`` stays: an empty list would allow every type, and a
    calendar must not widen by itself (#212).
    """
    result = dict(data)
    types = list(result.get(CONF_TYPES) or [])
    only = types == [key]
    if key in types and not only:
        result[CONF_TYPES] = [k for k in types if k != key]
    if result.get(CONF_DEFAULT_TYPE) == key:
        del result[CONF_DEFAULT_TYPE]
    return result, only


def field_key_changed(
    stored: Mapping[str, Any], rows: Iterable[Mapping[str, Any]]
) -> bool:
    """Whether a row arrives with a key the stored type does not have.

    Such a key has been typed over; a new row comes without one and is given
    one from its name (ADR-0003).
    """
    keys = {field[CONF_KEY] for field in stored.get(CONF_FIELDS) or []}
    return any(
        (key := slugify(row.get(CONF_KEY) or "")) and key not in keys for row in rows
    )


def clean_fields(
    rows: Iterable[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], str | None]:
    """Validate the field rows and give every new row a key.

    A row that comes back with its key keeps it, whatever its name is now
    (ADR-0003). Keys that are already there are collected first, so a
    generated key never takes one of them.
    """
    rows = list(rows)
    taken: set[str] = set()
    for row in rows:
        if key := slugify(row.get(CONF_KEY) or ""):
            if key in taken:
                return [], "duplicate_field_key"
            taken.add(key)

    fields: list[dict[str, Any]] = []
    for row in rows:
        name = (row.get(CONF_NAME) or "").strip()
        kind = row.get(CONF_KIND) or KIND_TEXT
        options = [
            text for option in row.get(CONF_OPTIONS) or [] if (text := option.strip())
        ]
        if kind == KIND_CHOICE and not options:
            return [], "choice_without_options"
        if not (key := slugify(row.get(CONF_KEY) or "")):
            key = unique_key(name, taken, "field")
            taken.add(key)
        fields.append(
            {
                CONF_KEY: key,
                CONF_NAME: name or key,
                CONF_KIND: kind,
                CONF_OPTIONS: options if kind == KIND_CHOICE else [],
            }
        )
    return fields, None


def unique_key(name: str, taken: Iterable[str | None], fallback: str) -> str:
    """Slug of the name, with ``_2``, ``_3`` ... if it is already taken."""
    taken = set(taken)
    base = slugify(name)
    # slugify returns "unknown" for a name without a single letter or digit.
    if not base or (base == "unknown" and "unknown" not in name.lower()):
        base = fallback
    key, number = base, 2
    while key in taken:
        key, number = f"{base}_{number}", number + 1
    return key


def rgb_to_hex(color: Iterable[int]) -> str:
    """``[255, 136, 0]`` -> ``#ff8800``."""
    return "#" + "".join(f"{max(0, min(255, int(c))):02x}" for c in color)


def hex_to_rgb(color: str) -> list[int]:
    """``#ff8800`` -> ``[255, 136, 0]``."""
    return [int(color[i : i + 2], 16) for i in (1, 3, 5)]
