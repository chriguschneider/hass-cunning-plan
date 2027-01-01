"""Actions to create, find, change and delete typed events (ADR-0004).

They are registered once in ``async_setup``, so an automation that calls one
while the entry is not loaded gets a clear error instead of "service not
found". Written values are checked against the type definition (ADR-0003);
reading never is.
"""

from __future__ import annotations

import dataclasses
import uuid
from collections.abc import Callable, Mapping
from datetime import date, datetime, timedelta
from enum import Enum
from typing import TYPE_CHECKING, Any

import voluptuous as vol
from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.const import ATTR_ENTITY_ID, ENTITY_MATCH_ALL, ENTITY_MATCH_NONE
from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
)
from homeassistant.exceptions import (
    ServiceValidationError,
    Unauthorized,
    UnknownUser,
)
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.service import async_extract_entity_ids
from homeassistant.util import dt as dt_util
from ical.exceptions import EventStoreError

from . import lifecycle
from .const import (
    CONF_FIELDS,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_OPTIONS,
    DATA_ENTITIES,
    DOMAIN,
    KIND_AREA,
    KIND_CHOICE,
    KIND_PERSON,
    KIND_TEXT,
)
from .model import (
    EVENT_PRESENCE_VALUES,
    PRESENCE_INHERIT,
    PROGRESS_PLANNED,
    PROGRESS_RUNNING,
    PROGRESS_VALUES,
    Metadata,
    TypedEvent,
    new_source,
)

if TYPE_CHECKING:
    from .calendar import CunningPlanEntity, Occurrences

SERVICE_CREATE_EVENT = "create_event"
SERVICE_GET_EVENTS = "get_events"
SERVICE_UPDATE_EVENT = "update_event"
SERVICE_DELETE_EVENT = "delete_event"
SERVICE_START_EVENT = "start_event"
SERVICE_FINISH_EVENT = "finish_event"
SERVICE_SKIP_EVENT = "skip_event"
SERVICE_LINK_EVENT = "link_event"
SERVICE_UNLINK_EVENT = "unlink_event"
SERVICE_KEEP_APART = "keep_apart"

ATTR_SUMMARY = "summary"
ATTR_DESCRIPTION = "description"
ATTR_LOCATION = "location"
ATTR_RRULE = "rrule"
ATTR_START_DATE_TIME = "start_date_time"
ATTR_END_DATE_TIME = "end_date_time"
ATTR_START_DATE = "start_date"
ATTR_END_DATE = "end_date"
ATTR_DURATION = "duration"
ATTR_EVENT_TYPE = "event_type"
ATTR_FIELDS = "fields"
ATTR_PROGRESS = "progress"
ATTR_REASON = "reason"
ATTR_PRESENCE = "presence"
ATTR_UID = "uid"
ATTR_RECURRENCE_ID = "recurrence_id"
ATTR_RECURRENCE_RANGE = "recurrence_range"
ATTR_TIME = "time"
ATTR_TOLERANCE = "tolerance"
ATTR_EVENT = "event"
ATTR_WITH_CALENDAR = "with_calendar"
ATTR_WITH_UID = "with_uid"
ATTR_WITH_RECURRENCE_ID = "with_recurrence_id"

# Same value as ical's Range.THIS_AND_FUTURE; leaving the range out changes
# only the occurrence named by ``recurrence_id``, or the whole series without
# one.
RANGE_THIS_AND_FUTURE = "THISANDFUTURE"

DEFAULT_GET_EVENTS_DURATION = timedelta(days=1)

_TIME_KEYS = (ATTR_START_DATE_TIME, ATTR_END_DATE_TIME, ATTR_START_DATE, ATTR_END_DATE)

_TIME_SCHEMA = {
    vol.Optional(ATTR_START_DATE_TIME): cv.datetime,
    vol.Optional(ATTR_END_DATE_TIME): cv.datetime,
    vol.Optional(ATTR_START_DATE): cv.date,
    vol.Optional(ATTR_END_DATE): cv.date,
}
_CORE_SCHEMA = {
    vol.Optional(ATTR_DESCRIPTION): cv.string,
    vol.Optional(ATTR_LOCATION): cv.string,
    vol.Optional(ATTR_RRULE): cv.string,
}
_FIELDS_SCHEMA = {
    vol.Optional(ATTR_FIELDS): vol.Schema({cv.string: vol.Any(None, cv.string)}),
}
_PRESENCE_SCHEMA = {
    vol.Optional(ATTR_PRESENCE): vol.In(
        sorted({PRESENCE_INHERIT, *EVENT_PRESENCE_VALUES})
    ),
}
_PROGRESS_SCHEMA = {
    vol.Optional(ATTR_PROGRESS): vol.In(sorted(PROGRESS_VALUES)),
    vol.Optional(ATTR_REASON): cv.string,
}
_OCCURRENCE_SCHEMA = {
    vol.Required(ATTR_UID): cv.string,
    vol.Optional(ATTR_RECURRENCE_ID): cv.string,
    # The UI selector sends "thisandfuture": translation keys must be lower case.
    vol.Optional(ATTR_RECURRENCE_RANGE): vol.All(
        cv.string, vol.Upper, vol.In([RANGE_THIS_AND_FUTURE])
    ),
}

