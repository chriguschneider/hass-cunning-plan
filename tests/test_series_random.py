"""Random sequences of series changes against an independent model (ADR-0004).

Each sequence creates one series through the actions, then applies up to six
random steps (start, finish, skip, update, delete one occurrence, edit "all"
or "this and future", delete "this and future"), through the actions or the
calendar panel's entity methods. After every step the calendar must show what
``series_model.py`` says, give no occurrence id twice and keep records off
every series component; after the last one it must read the same from its
file.

The seeds are fixed: ``range(SERIES_RANDOM_RUNS)``, 300 by default. Set the
environment variable to a larger number for a longer run. A failing sequence
is shrunk to a short reproduction, which the assertion message prints.
"""

from __future__ import annotations

import collections
import os
import random
from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from ical.calendar import Calendar
from ical.types import Recur
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.cunning_plan.calendar import CunningPlanEntity
from custom_components.cunning_plan.const import DOMAIN
from custom_components.cunning_plan.model import read_metadata
from custom_components.cunning_plan.store import CalendarStore

from .series_model import TZ, Model, Occ, Part, Rule, as_datetime, day_of

RUNS = int(os.environ.get("SERIES_RANDOM_RUNS", "300"))
ALEX = "calendar.alex"
WINDOW = (datetime(2026, 12, 1, tzinfo=TZ), datetime(2027, 9, 1, tzinfo=TZ))
SINGLE_STEPS = ("start", "finish", "skip", "update", "delete")


def _subentry(subentry_id: str, kind: str, title: str, **data: Any) -> ConfigSubentry:
    return ConfigSubentry(
        data=MappingProxyType(data),
        subentry_id=subentry_id,
        subentry_type=kind,
        title=title,
        unique_id=None,
    )


