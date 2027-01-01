"""Actions: create, find, change and delete typed events (ADR-0004)."""

from __future__ import annotations

import datetime
import json
from pathlib import Path
from types import MappingProxyType
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.calendar import DATA_COMPONENT
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import ServiceValidationError, Unauthorized, UnknownUser
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import entity_registry as er
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.event import Event
from ical.types import ExtraProperty, Recur
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser

from custom_components.cunning_plan.const import DOMAIN
from custom_components.cunning_plan.model import (
    METADATA_PROPERTY,
    Metadata,
    dump_metadata,
    read_metadata,
)

ALEX = "calendar.alex"
SAM = "calendar.sam"
ALEX_ID = "subentry_alex"
SAM_ID = "subentry_sam"
SERIES_UID = "series-sleep"
FOREIGN = ExtraProperty(name="x-other-app", value='keep; me, "as is"')
COMPONENT = Path(__file__).parent.parent / "custom_components" / "cunning_plan"
_RECORDING_SERVICES = ("start_event", "finish_event", "skip_event")

MOWING_FIELDS = [
    {"key": "who", "name": "Who", "kind": "person"},
    {"key": "mood", "name": "Mood", "kind": "choice", "options": ["good", "tired"]},
    {"key": "where", "name": "Where", "kind": "area"},
    {"key": "note", "name": "Note", "kind": "text"},
]


def _subentry(subentry_id: str, subentry_type: str, title: str, **data: Any):
    return ConfigSubentry(
        data=MappingProxyType(data),
        subentry_id=subentry_id,
        subentry_type=subentry_type,
        title=title,
        unique_id=None,
    )


@pytest.fixture
def config_entry(hass: HomeAssistant) -> MockConfigEntry:
    """Three types; Alex allows sleep and mowing, defaults to sleep."""
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry(
            "t_sleep", "event_type", "Sleep", key="sleep", name="Sleep", presence="home"
        ),
        _subentry(
            "t_mowing",
            "event_type",
            "Mowing",
            key="mowing",
            name="Mowing",
            fields=MOWING_FIELDS,
        ),
        _subentry(
            "t_school",
            "event_type",
            "School",
            key="school",
            name="School",
            presence="away",
        ),
        _subentry(
            ALEX_ID,
            "calendar",
            "Alex",
            name="Alex",
            types=["sleep", "mowing"],
            default_type="sleep",
        ),
        _subentry(SAM_ID, "calendar", "Sam", name="Sam", types=[]),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


def _write_series(hass: HomeAssistant) -> None:
    """Alex's file: a typed five-day series with a foreign property."""
    metadata = Metadata(event_type="mowing", fields={"note": "front", "mood": "good"})
    calendar = Calendar()
    calendar.events.append(
        Event(
            uid=SERIES_UID,
            summary="Mow",
            start=datetime.datetime(2027, 1, 11, 9, 0),
            end=datetime.datetime(2027, 1, 11, 10, 0),
            rrule=Recur.from_rrule("FREQ=DAILY;COUNT=5"),
            extras=[
                FOREIGN,
                ExtraProperty(name=METADATA_PROPERTY, value=dump_metadata(metadata)),
            ],
        )
    )
    path = Path(hass.config.path(".storage", f"cunning_plan.{ALEX_ID}.ics"))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(IcsCalendarStream.calendar_to_ics(calendar), encoding="utf-8")


@pytest.fixture
async def loaded(hass: HomeAssistant, config_entry: MockConfigEntry) -> None:
    """The entry is set up, with a series in Alex's calendar."""
    await hass.config.async_set_time_zone("UTC")
    _write_series(hass)
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    hass.states.async_set("person.alex", "home")
    ar.async_get(hass).async_create("Front lawn")


async def _call(
    hass: HomeAssistant, service: str, entity_id: Any = ALEX, **data: Any
) -> Any:
    return await hass.services.async_call(
        DOMAIN,
        service,
        {"entity_id": entity_id, **data},
        blocking=True,
        return_response=service in ("get_events", "create_event", *_RECORDING_SERVICES),
    )


async def _events(hass: HomeAssistant, entity_id: Any = ALEX, **data: Any):
    response = await _call(
        hass,
        "get_events",
        entity_id,
        start_date_time="2027-01-10 00:00:00",
        end_date_time="2027-01-20 00:00:00",
        **data,
    )
    return response


def _file(hass: HomeAssistant) -> str:
    return Path(hass.config.path(".storage", f"cunning_plan.{ALEX_ID}.ics")).read_text(
        encoding="utf-8"
    )


# --- create_event ----------------------------------------------------------


async def test_create_event_returns_uid_and_uses_default_type(
    hass: HomeAssistant, loaded: None
) -> None:
    """Without a summary and type the calendar's default type and its name apply."""
    response = await _call(
        hass,
        "create_event",
        start_date_time="2027-01-15 21:00:00",
        end_date_time="2027-01-16 07:00:00",
    )
    uid = response["uid"]
    events = (await _events(hass))[ALEX]["events"]
    created = next(e for e in events if e["uid"] == uid)
    assert created["summary"] == "Sleep"
    assert created["event_type"] == "sleep"
    assert created["progress"] == "planned"
    assert created["start"] == "2027-01-15T21:00:00+00:00"
    assert created["recurrence_id"] is None


async def test_create_event_with_fields_and_all_day(
    hass: HomeAssistant, loaded: None
) -> None:
    """All-day events take dates, and field values are stored as given."""
    response = await _call(
        hass,
        "create_event",
        summary="Lawn",
        start_date="2027-01-15",
        event_type="mowing",
        fields={"who": "person.alex", "where": "front_lawn", "mood": "tired"},
        description="Before the rain",
        location="Garden",
    )
    events = (await _events(hass))[ALEX]["events"]
    created = next(e for e in events if e["uid"] == response["uid"])
    assert created["start"] == "2027-01-15"
    assert created["end"] == "2027-01-16"
    assert created["fields"] == {
        "who": "person.alex",
        "where": "front_lawn",
        "mood": "tired",
    }
    assert created["description"] == "Before the rain"
    assert created["location"] == "Garden"


async def test_create_recurring_event(hass: HomeAssistant, loaded: None) -> None:
    """An rrule makes a series; the response carries every occurrence's id."""
    await _call(
        hass,
        "create_event",
        SAM,
        summary="Walk",
        start_date_time="2027-01-12 08:00:00",
        end_date_time="2027-01-12 09:00:00",
        rrule="FREQ=DAILY;COUNT=3",
    )
    events = (await _events(hass, SAM))[SAM]["events"]
    assert [e["recurrence_id"] for e in events] == [
        "20270112T080000",
        "20270113T080000",
        "20270114T080000",
    ]
    assert events[0]["event_type"] is None
    assert events[0]["fields"] == {}


# --- get_events ------------------------------------------------------------


async def test_get_events_filters(hass: HomeAssistant, loaded: None) -> None:
    """Type, field values and progress narrow the result."""
    await _call(
        hass,
        "create_event",
        summary="Skipped",
        start_date_time="2027-01-15 09:00:00",
        end_date_time="2027-01-15 10:00:00",
        event_type="mowing",
        fields={"mood": "tired"},
        progress="skipped",
        reason="rain",
    )
    await _call(
        hass,
        "create_event",
        start_date_time="2027-01-16 21:00:00",
        end_date_time="2027-01-17 07:00:00",
    )

    assert len((await _events(hass))[ALEX]["events"]) == 7
    by_type = (await _events(hass, event_type="sleep"))[ALEX]["events"]
    assert [e["event_type"] for e in by_type] == ["sleep"]
    by_field = (await _events(hass, fields={"mood": "good"}))[ALEX]["events"]
    assert len(by_field) == 5
    assert all(e["fields"]["mood"] == "good" for e in by_field)
    skipped = (await _events(hass, progress="skipped"))[ALEX]["events"]
    assert [e["reason"] for e in skipped] == ["rain"]
    both = await _events(hass, event_type="mowing", fields={"mood": "tired"})
    assert [e["summary"] for e in both[ALEX]["events"]] == ["Skipped"]


async def test_get_events_several_calendars(hass: HomeAssistant, loaded: None) -> None:
    """One call answers per calendar entity."""
    await _call(
        hass,
        "create_event",
        SAM,
        summary="Walk",
        start_date_time="2027-01-12 08:00:00",
        end_date_time="2027-01-12 09:00:00",
    )
    response = await _events(hass, [ALEX, SAM])
    assert set(response) == {ALEX, SAM}
    assert len(response[ALEX]["events"]) == 5
    assert [e["summary"] for e in response[SAM]["events"]] == ["Walk"]