CREATE_SCHEMA = cv.make_entity_service_schema(
    {
        vol.Optional(ATTR_SUMMARY): cv.string,
        **_TIME_SCHEMA,
        **_CORE_SCHEMA,
        vol.Optional(ATTR_EVENT_TYPE): cv.string,
        **_FIELDS_SCHEMA,
        **_PRESENCE_SCHEMA,
        **_PROGRESS_SCHEMA,
    }
)
GET_SCHEMA = cv.make_entity_service_schema(
    {
        vol.Optional(ATTR_START_DATE_TIME): cv.datetime,
        vol.Optional(ATTR_END_DATE_TIME): cv.datetime,
        vol.Optional(ATTR_DURATION): cv.time_period,
        vol.Optional(ATTR_EVENT_TYPE): cv.string,
        vol.Optional(ATTR_FIELDS): vol.Schema({cv.string: cv.string}),
        vol.Optional(ATTR_PROGRESS): vol.In(sorted(PROGRESS_VALUES)),
    }
)
UPDATE_SCHEMA = cv.make_entity_service_schema(
    {
        **_OCCURRENCE_SCHEMA,
        vol.Optional(ATTR_SUMMARY): cv.string,
        **_TIME_SCHEMA,
        **_CORE_SCHEMA,
        vol.Optional(ATTR_EVENT_TYPE): cv.string,
        **_FIELDS_SCHEMA,
        **_PRESENCE_SCHEMA,
        **_PROGRESS_SCHEMA,
    }
)
DELETE_SCHEMA = cv.make_entity_service_schema(dict(_OCCURRENCE_SCHEMA))

# start, finish and skip find one occurrence: by uid, or by type and fields.
_FIND_SCHEMA = {
    vol.Optional(ATTR_UID): cv.string,
    vol.Optional(ATTR_RECURRENCE_ID): cv.string,
    vol.Optional(ATTR_EVENT_TYPE): cv.string,
    vol.Optional(ATTR_FIELDS): vol.Schema({cv.string: cv.string}),
}
START_SCHEMA = cv.make_entity_service_schema(
    {
        **_FIND_SCHEMA,
        vol.Optional(ATTR_TIME): cv.datetime,
        vol.Optional(ATTR_TOLERANCE): cv.positive_time_period,
        vol.Optional(ATTR_SUMMARY): cv.string,
    }
)
FINISH_SCHEMA = cv.make_entity_service_schema(
    {**_FIND_SCHEMA, vol.Optional(ATTR_TIME): cv.datetime}
)
SKIP_SCHEMA = cv.make_entity_service_schema(
    {
        **_FIND_SCHEMA,
        vol.Optional(ATTR_TOLERANCE): cv.positive_time_period,
        vol.Optional(ATTR_REASON): cv.string,
    }
)
LINK_SCHEMA = cv.make_entity_service_schema(
    {
        vol.Required(ATTR_UID): cv.string,
        vol.Optional(ATTR_RECURRENCE_ID): cv.string,
        vol.Required(ATTR_WITH_CALENDAR): vol.All(
            cv.entity_id, cv.entity_domain("calendar")
        ),
        vol.Required(ATTR_WITH_UID): cv.string,
        vol.Optional(ATTR_WITH_RECURRENCE_ID): cv.string,
    }
)
KEEP_APART_SCHEMA = cv.make_entity_service_schema(
    {
        vol.Required(ATTR_UID): cv.string,
        vol.Required(ATTR_WITH_CALENDAR): vol.All(
            cv.entity_id, cv.entity_domain("calendar")
        ),
        vol.Required(ATTR_WITH_UID): cv.string,
    }
)
UNLINK_SCHEMA = cv.make_entity_service_schema(
    {
        vol.Required(ATTR_UID): cv.string,
        vol.Optional(ATTR_RECURRENCE_ID): cv.string,
    }
)


