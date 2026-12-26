"""One iCalendar file per calendar (ADR-0002).

Reading, changing and writing run in the executor: a big file is too slow
for the event loop on small hardware (docs/upstream.md). Changes are
serialised by a lock per calendar, and every write replaces the file
atomically. A file that cannot be parsed is never written again.
"""

from __future__ import annotations

import asyncio
import contextlib
import os
import tempfile
from collections.abc import Callable
from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.exceptions import CalendarParseError

from .const import STORAGE_DIR, STORAGE_FILE, STORAGE_GLOB

PRODID = "-//hass-typed-calendar//typed_calendar 1.0//EN"


class CalendarFileError(HomeAssistantError):
    """A calendar file exists but cannot be read or parsed."""


def calendar_path(hass: HomeAssistant, subentry_id: str) -> Path:
    """Return the file of one calendar subentry."""
    return Path(
        hass.config.path(STORAGE_DIR, STORAGE_FILE.format(subentry_id=subentry_id))
    )


class CalendarStore:
    """The file of one calendar and its parsed content."""

    def __init__(self, hass: HomeAssistant, path: Path) -> None:
        """Initialize the store; nothing is read until ``async_load``."""
        self._hass = hass
        self.path = path
        self.calendar: Calendar | None = None
        self._lock = asyncio.Lock()

    async def async_load(self) -> Calendar:
        """Read and parse the file; a missing file is an empty calendar.

        Raises ``CalendarFileError`` and leaves ``calendar`` unset if the file
        cannot be read or parsed, so nothing is ever written over it.
        """
        async with self._lock:
            calendar = await self._hass.async_add_executor_job(self._load)
            self.calendar = calendar
            return calendar

    async def async_change[T](self, change: Callable[[Calendar], T]) -> T:
        """Apply ``change`` to the calendar and write the file.

        ``change`` runs in the executor. If it raises, nothing is written.
        """
        async with self._lock:
            if (calendar := self.calendar) is None:
                raise CalendarFileError(f"{self.path.name} is not loaded")
            return await self._hass.async_add_executor_job(
                self._change, calendar, change
            )

    def _load(self) -> Calendar:
        try:
            content = self.path.read_text(encoding="utf-8")
        except FileNotFoundError:
            content = ""
        except (OSError, UnicodeDecodeError) as err:
            raise CalendarFileError(f"Cannot read {self.path.name}: {err}") from err
        try:
            calendar = IcsCalendarStream.calendar_from_ics(content)
        except (CalendarParseError, ValueError) as err:
            raise CalendarFileError(f"Cannot parse {self.path.name}: {err}") from err
        calendar.prodid = PRODID
        return calendar

    def _change[T](self, calendar: Calendar, change: Callable[[Calendar], T]) -> T:
        result = change(calendar)
        self._write(IcsCalendarStream.calendar_to_ics(calendar))
        return result

    def _write(self, content: str) -> None:
        """Write to a temporary file next to the target, then replace it."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(
            dir=self.path.parent, prefix=f".{self.path.name}.", suffix=".tmp"
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="") as file:
                file.write(content)
                file.flush()
                os.fsync(file.fileno())
            os.replace(tmp, self.path)
        except BaseException:
            with contextlib.suppress(OSError):
                os.unlink(tmp)
            raise


def remove_all_files(hass: HomeAssistant) -> None:
    """Delete every calendar file, also of calendars removed earlier.

    Runs in the executor, when the whole integration is removed.
    """
    for path in Path(hass.config.path(STORAGE_DIR)).glob(STORAGE_GLOB):
        path.unlink(missing_ok=True)
