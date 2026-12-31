"""Randomised series edits against an independent model (zz_model.py).

ZZ_SEEDS=0:300 selects the seeds, ZZ_AVOID=a,b leaves known findings out,
ZZ_OUT=file gets one JSON line per finding.
"""

from __future__ import annotations

import collections
import datetime as dtm
import json
import os
import random
from datetime import UTC, date, datetime, time, timedelta
from types import MappingProxyType

import ical
import pytest
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.util import dt as dt_util
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.types import Recur
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.cunning_plan.const import DOMAIN
from custom_components.cunning_plan.store import CalendarStore

from .zz_model import TZ, Model, Occ, Part, Rule, dayof
from .zz_model import dt as todt

ENT = "calendar.alex"
WIN = (datetime(2026, 12, 1, tzinfo=TZ), datetime(2027, 9, 1, tzinfo=TZ))
AVOID = set(filter(None, os.environ.get("ZZ_AVOID", "").split(",")))


def _sub(sid, kind, title, **data):
    return ConfigSubentry(
        data=MappingProxyType(data),
        subentry_id=sid,
        subentry_type=kind,
        title=title,
        unique_id=None,
    )


@pytest.fixture
async def entity(hass):
    await hass.config.async_set_time_zone("Europe/Zurich")
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    rows = [{"key": k, "name": k, "kind": "text"} for k in ("note", "mood")]
    for s in (
        _sub("t1", "event_type", "Mow", key="mow", name="Mow", fields=rows),
        _sub("alex", "calendar", "Alex", name="Alex", types=[], default_type="mow"),
    ):
        hass.config_entries.async_add_subentry(entry, s)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DATA_COMPONENT].get_entity(ENT)


def nv(v):
    if isinstance(v, datetime):
        return v.astimezone(TZ).replace(tzinfo=None) if v.tzinfo else v
    return v


def rid_of(slot) -> str:
    return slot.strftime("%Y%m%dT%H%M%S" if isinstance(slot, datetime) else "%Y%m%d")


def slot_of(rid):
    if rid is None:
        return None
    if "T" in rid:
        return datetime.strptime(rid, "%Y%m%dT%H%M%S")
    return datetime.strptime(rid, "%Y%m%d").date()


class Mismatch(Exception):
    pass