async def test_get_events_duration_and_exclusive_end(
    hass: HomeAssistant, loaded: None
) -> None:
    """A duration replaces the end; both together are refused."""
    response = await _call(
        hass,
        "get_events",
        start_date_time="2027-01-11 00:00:00",
        duration={"days": 2},
    )
    assert len(response[ALEX]["events"]) == 2
    with pytest.raises(ServiceValidationError) as err:
        await _call(
            hass,
            "get_events",
            start_date_time="2027-01-11 00:00:00",
            end_date_time="2027-01-12 00:00:00",
            duration={"days": 2},
        )
    assert err.value.translation_key == "end_and_duration"


# --- update_event ----------------------------------------------------------


async def test_update_one_occurrence_leaves_the_series_alone(
    hass: HomeAssistant, loaded: None
) -> None:
    """Fields merge, null removes, and the other occurrences keep theirs."""
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        summary="Mow back",
        fields={"mood": "tired", "note": None, "who": "person.alex"},
    )
    events = (await _events(hass))[ALEX]["events"]
    changed = [e for e in events if e["recurrence_id"] == "20270113T090000"]
    rest = [e for e in events if e["recurrence_id"] != "20270113T090000"]
    assert len(changed) == 1
    assert changed[0]["summary"] == "Mow back"
    assert changed[0]["fields"] == {"mood": "tired", "who": "person.alex"}
    assert len(rest) == 4
    for event in rest:
        assert event["summary"] == "Mow"
        assert event["fields"] == {"note": "front", "mood": "good"}
    assert "x-other-app" in _file(hass).lower()


async def test_update_metadata_only_keeps_times(
    hass: HomeAssistant, loaded: None
) -> None:
    """Changing only progress and reason leaves summary and times alone."""
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270112T090000",
        progress="skipped",
        reason="rain",
    )
    events = (await _events(hass))[ALEX]["events"]
    skipped = [e for e in events if e["progress"] == "skipped"]
    assert [e["recurrence_id"] for e in skipped] == ["20270112T090000"]
    assert skipped[0]["reason"] == "rain"
    assert skipped[0]["start"] == "2027-01-12T09:00:00+00:00"
    assert skipped[0]["fields"] == {"note": "front", "mood": "good"}


async def test_update_whole_series(hass: HomeAssistant, loaded: None) -> None:
    """Without a recurrence id every occurrence changes."""
    await _call(hass, "update_event", uid=SERIES_UID, fields={"mood": "tired"})
    events = (await _events(hass))[ALEX]["events"]
    assert len(events) == 5
    assert {e["fields"]["mood"] for e in events} == {"tired"}
    assert {e["fields"]["note"] for e in events} == {"front"}


async def test_update_this_and_future(hass: HomeAssistant, loaded: None) -> None:
    """The range changes the named occurrence and the following ones."""
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        recurrence_range="THISANDFUTURE",
        fields={"mood": "tired"},
    )
    events = (await _events(hass))[ALEX]["events"]
    assert len(events) == 5
    moods = {e["recurrence_id"]: e["fields"]["mood"] for e in events}
    assert moods == {
        "20270111T090000": "good",
        "20270112T090000": "good",
        "20270113T090000": "tired",
        "20270114T090000": "tired",
        "20270115T090000": "tired",
    }


async def test_update_changes_time_of_one_occurrence(
    hass: HomeAssistant, loaded: None
) -> None:
    """Moving one occurrence keeps its type and fields."""
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        start_date_time="2027-01-13 15:00:00",
        end_date_time="2027-01-13 16:00:00",
    )
    events = (await _events(hass))[ALEX]["events"]
    moved = next(e for e in events if e["recurrence_id"] == "20270113T090000")
    assert moved["start"] == "2027-01-13T15:00:00+00:00"
    assert moved["event_type"] == "mowing"
    assert moved["fields"]["mood"] == "good"


def _occurrence(events: list[dict[str, Any]], recurrence_id: str) -> dict[str, Any]:
    [event] = [e for e in events if e["recurrence_id"] == recurrence_id]
    return event


@pytest.mark.parametrize(
    "change",
    [
        {"fields": {"mood": "tired"}},
        {"summary": "Mow the back"},
        {"description": "Bring the rake"},
        {"location": "Front lawn"},
        {"progress": "skipped"},
    ],
)
async def test_update_one_occurrence_without_times_keeps_its_times(
    hass: HomeAssistant, loaded: None, change: dict[str, Any]
) -> None:
    """ical 14.x would copy the series' first start into the override."""
    await _call(
        hass, "update_event", uid=SERIES_UID, recurrence_id="20270113T090000", **change
    )
    events = (await _events(hass))[ALEX]["events"]
    assert len(events) == 5
    third = _occurrence(events, "20270113T090000")
    assert third["start"] == "2027-01-13T09:00:00+00:00"
    assert third["end"] == "2027-01-13T10:00:00+00:00"
    first = _occurrence(events, "20270111T090000")
    assert first["start"] == "2027-01-11T09:00:00+00:00"
    assert first["fields"] == {"note": "front", "mood": "good"}
    assert first["summary"] == "Mow"


async def test_update_fields_of_a_moved_occurrence_keeps_its_moved_times(
    hass: HomeAssistant, loaded: None
) -> None:
    """An occurrence moved earlier stays where it was moved to."""
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        start_date_time="2027-01-12 15:00:00",
        end_date_time="2027-01-12 16:30:00",
    )
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        fields={"mood": "tired"},
    )
    events = (await _events(hass))[ALEX]["events"]
    assert len(events) == 5
    moved = _occurrence(events, "20270113T090000")
    assert moved["start"] == "2027-01-12T15:00:00+00:00"
    assert moved["end"] == "2027-01-12T16:30:00+00:00"
    assert moved["fields"]["mood"] == "tired"
    assert {e["start"][:10] for e in events} == {
        "2027-01-11",
        "2027-01-12",
        "2027-01-14",
        "2027-01-15",
    }


async def test_skip_one_occurrence_keeps_its_times(
    hass: HomeAssistant, loaded: None
) -> None:
    """Skipping by uid and recurrence id, as the card does."""
    await _call(hass, "skip_event", uid=SERIES_UID, recurrence_id="20270114T090000")
    events = (await _events(hass))[ALEX]["events"]
    skipped = _occurrence(events, "20270114T090000")
    assert skipped["progress"] == "skipped"
    assert skipped["start"] == "2027-01-14T09:00:00+00:00"
    assert skipped["end"] == "2027-01-14T10:00:00+00:00"
    assert _occurrence(events, "20270111T090000")["progress"] == "planned"


async def test_update_changes_type(hass: HomeAssistant, loaded: None) -> None:
    """A new type is checked like on create."""
    await _call(hass, "update_event", uid=SERIES_UID, event_type="sleep")
    events = (await _events(hass, event_type="sleep"))[ALEX]["events"]
    assert len(events) == 5


# --- delete_event ----------------------------------------------------------


async def test_delete_one_occurrence(hass: HomeAssistant, loaded: None) -> None:
    """Only the named occurrence goes."""
    await _call(hass, "delete_event", uid=SERIES_UID, recurrence_id="20270112T090000")
    events = (await _events(hass))[ALEX]["events"]
    assert len(events) == 4
    assert "20270112T090000" not in {e["recurrence_id"] for e in events}


async def test_delete_this_and_future(hass: HomeAssistant, loaded: None) -> None:
    """The range deletes the following occurrences too.

    The UI selector sends the range in lower case (its translation key).
    """
    await _call(
        hass,
        "delete_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        recurrence_range="thisandfuture",
    )
    assert len((await _events(hass))[ALEX]["events"]) == 2


async def test_delete_whole_series(hass: HomeAssistant, loaded: None) -> None:
    """Without a recurrence id the series is gone."""
    await _call(hass, "delete_event", uid=SERIES_UID)
    assert (await _events(hass))[ALEX]["events"] == []


# --- validation ------------------------------------------------------------

_WHEN = {
    "start_date_time": "2027-01-15 09:00:00",
    "end_date_time": "2027-01-15 10:00:00",
}


