"""Triggers by type, field and progress (ADR-0005).

``event_started`` and ``event_ended`` fire at the earlier of the planned and
the actual time (``lifecycle.edge_time``), computed from the stored events:
nothing records what has fired. The next edge is recomputed whenever a
targeted calendar changes and at least every 15 minutes, like core's
calendar trigger (``homeassistant/components/calendar/trigger.py``, the
model for this file). ``progress_changed`` fires from the write itself.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable, Mapping
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any, override

import voluptuous as vol
from homeassistant.const import (
    ATTR_ENTITY_ID,
    CONF_OFFSET,
    CONF_OPTIONS,
    CONF_TARGET,
)
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.event import (
    async_track_point_in_time,
    async_track_time_interval,
)
from homeassistant.helpers.target import TargetEntityChangeTracker, TargetSelection
from homeassistant.helpers.trigger import (
    Trigger,
    TriggerActionRunner,
    TriggerConfig,
    TriggerNotTriggeredReporter,
)
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util

from .const import (
    DATA_ENTITIES,
    DOMAIN,
    signal_calendar_changed,
    signal_progress_changed,
)
from .lifecycle import EDGE_END, EDGE_START, ProgressChange, edge_time, matches
from .model import PROGRESS_VALUES, TypedCalendarEvent

if TYPE_CHECKING:
    from .calendar import TypedCalendarEntity

_LOGGER = logging.getLogger(__name__)

CONF_EVENT_TYPE = "event_type"
CONF_FIELDS = "fields"
CONF_TO = "to"

# Same as core's calendar trigger (docs/upstream.md, ADR-0005).
UPDATE_INTERVAL = timedelta(minutes=15)
# How far around now the events are read. Back: an edge that was waiting and
# moves into the past (finished early, with a time up to a day back) still
# fires. Ahead: well past the next refresh, so a waiting edge is known
# before it moves.
_LOOKBACK = timedelta(days=1)
_LOOKAHEAD = timedelta(days=1)

_FILTER_SCHEMA = {
    vol.Optional(CONF_EVENT_TYPE): cv.string,
    vol.Optional(CONF_FIELDS): vol.Schema({cv.string: cv.string}),
}
_EDGE_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_OPTIONS, default={}): {
            **_FILTER_SCHEMA,
            # Negative is before the edge, positive after it.
            vol.Optional(CONF_OFFSET, default=timedelta(0)): cv.time_period,
        },
        vol.Required(CONF_TARGET): cv.TARGET_FIELDS,
    }
)
_PROGRESS_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_OPTIONS, default={}): {
            **_FILTER_SCHEMA,
            vol.Optional(CONF_TO): vol.All(
                cv.ensure_list, [vol.In(sorted(PROGRESS_VALUES))]
            ),
        },
        vol.Required(CONF_TARGET): cv.TARGET_FIELDS,
    }
)

type _Key = tuple[str, str | None, str | None]


def _subentry_id(hass: HomeAssistant, entity_id: str) -> str | None:
    """The calendar subentry behind one of our entities (its unique id)."""
    entry = er.async_get(hass).async_get(entity_id)
    if entry is None or entry.platform != DOMAIN:
        return None
    return entry.unique_id


class _EdgeListener:
    """Fires one kind of edge for a fixed set of calendar entities.

    An edge fires when its moment (plus offset) has come and it either lies
    after the last scan or was waiting at the last scan. The second rule
    fires an edge that moved into the past, such as an event finished
    early, once and right away.
    """

    def __init__(
        self,
        hass: HomeAssistant,
        entity_ids: set[str],
        edge: str,
        options: Mapping[str, Any],
        run_action: TriggerActionRunner,
    ) -> None:
        self._hass = hass
        self._entity_ids = entity_ids
        self._edge = edge
        self._offset: timedelta = options[CONF_OFFSET]
        self._event_type: str | None = options.get(CONF_EVENT_TYPE)
        self._fields: Mapping[str, str] = options.get(CONF_FIELDS) or {}
        self._run_action = run_action
        self._trigger_data = {"event": edge, "offset": self._offset}
        self._scanned_until = dt_util.now()
        self._waiting: set[_Key] = set()
        self._unsubs: list[CALLBACK_TYPE] = []
        self._unsub_timer: CALLBACK_TYPE | None = None
        self._task: asyncio.Task[None] | None = None
        self._dirty = False
        self._attached = False

    async def async_attach(self) -> None:
        self._attached = True
        for entity_id in self._entity_ids:
            if (subentry_id := _subentry_id(self._hass, entity_id)) is not None:
                self._unsubs.append(
                    async_dispatcher_connect(
                        self._hass,
                        signal_calendar_changed(subentry_id),
                        self._request_scan,
                    )
                )
        self._unsubs.append(
            async_track_time_interval(self._hass, self._request_scan, UPDATE_INTERVAL)
        )
        self._dirty = True
        await self._async_scan_while_dirty()

    @callback
    def async_detach(self) -> None:
        self._attached = False
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        self._cancel_timer()
        if self._task is not None:
            self._task.cancel()
            self._task = None

    @callback
    def _request_scan(self, *_: Any) -> None:
        """Scan again; changes that arrive during a scan cause one more."""
        if not self._attached:
            return
        self._dirty = True
        if self._task is None or self._task.done():
            self._task = self._hass.async_create_background_task(
                self._async_scan_while_dirty(), f"{DOMAIN} trigger scan"
            )

    async def _async_scan_while_dirty(self) -> None:
        while self._dirty and self._attached:
            self._dirty = False
            await self._async_scan()

    async def _async_scan(self) -> None:
        moments = await self._async_moments()
        if not self._attached:
            return
        now = dt_util.now()
        due = sorted(
            (
                (moment, entity_id, event)
                for key, (moment, entity_id, event) in moments.items()
                if moment <= now
                and (moment > self._scanned_until or key in self._waiting)
            ),
            key=lambda item: item[0],
        )
        self._scanned_until = now
        self._waiting = {key for key, item in moments.items() if item[0] > now}
        self._cancel_timer()
        if upcoming := [item[0] for item in moments.values() if item[0] > now]:
            self._unsub_timer = async_track_point_in_time(
                self._hass, self._request_scan, min(upcoming)
            )
        for _, entity_id, event in due:
            self._run_action(
                {
                    **self._trigger_data,
                    ATTR_ENTITY_ID: entity_id,
                    "calendar_event": event.as_dict(),
                },
                f"typed calendar event {self._edge}",
            )

    async def _async_moments(
        self,
    ) -> dict[_Key, tuple[datetime, str, TypedCalendarEvent]]:
        """When each matching occurrence of the targets triggers."""
        now = dt_util.now()
        spread = abs(self._offset)
        start = min(self._scanned_until, now) - _LOOKBACK - spread
        end = now + _LOOKAHEAD + spread
        loaded: Mapping[str, TypedCalendarEntity] = self._hass.data.get(
            DATA_ENTITIES, {}
        )
        moments: dict[_Key, tuple[datetime, str, TypedCalendarEvent]] = {}
        for entity_id in sorted(self._entity_ids):
            if (entity := loaded.get(entity_id)) is None:
                continue
            try:
                events = await entity.async_get_events(self._hass, start, end)
            except HomeAssistantError as err:
                _LOGGER.warning("Cannot read %s for a trigger: %s", entity_id, err)
                continue
            for event in events:
                if not matches(event, self._event_type, self._fields):
                    continue
                if (moment := edge_time(event, self._edge)) is None:
                    continue
                key = (entity_id, event.uid, event.recurrence_id)
                moments[key] = (moment + self._offset, entity_id, event)
        return moments

    def _cancel_timer(self) -> None:
        if self._unsub_timer is not None:
            self._unsub_timer()
            self._unsub_timer = None


class _ProgressListener:
    """Fires for every stored progress change of the targets."""

    def __init__(
        self,
        hass: HomeAssistant,
        entity_ids: set[str],
        options: Mapping[str, Any],
        run_action: TriggerActionRunner,
    ) -> None:
        self._hass = hass
        self._entity_ids = entity_ids
        self._event_type: str | None = options.get(CONF_EVENT_TYPE)
        self._fields: Mapping[str, str] = options.get(CONF_FIELDS) or {}
        self._to: list[str] | None = options.get(CONF_TO)
        self._run_action = run_action
        self._unsubs: list[CALLBACK_TYPE] = []

    async def async_attach(self) -> None:
        for entity_id in self._entity_ids:
            if (subentry_id := _subentry_id(self._hass, entity_id)) is None:
                continue

            @callback
            def changed(
                changes: list[ProgressChange], entity_id: str = entity_id
            ) -> None:
                self._handle(entity_id, changes)

            self._unsubs.append(
                async_dispatcher_connect(
                    self._hass, signal_progress_changed(subentry_id), changed
                )
            )

    @callback
    def async_detach(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()

    @callback
    def _handle(self, entity_id: str, changes: list[ProgressChange]) -> None:
        for change in changes:
            if not matches(change.event, self._event_type, self._fields):
                continue
            if self._to is not None and change.to_progress not in self._to:
                continue
            self._run_action(
                {
                    ATTR_ENTITY_ID: entity_id,
                    "calendar_event": change.event.as_dict(),
                    "from_progress": change.from_progress,
                    "to_progress": change.to_progress,
                },
                "typed calendar progress changed",
            )


class _TargetListener(TargetEntityChangeTracker):
    """Restarts a listener whenever the targeted entities change."""

    def __init__(
        self,
        hass: HomeAssistant,
        target_selection: TargetSelection,
        make_listener: Callable[[set[str]], _EdgeListener | _ProgressListener],
    ) -> None:
        def our_calendars(entity_ids: set[str]) -> set[str]:
            return {
                entity_id
                for entity_id in entity_ids
                if _subentry_id(hass, entity_id) is not None
            }

        super().__init__(hass, target_selection, our_calendars)
        self._make_listener = make_listener
        self._listener: _EdgeListener | _ProgressListener | None = None
        self._pending: asyncio.Task[None] | None = None

    @callback
    @override
    def _handle_entities_update(self, tracked_entities: set[str]) -> None:
        if self._pending is not None:
            self._pending.cancel()
        self._pending = self._hass.async_create_task(
            self._async_restart(tracked_entities)
        )

    async def _async_restart(self, tracked_entities: set[str]) -> None:
        if self._listener is not None:
            self._listener.async_detach()
        self._listener = self._make_listener(tracked_entities)
        await self._listener.async_attach()

    @override
    def _unsubscribe(self) -> None:
        super()._unsubscribe()
        if self._pending is not None:
            self._pending.cancel()
            self._pending = None
        if self._listener is not None:
            self._listener.async_detach()
            self._listener = None


class _TypedTrigger(Trigger):
    """A trigger with a target of our calendar entities and options."""

    _schema: vol.Schema

    @classmethod
    @override
    async def async_validate_config(
        cls, hass: HomeAssistant, config: ConfigType
    ) -> ConfigType:
        return cls._schema(config)

    def __init__(self, hass: HomeAssistant, config: TriggerConfig) -> None:
        super().__init__(hass, config)
        if TYPE_CHECKING:
            assert config.target is not None
            assert config.options is not None
        self._target = config.target
        self._options = config.options

    def _make_listener(
        self, entity_ids: set[str], run_action: TriggerActionRunner
    ) -> _EdgeListener | _ProgressListener:
        raise NotImplementedError

    @override
    async def async_attach_runner(
        self,
        run_action: TriggerActionRunner,
        did_not_trigger: TriggerNotTriggeredReporter | None = None,
    ) -> CALLBACK_TYPE:
        target_selection = TargetSelection(self._target)
        if not target_selection.has_any_target:
            raise HomeAssistantError(f"No target defined in {self._target}")
        listener = _TargetListener(
            self._hass,
            target_selection,
            lambda entity_ids: self._make_listener(entity_ids, run_action),
        )
        return await listener.async_setup()


class _EdgeTrigger(_TypedTrigger):
    _schema = _EDGE_SCHEMA
    _edge: str

    @override
    def _make_listener(
        self, entity_ids: set[str], run_action: TriggerActionRunner
    ) -> _EdgeListener:
        return _EdgeListener(
            self._hass, entity_ids, self._edge, self._options, run_action
        )


class EventStartedTrigger(_EdgeTrigger):
    """An event of a type starts: planned or actual, whichever is earlier."""

    _edge = EDGE_START


class EventEndedTrigger(_EdgeTrigger):
    """An event of a type ends: planned or actual, whichever is earlier."""

    _edge = EDGE_END


class ProgressChangedTrigger(_TypedTrigger):
    """An event's stored progress changes."""

    _schema = _PROGRESS_SCHEMA

    @override
    def _make_listener(
        self, entity_ids: set[str], run_action: TriggerActionRunner
    ) -> _ProgressListener:
        return _ProgressListener(self._hass, entity_ids, self._options, run_action)


TRIGGERS: dict[str, type[Trigger]] = {
    "event_started": EventStartedTrigger,
    "event_ended": EventEndedTrigger,
    "progress_changed": ProgressChangedTrigger,
}


async def async_get_triggers(hass: HomeAssistant) -> dict[str, type[Trigger]]:
    """Return the triggers of Typed Calendar."""
    return TRIGGERS
