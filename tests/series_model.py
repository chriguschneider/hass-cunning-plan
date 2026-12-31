"""Independent model of ADR-0004 for one series. Uses nothing of the integration.

A series is a list of parts, each an explicit list of days (expanded here), so
an edit without a new repetition only relabels or shifts days.
"""

from __future__ import annotations

import calendar as pycal
import copy
from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Zurich")
HORIZON = date(2028, 3, 1)
DAY = timedelta(days=1)
WD = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


def add_abs(value: datetime, delta: timedelta) -> datetime:
    """Local wall clock; ADR-0004 does not say wall or elapsed time."""
    return value + delta


def gap(a, b) -> timedelta:
    a, b = dt(a), dt(b)
    return b - a


def dt(v) -> datetime:
    return v if isinstance(v, datetime) else datetime.combine(v, time())


def dayof(v) -> date:
    return v.date() if isinstance(v, datetime) else v


@dataclass(frozen=True)
class Rule:
    freq: str
    interval: int = 1
    byday: tuple[int, ...] = ()
    count: int | None = None
    until: date | None = None

    def days(self, start: date) -> list[date]:
        out: list[date] = []
        limit = min(self.until or HORIZON, HORIZON)
        if self.freq == "DAILY":
            gen = (start + DAY * self.interval * i for i in range(2000))
        elif self.freq == "WEEKLY":
            monday = start - DAY * start.weekday()
            wds = sorted(self.byday) or [start.weekday()]
            gen = (
                monday + timedelta(days=7 * self.interval * w + d)
                for w in range(200)
                for d in wds
            )
        else:

            def months():
                for i in range(0, 60, self.interval):
                    y, m = divmod(start.year * 12 + start.month - 1 + i, 12)
                    if start.day <= pycal.monthrange(y, m + 1)[1]:
                        yield date(y, m + 1, start.day)

            gen = months()
        for d in gen:
            if d < start:
                continue
            if d > limit or (self.count and len(out) >= self.count):
                break
            out.append(d)
        return out

    def text(self, tod: time | None, until_style: str) -> str:
        parts = [f"FREQ={self.freq}"]
        if self.until:
            if tod is None:
                parts.append(f"UNTIL={self.until:%Y%m%d}")
            elif until_style == "z":
                end = datetime.combine(self.until, time(23, 59, 59), TZ).astimezone(UTC)
                parts.append(f"UNTIL={end:%Y%m%dT%H%M%SZ}")
            else:
                parts.append(f"UNTIL={datetime.combine(self.until, tod):%Y%m%dT%H%M%S}")
        if self.count:
            parts.append(f"COUNT={self.count}")
        if self.interval > 1:
            parts.append(f"INTERVAL={self.interval}")
        if self.byday:
            parts.append("BYDAY=" + ",".join(WD[d] for d in self.byday))
        return ";".join(parts)


@dataclass
class Occ:
    """What the calendar shows for one occurrence, times naive local."""

    start: object
    end: object
    summary: str
    description: str | None
    fields: dict
    progress: str = "planned"
    planned: tuple = (None, None)
    reason: str | None = None
    slot: object = None  # original start; None for a single event of its own

    def key(self):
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
    def recorded(self):
        return self.progress != "planned"


@dataclass
class Part:
    days: list[date]
    tod: time | None
    dur: timedelta  # wall clock
    summary: str
    description: str | None
    fields: dict
    first: date
    byday: bool = False
    monthly: bool = False
    tail: bool = False  # split off by "this and future"

    def slot(self, d: date):
        return d if self.tod is None else datetime.combine(d, self.tod)

    @property
    def start(self):
        return dt(self.slot(self.first))