@pytest.mark.parametrize(
    ("service", "data", "key", "in_message"),
    [
        ("create_event", {"event_type": "nope", **_WHEN}, "unknown_type", "sleep"),
        (
            "create_event",
            {"event_type": "school", **_WHEN},
            "type_not_allowed",
            "mowing, sleep",
        ),
        (
            "create_event",
            {"event_type": "mowing", "fields": {"colour": "x"}, **_WHEN},
            "unknown_field",
            "colour",
        ),
        (
            "create_event",
            {"event_type": "mowing", "fields": {"mood": "angry"}, **_WHEN},
            "invalid_choice",
            "good, tired",
        ),
        (
            "create_event",
            {"event_type": "mowing", "fields": {"who": "person.nobody"}, **_WHEN},
            "unknown_person",
            "person.alex",
        ),
        (
            "create_event",
            {"event_type": "mowing", "fields": {"where": "attic"}, **_WHEN},
            "unknown_area",
            "front_lawn",
        ),
        (
            "create_event",
            {"event_type": "sleep", "fields": {"mood": "good"}, **_WHEN},
            "unknown_field",
            "-",
        ),
        ("create_event", {"summary": "x"}, "time_required", "start_date"),
        (
            "create_event",
            {"summary": "x", "start_date": "2027-01-15", **_WHEN},
            "time_kinds_mixed",
            "not both",
        ),
        (
            "update_event",
            {"uid": SERIES_UID, "fields": {"mood": "angry"}},
            "invalid_choice",
            "angry",
        ),
        (
            "update_event",
            {"uid": SERIES_UID, "event_type": "school"},
            "type_not_allowed",
            "school",
        ),
        (
            "update_event",
            {"uid": SERIES_UID, "recurrence_range": "THISANDFUTURE", "summary": "x"},
            "range_needs_recurrence_id",
            "recurrence ID",
        ),
        ("update_event", {"uid": SERIES_UID}, "nothing_to_update", "Nothing"),
        (
            "update_event",
            {"uid": "missing", "summary": "x"},
            "cannot_change_event",
            "missing",
        ),
        (
            "delete_event",
            {"uid": "missing"},
            "cannot_change_event",
            "missing",
        ),
    ],
)
async def test_validation_errors_are_translated(
    hass: HomeAssistant,
    loaded: None,
    service: str,
    data: dict[str, Any],
    key: str,
    in_message: str,
) -> None:
    """Each refusal carries a translation key, and the message names the values."""
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, service, **data)
    assert err.value.translation_domain == DOMAIN
    assert err.value.translation_key == key
    assert in_message in str(err.value)
    assert not str(err.value).startswith(key)


async def test_update_refuses_unreadable_metadata(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    """Metadata of a newer version is never replaced (ADR-0002)."""
    calendar = Calendar()
    calendar.events.append(
        Event(
            uid="future",
            summary="Future",
            start=datetime.datetime(2027, 1, 11, 9, 0),
            end=datetime.datetime(2027, 1, 11, 10, 0),
            extras=[ExtraProperty(name=METADATA_PROPERTY, value='{"v":99}')],
        )
    )
    path = Path(hass.config.path(".storage", f"cunning_plan.{ALEX_ID}.ics"))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(IcsCalendarStream.calendar_to_ics(calendar), encoding="utf-8")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    before = path.read_text(encoding="utf-8")

    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "update_event", uid="future", progress="done")
    assert err.value.translation_key == "metadata_unreadable"
    assert path.read_text(encoding="utf-8") == before


async def test_several_calendars_only_for_get_events(
    hass: HomeAssistant, loaded: None
) -> None:
    """Writing actions need exactly one calendar."""
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "delete_event", [ALEX, SAM], uid=SERIES_UID)
    assert err.value.translation_key == "single_calendar_required"


async def test_actions_answer_while_the_entry_is_not_loaded(
    hass: HomeAssistant, loaded: None, config_entry: MockConfigEntry
) -> None:
    """The service exists after unload and says the calendar is not loaded."""
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert hass.services.has_service(DOMAIN, "create_event")
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "get_events", duration={"days": 1})
    assert err.value.translation_key == "calendar_not_loaded"
    assert ALEX in str(err.value)


async def test_actions_exist_without_any_entry(hass: HomeAssistant) -> None:
    """They are registered by async_setup, before an entry exists."""
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, DOMAIN, {})
    for name in ("create_event", "get_events", "update_event", "delete_event"):
        assert hass.services.has_service(DOMAIN, name)
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "delete_event", uid="x")
    assert err.value.translation_key == "calendar_not_loaded"


# --- permissions -------------------------------------------------------------

_WRITING_CALLS = {
    "create_event": {
        "summary": "Nap",
        "start_date_time": "2027-01-15 13:00:00",
        "end_date_time": "2027-01-15 14:00:00",
    },
    "update_event": {"uid": SERIES_UID, "summary": "Mow, renamed"},
    "delete_event": {"uid": SERIES_UID},
    "start_event": {"uid": SERIES_UID, "recurrence_id": "20270112T090000"},
    "finish_event": {"uid": SERIES_UID, "recurrence_id": "20270112T090000"},
    "skip_event": {"uid": SERIES_UID, "recurrence_id": "20270112T090000"},
    "link_event": {"uid": SERIES_UID, "with_calendar": SAM, "with_uid": "x"},
    "unlink_event": {"uid": SERIES_UID},
}
_GET_EVENTS = {
    "start_date_time": "2027-01-10 00:00:00",
    "end_date_time": "2027-01-20 00:00:00",
}


async def _call_as(
    hass: HomeAssistant,
    user_id: str | None,
    service: str,
    entity_id: Any = ALEX,
    **data: Any,
) -> Any:
    return await hass.services.async_call(
        DOMAIN,
        service,
        {"entity_id": entity_id, **data},
        blocking=True,
        context=Context(user_id=user_id),
        return_response=service in ("get_events", "create_event", *_RECORDING_SERVICES),
    )


@pytest.mark.parametrize("service", sorted(_WRITING_CALLS))
async def test_read_only_user_cannot_write(
    hass: HomeAssistant, loaded: None, hass_read_only_user: MockUser, service: str
) -> None:
    """Writing needs control, as for core's entity services; nothing changes."""
    before = _file(hass)
    with pytest.raises(Unauthorized):
        await _call_as(hass, hass_read_only_user.id, service, **_WRITING_CALLS[service])
    assert _file(hass) == before


async def test_read_only_user_can_read(
    hass: HomeAssistant, loaded: None, hass_read_only_user: MockUser
) -> None:
    response = await _call_as(
        hass, hass_read_only_user.id, "get_events", [ALEX, SAM], **_GET_EVENTS
    )
    assert len(response[ALEX]["events"]) == 5
    assert response[SAM]["events"] == []


async def test_user_without_access_to_a_calendar(
    hass: HomeAssistant, loaded: None
) -> None:
    """Every targeted calendar must be permitted."""
    user = MockUser().add_to_hass(hass)
    user.mock_policy({"entities": {"entity_ids": {SAM: True}}})

    with pytest.raises(Unauthorized):
        await _call_as(hass, user.id, "get_events", ALEX, **_GET_EVENTS)
    with pytest.raises(Unauthorized):
        await _call_as(hass, user.id, "get_events", [ALEX, SAM], **_GET_EVENTS)
    with pytest.raises(Unauthorized):
        await _call_as(hass, user.id, "delete_event", ALEX, uid=SERIES_UID)

    assert await _call_as(hass, user.id, "get_events", SAM, **_GET_EVENTS) == {
        SAM: {"events": []}
    }
    created = await _call_as(
        hass, user.id, "create_event", SAM, **_WRITING_CALLS["create_event"]
    )
    assert created["uid"]


async def test_unknown_user_is_refused(hass: HomeAssistant, loaded: None) -> None:
    with pytest.raises(UnknownUser):
        await _call_as(hass, "no-such-user", "get_events", **_GET_EVENTS)


@pytest.mark.parametrize("admin", [True, False])
async def test_admin_and_calls_without_a_user_may_write(
    hass: HomeAssistant, loaded: None, hass_admin_user: MockUser, admin: bool
) -> None:
    """An automation's call carries no user and is allowed, as in core."""
    user_id = hass_admin_user.id if admin else None
    await _call_as(hass, user_id, "delete_event", uid=SERIES_UID)
    assert SERIES_UID not in _file(hass)


# --- start_event, finish_event, skip_event (ADR-0004) ----------------------

MOW_12 = "20270112T090000"


def _by_id(events: list[dict[str, Any]]) -> dict[str | None, dict[str, Any]]:
    return {e["recurrence_id"]: e for e in events}


