"""Who sees the calendar page: the lock and the sidebar entry per user (#204)."""

from __future__ import annotations

from types import MappingProxyType
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.components.frontend.storage import (
    DATA_STORAGE,
    UserStore,
    async_user_store,
)
from homeassistant.config_entries import ConfigEntryDisabler, ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)

from custom_components.cunning_plan.const import STORAGE_HIDDEN_ENTRIES
from custom_components.cunning_plan.viewers import DATA_VIEWERS

ALEX_CAL = "calendar.alex"


@pytest.fixture
def config_entry(hass: HomeAssistant) -> MockConfigEntry:
    """One type, one calendar, settings open to everyone."""
    entry = MockConfigEntry(
        domain="cunning_plan",
        title="Cunning Plan",
        data={},
        options={"settings_access": "everyone"},
    )
    entry.add_to_hass(hass)
    for sub_id, sub_type, title, data in (
        ("type_sleep", "event_type", "Sleep", {"key": "sleep", "name": "Sleep"}),
        ("subentry_alex", "calendar", "Alex", {"name": "Alex", "types": ["sleep"]}),
    ):
        hass.config_entries.async_add_subentry(
            entry,
            ConfigSubentry(
                data=MappingProxyType(data),
                subentry_id=sub_id,
                subentry_type=sub_type,
                title=title,
                unique_id=None,
            ),
        )
    return entry


def _user(hass: HomeAssistant, name: str, *, admin: bool = False) -> MockUser:
    user = MockUser(
        name=name, groups=[] if admin else None, system_generated=False
    ).add_to_hass(hass)
    group = GROUP_ID_ADMIN if admin else GROUP_ID_USER
    user.groups = [hass.auth._store._groups[group]]  # noqa: SLF001
    if not admin:
        user.mock_policy({"entities": True})
    return user


@pytest.fixture
def sam(hass: HomeAssistant) -> MockUser:
    """Not an administrator, may change every entity."""
    return _user(hass, "Sam")


@pytest.fixture
def mia(hass: HomeAssistant) -> MockUser:
    return _user(hass, "mia")


@pytest.fixture
def boss(hass: HomeAssistant) -> MockUser:
    return _user(hass, "Boss", admin=True)


