"""An independent model of ADR-0004 for one series (``test_series_random.py``).

Uses nothing of the integration. A series is a list of parts, each an
explicit list of days, so an edit without a new repetition only relabels or
shifts days. Times are naive local, in ``TZ``.
"""

from __future__ import annotations

import calendar as pycal
import copy
from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Zurich")
HORIZON = date(2028, 3, 1)
DAY = timedelta(days=1)
WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]

Slot = datetime | date


def as_datetime(value: Slot) -> datetime:
    """A date as its midnight; a datetime as it is."""
    return value if isinstance(value, datetime) else datetime.combine(value, time())


def day_of(value: Slot) -> date:
    """The day of a date or a datetime."""
    return value.date() if isinstance(value, datetime) else value


@dataclass(frozen=True)
class Rule:
    """A repetition, expanded by hand."""

    freq: str
    interval: int = 1
    byday: tuple[int, ...] = ()
    count: int | None = None
    until: date | None = None

    def days(self, start: date) -> list[date]:
        """Every day the rule gives from ``start`` on, up to ``HORIZON``."""
        found: list[date] = []
        limit = min(self.until or HORIZON, HORIZON)
        if self.freq == "DAILY":
            candidates: Any = (start + DAY * self.interval * i for i in range(2000))
        elif self.freq == "WEEKLY":
            monday = start - DAY * start.weekday()
            weekdays = sorted(self.byday) or [start.weekday()]
            candidates = (
                monday + timedelta(days=7 * self.interval * week + weekday)
                for week in range(200)
                for weekday in weekdays
            )
        else:
            candidates = self._months(start)
        for day in candidates:
            if day < start:
                continue
            if day > limit or (self.count and len(found) >= self.count):
                break
            found.append(day)
        return found

    def _months(self, start: date):
        for i in range(0, 60, self.interval):
            year, month = divmod(start.year * 12 + start.month - 1 + i, 12)
            if start.day <= pycal.monthrange(year, month + 1)[1]:
                yield date(year, month + 1, start.day)

    def text(self, tod: time | None, until_style: str) -> str:
        """The ``RRULE``; ``until_style`` "z" writes ``UNTIL`` in UTC."""
        parts = [f"FREQ={self.freq}"]
        if self.until:
            if tod is None:
                parts.append(f"UNTIL={self.until:%Y%m%d}")
            elif until_style == "z":
                end = datetime.combine(self.until, time(23, 59, 59), TZ)
                parts.append(f"UNTIL={end.astimezone(UTC):%Y%m%dT%H%M%SZ}")
            else:
                parts.append(f"UNTIL={datetime.combine(self.until, tod):%Y%m%dT%H%M%S}")
        if self.count:
            parts.append(f"COUNT={self.count}")
        if self.interval > 1:
            parts.append(f"INTERVAL={self.interval}")
        if self.byday:
            parts.append("BYDAY=" + ",".join(WEEKDAYS[d] for d in self.byday))
        return ";".join(parts)


@dataclass
class Occ:
    """What the calendar shows for one occurrence, times naive local."""

    start: Slot
    end: Slot
    summary: str
    description: str | None
    fields: dict[str, Any]
    progress: str = "planned"
    planned: tuple[Any, Any] = (None, None)
    reason: str | None = None
    slot: Slot | None = None  # the original start; None for a single event

    def key(self) -> tuple[Any, ...]:
        """Everything the comparison looks at."""
        return (
            self.start,
            self.end,
            self.summary,
            self.description,
            tuple(sorted(self.fields.items())),
            self.progress,
            self.planned,
            self.reason,
            self.slot,
        )

    @property
    def recorded(self) -> bool:
        """Running, done or skipped."""
        return self.progress != "planned"


@dataclass
class Part:
    """Days of the series with the same time, length and properties."""

    days: list[date]
    tod: time | None  # None: all day
    length: timedelta  # wall clock
    summary: str
    description: str | None
    fields: dict[str, Any]
    first: date
    byday: bool = False
    monthly: bool = False
    tail: bool = False  # split off by "this and future"

    def slot(self, day: date) -> Slot:
        """The original start of the occurrence on ``day``."""
        return day if self.tod is None else datetime.combine(day, self.tod)

    @property
    def start(self) -> datetime:
        """The start of the part's first day."""
        return as_datetime(self.slot(self.first))