class Runner:
    def __init__(self, hass, entity):
        self.hass, self.entity = hass, entity
        self.log = []

    async def act(self, service, **data):
        self.log.append((service, data))
        return await self.hass.services.async_call(
            DOMAIN,
            service,
            {"entity_id": ENT, **data},
            blocking=True,
            return_response=service
            in ("create_event", "start_event", "finish_event", "skip_event"),
        )

    async def raw(self):
        return await self.entity.async_get_events(self.hass, *WIN)

    def occ(self, e) -> Occ:
        return Occ(
            nv(e.start),
            nv(e.end),
            e.summary,
            e.description,
            dict(e.fields),
            e.progress,
            (nv(e.planned_start), nv(e.planned_end)),
            e.reason,
            slot_of(e.recurrence_id),
        )

    async def shown(self):
        return [self.occ(e) for e in await self.raw()]

    async def reload_shown(self):
        store = CalendarStore(self.hass, self.entity._store.path)
        await store.async_load()
        live, self.entity._store.calendar = (
            self.entity._store.calendar,
            store.calendar,
        )
        try:
            return [
                (o.key(), e.uid) for e in await self.raw() for o in [self.occ(e)]
            ]
        finally:
            self.entity._store.calendar = live

    # -- base ---------------------------------------------------------------
    async def create(self, b):
        self.entity._store.calendar = Calendar()
        rule = Rule(**b["rule"])
        first = b["first"]
        tod, dur = b["tod"], b["dur"]
        data = {
            "summary": "Base",
            "rrule": rule.text(tod, b["until_style"]),
            "fields": {"note": "n0"},
        }
        if tod is None:
            data |= {"start_date": first, "end_date": first + dur}
        else:
            s = datetime.combine(first, tod)
            data |= {"start_date_time": s, "end_date_time": s + dur}
        res = await self.act("create_event", **data)
        self.uid = res["uid"]
        return Model(
            [
                Part(
                    rule.days(first), tod, dur, "Base", None, {"note": "n0"}, first,
                    bool(rule.byday), rule.freq == "MONTHLY",
                )
            ]
        )

    # -- one step -------------------------------------------------------------
    async def step(self, m: Model, op) -> Model | None:
        """Apply op to the integration and return the expected model."""
        kind = op["op"]
        n = m.copy()
        singles = sorted(n.singles, key=lambda o: todt(o.start))
        slots = [o for o in n.slots() if WIN[0].replace(tzinfo=None) < todt(o.slot)
                 < WIN[1].replace(tzinfo=None) - timedelta(days=60)]
        if op.get("single"):
            if not singles:
                return None
            o = singles[op["ref"] % len(singles)]
        else:
            if not slots:
                return None
            o = slots[op["ref"] % len(slots)]
        part = next((p for p in n.parts if o.slot is not None and dayof(o.slot) in p.days
                     and p.slot(dayof(o.slot)) == o.slot), None)
        if self.avoid(n, op, o, part, slots):
            return None
        raw = {}
        for e in await self.raw():
            raw.setdefault(self.occ(e).key(), e)
        ev = raw[o.key()]
        ids = {"uid": ev.uid}
        if ev.recurrence_id:
            ids["recurrence_id"] = ev.recurrence_id
        panel = op.get("via") == "panel"

        if kind in ("start", "finish"):
            at = todt(o.start) + timedelta(minutes=op["delta"])
            if at.replace(tzinfo=TZ).astimezone(UTC).astimezone(TZ).replace(
                tzinfo=None
            ) != at:
                return None
            getattr(n, f"{kind}_occ")(o, at)
            await self.act(f"{kind}_event", **ids, time=at)
        elif kind == "skip":
            n.skip_occ(o, op.get("reason"))
            extra = {"reason": op["reason"]} if op.get("reason") else {}
            await self.act("skip_event", **ids, **extra)
        elif kind == "update":
            ch = {}
            if op.get("summary"):
                ch["summary"] = op["summary"]
            if op.get("description"):
                ch["description"] = op["description"]
            if op.get("fields") and not panel:
                ch["fields"] = op["fields"]
            if op.get("reset") and not panel:
                ch |= {"progress": "planned", "planned": (None, None), "reason": None}
            if op.get("move") is not None:
                s = todt(o.start) + timedelta(minutes=op["move"])
                e = s + timedelta(minutes=op["len"])
                if not isinstance(o.start, datetime):
                    s = o.start + timedelta(days=op["move"] // 200)
                    e = s + timedelta(days=1)
                ch |= {"start": s, "end": e}
            if not ch:
                return None
            n.update_occ(o, **dict(ch))
            if panel:
                await self.panel(ev, ch, ids.get("recurrence_id"), None)
            else:
                d = {k: ch[k] for k in ("summary", "description", "fields") if k in ch}
                if "progress" in ch:
                    d["progress"] = "planned"
                if "start" in ch:
                    d |= self.times(ch["start"], ch["end"])
                await self.act("update_event", **ids, **d)
        elif kind == "delete":
            n.delete_occ(o)
            if panel:
                self.log.append(("panel delete", ids))
                await self.entity.async_delete_event(**ids)
            else:
                await self.act("delete_event", **ids)
        elif kind == "delete_from":
            n.delete_from(o.slot)
            if panel:
                self.log.append(("panel delete", ids | {"range": "TF"}))
                await self.entity.async_delete_event(
                    **ids, recurrence_range="THISANDFUTURE"
                )
            else:
                await self.act("delete_event", **ids, recurrence_range="THISANDFUTURE")
        else:  # edit all / edit_from
            await self.edit(n, op, o, part, ev, ids, panel)
        return n

    @staticmethod
    def times(s, e):
        if isinstance(s, datetime):
            return {"start_date_time": s, "end_date_time": e}
        return {"start_date": s, "end_date": e}

    async def panel(self, ev, ch, rid, rng, rrule=None):
        event = {
            "summary": ch.get("summary", ev.summary),
            "dtstart": ch.get("start", ev.start),
            "dtend": ch.get("end", ev.end),
        }
        for k in ("dtstart", "dtend"):
            if isinstance(event[k], datetime) and event[k].tzinfo is None:
                event[k] = event[k].replace(tzinfo=TZ)
        desc = ch.get("description", ev.description)
        if desc:
            event["description"] = desc
        if rrule or ev.rrule:
            event["rrule"] = rrule or ev.rrule
        self.log.append(("panel update", {"event": event, "rid": rid, "range": rng}))
        await self.entity.async_update_event(
            self.uid if rid is None and rng == "ALL" else ev.uid,
            event,
            recurrence_id=rid,
            recurrence_range=None if rng == "ALL" else rng,
        )

    async def edit(self, n, op, o, part, ev, ids, panel):
        all_ = op["op"] == "edit_all"
        if all_:
            # times describe the first day of the series
            first = min(n.parts, key=lambda p: p.start)
            anchor = first.slot(first.first)
            slot = None
            cur = n.overrides.get(anchor)
            base = first
        else:
            anchor = slot = o.slot
            cur = n.overrides.get(slot)
            base = part
        ch = {}
        for k in ("summary", "description"):
            if op.get(k):
                ch[k] = op[k]
        fields = op.get("fields") if not panel else None
        times = None
        if op.get("times"):
            t = op["times"]
            off = timedelta(days=t.get("off", 0))
            if base.tod is None and not t.get("kind"):
                s = anchor + off
                e = s + timedelta(days=t["days"])
            else:
                s = datetime.combine(dayof(anchor) + off, t["tod"])
                e = s + t["dur"]
            shown_pairs = [(anchor, anchor + base.dur)]
            if cur:
                shown_pairs.append((cur.start, cur.end))
            if (s, e) in shown_pairs:
                return
            times = (s, e)
        rule = None
        text = None
        if op.get("rule"):
            r = dict(op["rule"])
            begin = dayof(times[0]) if times else dayof(anchor)
            if r.pop("wd", None):
                r["byday"] = tuple(sorted({begin.weekday(), (begin.weekday() + 3) % 7}))
            if r.get("until"):
                r["until"] = begin + timedelta(days=r["until"])
            rule = Rule(**r)
            tod = times[0].time() if times and isinstance(times[0], datetime) else (
                None if times else base.tod)
            if panel and rule.until and base.tod is None and (
                times and tod is not None or cur and isinstance(cur.start, datetime)
            ):
                return  # DATE UNTIL with a time, see below
            text = rule.text(tod, op["until_style"])
            if tod is not None or times is None or base.tod is None:
                now = [e.rrule for e in await self.raw() if e.rrule and e.uid == self.uid
                       and slot_of(e.recurrence_id) in {base.slot(d) for d in base.days}]
                if not now:
                    return
                if Recur.from_rrule(text).as_rrule_str() == now[0]:
                    rule = None  # the repetition the part already has
        if not (ch or fields or times or rule):
            return
        if panel:
            shown = ev
            if all_:
                hit = [e for e in await self.raw()
                       if e.uid == self.uid and slot_of(e.recurrence_id) == anchor]
                if not hit:
                    return
                shown = hit[0]
            send = dict(ch)
            if times and isinstance(times[0], datetime) != isinstance(
                shown.start, datetime
            ) and "UNTIL" in (shown.rrule or "") and not text:
                return  # a DATE UNTIL with a time is refused, by design of iCalendar
            if times:
                send |= {"start": times[0], "end": times[1]}
            # the panel sends everything, so title and description go along
            full = {"summary": send.get("summary", shown.summary)}
            if d := send.get("description", shown.description):
                full["description"] = d
            n.edit(slot, times=times, rule=rule, **full)
            await self.panel(
                shown, send, None if all_ else ids["recurrence_id"],
                "ALL" if all_ else "THISANDFUTURE", text)
            return
        n.edit(slot, times=times, rule=rule, fields=fields, **ch)
        d = dict(ch)
        if fields:
            d["fields"] = fields
        if times:
            d |= self.times(*times)
        if text:
            d["rrule"] = text
        if all_:
            await self.act("update_event", uid=self.uid, **d)
        else:
            await self.act("update_event", **ids, recurrence_range="THISANDFUTURE", **d)

    def avoid(self, n, op, o, part, slots) -> bool:
        """Situations that would be ambiguous, or known findings (ZZ_AVOID)."""
        t = op.get("times") or {}
        if t.get("off") and any(p.byday for p in n.parts):
            return True  # moving the start day under a BYDAY rule: probed apart
        if off := t.get("off"):
            if any(p.monthly for p in n.parts) and not op.get("rule"):
                if any(p.first.day + off not in range(1, 29) for p in n.parts):
                    return True  # another day of the month, not another day count
            if op["op"] == "edit_from" and off < 0:
                before = [d for p in n.parts for d in p.days if d < dayof(o.slot)]
                if before and dayof(o.slot) + timedelta(days=off) <= max(before):
                    return True  # moved onto the earlier days by the user
        from .zz_known import KNOWN

        return any(KNOWN[k](n, op, o, part, slots) for k in AVOID)

    # -- comparing --------------------------------------------------------------
    async def compare(self, m: Model):
        lo, hi = (w.replace(tzinfo=None) for w in WIN)
        pad = timedelta(days=3)
        want = [o for o in m.occs() if lo + pad < todt(o.start) < hi - pad]
        got = [o for o in await self.shown() if lo + pad < todt(o.start) < hi - pad]
        # A planned night over a clock change may end by real elapsed time.
        free = {o.key(): o for o in got}
        for o in want:
            if o.slot is None or o.slot in m.overrides or o.key() in free:
                continue
            for h in (-1, 1):
                alt = Occ(**{**o.__dict__, "end": todt(o.end) + timedelta(hours=h)})
                off = [todt(x).replace(tzinfo=TZ).utcoffset() for x in (o.start, o.end)]
                if off[0] != off[1] and alt.key() in free:
                    m.ends[o.slot] = alt.end
                    o.end = alt.end
        a = collections.Counter(o.key() for o in want)
        b = collections.Counter(o.key() for o in got)
        if a != b:
            fmt = lambda k: " | ".join(str(x) for x in k)
            missing = sorted((a - b).elements(), key=lambda k: (todt(k[0]), str(k)))
            extra = sorted((b - a).elements(), key=lambda k: (todt(k[0]), str(k)))
            raise Mismatch(
                self.classify(missing, extra),
                [fmt(k) for k in missing[:4]],
                [fmt(k) for k in extra[:4]],
                len(missing),
                len(extra),
            )
        ids = collections.Counter((e.uid, e.recurrence_id) for e in await self.raw())
        if max(ids.values(), default=1) > 1:
            raise Mismatch("duplicate id", [], [str(ids.most_common(1))], 0, 0)
        live = [(o.key(), e.uid) for e in await self.raw() for o in [self.occ(e)]]
        if sorted(map(str, live)) != sorted(map(str, await self.reload_shown())):
            raise Mismatch("reload differs", [], [], 0, 0)
        for c in self.entity._store.calendar.events:
            if c.rrule is not None:
                from custom_components.cunning_plan.model import read_metadata

                md = read_metadata(c.extras)
                if md.progress != "planned" or md.reason or md.planned_start:
                    raise Mismatch("series carries record", [], [], 0, 0)

    @staticmethod
    def classify(missing, extra):
        rec = [k for k in missing if k[5] != "planned"]
        slots_m = {(k[8], k[0]) for k in missing}
        slots_e = {(k[8], k[0]) for k in extra}
        names = ("start", "end", "summary", "desc", "fields", "progress", "planned",
                 "reason", "slot")
        by = {k[8]: k for k in extra}
        diffs = set()
        for k in missing:
            if k[8] in by and k[8] is not None:
                diffs |= {n for n, x, y in zip(names, k, by[k[8]], strict=True) if x != y}
        tag = "RECORDED " if rec else ""
        if diffs:
            return tag + "changed:" + ",".join(sorted(diffs))
        if missing and extra:
            return tag + "different"
        return tag + ("missing" if missing else "extra")

    async def run(self, base, ops):
        """None, or (step index, signature, details)."""
        self.log = []
        m = await self.create(base)
        try:
            await self.compare(m)
        except Mismatch as err:
            return -1, "create", err.args
        done = 0
        for i, op in enumerate(ops):
            path = self.entity._store.path
            before_file = path.read_bytes()
            before = sorted(str(o.key()) for o in await self.shown())
            try:
                new = await self.step(m, op)
            except Exception as err:  # noqa: BLE001
                after = sorted(str(o.key()) for o in await self.shown())
                if before_file != path.read_bytes() or before != after:
                    return i, "refused but changed", repr(err)[:300]
                msg = str(getattr(err, "translation_placeholders", None) or err)
                return i, f"refused {type(err).__name__}", msg[:300]
            if new is None:
                continue
            done += 1
            m = new
            try:
                await self.compare(m)
            except Mismatch as err:
                return i, err.args[0], err.args[1:]
        self.steps = done
        return None


# --- generating --------------------------------------------------------------


def gen_rule(r, first, *, edit=False):
    shape = r.choice(["daily", "daily", "weekly", "weekly", "byday", "bi", "monthly"])
    d = {
        "daily": {"freq": "DAILY"},
        "weekly": {"freq": "WEEKLY"},
        "byday": {"freq": "WEEKLY"},
        "bi": {"freq": "WEEKLY", "interval": 2},
        "monthly": {"freq": "MONTHLY"},
    }[shape]
    step = {"daily": 1, "weekly": 7, "byday": 4, "bi": 14, "monthly": 31}[shape]
    end = r.choice(["count", "count", "until", "endless"])
    num = r.randint(3, 9)
    if end == "count":
        d["count"] = num
    elif end == "until":
        d["until"] = step * num if edit else first + timedelta(days=step * num)
    if shape == "byday":
        if edit:
            d["wd"] = True
        else:
            d["byday"] = tuple(
                sorted({first.weekday(), *r.sample(range(7), r.randint(1, 2))})
            )
    return d


TODS = [
    (time(9), timedelta(hours=1)),
    (time(21), timedelta(hours=10)),
    (time(22, 30), timedelta(hours=8)),
    (time(23, 30), timedelta(hours=1)),
    (time(0, 0), timedelta(minutes=30)),
    (time(6), timedelta(hours=2)),
]


def generate(seed):
    r = random.Random(seed)
    first = r.choice([date(2027, 1, 11), date(2027, 3, 23), date(2027, 3, 24),
                      date(2027, 1, 26), date(2027, 2, 24)])
    all_day = r.random() < 0.25
    tod, dur = (None, timedelta(days=r.choice([1, 1, 2]))) if all_day else r.choice(TODS)
    base = {
        "first": first,
        "tod": tod,
        "dur": dur,
        "rule": gen_rule(r, first),
        "until_style": r.choice(["z", "f"]),
    }
    ops = []
    for i in range(r.randint(1, 6)):
        kind = r.choice(
            ["start", "start", "finish", "finish", "skip", "update", "update", "delete",
             "edit_all", "edit_all", "edit_all", "edit_from", "edit_from", "edit_from",
             "edit_from", "delete_from"]
        )
        op = {"op": kind, "ref": r.randint(0, 6), "via": r.choice(["action", "panel"])}
        if kind in ("start", "finish", "skip", "update", "delete"):
            op["single"] = r.random() < 0.2
            if ops and r.random() < 0.4:
                op["ref"] = ops[-1]["ref"]
        if kind in ("start", "finish"):
            op["delta"] = r.choice([-50, 0, 5, 20, 55, 700])
        elif kind == "skip":
            op["reason"] = r.choice([None, "rain"])
        elif kind == "update":
            what = r.choice(["summary", "move", "fields", "description", "reset"])
            if what == "summary":
                op["summary"] = f"One{i}"
            elif what == "move":
                op["move"], op["len"] = r.choice([-120, 30, 200, 1440]), r.choice([45, 600])
            elif what == "fields":
                op["fields"] = {"mood": f"m{i}"}
            elif what == "description":
                op["description"] = f"d{i}"
            else:
                op["reset"] = True
        elif kind.startswith("edit"):
            op["until_style"] = r.choice(["z", "f"])
            what = r.choice(["title", "title", "fields", "times", "times", "rule",
                             "both", "desc"])
            if what == "title" or r.random() < 0.2:
                op["summary"] = f"Ser{i}"
            if what == "desc":
                op["description"] = f"sd{i}"
            if what == "fields":
                op["fields"] = {"mood": f"s{i}"}
            if what in ("times", "both"):
                t, d = r.choice(TODS)
                op["times"] = {"tod": t, "dur": d, "days": r.choice([1, 2, 3]),
                               "off": r.choice([0, 0, 0, 0, 1, -1, 7])}
                if r.random() < 0.05:
                    op["times"]["kind"] = True
            if what in ("rule", "both"):
                op["rule"] = gen_rule(r, None, edit=True)
        ops.append(op)
    return base, ops


SIMPLE = {
    "first": date(2027, 1, 11),
    "tod": time(9),
    "dur": timedelta(hours=1),
    "rule": {"freq": "DAILY", "count": 5},
    "until_style": "f",
}


async def shrink(run, base, ops, sig, last):
    same = lambda res: res is not None and res[1] == sig
    ops = ops[: last + 1]
    changed = True
    while changed:
        changed = False
        for i in range(len(ops)):
            cand = ops[:i] + ops[i + 1 :]
            if same(await run.run(base, cand)):
                ops, changed = cand, True
                break
    for rule in ({"freq": "DAILY", "count": 5}, {"freq": "WEEKLY", "count": 5},
                 {"freq": "DAILY"}, {"freq": "WEEKLY"}):
        cand = {**SIMPLE, "rule": rule}
        if same(await run.run(cand, ops)):
            base = cand
            break
    else:
        for k, v in SIMPLE.items():
            cand = {**base, k: v}
            if k != "rule" and same(await run.run(cand, ops)):
                base = cand
    for i, op in enumerate(ops):
        for k in list(op):
            if k in ("op", "ref", "via", "until_style", "delta", "len"):
                continue
            cand = [*ops]
            cand[i] = {x: y for x, y in cand[i].items() if x != k}
            if same(await run.run(base, cand)):
                ops = cand
        for ref in range(ops[i]["ref"]):
            cand = [*ops]
            cand[i] = {**ops[i], "ref": ref}
            if same(await run.run(base, cand)):
                ops = cand
                break
        if ops[i].get("via") == "panel":
            cand = [*ops]
            cand[i] = {**ops[i], "via": "action"}
            if same(await run.run(base, cand)):
                ops = cand
    return base, ops


async def test_fuzz(hass, entity, freezer):
    freezer.move_to("2027-12-30T12:00:00+00:00")
    lo, hi = map(int, os.environ.get("ZZ_SEEDS", "0:150").split(":"))
    run = Runner(hass, entity)
    found = collections.defaultdict(list)
    steps = ran = 0
    for seed in range(lo, hi):
        base, ops = generate(seed)
        res = await run.run(base, ops)
        ran += 1
        if res is None:
            steps += run.steps
            continue
        i, sig, _ = res
        last = ops[i]["op"] if i >= 0 else "create"
        found[(last, sig)].append((seed, base, ops, i))
    lines = [f"ical {ical.__file__} seqs={ran} clean_steps={steps} "
             f"bad={sum(map(len, found.values()))}"]
    for (last, sig), cases in sorted(found.items(), key=lambda x: -len(x[1])):
        lines.append(f"\n## {len(cases)}x {last}: {sig}  seeds={[c[0] for c in cases[:8]]}")
        best = None
        for seed, base, ops, i in sorted(cases, key=lambda c: len(c[2]))[:int(
                os.environ.get("ZZ_SHRINK", "3"))]:
            b, o = await shrink(run, base, ops, sig, i)
            if best is None or len(o) < len(best[2]):
                best = seed, b, o
        seed, b, o = best
        res = await run.run(b, o)
        lines.append(f"seed {seed} base={b}")
        lines += [f"   op {x}" for x in o]
        lines += [f"   call {x}" for x in run.log]
        lines.append(f"   -> {res}")
    text = "\n".join(lines)
    print(text)
    if out := os.environ.get("ZZ_OUT"):
        with open(out, "w") as f:
            f.write(text)
    assert not found, f"{len(found)} kinds of differences"