async def _setup(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _token(hass: HomeAssistant, user: MockUser) -> str:
    refresh = await hass.auth.async_create_refresh_token(user, "http://example.com")
    return hass.auth.async_create_access_token(refresh)


async def _client(hass: HomeAssistant, hass_ws_client, user: MockUser | None = None):
    if user is None:
        return await hass_ws_client(hass)
    return await hass_ws_client(hass, await _token(hass, user))


async def _send(hass: HomeAssistant, client, **msg: Any) -> dict[str, Any]:
    await client.send_json_auto_id(msg)
    response = await client.receive_json()
    await hass.async_block_till_done()
    return response


def _hide(hass: HomeAssistant, entry: MockConfigEntry, *users: MockUser) -> None:
    hass.config_entries.async_update_entry(
        entry,
        options={**entry.options, "hidden_users": [user.id for user in users]},
    )


async def _sidebar(hass: HomeAssistant, user: MockUser) -> Any:
    return (await async_user_store(hass, user.id)).data.get("sidebar")


async def _set_sidebar(hass: HomeAssistant, user: MockUser, value: Any) -> None:
    await (await async_user_store(hass, user.id)).async_set_item("sidebar", value)


def _writes():
    """Count every write to a user's frontend store."""
    return patch.object(
        UserStore,
        "async_set_item",
        autospec=True,
        side_effect=UserStore.async_set_item,
    )


async def _restart(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    """Unload, forget everything held in memory, set up again."""
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    hass.data.pop(DATA_VIEWERS, None)
    hass.data.pop(DATA_STORAGE, None)
    await _setup(hass, entry)


# --- The lock --------------------------------------------------------------

CARD_TYPE = {"type": "cunning_plan/type/save", "name": "Piano", "icon": "mdi:piano"}


def _ok(response: dict[str, Any]) -> None:
    assert response["success"], response


def _refused(response: dict[str, Any]) -> None:
    assert not response["success"], response
    assert response["error"]["code"] == "unauthorized"


async def test_the_lock_for_a_user_who_is_switched_off(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam
) -> None:
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    client = await _client(hass, hass_ws_client, sam)

    config = await _send(hass, client, type="cunning_plan/config")
    _ok(config)
    result = config["result"]
    assert result["settings"] == {
        "page": False,
        "can_edit": True,
        "can_edit_access": False,
    }
    assert "order" not in result
    assert list(result["calendars"]) == [ALEX_CAL]
    assert "sleep" in result["types"]
    assert "foreign" in result
    assert "entry_id" not in result

    # The card's "New type" keeps working.
    _ok(await _send(hass, client, **CARD_TYPE, color="#112233", allow_in=[ALEX_CAL]))
    _refused(await _send(hass, client, **CARD_TYPE, key="sleep"))
    _refused(await _send(hass, client, **CARD_TYPE, auto_done=True))
    _refused(await _send(hass, client, type="cunning_plan/type/save", key="sleep"))
    _refused(
        await _send(hass, client, type="cunning_plan/settings/save", first_tab="today")
    )
    _refused(
        await _send(hass, client, type="cunning_plan/settings/calendars", calendars=[])
    )
    _refused(await _send(hass, client, type="cunning_plan/calendar/save", name="Piano"))
    _refused(await _send(hass, client, type="cunning_plan/setup/save", done=True))
    assert "first_tab" not in config_entry.options


async def test_the_lock_leaves_others_alone(
    hass: HomeAssistant,
    hass_ws_client,
    config_entry: MockConfigEntry,
    sam,
    mia,
    hass_admin_user: MockUser,
) -> None:
    # An administrator in the list still sees the page.
    hass.config_entries.async_update_entry(
        config_entry,
        options={**config_entry.options, "hidden_users": [mia.id, hass_admin_user.id]},
    )
    await _setup(hass, config_entry)
    for user in (sam, None):
        client = await _client(hass, hass_ws_client, user)
        config = await _send(hass, client, type="cunning_plan/config")
        _ok(config)
        assert config["result"]["settings"]["page"] is True
        assert "order" in config["result"]
        assert "first_tab" in config["result"]["settings"]
        _ok(
            await _send(
                hass, client, type="cunning_plan/settings/save", first_tab="today"
            )
        )
        _ok(
            await _send(
                hass, client, type="cunning_plan/settings/calendars", calendars=[]
            )
        )
        _ok(await _send(hass, client, type="cunning_plan/type/save", key="sleep"))
        _ok(
            await _send(
                hass,
                client,
                type="cunning_plan/calendar/save",
                entity_id=ALEX_CAL,
                name="Alex",
            )
        )


# --- viewers and viewers/save ----------------------------------------------


async def test_viewers_lists_people_admins_first(
    hass: HomeAssistant,
    hass_ws_client,
    config_entry: MockConfigEntry,
    hass_admin_user: MockUser,
    sam,
    mia,
    boss,
) -> None:
    hass_admin_user.name = "Zoe"
    inactive = _user(hass, "Gone")
    inactive.is_active = False
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    response = await _send(
        hass, await _client(hass, hass_ws_client), type="cunning_plan/viewers"
    )
    _ok(response)
    users = response["result"]["users"]
    names = [row["name"] for row in users]
    assert names[:2] == ["Boss", "Zoe"]
    assert names.index("mia") < names.index("Sam")
    assert "Gone" not in names
    row = next(row for row in users if row["id"] == sam.id)
    # Sam's browser has not sent its list yet.
    assert row == {
        "id": sam.id,
        "name": "Sam",
        "admin": False,
        "sees": False,
        "pending": True,
    }
    assert next(row for row in users if row["id"] == mia.id)["sees"] is True
    assert all(not u["pending"] for u in users if u["id"] != sam.id)


async def test_viewers_are_for_administrators_only(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam
) -> None:
    await _setup(hass, config_entry)
    client = await _client(hass, hass_ws_client, sam)
    _refused(await _send(hass, client, type="cunning_plan/viewers"))
    _refused(
        await _send(
            hass,
            client,
            type="cunning_plan/viewers/save",
            changes=[{"user_id": sam.id, "sees": False}],
        )
    )
    assert "hidden_users" not in config_entry.options


async def test_a_bad_row_stores_nothing(
    hass: HomeAssistant,
    hass_ws_client,
    config_entry: MockConfigEntry,
    sam,
    boss,
) -> None:
    await _setup(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    for bad in (
        {"user_id": "nobody", "sees": False},
        {"user_id": boss.id, "sees": False},
    ):
        response = await _send(
            hass,
            client,
            type="cunning_plan/viewers/save",
            changes=[{"user_id": sam.id, "sees": False}, bad],
        )
        assert not response["success"]
        assert response["error"]["code"] == "invalid_format"
    assert "hidden_users" not in config_entry.options


async def test_save_stores_syncs_and_answers(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam, mia
) -> None:
    await _set_sidebar(hass, sam, {"panelOrder": ["energy"], "hiddenPanels": ["map"]})
    await _setup(hass, config_entry)
    client = await _client(hass, hass_ws_client)
    response = await _send(
        hass,
        client,
        type="cunning_plan/viewers/save",
        changes=[{"user_id": sam.id, "sees": False}, {"user_id": mia.id, "sees": True}],
    )
    _ok(response)
    assert config_entry.options["hidden_users"] == [sam.id]
    assert await _sidebar(hass, sam) == {
        "panelOrder": ["energy"],
        "hiddenPanels": ["map", "cunning_plan"],
    }
    row = next(u for u in response["result"]["users"] if u["id"] == sam.id)
    assert row["sees"] is False
    assert row["pending"] is False

    response = await _send(
        hass,
        client,
        type="cunning_plan/viewers/save",
        changes=[{"user_id": sam.id, "sees": True}],
    )
    _ok(response)
    assert config_entry.options["hidden_users"] == []
    assert await _sidebar(hass, sam) == {
        "panelOrder": ["energy"],
        "hiddenPanels": ["map"],
    }


# --- The entry in the sidebar ----------------------------------------------


async def test_without_a_list_it_waits_for_the_browser(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"panelOrder": ["energy"]})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    # Pending: a list now would bring back what the browser hides.
    assert await _sidebar(hass, sam) == {"panelOrder": ["energy"]}

    client = await _client(hass, hass_ws_client, sam)
    _ok(await _send(hass, client, type="cunning_plan/entry", known=["logbook"]))
    assert await _sidebar(hass, sam) == {
        "panelOrder": ["energy"],
        "hiddenPanels": ["logbook", "cunning_plan"],
    }
    viewers = await _send(
        hass, await _client(hass, hass_ws_client), type="cunning_plan/viewers"
    )
    row = next(u for u in viewers["result"]["users"] if u["id"] == sam.id)
    assert row["pending"] is False

    # Switched on again: the key we created goes, once it is empty.
    await _set_sidebar(
        hass, sam, {"panelOrder": ["energy"], "hiddenPanels": ["cunning_plan"]}
    )
    _hide(hass, config_entry)
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"panelOrder": ["energy"]}


async def test_entry_only_syncs_the_sender(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam, mia
) -> None:
    _hide(hass, config_entry, sam, mia)
    await _setup(hass, config_entry)
    client = await _client(hass, hass_ws_client, mia)
    _ok(await _send(hass, client, type="cunning_plan/entry", known=[]))
    assert await _sidebar(hass, mia) == {"hiddenPanels": ["cunning_plan"]}
    # Sam's browser has not spoken; Mia's list is never used for Sam.
    assert await _sidebar(hass, sam) is None


async def test_entry_of_a_user_who_sees_the_page_writes_nothing(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam
) -> None:
    await _setup(hass, config_entry)
    client = await _client(hass, hass_ws_client, sam)
    with _writes() as writes:
        _ok(await _send(hass, client, type="cunning_plan/entry", known=["map"]))
    assert writes.call_count == 0
    assert await _sidebar(hass, sam) is None


async def test_hidden_by_the_user_is_never_shown_by_us(
    hass: HomeAssistant, hass_ws_client, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": ["cunning_plan", "map"]})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["cunning_plan", "map"]}
    _hide(hass, config_entry)
    await hass.async_block_till_done()
    # The user's own choice stays.
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["cunning_plan", "map"]}


async def test_brought_back_by_the_user_stays(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["cunning_plan"]}

    # "Edit sidebar": the user shows it again.
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    assert await hass.config_entries.async_reload(config_entry.entry_id)
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"hiddenPanels": []}
    await _restart(hass, config_entry)
    assert await _sidebar(hass, sam) == {"hiddenPanels": []}


