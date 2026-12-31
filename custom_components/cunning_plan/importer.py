"""Copy a Local Calendar into a typed calendar (ADR-0002).

The source file is only read. The copy goes through the same ``ical`` model
the store uses, so series, ``EXDATE``, moved occurrences, descriptions,
locations and foreign ``X-`` properties come across as they are
(docs/upstream.md). Reading and writing run in the executor.
"""

from __future__ import annotations

from pathlib import Path

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from ical.calendar_stream import IcsCalendarStream
from ical.exceptions import CalendarParseError

from .const import (
    CONF_STORAGE_KEY,
    LOCAL_CALENDAR_FILE,
    STORAGE_DIR,
)
from .model import Metadata, find_metadata_property, replace_metadata
from .store import PRODID, CalendarFileError, components_closed, write_file


def source_path(hass: HomeAssistant, entry: ConfigEntry) -> Path:
    """Return the file of a Local Calendar entry."""
    return Path(
        hass.config.path(
            STORAGE_DIR,
            LOCAL_CALENDAR_FILE.format(storage_key=entry.data[CONF_STORAGE_KEY]),
        )
    )


async def async_import(
    hass: HomeAssistant, source: Path, target: Path, default_type: str | None
) -> int:
    """Copy ``source`` to ``target`` and return how many events it holds.

    Raises ``CalendarFileError`` if the source cannot be read or parsed; the
    target is not touched then.
    """
    return await hass.async_add_executor_job(
        copy_calendar, source, target, default_type
    )


def copy_calendar(source: Path, target: Path, default_type: str | None) -> int:
    """Blocking part of ``async_import``.

    Events, overrides included, get ``default_type`` unless they already
    carry typed metadata. A series with moved occurrences counts once.
    """
    try:
        content = source.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as err:
        raise CalendarFileError(f"Cannot read {source.name}: {err}") from err
    if content.strip() and not components_closed(content):
        raise CalendarFileError(f"Cannot parse {source.name}: cut off")
    try:
        calendar = IcsCalendarStream.calendar_from_ics(content)
    except (CalendarParseError, ValueError) as err:
        raise CalendarFileError(f"Cannot parse {source.name}: {err}") from err

    calendar.prodid = PRODID
    if default_type:
        for event in calendar.events:
            if find_metadata_property(event.extras) is None:
                event.extras = replace_metadata(
                    event.extras, Metadata(event_type=default_type)
                )
    write_file(target, IcsCalendarStream.calendar_to_ics(calendar))
    return len({event.uid for event in calendar.events})
