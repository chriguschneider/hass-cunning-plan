"""Constants for Typed Calendar."""

from __future__ import annotations

DOMAIN = "typed_calendar"
# Keep in sync with manifest.json (guarded by tests/test_metadata.py).
VERSION = "0.0.1"

# Subentry types (ADR-0003).
SUBENTRY_EVENT_TYPE = "event_type"
SUBENTRY_CALENDAR = "calendar"

# event_type subentry data.
CONF_KEY = "key"
CONF_AUTO_DONE = "auto_done"
# calendar subentry data.
CONF_NAME = "name"
CONF_DEFAULT_TYPE = "default_type"

# One file per calendar subentry, next to core's own storage (ADR-0002).
STORAGE_DIR = ".storage"
STORAGE_FILE = "typed_calendar.{subentry_id}.ics"
STORAGE_GLOB = "typed_calendar.*.ics"

ATTR_REVISION = "revision"

_SIGNAL_CALENDAR_CHANGED = f"{DOMAIN}_calendar_changed_{{}}"


def signal_calendar_changed(subentry_id: str) -> str:
    """Dispatcher signal sent after every change to one calendar."""
    return _SIGNAL_CALENDAR_CHANGED.format(subentry_id)
