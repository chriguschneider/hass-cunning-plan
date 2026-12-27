"""Actions: create, find, change and delete typed events (ADR-0004)."""

from __future__ import annotations

import datetime
import json
from pathlib import Path
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import area_registry as ar
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.event import Event
from ical.types import ExtraProperty, Recur
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.typed_calendar.const import DOMAIN
from custom_components.typed_calendar.model import (
    METADATA_PROPERTY,
    Metadata,
    dump_metadata,
)

ALEX = "calendar.alex"
SAM = "calendar.sam"
ALEX_ID = "subentry_alex"
SAM_ID = "subentry_sam"
SERIES_UID = "series-sleep"
FOREIGN = ExtraProperty(name="x-other-app", value='keep; me, "as is"')
COMPONENT = Path(__file__).parent.parent / "custom_components" / "typed_calendar"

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
    entry = MockConfigEntry(domain=DOMAIN, title="Typed Calendar", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry("t_sleep", "event_type", "Sleep", key="sleep", name="Sleep"),
        _subentry(
            "t_mowing",
            "event_type",
            "Mowing",
            key="mowing",
            name="Mowing",
            fields=MOWING_FIELDS,
        ),
        _subentry("t_school", "event_type", "School", key="school", name="School"),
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
    path = Path(hass.config.path(".storage", f"typed_calendar.{ALEX_ID}.ics"))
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
        return_response=service in ("get_events", "create_event"),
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
    return Path(
        hass.config.path(".storage", f"typed_calendar.{ALEX_ID}.ics")
    ).read_text(encoding="utf-8")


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
    """The range deletes the following occurrences too."""
    await _call(
        hass,
        "delete_event",
        uid=SERIES_UID,
        recurrence_id="20270113T090000",
        recurrence_range="THISANDFUTURE",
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
    path = Path(hass.config.path(".storage", f"typed_calendar.{ALEX_ID}.ics"))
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
    for name in ("create_event", "get_events", "update_event", "delete_event"):
        assert name in strings["services"]
        assert (
            name
            in json.loads((COMPONENT / "icons.json").read_text(encoding="utf-8"))[
                "services"
            ]
        )
