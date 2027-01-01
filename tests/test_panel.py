"""The calendar page in the sidebar (ADR-0010, issue #110)."""

from __future__ import annotations

from http import HTTPStatus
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
    with patch.object(hass.config_entries, "async_reload") as reload:
        await _set_options(hass, config_entry, sidebar=False, sidebar_title="")
        assert _panel(hass) is None
        await _set_options(hass, config_entry, sidebar=True, sidebar_title="")
        assert _panel(hass) is not None
    reload.assert_not_called()
    assert config_entry.runtime_data is data


async def test_switched_off_stays_off_after_a_reload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=False)
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass) is None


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


async def test_icon_set_follows_the_sidebar_option(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=False, sidebar_title="")
    assert icons_url(hass) not in _our_modules(hass)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title="")
    assert icons_url(hass) in _our_modules(hass)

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


async def test_diagnostics_leave_the_name_out(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    await _setup(hass, config_entry)
    await _set_options(hass, config_entry, sidebar=True, sidebar_title=CUSTOM_NAME)
    diagnostics = await get_diagnostics_for_config_entry(
        hass, hass_client, config_entry
    )
    assert CUSTOM_NAME not in str(diagnostics)
