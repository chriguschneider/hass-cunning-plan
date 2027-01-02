"""The user guides match the code, and the example blueprints work."""

from __future__ import annotations

import datetime
import re
import shutil
from collections.abc import AsyncIterator, Awaitable, Callable
from pathlib import Path
from types import MappingProxyType
from typing import Any

import pytest
from homeassistant.components.automation.config import AUTOMATION_BLUEPRINT_SCHEMA
from homeassistant.components.blueprint.models import Blueprint
from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from homeassistant.util.yaml import load_yaml_dict
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.cunning_plan.const import DOMAIN

ROOT = Path(__file__).parent.parent
COMPONENT = ROOT / "custom_components" / "cunning_plan"
README = ROOT / "README.md"
GUIDES = (ROOT / "docs" / "guide.md", ROOT / "docs" / "de" / "anleitung.md")
PAGES = (README, *GUIDES)
EXAMPLES = ROOT / "examples"
SWITCH_DURING_EVENT = "set_switch_during_event.yaml"
RECORD_FROM_STATE = "record_from_state.yaml"

ALEX = "calendar.alex"
LAMP = "input_boolean.mower"


def _yaml_names(name: str) -> set[str]:
    """Top-level keys of an HA description file; ``.anchors`` are no names."""
    return {key for key in load_yaml_dict(str(COMPONENT / name)) if key[0] != "."}


def _card_options() -> set[str]:
    """The keys ``normalizeConfig`` of the card returns."""
    source = (COMPONENT / "frontend" / "cunning-plan-card.js").read_text()
    body = re.search(
        r"export function normalizeConfig.*?\n  return \{\n(.*?)\n  \};", source, re.S
    )
    assert body, "normalizeConfig no longer ends in a return {...}"
    return set(re.findall(r"^\s+(\w+)\b", body.group(1), re.M))