def async_setup_services(hass: HomeAssistant) -> None:
    """Register the actions of the integration."""
    for name, schema, handler, response in (
        (
            SERVICE_CREATE_EVENT,
            CREATE_SCHEMA,
            _async_create_event,
            SupportsResponse.OPTIONAL,
        ),
        (SERVICE_GET_EVENTS, GET_SCHEMA, _async_get_events, SupportsResponse.ONLY),
        (
            SERVICE_UPDATE_EVENT,
            UPDATE_SCHEMA,
            _async_update_event,
            SupportsResponse.NONE,
        ),
        (
            SERVICE_DELETE_EVENT,
            DELETE_SCHEMA,
            _async_delete_event,
            SupportsResponse.NONE,
        ),
        (
            SERVICE_START_EVENT,
            START_SCHEMA,
            _async_start_event,
            SupportsResponse.OPTIONAL,
        ),
        (
            SERVICE_FINISH_EVENT,
            FINISH_SCHEMA,
            _async_finish_event,
            SupportsResponse.OPTIONAL,
        ),
        (
            SERVICE_SKIP_EVENT,
            SKIP_SCHEMA,
            _async_skip_event,
            SupportsResponse.OPTIONAL,
        ),
        (SERVICE_LINK_EVENT, LINK_SCHEMA, _async_link_event, SupportsResponse.NONE),
        (
            SERVICE_UNLINK_EVENT,
            UNLINK_SCHEMA,
            _async_unlink_event,
            SupportsResponse.NONE,
        ),
        (
            SERVICE_KEEP_APART,
            KEEP_APART_SCHEMA,
            _async_keep_apart,
            SupportsResponse.NONE,
        ),
    ):
        hass.services.async_register(
            DOMAIN, name, handler, schema=schema, supports_response=response
        )


def _error(key: str, **placeholders: Any) -> ServiceValidationError:
    return ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key=key,
        translation_placeholders={k: str(v) for k, v in placeholders.items()},
    )


def _listing(values: Any) -> str:
    return ", ".join(sorted(str(value) for value in values)) or "-"


async def _async_entity_permission(
    call: ServiceCall,
) -> Callable[[str, str], bool] | None:
    """Return the caller's entity check, ``None`` if everything is allowed.

    Like core's entity services: a call without a user (an automation) and
    an admin may do everything; an unknown user may do nothing.
    """
    if not (user_id := call.context.user_id):
        return None
    user = await call.hass.auth.async_get_user(user_id)
    if user is None:
        raise UnknownUser(context=call.context, user_id=user_id)
    if user.is_admin:
        return None
    return user.permissions.check_entity


async def _async_targets(
    call: ServiceCall, policy: str = POLICY_CONTROL
) -> list[CunningPlanEntity]:
    """Return the loaded calendar entities the call targets.

    Writing actions need ``POLICY_CONTROL``, reading ones ``POLICY_READ``.
    As in core, every calendar the call names, or reaches through an area or
    a device, must be permitted; checked before anything else is said about
    it.
    """
    check = await _async_entity_permission(call)
    loaded: Mapping[str, CunningPlanEntity] = call.hass.data.get(DATA_ENTITIES, {})
    explicit = set(cv.ensure_list(call.data.get(ATTR_ENTITY_ID) or [])) - {
        ENTITY_MATCH_ALL,
        ENTITY_MATCH_NONE,
    }
    entity_ids = await async_extract_entity_ids(call)
    if check is not None:
        for entity_id in sorted(explicit | (entity_ids & loaded.keys())):
            if not check(entity_id, policy):
                raise Unauthorized(
                    context=call.context, entity_id=entity_id, permission=policy
                )
    for entity_id in sorted(explicit - loaded.keys()):
        raise _error("calendar_not_loaded", entity_id=entity_id)
    targets = [loaded[entity_id] for entity_id in sorted(entity_ids & loaded.keys())]
    if not targets:
        raise _error("no_calendar_targeted")
    return targets


async def _async_single_target(call: ServiceCall) -> CunningPlanEntity:
    targets = await _async_targets(call, POLICY_CONTROL)
    if len(targets) != 1:
        raise _error("single_calendar_required")
    return targets[0]


# --- validation against the type definition (ADR-0003) --------------------


def _check_type(entity: CunningPlanEntity, type_key: str) -> Mapping[str, Any]:
    """Return the definition of a type this calendar may use."""
    if (definition := entity.types.get(type_key)) is None:
        raise _error(
            "unknown_type", event_type=type_key, allowed=_listing(entity.types)
        )
    if entity.allowed_types and type_key not in entity.allowed_types:
        raise _error(
            "type_not_allowed",
            event_type=type_key,
            allowed=_listing(entity.allowed_types),
        )
    return definition


