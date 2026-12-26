"""Diagnostics for Typed Calendar.

Users attach this file to bug reports, and bug reports are public. Calendars
say when a home is empty and when children sleep, so this file carries counts
and structure, never event text, names, field values or times (ADR-0002).
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from homeassistant.core import HomeAssistant

from . import TypedCalendarConfigEntry
from .const import VERSION


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: TypedCalendarConfigEntry
) -> dict[str, Any]:
    """Return diagnostics for a config entry."""
    return {
        "version": VERSION,
        "subentries": dict(
            Counter(sub.subentry_type for sub in entry.subentries.values())
        ),
    }
