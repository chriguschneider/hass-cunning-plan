"""The calendar page in the sidebar (ADR-0010, issue #110)."""

from __future__ import annotations

import json
from http import HTTPStatus
from pathlib import Path
from types import MappingProxyType
from unittest.mock import patch

from homeassistant.components import frontend
from homeassistant.components.frontend import (
    DATA_EXTRA_MODULE_URL,
    DATA_PANELS,
    EVENT_PANELS_UPDATED,
)
from homeassistant.config_entries import (
    ConfigEntryDisabler,
    ConfigEntryState,
    ConfigSubentry,
)
from homeassistant.core import Event, HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)

from custom_components.cunning_plan import (
    CARD_FILENAME,
    ICONS_FILENAME,
    PANEL_DEFAULT_TITLE,
    PANEL_ELEMENT,
    PANEL_FILENAME,
    PANEL_ICON,
    PANEL_URL_PATH,
    STANDARD_SECOND_URL_PATH,
    STANDARD_URL_PATH,
    card_url,
    icons_url,
    panel_config,
    panel_module_url,
    panel_title,
)
from custom_components.cunning_plan.const import DOMAIN, VERSION

CUSTOM_NAME = "Family plan"


def _panel(hass: HomeAssistant):
    return hass.data.get(DATA_PANELS, {}).get(PANEL_URL_PATH)


async def _setup(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _set_options(hass: HomeAssistant, entry: MockConfigEntry, **values):
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], values
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    return result


def _watch_panels(hass: HomeAssistant) -> list[bool]:
    """Whether the panel was there at each panels_updated event."""
    seen: list[bool] = []

    def _record(event: Event) -> None:
        seen.append(_panel(hass) is not None)

    hass.bus.async_listen(EVENT_PANELS_UPDATED, _record)
    return seen