def _check_fields(
    hass: HomeAssistant,
    definition: Mapping[str, Any],
    type_key: str,
    values: Mapping[str, str | None],
) -> None:
    """Check the values given for fields; ``None`` removes a field."""
    defined = {row[CONF_KEY]: row for row in definition.get(CONF_FIELDS) or []}
    for key, value in values.items():
        if value is None:
            continue
        if (row := defined.get(key)) is None:
            raise _error(
                "unknown_field",
                field=key,
                event_type=type_key,
                allowed=_listing(defined),
            )
        kind = row.get(CONF_KIND, KIND_TEXT)
        if kind == KIND_CHOICE and value not in (
            options := row.get(CONF_OPTIONS) or []
        ):
            raise _error(
                "invalid_choice", field=key, value=value, allowed=_listing(options)
            )
        if kind == KIND_PERSON and not (
            value.startswith("person.") and hass.states.get(value)
        ):
            raise _error(
                "unknown_person",
                field=key,
                value=value,
                allowed=_listing(hass.states.async_entity_ids("person")),
            )
        if kind == KIND_AREA and ar.async_get(hass).async_get_area(value) is None:
            raise _error(
                "unknown_area",
                field=key,
                value=value,
                allowed=_listing(
                    area.id for area in ar.async_get(hass).async_list_areas()
                ),
            )


# --- time handling ---------------------------------------------------------


def _aware(value: datetime) -> datetime:
    """Read a datetime without a time zone as local time."""
    if value.tzinfo is None:
        return value.replace(tzinfo=dt_util.get_default_time_zone())
    return value


def _times(data: Mapping[str, Any], *, complete: bool) -> dict[str, Any]:
    """Return ``dtstart``/``dtend`` from the time keys of a call.

    With ``complete`` (create) both ends are needed; an all-day event
    without an end lasts one day.
    """
    timed = ATTR_START_DATE_TIME in data or ATTR_END_DATE_TIME in data
    dated = ATTR_START_DATE in data or ATTR_END_DATE in data
    if timed and dated:
        raise _error("time_kinds_mixed")
    if not timed and not dated:
        if complete:
            raise _error("time_required")
        return {}
    if timed:
        if complete and not (
            ATTR_START_DATE_TIME in data and ATTR_END_DATE_TIME in data
        ):
            raise _error("time_required")
        start, end = data.get(ATTR_START_DATE_TIME), data.get(ATTR_END_DATE_TIME)
    else:
        start, end = data.get(ATTR_START_DATE), data.get(ATTR_END_DATE)
        if complete:
            if start is None:
                raise _error("time_required")
            end = end or start + timedelta(days=1)
    times: dict[str, Any] = {}
    if start is not None:
        times["dtstart"] = start
    if end is not None:
        times["dtend"] = end
    return times


def _core(data: Mapping[str, Any]) -> dict[str, Any]:
    core = {
        key: data[key]
        for key in (ATTR_SUMMARY, ATTR_DESCRIPTION, ATTR_LOCATION)
        if key in data
    }
    if ATTR_RRULE in data:
        core["rrule"] = data[ATTR_RRULE]
    return core


def _stored_presence(value: str | None) -> str | None:
    """The event's own presence as stored; ``inherit`` stores nothing."""
    return None if value in (None, PRESENCE_INHERIT) else value


# --- create_event ------------------------------------------------------------


async def _async_create_event(call: ServiceCall) -> ServiceResponse:
    data = call.data
    entity = await _async_single_target(call)
    type_key = data.get(ATTR_EVENT_TYPE)
    if type_key is None and entity.default_type in entity.types:
        type_key = entity.default_type
    fields = dict(data.get(ATTR_FIELDS) or {})
    summary = data.get(ATTR_SUMMARY)
    metadata: Metadata | None = None
    if type_key is not None:
        definition = _check_type(entity, type_key)
        _check_fields(call.hass, definition, type_key, fields)
        summary = summary or definition.get(CONF_NAME) or type_key
    elif fields:
        raise _error("fields_need_type")
    if not summary:
        raise _error("summary_required")
    presence = _stored_presence(data.get(ATTR_PRESENCE))
    if (
        type_key is not None
        or presence is not None
        or ATTR_PROGRESS in data
        or ATTR_REASON in data
    ):
        metadata = Metadata(
            event_type=type_key,
            fields={k: v for k, v in fields.items() if v is not None},
            progress=data.get(ATTR_PROGRESS, "planned"),
            reason=data.get(ATTR_REASON),
            presence=presence,
        )
    event = {**_core(data), "summary": summary, **_times(data, complete=True)}
    uid = await entity.async_create_typed_event(event, metadata)
    return {ATTR_UID: uid}


# --- get_events --------------------------------------------------------------


