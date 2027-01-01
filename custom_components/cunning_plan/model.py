"""Typed events and the ``X-CUNNING-PLAN`` metadata (ADR-0002, ADR-0004).

Imports nothing from Home Assistant except ``CalendarEvent`` and
``homeassistant.util.dt``, so it is tested without a running instance.
"""

from __future__ import annotations

import copy
import json
from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from homeassistant.components.calendar import CalendarEvent
from homeassistant.util import dt as dt_util
from ical.types import ExtraProperty

# ical lower-cases property names when it parses a file (docs/upstream.md).
METADATA_PROPERTY = "x-cunning-plan"
METADATA_VERSION = 1

PROGRESS_PLANNED = "planned"
PROGRESS_RUNNING = "running"
PROGRESS_DONE = "done"
PROGRESS_SKIPPED = "skipped"
PROGRESS_VALUES = frozenset(
    {PROGRESS_PLANNED, PROGRESS_RUNNING, PROGRESS_DONE, PROGRESS_SKIPPED}
)

# Where the person is during an event (ADR-0003, amendment 2027-01-01). A
# type stores away or home; an event may also store none, which says nothing
# although its type does. Without its own value an event follows its type.
PRESENCE_AWAY = "away"
PRESENCE_HOME = "home"
PRESENCE_NONE = "none"
PRESENCE_INHERIT = "inherit"
TYPE_PRESENCE_VALUES = frozenset({PRESENCE_AWAY, PRESENCE_HOME})
EVENT_PRESENCE_VALUES = frozenset({PRESENCE_AWAY, PRESENCE_HOME, PRESENCE_NONE})

_KNOWN_KEYS = frozenset(
    {"v", "type", "fields", "progress", "reason", "planned", "source", "group"}
)
# ``presence`` and ``not_same`` are not in _KNOWN_KEYS: a value this version
# cannot read is ignored (inherit, an empty list) and stays in ``unknown``, so
# it goes back into the file and never makes the event untyped.
_PRESENCE_KEY = "presence"
_NOT_SAME_KEY = "not_same"

# Keys of ``source`` (ADR-0008). ``calendar`` is the entity registry id of the
# foreign calendar, or its entity id where it has no registry entry.
SOURCE_CALENDAR = "calendar"
SOURCE_UID = "uid"
SOURCE_RECURRENCE_ID = "recurrence_id"
SOURCE_MISSING = "missing"


@dataclass(kw_only=True)
class Metadata:
    """The content of ``X-CUNNING-PLAN`` for one event."""

    event_type: str | None = None
    fields: dict[str, Any] = field(default_factory=dict)
    progress: str = PROGRESS_PLANNED
    reason: str | None = None
    planned_start: datetime | date | None = None
    planned_end: datetime | date | None = None
    # The foreign event that leads (ADR-0008), kept as written: a newer
    # release may add keys to it.
    source: dict[str, Any] | None = None
    # Shared by linked events of typed calendars (ADR-0008).
    group: str | None = None
    # Events somebody said are not the same as this one (ADR-0008, amendment
    # 2027-01-01): ``{"calendar", "uid"}``, ``calendar`` a registry id.
    not_same: list[dict[str, str]] = field(default_factory=list)
    # The event's own presence, one of EVENT_PRESENCE_VALUES; None inherits.
    presence: str | None = None
    # Keys this version does not know. A newer release may have written them
    # without raising `v`, so they go back into the file unchanged.
    unknown: dict[str, Any] = field(default_factory=dict)


