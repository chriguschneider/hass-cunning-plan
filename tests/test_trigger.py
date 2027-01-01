"""Triggers by type, field and progress (ADR-0005)."""

from __future__ import annotations

import datetime
import json
import logging
from collections.abc import Awaitable, Callable
from pathlib import Path
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.components import frontend
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.trigger import (
    async_initialize_triggers,
    async_validate_trigger_config,
)
from homeassistant.helpers.trigger.descriptions import async_get_all_descriptions
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from homeassistant.util.yaml import load_yaml_dict
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
    async_mock_service,
)

from custom_components.cunning_plan.const import DOMAIN

ALEX = "calendar.alex"
SAM = "calendar.sam"
COMPONENT = Path(__file__).parent.parent / "custom_components" / "cunning_plan"
TRIGGERS = ("event_started", "event_ended", "progress_changed")

MOWING_FIELDS = [
    {"key": "note", "name": "Note", "kind": "text"},
    {"key": "mood", "name": "Mood", "kind": "choice", "options": ["good", "tired"]},
]

type Calls = list[dict[str, Any]]
type Attach = Callable[..., Awaitable[Calls]]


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
    """Mowing and sleep for Alex; Sam allows every type, school is auto_done."""
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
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
        _subentry(
            "t_school",
            "event_type",
            "School",
            key="school",
            name="School",
            auto_done=True,
            presence="away",
        ),
        _subentry("s_alex", "calendar", "Alex", name="Alex", types=["sleep", "mowing"]),
        _subentry("s_sam", "calendar", "Sam", name="Sam", types=[]),
    ):
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


@pytest.fixture
async def loaded(hass: HomeAssistant, config_entry: MockConfigEntry, freezer) -> None:
    """The entry is set up at 08:00 UTC on 2027-01-12."""
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2027-01-12T08:00:00+00:00")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()


@pytest.fixture
async def attach(hass: HomeAssistant, loaded: None):
    """Attach a trigger; every one is removed again after the test."""
    removers: list[Callable[[], None]] = []

    async def _attach(
        trigger: str, target: str | list[str] = ALEX, **options: Any
    ) -> Calls:
        calls: Calls = []
        config = await async_validate_trigger_config(
            hass,
            [
                {
                    "platform": f"{DOMAIN}.{trigger}",
                    "target": {"entity_id": target},
                    "options": options,
                }
            ],
        )

        @callback
        def action(run_variables: dict[str, Any], context: Any = None) -> None:
            calls.append(run_variables["trigger"])

        remove = await async_initialize_triggers(
            hass, config, action, DOMAIN, "test", logging.getLogger(__name__).log
        )
        assert remove is not None
        removers.append(remove)
        await hass.async_block_till_done()
        return calls

    yield _attach
    for remove in removers:
        remove()


async def _at(hass: HomeAssistant, freezer, when: str) -> None:
    """Let time pass until ``when``, firing every timer on the way."""
    target = dt_util.parse_datetime(when)
    assert target is not None
    step = datetime.timedelta(minutes=5)
    while (now := dt_util.now()) < target:
        now = min(now + step, target)
        freezer.move_to(now)
        async_fire_time_changed(hass, now)
        await hass.async_block_till_done()


async def _call(
    hass: HomeAssistant, service: str, entity_id: str = ALEX, **data: Any
) -> Any:
    return await hass.services.async_call(
        DOMAIN,
        service,
        {"entity_id": entity_id, **data},
        blocking=True,
        return_response=service
        in ("create_event", "get_events", "start_event", "finish_event", "skip_event"),
    )


async def _mowing(
    hass: HomeAssistant,
    start: str = "2027-01-12 09:00:00",
    end: str = "2027-01-12 10:00:00",
    entity_id: str = ALEX,
    **data: Any,
) -> str:
    """Create a mowing event and return its uid."""
    data.setdefault("fields", {"note": "front", "mood": "good"})
    response = await _call(
        hass,
        "create_event",
        entity_id,
        event_type="mowing",
        start_date_time=start,
        end_date_time=end,
        **data,
    )
    await hass.async_block_till_done()
    return response["uid"]


def _uids(calls: Calls) -> list[str]:
    return [call["calendar_event"]["uid"] for call in calls]


