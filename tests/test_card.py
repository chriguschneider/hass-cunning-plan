"""The bundled card: served, loaded on dashboards, and still there after a reload."""

from __future__ import annotations

import shutil
from http import HTTPStatus
from pathlib import Path
from unittest.mock import patch

import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

import custom_components.cunning_plan as integration
from custom_components.cunning_plan import (
    CARD_FILENAME,
    FRONTEND_DIR,
    card_query,
    card_url,
    frontend_hash,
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

    digest = frontend_hash(FRONTEND_DIR)
    assert len(digest) == 16
    assert card_url(hass).endswith(f"/{CARD_FILENAME}?v={VERSION}&h={digest}")


@pytest.mark.parametrize("name", sorted(p.name for p in FRONTEND_DIR.iterdir()))
def test_every_changed_file_gives_another_url(tmp_path: Path, name: str) -> None:
    """A changed page, design or icon gets a new URL as a changed card does."""
    folder = tmp_path / "frontend"
    shutil.copytree(FRONTEND_DIR, folder)
    before = card_query(frontend_hash(folder))
    assert before == card_query(frontend_hash(FRONTEND_DIR))
    assert before.startswith(f"?v={VERSION}&h=")
    with (folder / name).open("a", encoding="utf-8") as file:
        file.write("\n// fixed\n")
    assert card_query(frontend_hash(folder)) != before


def test_a_renamed_file_gives_another_url(tmp_path: Path) -> None:
    (tmp_path / "a.js").write_text("export {};\n", encoding="utf-8")
    before = frontend_hash(tmp_path)
    (tmp_path / "a.js").rename(tmp_path / "b.js")
    assert frontend_hash(tmp_path) != before


async def test_files_are_read_in_an_executor_job_once(
    hass: HomeAssistant, config_entry: MockConfigEntry
) -> None:
    """Reading the files on the loop would block it; once per HA run is enough."""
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
    assert jobs.count(integration.frontend_hash) == 1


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