@dataclass
class TypedEvent(CalendarEvent):
    """A calendar event with a type, fields and progress.

    An event without readable metadata is untyped: ``event_type`` and
    ``progress`` are ``None`` and ``fields`` is empty.
    """

    event_type: str | None = None
    fields: dict[str, Any] = field(default_factory=dict)
    progress: str | None = None
    planned_start: datetime | date | None = None
    planned_end: datetime | date | None = None
    reason: str | None = None
    # As stored, except that ``calendar`` is the current entity id.
    source: dict[str, Any] | None = None
    group: str | None = None
    # As stored, except that ``calendar`` is the current entity id.
    not_same: list[dict[str, str]] = field(default_factory=list)
    # What applies (away, home or None), worked out from the event's own value
    # and its type when reading; ``presence_override`` is the stored value.
    presence: str | None = None
    presence_override: str | None = None
    # When the event was added (UTC), only where the file says it reliably:
    # see ``reliable_created`` in calendar.py. ``None`` is never "new".
    created: datetime | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return the event for triggers, with mappings kept mappings.

        Core's ``as_dict`` turns every value into ``str``, so an automation
        would see the text of a dict instead of ``fields.<key>``.
        """
        return {
            **super().as_dict(),
            "fields": copy.deepcopy(self.fields),
            "source": copy.deepcopy(self.source),
            "group": self.group,
            "not_same": copy.deepcopy(self.not_same),
            "presence": self.presence,
            "presence_override": self.presence_override,
            "created": self.created.isoformat() if self.created else None,
        }


def parse_metadata(raw: str) -> Metadata | None:
    """Read the JSON of ``X-CUNNING-PLAN``.

    Anything this version cannot fully understand (invalid JSON, a missing
    or newer ``v``, a known key with the wrong shape) gives ``None``: the
    event is untyped, never an error.
    """
    try:
        data = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None
    version = data.get("v")
    if type(version) is not int or version != METADATA_VERSION:
        return None

    event_type = data.get("type")
    fields = data.get("fields", {})
    progress = data.get("progress", PROGRESS_PLANNED)
    reason = data.get("reason")
    planned = data.get("planned") or {}
    source = data.get("source")
    group = data.get("group")
    presence = data.get(_PRESENCE_KEY)
    if not (isinstance(presence, str) and presence in EVENT_PRESENCE_VALUES):
        presence = None
    not_same = data.get(_NOT_SAME_KEY)
    if not _is_not_same(not_same):
        not_same = []
    if (
        not _is_optional_str(event_type)
        or not isinstance(fields, dict)
        or not isinstance(progress, str)
        or progress not in PROGRESS_VALUES
        or not _is_optional_str(reason)
        or not isinstance(planned, dict)
        or not (source is None or _is_source(source))
        or not (group is None or (isinstance(group, str) and group))
    ):
        return None
    try:
        planned_start = _parse_time(planned.get("start"))
        planned_end = _parse_time(planned.get("end"))
    except ValueError:
        return None

    return Metadata(
        event_type=event_type,
        fields=fields,
        progress=progress,
        reason=reason,
        planned_start=planned_start,
        planned_end=planned_end,
        source=source,
        group=group,
        not_same=not_same,
        presence=presence,
        unknown={
            k: v
            for k, v in data.items()
            if k not in _KNOWN_KEYS
            and not (k == _PRESENCE_KEY and presence)
            and not (k == _NOT_SAME_KEY and not_same)
        },
    )


def dump_metadata(metadata: Metadata) -> str:
    """Write the compact JSON for ``X-CUNNING-PLAN``."""
    data: dict[str, Any] = {"v": METADATA_VERSION}
    if metadata.event_type is not None:
        data["type"] = metadata.event_type
    data["fields"] = metadata.fields
    data["progress"] = metadata.progress
    if metadata.reason is not None:
        data["reason"] = metadata.reason
    if metadata.planned_start is not None or metadata.planned_end is not None:
        data["planned"] = {
            "start": _format_time(metadata.planned_start),
            "end": _format_time(metadata.planned_end),
        }
    if metadata.source is not None:
        data["source"] = metadata.source
    if metadata.group is not None:
        data["group"] = metadata.group
    if metadata.not_same:
        data[_NOT_SAME_KEY] = metadata.not_same
    if metadata.presence is not None:
        data[_PRESENCE_KEY] = metadata.presence
    for key, value in metadata.unknown.items():
        data.setdefault(key, value)
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def find_metadata_property(
    extras: Iterable[ExtraProperty],
) -> ExtraProperty | None:
    """Return the ``X-CUNNING-PLAN`` property, if the event has one."""
    return next(
        (prop for prop in extras if prop.name.lower() == METADATA_PROPERTY), None
    )


def read_metadata(extras: Iterable[ExtraProperty]) -> Metadata | None:
    """Return the event's metadata, or ``None`` for an untyped event."""
    if (prop := find_metadata_property(extras)) is None:
        return None
    return parse_metadata(prop.value)