@dataclass
class Model:
    parts: list[Part]
    deleted: set[date] = field(default_factory=set)
    overrides: dict = field(default_factory=dict)
    singles: list[Occ] = field(default_factory=list)
    # Days whose own component a "this and future" delete removed.
    ghosts: set[date] = field(default_factory=set)
    # Ends the integration showed for a planned night over a clock change
    # (docs/upstream.md: real elapsed time); accepted, then fixed.
    ends: dict = field(default_factory=dict)

    def copy(self):
        return copy.deepcopy(self)

    def occs(self) -> list[Occ]:
        out = []
        for p in self.parts:
            for d in p.days:
                s = p.slot(d)
                if s in self.overrides:
                    continue
                if d in self.deleted:
                    continue
                out.append(
                    Occ(
                        s,
                        self.ends.get(s, s + p.dur),
                        p.summary,
                        p.description,
                        dict(p.fields),
                        slot=s,
                    )
                )
        return [*out, *self.overrides.values(), *self.singles]

    def slots(self) -> list[Occ]:
        return sorted(
            (o for o in self.occs() if o.slot is not None), key=lambda o: dt(o.slot)
        )

    # single occurrences ---------------------------------------------------
    def put(self, old: Occ, new: Occ):
        if old.slot is None:
            self.singles[self.singles.index(old)] = new
        else:
            self.overrides[old.slot] = new

    def start_occ(self, o: Occ, at: datetime):
        if o.progress in ("running", "done"):
            return
        plan = o.planned if o.planned[0] else (o.start, o.end)
        end = dt(o.end)
        if at >= end:
            end = add_abs(at, gap(*plan))
        self.put(
            o,
            replace(o, start=at, end=end, progress="running", planned=plan, reason=None),
        )

    def finish_occ(self, o: Occ, at: datetime):
        if o.progress == "done":
            return
        plan = o.planned if o.planned[0] else (o.start, o.end)
        start = dt(o.start)
        end = max(at, add_abs(start, timedelta(minutes=1)))
        self.put(
            o,
            replace(o, start=start, end=end, progress="done", planned=plan, reason=None),
        )

    def skip_occ(self, o: Occ, reason):
        if o.progress == "skipped" and reason in (None, o.reason):
            return
        self.put(o, replace(o, progress="skipped", reason=reason))

    def update_occ(self, o: Occ, **changes):
        fields = {**o.fields, **changes.pop("fields", {})}
        self.put(o, replace(o, fields=fields, **changes))

    def delete_occ(self, o: Occ):
        if o.slot is None:
            self.singles.remove(o)
            return
        self.overrides.pop(o.slot, None)
        self.deleted.add(dayof(o.slot))

    # ranges ---------------------------------------------------------------
    def delete_from(self, slot):
        a = dt(slot)
        for p in self.parts:
            p.days = [d for d in p.days if dt(p.slot(d)) < a]
        self.parts = [p for p in self.parts if p.days]
        self.ghosts |= {dayof(k) for k in self.overrides if dt(k) >= a}
        self.overrides = {k: v for k, v in self.overrides.items() if dt(k) < a}

    def split(self, slot):
        a = dt(slot)
        parts = []
        for p in self.parts:
            head = [d for d in p.days if dt(p.slot(d)) < a]
            tail = [d for d in p.days if dt(p.slot(d)) >= a]
            if head and tail:
                parts += [
                    replace(p, days=head),
                    replace(
                        p, days=tail, first=tail[0], fields=dict(p.fields), tail=True
                    ),
                ]
            else:
                parts.append(p)
        self.parts = parts

    def edit(self, slot, *, times=None, rule: Rule | None = None, fields=None, **props):
        """``slot`` None = all; ``times`` only if they really are new."""
        if slot is not None:
            self.split(slot)
        a = None if slot is None else dt(slot)
        scope = [p for p in self.parts if a is None or p.start >= a]
        scope.sort(key=lambda p: p.start)
        for p in scope:
            for k, v in props.items():
                setattr(p, k, v)
            p.fields.update(fields or {})
        if times is None and rule is None:
            if slot is not None and slot in self.overrides:
                o = self.overrides[slot]
                self.overrides[slot] = replace(
                    o, fields={**o.fields, **(fields or {})}, **props
                )
            return
        for k in [k for k in self.overrides if a is None or dt(k) >= a]:
            o = self.overrides.pop(k)
            if o.recorded:
                self.singles.append(replace(o, slot=None))
                self.deleted.add(dayof(k))
        self.ends = {k: v for k, v in self.ends.items() if a is not None and dt(k) < a}
        anchor = scope[0].first if slot is None else dayof(slot)
        if times is not None:
            start, end = times
            offset = dayof(start) - anchor
            for p in scope:
                p.days = [d + offset for d in p.days]
                p.first += offset
                p.tod = start.time() if isinstance(start, datetime) else None
                p.dur = end - start
        if rule is not None:
            keep = scope[0]
            keep.days = rule.days(keep.first)
            keep.byday = bool(rule.byday)
            keep.monthly = rule.freq == "MONTHLY"
            self.parts = [p for p in self.parts if p not in scope or p is keep]