def _event_to_dict(event: TypedEvent) -> dict[str, Any]:
    """Every attribute of the event, in plain JSON types."""
    result: dict[str, Any] = {}
    for item in dataclasses.fields(event):
        value = getattr(event, item.name)
        if isinstance(value, datetime | date):
            value = value.isoformat()
        elif isinstance(value, Enum):
            value = value.value
        result[item.name] = value
    return result


def _matches(event: TypedEvent, data: Mapping[str, Any]) -> bool:
    if (wanted := data.get(ATTR_EVENT_TYPE)) is not None:
        if event.event_type != wanted:
            return False
    if (wanted := data.get(ATTR_PROGRESS)) is not None:
        if event.progress != wanted:
            return False
    return all(
        event.fields.get(k) == v for k, v in (data.get(ATTR_FIELDS) or {}).items()
    )


async def _async_get_events(call: ServiceCall) -> ServiceResponse:
    data = call.data
    if ATTR_END_DATE_TIME in data and ATTR_DURATION in data:
        raise _error("end_and_duration")
    start = _aware(data.get(ATTR_START_DATE_TIME) or dt_util.now())
    if ATTR_END_DATE_TIME in data:
        end = _aware(data[ATTR_END_DATE_TIME])
    else:
        end = start + data.get(ATTR_DURATION, DEFAULT_GET_EVENTS_DURATION)
    response: dict[str, Any] = {}
    for entity in await _async_targets(call, POLICY_READ):
        events = await entity.async_get_events(call.hass, start, end)
        response[entity.entity_id] = {
            "events": [_event_to_dict(e) for e in events if _matches(e, data)]
        }
    return response


# --- update_event ------------------------------------------------------------


async def _async_update_event(call: ServiceCall) -> None:
    data = call.data
    entity = await _async_single_target(call)
    uid = data[ATTR_UID]
    recurrence_id = data.get(ATTR_RECURRENCE_ID)
    if ATTR_RECURRENCE_RANGE in data and recurrence_id is None:
        raise _error("range_needs_recurrence_id")

    core = {**_core(data), **_times(data, complete=False)}
    metadata_keys = (
        ATTR_EVENT_TYPE,
        ATTR_FIELDS,
        ATTR_PRESENCE,
        ATTR_PROGRESS,
        ATTR_REASON,
    )
    changes_metadata = any(key in data for key in metadata_keys)
    if not core and not changes_metadata:
        raise _error("nothing_to_update")

    new_type = data.get(ATTR_EVENT_TYPE)
    fields: dict[str, str | None] = dict(data.get(ATTR_FIELDS) or {})
    if changes_metadata:
        try:
            current = entity.stored_metadata(uid, recurrence_id)
        except EventStoreError as err:
            raise _error("cannot_change_event", error=err) from err
        type_key = new_type or (current.event_type if current else None)
        if new_type is not None:
            _check_type(entity, new_type)
        if any(value is not None for value in fields.values()):
            if type_key is None:
                raise _error("fields_need_type")
            definition = entity.types.get(type_key)
            if definition is None:
                # A type that no longer exists cannot judge new values.
                raise _error(
                    "unknown_type", event_type=type_key, allowed=_listing(entity.types)
                )
            _check_fields(call.hass, definition, type_key, fields)

    def change_metadata(metadata: Metadata) -> None:
        if new_type is not None:
            metadata.event_type = new_type
        for key, value in fields.items():
            if value is None:
                metadata.fields.pop(key, None)
            else:
                metadata.fields[key] = value
        if ATTR_PRESENCE in data:
            metadata.presence = _stored_presence(data[ATTR_PRESENCE])
            # A value a newer version wrote is replaced too.
            metadata.unknown.pop(ATTR_PRESENCE, None)
        if ATTR_PROGRESS in data:
            metadata.progress = data[ATTR_PROGRESS]
        if ATTR_REASON in data:
            metadata.reason = data[ATTR_REASON]
        if data.get(ATTR_PROGRESS) == PROGRESS_PLANNED:
            # Back to planned: start and end are the plan again (ADR-0004,
            # amendment 2026-12-31). A stale plan would keep the trigger edge.
            metadata.planned_start = None
            metadata.planned_end = None
            metadata.reason = None

    await entity.async_update_typed_event(
        uid,
        core,
        change_metadata if changes_metadata else None,
        recurrence_id=recurrence_id,
        recurrence_range=data.get(ATTR_RECURRENCE_RANGE),
    )


# --- delete_event ------------------------------------------------------------


async def _async_delete_event(call: ServiceCall) -> None:
    data = call.data
    entity = await _async_single_target(call)
    if ATTR_RECURRENCE_RANGE in data and data.get(ATTR_RECURRENCE_ID) is None:
        raise _error("range_needs_recurrence_id")
    await entity.async_delete_event(
        data[ATTR_UID],
        data.get(ATTR_RECURRENCE_ID),
        data.get(ATTR_RECURRENCE_RANGE),
    )


