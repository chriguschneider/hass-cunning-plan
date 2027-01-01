"""Every icon of the symbol picker exists in Home Assistant's own icon set."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

SOURCE = (
    Path(__file__).parent.parent
    / "custom_components"
    / "cunning_plan"
    / "frontend"
    / "cunning-plan-symbols.js"
)


def _icons() -> list[str]:
    text = SOURCE.read_text(encoding="utf-8")
    return re.findall(r"^\s+'([a-z0-9-]+)\|[^|]+\|[^|]+\|[^|]+\|[^|']+',$", text, re.M)


def test_list_is_read() -> None:
    assert len(_icons()) == 116


def test_every_icon_is_shipped_with_home_assistant() -> None:
    hass_frontend = pytest.importorskip("hass_frontend")
    listing = Path(hass_frontend.__file__).parent / "static" / "mdi" / "iconList.json"
    if not listing.exists():
        pytest.skip("iconList.json is not in this hass_frontend")
    shipped = {item["name"] for item in json.loads(listing.read_text(encoding="utf-8"))}
    assert [name for name in _icons() if name not in shipped] == []
