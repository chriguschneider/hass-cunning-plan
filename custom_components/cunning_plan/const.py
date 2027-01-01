"""Constants for Cunning Plan."""

from __future__ import annotations

DOMAIN = "cunning_plan"
# Keep in sync with manifest.json (guarded by tests/test_metadata.py).
VERSION = "0.1.0-beta.1"

# Subentry types (ADR-0003).
SUBENTRY_EVENT_TYPE = "event_type"
SUBENTRY_CALENDAR = "calendar"

# event_type subentry data.
CONF_KEY = "key"
CONF_NAME = "name"
CONF_ICON = "icon"
CONF_COLOR = "color"
CONF_AUTO_DONE = "auto_done"
CONF_DAILY_ROUTINE = "daily_routine"
# Optional: away or home (model.TYPE_PRESENCE_VALUES); absent says nothing.
CONF_PRESENCE = "presence"
CONF_FIELDS = "fields"
# One row of CONF_FIELDS: CONF_KEY, CONF_NAME and these two.
CONF_KIND = "kind"
CONF_OPTIONS = "options"
# calendar subentry data, next to CONF_NAME.
CONF_TYPES = "types"
CONF_DEFAULT_TYPE = "default_type"
# Optional too, and shared with the event type: CONF_ICON and CONF_COLOR.
CONF_PERSON = "person"

# Field kinds (ADR-0003); CONF_OPTIONS is only used by KIND_CHOICE.
KIND_TEXT = "text"
KIND_CHOICE = "choice"
KIND_PERSON = "person"
KIND_AREA = "area"
FIELD_KINDS = [KIND_TEXT, KIND_CHOICE, KIND_PERSON, KIND_AREA]

# One file per calendar subentry, next to core's own storage (ADR-0002).
STORAGE_DIR = ".storage"
STORAGE_FILE = "cunning_plan.{subentry_id}.ics"
STORAGE_GLOB = "cunning_plan.*.ics"

# Core's Local Calendar, read-only source of an import (docs/upstream.md).
LOCAL_CALENDAR_DOMAIN = "local_calendar"
LOCAL_CALENDAR_FILE = "local_calendar.{storage_key}.ics"
CONF_STORAGE_KEY = "storage_key"

# Options of the config entry: the page in the sidebar (ADR-0010).
CONF_SIDEBAR = "sidebar"
CONF_SIDEBAR_TITLE = "sidebar_title"
DEFAULT_SIDEBAR = True
# The page takes the place of the standard calendar at /calendar (#130).
CONF_REPLACE_CALENDAR = "replace_calendar"
DEFAULT_REPLACE_CALENDAR = False
# Which tab the page opens on; a missing or unknown value is the first.
CONF_FIRST_TAB = "first_tab"
FIRST_TABS = ["calendar", "today"]
# No jokes on the page (ADR-0002, amendment for #178); missing means false.
CONF_NO_HUMOR = "no_humor"
# Who may change the page's settings; a missing or unknown value is the first.
CONF_SETTINGS_ACCESS = "settings_access"
SETTINGS_ACCESS_ADMIN = "admin"
SETTINGS_ACCESS_EVERYONE = "everyone"
SETTINGS_ACCESS = [SETTINGS_ACCESS_ADMIN, SETTINGS_ACCESS_EVERYONE]

# Where the setup stands, shared by the household (#195, ADR-0010). A missing
# setup_done means done, so installations from before never see the first start.
CONF_SETUP_DONE = "setup_done"
CONF_SETUP_STEP = "setup_step"
CONF_SETUP_LEFT_OUT = "setup_left_out"
SETUP_STEPS = 5  # 1-4 are the steps, 5 the summary
SETUP_LEFT_OUT_STEPS = 4

# Order and looks of all calendars on the page (ADR-0010): an ordered list of
# {CONF_ID, CONF_SHOWN} and, for foreign calendars, the optional CONF_PERSON,
# CONF_COLOR, CONF_ICON and CONF_NAME. CONF_ID is the entity registry id, the
# entity id only where the entity has no registry entry.
CONF_CALENDARS = "calendars"
CONF_ID = "id"
CONF_SHOWN = "shown"

# Who sees the page (#204, ADR-0010): user ids switched off. Missing means
# empty, so new users and existing installations see the page.
CONF_HIDDEN_USERS = "hidden_users"
# What the integration did to each user's sidebar: {user_id: {ours, created}}.
STORAGE_HIDDEN_ENTRIES = f"{DOMAIN}.hidden_entries"

ATTR_REVISION = "revision"

# hass.data key of the loaded calendar entities by entity id, for the actions.
DATA_ENTITIES = f"{DOMAIN}_entities"

_SIGNAL_CALENDAR_CHANGED = f"{DOMAIN}_calendar_changed_{{}}"


_SIGNAL_PROGRESS_CHANGED = f"{DOMAIN}_progress_changed_{{}}"


def signal_calendar_changed(subentry_id: str) -> str:
    """Dispatcher signal sent after every change to one calendar.

    Also sent when the calendar's entity is added or removed, so triggers
    pick up or drop its events right away.
    """
    return _SIGNAL_CALENDAR_CHANGED.format(subentry_id)


def signal_progress_changed(subentry_id: str) -> str:
    """Dispatcher signal with the ``ProgressChange`` list of one write."""
    return _SIGNAL_PROGRESS_CHANGED.format(subentry_id)