async def test_one_occurrence_of_a_series_is_started_and_finished(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """Type and fields find it; the other days stay as planned."""
    freezer.move_to("2027-01-12T09:05:00+00:00")
    started = await _call(
        hass, "start_event", event_type="mowing", fields={"mood": "good"}
    )
    assert started["uid"] == SERIES_UID
    assert started["recurrence_id"] == MOW_12
    assert started["event"]["progress"] == "running"
    assert started["event"]["start"] == "2027-01-12T09:05:00+00:00"
    assert started["event"]["end"] == "2027-01-12T10:00:00+00:00"
    assert started["event"]["planned_start"] == "2027-01-12T09:00:00+00:00"

    freezer.move_to("2027-01-12T09:50:00+00:00")
    finished = await _call(hass, "finish_event", event_type="mowing")
    assert finished["recurrence_id"] == MOW_12
    assert finished["event"]["progress"] == "done"

    events = _by_id((await _events(hass))[ALEX]["events"])
    done = events.pop(MOW_12)
    assert done["start"] == "2027-01-12T09:05:00+00:00"
    assert done["end"] == "2027-01-12T09:50:00+00:00"
    assert done["planned_start"] == "2027-01-12T09:00:00+00:00"
    assert done["planned_end"] == "2027-01-12T10:00:00+00:00"
    assert done["fields"] == {"note": "front", "mood": "good"}
    assert len(events) == 4
    for event in events.values():
        assert event["progress"] == "planned"
        assert event["start"].endswith("T09:00:00+00:00")
        assert event["planned_start"] is None
    assert "x-other-app" in _file(hass).lower()


async def test_the_plan_is_stored_once(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """Start, finish, then edit: the original plan is still there."""
    freezer.move_to("2027-01-12T09:20:00+00:00")
    await _call(hass, "start_event", uid=SERIES_UID, recurrence_id=MOW_12)
    await _call(hass, "start_event", uid=SERIES_UID, recurrence_id=MOW_12)
    freezer.move_to("2027-01-12T10:30:00+00:00")
    await _call(hass, "finish_event", uid=SERIES_UID, recurrence_id=MOW_12)
    await _call(hass, "finish_event", uid=SERIES_UID, recurrence_id=MOW_12)
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id=MOW_12,
        summary="Mow, late",
        start_date_time="2027-01-12 09:15:00",
        end_date_time="2027-01-12 10:40:00",
    )
    event = _by_id((await _events(hass))[ALEX]["events"])[MOW_12]
    assert event["summary"] == "Mow, late"
    assert event["progress"] == "done"
    assert event["start"] == "2027-01-12T09:15:00+00:00"
    assert event["planned_start"] == "2027-01-12T09:00:00+00:00"
    assert event["planned_end"] == "2027-01-12T10:00:00+00:00"


async def test_back_to_planned_drops_the_plan_and_reason(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """start and end are the plan again (ADR-0004, amendment 2026-12-31)."""
    freezer.move_to("2027-01-12T09:20:00+00:00")
    await _call(hass, "start_event", uid=SERIES_UID, recurrence_id=MOW_12)
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id=MOW_12,
        progress="planned",
        reason="Started by mistake",
    )
    event = _by_id((await _events(hass))[ALEX]["events"])[MOW_12]
    assert event["progress"] == "planned"
    assert event["start"] == "2027-01-12T09:20:00+00:00"
    assert event["planned_start"] is None
    assert event["planned_end"] is None
    assert event["reason"] is None
    assert event["fields"] == {"note": "front", "mood": "good"}
    assert "x-other-app" in _file(hass).lower()


async def test_uid_wins_over_filters(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """With a uid, type and fields are not looked at."""
    freezer.move_to("2027-01-13T12:00:00+00:00")
    response = await _call(
        hass,
        "start_event",
        uid=SERIES_UID,
        recurrence_id="20270114T090000",
        event_type="sleep",
        fields={"mood": "tired"},
    )
    assert response["recurrence_id"] == "20270114T090000"
    assert response["event"]["event_type"] == "mowing"
    # Started a day early: the end stays the plan.
    assert response["event"]["start"] == "2027-01-13T12:00:00+00:00"
    assert response["event"]["end"] == "2027-01-14T10:00:00+00:00"


async def test_start_with_a_time_in_the_past(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """The time is also what the event is searched around."""
    freezer.move_to("2027-01-12T13:00:00+00:00")
    response = await _call(
        hass, "start_event", event_type="mowing", time="2027-01-12 09:02:00"
    )
    assert response["recurrence_id"] == MOW_12
    assert response["event"]["start"] == "2027-01-12T09:02:00+00:00"

    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "finish_event", event_type="mowing", time="2027-01-12 14:00")
    assert err.value.translation_key == "time_in_future"


async def test_start_with_nothing_planned_creates_a_running_event(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """No plan, provisional end one hour later; a second start finds it."""
    freezer.move_to("2027-01-12T14:00:00+00:00")
    response = await _call(
        hass, "start_event", event_type="sleep", tolerance={"minutes": 30}
    )
    assert response["uid"] != SERIES_UID
    assert response["recurrence_id"] is None
    event = response["event"]
    assert event["summary"] == "Sleep"
    assert event["progress"] == "running"
    assert event["start"] == "2027-01-12T14:00:00+00:00"
    assert event["end"] == "2027-01-12T15:00:00+00:00"
    assert event["planned_start"] is None

    named = await _call(hass, "start_event", SAM, event_type="school", summary="Nap")
    assert named["event"]["summary"] == "Nap"
    assert named["event"]["event_type"] == "school"

    freezer.move_to("2027-01-12T14:40:00+00:00")
    finished = await _call(hass, "finish_event", event_type="sleep")
    assert finished["uid"] == response["uid"]
    assert finished["event"]["end"] == "2027-01-12T14:40:00+00:00"


async def test_skip_by_type_with_reason(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """The closest planned occurrence is skipped; its times stay."""
    freezer.move_to("2027-01-13T07:00:00+00:00")
    response = await _call(hass, "skip_event", event_type="mowing", reason="rain")
    assert response["recurrence_id"] == "20270113T090000"
    events = _by_id((await _events(hass))[ALEX]["events"])
    skipped = events["20270113T090000"]
    assert skipped["progress"] == "skipped"
    assert skipped["reason"] == "rain"
    assert skipped["start"] == "2027-01-13T09:00:00+00:00"
    assert skipped["planned_start"] is None
    assert [e["progress"] for e in events.values()].count("planned") == 4


@pytest.mark.parametrize(
    ("service", "data", "key", "in_message"),
    [
        ("finish_event", {"event_type": "mowing"}, "nothing_to_finish", "mowing"),
        ("skip_event", {"event_type": "sleep"}, "nothing_to_skip", "sleep"),
        ("start_event", {}, "uid_or_type_required", "uid"),
        (
            "start_event",
            {"recurrence_id": MOW_12, "event_type": "mowing"},
            "recurrence_id_needs_uid",
            "uid",
        ),
        ("start_event", {"uid": SERIES_UID}, "occurrence_required", SERIES_UID),
        ("finish_event", {"uid": "missing"}, "cannot_change_event", "missing"),
        ("skip_event", {"event_type": "school"}, "type_not_allowed", "school"),
        (
            "start_event",
            {"event_type": "mowing", "fields": {"mood": "angry"}},
            "invalid_choice",
            "angry",
        ),
    ],
)
async def test_recording_errors_are_translated(
    hass: HomeAssistant,
    loaded: None,
    freezer,
    service: str,
    data: dict[str, Any],
    key: str,
    in_message: str,
) -> None:
    """Nothing to finish or skip is an error with a translated message."""
    freezer.move_to("2027-01-12T15:00:00+00:00")
    before = _file(hass)
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, service, **data)
    assert err.value.translation_domain == DOMAIN
    assert err.value.translation_key == key
    assert in_message in str(err.value)
    assert not str(err.value).startswith(key)
    assert _file(hass) == before


async def test_a_night_across_midnight(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """Started in the evening, finished the next morning, found by type."""
    await _call(
        hass,
        "create_event",
        start_date_time="2027-01-16 21:00:00",
        end_date_time="2027-01-17 07:00:00",
    )
    freezer.move_to("2027-01-16T22:30:00+00:00")
    started = await _call(hass, "start_event", event_type="sleep")
    freezer.move_to("2027-01-17T06:45:00+00:00")
    finished = await _call(hass, "finish_event", event_type="sleep")
    assert finished["uid"] == started["uid"]
    event = finished["event"]
    assert event["start"] == "2027-01-16T22:30:00+00:00"
    assert event["end"] == "2027-01-17T06:45:00+00:00"
    assert event["planned_start"] == "2027-01-16T21:00:00+00:00"
    assert event["planned_end"] == "2027-01-17T07:00:00+00:00"


async def test_a_night_across_a_clock_change(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """Local times and their offsets survive the switch to summer time."""
    await hass.config.async_set_time_zone("Europe/Zurich")
    created = await _call(
        hass,
        "create_event",
        SAM,
        summary="Night",
        start_date_time="2027-03-27 22:00:00",
        end_date_time="2027-03-28 07:00:00",
    )
    freezer.move_to("2027-03-27T22:15:00+01:00")
    await _call(hass, "start_event", SAM, uid=created["uid"])
    freezer.move_to("2027-03-28T06:50:00+02:00")
    finished = await _call(hass, "finish_event", SAM, uid=created["uid"])
    event = finished["event"]
    assert event["start"] == "2027-03-27T22:15:00+01:00"
    assert event["end"] == "2027-03-28T06:50:00+02:00"
    assert event["planned_start"] == "2027-03-27T22:00:00+01:00"
    assert event["planned_end"] == "2027-03-28T07:00:00+02:00"


# --- link_event, unlink_event (ADR-0008) -------------------------------------

FAMILY = "calendar.family"
GOOGLE_UID = "abc123@google.com"


def _foreign_calendar(hass: HomeAssistant) -> str:
    """A calendar of another integration, as Google's would be; its registry id."""
    entry = er.async_get(hass).async_get_or_create(
        "calendar", "google", "family-calendar", suggested_object_id="family"
    )
    assert entry.entity_id == FAMILY
    hass.states.async_set(FAMILY, "off", {"friendly_name": "Family"})
    return entry.id


def _stored(hass: HomeAssistant, calendar_id: str = ALEX_ID) -> list[Metadata]:
    """The metadata of every component in a calendar file, in file order."""
    path = Path(hass.config.path(".storage", f"cunning_plan.{calendar_id}.ics"))
    calendar = IcsCalendarStream.calendar_from_ics(path.read_text(encoding="utf-8"))
    return [read_metadata(event.extras) for event in calendar.events]


async def _single(hass: HomeAssistant, entity_id: str, summary: str) -> str:
    created = await _call(
        hass,
        "create_event",
        entity_id,
        summary=summary,
        event_type="sleep",
        start_date_time="2027-01-15 21:00:00",
        end_date_time="2027-01-16 07:00:00",
    )
    return created["uid"]


async def _group_of(hass: HomeAssistant, entity_id: str, uid: str) -> str | None:
    events = (await _events(hass, entity_id))[entity_id]["events"]
    [group] = {e["group"] for e in events if e["uid"] == uid}
    return group


async def test_link_to_a_foreign_event(
    hass: HomeAssistant, loaded: None, hass_client
) -> None:
    """``source`` is stored by registry id and shown by entity id."""
    registry_id = _foreign_calendar(hass)
    await _call(
        hass,
        "link_event",
        uid=SERIES_UID,
        with_calendar=FAMILY,
        with_uid=GOOGLE_UID,
    )

    stored = _stored(hass)
    assert {m.source["calendar"] for m in stored} == {registry_id}
    assert stored[0].source == {
        "calendar": registry_id,
        "uid": GOOGLE_UID,
        "recurrence_id": None,
        "missing": False,
    }
    assert stored[0].event_type == "mowing"
    assert stored[0].fields == {"note": "front", "mood": "good"}
    assert "x-other-app" in _file(hass).lower()

    events = (await _events(hass))[ALEX]["events"]
    assert len(events) == 5
    for event in events:
        assert event["source"] == {
            "calendar": FAMILY,
            "uid": GOOGLE_UID,
            "recurrence_id": None,
            "missing": False,
        }
        assert event["group"] is None
        assert event["summary"] == "Mow"

    client = await hass_client()
    response = await client.get(
        f"/api/calendars/{ALEX}?start=2027-01-10T00:00:00Z&end=2027-01-20T00:00:00Z"
    )
    assert response.status == 200
    for event in await response.json():
        assert event["source"]["calendar"] == FAMILY
        assert event["source"]["uid"] == GOOGLE_UID
        assert event["group"] is None


async def test_a_renamed_foreign_calendar_keeps_the_link(
    hass: HomeAssistant, loaded: None
) -> None:
    registry_id = _foreign_calendar(hass)
    await _call(
        hass,
        "link_event",
        uid=SERIES_UID,
        recurrence_id="20270112T090000",
        with_calendar=FAMILY,
        with_uid=GOOGLE_UID,
        with_recurrence_id="abc123_20270112T090000Z",
    )
    er.async_get(hass).async_update_entity(FAMILY, new_entity_id="calendar.home")

    events = _by_id((await _events(hass))[ALEX]["events"])
    linked = events.pop("20270112T090000")
    assert linked["source"] == {
        "calendar": "calendar.home",
        "uid": GOOGLE_UID,
        "recurrence_id": "abc123_20270112T090000Z",
        "missing": False,
    }
    assert all(event["source"] is None for event in events.values())
    sources = [m.source for m in _stored(hass) if m.source]
    assert [source["calendar"] for source in sources] == [registry_id]


async def test_a_foreign_calendar_without_registry_entry_is_stored_by_entity_id(
    hass: HomeAssistant, loaded: None
) -> None:
    hass.states.async_set("calendar.yaml_only", "off")
    await _call(
        hass,
        "link_event",
        uid=SERIES_UID,
        with_calendar="calendar.yaml_only",
        with_uid=GOOGLE_UID,
    )
    assert _stored(hass)[0].source["calendar"] == "calendar.yaml_only"


async def test_link_two_typed_events(hass: HomeAssistant, loaded: None) -> None:
    """Both get the same group; nothing gets a ``source``."""
    sam = await _single(hass, SAM, "Sleepover")
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)

    group = await _group_of(hass, ALEX, SERIES_UID)
    assert group
    assert await _group_of(hass, SAM, sam) == group
    for event in (await _events(hass, [ALEX, SAM]))[SAM]["events"]:
        assert event["source"] is None


async def test_link_two_events_of_one_calendar(
    hass: HomeAssistant, loaded: None
) -> None:
    other = await _single(hass, ALEX, "Nap")
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=ALEX, with_uid=other)
    group = await _group_of(hass, ALEX, SERIES_UID)
    assert group
    assert await _group_of(hass, ALEX, other) == group


async def test_linking_two_groups_makes_them_one(
    hass: HomeAssistant, loaded: None
) -> None:
    alex = await _single(hass, ALEX, "Alex night")
    sam_a = await _single(hass, SAM, "Sam night")
    sam_b = await _single(hass, SAM, "Sam nap")
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam_a)
    await _call(hass, "link_event", uid=alex, with_calendar=SAM, with_uid=sam_b)
    first = await _group_of(hass, ALEX, SERIES_UID)
    second = await _group_of(hass, ALEX, alex)
    assert first != second

    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam_b)

    groups = {
        await _group_of(hass, ALEX, SERIES_UID),
        await _group_of(hass, ALEX, alex),
        await _group_of(hass, SAM, sam_a),
        await _group_of(hass, SAM, sam_b),
    }
    assert groups == {first}


async def test_unlink(hass: HomeAssistant, loaded: None) -> None:
    """Removes source and group; a group of one goes as well."""
    _foreign_calendar(hass)
    sam = await _single(hass, SAM, "Sleepover")
    sam_b = await _single(hass, SAM, "Nap")
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam_b)
    await _call(
        hass, "link_event", uid=SERIES_UID, with_calendar=FAMILY, with_uid=GOOGLE_UID
    )
    group = await _group_of(hass, ALEX, SERIES_UID)

    await _call(hass, "unlink_event", SAM, uid=sam_b)
    assert await _group_of(hass, SAM, sam_b) is None
    assert await _group_of(hass, SAM, sam) == group

    await _call(hass, "unlink_event", uid=SERIES_UID)
    assert await _group_of(hass, ALEX, SERIES_UID) is None
    assert await _group_of(hass, SAM, sam) is None
    for metadata in _stored(hass):
        assert metadata.source is None
        assert metadata.group is None
        assert metadata.event_type == "mowing"
    for metadata in _stored(hass, SAM_ID):
        assert metadata.group is None


