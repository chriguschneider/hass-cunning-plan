"""Follow the times of a foreign calendar (ADR-0008).

An event whose metadata has a ``source`` takes start, end and location from
an event of a calendar Home Assistant already has (Google, CalDAV, ...). The
foreign calendar entity is read inside Home Assistant, never over the
network (ADR-0002), and nothing is ever written to it.

The pairing and what follows from it (``pair``, ``plan``) are pure
functions; ``Follower`` reads the foreign calendars and hands the changes to
our calendar entities.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, tzinfo
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from homeassistant.components.calendar import DATA_COMPONENT as CALENDAR_COMPONENT
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import (
    CALLBACK_TYPE,
    Event,
    EventStateChangedData,
    HomeAssistant,
    callback,
)
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .const import DATA_ENTITIES, SUBENTRY_CALENDAR, signal_calendar_changed
from .model import PROGRESS_PLANNED, PROGRESS_SKIPPED

if TYPE_CHECKING:
    from homeassistant.config_entries import ConfigEntry

    from .calendar import CunningPlanEntity

_LOGGER = logging.getLogger(__name__)

# ADR-0008: how far ahead the foreign calendar is read, how often, and how
# long an event must be gone before it counts as removed.
FOLLOW_AHEAD = timedelta(days=60)
REFRESH_INTERVAL = timedelta(minutes=15)
MISSING_AFTER = timedelta(minutes=15)
# Leftover occurrences pair with the nearest start at most this far apart.
PAIR_LIMIT = timedelta(days=3)
# The 15-minute timer may fire a moment before 15 minutes have passed since
# the read it follows; that read still counts as the second one.
_TIMER_SLACK = timedelta(seconds=5)

type OccurrenceKey = tuple[str, str | None]


@dataclass(frozen=True, kw_only=True)
class ForeignEvent:
    """One occurrence of the foreign calendar, as its entity returns it."""

    uid: str
    recurrence_id: str | None
    start: datetime | date
    end: datetime | date
    location: str | None


@dataclass(frozen=True, kw_only=True)
class Linked:
    """One of our occurrences whose ``source`` names the foreign calendar."""

    uid: str
    recurrence_id: str | None
    start: datetime | date
    end: datetime | date
    location: str | None
    progress: str | None
    missing: bool
    source_uid: str
    source_recurrence_id: str | None

    @property
    def key(self) -> OccurrenceKey:
        """The occurrence: uid and recurrence id."""
        return (self.uid, self.recurrence_id)


class FollowKind(StrEnum):
    """What becomes of one occurrence."""

    MOVE = "move"  # planned, new times or location
    SKIP = "skip"  # planned, the foreign event is gone
    RETURN = "return"  # skipped because it was gone, and it is back


@dataclass(frozen=True, kw_only=True)
class Follow:
    """A change to one of our occurrences."""

    kind: FollowKind
    uid: str
    recurrence_id: str | None
    start: datetime | date | None = None
    end: datetime | date | None = None
    location: str | None = None


def pair(
    ours: Iterable[Linked], foreign: Iterable[ForeignEvent], tz: tzinfo
) -> dict[OccurrenceKey, ForeignEvent]:
    """Pair our occurrences with the foreign ones they follow (ADR-0008).

    An occurrence linked with a ``recurrence_id`` follows exactly that
    foreign occurrence; recurrence ids are compared, never parsed. The
    others of one event, linked to a whole foreign ``uid``, pair with the
    occurrence of that uid on the same local day first, then what is left
    on both sides by the nearest start, at most three days apart. A foreign
    single event (no recurrence id) is followed wherever it moves.
    Occurrences without a partner are missing from the result.
    """
    ours = list(ours)
    foreign = list(foreign)
    result: dict[OccurrenceKey, ForeignEvent] = {}
    exact = {(f.uid, f.recurrence_id): f for f in foreign}
    claimed: dict[str, set[int]] = {}
    groups: dict[tuple[str, str], list[Linked]] = {}
    for occurrence in ours:
        if occurrence.source_recurrence_id is None:
            groups.setdefault((occurrence.uid, occurrence.source_uid), []).append(
                occurrence
            )
            continue
        match = exact.get((occurrence.source_uid, occurrence.source_recurrence_id))
        if match is not None:
            result[occurrence.key] = match
            claimed.setdefault(occurrence.uid, set()).add(id(match))

    for (our_uid, source_uid), members in groups.items():
        taken = claimed.get(our_uid, set())
        candidates = [
            f for f in foreign if f.uid == source_uid and id(f) not in taken
        ]
        if (
            len(members) == 1
            and len(candidates) == 1
            and candidates[0].recurrence_id is None
        ):
            result[members[0].key] = candidates[0]
            continue
        result.update(_pair_series(members, candidates, tz))
    return result


def _pair_series(
    ours: Sequence[Linked], foreign: Sequence[ForeignEvent], tz: tzinfo
) -> dict[OccurrenceKey, ForeignEvent]:
    """Same local day first, then the nearest start within ``PAIR_LIMIT``."""
    result: dict[OccurrenceKey, ForeignEvent] = {}
    used: set[int] = set()

    def assign(candidates: list[tuple[timedelta, datetime, int, int]]) -> None:
        for _, _, i, j in sorted(candidates):
            if ours[i].key in result or j in used:
                continue
            result[ours[i].key] = foreign[j]
            used.add(j)

    starts = [_instant(o.start, tz) for o in ours]
    foreign_starts = [_instant(f.start, tz) for f in foreign]

    def candidates(fits: Callable[[int, int], bool]):
        return [
            (abs(starts[i] - foreign_starts[j]), starts[i], i, j)
            for i in range(len(ours))
            for j in range(len(foreign))
            if ours[i].key not in result and j not in used and fits(i, j)
        ]

    assign(
        candidates(
            lambda i, j: starts[i].astimezone(tz).date()
            == foreign_starts[j].astimezone(tz).date()
        )
    )
    assign(candidates(lambda i, j: abs(starts[i] - foreign_starts[j]) <= PAIR_LIMIT))
    return result


def plan(
    ours: Sequence[Linked],
    foreign: Sequence[ForeignEvent],
    *,
    missing_since: Mapping[OccurrenceKey, datetime],
    now: datetime,
    tz: tzinfo,
) -> tuple[list[Follow], dict[OccurrenceKey, datetime]]:
    """What changes after one successful read of the foreign calendar.

    Only ``planned`` occurrences follow; recorded ones stay (ADR-0004). One
    gone in two reads at least ``MISSING_AFTER`` apart becomes ``skipped``;
    one skipped that way is ``planned`` again once it is back. Returns the
    changes and, for the next read, since when each planned occurrence has
    been missing.
    """
    pairs = pair(ours, foreign, tz)
    changes: list[Follow] = []
    still_missing: dict[OccurrenceKey, datetime] = {}
    for occurrence in ours:
        partner = pairs.get(occurrence.key)
        if partner is None:
            if occurrence.progress != PROGRESS_PLANNED:
                continue
            since = missing_since.get(occurrence.key, now)
            if now - since >= MISSING_AFTER - _TIMER_SLACK:
                changes.append(
                    Follow(
                        kind=FollowKind.SKIP,
                        uid=occurrence.uid,
                        recurrence_id=occurrence.recurrence_id,
                    )
                )
            else:
                still_missing[occurrence.key] = since
            continue
        if occurrence.progress == PROGRESS_SKIPPED and occurrence.missing:
            kind = FollowKind.RETURN
        elif occurrence.progress == PROGRESS_PLANNED and (
            occurrence.missing or not _same_place_and_time(occurrence, partner, tz)
        ):
            kind = FollowKind.MOVE
        else:
            continue
        changes.append(
            Follow(
                kind=kind,
                uid=occurrence.uid,
                recurrence_id=occurrence.recurrence_id,
                start=partner.start,
                end=partner.end,
                location=partner.location or None,
            )
        )
    return changes, still_missing


def _same_place_and_time(ours: Linked, foreign: ForeignEvent, tz: tzinfo) -> bool:
    return (
        _same_time(ours.start, foreign.start, tz)
        and _same_time(ours.end, foreign.end, tz)
        and (ours.location or None) == (foreign.location or None)
    )


def _same_time(a: datetime | date, b: datetime | date, tz: tzinfo) -> bool:
    if isinstance(a, datetime) != isinstance(b, datetime):
        return False  # all-day on one side only
    if not isinstance(a, datetime):
        return a == b
    return _instant(a, tz) == _instant(b, tz)


def _instant(value: datetime | date, tz: tzinfo) -> datetime:
    """An aware datetime; floating times and dates are local in ``tz``."""
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=tz)
    return datetime.combine(value, time.min, tzinfo=tz)


def removed_reason(calendar_name: str) -> str:
    """The ``reason`` of an occurrence skipped because it is gone."""
    return f"Removed in {calendar_name}"


class Follower:
    """Reads the linked foreign calendars and lets our events follow them.

    Reads at start, when a foreign calendar entity changes, every 15 minutes
    and right after a new link; one read per foreign calendar, however many
    events are linked to it.
    """

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        """Nothing runs until ``async_start``."""
        self._hass = hass
        self._entry = entry
        # Foreign entity id -> the sources that name it, (stored id, uid, rid).
        self._links: dict[str, set[tuple[str, str, str | None]]] = {}
        # (our entity id, foreign entity id) -> occurrence -> missing since.
        self._missing: dict[tuple[str, str], dict[OccurrenceKey, datetime]] = {}
        self._unreadable: set[str] = set()
        self._started = False
        self._lock = asyncio.Lock()
        self._unsubs: list[CALLBACK_TYPE] = []
        self._unsub_states: CALLBACK_TYPE | None = None

    @callback
    def async_start(self) -> None:
        """Listen to our calendars, the timer and the start of Home Assistant."""
        for subentry in self._entry.subentries.values():
            if subentry.subentry_type == SUBENTRY_CALENDAR:
                self._unsubs.append(
                    async_dispatcher_connect(
                        self._hass,
                        signal_calendar_changed(subentry.subentry_id),
                        self._links_changed,
                    )
                )
        self._unsubs.append(
            async_track_time_interval(
                self._hass,
                self._tick,
                REFRESH_INTERVAL,
                name=f"{self._entry.domain} follow foreign calendars",
                cancel_on_shutdown=True,
            )
        )
        self._unsubs.append(async_at_started(self._hass, self._at_started))

    @callback
    def async_stop(self) -> None:
        """Leave no listener and no timer behind."""
        while self._unsubs:
            self._unsubs.pop()()
        if self._unsub_states is not None:
            self._unsub_states()
            self._unsub_states = None

    async def _at_started(self, _hass: HomeAssistant) -> None:
        self._started = True
        self._run(self.async_refresh_all())

    @callback
    def _tick(self, _now: datetime) -> None:
        self._run(self.async_refresh_all())

    @callback
    def _links_changed(self, *_args: Any) -> None:
        self._run(self._async_links_changed())

    @callback
    def _foreign_changed(self, event: Event[EventStateChangedData]) -> None:
        self._run(self.async_refresh(event.data["entity_id"]))

    def _run(self, coro: Any) -> None:
        # Background tasks of the entry are cancelled when it unloads.
        self._entry.async_create_background_task(
            self._hass, coro, f"{self._entry.domain} follow foreign calendars"
        )

    async def async_refresh_all(self) -> None:
        """Read every linked foreign calendar once."""
        await self._async_update_links()
        for entity_id in list(self._links):
            await self.async_refresh(entity_id)

    async def _async_links_changed(self) -> None:
        """Read a foreign calendar right after an event was linked to it."""
        new = await self._async_update_links()
        if not self._started:
            return  # the read at start follows
        for entity_id in new:
            await self.async_refresh(entity_id)

    async def _async_update_links(self) -> set[str]:
        """Collect the sources; return the foreign calendars with new ones."""
        registry = er.async_get(self._hass)
        links: dict[str, set[tuple[str, str, str | None]]] = {}
        for entity in list(self._entities()):
            for source in await entity.async_sources():
                stored = source[0]
                registry_entry = registry.async_get(stored)
                entity_id = (
                    registry_entry.entity_id if registry_entry is not None else stored
                )
                links.setdefault(entity_id, set()).add(source)
        new = {
            entity_id
            for entity_id, sources in links.items()
            if sources - self._links.get(entity_id, set())
        }
        if set(links) != set(self._links) or self._unsub_states is None:
            if self._unsub_states is not None:
                self._unsub_states()
            self._unsub_states = async_track_state_change_event(
                self._hass, list(links), self._foreign_changed
            )
        self._links = links
        for key in [k for k in self._missing if k[1] not in links]:
            del self._missing[key]
        self._unreadable &= set(links)
        return new

    async def async_refresh(self, entity_id: str) -> None:
        """Read one foreign calendar and let every event linked to it follow."""
        async with self._lock:
            if entity_id not in self._links:
                return
            state = self._hass.states.get(entity_id)
            component = self._hass.data.get(CALENDAR_COMPONENT)
            foreign_entity = (
                component.get_entity(entity_id) if component is not None else None
            )
            if state is None or state.state == STATE_UNAVAILABLE:
                self._outage(entity_id, "it is unavailable")
                return
            if foreign_entity is None:
                self._outage(entity_id, "it is not loaded")
                return
            now = dt_util.now()
            try:
                events = await foreign_entity.async_get_events(
                    self._hass, now, now + FOLLOW_AHEAD
                )
            except HomeAssistantError as err:
                self._outage(entity_id, str(err) or type(err).__name__)
                return
            if not events:
                # An empty answer looks like a failed read; nothing moves.
                self._outage(entity_id, "it returned no events")
                return
            if entity_id in self._unreadable:
                self._unreadable.discard(entity_id)
                _LOGGER.info("Linked calendar %s can be read again", entity_id)
            foreign = [
                ForeignEvent(
                    uid=event.uid,
                    recurrence_id=event.recurrence_id,
                    start=event.start,
                    end=event.end,
                    location=event.location,
                )
                for event in events
                if event.uid
            ]
            for entity in list(self._entities()):
                await self._async_follow(entity, entity_id, state.name, foreign, now)

    async def _async_follow(
        self,
        entity: CunningPlanEntity,
        foreign_id: str,
        foreign_name: str,
        foreign: list[ForeignEvent],
        now: datetime,
    ) -> None:
        key = (entity.entity_id, foreign_id)
        missing_since = dict(self._missing.get(key, {}))
        tz = dt_util.get_default_time_zone()

        def compute(
            ours: Sequence[Linked],
        ) -> tuple[list[Follow], dict[OccurrenceKey, datetime]]:
            return plan(
                ours, foreign, missing_since=missing_since, now=now, tz=tz
            )

        end = now + FOLLOW_AHEAD
        ours = await entity.async_linked(foreign_id, now, end)
        if not ours:
            self._missing.pop(key, None)
            return
        changes, still_missing = compute(ours)
        if changes:
            # Computed again with the calendar locked, so a change made in
            # between is not overwritten.
            still_missing = await entity.async_follow(
                foreign_id, now, end, compute, removed_reason(foreign_name)
            )
        self._missing[key] = still_missing

    def _outage(self, entity_id: str, why: str) -> None:
        """Nothing changes; one warning per outage, not one per read."""
        if entity_id in self._unreadable:
            return
        self._unreadable.add(entity_id)
        _LOGGER.warning(
            "Cannot read linked calendar %s (%s); its events keep their last "
            "known times",
            entity_id,
            why,
        )

    def _entities(self) -> Iterable[CunningPlanEntity]:
        entities: Mapping[str, CunningPlanEntity] = self._hass.data.get(
            DATA_ENTITIES, {}
        )
        return entities.values()
