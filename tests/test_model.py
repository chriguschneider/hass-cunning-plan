"""Metadata JSON and typed events: pure Python, no running Home Assistant."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta, timezone

import pytest
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.event import Event
from ical.types import ExtraProperty

from custom_components.typed_calendar.model import (
    METADATA_PROPERTY,
    PROGRESS_DONE,
    PROGRESS_PLANNED,
    PROGRESS_RUNNING,
    Metadata,
    TypedCalendarEvent,
    dump_metadata,
    parse_metadata,
    read_metadata,
    replace_metadata,
    typed_event,
)

TRICKY = 'say "hi", then; stop\nnext line \\ 😴 ' + "long " * 40

START = datetime(2027, 1, 11, 21, 0, tzinfo=UTC)
END = datetime(2027, 1, 12, 7, 0, tzinfo=UTC)


def _round_trip_through_file(extras: list[ExtraProperty]) -> list[ExtraProperty]:
    """Write one event to .ics text and parse it back."""
    calendar = Calendar()
    calendar.events.append(
        Event(
            summary="Sleep",
            start=datetime(2027, 1, 11, 21, 0),
            end=datetime(2027, 1, 12, 7, 0),
            extras=extras,
        )
    )
    ics = IcsCalendarStream.calendar_to_ics(calendar)
    return IcsCalendarStream.calendar_from_ics(ics).events[0].extras


def test_round_trip_through_file_keeps_every_character() -> None:
    metadata = Metadata(
        event_type="sleep",
        fields={"person": "person.alex", "note": TRICKY},
        progress=PROGRESS_RUNNING,
        reason=TRICKY,
        planned_start=START,
        planned_end=END,
    )
    extras = _round_trip_through_file(replace_metadata([], metadata))

    assert read_metadata(extras) == metadata


def test_unknown_keys_are_kept() -> None:
    raw = '{"v":1,"type":"sleep","later":{"a":[1,2]},"fields":{}}'
    metadata = parse_metadata(raw)
    assert metadata is not None
    assert metadata.unknown == {"later": {"a": [1, 2]}}

    metadata.fields["person"] = "person.alex"
    written = json.loads(dump_metadata(metadata))
    assert written["later"] == {"a": [1, 2]}
    assert written["fields"] == {"person": "person.alex"}


def test_only_v_is_required() -> None:
    metadata = parse_metadata('{"v":1}')
    assert metadata == Metadata()


@pytest.mark.parametrize(
    "raw",
    [
        "not json",
        '{"v":1,',
        "[1, 2]",
        "{}",
        '{"v":2,"type":"sleep"}',
        '{"v":"1","type":"sleep"}',
        '{"v":true}',
        '{"v":1,"type":3}',
        '{"v":1,"fields":"person"}',
        '{"v":1,"progress":"maybe"}',
        '{"v":1,"progress":["done"]}',
        '{"v":1,"planned":{"start":"yesterday"}}',
    ],
)
def test_unreadable_metadata_gives_an_untyped_event(raw: str) -> None:
    assert parse_metadata(raw) is None
    extras = [ExtraProperty(name=METADATA_PROPERTY, value=raw)]
    event = typed_event(
        read_metadata(extras),
        auto_done_types=set(),
        now=START,
        summary="Sleep",
        start=START,
        end=END,
    )
    assert event.event_type is None
    assert event.progress is None
    assert event.fields == {}


def test_newer_version_stays_raw_in_the_file() -> None:
    """Reading never rewrites the property: a newer release can read it again."""
    raw = '{"v":2,"type":"sleep","new":"shape"}'
    extras = _round_trip_through_file(
        [ExtraProperty(name=METADATA_PROPERTY, value=raw)]
    )
    assert read_metadata(extras) is None
    assert extras[0].value == raw


def test_replace_metadata_keeps_foreign_properties() -> None:
    extras = [
        ExtraProperty(name="x-other-app", value="keep; me"),
        ExtraProperty(name=METADATA_PROPERTY, value='{"v":1,"type":"old"}'),
        ExtraProperty(name="x-more", value="also"),
    ]
    result = replace_metadata(extras, Metadata(event_type="new"))

    assert [prop.name for prop in result] == [
        "x-other-app",
        "x-more",
        METADATA_PROPERTY,
    ]
    assert read_metadata(result).event_type == "new"


def test_as_dict_keeps_fields_a_mapping() -> None:
    event = TypedCalendarEvent(
        summary="Sleep",
        start=START,
        end=END,
        event_type="sleep",
        fields={"person": "person.alex", "rooms": ["Front lawn"]},
        progress=PROGRESS_PLANNED,
    )
    data = event.as_dict()

    assert data["fields"] == {"person": "person.alex", "rooms": ["Front lawn"]}
    assert data["event_type"] == "sleep"
    assert data["progress"] == PROGRESS_PLANNED
    # A trigger's copy must not change the event.
    data["fields"]["person"] = "person.sam"
    assert event.fields["person"] == "person.alex"


def test_planned_times_keep_their_offset() -> None:
    zurich = timezone(timedelta(hours=1))
    metadata = Metadata(
        planned_start=datetime(2027, 1, 11, 21, 0, tzinfo=zurich),
        planned_end=date(2027, 1, 12),
    )
    raw = dump_metadata(metadata)
    assert '"start":"2027-01-11T21:00:00+01:00"' in raw
    assert parse_metadata(raw) == metadata


@pytest.mark.parametrize(
    ("auto_done", "progress", "now", "expected"),
    [
        (True, PROGRESS_PLANNED, END + timedelta(minutes=1), PROGRESS_DONE),
        (True, PROGRESS_PLANNED, END, PROGRESS_DONE),
        (True, PROGRESS_PLANNED, END - timedelta(minutes=1), PROGRESS_PLANNED),
        (False, PROGRESS_PLANNED, END + timedelta(days=1), PROGRESS_PLANNED),
        (True, PROGRESS_RUNNING, END + timedelta(days=1), PROGRESS_RUNNING),
    ],
)
def test_auto_done_is_computed_when_reading(
    auto_done: bool, progress: str, now: datetime, expected: str
) -> None:
    metadata = Metadata(event_type="school", progress=progress)
    event = typed_event(
        metadata,
        auto_done_types={"school"} if auto_done else set(),
        now=now,
        summary="School",
        start=START,
        end=END,
    )
    assert event.progress == expected
    # Never written: the metadata itself is unchanged.
    assert metadata.progress == progress


def test_auto_done_for_an_all_day_event() -> None:
    metadata = Metadata(event_type="school")
    event = typed_event(
        metadata,
        auto_done_types={"school"},
        now=datetime(2027, 1, 13, 0, 0, 1, tzinfo=UTC),
        summary="School",
        start=date(2027, 1, 11),
        end=date(2027, 1, 12),
    )
    assert event.progress == PROGRESS_DONE