async def test_unlink_an_untyped_event_adds_no_metadata(
    hass: HomeAssistant, loaded: None
) -> None:
    created = await _call(
        hass,
        "create_event",
        SAM,
        summary="Plain",
        start_date_time="2027-01-15 13:00:00",
        end_date_time="2027-01-15 14:00:00",
    )
    await _call(hass, "unlink_event", SAM, uid=created["uid"])
    assert _stored(hass, SAM_ID) == [None]


@pytest.mark.parametrize(
    ("data", "key"),
    [
        (
            {"uid": "no-such-event", "with_calendar": SAM, "with_uid": "x"},
            "event_not_found",
        ),
        ({"uid": SERIES_UID, "with_calendar": SAM, "with_uid": "x"}, "event_not_found"),
        (
            {
                "uid": SERIES_UID,
                "recurrence_id": "20270125T090000",
                "with_calendar": FAMILY,
                "with_uid": "x",
            },
            "event_not_found",
        ),
        (
            {"uid": SERIES_UID, "with_calendar": "calendar.nowhere", "with_uid": "x"},
            "unknown_calendar",
        ),
        (
            {"uid": SERIES_UID, "with_calendar": ALEX, "with_uid": SERIES_UID},
            "link_to_itself",
        ),
    ],
)
async def test_link_refuses_what_does_not_exist(
    hass: HomeAssistant, loaded: None, data: dict[str, Any], key: str
) -> None:
    _foreign_calendar(hass)
    before = _file(hass)
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "link_event", **data)
    assert err.value.translation_key == key
    assert _file(hass) == before


async def test_unlink_refuses_a_missing_event(
    hass: HomeAssistant, loaded: None
) -> None:
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "unlink_event", uid="no-such-event")
    assert err.value.translation_key == "event_not_found"


