# ADR-0010: A calendar page in the sidebar

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

The card shows several calendars at once (ADR-0009), but only inside a
dashboard, and its settings are spread over Home Assistant's subentry
dialogs, which need an administrator, and the YAML of each card. A household
wants one place for the calendar, for today and for the settings (#105).

Pictures of the target: Calendar
([wide](../images/design/page-calendar.png),
[phone](../images/design/page-calendar-phone.png)), Today
([wide](../images/design/page-today.png),
[phone](../images/design/page-today-phone.png)), Settings
([wide](../images/design/page-settings.png),
[phone](../images/design/page-settings-phone.png)). How Home Assistant treats
panels is measured in [`docs/upstream.md`](../upstream.md).

## Decision

- **A page of its own** at `/cunning_plan`, registered with `panel_custom`,
  next to Home Assistant's calendar. It shows the card, it does not replace
  it. Plain ES modules without a build step or runtime dependency, as the
  card (ADR-0006). It is there after the installation; the options dialog of
  the integration can switch it off.
- **The name of the menu item is "Calendar"**, in the language of the user
  (the frontend's own panel name `calendar`). It can be renamed in the
  options of the integration (`sidebar_title`; empty means "Calendar"), and a
  new name updates the registered panel in place, without removing it. An open
  page keeps its address, but the frontend builds it anew. It is told apart
  from the standard calendar by its own symbol (#139). The head of the page
  keeps "Cunning Plan". Decided by: owner (#110).
- **The panel stays registered while the entry reloads.** Any moment without
  it throws an open page back to the user's default dashboard. It is removed
  only when switched off, disabled or removed. Nothing that changes in use
  goes into the panel's `config`, because a changed `config` builds the page
  anew.
- **Three tabs:** Calendar, Today, Settings; at the top on a wide page, at
  the bottom on a narrow one. Whether Calendar or Today opens first is a
  setting, default Calendar.
- **The view icons are those of the card:** a calendar sheet with 1, 3, 7 or
  31, and with lines for the list (#102).
- **Who may change the settings** is a setting: `admin` (default) or
  `everyone`. `everyone` means every user who may control at least one
  calendar of this integration. The server checks it in every command that
  writes; hiding the tab is only convenience. Only administrators may change
  this one setting.
- **Own websocket commands** save types, calendars and settings, because
  Home Assistant's subentry flow needs an administrator. They use the same
  validation as the dialogs. Types and calendars stay config subentries
  (ADR-0003). Page settings and the looks of foreign calendars are in the
  options of the config entry.
- **Where a setting lives.** On the server, shared by the household: first
  tab, who may change settings, order and looks of the calendars. In the
  browser, per device: the last view and the calendars switched off.
- **Replacing the standard calendar** comes last, as an option, off by
  default. Only the page at `/calendar` is replaced. The calendar component,
  its entities and its dialogs are not touched, and the standard page stays
  reachable at a second address. Switching it off puts the original panel
  back.

## Not decided yet

- ~~Repeating events monthly or yearly.~~ Decided 2027-01-02, see the
  amendment below (#224).
- ~~A search.~~ Decided 2027-01-02, see the amendment below (#225).

Each of them needs a decision by the owner before it is built.

## Consequences

- New public options: `sidebar`, `sidebar_title`, `first_tab`, `settings_access`, `calendars`
  and, with the last step, `replace_calendar`.
- Until the replacement is switched on, the sidebar has two calendars. A user
  can hide the standard one for himself.
- With `everyone`, a user who is not an administrator can change types and
  calendars. Deleting them stays on the integration page, for administrators.
- Home Assistant does not promise that the panel functions stay as they are.
  Only replacing needs more than `panel_custom`.
- Amends ADR-0002 (replacing), ADR-0007 and ADR-0009 (what is stored, new
  type).

## Amendment 2027-01-01 (#105)

The page follows the design that all of the owner's Home Assistant extensions
share:
[`docs/design.md` in repo-standard](https://github.com/chriguschneider/repo-standard/blob/master/docs/design.md).
It holds the measures, colors and states; where this record and the design
differ, ask the owner. The pictures above show the page as amended. Decided
by: owner.

- **Head:** the color icon (34 px), the name "Cunning Plan", the tabs and at
  the right at most one main button, "New event". On a narrow page: Home
  Assistant's menu button (`ha-menu-button`), the icon and the name, on every
  tab. The card in page mode has no menu button of its own.
- **Color:** the page sets `--primary-color` to the blue of the icons
  (`#44739E`) on its own root, through variables a theme can override, and
  the embedded card takes it over. A card on a dashboard keeps Home
  Assistant's primary color.
- **Tabs:** Calendar, Today, **Setup** (`Kalender`, `Heute`, `Einrichten`),
  Setup with `mdi:cog` and last. Each has an address (`/cunning_plan/today`),
  they are a `tablist` with arrow keys, Home and End, and on a narrow page a
  bar at the bottom with the 54 px main button above it. Which of Calendar
  and Today opens first stays a setting.
- **Today, from top to bottom:** the status field (one sentence and a short
  second line), "Needs you" with "Did this happen?" (only when there is
  something), what is on now and next, then tomorrow. An empty tab has the
  color icon, one sentence and one button.
- **Symbol in the sidebar:** `mdi:calendar-check` until an own icon set is
  proven on a test instance. Then `docs/icons/sidebar/cunning-plan.svg` of
  repo-standard, always the same and without a number.
- **The look comes from one file** (#159): `frontend/cunning-plan-design.js`
  is an unchanged copy of `docs/home-assistant-design/design.css` of
  repo-standard with the commit it comes from. It is replaced as a whole,
  never edited; what only this page needs stands in the modules of the page.
- **Width** (#159): Calendar and the head above it use the whole width, the
  other tabs stand in the middle with at most 1240 px, and the head with them.

## Amendment 2027-01-01: the own symbol in the sidebar (#139)

The symbol of the amendment above is switched on, done the same way as Lares
(chriguschneider/hass-lares PR 44). Decided by: owner (#139).

- **An icon set of its own**, `window.customIcons['cunning_plan']`, in
  `frontend/cunning-plan-icons.js`; `sidebar_icon` is
  `cunning_plan:cunning_plan`. One path, no `secondaryPath`, the default
  viewBox; the path is `docs/icons/sidebar/cunning-plan.svg` of repo-standard,
  compared with a fixture by `tests/icons.test.js`.
- **The second module on every page.** The sidebar is drawn on every page of
  the frontend before any panel module loads, so the set comes with
  `frontend.add_extra_js_url`, like the card. It only defines the set and
  imports nothing; the page itself still loads only when it is opened.
- **Comes and goes with the panel**, not with the entry: added just before
  the panel and kept over a reload, as the panel is; removed when the panel
  is removed (option off, entry disabled or removed) and never added when
  another panel has the address.
- **When it comes too late**, the entry is drawn empty already and Home
  Assistant does not ask again. Right after defining the set, once, the
  module looks for the `ha-icon` of `#sidebar-panel-cunning_plan` through the
  shadow roots of `home-assistant`, `home-assistant-main` and `ha-sidebar`,
  sets a stock symbol, waits for `updateComplete` and sets the name back.
  Every step is optional; no timer, no observer, no other change of the
  sidebar.
- **To be checked on a test instance** (cold start, a slow phone, light and
  dark at 24 px). If the symbol stays empty, this amendment is taken back and
  `mdi:calendar-check` returns.

## Amendment 2027-01-01: off keeps the page at its address (#194)

The two switches of the sidebar move onto the page (#193), so switching the
entry off must not take away the page the administrator stands on. Decided
by: owner's maintainer (#194). This replaces "removed only when switched
off, disabled or removed" above and "option off" in the amendment on the
symbol.

- **"Show in the sidebar" off hides, it does not remove.** The panel stays at
  `/cunning_plan`, registered with `show_in_sidebar=False` or updated in place
  with `update=True`, never removed and added. `/calendar` is the standard
  page again, exactly as it was, and `/cunning-plan-standard` goes. The stored
  "Replace the standard calendar" is kept and takes effect again when the
  entry is switched on.
- **Removed only when the entry is disabled or removed.** The icon set still
  comes and goes with the panel, so it stays while the entry is off.
- **Both switches are for administrators**, also when `settings_access` is
  `everyone`: they change Home Assistant for every user. `cunning_plan/config`
  reads them, `cunning_plan/settings/save` refuses a message with either of
  them from anyone else as a whole, like `settings_access`. They will be on
  the page (#193).
- **No `config_panel_domain`.** "Configure" of the integration keeps opening
  the options dialog, the way back inside Home Assistant.

## Amendment 2027-01-01: the server keeps the setup (#195)

The guided setup on the page (#193) needs a state that is shared by the
household, so one goes on on another device, and a way to create several
calendars and types with one reload. The page does not use them yet. Decided
by: owner's maintainer (#195).

- **Three option keys** of the config entry: `setup_done` (bool), `setup_step`
  (1-5, 5 is the summary) and `setup_left_out` (list of the steps 1-4). A
  missing `setup_done` means done, so existing installations never fall into
  the first start and need no migration; only the config flow writes
  `setup_done: false`, into a new entry. The state is never derived from the
  number of calendars. `cunning_plan/config` reads it as `settings.setup`;
  unknown stored values fall back to the default. The options dialog keeps
  the keys.
- **`cunning_plan/setup/save`** stores them; **`cunning_plan/setup/create`**
  creates calendars and types in one go, with the checks of `calendar/save`
  and `type/save`, skips what is already there (a calendar with the same
  person, or without person with the same name; a type with the same name,
  case-insensitive) and reloads the entry once, only if something was
  created. Both are for administrators, also when `settings_access` is
  `everyone`: the setup decides what the whole household sees. Nothing is
  deleted.

## Amendment 2027-01-01: who sees the page (#204)

A household wants to keep the page from some of its users, for example a
child, while their cards on dashboards stay as they are. Part of #193; the
page itself follows in the next task. Decided by: owner's maintainer (#204).

- **One switch per user**, on the server: the option `hidden_users`, a list of
  the user ids switched **off**. Missing means empty, so new users see the
  page and existing installations do not change. Administrators always see
  it; an administrator in the list still does. The options dialog keeps the
  key. A removed user is dropped from the list at once, one removed while
  Home Assistant was down at the next setup.
- **The lock** covers only the commands of the page. For a switched-off user
  `cunning_plan/settings/save`, `cunning_plan/settings/calendars`,
  `cunning_plan/calendar/save` and `cunning_plan/type/save` with a `key` or
  any field beyond `name`, `icon`, `color` and `allow_in` answer
  `unauthorized`. `cunning_plan/config` still answers with types, calendars,
  foreign calendars and `entry_id` as before, but `settings` is only
  `{page: false, can_edit, can_edit_access: false}` and there is no `order`.
  The card's "New type" keeps working (`may_edit_settings` is unchanged).
  `settings.page` is `true` for everyone else.
- **Not covered:** the `cunning_plan.*` actions, the calendar entities, Home
  Assistant's `calendar/event/*` commands and `GET /api/calendars`. Home
  Assistant's own permissions protect those; this switch does not.
- **New commands:** `cunning_plan/viewers` and `cunning_plan/viewers/save`
  (administrators only; a message is stored whole or not at all, an unknown
  user or an administrator switched off refuses it), and `cunning_plan/entry`
  (every user, about themselves only).
- **The entry in the sidebar is comfort, not protection.** The integration
  takes `/cunning_plan` out of a switched-off user's `hiddenPanels` in the
  frontend's user store (key `sidebar`, the list of "Edit sidebar") and puts
  it back when the switch is on again, the entry disabled or the integration
  removed. Only that address is ever added or removed, never `calendar`;
  order and other hidden pages stay. It is done once per user, remembered in
  a store of its own (`cunning_plan.hidden_entries`), so a user who brings the
  entry back keeps it, and an entry the user hid themselves is never shown by
  us. While the server has no list for a user, it waits for that user's
  browser to send its own (`cunning_plan/entry`, from
  `cunning-plan-icons.js`, which now also reads `hass` and waits a few times
  for it). A failing write is a warning and never stops anything.
- **Not a public interface.** The user store of the frontend
  (`homeassistant/components/frontend/storage.py`) and how `ha-sidebar` reads
  `hiddenPanels` are not promised to stay (docs/upstream.md). After every
  bigger Home Assistant update the sidebar part must be tried again; the lock
  does not depend on it.

## Amendment 2027-01-01: where a switched-off user lands (#205)

The page offers the switch (#204) and decides what a switched-off user gets,
so that they always have a calendar. Decided by: owner's maintainer (#205).

- **Nothing before the answer.** For a user who is not an administrator the
  page builds no content until `cunning_plan/config` has answered with
  `settings`; only the head with the menu button is there. Administrators see
  it at once.
- **At `/calendar`** (the page replaces the standard calendar) a switched-off
  user is sent on to `/cunning-plan-standard` with the same query, replacing
  the history entry, so Back does not loop. Their one calendar entry stays,
  with the name and symbol of the page, which Home Assistant cannot set per
  user.
- **At `/cunning_plan`** they get one box, "This page is not switched on for
  you.", and a button to `/calendar`.
- Nothing of Home Assistant is patched for this, and `calendar` is never
  written into anybody's hidden pages. Cards on dashboards do not change.

## Amendment 2027-01-02: the page deletes types and our own calendars (#218)

Decided by: the owner (2027-01-02). This replaces "Deleting them stays on the
integration page" in *Consequences*.

- **The page deletes** event types and Cunning Plan's own calendars, for
  administrators only, whatever `settings_access` says, after a question. The
  server has two commands, `cunning_plan/type/delete` and
  `cunning_plan/calendar/delete`. Without `confirm: true` they change nothing
  and answer with what the deletion touches (the dry run is locked too); with
  it they delete and the entry reloads once.
- **Events are never touched** (ADR-0002). A deleted type stays in the
  events' metadata; the key leaves every calendar's allowed types and
  default type, except that the only allowed type of a calendar stays, so an
  empty list does not widen the calendar.
- **The `.ics` file of a deleted calendar stays** in `.storage` (ADR-0002: a
  wrong click must not erase history); it goes when the integration is
  removed. A new calendar does not pick it up again.
- **Foreign calendars** are never deleted, only hidden. Deleting on the
  integration page works as before.

## Amendment 2027-01-02: repeating monthly and yearly (#224)

Decided by: the owner (2027-01-02). This ends "Repeating events monthly or
yearly" under *Not decided yet*.

- **The form offers** what Home Assistant's own dialog has: daily, weekly,
  monthly and yearly, every 1 to 99, ending never, on a date or after 1 to
  999 times; for new and existing events, in our calendars and in foreign
  ones, on the page and in the card. Monthly is on the date, on the first to
  fourth weekday (days 1 to 28) or on the last weekday (the last seven days of
  the month), taken from the start day.
- **Rules written**: `FREQ=MONTHLY` and `FREQ=YEARLY` without a `BY` part for
  the date, `FREQ=MONTHLY;BYDAY=3MO` or `-1MO` for a weekday, `INTERVAL` only
  above 1, then `COUNT` or `UNTIL`. Read as showable besides: `BYMONTHDAY`
  equal to the start day (Google writes it). Everything else stays custom:
  shown as text, kept, never rewritten, including an occurrence moved off its
  rule.
- **A save that does not touch the repetition never changes the rule**; a
  foreign calendar gets the stored string back.
- **Taken from this day**: a repetition newly made monthly or yearly, another
  monthly kind, or another number of times applies to "this and future" only.
- **"This and future" with an unchanged count** keeps the total of the split
  part (`series.py`); another count counts from the occurrence on. A foreign
  calendar decides itself.
- **The actions** refuse a rule `ical` cannot read with a translated error.

## Amendment 2027-01-02: a search on the Calendar tab (#225)

Decided by: the owner (2027-01-02). This ends "A search" under *Not decided
yet*.

- **On the page only.** A magnifier (`mdi:magnify`, 44 px) beside the view
  buttons of the card in page mode opens a search field with the results in
  place of the calendar. Cards on dashboards have none. A user switched off for
  the page gets nothing of it.
- **An address of its own**, `/cunning_plan/calendar/search` (below
  `/calendar` when the standard calendar is replaced). The page pushes it with
  a mark in `history.state`; Esc and the way back go back to the entry before
  it, or, opened directly by its address, replace it with the Calendar tab.
  Opening a result pushes the Calendar tab, so Back returns to the search with
  the same text and results.
- **What is searched**: every calendar the page shows, also those switched off
  in the calendar, from one year back to one year ahead of today. From 2
  characters; case, accents and umlauts do not count, `ß` equals `ss`; every
  word must occur in title, place, description, field values (persons and
  areas by their shown name), type name or calendar/person name.
- **Results**: rows of the list view with the date; running and coming
  ascending, then "Past" newest first, 50 per group before "Show all (n)". A
  series (calendar and `uid`) once, its next matching occurrence or else its
  last, with "repeats"; the same event of several calendars once
  (`mergeEvents`). A tap switches its calendar on if it was off and opens it
  on its day.
- **Loaded in the browser, no server command.** One `GET /api/calendars` per
  calendar with the two-year range when the search opens; Home Assistant
  checks the rights there, foreign calendars and our fields included. Typing
  only filters. Back from a result loads again only when a calendar changed
  meanwhile. No index, no new dependency, no build step (ADR-0006); the module
  `frontend/cunning-plan-search.js` is loaded with `besideUrl` when the search
  first opens.

## Amendment 2027-01-02: provisional events of other calendars (#226)

Decided by: the owner (2027-01-02). Facts in `docs/upstream.md` ("The status
of a foreign event").

- **What is read.** `status` of an event of `GET /api/calendars`; only
  `tentative` counts. `confirmed`, a missing and an unknown value change
  nothing. Events of our own calendars do not change.
- **Look.** A dotted 2 px line in the event's color and the surface of an
  outline event, never filled, also once it is over (it is never drawn as
  "happened"); in every view of the card, the opened event and Today. No
  diagonal stripes: hatched means *unknown* in the shared design, and a solid
  outline already means *planned*.
- **Word.** "Provisional" / „Provisorisch“ in the opened event, as a small tag
  in list and Today rows, and in the accessible name of blocks, chips and
  month entries, so the line style never says it alone.
- **Merged events** are provisional as a whole only if every member is.
  Otherwise the event looks as before and, in the opened event, the row of the
  provisional calendar says the word.
- **Read only.** Setting or changing the status, invitations and replies are
  out of scope (ADR-0008, ADR-0011).
