"""The bundled card: served, loaded on dashboards, and still there after a reload."""

from __future__ import annotations

import hashlib
from http import HTTPStatus
from pathlib import Path
from unittest.mock import patch

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

import custom_components.cunning_plan as integration
from custom_components.cunning_plan import (
    CARD_FILENAME,
    FRONTEND_DIR,
    card_hash,
    card_query,
    card_url,
)
from custom_components.cunning_plan.const import VERSION


def _module_urls(hass: HomeAssistant) -> frozenset[str]:
    return hass.data[DATA_EXTRA_MODULE_URL].urls


def _our_card_urls(hass: HomeAssistant) -> list[str]:
    return [u for u in _module_urls(hass) if CARD_FILENAME in u]


async def test_card_survives_reload_and_leaves_on_unload(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    url = card_url(hass)
    assert _our_card_urls(hass) == [url]

    # A reload unloads (removes the URL) and sets up again (adds it back);
    # registering the static path a second time would fail the setup.
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert config_entry.state is ConfigEntryState.LOADED
    assert _our_card_urls(hass) == [url]

    assert await hass.config_entries.async_unload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert _our_card_urls(hass) == []


async def test_card_file_is_served(
    hass: HomeAssistant, hass_client, config_entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_client()
    response = await client.get(card_url(hass))
    assert response.status == HTTPStatus.OK
    body = await response.text()
    assert f"CARD_VERSION = '{VERSION}'" in body


async def test_card_url_carries_version_and_content_hash(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    assert await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()

    content = (FRONTEND_DIR / CARD_FILENAME).read_bytes()
    digest = hashlib.sha256(content).hexdigest()[:16]
    assert card_url(hass).endswith(f"/{CARD_FILENAME}?v={VERSION}&h={digest}")


def test_other_content_gives_another_url(tmp_path: Path) -> None:
    """A changed card with the same version still gets a new URL."""
    old = tmp_path / "old.js"
    new = tmp_path / "new.js"
    old.write_text("export const CARD_VERSION = '1';\n", encoding="utf-8")
    new.write_text("export const CARD_VERSION = '1'; // fixed\n", encoding="utf-8")
    assert card_hash(old) == card_hash(old)
    assert card_query(card_hash(old)) != card_query(card_hash(new))
    assert card_query(card_hash(old)).startswith(f"?v={VERSION}&h=")


async def test_card_file_is_read_in_an_executor_job_once(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    """Reading the file on the loop would block it; once per HA run is enough."""
    jobs: list[object] = []
    original = hass.async_add_executor_job

    def _job(target, *args):
        jobs.append(target)
        return original(target, *args)

    with patch.object(hass, "async_add_executor_job", _job):
        assert await hass.config_entries.async_setup(config_entry.entry_id)
        await hass.async_block_till_done()
        assert await hass.config_entries.async_reload(config_entry.entry_id)
        await hass.async_block_till_done()
    assert jobs.count(integration.card_hash) == 1


def test_release_zip_carries_the_frontend() -> None:
    """HACS installs the zip, so the card must be in it."""
    root = Path(__file__).resolve().parent.parent
    release = (root / ".github" / "workflows" / "release.yml").read_text(
        encoding="utf-8"
    )
    # Zipped recursively from the integration directory, then checked to hold
    # exactly its tracked files: frontend/ cannot go missing.
    assert 'zip -r -X "$GITHUB_WORKSPACE/cunning_plan.zip" .' in release
    assert "git ls-files" in release
    component = root / "custom_components" / "cunning_plan"
    assert (component / "frontend" / CARD_FILENAME).is_file()