@pytest.fixture
async def entity(hass: HomeAssistant) -> CunningPlanEntity:
    """Alex's calendar with a mowing type that has two text fields."""
    await hass.config.async_set_time_zone("Europe/Zurich")
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    rows = [{"key": k, "name": k, "kind": "text"} for k in ("note", "mood")]
    for subentry in (
        _subentry("t1", "event_type", "Mow", key="mow", name="Mow", fields=rows),
        _subentry(
            "alex", "calendar", "Alex", name="Alex", types=[], default_type="mow"
        ),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    found = hass.data[DATA_COMPONENT].get_entity(ALEX)
    assert isinstance(found, CunningPlanEntity)
    return found


def naive(value: Any) -> Any:
    """An aware datetime as naive local time; anything else as it is."""
    if isinstance(value, datetime) and value.tzinfo:
        return value.astimezone(TZ).replace(tzinfo=None)
    return value


def slot_of(recurrence_id: str | None) -> datetime | date | None:
    """The original start a recurrence id names."""
    if recurrence_id is None:
        return None
    if "T" in recurrence_id:
        return datetime.strptime(recurrence_id, "%Y%m%dT%H%M%S")
    return datetime.strptime(recurrence_id, "%Y%m%d").date()


class Mismatch(Exception):
    """The calendar shows something else than the model."""


class Runner:
    """Applies steps to the integration and to the model."""

    def __init__(self, hass: HomeAssistant, entity: CunningPlanEntity) -> None:
        """Drive ``entity``."""
        self.hass = hass
        self.entity = entity
        self.log: list[tuple[str, Any]] = []
        self.uid = ""
        self.steps = 0
        self.events: list[Any] = []  # what the last comparison read

    async def act(self, service: str, **data: Any) -> Any:
        """Call an action of the integration on Alex's calendar."""
        self.log.append((service, data))
        return await self.hass.services.async_call(
            DOMAIN,
            service,
            {"entity_id": ALEX, **data},
            blocking=True,
            return_response=service
            in ("create_event", "start_event", "finish_event", "skip_event"),
        )

    async def raw(self) -> list[Any]:
        """The calendar's events in the window."""
        return await self.entity.async_get_events(self.hass, *WINDOW)

    @staticmethod
    def occ(event: Any) -> Occ:
        """One shown event in the model's terms."""
        return Occ(
            naive(event.start),
            naive(event.end),
            event.summary,
            event.description,
            dict(event.fields),
            event.progress,
            (naive(event.planned_start), naive(event.planned_end)),
            event.reason,
            slot_of(event.recurrence_id),
        )

    async def reloaded(self) -> list[str]:
        """What the calendar shows after reading its file again."""
        store = CalendarStore(self.hass, self.entity._store.path)
        await store.async_load()
        live = self.entity._store.calendar
        self.entity._store.calendar = store.calendar
        try:
            return sorted(str((self.occ(e).key(), e.uid)) for e in await self.raw())
        finally:
            self.entity._store.calendar = live

    # --- the series ------------------------------------------------------------

    async def create(self, base: dict[str, Any]) -> Model:
        """Create the series on an empty calendar."""
        self.entity._store.calendar = Calendar()
        rule = Rule(**base["rule"])
        first, tod, length = base["first"], base["tod"], base["length"]
        data: dict[str, Any] = {
            "summary": "Base",
            "rrule": rule.text(tod, base["until_style"]),
            "fields": {"note": "n0"},
        }
        if tod is None:
            data |= {"start_date": first, "end_date": first + length}
        else:
            start = datetime.combine(first, tod)
            data |= {"start_date_time": start, "end_date_time": start + length}
        self.uid = (await self.act("create_event", **data))["uid"]
        return Model(
            [
                Part(
                    rule.days(first),
                    tod,
                    length,
                    "Base",
                    None,
                    {"note": "n0"},
                    first,
                    bool(rule.byday),
                    rule.freq == "MONTHLY",
                )
            ]
        )

    # --- one step ------------------------------------------------------------------

    async def step(self, model: Model, op: dict[str, Any]) -> Model | None:
        """Apply ``op``; return the expected model, or None if it does not apply."""
        kind = op["op"]
        expected = model.copy()
        lo, hi = (w.replace(tzinfo=None) for w in WINDOW)
        singles = sorted(expected.singles, key=lambda o: as_datetime(o.start))
        slots = [
            o
            for o in expected.slots()
            if lo < as_datetime(o.slot) < hi - timedelta(days=60)
        ]
        pool = singles if op.get("single") else slots
        if not pool:
            return None
        occ = pool[op["ref"] % len(pool)]
        part = next(
            (
                p
                for p in expected.parts
                if occ.slot is not None
                and day_of(occ.slot) in p.days
                and p.slot(day_of(occ.slot)) == occ.slot
            ),
            None,
        )
        if self.ambiguous(expected, op, occ):
            return None
        by_key: dict[Any, Any] = {}
        for event in self.events:  # as the last comparison read them
            by_key.setdefault(self.occ(event).key(), event)
        event = by_key[occ.key()]
        ids = {"uid": event.uid}
        if event.recurrence_id:
            ids["recurrence_id"] = event.recurrence_id
        panel = op.get("via") == "panel"

        if kind in ("start", "finish"):
            at = as_datetime(occ.start) + timedelta(minutes=op["delta"])
            if naive(at.replace(tzinfo=TZ).astimezone(UTC)) != at:
                return None  # in the hour the clock skips
            getattr(expected, f"{kind}_occ")(occ, at)
            await self.act(f"{kind}_event", **ids, time=at)
        elif kind == "skip":
            expected.skip_occ(occ, op.get("reason"))
            reason = {"reason": op["reason"]} if op.get("reason") else {}
            await self.act("skip_event", **ids, **reason)
        elif kind == "update":
            if not await self.update(expected, op, occ, event, ids, panel):
                return None
        elif kind == "delete":
            expected.delete_occ(occ)
            if panel:
                self.log.append(("panel delete", ids))
                await self.entity.async_delete_event(**ids)
            else:
                await self.act("delete_event", **ids)
        elif kind == "delete_from":
            assert occ.slot is not None
            expected.delete_from(occ.slot)
            if panel:
                self.log.append(("panel delete", ids | {"range": "THISANDFUTURE"}))
                await self.entity.async_delete_event(
                    **ids, recurrence_range="THISANDFUTURE"
                )
            else:
                await self.act("delete_event", **ids, recurrence_range="THISANDFUTURE")
        elif not await self.edit(expected, op, occ, part, event, ids, panel):
            return None
        return expected

    async def update(
        self,
        expected: Model,
        op: dict[str, Any],
        occ: Occ,
        event: Any,
        ids: dict[str, Any],
        panel: bool,
    ) -> bool:
        """``update_event`` of one occurrence or single event."""
        changes: dict[str, Any] = {}
        for key in ("summary", "description"):
            if op.get(key):
                changes[key] = op[key]
        if op.get("fields") and not panel:
            changes["fields"] = op["fields"]
        if op.get("reset") and not panel:
            changes |= {"progress": "planned", "planned": (None, None), "reason": None}
        if op.get("move") is not None:
            if isinstance(occ.start, datetime):
                start: Any = occ.start + timedelta(minutes=op["move"])
                end: Any = start + timedelta(minutes=op["length"])
            else:
                start = occ.start + timedelta(days=op["move"] // 200)
                end = start + timedelta(days=1)
            changes |= {"start": start, "end": end}
        if not changes:
            return False
        expected.update_occ(occ, **dict(changes))
        if panel:
            await self.panel(event, changes, ids.get("recurrence_id"), None)
            return True
        data = {
            k: changes[k] for k in ("summary", "description", "fields") if k in changes
        }
        if "progress" in changes:
            data["progress"] = "planned"
        if "start" in changes:
            data |= self.times(changes["start"], changes["end"])
        await self.act("update_event", **ids, **data)
        return True

    @staticmethod
    def times(start: Any, end: Any) -> dict[str, Any]:
        """Start and end in the words of the actions."""
        if isinstance(start, datetime):
            return {"start_date_time": start, "end_date_time": end}
        return {"start_date": start, "end_date": end}

    async def panel(
        self,
        event: Any,
        changes: dict[str, Any],
        recurrence_id: str | None,
        recurrence_range: str | None,
        rrule: str | None = None,
    ) -> None:
        """Edit like the calendar panel: it sends the whole event."""
        sent: dict[str, Any] = {
            "summary": changes.get("summary", event.summary),
            "dtstart": changes.get("start", event.start),
            "dtend": changes.get("end", event.end),
        }
        for key in ("dtstart", "dtend"):
            if isinstance(sent[key], datetime) and sent[key].tzinfo is None:
                sent[key] = sent[key].replace(tzinfo=TZ)
        if description := changes.get("description", event.description):
            sent["description"] = description
        if rrule or event.rrule:
            sent["rrule"] = rrule or event.rrule
        self.log.append(
            (
                "panel update",
                {"event": sent, "rid": recurrence_id, "range": recurrence_range},
            )
        )
        whole = recurrence_id is None and recurrence_range == "ALL"
        await self.entity.async_update_event(
            self.uid if whole else event.uid,
            sent,
            recurrence_id=recurrence_id,
            recurrence_range=None if recurrence_range == "ALL" else recurrence_range,
        )

    async def edit(
        self,
        expected: Model,
        op: dict[str, Any],
        occ: Occ,
        part: Part | None,
        event: Any,
        ids: dict[str, Any],
        panel: bool,
    ) -> bool:
        """Edit "all" or "this and future"; False if the step does not apply."""
        whole = op["op"] == "edit_all"
        if whole:
            # The given times describe the first day of the series.
            first = min(expected.parts, key=lambda p: p.start)
            anchor = first.slot(first.first)
            slot = None
            current = expected.overrides.get(anchor)
            base = first
        else:
            assert occ.slot is not None and part is not None
            anchor = slot = occ.slot
            current = expected.overrides.get(slot)
            base = part
        changes = {k: op[k] for k in ("summary", "description") if op.get(k)}
        fields = op.get("fields") if not panel else None
        times = None
        if op.get("times"):
            given = op["times"]
            offset = timedelta(days=given.get("offset", 0))
            if base.tod is None and not given.get("timed"):
                start: Any = anchor + offset
                end: Any = start + timedelta(days=given["days"])
            else:
                start = datetime.combine(day_of(anchor) + offset, given["tod"])
                end = start + given["length"]
            shown_now = [(anchor, anchor + base.length)]
            if current:
                shown_now.append((current.start, current.end))
            if (start, end) in shown_now:
                return False
            times = (start, end)
        rule = None
        text = None
        if op.get("rule"):
            spec = dict(op["rule"])
            begin = day_of(times[0]) if times else day_of(anchor)
            if spec.pop("weekdays", None):
                spec["byday"] = tuple(
                    sorted({begin.weekday(), (begin.weekday() + 3) % 7})
                )
            if spec.get("until"):
                spec["until"] = begin + timedelta(days=spec["until"])
            rule = Rule(**spec)
            if times:
                tod = times[0].time() if isinstance(times[0], datetime) else None
            else:
                tod = base.tod
            if (
                panel
                and rule.until
                and base.tod is None
                and (
                    (times and tod is not None)
                    or (current and isinstance(current.start, datetime))
                )
            ):
                return False  # a DATE UNTIL with a time, see below
            text = rule.text(tod, op["until_style"])
            if tod is not None or times is None or base.tod is None:
                now = [
                    e.rrule
                    for e in self.events
                    if e.rrule
                    and e.uid == self.uid
                    and slot_of(e.recurrence_id) in {base.slot(d) for d in base.days}
                ]
                if not now:
                    return False
                if Recur.from_rrule(text).as_rrule_str() == now[0]:
                    rule = None  # the repetition the part already has
            if rule is not None and not whole and rule.count:
                stored = [
                    Recur.from_rrule(e.rrule).count
                    for e in self.events
                    if e.rrule
                    and e.uid == self.uid
                    and slot_of(e.recurrence_id) in {base.slot(d) for d in base.days}
                ]
                if stored and stored[0] == rule.count:
                    # The part's own count keeps its total (#224, case 5);
                    # the model takes a rule as sent, test_series.py covers it.
                    return False
        if not (changes or fields or times or rule):
            return False
        if panel:
            shown = event
            if whole:
                hits = [
                    e
                    for e in self.events
                    if e.uid == self.uid and slot_of(e.recurrence_id) == anchor
                ]
                if not hits:
                    return False
                shown = hits[0]
            sent = dict(changes)
            if (
                times
                and isinstance(times[0], datetime) != isinstance(shown.start, datetime)
                and "UNTIL" in (shown.rrule or "")
                and not text
            ):
                return False  # iCalendar refuses a DATE UNTIL with a time
            if times:
                sent |= {"start": times[0], "end": times[1]}
            # The panel sends everything, so title and description go along.
            full = {"summary": sent.get("summary", shown.summary)}
            if description := sent.get("description", shown.description):
                full["description"] = description
            expected.edit(slot, times=times, rule=rule, **full)
            await self.panel(
                shown,
                sent,
                None if whole else ids["recurrence_id"],
                "ALL" if whole else "THISANDFUTURE",
                text,
            )
            return True
        expected.edit(slot, times=times, rule=rule, fields=fields, **changes)
        data = dict(changes)
        if fields:
            data["fields"] = fields
        if times:
            data |= self.times(*times)
        if text:
            data["rrule"] = text
        if whole:
            await self.act("update_event", uid=self.uid, **data)
        else:
            await self.act(
                "update_event", **ids, recurrence_range="THISANDFUTURE", **data
            )
        return True

    @staticmethod
    def ambiguous(expected: Model, op: dict[str, Any], occ: Occ) -> bool:
        """Steps the model does not decide."""
        given = op.get("times") or {}
        if given.get("offset") and any(p.byday for p in expected.parts):
            # A BYDAY rule follows to the new weekday or is refused; the
            # model knows neither (test_series.py covers both).
            return True
        if offset := given.get("offset"):
            if any(p.monthly for p in expected.parts) and not op.get("rule"):
                if any(
                    p.first.day + offset not in range(1, 29) for p in expected.parts
                ):
                    return True  # another day of the month, not a day count
            if op["op"] == "edit_from" and offset < 0:
                assert occ.slot is not None
                earlier = [
                    d for p in expected.parts for d in p.days if d < day_of(occ.slot)
                ]
                if earlier and day_of(occ.slot) + timedelta(days=offset) <= max(
                    earlier
                ):
                    return True  # moved onto the earlier days by the user
        return False

    # --- comparing -------------------------------------------------------------

    async def compare(self, model: Model) -> None:
        """Raise ``Mismatch`` unless the calendar shows what ``model`` says."""
        lo, hi = (w.replace(tzinfo=None) for w in WINDOW)
        pad = timedelta(days=3)
        events = await self.raw()
        want = [
            o for o in model.occurrences() if lo + pad < as_datetime(o.start) < hi - pad
        ]
        got = [
            o
            for o in map(self.occ, events)
            if lo + pad < as_datetime(o.start) < hi - pad
        ]
        # A planned night over a clock change may end by elapsed time.
        free = {o.key() for o in got}
        for occ in want:
            if occ.slot is None or occ.slot in model.overrides or occ.key() in free:
                continue
            offsets = [
                as_datetime(x).replace(tzinfo=TZ).utcoffset()
                for x in (occ.start, occ.end)
            ]
            if offsets[0] == offsets[1]:
                continue
            for hours in (-1, 1):
                end = as_datetime(occ.end) + timedelta(hours=hours)
                if Occ(**{**occ.__dict__, "end": end}).key() in free:
                    model.ends[occ.slot] = end
                    occ.end = end
        wanted = collections.Counter(o.key() for o in want)
        showing = collections.Counter(o.key() for o in got)
        if wanted != showing:
            missing = sorted(map(str, (wanted - showing).elements()))
            extra = sorted(map(str, (showing - wanted).elements()))
            raise Mismatch(f"missing {missing[:4]}, extra {extra[:4]}")
        ids = collections.Counter((e.uid, e.recurrence_id) for e in events)
        if max(ids.values(), default=1) > 1:
            raise Mismatch(f"duplicate id {ids.most_common(1)}")
        self.events = events
        for component in self.entity._store.calendar.events:
            if component.rrule is None:
                continue
            metadata = read_metadata(component.extras)
            assert metadata is not None
            if (
                metadata.progress != "planned"
                or metadata.reason
                or metadata.planned_start
            ):
                raise Mismatch("a series component carries a record")

    async def run(
        self, base: dict[str, Any], ops: list[dict[str, Any]]
    ) -> tuple[int, str] | None:
        """None, or the index of the failing step and what went wrong."""
        self.log = []
        self.steps = 0
        model = await self.create(base)
        try:
            await self.compare(model)
        except Mismatch as err:
            return -1, f"create: {err}"
        for index, op in enumerate(ops):
            path = self.entity._store.path
            file_before = path.read_bytes()
            try:
                expected = await self.step(model, op)
            except Exception as err:  # noqa: BLE001 - every refusal is a finding
                # The store swaps in a change only after writing it.
                if file_before != path.read_bytes():
                    return index, f"refused but changed: {err!r}"
                return index, f"refused {type(err).__name__}: {err}"
            if expected is None:
                continue
            self.steps += 1
            model = expected
            try:
                await self.compare(model)
            except Mismatch as err:
                return index, str(err)
        live = sorted(str((self.occ(e).key(), e.uid)) for e in self.events)
        if live != await self.reloaded():
            return len(ops) - 1, "reads differently after a reload"
        return None


# --- generating ------------------------------------------------------------------


def random_rule(rnd: random.Random, first: date | None) -> dict[str, Any]:
    """A rule for a new series (``first``) or for an edit (None)."""
    shape = rnd.choice(["daily", "daily", "weekly", "weekly", "byday", "bi", "monthly"])
    spec: dict[str, Any] = {
        "daily": {"freq": "DAILY"},
        "weekly": {"freq": "WEEKLY"},
        "byday": {"freq": "WEEKLY"},
        "bi": {"freq": "WEEKLY", "interval": 2},
        "monthly": {"freq": "MONTHLY"},
    }[shape]
    step = {"daily": 1, "weekly": 7, "byday": 4, "bi": 14, "monthly": 31}[shape]
    end = rnd.choice(["count", "count", "until", "endless"])
    number = rnd.randint(3, 9)
    if end == "count":
        spec["count"] = number
    elif end == "until":
        # For an edit, days after the edit's first day.
        spec["until"] = (
            step * number if first is None else first + timedelta(days=step * number)
        )
    if shape == "byday":
        if first is None:
            spec["weekdays"] = True
        else:
            spec["byday"] = tuple(
                sorted({first.weekday(), *rnd.sample(range(7), rnd.randint(1, 2))})
            )
    return spec


# Times of day and lengths: day, nights over midnight and over a clock
# change, and midnight itself.
TIMES = [
    (time(9), timedelta(hours=1)),
    (time(21), timedelta(hours=10)),
    (time(22, 30), timedelta(hours=8)),
    (time(23, 30), timedelta(hours=1)),
    (time(0, 0), timedelta(minutes=30)),
    (time(6), timedelta(hours=2)),
]
# Plain days, the nights before both clock changes of 2027 and month ends.
FIRST_DAYS = [
    date(2027, 1, 11),
    date(2027, 3, 23),
    date(2027, 3, 24),
    date(2027, 1, 26),
    date(2027, 2, 24),
]
STEPS = [
    "start",
    "start",
    "finish",
    "finish",
    "skip",
    "update",
    "update",
    "delete",
    "edit_all",
    "edit_all",
    "edit_all",
    "edit_from",
    "edit_from",
    "edit_from",
    "edit_from",
    "delete_from",
]


def generate(seed: int) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """The series and the steps of one sequence."""
    rnd = random.Random(seed)
    first = rnd.choice(FIRST_DAYS)
    if rnd.random() < 0.25:
        tod, length = None, timedelta(days=rnd.choice([1, 1, 2]))
    else:
        tod, length = rnd.choice(TIMES)
    base = {
        "first": first,
        "tod": tod,
        "length": length,
        "rule": random_rule(rnd, first),
        "until_style": rnd.choice(["z", "f"]),
    }
    ops: list[dict[str, Any]] = []
    for i in range(rnd.randint(1, 6)):
        kind = rnd.choice(STEPS)
        op: dict[str, Any] = {
            "op": kind,
            "ref": rnd.randint(0, 6),
            "via": rnd.choice(["action", "panel"]),
        }
        if kind in SINGLE_STEPS:
            op["single"] = rnd.random() < 0.2
            if ops and rnd.random() < 0.4:
                op["ref"] = ops[-1]["ref"]
        if kind in ("start", "finish"):
            op["delta"] = rnd.choice([-50, 0, 5, 20, 55, 700])
        elif kind == "skip":
            op["reason"] = rnd.choice([None, "rain"])
        elif kind == "update":
            what = rnd.choice(["summary", "move", "fields", "description", "reset"])
            if what == "summary":
                op["summary"] = f"One{i}"
            elif what == "move":
                op["move"] = rnd.choice([-120, 30, 200, 1440])
                op["length"] = rnd.choice([45, 600])
            elif what == "fields":
                op["fields"] = {"mood": f"m{i}"}
            elif what == "description":
                op["description"] = f"d{i}"
            else:
                op["reset"] = True
        elif kind.startswith("edit"):
            op["until_style"] = rnd.choice(["z", "f"])
            what = rnd.choice(
                ["title", "title", "fields", "times", "times", "rule", "both", "desc"]
            )
            if what == "title" or rnd.random() < 0.2:
                op["summary"] = f"Ser{i}"
            if what == "desc":
                op["description"] = f"sd{i}"
            if what == "fields":
                op["fields"] = {"mood": f"s{i}"}
            if what in ("times", "both"):
                new_tod, new_length = rnd.choice(TIMES)
                op["times"] = {
                    "tod": new_tod,
                    "length": new_length,
                    "days": rnd.choice([1, 2, 3]),
                    "offset": rnd.choice([0, 0, 0, 0, 1, -1, 7]),
                }
                if rnd.random() < 0.05:
                    op["times"]["timed"] = True
            if what in ("rule", "both"):
                op["rule"] = random_rule(rnd, None)
        ops.append(op)
    return base, ops


# --- shrinking ---------------------------------------------------------------------

SIMPLE = {
    "first": date(2027, 1, 11),
    "tod": time(9),
    "length": timedelta(hours=1),
    "rule": {"freq": "DAILY", "count": 5},
    "until_style": "f",
}


async def shrink(
    runner: Runner,
    base: dict[str, Any],
    ops: list[dict[str, Any]],
    same: Callable[[tuple[int, str] | None], bool],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """A shorter sequence that still fails the same way."""
    changed = True
    while changed:
        changed = False
        for i in range(len(ops)):
            candidate = ops[:i] + ops[i + 1 :]
            if same(await runner.run(base, candidate)):
                ops, changed = candidate, True
                break
    for rule in (
        {"freq": "DAILY", "count": 5},
        {"freq": "WEEKLY", "count": 5},
        {"freq": "DAILY"},
        {"freq": "WEEKLY"},
    ):
        simpler = {**SIMPLE, "rule": rule}
        if same(await runner.run(simpler, ops)):
            base = simpler
            break
    for i, op in enumerate(ops):
        for key in list(op):
            if key in ("op", "ref", "via", "until_style", "delta", "length"):
                continue
            candidate = [*ops]
            candidate[i] = {k: v for k, v in op.items() if k != key}
            if same(await runner.run(base, candidate)):
                ops = candidate
        if ops[i].get("via") == "panel":
            candidate = [*ops]
            candidate[i] = {**ops[i], "via": "action"}
            if same(await runner.run(base, candidate)):
                ops = candidate
    return base, ops


async def test_random_series_changes(
    hass: HomeAssistant, entity: CunningPlanEntity, freezer
) -> None:
    """Every sequence of the fixed seeds ends as the model says."""
    freezer.move_to("2027-12-30T12:00:00+00:00")
    runner = Runner(hass, entity)
    failures: dict[str, list[int]] = collections.defaultdict(list)
    first_failure: dict[str, tuple[int, dict[str, Any], list[dict[str, Any]]]] = {}
    steps = 0
    for seed in range(RUNS):
        base, ops = generate(seed)
        result = await runner.run(base, ops)
        if result is None:
            steps += runner.steps
            continue
        index, what = result
        signature = what.split(":")[0]
        failures[signature].append(seed)
        first_failure.setdefault(signature, (seed, base, ops[: index + 1]))
    assert steps > RUNS, "most sequences must apply their steps"
    if not failures:
        return
    report = []
    for signature, seeds in failures.items():
        seed, base, ops = first_failure[signature]
        base, ops = await shrink(
            runner,
            base,
            ops,
            lambda res, sig=signature: res is not None and res[1].startswith(sig),
        )
        result = await runner.run(base, ops)
        report.append(
            f"{len(seeds)}x {signature} (seeds {seeds[:8]})\n"
            f"  base {base}\n"
            + "".join(f"  step {op}\n" for op in ops)
            + "".join(f"  call {call}\n" for call in runner.log)
            + f"  -> {result}"
        )
    pytest.fail("\n\n".join(report))