async def test_reload_and_restart_write_nothing(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": ["map"]})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    with _writes() as writes:
        assert await hass.config_entries.async_reload(config_entry.entry_id)
        await hass.async_block_till_done()
        await _restart(hass, config_entry)
    assert writes.call_count == 0
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map", "cunning_plan"]}


async def test_a_new_user_sees_the_page(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    with _writes() as writes:
        newcomer = _user(hass, "Newcomer")
        await hass.async_block_till_done()
    assert writes.call_count == 0
    assert await _sidebar(hass, newcomer) is None


async def test_a_removed_user_is_dropped(
    hass: HomeAssistant, hass_storage, config_entry: MockConfigEntry, sam, mia
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    _hide(hass, config_entry, sam, mia)
    await _setup(hass, config_entry)
    with _writes() as writes:
        await hass.auth.async_remove_user(sam)
        await hass.async_block_till_done()
    assert writes.call_count == 0
    assert config_entry.options["hidden_users"] == [mia.id]
    assert sam.id not in hass_storage[STORAGE_HIDDEN_ENTRIES]["data"]


async def test_unknown_ids_are_dropped_at_setup(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    hass.config_entries.async_update_entry(
        config_entry,
        options={**config_entry.options, "hidden_users": ["gone", sam.id]},
    )
    await _setup(hass, config_entry)
    assert config_entry.options["hidden_users"] == [sam.id]


async def test_a_changed_user_is_synced(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": ["map"]})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map", "cunning_plan"]}

    await hass.auth.async_update_user(sam, group_ids=[GROUP_ID_ADMIN])
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map"]}

    await hass.auth.async_update_user(sam, group_ids=[GROUP_ID_USER])
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map", "cunning_plan"]}


async def test_disabling_shows_all_and_enabling_hides_again(
    hass: HomeAssistant, hass_storage, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": ["map"]})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)

    await hass.config_entries.async_set_disabled_by(
        config_entry.entry_id, ConfigEntryDisabler.USER
    )
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map"]}
    assert hass_storage[STORAGE_HIDDEN_ENTRIES]["data"] == {}
    assert config_entry.options["hidden_users"] == [sam.id]

    await hass.config_entries.async_set_disabled_by(config_entry.entry_id, None)
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map", "cunning_plan"]}


async def test_removing_shows_ours_only_and_removes_the_store(
    hass: HomeAssistant, hass_storage, config_entry: MockConfigEntry, sam, mia
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": ["map"]})
    await _set_sidebar(hass, mia, {"hiddenPanels": ["cunning_plan"]})
    _hide(hass, config_entry, sam, mia)
    await _setup(hass, config_entry)
    assert STORAGE_HIDDEN_ENTRIES in hass_storage

    assert await hass.config_entries.async_remove(config_entry.entry_id)
    await hass.async_block_till_done()
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["map"]}
    # Hidden by Mia herself: not ours to bring back.
    assert await _sidebar(hass, mia) == {"hiddenPanels": ["cunning_plan"]}
    assert STORAGE_HIDDEN_ENTRIES not in hass_storage


async def test_never_the_standard_calendar(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    hass.config_entries.async_update_entry(
        config_entry,
        options={
            **config_entry.options,
            "replace_calendar": True,
            "hidden_users": [sam.id],
        },
    )
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    await _setup(hass, config_entry)
    assert await _sidebar(hass, sam) == {"hiddenPanels": ["cunning_plan"]}


async def test_nothing_when_the_address_is_not_ours(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    _hide(hass, config_entry, sam)
    with patch("custom_components.cunning_plan._our_panel", return_value=None):
        await _setup(hass, config_entry)
    assert await _sidebar(hass, sam) == {"hiddenPanels": []}


async def test_a_failing_write_is_only_a_warning(
    hass: HomeAssistant,
    hass_ws_client,
    config_entry: MockConfigEntry,
    sam,
    caplog: pytest.LogCaptureFixture,
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    _hide(hass, config_entry, sam)
    with patch.object(UserStore, "async_set_item", side_effect=OSError("disk full")):
        await _setup(hass, config_entry)
        response = await _send(
            hass,
            await _client(hass, hass_ws_client),
            type="cunning_plan/viewers/save",
            changes=[{"user_id": sam.id, "sees": False}],
        )
    _ok(response)
    assert "Could not change a user's sidebar" in caplog.text
    # Still locked.
    client = await _client(hass, hass_ws_client, sam)
    _refused(
        await _send(hass, client, type="cunning_plan/settings/save", first_tab="today")
    )


async def test_the_options_dialog_keeps_the_list(
    hass: HomeAssistant, config_entry: MockConfigEntry, sam
) -> None:
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    result = await hass.config_entries.options.async_init(config_entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"sidebar": True, "sidebar_title": ""}
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert config_entry.options["hidden_users"] == [sam.id]


async def test_diagnostics_hold_no_users(
    hass: HomeAssistant,
    hass_client,
    hass_ws_client,
    config_entry: MockConfigEntry,
    sam,
) -> None:
    await _set_sidebar(hass, sam, {"hiddenPanels": []})
    _hide(hass, config_entry, sam)
    await _setup(hass, config_entry)
    text = str(await get_diagnostics_for_config_entry(hass, hass_client, config_entry))
    assert sam.id not in text
    assert "Sam" not in text
    assert "hidden_users" not in text