# --- start_event, finish_event, skip_event (ADR-0004) ----------------------


@dataclasses.dataclass(frozen=True)
class _Selection:
    """Which occurrence a call means: a uid, or a type and field values."""

    uid: str | None
    recurrence_id: str | None
    event_type: str | None
    fields: dict[str, str]
    type_name: str | None

    def matching(self, events: list[TypedEvent]) -> list[TypedEvent]:
        return [e for e in events if lifecycle.matches(e, self.event_type, self.fields)]


def _selection(call: ServiceCall, entity: CunningPlanEntity) -> _Selection:
    """Read and check how the call names its occurrence.

    With a ``uid`` the type and fields are ignored: the uid wins.
    """
    data = call.data
    if ATTR_UID in data:
        return _Selection(data[ATTR_UID], data.get(ATTR_RECURRENCE_ID), None, {}, None)
    if ATTR_RECURRENCE_ID in data:
        raise _error("recurrence_id_needs_uid")
    if (type_key := data.get(ATTR_EVENT_TYPE)) is None:
        raise _error("uid_or_type_required")
    definition = _check_type(entity, type_key)
    fields = dict(data.get(ATTR_FIELDS) or {})
    _check_fields(call.hass, definition, type_key, fields)
    return _Selection(None, None, type_key, fields, definition.get(CONF_NAME))


def _when(data: Mapping[str, Any]) -> datetime:
    """The reported time: ``time`` if given, which may not lie ahead."""
    now = dt_util.now()
    if ATTR_TIME not in data:
        return now
    if (at := _aware(data[ATTR_TIME])) > now:
        raise _error("time_in_future", time=at.isoformat())
    return at


def _occurrence_response(event: TypedEvent) -> ServiceResponse:
    return {
        ATTR_UID: event.uid,
        ATTR_RECURRENCE_ID: event.recurrence_id,
        ATTR_EVENT: _event_to_dict(event),
    }


def _around(
    occurrences: Occurrences, at: datetime, tolerance: timedelta
) -> list[TypedEvent]:
    """Occurrences that start within ``tolerance`` of ``at`` or cover it."""
    # overlapping() excludes its end; an event starting exactly at
    # at + tolerance is still within tolerance.
    return occurrences.overlapping(
        at - tolerance, at + tolerance + timedelta(seconds=1)
    )


async def _async_start_event(call: ServiceCall) -> ServiceResponse:
    data = call.data
    entity = await _async_single_target(call)
    selection = _selection(call, entity)
    at = _when(data)
    tolerance = data.get(ATTR_TOLERANCE, lifecycle.DEFAULT_TOLERANCE)
    summary = data.get(ATTR_SUMMARY) or selection.type_name or selection.event_type

    def record(occurrences: Occurrences) -> tuple[str, str | None]:
        if selection.uid is not None:
            event = occurrences.get(selection.uid, selection.recurrence_id)
        else:
            candidates = selection.matching(_around(occurrences, at, tolerance))
            event = lifecycle.pick_to_start(candidates, at, tolerance)
        if event is None:
            start, end = lifecycle.unplanned(at)
            metadata = Metadata(
                event_type=selection.event_type,
                fields=dict(selection.fields),
                progress=PROGRESS_RUNNING,
            )
            return occurrences.add(str(summary), start, end, metadata), None
        if (change := lifecycle.start(event, at)) is not None:
            occurrences.apply(event, change)
        return str(event.uid), event.recurrence_id

    return _occurrence_response(await entity.async_record(record))


async def _async_finish_event(call: ServiceCall) -> ServiceResponse:
    data = call.data
    entity = await _async_single_target(call)
    selection = _selection(call, entity)
    at = _when(data)

    def record(occurrences: Occurrences) -> tuple[str, str | None]:
        if selection.uid is not None:
            event = occurrences.get(selection.uid, selection.recurrence_id)
        else:
            started = occurrences.started_until(occurrences.now)
            event = lifecycle.pick_to_finish(selection.matching(started))
        if event is None:
            raise _error("nothing_to_finish", event_type=selection.event_type)
        if (change := lifecycle.finish(event, at)) is not None:
            occurrences.apply(event, change)
        return str(event.uid), event.recurrence_id

    return _occurrence_response(await entity.async_record(record))