@dataclass
class Model:
    """One series, its overrides and the single events split off from it."""

    parts: list[Part]
    deleted: set[date] = field(default_factory=set)
    overrides: dict[Slot, Occ] = field(default_factory=dict)
    singles: list[Occ] = field(default_factory=list)
    # Ends the calendar showed for a planned night over a clock change, if
    # elapsed instead of wall-clock time; accepted, then kept.
    ends: dict[Slot, Slot] = field(default_factory=dict)

    def copy(self) -> Model:
        """A deep copy."""
        return copy.deepcopy(self)

    def occurrences(self) -> list[Occ]:
        """Everything the calendar should show."""
        found = []
        for part in self.parts:
            for day in part.days:
                slot = part.slot(day)
                if slot in self.overrides or day in self.deleted:
                    continue
                found.append(
                    Occ(
                        slot,
                        self.ends.get(slot, slot + part.length),
                        part.summary,
                        part.description,
                        dict(part.fields),
                        slot=slot,
                    )
                )
        return [*found, *self.overrides.values(), *self.singles]

    def slots(self) -> list[Occ]:
        """The occurrences of the series, by original start."""
        return sorted(
            (o for o in self.occurrences() if o.slot is not None),
            key=lambda o: as_datetime(o.slot),
        )

    # --- single occurrences ----------------------------------------------------

    def put(self, old: Occ, new: Occ) -> None:
        """Replace ``old`` by ``new``."""
        if old.slot is None:
            self.singles[self.singles.index(old)] = new
        else:
            self.overrides[old.slot] = new

    def start_occ(self, occ: Occ, at: datetime) -> None:
        """``start_event`` (ADR-0004)."""
        if occ.progress in ("running", "done"):
            return
        plan = occ.planned if occ.planned[0] else (occ.start, occ.end)
        end = as_datetime(occ.end)
        if at >= end:
            end = at + (as_datetime(plan[1]) - as_datetime(plan[0]))
        self.put(
            occ,
            replace(
                occ, start=at, end=end, progress="running", planned=plan, reason=None
            ),
        )

    def finish_occ(self, occ: Occ, at: datetime) -> None:
        """``finish_event`` (ADR-0004)."""
        if occ.progress == "done":
            return
        plan = occ.planned if occ.planned[0] else (occ.start, occ.end)
        start = as_datetime(occ.start)
        end = max(at, start + timedelta(minutes=1))
        self.put(
            occ,
            replace(
                occ, start=start, end=end, progress="done", planned=plan, reason=None
            ),
        )

    def skip_occ(self, occ: Occ, reason: str | None) -> None:
        """``skip_event`` (ADR-0004)."""
        if occ.progress == "skipped" and reason in (None, occ.reason):
            return
        self.put(occ, replace(occ, progress="skipped", reason=reason))

    def update_occ(self, occ: Occ, **changes: Any) -> None:
        """``update_event`` of one occurrence."""
        fields = {**occ.fields, **changes.pop("fields", {})}
        self.put(occ, replace(occ, fields=fields, **changes))

    def delete_occ(self, occ: Occ) -> None:
        """``delete_event`` of one occurrence."""
        if occ.slot is None:
            self.singles.remove(occ)
            return
        self.overrides.pop(occ.slot, None)
        self.deleted.add(day_of(occ.slot))

    # --- ranges ------------------------------------------------------------------

    def delete_from(self, slot: Slot) -> None:
        """Delete "this and future", recorded occurrences too."""
        anchor = as_datetime(slot)
        for part in self.parts:
            part.days = [d for d in part.days if as_datetime(part.slot(d)) < anchor]
        self.parts = [p for p in self.parts if p.days]
        self.overrides = {
            k: v for k, v in self.overrides.items() if as_datetime(k) < anchor
        }

    def split(self, slot: Slot) -> None:
        """Split the part that holds ``slot`` before it."""
        anchor = as_datetime(slot)
        parts = []
        for part in self.parts:
            head = [d for d in part.days if as_datetime(part.slot(d)) < anchor]
            tail = [d for d in part.days if as_datetime(part.slot(d)) >= anchor]
            if head and tail:
                parts += [
                    replace(part, days=head),
                    replace(
                        part,
                        days=tail,
                        first=tail[0],
                        fields=dict(part.fields),
                        tail=True,
                    ),
                ]
            else:
                parts.append(part)
        self.parts = parts

    def edit(
        self,
        slot: Slot | None,
        *,
        times: tuple[Slot, Slot] | None = None,
        rule: Rule | None = None,
        fields: dict[str, Any] | None = None,
        **props: Any,
    ) -> None:
        """Edit "all" (``slot`` None) or "this and future".

        ``times`` only if they really are new.
        """
        if slot is not None:
            self.split(slot)
        anchor_at = None if slot is None else as_datetime(slot)
        scope = [p for p in self.parts if anchor_at is None or p.start >= anchor_at]
        scope.sort(key=lambda p: p.start)
        for part in scope:
            for key, value in props.items():
                setattr(part, key, value)
            part.fields.update(fields or {})
        if times is None and rule is None:
            if slot is not None and slot in self.overrides:
                occ = self.overrides[slot]
                self.overrides[slot] = replace(
                    occ, fields={**occ.fields, **(fields or {})}, **props
                )
            return
        anchor = scope[0].first if slot is None else day_of(slot)
        # A move by days takes the deleted days of the days it moves along;
        # a new repetition keeps them by date (issue #55).
        moving: set[date] = set()
        if times is not None and rule is None:
            moving = {d for p in scope for d in p.days if d in self.deleted}
        detached = set()
        for key in [
            k
            for k in self.overrides
            if anchor_at is None or as_datetime(k) >= anchor_at
        ]:
            occ = self.overrides.pop(key)
            if occ.recorded:
                self.singles.append(replace(occ, slot=None))
                detached.add(day_of(key))
        self.ends = {
            k: v
            for k, v in self.ends.items()
            if anchor_at is not None and as_datetime(k) < anchor_at
        }
        if times is not None:
            start, end = times
            offset = day_of(start) - anchor
            self.deleted = (self.deleted - moving) | {d + offset for d in moving}
            for part in scope:
                part.days = [d + offset for d in part.days]
                part.first += offset
                part.tod = start.time() if isinstance(start, datetime) else None
                part.length = as_datetime(end) - as_datetime(start)
        self.deleted |= detached
        if rule is not None:
            keep = scope[0]
            keep.days = rule.days(keep.first)
            keep.byday = bool(rule.byday)
            keep.monthly = rule.freq == "MONTHLY"
            self.parts = [p for p in self.parts if p not in scope or p is keep]