# --- planned edges -----------------------------------------------------------


async def test_trigger_sees_the_links(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    """``source`` is a mapping with the current entity id (ADR-0008)."""
    entry = er.async_get(hass).async_get_or_create(
        "calendar", "google", "family-calendar", suggested_object_id="family"
    )
    hass.states.async_set(entry.entity_id, "off")
    uid = await _mowing(hass)
    await _call(
        hass,
        "link_event",
        uid=uid,
        with_calendar=entry.entity_id,
        with_uid="abc123@google.com",
    )
    er.async_get(hass).async_update_entity(
        entry.entity_id, new_entity_id="calendar.home"
    )
    started = await attach("event_started")

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    [payload] = started
    event = payload["calendar_event"]
    assert event["source"] == {
        "calendar": "calendar.home",
        "uid": "abc123@google.com",
        "recurrence_id": None,
        "missing": False,
    }
    assert event["group"] is None


async def test_trigger_sees_the_presence(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    """What applies and what is stored (ADR-0003, amendment 2027-01-01)."""
    school = await _call(
        hass,
        "create_event",
        SAM,
        event_type="school",
        start_date_time="2027-01-12 09:00:00",
        end_date_time="2027-01-12 10:00:00",
    )
    at_home = await _call(
        hass,
        "create_event",
        SAM,
        event_type="school",
        presence="home",
        start_date_time="2027-01-12 09:00:00",
        end_date_time="2027-01-12 10:00:00",
    )
    mowing = await _mowing(hass, entity_id=SAM)
    started = await attach("event_started", SAM)

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    events = {c["calendar_event"]["uid"]: c["calendar_event"] for c in started}
    presence = {
        uid: (events[uid]["presence"], events[uid]["presence_override"])
        for uid in events
    }
    assert presence == {
        school["uid"]: ("away", None),
        at_home["uid"]: ("home", "home"),
        mowing: (None, None),
    }


async def test_planned_start_and_end_fire_once(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")
    ended = await attach("event_ended")

    await _at(hass, freezer, "2027-01-12T08:59:59+00:00")
    assert started == ended == []
    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _uids(started) == [uid]
    assert ended == []
    await _at(hass, freezer, "2027-01-12T10:00:00+00:00")
    assert _uids(ended) == [uid]
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(started) == len(ended) == 1

    payload = started[0]
    assert payload["platform"] == f"{DOMAIN}.event_started"
    assert payload["entity_id"] == ALEX
    assert payload["event"] == "start"
    assert payload["offset"] == datetime.timedelta(0)
    event = payload["calendar_event"]
    assert event["event_type"] == "mowing"
    assert event["fields"] == {"note": "front", "mood": "good"}
    assert event["progress"] == "planned"


@pytest.mark.parametrize(
    ("offset", "before", "at"),
    [
        ("-00:10:00", "2027-01-12T08:49:59+00:00", "2027-01-12T08:50:00+00:00"),
        ("00:10:00", "2027-01-12T09:09:59+00:00", "2027-01-12T09:10:00+00:00"),
    ],
)
async def test_offset_before_and_after(
    hass: HomeAssistant, attach: Attach, freezer, offset: str, before: str, at: str
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started", offset=offset)

    await _at(hass, freezer, before)
    assert started == []
    await _at(hass, freezer, at)
    assert _uids(started) == [uid]
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(started) == 1


async def test_end_offset_before(hass: HomeAssistant, attach: Attach, freezer) -> None:
    uid = await _mowing(hass)
    ended = await attach("event_ended", offset={"minutes": -5})

    await _at(hass, freezer, "2027-01-12T09:54:59+00:00")
    assert ended == []
    await _at(hass, freezer, "2027-01-12T09:55:00+00:00")
    assert _uids(ended) == [uid]
    assert ended[0]["offset"] == datetime.timedelta(minutes=-5)


# --- plan and actual (ADR-0004, ADR-0005) ------------------------------------


async def test_started_late_fires_at_the_planned_start_only(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert len(started) == 1
    await _at(hass, freezer, "2027-01-12T09:20:00+00:00")
    await _call(hass, "start_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(started) == 1


async def test_started_early_fires_at_once_and_not_again(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")

    await _at(hass, freezer, "2027-01-12T08:30:00+00:00")
    await _call(hass, "start_event", uid=uid)
    await hass.async_block_till_done()
    assert _uids(started) == [uid]
    assert started[0]["calendar_event"]["progress"] == "running"
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(started) == 1


async def test_started_early_with_an_offset_after(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started", offset="00:10:00")

    await _at(hass, freezer, "2027-01-12T08:30:00+00:00")
    await _call(hass, "start_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T08:39:59+00:00")
    assert started == []
    await _at(hass, freezer, "2027-01-12T08:40:00+00:00")
    assert len(started) == 1
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(started) == 1


async def test_finished_early_fires_at_once_and_not_again(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    ended = await attach("event_ended")

    await _at(hass, freezer, "2027-01-12T09:05:00+00:00")
    await _call(hass, "start_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T09:40:00+00:00")
    await _call(hass, "finish_event", uid=uid)
    await hass.async_block_till_done()
    assert _uids(ended) == [uid]
    assert ended[0]["calendar_event"]["progress"] == "done"
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(ended) == 1


async def test_finished_early_with_a_time_in_the_past_fires_at_once(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    """The waiting edge moved before the last scan; it still fires once."""
    uid = await _mowing(hass)
    ended = await attach("event_ended")

    await _at(hass, freezer, "2027-01-12T09:40:00+00:00")
    await _call(hass, "finish_event", uid=uid, time="2027-01-12 09:15:00")
    await hass.async_block_till_done()
    assert _uids(ended) == [uid]
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(ended) == 1


async def test_finished_late_fires_at_the_planned_end_only(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    ended = await attach("event_ended")

    await _at(hass, freezer, "2027-01-12T09:05:00+00:00")
    await _call(hass, "start_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T10:00:00+00:00")
    assert _uids(ended) == [uid]
    assert ended[0]["calendar_event"]["progress"] == "running"
    await _at(hass, freezer, "2027-01-12T10:25:00+00:00")
    await _call(hass, "finish_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(ended) == 1


async def test_skipped_event_fires_neither_start_nor_end(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")
    ended = await attach("event_ended")

    await _at(hass, freezer, "2027-01-12T08:30:00+00:00")
    await _call(hass, "skip_event", uid=uid, reason="Rain")
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert started == ended == []


async def test_skipping_after_the_start_does_not_fire_the_end(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")
    ended = await attach("event_ended")

    await _at(hass, freezer, "2027-01-12T09:10:00+00:00")
    assert len(started) == 1
    await _call(hass, "skip_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert len(started) == 1
    assert ended == []


# --- filters -----------------------------------------------------------------


async def test_filter_by_type(hass: HomeAssistant, attach: Attach, freezer) -> None:
    mowing = await _mowing(hass, entity_id=SAM)
    sleep = (
        await _call(
            hass,
            "create_event",
            SAM,
            event_type="sleep",
            start_date_time="2027-01-12 09:00:00",
            end_date_time="2027-01-12 10:00:00",
        )
    )["uid"]
    untyped = (
        await _call(
            hass,
            "create_event",
            SAM,
            summary="Dentist",
            start_date_time="2027-01-12 09:00:00",
            end_date_time="2027-01-12 10:00:00",
        )
    )["uid"]
    only_mowing = await attach("event_started", SAM, event_type="mowing")
    only_sleep = await attach("event_started", SAM, event_type="sleep")
    every = await attach("event_started", SAM)

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _uids(only_mowing) == [mowing]
    assert _uids(only_sleep) == [sleep]
    # An untyped event never matches a type filter, but fires without one.
    assert sorted(_uids(every)) == sorted([mowing, sleep, untyped])


async def test_filter_by_one_or_several_fields(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    front_good = await _mowing(hass)
    front_tired = await _mowing(hass, fields={"note": "front", "mood": "tired"})
    back_good = await _mowing(hass, fields={"note": "back", "mood": "good"})
    front = await attach("event_started", event_type="mowing", fields={"note": "front"})
    front_and_good = await attach(
        "event_started", event_type="mowing", fields={"note": "front", "mood": "good"}
    )
    good = await attach("event_started", fields={"mood": "good"})

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert sorted(_uids(front)) == sorted([front_good, front_tired])
    assert _uids(front_and_good) == [front_good]
    assert sorted(_uids(good)) == sorted([front_good, back_good])


async def test_several_calendars(hass: HomeAssistant, attach: Attach, freezer) -> None:
    alex = await _mowing(hass)
    sam = await _mowing(hass, entity_id=SAM)
    started = await attach("event_started", [ALEX, SAM])

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert sorted((c["entity_id"], c["calendar_event"]["uid"]) for c in started) == (
        sorted([(ALEX, alex), (SAM, sam)])
    )


# --- timing ------------------------------------------------------------------


async def test_two_events_at_the_same_moment_both_fire(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    first = await _mowing(hass)
    second = await _mowing(hass, fields={"note": "back"})
    started = await attach("event_started")

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert sorted(_uids(started)) == sorted([first, second])


async def test_event_created_one_minute_before_its_start(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    started = await attach("event_started")
    await _at(hass, freezer, "2027-01-12T08:59:00+00:00")
    uid = await _mowing(hass)

    await _at(hass, freezer, "2027-01-12T08:59:59+00:00")
    assert started == []
    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _uids(started) == [uid]


async def test_event_far_ahead_is_picked_up_by_the_refresh(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    """An event beyond the first read fires once a later refresh sees it."""
    uid = await _mowing(hass, "2027-01-14 09:00:00", "2027-01-14 10:00:00")
    started = await attach("event_started")

    await _at(hass, freezer, "2027-01-14T08:59:00+00:00")
    assert started == []
    await _at(hass, freezer, "2027-01-14T09:00:00+00:00")
    assert _uids(started) == [uid]


async def test_moved_occurrence_fires_at_its_new_time_only(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(
        hass,
        "2027-01-13 09:00:00",
        "2027-01-13 10:00:00",
        rrule="FREQ=DAILY;COUNT=3",
    )
    await _call(
        hass,
        "update_event",
        uid=uid,
        recurrence_id="20270114T090000",
        start_date_time="2027-01-14 11:00:00",
        end_date_time="2027-01-14 12:00:00",
    )
    await _at(hass, freezer, "2027-01-14T08:00:00+00:00")
    started = await attach("event_started")

    await _at(hass, freezer, "2027-01-14T10:59:00+00:00")
    assert started == []
    await _at(hass, freezer, "2027-01-14T11:00:00+00:00")
    assert [c["calendar_event"]["recurrence_id"] for c in started] == [
        "20270114T090000"
    ]
    await _at(hass, freezer, "2027-01-15T09:00:00+00:00")
    assert [c["calendar_event"]["recurrence_id"] for c in started] == [
        "20270114T090000",
        "20270115T090000",
    ]


async def test_all_day_event_fires_at_local_midnight(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = (
        await _call(
            hass,
            "create_event",
            SAM,
            event_type="school",
            start_date="2027-01-13",
        )
    )["uid"]
    started = await attach("event_started", SAM, event_type="school")

    await _at(hass, freezer, "2027-01-12T23:59:00+00:00")
    assert started == []
    await _at(hass, freezer, "2027-01-13T00:00:00+00:00")
    assert _uids(started) == [uid]


async def test_clock_change_night(
    hass: HomeAssistant, config_entry: MockConfigEntry, freezer
) -> None:
    """Fires at the local time on the night the clock moves forward."""
    await hass.config.async_set_time_zone("Europe/Zurich")
    freezer.move_to("2027-03-27T20:00:00+01:00")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    uid = await _mowing(hass, "2027-03-28 06:00:00", "2027-03-28 07:00:00")
    calls: Calls = []
    config = await async_validate_trigger_config(
        hass,
        [{"platform": f"{DOMAIN}.event_started", "target": {"entity_id": ALEX}}],
    )
    remove = await async_initialize_triggers(
        hass,
        config,
        callback(lambda variables, context=None: calls.append(variables["trigger"])),
        DOMAIN,
        "test",
        logging.getLogger(__name__).log,
    )
    assert remove is not None

    await _at(hass, freezer, "2027-03-28T05:59:00+02:00")
    assert calls == []
    await _at(hass, freezer, "2027-03-28T06:00:00+02:00")
    assert _uids(calls) == [uid]
    remove()


# --- progress_changed --------------------------------------------------------


async def test_progress_changed_fires_once_per_change(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    changed = await attach("progress_changed")

    await _at(hass, freezer, "2027-01-12T09:05:00+00:00")
    await _call(hass, "start_event", uid=uid)
    await _call(hass, "start_event", uid=uid)  # a repeat changes nothing
    await _at(hass, freezer, "2027-01-12T09:50:00+00:00")
    await _call(hass, "finish_event", uid=uid)
    await hass.async_block_till_done()

    assert [(c["from_progress"], c["to_progress"]) for c in changed] == [
        ("planned", "running"),
        ("running", "done"),
    ]
    assert changed[0]["entity_id"] == ALEX
    assert changed[0]["calendar_event"]["uid"] == uid
    assert changed[0]["calendar_event"]["progress"] == "running"
    assert changed[1]["calendar_event"]["progress"] == "done"


async def test_progress_changed_filters(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    good = await _mowing(hass)
    tired = await _mowing(hass, fields={"note": "front", "mood": "tired"})
    to_done = await attach("progress_changed", to="done")
    to_running_or_skipped = await attach(
        "progress_changed", to=["running", "skipped"], fields={"mood": "tired"}
    )
    sleep_only = await attach("progress_changed", event_type="sleep")

    await _at(hass, freezer, "2027-01-12T09:05:00+00:00")
    await _call(hass, "start_event", uid=good)
    await _call(hass, "skip_event", uid=tired)
    await _call(hass, "finish_event", uid=good)
    await hass.async_block_till_done()

    assert [(c["calendar_event"]["uid"], c["to_progress"]) for c in to_done] == [
        (good, "done")
    ]
    assert [c["to_progress"] for c in to_running_or_skipped] == ["skipped"]
    assert sleep_only == []


async def test_progress_changed_for_a_new_running_event_and_update(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    changed = await attach("progress_changed")

    response = await _call(hass, "start_event", event_type="sleep")
    uid = response["uid"]
    await _call(hass, "update_event", uid=uid, progress="done")
    await _call(hass, "update_event", uid=uid, summary="Nap")  # no progress
    await hass.async_block_till_done()

    assert [(c["from_progress"], c["to_progress"]) for c in changed] == [
        (None, "running"),
        ("running", "done"),
    ]


@pytest.mark.parametrize(
    ("progress", "reported", "starts"),
    [
        (None, [], True),
        ("planned", [], True),
        ("running", [(None, "running")], True),
        ("done", [(None, "done")], True),
        ("skipped", [(None, "skipped")], False),
    ],
)
async def test_create_event_with_a_progress(
    hass: HomeAssistant,
    attach: Attach,
    freezer,
    progress: str | None,
    reported: list[tuple[str | None, str]],
    starts: bool,
) -> None:
    """A new recorded event reports its progress like start_event does."""
    changed = await attach("progress_changed")
    started = await attach("event_started")

    data = {} if progress is None else {"progress": progress}
    uid = await _mowing(hass, **data)
    assert [(c["from_progress"], c["to_progress"]) for c in changed] == reported
    if reported:
        assert changed[0]["calendar_event"]["uid"] == uid
        assert changed[0]["calendar_event"]["progress"] == progress

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _uids(started) == ([uid] if starts else [])
    assert len(changed) == len(reported)


async def test_create_untyped_or_series_with_a_progress_reports_nothing(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    """Only a typed single event carries a record worth reporting."""
    changed = await attach("progress_changed", [ALEX, SAM])

    await _call(
        hass,
        "create_event",
        SAM,
        summary="Dentist",
        start_date_time="2027-01-12 07:00:00",
        end_date_time="2027-01-12 07:30:00",
        progress="done",
    )
    await _mowing(hass, rrule="FREQ=DAILY;COUNT=3", progress="running")
    await hass.async_block_till_done()

    assert changed == []


async def test_back_to_planned_fires_at_the_new_start_only(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    """Back to planned drops the old plan; it no longer holds the edge."""
    uid = await _mowing(hass)
    started = await attach("event_started")

    await _call(hass, "start_event", uid=uid)  # early, at 08:00: fires at once
    await hass.async_block_till_done()
    assert _uids(started) == [uid]

    await _call(hass, "update_event", uid=uid, progress="planned")
    await _call(
        hass,
        "update_event",
        uid=uid,
        start_date_time="2027-01-14 09:00:00",
        end_date_time="2027-01-14 10:00:00",
    )
    await hass.async_block_till_done()

    await _at(hass, freezer, "2027-01-14T08:59:00+00:00")
    assert _uids(started) == [uid]
    await _at(hass, freezer, "2027-01-14T09:00:00+00:00")
    assert _uids(started) == [uid, uid]
    assert started[1]["calendar_event"]["progress"] == "planned"


async def test_deleted_event_does_not_fire(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")

    await _call(hass, "delete_event", uid=uid)
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert started == []


async def test_deleted_occurrence_does_not_fire(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass, rrule="FREQ=DAILY;COUNT=3")
    started = await attach("event_started")

    await _call(hass, "delete_event", uid=uid, recurrence_id="20270113T090000")
    await _at(hass, freezer, "2027-01-14T12:00:00+00:00")
    assert [c["calendar_event"]["recurrence_id"] for c in started] == [
        "20270112T090000",
        "20270114T090000",
    ]


async def test_progress_changed_for_one_occurrence(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    uid = await _mowing(
        hass, "2027-01-12 09:00:00", "2027-01-12 10:00:00", rrule="FREQ=DAILY;COUNT=3"
    )
    changed = await attach("progress_changed")

    await _call(
        hass, "skip_event", uid=uid, recurrence_id="20270113T090000", reason="Rain"
    )
    await hass.async_block_till_done()

    assert [c["calendar_event"]["recurrence_id"] for c in changed] == [
        "20270113T090000"
    ]
    assert changed[0]["to_progress"] == "skipped"


async def test_auto_done_does_not_fire_progress_changed(
    hass: HomeAssistant, attach: Attach, freezer
) -> None:
    await _call(
        hass,
        "create_event",
        SAM,
        event_type="school",
        start_date_time="2027-01-12 08:30:00",
        end_date_time="2027-01-12 09:00:00",
    )
    changed = await attach("progress_changed", SAM)

    await _at(hass, freezer, "2027-01-12T09:30:00+00:00")
    # Another change to the calendar reads the school event as done.
    await _call(
        hass,
        "create_event",
        SAM,
        summary="Dentist",
        start_date_time="2027-01-12 15:00:00",
        end_date_time="2027-01-12 16:00:00",
    )
    response = await _call(
        hass,
        "get_events",
        SAM,
        start_date_time="2027-01-12 08:00:00",
        end_date_time="2027-01-12 10:00:00",
    )
    await hass.async_block_till_done()

    [school] = response[SAM]["events"]
    assert school["progress"] == "done"
    assert changed == []


# --- lifecycle of the trigger ------------------------------------------------


async def test_nothing_left_behind_after_unloading(
    hass: HomeAssistant, config_entry: MockConfigEntry, attach: Attach, freezer
) -> None:
    """The harness fails the test if a timer or task lingers."""
    await _mowing(hass)
    started = await attach("event_started")
    ended = await attach("event_ended", offset="00:10:00")
    await attach("progress_changed")

    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    # The calendar is gone: its waiting edges are dropped.
    await _at(hass, freezer, "2027-01-12T12:00:00+00:00")
    assert started == ended == []


async def test_reload_keeps_firing(
    hass: HomeAssistant, config_entry: MockConfigEntry, attach: Attach, freezer
) -> None:
    uid = await _mowing(hass)
    started = await attach("event_started")

    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _uids(started) == [uid]


async def test_automation_with_the_trigger(
    hass: HomeAssistant, loaded: None, freezer
) -> None:
    """The way the automation editor writes it: ``trigger`` plus options."""
    calls = async_mock_service(hass, "test", "automation")
    uid = await _mowing(hass)
    assert await async_setup_component(
        hass,
        "automation",
        {
            "automation": {
                "triggers": {
                    "trigger": f"{DOMAIN}.event_started",
                    "target": {"entity_id": ALEX},
                    "options": {
                        "event_type": "mowing",
                        "fields": {"note": "front"},
                        "offset": {"minutes": -5},
                    },
                },
                "actions": {
                    "action": "test.automation",
                    "data": {
                        "uid": "{{ trigger.calendar_event.uid }}",
                        "note": "{{ trigger.calendar_event.fields.note }}",
                    },
                },
            }
        },
    )
    await hass.async_block_till_done()

    await _at(hass, freezer, "2027-01-12T08:55:00+00:00")
    assert [call.data for call in calls] == [{"uid": uid, "note": "front"}]

    await hass.services.async_call(
        "automation", "turn_off", {"entity_id": "all"}, blocking=True
    )
    await hass.async_block_till_done()


async def test_everything_works_with_the_standard_page_replaced(
    hass: HomeAssistant, config_entry: MockConfigEntry, freezer
) -> None:
    """Only the page at /calendar changes (#130, ADR-0002 amendment)."""
    hass.config_entries.async_update_entry(
        config_entry, options={"replace_calendar": True}
    )
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2027-01-12T08:00:00+00:00")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    panels = hass.data[frontend.DATA_PANELS]
    assert panels["calendar"].component_name == "custom"

    calls = async_mock_service(hass, "test", "automation")
    uid = await _mowing(hass)
    assert await async_setup_component(
        hass,
        "automation",
        {
            "automation": {
                "triggers": {
                    "trigger": f"{DOMAIN}.event_started",
                    "target": {"entity_id": ALEX},
                    "options": {"event_type": "mowing"},
                },
                "actions": {
                    "action": "test.automation",
                    "data": {"uid": "{{ trigger.calendar_event.uid }}"},
                },
            }
        },
    )
    await hass.async_block_till_done()

    # The calendar component's own action still answers for our entities.
    response = await hass.services.async_call(
        "calendar",
        "get_events",
        {
            "entity_id": ALEX,
            "start_date_time": "2027-01-12 00:00:00",
            "end_date_time": "2027-01-13 00:00:00",
        },
        blocking=True,
        return_response=True,
    )
    assert [e["summary"] for e in response[ALEX]["events"]] == ["Mowing"]

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert [call.data for call in calls] == [{"uid": uid}]
    assert hass.states.get(ALEX).state == "on"

    await hass.services.async_call(
        "automation", "turn_off", {"entity_id": "all"}, blocking=True
    )
    await hass.async_block_till_done()


async def test_invalid_options_are_rejected(hass: HomeAssistant, loaded: None) -> None:
    import voluptuous as vol

    for trigger, options in (
        ("progress_changed", {"to": "finished"}),
        ("event_started", {"to": "done"}),
        ("progress_changed", {"offset": "00:10:00"}),
        ("event_started", {"fields": {"note": ["a", "b"]}}),
    ):
        with pytest.raises(vol.Invalid):
            await async_validate_trigger_config(
                hass,
                [
                    {
                        "platform": f"{DOMAIN}.{trigger}",
                        "target": {"entity_id": ALEX},
                        "options": options,
                    }
                ],
            )


# --- descriptions and translations -------------------------------------------


async def test_descriptions_load(hass: HomeAssistant, loaded: None) -> None:
    await async_validate_trigger_config(
        hass, [{"platform": f"{DOMAIN}.event_started", "target": {"entity_id": ALEX}}]
    )
    descriptions = await async_get_all_descriptions(hass)
    for trigger in TRIGGERS:
        description = descriptions[f"{DOMAIN}.{trigger}"]
        assert description is not None
        assert description["target"]["entity"][0]["integration"] == DOMAIN
    assert set(descriptions[f"{DOMAIN}.event_started"]["fields"]) == {
        "event_type",
        "fields",
        "offset",
    }
    assert set(descriptions[f"{DOMAIN}.progress_changed"]["fields"]) == {
        "event_type",
        "fields",
        "to",
    }


def test_every_trigger_field_is_translated_and_has_an_icon() -> None:
    triggers = load_yaml_dict(str(COMPONENT / "triggers.yaml"))
    strings = json.loads((COMPONENT / "strings.json").read_text(encoding="utf-8"))
    icons = json.loads((COMPONENT / "icons.json").read_text(encoding="utf-8"))
    for trigger in TRIGGERS:
        assert set(strings["triggers"][trigger]["fields"]) == set(
            triggers[trigger]["fields"]
        )
        assert icons["triggers"][trigger]["trigger"].startswith("mdi:")
