"""Who sees the calendar page, and its entry in each user's sidebar (#204).

The switch per user is ``hidden_users`` in the options. The lock lives in
``websocket_api.py`` (``may_see_page``); this module only takes our entry out
of a switched-off user's sidebar and puts it back, which is comfort, not
protection. There is no public interface for that: the frontend keeps each
user's ``hiddenPanels`` in its user store (docs/upstream.md), and only our
own address (``PANEL_URL_PATH``, which is ``DOMAIN``) is ever added to or
removed from it, never ``calendar`` or any other.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable, Iterable
from typing import Any

from homeassistant.auth.models import User
from homeassistant.components.frontend.storage import async_user_store
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import CONF_HIDDEN_USERS, DOMAIN, STORAGE_HIDDEN_ENTRIES

_LOGGER = logging.getLogger(__name__)

# hass.data key of the one Viewers of this HA run.
DATA_VIEWERS = f"{DOMAIN}_viewers"
STORAGE_VERSION = 1
# The key and field of the frontend's user store ("Edit sidebar").
SIDEBAR_KEY = "sidebar"
HIDDEN_PANELS = "hiddenPanels"

type Marks = dict[str, dict[str, bool]]


@callback
def may_see_page(entry: ConfigEntry, user: User) -> bool:
    """Whether ``user`` may use the page's own commands; asked for every message."""
    hidden = entry.options.get(CONF_HIDDEN_USERS)
    return user.is_admin or not (isinstance(hidden, list) and user.id in hidden)


def hidden_users(entry: ConfigEntry) -> list[str]:
    """The stored list, without what is not a user id."""
    hidden = entry.options.get(CONF_HIDDEN_USERS)
    if not isinstance(hidden, list):
        return []
    return [uid for uid in hidden if isinstance(uid, str)]


async def listed_users(hass: HomeAssistant) -> list[User]:
    """The people of this Home Assistant: administrators first, then by name."""
    users = [
        user
        for user in await hass.auth.async_get_users()
        if not user.system_generated and user.is_active
    ]
    return sorted(
        users, key=lambda u: (not u.is_admin, (u.name or "").casefold(), u.id)
    )