async def _async_skip_event(call: ServiceCall) -> ServiceResponse:
    data = call.data
    entity = await _async_single_target(call)
    selection = _selection(call, entity)
    at = dt_util.now()
    tolerance = data.get(ATTR_TOLERANCE, lifecycle.DEFAULT_TOLERANCE)

    def record(occurrences: Occurrences) -> tuple[str, str | None]:
        if selection.uid is not None:
            event = occurrences.get(selection.uid, selection.recurrence_id)
        else:
            candidates = selection.matching(_around(occurrences, at, tolerance))
            event = lifecycle.pick_to_start(candidates, at, tolerance)
        if event is None:
            raise _error("nothing_to_skip", event_type=selection.event_type)
        if (change := lifecycle.skip(event, data.get(ATTR_REASON))) is not None:
            occurrences.apply(event, change)
        return str(event.uid), event.recurrence_id

    return _occurrence_response(await entity.async_record(record))


# --- link_event, unlink_event (ADR-0008) -------------------------------------


async def _async_require(call: ServiceCall, entity_id: str, policy: str) -> None:
    """Raise unless the caller has ``policy`` on ``entity_id``."""
    check = await _async_entity_permission(call)
    if check is not None and not check(entity_id, policy):
        raise Unauthorized(context=call.context, entity_id=entity_id, permission=policy)


def _loaded(hass: HomeAssistant) -> Mapping[str, CunningPlanEntity]:
    return hass.data.get(DATA_ENTITIES, {})


async def _async_link_event(call: ServiceCall) -> None:
    hass = call.hass
    data = call.data
    entity = await _async_single_target(call)
    uid, recurrence_id = data[ATTR_UID], data.get(ATTR_RECURRENCE_ID)
    with_calendar = data[ATTR_WITH_CALENDAR]
    with_uid = data[ATTR_WITH_UID]
    with_recurrence_id = data.get(ATTR_WITH_RECURRENCE_ID)
    registry_entry = er.async_get(hass).async_get(with_calendar)

    if (other := _loaded(hass).get(with_calendar)) is None:
        if registry_entry is not None and registry_entry.platform == DOMAIN:
            await _async_require(call, with_calendar, POLICY_CONTROL)
            raise _error("calendar_not_loaded", entity_id=with_calendar)
        await _async_require(call, with_calendar, POLICY_READ)
        if registry_entry is None and hass.states.get(with_calendar) is None:
            raise _error("unknown_calendar", entity_id=with_calendar)
        await entity.async_check_event(uid, recurrence_id)
        # By registry id, so a renamed entity keeps the link (ADR-0008).
        source = new_source(
            registry_entry.id if registry_entry is not None else with_calendar,
            with_uid,
            with_recurrence_id,
        )

        def set_source(metadata: Metadata) -> None:
            metadata.source = dict(source)

        await entity.async_change_links(uid, recurrence_id, set_source, create=True)
        await _async_forget_not_same(entity, uid, with_calendar, with_uid)
        return

    await _async_require(call, with_calendar, POLICY_CONTROL)
    if (other.entity_id, with_uid) == (entity.entity_id, uid):
        raise _error("link_to_itself", uid=uid)
    await entity.async_check_event(uid, recurrence_id)
    await other.async_check_event(with_uid, with_recurrence_id)
    groups = [
        metadata.group
        for metadata in (
            _links_of(entity, uid, recurrence_id),
            _links_of(other, with_uid, with_recurrence_id),
        )
        if metadata is not None and metadata.group is not None
    ]
    group = groups[0] if groups else uuid.uuid4().hex
    merged = {g for g in groups if g != group}
    if merged:
        # Every calendar that holds a member of the other group is written.
        holders = [
            (calendar, old)
            for calendar in _loaded(hass).values()
            for old in merged
            if await calendar.async_group_uids(old)
        ]
        for calendar, _ in holders:
            await _async_require(call, calendar.entity_id, POLICY_CONTROL)
        for calendar, old in holders:
            await calendar.async_change_group(old, group)

    def set_group(metadata: Metadata) -> None:
        metadata.group = group

    await entity.async_change_links(uid, recurrence_id, set_group, create=True)
    await other.async_change_links(with_uid, with_recurrence_id, set_group, create=True)
    await _async_forget_not_same(entity, uid, other.entity_id, with_uid)
    await _async_forget_not_same(other, with_uid, entity.entity_id, uid)


def _is_entry_for(
    entity: CunningPlanEntity, item: Mapping[str, str], calendar_id: str, uid: str
) -> bool:
    """Whether a ``not_same`` entry names ``uid`` of the calendar ``calendar_id``."""
    return item["uid"] == uid and entity.entity_id_of(item["calendar"]) == calendar_id


def _has_entry(
    entity: CunningPlanEntity, uid: str, calendar_id: str, other_uid: str
) -> bool:
    try:
        metadata = entity.component_metadata(uid)
    except EventStoreError as err:
        raise _error("event_not_found", uid=uid, calendar=entity.entity_id) from err
    return any(
        _is_entry_for(entity, item, calendar_id, other_uid)
        for m in metadata
        for item in m.not_same
    )