def _section(text: str, heading: str) -> str:
    """The text under a ``## heading`` up to the next ``## `` one."""
    match = re.search(rf"^## {re.escape(heading)}\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    assert match, f"no section {heading!r}"
    return match.group(1)


# --- the guides match the code ----------------------------------------------


@pytest.mark.parametrize("guide", GUIDES, ids=lambda path: path.name)
def test_guide_names_every_action_and_trigger_and_no_other(guide: Path) -> None:
    code = _yaml_names("services.yaml") | _yaml_names("triggers.yaml")
    assert len(code) == 13
    documented = set(re.findall(rf"`{DOMAIN}\.(\w+)`", guide.read_text()))
    assert documented == code


@pytest.mark.parametrize("guide", GUIDES, ids=lambda path: path.name)
def test_guide_table_names_every_card_option_and_no_other(guide: Path) -> None:
    text = guide.read_text()
    table = re.findall(r"^\| `(\w+)` \|", _section(text, _card_heading(text)), re.M)
    assert set(table) == _card_options()
    assert len(table) == len(set(table))


def _card_heading(text: str) -> str:
    return "Die Karte" if "## Die Karte" in text else "The card"


@pytest.mark.parametrize("guide", PAGES, ids=lambda path: path.name)
def test_guide_images_are_absolute_urls(guide: Path) -> None:
    text = guide.read_text()
    images = re.findall(r"!\[[^\]]*\]\(([^)\s]+)", text)
    images += re.findall(r"<img\b[^>]*\bsrc=\"([^\"]+)\"", text)
    for image in images:
        assert image.startswith("https://"), image


@pytest.mark.parametrize("guide", PAGES, ids=lambda path: path.name)
def test_guide_links_to_files_that_exist(guide: Path) -> None:
    for target in re.findall(r"\]\(([^)#\s]+)(?:#[^)]*)?\)", guide.read_text()):
        if "://" not in target:
            assert (guide.parent / target).exists(), target


def test_readme_links_both_guides() -> None:
    text = README.read_text()
    assert "docs/guide.md" in text
    assert "docs/de/anleitung.md" in text


def _anchors(text: str) -> set[str]:
    """The anchors GitHub gives the headings, outside code blocks."""
    prose = re.sub(r"^```.*?^```", "", text, flags=re.M | re.S)
    return {
        re.sub(r"[^\w\- ]", "", heading.strip().lower()).replace(" ", "-")
        for heading in re.findall(r"^#+ (.+)$", prose, re.M)
    }


@pytest.mark.parametrize("guide", PAGES, ids=lambda path: path.name)
def test_guide_anchors_exist(guide: Path) -> None:
    for target, anchor in re.findall(r"\]\(([^)#\s]*)#([^)]+)\)", guide.read_text()):
        if "://" not in target:
            page = guide.parent / target if target else guide
            assert anchor in _anchors(page.read_text()), f"{target}#{anchor}"


def test_readme_names_no_unknown_action_or_trigger() -> None:
    code = _yaml_names("services.yaml") | _yaml_names("triggers.yaml")
    assert set(re.findall(rf"\b{DOMAIN}\.(\w+)", README.read_text())) <= code


def test_german_texts_use_one_set_of_words() -> None:
    """Termin, Terminart and überspringen, in the card, dialogs and guide."""
    card = (COMPONENT / "frontend" / "cunning-plan-card.js").read_text()
    german_card = re.search(r"^  de: \{\n(.*?)^  \},", card, re.M | re.S)
    assert german_card, "the card has no German texts any more"
    texts = {
        "card": german_card.group(1),
        "de.json": (COMPONENT / "translations" / "de.json").read_text(),
        "guide": GUIDES[1].read_text(),
    }
    for name, text in texts.items():
        for word in ("Ereignis", "Termintyp", "Standardtyp", "uslassen"):
            assert word not in text, (name, word)


# --- the blueprints ----------------------------------------------------------


@pytest.mark.parametrize("name", [SWITCH_DURING_EVENT, RECORD_FROM_STATE])
def test_blueprint_loads_with_the_blueprint_schema(name: str) -> None:
    path = EXAMPLES / name
    blueprint = Blueprint(
        load_yaml_dict(str(path)),
        expected_domain="automation",
        path=name,
        schema=AUTOMATION_BLUEPRINT_SCHEMA,
    )
    assert blueprint.domain == "automation"
    assert set(blueprint.inputs) == {"calendar", "event_type", "fields", "switch"}


MOWING_FIELDS = [
    {"key": "note", "name": "Note", "kind": "text"},
]

type Setup = Callable[..., Awaitable[None]]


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
    entry = MockConfigEntry(domain=DOMAIN, title="Cunning Plan", data={})
    entry.add_to_hass(hass)
    for subentry in (
        _subentry(
            "t_mowing", "event_type", "Mowing", key="mowing", name="Mowing",
            fields=MOWING_FIELDS,
        ),
        _subentry("s_alex", "calendar", "Alex", name="Alex", types=["mowing"]),
    ):  # fmt: skip
        hass.config_entries.async_add_subentry(entry, subentry)
    return entry


@pytest.fixture
async def loaded(hass: HomeAssistant, config_entry: MockConfigEntry, freezer) -> None:
    """The entry is set up at 08:00 UTC on 2027-01-12, with one input_boolean."""
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2027-01-12T08:00:00+00:00")
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    assert await async_setup_component(
        hass, "input_boolean", {"input_boolean": {"mower": None}}
    )
    await hass.async_block_till_done()


@pytest.fixture
async def use(hass: HomeAssistant, loaded: None) -> AsyncIterator[Setup]:
    """Create automations from the example blueprints, as a user would."""
    target = Path(hass.config.path("blueprints", "automation", "examples"))
    await hass.async_add_executor_job(target.mkdir, 0o755, True, True)
    for name in (SWITCH_DURING_EVENT, RECORD_FROM_STATE):
        await hass.async_add_executor_job(shutil.copy, EXAMPLES / name, target / name)

    async def _use(*names: str, fields: dict[str, str] | None = None) -> None:
        automations = [
            {
                "use_blueprint": {
                    "path": f"examples/{name}",
                    "input": {
                        "calendar": ALEX,
                        "event_type": "mowing",
                        "fields": fields or {},
                        "switch": LAMP,
                    },
                }
            }
            for name in names
        ]
        assert await async_setup_component(
            hass, "automation", {"automation": automations}
        )
        await hass.async_block_till_done()

    yield _use
    # Triggers keep a timer; it must not outlive the test.
    await hass.services.async_call(
        "automation", "turn_off", {"entity_id": "all"}, blocking=True
    )
    await hass.async_block_till_done()


async def _at(hass: HomeAssistant, freezer, when: str) -> None:
    """Let time pass until ``when``, firing every timer on the way."""
    target = dt_util.parse_datetime(when)
    assert target is not None
    while (now := dt_util.now()) < target:
        now = min(now + datetime.timedelta(minutes=5), target)
        freezer.move_to(now)
        async_fire_time_changed(hass, now)
        await hass.async_block_till_done()


async def _call(hass: HomeAssistant, service: str, **data: Any) -> Any:
    response = await hass.services.async_call(
        DOMAIN,
        service,
        {"entity_id": ALEX, **data},
        blocking=True,
        return_response=service != "delete_event",
    )
    await hass.async_block_till_done()
    return response


async def _plan(hass: HomeAssistant, **fields: str) -> str:
    """A mowing from 09:00 to 10:00; returns its uid."""
    response = await _call(
        hass,
        "create_event",
        event_type="mowing",
        start_date_time="2027-01-12 09:00:00",
        end_date_time="2027-01-12 10:00:00",
        fields=fields,
    )
    return response["uid"]


async def _events(hass: HomeAssistant) -> list[dict[str, Any]]:
    response = await _call(
        hass,
        "get_events",
        start_date_time="2027-01-11 00:00:00",
        end_date_time="2027-01-14 00:00:00",
    )
    return response[ALEX]["events"]


def _lamp(hass: HomeAssistant) -> str:
    state = hass.states.get(LAMP)
    assert state is not None
    return state.state


async def test_switch_follows_the_event(
    hass: HomeAssistant, use: Setup, freezer
) -> None:
    await _plan(hass, note="front")
    await _plan(hass, note="back")
    await use(SWITCH_DURING_EVENT, fields={"note": "front"})

    await _at(hass, freezer, "2027-01-12T08:59:59+00:00")
    assert _lamp(hass) == "off"
    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _lamp(hass) == "on"
    await _at(hass, freezer, "2027-01-12T10:00:00+00:00")
    assert _lamp(hass) == "off"


async def test_switch_ignores_other_field_values(
    hass: HomeAssistant, use: Setup, freezer
) -> None:
    await _plan(hass, note="back")
    await use(SWITCH_DURING_EVENT, fields={"note": "front"})

    await _at(hass, freezer, "2027-01-12T10:30:00+00:00")
    assert _lamp(hass) == "off"
    assert hass.states.get(LAMP).last_changed == hass.states.get(LAMP).last_updated


async def test_switch_turns_on_when_started_early(
    hass: HomeAssistant, use: Setup, freezer
) -> None:
    uid = await _plan(hass)
    await use(SWITCH_DURING_EVENT)

    await _call(hass, "start_event", uid=uid)
    assert _lamp(hass) == "on"
    await _call(hass, "finish_event", uid=uid)
    # A finished event lasts at least a minute.
    await _at(hass, freezer, "2027-01-12T08:02:00+00:00")
    assert _lamp(hass) == "off"


async def test_switch_turns_on_a_recorded_event(
    hass: HomeAssistant, use: Setup
) -> None:
    await use(RECORD_FROM_STATE)

    await hass.services.async_call(
        "input_boolean", "turn_on", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    [event] = await _events(hass)
    assert event["event_type"] == "mowing"
    assert event["progress"] == "running"

    await hass.services.async_call(
        "input_boolean", "turn_off", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    [event] = await _events(hass)
    assert event["progress"] == "done"


async def test_record_starts_the_planned_event_and_keeps_the_plan(
    hass: HomeAssistant, use: Setup
) -> None:
    uid = await _plan(hass, note="front")
    await use(RECORD_FROM_STATE, fields={"note": "front"})

    await hass.services.async_call(
        "input_boolean", "turn_on", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    [event] = await _events(hass)
    assert event["uid"] == uid
    assert event["progress"] == "running"
    assert event["planned_start"].startswith("2027-01-12T09:00:00")


async def test_finishing_nothing_running_is_not_an_error(
    hass: HomeAssistant, use: Setup, caplog: pytest.LogCaptureFixture
) -> None:
    await use(RECORD_FROM_STATE)
    await hass.services.async_call(
        "input_boolean", "turn_on", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    await _call(hass, "finish_event", event_type="mowing")

    await hass.services.async_call(
        "input_boolean", "turn_off", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    assert "Error while executing automation" not in caplog.text


# --- both blueprints on one switch -------------------------------------------


async def test_together_they_do_not_loop_and_add_no_second_event(
    hass: HomeAssistant, use: Setup, freezer
) -> None:
    uid = await _plan(hass)
    await use(SWITCH_DURING_EVENT, RECORD_FROM_STATE)

    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _lamp(hass) == "on"
    [event] = await _events(hass)
    assert (event["uid"], event["progress"]) == (uid, "running")

    await _at(hass, freezer, "2027-01-12T10:00:00+00:00")
    assert _lamp(hass) == "off"
    [event] = await _events(hass)
    assert (event["uid"], event["progress"]) == (uid, "done")


async def test_together_an_early_start_adds_no_second_event(
    hass: HomeAssistant, use: Setup, freezer
) -> None:
    uid = await _plan(hass)
    await use(SWITCH_DURING_EVENT, RECORD_FROM_STATE)

    # Started in the card: the first blueprint switches on, and the second
    # sees an event that is running already.
    await _call(hass, "start_event", uid=uid)
    assert _lamp(hass) == "on"
    [event] = await _events(hass)
    assert (event["uid"], event["progress"]) == (uid, "running")

    await _call(hass, "finish_event", uid=uid)
    # A finished event lasts at least a minute.
    await _at(hass, freezer, "2027-01-12T08:02:00+00:00")
    assert _lamp(hass) == "off"
    [event] = await _events(hass)
    assert (event["uid"], event["progress"]) == (uid, "done")


async def test_together_a_switch_without_plan_records_one_event(
    hass: HomeAssistant, use: Setup
) -> None:
    await use(SWITCH_DURING_EVENT, RECORD_FROM_STATE)

    await hass.services.async_call(
        "input_boolean", "turn_on", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    # The new running event starts "now": the first blueprint finds the
    # switch on already, the second does not add another event.
    [event] = await _events(hass)
    assert event["progress"] == "running"
    assert _lamp(hass) == "on"
    runs = hass.states.async_all("automation")
    assert len(runs) == 2
    assert all(int(state.attributes["current"]) == 0 for state in runs)


async def test_together_a_switch_without_plan_turns_off_after_an_hour(
    hass: HomeAssistant, use: Setup, freezer
) -> None:
    await use(SWITCH_DURING_EVENT, RECORD_FROM_STATE)

    await hass.services.async_call(
        "input_boolean", "turn_on", {"entity_id": LAMP}, blocking=True
    )
    await hass.async_block_till_done()
    # The unplanned event ends an hour after it started; its end turns the
    # switch off, and that finishes the event.
    await _at(hass, freezer, "2027-01-12T08:59:00+00:00")
    assert _lamp(hass) == "on"
    await _at(hass, freezer, "2027-01-12T09:00:00+00:00")
    assert _lamp(hass) == "off"
    [event] = await _events(hass)
    assert event["progress"] == "done"
    assert event["end"].startswith("2027-01-12T09:00:00")