async def test_link_needs_permission_for_both_calendars(
    hass: HomeAssistant, loaded: None
) -> None:
    """Control of every calendar written, read of the foreign one."""
    _foreign_calendar(hass)
    sam = await _single(hass, SAM, "Sleepover")
    before = _file(hass)
    user = MockUser().add_to_hass(hass)
    user.mock_policy({"entities": {"entity_ids": {ALEX: True}}})

    for other, uid in ((SAM, sam), (FAMILY, GOOGLE_UID)):
        with pytest.raises(Unauthorized):
            await _call_as(
                hass,
                user.id,
                "link_event",
                uid=SERIES_UID,
                with_calendar=other,
                with_uid=uid,
            )
    assert _file(hass) == before

    user.mock_policy(
        {
            "entities": {
                "entity_ids": {ALEX: True, SAM: {"read": True}, FAMILY: {"read": True}}
            }
        }
    )
    with pytest.raises(Unauthorized):
        await _call_as(
            hass, user.id, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam
        )
    await _call_as(
        hass,
        user.id,
        "link_event",
        uid=SERIES_UID,
        with_calendar=FAMILY,
        with_uid=GOOGLE_UID,
    )
    assert _stored(hass)[0].source["uid"] == GOOGLE_UID


async def test_unlink_leaves_a_group_of_one_where_the_user_may_not_write(
    hass: HomeAssistant, loaded: None
) -> None:
    sam = await _single(hass, SAM, "Sleepover")
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)
    group = await _group_of(hass, SAM, sam)
    user = MockUser().add_to_hass(hass)
    user.mock_policy({"entities": {"entity_ids": {ALEX: True, SAM: {"read": True}}}})

    await _call_as(hass, user.id, "unlink_event", uid=SERIES_UID)

    assert await _group_of(hass, ALEX, SERIES_UID) is None
    assert await _group_of(hass, SAM, sam) == group


async def test_new_times_of_a_linked_event_are_refused(
    hass: HomeAssistant, loaded: None
) -> None:
    """By update_event and the calendar panel; everything else can change."""
    _foreign_calendar(hass)
    single = await _single(hass, ALEX, "Night")
    for uid in (SERIES_UID, single):
        await _call(
            hass, "link_event", uid=uid, with_calendar=FAMILY, with_uid=GOOGLE_UID
        )
    before = _file(hass)

    for data in (
        {"uid": single, "start_date_time": "2027-01-15 22:00:00"},
        {"uid": single, "end_date_time": "2027-01-16 08:00:00"},
        {"uid": SERIES_UID, "start_date_time": "2027-01-11 10:00:00"},
        {
            "uid": SERIES_UID,
            "recurrence_id": "20270112T090000",
            "start_date_time": "2027-01-12 10:00:00",
            "end_date_time": "2027-01-12 11:00:00",
        },
    ):
        with pytest.raises(ServiceValidationError) as err:
            await _call(hass, "update_event", **data)
        assert err.value.translation_key == "linked_times"
        assert err.value.translation_placeholders == {"calendar": "Family"}
    assert _file(hass) == before

    entity = hass.data[DATA_COMPONENT].get_entity(ALEX)
    with pytest.raises(ServiceValidationError) as err:
        await entity.async_update_event(
            SERIES_UID,
            {
                "summary": "Mow",
                "dtstart": datetime.datetime(2027, 1, 12, 10, 0, tzinfo=datetime.UTC),
                "dtend": datetime.datetime(2027, 1, 12, 11, 0, tzinfo=datetime.UTC),
            },
            recurrence_id="20270112T090000",
        )
    assert err.value.translation_key == "linked_times"
    assert _file(hass) == before

    # The panel sends the unchanged times with every edit.
    await entity.async_update_event(
        SERIES_UID,
        {
            "summary": "Mow the lawn",
            "dtstart": datetime.datetime(2027, 1, 12, 9, 0, tzinfo=datetime.UTC),
            "dtend": datetime.datetime(2027, 1, 12, 10, 0, tzinfo=datetime.UTC),
        },
        recurrence_id="20270112T090000",
    )
    await _call(
        hass,
        "update_event",
        uid=single,
        summary="Long night",
        fields={},
        progress="skipped",
        start_date_time="2027-01-15 21:00:00",
    )
    events = (await _events(hass))[ALEX]["events"]
    renamed = next(e for e in events if e["recurrence_id"] == "20270112T090000")
    assert renamed["summary"] == "Mow the lawn"
    assert renamed["source"]["calendar"] == FAMILY
    night = next(e for e in events if e["uid"] == single)
    assert night["summary"] == "Long night"
    assert night["progress"] == "skipped"
    assert night["start"] == "2027-01-15T21:00:00+00:00"


# --- keep_apart (ADR-0008, amendment 2027-01-01) ----------------------------


async def _not_same(
    hass: HomeAssistant, entity_id: str = ALEX, uid: str = SERIES_UID
) -> list[list[dict[str, str]]]:
    events = (await _events(hass, entity_id))[entity_id]["events"]
    return [e["not_same"] for e in events if e["uid"] == uid]


async def test_keep_apart_from_a_foreign_event(
    hass: HomeAssistant, loaded: None, hass_client
) -> None:
    """Stored by registry id, shown by entity id, whole series, twice is once."""
    registry_id = _foreign_calendar(hass)
    for _ in range(2):
        await _call(
            hass,
            "keep_apart",
            uid=SERIES_UID,
            with_calendar=FAMILY,
            with_uid=GOOGLE_UID,
        )

    assert [m.not_same for m in _stored(hass)] == [
        [{"calendar": registry_id, "uid": GOOGLE_UID}]
    ]
    shown = [{"calendar": FAMILY, "uid": GOOGLE_UID}]
    assert await _not_same(hass) == [shown] * 5
    stored = _stored(hass)[0]
    assert stored.event_type == "mowing"
    assert stored.source is None
    assert "x-other-app" in _file(hass).lower()

    client = await hass_client()
    response = await client.get(
        f"/api/calendars/{ALEX}?start=2027-01-10T00:00:00Z&end=2027-01-20T00:00:00Z"
    )
    assert {json.dumps(e["not_same"]) for e in await response.json()} == {
        json.dumps(shown)
    }


async def test_keep_apart_a_second_event_adds_an_entry(
    hass: HomeAssistant, loaded: None
) -> None:
    _foreign_calendar(hass)
    for uid in (GOOGLE_UID, "other@google.com"):
        await _call(
            hass, "keep_apart", uid=SERIES_UID, with_calendar=FAMILY, with_uid=uid
        )
    assert [i["uid"] for i in (await _not_same(hass))[0]] == [
        GOOGLE_UID,
        "other@google.com",
    ]


async def test_keep_apart_a_renamed_foreign_calendar(
    hass: HomeAssistant, loaded: None
) -> None:
    _foreign_calendar(hass)
    await _call(
        hass, "keep_apart", uid=SERIES_UID, with_calendar=FAMILY, with_uid=GOOGLE_UID
    )
    er.async_get(hass).async_update_entity(FAMILY, new_entity_id="calendar.home")
    assert (await _not_same(hass))[0] == [
        {"calendar": "calendar.home", "uid": GOOGLE_UID}
    ]
    # The renamed entity is still the same pair.
    await _call(
        hass,
        "keep_apart",
        uid=SERIES_UID,
        with_calendar="calendar.home",
        with_uid=GOOGLE_UID,
    )
    assert len(_stored(hass)[0].not_same) == 1


async def test_keep_apart_two_of_our_calendars_is_stored_once(
    hass: HomeAssistant, loaded: None
) -> None:
    """In the named calendar only, and counts for both."""
    sam = await _single(hass, SAM, "Sleepover")
    await _call(hass, "keep_apart", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)

    registry = er.async_get(hass)
    assert registry.async_get(SAM)
    assert await _not_same(hass) == [[{"calendar": SAM, "uid": sam}]] * 5
    assert await _not_same(hass, SAM, sam) == [[]]
    stored_sam = _stored(hass, SAM_ID)
    assert [m.not_same for m in stored_sam] == [[]]
    assert _stored(hass)[0].not_same == [
        {"calendar": registry.async_get(SAM).id, "uid": sam}
    ]

    # The other way round changes nothing either.
    before = (_file(hass), _stored(hass, SAM_ID))
    await _call(
        hass, "keep_apart", SAM, uid=sam, with_calendar=ALEX, with_uid=SERIES_UID
    )
    assert (_file(hass), _stored(hass, SAM_ID)) == before


async def test_keep_apart_two_events_of_one_calendar(
    hass: HomeAssistant, loaded: None
) -> None:
    other = await _single(hass, ALEX, "Nap")
    await _call(hass, "keep_apart", uid=SERIES_UID, with_calendar=ALEX, with_uid=other)
    assert (await _not_same(hass, ALEX, SERIES_UID))[0] == [
        {"calendar": ALEX, "uid": other}
    ]


