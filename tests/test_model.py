"""Metadata JSON and typed events: pure Python, no running Home Assistant."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta, timezone

import pytest
from ical.calendar import Calendar
from ical.calendar_stream import IcsCalendarStream
from ical.event import Event
from ical.types import ExtraProperty

from custom_components.cunning_plan.model import (
    METADATA_PROPERTY,
    PROGRESS_DONE,
    PROGRESS_PLANNED,
    PROGRESS_RUNNING,
    Metadata,
    TypedEvent,
    dump_metadata,
    effective_presence,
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
        '{"v":1,"source":"calendar.family"}',
        '{"v":1,"source":{"uid":"a"}}',
        '{"v":1,"source":{"calendar":"","uid":"a"}}',
        '{"v":1,"source":{"calendar":"c","uid":3}}',
        '{"v":1,"source":{"calendar":"c","uid":"a","recurrence_id":5}}',
        '{"v":1,"source":{"calendar":"c","uid":"a","missing":"no"}}',
        '{"v":1,"group":7}',
        '{"v":1,"group":""}',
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


LINKS = {
    "source": {
        "calendar": "0f9e8d7c6b5a",
        "uid": "abc123@google.com",
        "recurrence_id": "abc123_20270112T090000Z",
        "missing": False,
    },
    "group": "4b1c2d",
}


def test_links_survive_reading_and_writing() -> None:
    """``source`` and ``group`` of ADR-0008; ``v`` stays 1."""
    metadata = Metadata(
        event_type="sleep",
        source=dict(LINKS["source"]),
        group=LINKS["group"],
    )
    extras = _round_trip_through_file(replace_metadata([], metadata))
    assert read_metadata(extras) == metadata
    written = json.loads(dump_metadata(metadata))
    assert written["v"] == 1
    assert written["source"] == LINKS["source"]
    assert written["group"] == LINKS["group"]

    plain = json.loads(dump_metadata(Metadata(event_type="sleep")))
    assert "source" not in plain
    assert "group" not in plain


def test_unknown_keys_of_a_source_are_kept() -> None:
    raw = json.dumps(
        {"v": 1, "source": {"calendar": "c", "uid": "a", "later": [1]}, "new": 2}
    )
    metadata = parse_metadata(raw)
    assert metadata is not None
    assert metadata.source == {"calendar": "c", "uid": "a", "later": [1]}
    assert metadata.unknown == {"new": 2}
    written = json.loads(dump_metadata(metadata))
    assert written["source"]["later"] == [1]
    assert written["new"] == 2


def test_a_wrong_source_stays_raw_in_the_file() -> None:
    raw = '{"v":1,"type":"sleep","source":"calendar.family"}'
    extras = _round_trip_through_file(
        [ExtraProperty(name=METADATA_PROPERTY, value=raw)]
    )
    assert read_metadata(extras) is None
    assert extras[0].value == raw


def test_links_reach_the_event_and_its_trigger_dict() -> None:
    """Triggers see ``source`` as a mapping, not as text."""
    metadata = Metadata(source=dict(LINKS["source"]), group=LINKS["group"])
    event = typed_event(
        metadata,
        auto_done_types=set(),
        now=START,
        summary="Dentist",
        start=START,
        end=END,
    )
    assert event.source == LINKS["source"]
    assert event.group == LINKS["group"]
    event.source["calendar"] = "calendar.family"
    assert metadata.source["calendar"] == LINKS["source"]["calendar"]

    as_dict = event.as_dict()
    assert as_dict["source"] == {**LINKS["source"], "calendar": "calendar.family"}
    assert as_dict["group"] == LINKS["group"]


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
    event = TypedEvent(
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


# --- presence (ADR-0003, amendment 2027-01-01) -----------------------------


@pytest.mark.parametrize("presence", [None, "away", "home", "none"])
def test_presence_round_trip(presence: str | None) -> None:
    metadata = Metadata(event_type="school", presence=presence)
    extras = _round_trip_through_file(replace_metadata([], metadata))
    assert read_metadata(extras) == metadata
    written = json.loads(dump_metadata(metadata))
    assert written["v"] == 1
    if presence is None:
        # inherit stores nothing
        assert "presence" not in written
    else:
        assert written["presence"] == presence


@pytest.mark.parametrize("raw_value", ['"elsewhere"', "7", '["away"]', "null"])
def test_unknown_presence_reads_as_inherit_and_stays(raw_value: str) -> None:
    raw = '{"v":1,"type":"school","presence":' + raw_value + "}"
    metadata = parse_metadata(raw)
    assert metadata is not None
    assert metadata.event_type == "school"
    assert metadata.presence is None
    assert effective_presence(metadata, {"school": "away"}) == "away"

    metadata.fields["person"] = "person.alex"
    written = json.loads(dump_metadata(metadata))
    assert written["presence"] == json.loads(raw_value)


def test_event_of_an_older_version_is_unchanged_after_a_write() -> None:
    raw = '{"v":1,"type":"school","fields":{},"progress":"planned"}'
    metadata = parse_metadata(raw)
    assert metadata is not None
    assert metadata.presence is None
    assert dump_metadata(metadata) == raw


@pytest.mark.parametrize(
    ("event_type", "own", "types", "expected"),
    [
        ("school", None, {"school": "away"}, "away"),
        ("school", "home", {"school": "away"}, "home"),
        ("sleep", "away", {"sleep": "home"}, "away"),
        ("school", "none", {"school": "away"}, None),
        ("school", None, {}, None),
        (None, None, {"school": "away"}, None),
        (None, "home", {}, "home"),
        ("gone", None, {"school": "away"}, None),
        ("gone", "away", {}, "away"),
    ],
)
def test_presence_is_worked_out_when_reading(
    event_type: str | None, own: str | None, types: dict, expected: str | None
) -> None:
    metadata = Metadata(event_type=event_type, presence=own)
    event = typed_event(
        metadata,
        auto_done_types=set(),
        now=START,
        type_presence=types,
        summary="School",
        start=START,
        end=END,
    )
    assert event.presence == expected
    assert event.presence_override == own
    # Never copied into the event.
    assert metadata.presence == own
    as_dict = event.as_dict()
    assert as_dict["presence"] == expected
    assert as_dict["presence_override"] == own


def test_untyped_event_has_both_presence_keys() -> None:
    event = typed_event(
        None,
        auto_done_types=set(),
        now=START,
        type_presence={"school": "away"},
        summary="Dentist",
        start=START,
        end=END,
    )
    as_dict = event.as_dict()
    assert as_dict["presence"] is None
    assert as_dict["presence_override"] is None


# --- not_same (ADR-0008, amendment 2027-01-01) -----------------------------

NOT_SAME = [
    {"calendar": "reg-1", "uid": "abc@google.com"},
    {"calendar": "c", "uid": "u"},
]


def test_not_same_round_trip() -> None:
    metadata = Metadata(event_type="school", not_same=[dict(i) for i in NOT_SAME])
    extras = _round_trip_through_file(replace_metadata([], metadata))
    assert read_metadata(extras) == metadata
    assert json.loads(dump_metadata(metadata))["not_same"] == NOT_SAME
    assert "not_same" not in json.loads(dump_metadata(Metadata(event_type="school")))


@pytest.mark.parametrize(
    "raw_value",
    [
        '"x"',
        "7",
        "{}",
        "[]",
        '["x"]',
        '[{"calendar":"a"}]',
        '[{"calendar":"a","uid":""}]',
        '[{"calendar":"a","uid":"u"},{"calendar":1,"uid":"u"}]',
    ],
)
def test_a_broken_not_same_is_ignored_and_kept(raw_value: str) -> None:
    raw = '{"v":1,"type":"school","not_same":' + raw_value + "}"
    metadata = parse_metadata(raw)
    assert metadata is not None
    assert metadata.event_type == "school"
    assert metadata.not_same == []

    metadata.fields["person"] = "person.alex"
    assert json.loads(dump_metadata(metadata))["not_same"] == json.loads(raw_value)


def test_not_same_is_shown_and_copied_on_the_event() -> None:
    metadata = Metadata(event_type="school", not_same=[dict(NOT_SAME[0])])
    event = typed_event(
        metadata, auto_done_types=set(), now=START, summary="S", start=START, end=END
    )
    event.not_same[0]["calendar"] = "calendar.changed"
    assert metadata.not_same == [NOT_SAME[0]]
    assert event.as_dict()["not_same"][0]["uid"] == "abc@google.com"
    untyped = typed_event(
        None, auto_done_types=set(), now=START, summary="S", start=START, end=END
    )
    assert untyped.as_dict()["not_same"] == []