async def _async_forget_not_same(
    entity: CunningPlanEntity, uid: str, calendar_id: str, other_uid: str
) -> None:
    """Remove the "not the same" entry of a pair that was just linked."""
    if not _has_entry(entity, uid, calendar_id, other_uid):
        return

    def remove(metadata: Metadata) -> None:
        metadata.not_same = [
            item
            for item in metadata.not_same
            if not _is_entry_for(entity, item, calendar_id, other_uid)
        ]

    await entity.async_change_links(uid, None, remove, create=False)


# --- keep_apart (ADR-0008, amendment 2027-01-01) -----------------------------


def _linked(
    entity: CunningPlanEntity,
    uid: str,
    other: CunningPlanEntity | None,
    with_calendar: str,
    with_uid: str,
) -> bool:
    """Whether two events are linked: by ``source``, or by a shared ``group``."""
    mine = entity.component_metadata(uid)
    if other is None:
        return any(
            m.source is not None
            and m.source["uid"] == with_uid
            and entity.entity_id_of(m.source["calendar"]) == with_calendar
            for m in mine
        )
    groups = {m.group for m in mine if m.group is not None}
    return any(m.group in groups for m in other.component_metadata(with_uid))


async def _async_keep_apart(call: ServiceCall) -> None:
    hass = call.hass
    data = call.data
    entity = await _async_single_target(call)
    uid = data[ATTR_UID]
    with_calendar = data[ATTR_WITH_CALENDAR]
    with_uid = data[ATTR_WITH_UID]
    registry_entry = er.async_get(hass).async_get(with_calendar)
    other = _loaded(hass).get(with_calendar)

    if other is None:
        if registry_entry is not None and registry_entry.platform == DOMAIN:
            await _async_require(call, with_calendar, POLICY_CONTROL)
            raise _error("calendar_not_loaded", entity_id=with_calendar)
        await _async_require(call, with_calendar, POLICY_READ)
        if registry_entry is None and hass.states.get(with_calendar) is None:
            raise _error("unknown_calendar", entity_id=with_calendar)
    else:
        await _async_require(call, with_calendar, POLICY_CONTROL)
        if (other.entity_id, with_uid) == (entity.entity_id, uid):
            raise _error("link_to_itself", uid=uid)
        await other.async_check_event(with_uid, None)
    await entity.async_check_event(uid, None)

    if _linked(entity, uid, other, with_calendar, with_uid):
        raise _error("keep_apart_linked", uid=uid, with_uid=with_uid)
    if _has_entry(entity, uid, with_calendar, with_uid) or (
        other is not None and _has_entry(other, with_uid, entity.entity_id, uid)
    ):
        return

    # By registry id, so a renamed entity keeps it (ADR-0008).
    calendar_key = registry_entry.id if registry_entry is not None else with_calendar

    def add(metadata: Metadata) -> None:
        if not any(
            _is_entry_for(entity, item, with_calendar, with_uid)
            for item in metadata.not_same
        ):
            metadata.not_same.append({"calendar": calendar_key, "uid": with_uid})

    await entity.async_change_links(uid, None, add, create=True)


def _links_of(
    entity: CunningPlanEntity, uid: str, recurrence_id: str | None
) -> Metadata | None:
    try:
        return entity.stored_metadata(uid, recurrence_id)
    except EventStoreError as err:
        raise _error("event_not_found", uid=uid, calendar=entity.entity_id) from err


async def _async_unlink_event(call: ServiceCall) -> None:
    hass = call.hass
    data = call.data
    entity = await _async_single_target(call)
    uid, recurrence_id = data[ATTR_UID], data.get(ATTR_RECURRENCE_ID)
    await entity.async_check_event(uid, recurrence_id)
    current = _links_of(entity, uid, recurrence_id)
    group = current.group if current is not None else None

    def clear(metadata: Metadata) -> None:
        metadata.source = None
        metadata.group = None

    await entity.async_change_links(uid, recurrence_id, clear, create=False)
    if group is None:
        return
    members = [
        (calendar, member)
        for calendar in _loaded(hass).values()
        for member in await calendar.async_group_uids(group)
    ]
    if len(members) == 1:
        # A group of one links nothing; it goes as well. Only where the caller
        # may write: the unlink itself is already done, and a leftover group
        # of one is harmless.
        [(calendar, _)] = members
        check = await _async_entity_permission(call)
        if check is None or check(calendar.entity_id, POLICY_CONTROL):
            await calendar.async_change_group(group, None)