def replace_metadata(
    extras: Iterable[ExtraProperty], metadata: Metadata
) -> list[ExtraProperty]:
    """Return ``extras`` with new metadata and every other property kept.

    ``EventStore.edit`` replaces the whole list (docs/upstream.md), so the
    foreign ``X-`` properties have to be carried over here.
    """
    kept = [prop for prop in extras if prop.name.lower() != METADATA_PROPERTY]
    return [
        *kept,
        ExtraProperty(name=METADATA_PROPERTY, value=dump_metadata(metadata)),
    ]


def typed_event(
    metadata: Metadata | None,
    *,
    auto_done_types: Collection[str],
    now: datetime,
    type_presence: Mapping[str, str] | None = None,
    **core: Any,
) -> TypedEvent:
    """Build the event the calendar shows from its core fields and metadata.

    ``auto_done`` (ADR-0004) is applied here, when reading, and never
    written: a ``planned`` event of such a type reads as ``done`` once over.
    So is the presence of the type (``type_presence``, by type key), for an
    event without its own value.
    """
    if metadata is None:
        return TypedEvent(**core)
    progress = metadata.progress
    if (
        progress == PROGRESS_PLANNED
        and metadata.event_type in auto_done_types
        and _as_local_datetime(core["end"]) <= now
    ):
        progress = PROGRESS_DONE
    return TypedEvent(
        **core,
        event_type=metadata.event_type,
        fields=metadata.fields,
        progress=progress,
        planned_start=metadata.planned_start,
        planned_end=metadata.planned_end,
        reason=metadata.reason,
        source=copy.deepcopy(metadata.source),
        group=metadata.group,
        not_same=copy.deepcopy(metadata.not_same),
        presence=effective_presence(metadata, type_presence or {}),
        presence_override=metadata.presence,
    )


def effective_presence(
    metadata: Metadata, type_presence: Mapping[str, str]
) -> str | None:
    """Where the person is: the event's own value, else its type's."""
    if metadata.presence == PRESENCE_NONE:
        return None
    if metadata.presence is not None:
        return metadata.presence
    if metadata.event_type is None:
        return None
    value = type_presence.get(metadata.event_type)
    return value if value in TYPE_PRESENCE_VALUES else None


def new_source(calendar: str, uid: str, recurrence_id: str | None) -> dict[str, Any]:
    """The ``source`` of a freshly linked event; the foreign event is there."""
    return {
        SOURCE_CALENDAR: calendar,
        SOURCE_UID: uid,
        SOURCE_RECURRENCE_ID: recurrence_id,
        SOURCE_MISSING: False,
    }


def _is_source(value: Any) -> bool:
    """Whether ``value`` has the shape of ``source`` (ADR-0008)."""
    return (
        isinstance(value, dict)
        and isinstance(value.get(SOURCE_CALENDAR), str)
        and bool(value[SOURCE_CALENDAR])
        and isinstance(value.get(SOURCE_UID), str)
        and bool(value[SOURCE_UID])
        and _is_optional_str(value.get(SOURCE_RECURRENCE_ID))
        and isinstance(value.get(SOURCE_MISSING, False), bool)
    )


def _is_not_same(value: Any) -> bool:
    """Whether ``value`` is a non-empty list of ``{"calendar", "uid"}``."""
    return (
        isinstance(value, list)
        and bool(value)
        and all(
            isinstance(item, dict)
            and isinstance(item.get("calendar"), str)
            and bool(item["calendar"])
            and isinstance(item.get("uid"), str)
            and bool(item["uid"])
            for item in value
        )
    )


def _is_optional_str(value: Any) -> bool:
    return value is None or isinstance(value, str)


def _parse_time(value: Any) -> datetime | date | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(value)
    parsed: datetime | date | None
    if "T" in value:
        parsed = dt_util.parse_datetime(value)
    else:
        parsed = dt_util.parse_date(value)
    if parsed is None:
        raise ValueError(value)
    return parsed


def _format_time(value: datetime | date | None) -> str | None:
    return None if value is None else value.isoformat()


def _as_local_datetime(value: datetime | date) -> datetime:
    if isinstance(value, datetime):
        return dt_util.as_local(value)
    return dt_util.start_of_local_day(value)