async def test_registered_after_setup(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    panel = _panel(hass)
    assert panel is not None
    assert panel.component_name == "custom"
    assert panel.sidebar_title == PANEL_DEFAULT_TITLE == "calendar"
    assert panel.sidebar_icon == PANEL_ICON == "cunning_plan:cunning_plan"
    assert panel.require_admin is False
    custom = panel.config["_panel_custom"]
    assert custom["name"] == PANEL_ELEMENT == "cunning-plan-panel"
    assert custom["embed_iframe"] is False
    assert custom["handle_safe_area"] is False
    assert custom["module_url"] == panel_module_url(hass)
    assert f"/{PANEL_FILENAME}?v={VERSION}&h=" in panel_module_url(hass)
    # The page imports the card beside itself with its own query: the same
    # URL as on every dashboard, so the browser loads the card only once.
    card_query = card_url(hass).split(CARD_FILENAME, 1)[1]
    assert panel_module_url(hass).endswith(f"/{PANEL_FILENAME}{card_query}")
    # Nothing but what panel_custom itself puts there: no settings.
    assert panel.config == panel_config(hass)


async def test_reload_keeps_the_panel_registered_once(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    panel = _panel(hass)
    seen = _watch_panels(hass)

    # Registering it twice would raise and fail the setup.
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert config_entry.state is ConfigEntryState.LOADED
    assert _panel(hass) is panel
    assert seen == []


async def test_a_changed_type_reloads_without_a_gap(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    panel = _panel(hass)
    data = config_entry.runtime_data
    seen = _watch_panels(hass)
    hass.config_entries.async_add_subentry(
        config_entry,
        ConfigSubentry(
            data=MappingProxyType({"key": "mowing", "name": "Mowing", "fields": []}),
            subentry_type="event_type",
            title="Mowing",
            unique_id="mowing",
        ),
    )
    await hass.async_block_till_done()
    # The subentry reloaded the entry, the page stayed.
    assert config_entry.runtime_data is not data
    assert "mowing" in config_entry.runtime_data.types
    assert _panel(hass) is panel
    assert seen == []


async def test_plain_unload_leaves_the_panel(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass) is not None


async def test_switched_off_and_on_again(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    data = config_entry.runtime_data
    seen = _watch_panels(hass)
    with patch.object(hass.config_entries, "async_reload") as reload:
        await _set_options(hass, config_entry, sidebar=False, sidebar_title="")
        # Off, the page stays at its address, only out of the sidebar (#194).
        assert _panel(hass).show_in_sidebar is False
        assert _panel(hass).config == panel_config(hass)
        await _set_options(hass, config_entry, sidebar=True, sidebar_title="")
        assert _panel(hass).show_in_sidebar is True
    reload.assert_not_called()
    assert config_entry.runtime_data is data
    # Updated in place, never removed and added: an open page stays open.
    assert seen and all(seen)


async def test_switched_off_stays_off_after_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=False)
    panel = _panel(hass)
    seen = _watch_panels(hass)
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass) is panel
    assert panel.show_in_sidebar is False
    assert seen == []


async def test_switched_off_from_the_start(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN, title="Cunning Plan", data={}, options={"sidebar": False}
    )
    entry.add_to_hass(hass)
    await _setup(hass, entry)
    assert _panel(hass).show_in_sidebar is False
    assert _panel(hass).config == panel_config(hass)


async def test_switched_off_gone_after_disabling_and_removing(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=False)
    assert await hass.config_entries.async_set_disabled_by(
        config_entry.entry_id, ConfigEntryDisabler.USER
    )
    await hass.async_block_till_done()
    assert _panel(hass) is None
    assert icons_url(hass) not in _our_modules(hass)

    assert await hass.config_entries.async_set_disabled_by(config_entry.entry_id, None)
    await hass.async_block_till_done()
    assert _panel(hass).show_in_sidebar is False

    await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass) is None
    assert _our_modules(hass) == []


async def test_gone_after_disabling(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    assert await hass.config_entries.async_set_disabled_by(
        config_entry.entry_id, ConfigEntryDisabler.USER
    )
    await hass.async_block_till_done()
    assert _panel(hass) is None

    assert await hass.config_entries.async_set_disabled_by(config_entry.entry_id, None)
    await hass.async_block_till_done()
    assert _panel(hass) is not None


async def test_gone_after_removing(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass) is None


def _our_modules(hass: HomeAssistant) -> list[str]:
    """Our module URLs that every page of the frontend loads."""
    return sorted(u for u in hass.data[DATA_EXTRA_MODULE_URL].urls if DOMAIN in u)


async def test_icon_set_is_served_and_loaded_with_the_panel(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    card_query = card_url(hass).split(CARD_FILENAME, 1)[1]
    # The card and the symbol; the page itself loads only when it is opened.
    assert _our_modules(hass) == sorted([card_url(hass), icons_url(hass)])
    assert icons_url(hass).endswith(f"/{ICONS_FILENAME}{card_query}")
    client = await hass_client()
    response = await client.get(icons_url(hass))
    assert response.status == HTTPStatus.OK
    body = await response.text()
    assert "export const ICON_SET = 'cunning_plan';" in body


async def test_icon_set_stays_once_over_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    added: list[str] = []
    manager = hass.data[DATA_EXTRA_MODULE_URL]
    original = manager.add

    def _add(url: str) -> None:
        added.append(url)
        original(url)

    with patch.object(manager, "add", _add):
        assert await hass.config_entries.async_reload(config_entry.entry_id)
        await hass.async_block_till_done()
    # The panel stays over a reload, and so does its symbol: not added again.
    assert icons_url(hass) in manager.urls
    assert added == [card_url(hass)]

    # Like the panel, a plain unload keeps it.
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _our_modules(hass) == [icons_url(hass)]


async def test_icon_set_gone_after_disabling_and_removing(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    assert await hass.config_entries.async_set_disabled_by(
        config_entry.entry_id, ConfigEntryDisabler.USER
    )
    await hass.async_block_till_done()
    assert _our_modules(hass) == []

    assert await hass.config_entries.async_set_disabled_by(config_entry.entry_id, None)
    await hass.async_block_till_done()
    assert icons_url(hass) in _our_modules(hass)

    await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _our_modules(hass) == []


async def test_icon_set_stays_with_the_panel_while_off(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    # The panel stays with the sidebar off, and so does its symbol.
    await _set_options(hass, config_entry, sidebar=False, sidebar_title="")
    assert _our_modules(hass).count(icons_url(hass)) == 1
    await _set_options(hass, config_entry, sidebar=True, sidebar_title="")
    assert _our_modules(hass).count(icons_url(hass)) == 1

    # A new name keeps the symbol.
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    assert _panel(hass).sidebar_icon == PANEL_ICON
    assert _our_modules(hass).count(icons_url(hass)) == 1


async def test_the_module_file_is_served(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    client = await hass_client()
    response = await client.get(panel_module_url(hass))
    assert response.status == HTTPStatus.OK
    body = await response.text()
    assert "customElements.define(PANEL_TAG" in body
    assert f"PANEL_TAG = '{PANEL_ELEMENT}'" in body


async def test_options_form_shows_the_stored_values(
    hass: HomeAssistant,
) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Cunning Plan",
        data={},
        options={"sidebar": False, "sidebar_title": CUSTOM_NAME},
    )
    entry.add_to_hass(hass)
    await _setup(hass, entry)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    schema = {str(key): key for key in result["data_schema"].schema}
    assert schema["sidebar"].default() is False
    assert schema["sidebar_title"].description == {"suggested_value": CUSTOM_NAME}


async def test_options_form_defaults_for_an_entry_stored_without_them(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    result = await hass.config_entries.options.async_init(config_entry.entry_id)
    schema = {str(key): key for key in result["data_schema"].schema}
    assert schema["sidebar"].default() is True
    assert schema["sidebar_title"].description == {"suggested_value": ""}


def test_title_from_the_options() -> None:
    assert panel_title({}) == "calendar"
    assert panel_title({"sidebar_title": ""}) == "calendar"
    assert panel_title({"sidebar_title": "   "}) == "calendar"
    assert panel_title({"sidebar_title": "  Family plan "}) == "Family plan"
    assert panel_title({"sidebar_title": "fAMILY"}) == "fAMILY"


async def test_a_name_is_stored_trimmed_and_shown_as_typed(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title="  famILY plan ")
    assert config_entry.options["sidebar_title"] == "famILY plan"
    assert _panel(hass).sidebar_title == "famILY plan"


async def test_an_empty_name_or_only_spaces_is_the_default(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title="   ")
    assert config_entry.options["sidebar_title"] == ""
    assert _panel(hass).sidebar_title == "calendar"
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    await _set_options(hass, config_entry, sidebar=True)
    assert config_entry.options["sidebar_title"] == ""
    assert _panel(hass).sidebar_title == "calendar"


async def test_a_new_name_updates_the_same_panel_without_a_gap(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    config = _panel(hass).config
    data = config_entry.runtime_data
    seen = _watch_panels(hass)
    with patch.object(hass.config_entries, "async_reload") as reload:
        await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    reload.assert_not_called()
    assert config_entry.runtime_data is data
    panel = _panel(hass)
    assert panel.sidebar_title == CUSTOM_NAME
    # Only the name changes (docs/upstream.md).
    assert panel.config == config
    assert seen and all(seen)


async def test_the_name_survives_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass).sidebar_title == CUSTOM_NAME


async def test_a_name_set_by_an_administrator_wins(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": "frontend/update_panel", "url_path": PANEL_URL_PATH, "title": "Ours"}
    )
    assert (await client.receive_json())["success"]
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)

    await client.send_json_auto_id({"type": "get_panels"})
    response = await client.receive_json()
    assert response["result"][PANEL_URL_PATH]["title"] == "Ours"


async def test_another_panel_at_our_address_is_left_alone(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    frontend.async_register_built_in_panel(
        hass, "iframe", "Other", frontend_url_path=PANEL_URL_PATH, config={"url": "/x"}
    )
    await _set_options(hass, config_entry, sidebar=False)
    assert _panel(hass).component_name == "iframe"


async def test_a_taken_address_loads_no_icon_set(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    frontend.async_register_built_in_panel(
        hass, "iframe", "Other", frontend_url_path=PANEL_URL_PATH, config={"url": "/x"}
    )
    await _setup(hass, config_entry)
    assert _panel(hass).component_name == "iframe"
    # Without our entry its symbol has nothing to do.
    assert _our_modules(hass) == [card_url(hass)]


# --- replacing the standard calendar (#130) ------------------------------------


def _at_path(hass: HomeAssistant, url_path: str):
    return hass.data.get(DATA_PANELS, {}).get(url_path)


async def _standard(hass: HomeAssistant):
    """Set up the calendar component alone; its panel as registered."""
    assert await async_setup_component(hass, "calendar", {})
    await hass.async_block_till_done()
    panel = _at_path(hass, STANDARD_URL_PATH)
    assert panel.component_name == "calendar"
    return panel, panel.to_response()


def _assert_replaced(hass: HomeAssistant, original, title: str = "calendar") -> None:
    ours = _at_path(hass, STANDARD_URL_PATH)
    assert ours.component_name == "custom"
    assert ours.config == panel_config(hass)
    assert ours.sidebar_title == title
    assert ours.sidebar_icon == PANEL_ICON
    assert ours.show_in_sidebar is True
    # The own address keeps working, out of the sidebar.
    own = _panel(hass)
    assert own.config == panel_config(hass)
    assert own.sidebar_title == title
    assert own.show_in_sidebar is False
    # The standard page at its second address, equal but for the address.
    second = _at_path(hass, STANDARD_SECOND_URL_PATH)
    expected = {
        **original,
        "url_path": STANDARD_SECOND_URL_PATH,
        "show_in_sidebar": False,
    }
    assert second.to_response() == expected


def _assert_standard(hass: HomeAssistant, original) -> None:
    assert _at_path(hass, STANDARD_URL_PATH).to_response() == original
    assert _at_path(hass, STANDARD_SECOND_URL_PATH) is None


async def test_the_standard_page_is_untouched_by_default(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    standard, original = await _standard(hass)
    await _setup(hass, config_entry)
    assert _at_path(hass, STANDARD_URL_PATH) is standard
    assert standard.to_response() == original
    assert _at_path(hass, STANDARD_SECOND_URL_PATH) is None
    assert _panel(hass).show_in_sidebar is True
    # Saving the form with the switch off touches nothing either.
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=False)
    assert _at_path(hass, STANDARD_URL_PATH) is standard


async def test_calendar_is_a_dependency() -> None:
    # Set up after us, the calendar component would fail on our panel.
    manifest = json.loads(
        (Path(__file__).parent.parent / "custom_components" / DOMAIN / "manifest.json")
        .read_text(encoding="utf-8")
    )
    assert "calendar" in manifest["dependencies"]


async def test_replace_off_reload_and_on_again_without_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    data = config_entry.runtime_data
    seen = _watch_panels(hass)
    with patch.object(hass.config_entries, "async_reload") as reload:
        await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
        _assert_replaced(hass, original)
        # Never a moment without a panel at /calendar or at our address.
        assert seen and all(seen)
        await _set_options(hass, config_entry, sidebar=True, replace_calendar=False)
        _assert_standard(hass, original)
        assert _panel(hass).show_in_sidebar is True
        await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
        _assert_replaced(hass, original)
    reload.assert_not_called()
    assert config_entry.runtime_data is data


async def test_replaced_stays_as_it_is_over_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    before = {
        path: _at_path(hass, path)
        for path in (PANEL_URL_PATH, STANDARD_URL_PATH, STANDARD_SECOND_URL_PATH)
    }
    seen = _watch_panels(hass)
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert config_entry.state is ConfigEntryState.LOADED
    for path, panel in before.items():
        assert _at_path(hass, path) is panel
    assert seen == []
    # Switching off after the reload still knows the original.
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=False)
    _assert_standard(hass, original)


async def test_replaced_from_the_start(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN, title="Cunning Plan", data={}, options={"replace_calendar": True}
    )
    entry.add_to_hass(hass)
    _, original = await _standard(hass)
    await _setup(hass, entry)
    _assert_replaced(hass, original)


async def test_a_new_name_reaches_both_addresses(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    second = _at_path(hass, STANDARD_SECOND_URL_PATH)
    await _set_options(
        hass,
        config_entry,
        sidebar=True,
        sidebar_title=CUSTOM_NAME,
        replace_calendar=True,
    )
    _assert_replaced(hass, original, CUSTOM_NAME)
    assert _at_path(hass, STANDARD_SECOND_URL_PATH) is second


async def test_sidebar_off_puts_the_standard_back(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    data = config_entry.runtime_data
    seen = _watch_panels(hass)
    with patch.object(hass.config_entries, "async_reload") as reload:
        await _set_options(hass, config_entry, sidebar=False, replace_calendar=True)
        _assert_standard(hass, original)
        # The page stays at its address, out of the sidebar.
        assert _panel(hass).show_in_sidebar is False
        # The stored switch comes back into effect with the sidebar.
        await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
        _assert_replaced(hass, original)
    reload.assert_not_called()
    assert config_entry.runtime_data is data
    assert seen and all(seen)

    # The switch has no effect while the page is off, also over a reload.
    await _set_options(hass, config_entry, sidebar=False, replace_calendar=True)
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    _assert_standard(hass, original)
    assert _panel(hass).show_in_sidebar is False
    assert config_entry.options["replace_calendar"] is True


async def test_sidebar_off_and_replace_from_the_start(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Cunning Plan",
        data={},
        options={"sidebar": False, "replace_calendar": True},
    )
    entry.add_to_hass(hass)
    _, original = await _standard(hass)
    await _setup(hass, entry)
    _assert_standard(hass, original)
    assert _panel(hass).show_in_sidebar is False
    # Switched on at runtime, the stored replacement takes effect.
    await _set_options(hass, entry, sidebar=True, replace_calendar=True)
    _assert_replaced(hass, original)


async def test_sidebar_off_then_disabled_and_removed(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    await _set_options(hass, config_entry, sidebar=False, replace_calendar=True)
    assert await hass.config_entries.async_set_disabled_by(
        config_entry.entry_id, ConfigEntryDisabler.USER
    )
    await hass.async_block_till_done()
    _assert_standard(hass, original)
    assert _panel(hass) is None
    assert await hass.config_entries.async_set_disabled_by(config_entry.entry_id, None)
    await hass.async_block_till_done()
    await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()
    _assert_standard(hass, original)
    assert _panel(hass) is None


async def test_disabled_puts_the_standard_back(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    seen: list[bool] = []
    hass.bus.async_listen(
        EVENT_PANELS_UPDATED,
        lambda _: seen.append(_at_path(hass, STANDARD_URL_PATH) is not None),
    )
    assert await hass.config_entries.async_set_disabled_by(
        config_entry.entry_id, ConfigEntryDisabler.USER
    )
    await hass.async_block_till_done()
    _assert_standard(hass, original)
    assert _panel(hass) is None
    assert seen and all(seen)

    assert await hass.config_entries.async_set_disabled_by(config_entry.entry_id, None)
    await hass.async_block_till_done()
    _assert_replaced(hass, original)


async def test_removed_puts_the_standard_back(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    _, original = await _standard(hass)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()
    _assert_standard(hass, original)
    assert _panel(hass) is None


async def test_without_a_standard_page_the_page_stays_at_its_address(
    hass: HomeAssistant, config_entry: MockConfigEntry, caplog
) -> None:
    await _standard(hass)
    frontend.async_remove_panel(hass, STANDARD_URL_PATH)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    assert "No standard calendar page at /calendar" in caplog.text
    assert _at_path(hass, STANDARD_URL_PATH) is None
    assert _at_path(hass, STANDARD_SECOND_URL_PATH) is None
    assert _panel(hass).show_in_sidebar is True


async def test_another_panel_at_calendar_is_left_alone(
    hass: HomeAssistant, config_entry: MockConfigEntry, caplog
) -> None:
    await _standard(hass)
    frontend.async_register_built_in_panel(
        hass, "iframe", "Other", frontend_url_path=STANDARD_URL_PATH, update=True
    )
    other = _at_path(hass, STANDARD_URL_PATH)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    assert _at_path(hass, STANDARD_URL_PATH) is other
    assert _panel(hass).show_in_sidebar is True
    await _set_options(hass, config_entry, sidebar=False)
    assert _at_path(hass, STANDARD_URL_PATH) is other


async def test_a_taken_second_address_keeps_the_standard(
    hass: HomeAssistant, config_entry: MockConfigEntry, caplog
) -> None:
    standard, _ = await _standard(hass)
    frontend.async_register_built_in_panel(
        hass, "iframe", "Other", frontend_url_path=STANDARD_SECOND_URL_PATH
    )
    other = _at_path(hass, STANDARD_SECOND_URL_PATH)
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    assert "Another panel is registered at /cunning-plan-standard" in caplog.text
    assert _at_path(hass, STANDARD_URL_PATH) is standard
    assert _at_path(hass, STANDARD_SECOND_URL_PATH) is other
    assert _panel(hass).show_in_sidebar is True


async def test_a_failing_call_keeps_the_standard(
    hass: HomeAssistant, config_entry: MockConfigEntry, caplog
) -> None:
    standard, original = await _standard(hass)
    await _setup(hass, config_entry)
    register = frontend.async_register_built_in_panel

    def _fail_at_calendar(hass, component_name, *args, **kwargs):
        if kwargs.get("frontend_url_path") == STANDARD_URL_PATH:
            raise ValueError("no")
        register(hass, component_name, *args, **kwargs)

    with patch.object(frontend, "async_register_built_in_panel", _fail_at_calendar):
        await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    assert "Could not replace the standard calendar page" in caplog.text
    assert _at_path(hass, STANDARD_URL_PATH) is standard
    _assert_standard(hass, original)
    assert _panel(hass).show_in_sidebar is True


async def test_options_form_has_the_switch_off_by_default(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    result = await hass.config_entries.options.async_init(config_entry.entry_id)
    schema = {str(key): key for key in result["data_schema"].schema}
    assert schema["replace_calendar"].default() is False
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    assert config_entry.options["replace_calendar"] is True
    result = await hass.config_entries.options.async_init(config_entry.entry_id)
    schema = {str(key): key for key in result["data_schema"].schema}
    assert schema["replace_calendar"].default() is True


async def test_other_options_survive_the_form(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, replace_calendar=True)
    # A settings save from the page keeps the switch.
    hass.config_entries.async_update_entry(
        config_entry, options={**config_entry.options, "first_tab": "today"}
    )
    await hass.async_block_till_done()
    assert config_entry.options["replace_calendar"] is True


async def test_diagnostics_leave_the_name_out(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    diagnostics = await get_diagnostics_for_config_entry(
        hass, hass_client, config_entry
    )
    assert CUSTOM_NAME not in str(diagnostics)