async def test_keep_apart_refuses_linked_events(
    hass: HomeAssistant, loaded: None
) -> None:
    _foreign_calendar(hass)
    sam = await _single(hass, SAM, "Sleepover")
    await _call(
        hass, "link_event", uid=SERIES_UID, with_calendar=FAMILY, with_uid=GOOGLE_UID
    )
    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)
    before = (_file(hass), _stored(hass, SAM_ID))

    for entity_id, data in (
        (ALEX, {"uid": SERIES_UID, "with_calendar": FAMILY, "with_uid": GOOGLE_UID}),
        (ALEX, {"uid": SERIES_UID, "with_calendar": SAM, "with_uid": sam}),
        (SAM, {"uid": sam, "with_calendar": ALEX, "with_uid": SERIES_UID}),
    ):
        with pytest.raises(ServiceValidationError) as err:
            await _call(hass, "keep_apart", entity_id, **data)
        assert err.value.translation_key == "keep_apart_linked"
    assert (_file(hass), _stored(hass, SAM_ID)) == before

    # Another event of the same calendar is not linked.
    await _call(
        hass, "keep_apart", uid=SERIES_UID, with_calendar=FAMILY, with_uid="other"
    )


async def test_link_event_removes_the_entry(hass: HomeAssistant, loaded: None) -> None:
    _foreign_calendar(hass)
    sam = await _single(hass, SAM, "Sleepover")
    await _call(
        hass, "keep_apart", uid=SERIES_UID, with_calendar=FAMILY, with_uid=GOOGLE_UID
    )
    await _call(
        hass, "keep_apart", uid=SERIES_UID, with_calendar=FAMILY, with_uid="other"
    )
    await _call(hass, "keep_apart", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)

    await _call(
        hass,
        "link_event",
        uid=SERIES_UID,
        recurrence_id="20270112T090000",
        with_calendar=FAMILY,
        with_uid=GOOGLE_UID,
    )
    assert {i["uid"] for i in (await _not_same(hass))[0]} == {"other", sam}

    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)
    assert [i["uid"] for i in (await _not_same(hass))[0]] == ["other"]
    assert all(m.not_same == _stored(hass)[0].not_same for m in _stored(hass))

    # Unlinking does not bring the entry back.
    await _call(hass, "unlink_event", uid=SERIES_UID)
    assert [i["uid"] for i in (await _not_same(hass))[0]] == ["other"]


async def test_link_event_removes_an_entry_stored_in_the_other_calendar(
    hass: HomeAssistant, loaded: None
) -> None:
    sam = await _single(hass, SAM, "Sleepover")
    await _call(
        hass, "keep_apart", SAM, uid=sam, with_calendar=ALEX, with_uid=SERIES_UID
    )
    assert (await _not_same(hass, SAM, sam))[0]

    await _call(hass, "link_event", uid=SERIES_UID, with_calendar=SAM, with_uid=sam)
    assert await _not_same(hass, SAM, sam) == [[]]


async def test_keep_apart_refuses_what_does_not_exist(
    hass: HomeAssistant, loaded: None
) -> None:
    _foreign_calendar(hass)
    before = _file(hass)
    for data, key in (
        (
            {"uid": "no-such", "with_calendar": FAMILY, "with_uid": "x"},
            "event_not_found",
        ),
        ({"uid": SERIES_UID, "with_calendar": SAM, "with_uid": "x"}, "event_not_found"),
        (
            {"uid": SERIES_UID, "with_calendar": "calendar.nowhere", "with_uid": "x"},
            "unknown_calendar",
        ),
        (
            {"uid": SERIES_UID, "with_calendar": ALEX, "with_uid": SERIES_UID},
            "link_to_itself",
        ),
    ):
        with pytest.raises(ServiceValidationError) as err:
            await _call(hass, "keep_apart", **data)
        assert err.value.translation_key == key
    assert _file(hass) == before


async def test_keep_apart_needs_the_rights_of_link_event(
    hass: HomeAssistant, loaded: None
) -> None:
    _foreign_calendar(hass)
    sam = await _single(hass, SAM, "Sleepover")
    before = _file(hass)
    user = MockUser().add_to_hass(hass)
    user.mock_policy({"entities": {"entity_ids": {ALEX: True}}})
    for other, uid in ((SAM, sam), (FAMILY, GOOGLE_UID)):
        with pytest.raises(Unauthorized):
            await _call_as(
                hass,
                user.id,
                "keep_apart",
                uid=SERIES_UID,
                with_calendar=other,
                with_uid=uid,
            )
    assert _file(hass) == before

    user.mock_policy(
        {
            "entities": {
                "entity_ids": {ALEX: True, SAM: {"read": True}, FAMILY: {"read": True}}
            }
        }
    )
    with pytest.raises(Unauthorized):
        await _call_as(
            hass, user.id, "keep_apart", uid=SERIES_UID, with_calendar=SAM, with_uid=sam
        )
    await _call_as(
        hass,
        user.id,
        "keep_apart",
        uid=SERIES_UID,
        with_calendar=FAMILY,
        with_uid=GOOGLE_UID,
    )
    assert _stored(hass)[0].not_same[0]["uid"] == GOOGLE_UID


async def test_a_broken_not_same_is_ignored_and_kept_on_write(
    hass: HomeAssistant, loaded: None
) -> None:
    calendar = Calendar()
    calendar.events.append(
        Event(
            uid="broken",
            summary="Mow",
            start=datetime.datetime(2027, 1, 11, 9, 0),
            end=datetime.datetime(2027, 1, 11, 10, 0),
            extras=[
                ExtraProperty(
                    name=METADATA_PROPERTY,
                    value='{"v":1,"type":"mowing","fields":{},"not_same":"broken"}',
                )
            ],
        )
    )
    Path(hass.config.path(".storage", f"cunning_plan.{ALEX_ID}.ics")).write_text(
        IcsCalendarStream.calendar_to_ics(calendar), encoding="utf-8"
    )
    await hass.config_entries.async_reload(
        hass.config_entries.async_entries(DOMAIN)[0].entry_id
    )
    await hass.async_block_till_done()
    assert await _not_same(hass, uid="broken") == [[]]

    await _call(hass, "update_event", uid="broken", summary="Mow more")
    [metadata] = _stored(hass)
    assert metadata.event_type == "mowing"
    assert metadata.unknown == {"not_same": "broken"}


# --- translations ----------------------------------------------------------


def test_every_action_and_error_is_translated() -> None:
    """Each exception key used in services.py exists in strings.json."""
    strings = json.loads((COMPONENT / "strings.json").read_text(encoding="utf-8"))
    source = (COMPONENT / "services.py").read_text(encoding="utf-8")
    calendar_source = (COMPONENT / "calendar.py").read_text(encoding="utf-8")
    import re

    used = set(re.findall(r'_error\(\s*"(\w+)"', source))
    used |= set(re.findall(r'translation_key="(\w+)"', calendar_source))
    assert used
    assert used <= set(strings["exceptions"])
    assert set(strings["exceptions"]) <= used
    for name in (
        "create_event",
        "get_events",
        "update_event",
        "delete_event",
        *_RECORDING_SERVICES,
        "link_event",
        "unlink_event",
        "keep_apart",
    ):
        assert name in strings["services"]
        assert (
            name
            in json.loads((COMPONENT / "icons.json").read_text(encoding="utf-8"))[
                "services"
            ]
        )


# --- presence (ADR-0003, amendment 2027-01-01) -----------------------------


async def _one(hass: HomeAssistant, uid: str, entity_id: str = SAM) -> dict[str, Any]:
    events = (await _events(hass, entity_id))[entity_id]["events"]
    [event] = [e for e in events if e["uid"] == uid]
    return event


async def _create_on_sam(hass: HomeAssistant, **data: Any) -> str:
    response = await _call(
        hass,
        "create_event",
        SAM,
        summary="Day",
        start_date_time="2027-01-12 08:00:00",
        end_date_time="2027-01-12 15:00:00",
        **data,
    )
    return response["uid"]


@pytest.mark.parametrize(
    ("event_type", "presence", "expected", "override"),
    [
        ("school", None, "away", None),
        ("school", "inherit", "away", None),
        ("school", "home", "home", "home"),
        ("sleep", "away", "away", "away"),
        ("school", "none", None, "none"),
        ("mowing", None, None, None),
        ("mowing", "away", "away", "away"),
        (None, None, None, None),
        (None, "home", "home", "home"),
    ],
)
async def test_get_events_works_out_presence(
    hass: HomeAssistant,
    loaded: None,
    event_type: str | None,
    presence: str | None,
    expected: str | None,
    override: str | None,
) -> None:
    """Type only, override in both directions, none over a type, no type."""
    data: dict[str, Any] = {}
    if event_type is not None:
        data["event_type"] = event_type
    if presence is not None:
        data["presence"] = presence
    uid = await _create_on_sam(hass, **data)
    event = await _one(hass, uid)
    assert event["presence"] == expected
    assert event["presence_override"] == override
    stored = [m for m in _stored(hass, SAM_ID) if m is not None]
    if override is None and event_type is None:
        # Nothing to store: the event stays without metadata.
        assert stored == []
    else:
        [metadata] = stored
        assert metadata.presence == override
        assert "presence" not in metadata.unknown