class Viewers:
    """The sidebar entries of all users; one per HA run, shared by every setup."""

    def __init__(self, hass: HomeAssistant, is_ours: Callable[[], bool]) -> None:
        """``is_ours`` says whether /cunning_plan is our panel right now."""
        self._hass = hass
        self._is_ours = is_ours
        self._store: Store[Marks] = Store(hass, STORAGE_VERSION, STORAGE_HIDDEN_ENTRIES)
        self._marks: Marks | None = None
        self._lock = asyncio.Lock()

    async def _load(self) -> Marks:
        if self._marks is None:
            stored = await self._store.async_load()
            self._marks = {
                uid: {
                    "ours": mark.get("ours") is True,
                    "created": mark.get("created") is True,
                }
                for uid, mark in (stored if isinstance(stored, dict) else {}).items()
                if isinstance(uid, str) and isinstance(mark, dict)
            }
        return self._marks

    async def _save_if_changed(self, before: Marks) -> None:
        if self._marks != before:
            await self._store.async_save(dict(self._marks or {}))

    async def marked(self) -> set[str]:
        """Users whose entry the integration handled already."""
        return set(await self._load())

    async def async_sync(
        self,
        entry: ConfigEntry,
        *,
        only: str | None = None,
        known: list[str] | None = None,
    ) -> None:
        """Make the sidebars match the switches; safe to run any number of times.

        ``known`` is the browser's own list of hidden pages of the user
        ``only``, the only user synced then.
        """
        if not self._is_ours():
            return
        async with self._lock:
            marks = await self._load()
            before = {uid: dict(mark) for uid, mark in marks.items()}
            users = {user.id: user for user in await self._hass.auth.async_get_users()}
            # Dropped as a user is removed; one left over is not written to.
            for uid in [uid for uid in marks if uid not in users]:
                del marks[uid]
            wanted = [only] if only is not None else list(users)
            for uid in wanted:
                if (user := users.get(uid)) is None or user.system_generated:
                    continue
                if may_see_page(entry, user):
                    await self._guarded(self._show(uid, marks))
                else:
                    await self._guarded(
                        self._hide(uid, marks, known if uid == only else None)
                    )
            await self._save_if_changed(before)

    async def async_show_all(self) -> None:
        """Undo every entry the integration took out, and forget the marks."""
        async with self._lock:
            marks = await self._load()
            before = {uid: dict(mark) for uid, mark in marks.items()}
            known = {user.id for user in await self._hass.auth.async_get_users()}
            for uid in list(marks):
                if uid in known:
                    await self._guarded(self._show(uid, marks))
                marks.pop(uid, None)
            await self._save_if_changed(before)

    async def async_remove(self) -> None:
        """The integration goes: show all, then remove the store."""
        await self.async_show_all()
        await self._store.async_remove()
        self._marks = None

    async def async_forget(self, user_id: str) -> None:
        """A user was removed: drop their mark, without writing their store."""
        async with self._lock:
            marks = await self._load()
            if marks.pop(user_id, None) is not None:
                await self._store.async_save(dict(marks))

    async def _guarded(self, step: Any) -> None:
        # The lock does not depend on the sidebar: a failure is only a warning.
        try:
            await step
        except Exception:
            _LOGGER.warning("Could not change a user's sidebar", exc_info=True)

    async def _hide(
        self, uid: str, marks: Marks, known: list[str] | None = None
    ) -> None:
        """Take our entry out of this user's sidebar, once."""
        if uid in marks:
            return  # Done before; what the user did since is theirs.
        store = await async_user_store(self._hass, uid)
        sidebar = dict(store.data.get(SIDEBAR_KEY) or {})
        old = sidebar.get(HIDDEN_PANELS)
        if not isinstance(old, list):
            old = None
        if old is None and known is None:
            # Writing a list now would bring back the pages this user's browser
            # hides: wait until it sends its own (cunning_plan/entry).
            return
        current = old if old is not None else known
        if DOMAIN in current:
            marks[uid] = {"ours": False, "created": False}  # The user's own choice.
            return
        marks[uid] = {"ours": True, "created": old is None}
        sidebar[HIDDEN_PANELS] = [*current, DOMAIN]
        await store.async_set_item(SIDEBAR_KEY, sidebar)

    async def _show(self, uid: str, marks: Marks) -> None:
        """Undo ``_hide``, and nothing else."""
        if (mark := marks.pop(uid, None)) is None or not mark["ours"]:
            return
        store = await async_user_store(self._hass, uid)
        sidebar = dict(store.data.get(SIDEBAR_KEY) or {})
        if not isinstance(old := sidebar.get(HIDDEN_PANELS), list):
            return
        sidebar[HIDDEN_PANELS] = [p for p in old if p != DOMAIN]
        if mark["created"] and not sidebar[HIDDEN_PANELS]:
            del sidebar[HIDDEN_PANELS]
        await store.async_set_item(SIDEBAR_KEY, sidebar or None)


async def async_sync_quietly(
    hass: HomeAssistant,
    entry: ConfigEntry,
    *,
    only: str | None = None,
    known: list[str] | None = None,
) -> None:
    """Sync the sidebar entries; a failure never stops setup or a command."""
    if (viewers := hass.data.get(DATA_VIEWERS)) is None:
        return
    try:
        await viewers.async_sync(entry, only=only, known=known)
    except Exception:
        _LOGGER.warning("Could not sync the sidebar entries", exc_info=True)


def without_users(entry: ConfigEntry, gone: Iterable[str]) -> list[str] | None:
    """``hidden_users`` without ``gone``, or None when nothing changes."""
    gone = set(gone)
    stored = entry.options.get(CONF_HIDDEN_USERS)
    if not isinstance(stored, list) or not any(uid in gone for uid in stored):
        return None
    return [uid for uid in stored if uid not in gone]