async def test_get_events_has_presence_for_every_event(
    hass: HomeAssistant, loaded: None
) -> None:
    """Both keys are there, also for a type without presence."""
    events = (await _events(hass))[ALEX]["events"]
    assert events
    for event in events:
        assert event["presence"] is None
        assert event["presence_override"] is None


async def test_presence_follows_a_changed_or_deleted_type(
    hass: HomeAssistant, loaded: None, config_entry: MockConfigEntry
) -> None:
    """Worked out when reading: nothing is copied into the event."""
    follows = await _create_on_sam(hass, event_type="school")
    own = await _create_on_sam(hass, event_type="school", presence="away")
    assert (await _one(hass, follows))["presence"] == "away"

    school = config_entry.subentries["t_school"]
    hass.config_entries.async_update_subentry(
        config_entry, school, data={**school.data, "presence": "home"}
    )
    await hass.async_block_till_done()
    assert (await _one(hass, follows))["presence"] == "home"
    assert (await _one(hass, own))["presence"] == "away"

    hass.config_entries.async_update_subentry(
        config_entry,
        config_entry.subentries["t_school"],
        data={k: v for k, v in school.data.items() if k != "presence"},
    )
    await hass.async_block_till_done()
    assert (await _one(hass, follows))["presence"] is None

    assert hass.config_entries.async_remove_subentry(config_entry, "t_school")
    await hass.async_block_till_done()
    gone = await _one(hass, follows)
    assert gone["event_type"] == "school"
    assert gone["presence"] is None
    assert (await _one(hass, own))["presence"] == "away"


@pytest.mark.parametrize("presence", ["away", "home", "none"])
async def test_update_sets_presence_and_back_to_inherit(
    hass: HomeAssistant, loaded: None, presence: str
) -> None:
    uid = await _create_on_sam(hass, event_type="school")
    await _call(hass, "update_event", SAM, uid=uid, presence=presence)
    event = await _one(hass, uid)
    assert event["presence_override"] == presence
    assert event["presence"] == (None if presence == "none" else presence)
    assert event["summary"] == "Day"

    await _call(hass, "update_event", SAM, uid=uid, presence="inherit")
    event = await _one(hass, uid)
    assert event["presence_override"] is None
    assert event["presence"] == "away"
    [metadata] = [m for m in _stored(hass, SAM_ID) if m is not None]
    assert metadata.presence is None


async def test_update_presence_of_one_occurrence(
    hass: HomeAssistant, loaded: None
) -> None:
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        presence="away",
    )
    events = (await _events(hass))[ALEX]["events"]
    assert _occurrence(events, "20270113T090000")["presence"] == "away"
    for event in events:
        if event["recurrence_id"] != "20270113T090000":
            assert event["presence"] is None
            assert event["fields"] == {"note": "front", "mood": "good"}
    assert "x-other-app" in _file(hass).lower()


async def test_update_presence_this_and_future(
    hass: HomeAssistant, loaded: None
) -> None:
    await _call(
        hass,
        "update_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        recurrence_range="THISANDFUTURE",
        presence="home",
    )
    events = (await _events(hass))[ALEX]["events"]
    assert {e["recurrence_id"]: e["presence"] for e in events} == {
        "20270111T090000": None,
        "20270112T090000": None,
        "20270113T090000": "home",
        "20270114T090000": "home",
        "20270115T090000": "home",
    }


async def test_update_replaces_a_presence_of_a_newer_version(
    hass: HomeAssistant, loaded: None, config_entry: MockConfigEntry
) -> None:
    """An unknown value reads as inherit, stays, and goes when one is set."""
    metadata = Metadata(event_type="school", unknown={"presence": "elsewhere"})
    calendar = Calendar()
    calendar.events.append(
        Event(
            uid="newer",
            summary="School",
            start=datetime.datetime(2027, 1, 12, 8, 0),
            end=datetime.datetime(2027, 1, 12, 15, 0),
            extras=[
                ExtraProperty(name=METADATA_PROPERTY, value=dump_metadata(metadata))
            ],
        )
    )
    path = Path(hass.config.path(".storage", f"cunning_plan.{SAM_ID}.ics"))
    path.write_text(IcsCalendarStream.calendar_to_ics(calendar), encoding="utf-8")
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()

    await _call(hass, "update_event", SAM, uid="newer", summary="School day")
    event = await _one(hass, "newer")
    assert event["event_type"] == "school"
    assert event["presence"] == "away"
    assert event["presence_override"] is None
    [stored] = _stored(hass, SAM_ID)
    assert stored.unknown == {"presence": "elsewhere"}

    await _call(hass, "update_event", SAM, uid="newer", presence="inherit")
    [stored] = _stored(hass, SAM_ID)
    assert stored.presence is None
    assert stored.unknown == {}


@pytest.mark.parametrize("service", ["create_event", "update_event"])
async def test_invalid_presence_is_refused(
    hass: HomeAssistant, loaded: None, service: str
) -> None:
    data: dict[str, Any] = {"presence": "elsewhere"}
    if service == "create_event":
        data |= {
            "start_date_time": "2027-01-12 08:00:00",
            "end_date_time": "2027-01-12 15:00:00",
        }
    else:
        data["uid"] = SERIES_UID
    with pytest.raises(vol.Invalid):
        await _call(hass, service, **data)


# --- created (#179) ----------------------------------------------------------


async def test_get_events_created_of_a_new_event(
    hass: HomeAssistant, loaded: None
) -> None:
    """A new event says when it was added, in UTC."""
    uid = await _create_on_sam(hass)
    created = datetime.datetime.fromisoformat((await _one(hass, uid))["created"])
    assert created.utcoffset() == datetime.timedelta(0)
    assert abs(datetime.datetime.now(datetime.UTC) - created) < datetime.timedelta(
        minutes=1
    )


async def test_http_api_created_is_an_object_with_date_time(
    hass: HomeAssistant, loaded: None, hass_client
) -> None:
    """Core's /api/calendars wraps every datetime in an object (#186)."""
    uid = await _create_on_sam(hass)
    sent = (await _one(hass, uid))["created"]
    client = await hass_client()
    response = await client.get(
        f"/api/calendars/{SAM}?start=2027-01-10T00:00:00Z&end=2027-01-20T00:00:00Z"
    )
    assert response.status == 200
    [event] = [e for e in await response.json() if e["uid"] == uid]
    assert isinstance(event["created"], dict)
    assert set(event["created"]) == {"dateTime"}
    assert datetime.datetime.fromisoformat(
        event["created"]["dateTime"]
    ) == datetime.datetime.fromisoformat(sent)


async def test_get_events_created_after_changes(
    hass: HomeAssistant, loaded: None
) -> None:
    """The store keeps CREATED true for one change and drifts after the second."""
    uid = await _create_on_sam(hass)
    first = (await _one(hass, uid))["created"]
    await _call(hass, "update_event", SAM, uid=uid, summary="One")
    assert (await _one(hass, uid))["created"] == first
    await _call(hass, "update_event", SAM, uid=uid, summary="Two")
    assert (await _one(hass, uid))["created"] is None


async def test_get_events_created_of_a_series_and_its_override(
    hass: HomeAssistant, loaded: None
) -> None:
    """Occurrences follow the series; a changed single one is never new."""
    await _call(
        hass,
        "create_event",
        SAM,
        summary="Mow",
        start_date_time="2027-01-12 08:00:00",
        end_date_time="2027-01-12 09:00:00",
        rrule="FREQ=DAILY;COUNT=3",
    )
    events = (await _events(hass, SAM))[SAM]["events"]
    assert len(events) == 3
    assert all(e["created"] for e in events)
    await _call(
        hass,
        "update_event",
        SAM,
        uid=events[1]["uid"],
        recurrence_id=events[1]["recurrence_id"],
        summary="Moved",
    )
    by_summary = {e["summary"]: e for e in (await _events(hass, SAM))[SAM]["events"]}
    assert by_summary["Moved"]["created"] is None
    assert by_summary["Mow"]["created"]


async def test_get_events_created_of_old_files(
    hass: HomeAssistant, loaded: None
) -> None:
    """An event in a file without CREATED is never new."""
    events = (await _events(hass))[ALEX]["events"]
    assert events
    assert all(e["created"] is None for e in events)
