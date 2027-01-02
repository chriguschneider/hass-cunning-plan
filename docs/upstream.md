# Upstream facts

Measured facts about every external system this repo talks to: endpoints,
file formats, units, update cadence, limits, quirks. Agents read this file
before they touch anything that depends on an upstream, and every lookup
table or constant in the code cites a line here, a URL or a fixture.

Write what you **measured**, with the date and how (command, file), not what
a documentation page promises. When the upstream changes, add a dated entry
instead of rewriting history.

There is no external service. The upstreams are Home Assistant core and the
`ical` library.

## Home Assistant calendar component

- **Measured:** 2026-12-26 with a throwaway integration under
  `pytest-homeassistant-custom-component` 0.13.375 (Home Assistant
  2026.10.4), and by reading the source of 2026.10.4 and 2026.12.3
- **Extra attributes on a `CalendarEvent` subclass:**
  - `GET /api/calendars/<entity_id>` returns them, nested mappings included.
    It uses `dataclasses.asdict` with `api_event_dict_factory`.
  - `trigger.calendar_event` carries them in the built-in calendar trigger,
    which calls `event.as_dict()`. The default `as_dict()` uses
    `event_dict_factory`, which turns every value into `str`, so a mapping
    arrives as text unless `as_dict()` is overridden.
  - `calendar.get_events` drops them: it filters by `LIST_EVENT_FIELDS`
    (`start`, `end`, `summary`, `description`, `location`, `status`).
- **Creating and editing in the UI:** the websocket commands
  `calendar/event/create` and `calendar/event/update` accept `dtstart`,
  `dtend`, `summary`, `description`, `location` and `rrule` only. Unknown
  keys are rejected by the schema.
- **Trigger refresh:** `UPDATE_INTERVAL` in `calendar/trigger.py` is 15
  minutes.
- **Trigger platform:** `calendar/trigger.py` and `calendar/triggers.yaml`
  are the model for triggers with a target and options
  (`async_get_triggers`, class `Trigger` from
  `homeassistant.helpers.trigger`). In 2026.12 that helper is a package.
- **Code moved in 2026.12:** `CalendarEvent` and `CalendarEntity` live in
  `calendar/entity.py`. Import them from `homeassistant.components.calendar`,
  which works in both versions.
- **Subentries:** `ConfigSubentryFlow` and
  `ConfigFlow.async_get_supported_subentry_types`. A list of structured rows
  in a form is an `ObjectSelector` with `fields`, `multiple: true` and
  `label_field` (`helpers/selector.py`, 2026.10.4). It rejects keys that are
  not listed in `fields`. No core config flow uses it this way, so there is
  no example to copy; the bundled frontend contains the matching editor, but
  how it behaves inside a subentry form was measured below.
- **Object selector in a subentry form (measured):** 2026-12-27, live
  Home Assistant 2026.10.4, German UI. An `ObjectSelector` list works in a
  subentry form: add, edit, delete and submit with an empty optional key.
  Row labels and helper texts are translated through `translation_key`
  (`<translation_key>.fields.<name>.name`). A nested `SelectSelector` is
  **not** localized: `ha-selector-object` opens the row in `dialog-form`,
  whose `ha-form` gets `computeLabel` and `computeHelper` but no
  `localizeValue`, so its `translation_key` is never resolved and the raw
  values show. Option `label`s are shown as given, so the flow reads them
  from its own translations (`async_get_translations`) and sets them
  explicitly.

## Foreign calendars in Home Assistant

- **Measured:** 2026-12-31, live Home Assistant 2026.12.4 with a Google
  calendar (`GET /api/calendars/<entity_id>`, read only), and by reading the
  source of 2026.10.4 (`google/calendar.py`, `caldav/`, `calendar/__init__.py`)
- **Every Google event has a `uid`** (`ical_uuid`). All occurrences of a
  series share it. An occurrence also has a `recurrence_id`, Google's own
  event id of that occurrence (`<id>_20270104T090000Z`, or
  `<id>_R20270104T090000_20270111T090000Z` after a split). It is not a date;
  compare it, do not parse it. A single event has `recurrence_id` null.
- **Google can create and delete, not update**: `GoogleCalendarEntity` has
  `CREATE_EVENT | DELETE_EVENT` and no `async_update_event`.
  `async_create_event` returns nothing, so a new event's `uid` is unknown
  until it is read back. CalDAV has `CREATE_EVENT` only and passes the `uid`.
- **Errors:** a calendar that cannot be read raises `HomeAssistantError` in
  `async_get_events`; the REST view turns it into status 500.
- **Person:** the state of a `person` entity has `entity_picture`, a relative
  URL (`/api/image/serve/<id>/512x512`), or none.
- **Subentry flows need an administrator:**
  `POST /api/config/config_entries/subentries/flow` (handler
  `[entry_id, subentry_type]`) and its `/<flow_id>` are `@require_admin`.
  Adding a subentry reloads our config entry, so all our calendars are
  unavailable for a moment.

## The status of a foreign event

- **Read in the source, not measured:** Home Assistant 2026.12.4, frontend
  20261125.7 (2027-01-02).
- `CalendarEventStatus` is `confirmed` or `tentative`
  (`homeassistant/components/calendar/const.py`). No status means none was
  reported.
- `GET /api/calendars/<entity_id>`, which the card reads, returns `status` with
  each event.
- Google sets it from the event's status (`google/calendar.py`,
  `_get_calendar_event`), Local Calendar from `STATUS` of the file. It is the
  status of the **event**, not the user's own "Maybe" to an invitation.
- The standard calendar draws only `tentative`, with diagonal stripes
  (`ha-full-calendar.ts`, `.tentative`), and writes "Tentative" in the opened
  event. Our card does not use stripes (hatched means *unknown* in the shared
  design) but a dotted line and the word "Provisional" (ADR-0010).

## Panels and forms in the frontend

- **Measured:** 2027-01-01, live Home Assistant 2026.12.4 with frontend
  20261125.7, in Chrome as an administrator, with a throwaway integration that
  registers a custom panel. Points marked *read* come from the source of these
  versions and were not tried out.
- **`ha-form` needs no dashboard.** The app itself loads the "more info"
  dialog in the background after its first render (*read:*
  `state/more-info-mixin.ts`, the same in 20260930.2 of 2026.10.0), and that
  brings `ha-form`, `ha-selector`, `ha-entity-picker`, `ha-icon-picker`,
  `ha-dialog`, `ha-switch` and `ha-input`. With the page opened directly and
  every other custom card left out, `ha-form` was defined 80 to 120 ms after
  the start and the panel was created at about 300 ms. This order is not
  promised, so wait with `customElements.whenDefined('ha-form')`.
  `loadCardHelpers` was defined as well.
- A form with text, icon, entity, color, select, date and time and boolean
  selectors rendered completely; each `ha-selector-*` loads on first use,
  within 50 ms here.
- **Address:** `/cunning_plan` and `/cunning_plan/today` answer with the app
  while our files under `/cunning_plan/frontend` are still served. The page
  gets `route` as `{"prefix": "/cunning_plan", "path": "/today"}`; a change of
  the path sets `route` again on the same element.
- **Changing the address from the page** (*read:* `src/common/navigate.ts`
  of the frontend): Home Assistant's own links call `history.pushState`
  (`replaceState` with `replace`) and then fire `location-changed` on
  `window` with `{ replace }`; the app answers by setting `route` again. The
  page's tabs do the same (#111). `hass.themes.darkMode` says whether the
  dark theme is shown (*read:* `src/types.ts`, `Themes`).
- **When the page is created** (*read:* `load-custom-panel.ts` and
  `load_resource.ts`, frontend 20261125.7): Home Assistant loads the page's
  module with a script element and creates the page on its `load` event, which
  does not wait for an `await` at the top of the module. So the module defines
  its element at once and the element loads what it needs itself (#159).
- **Registering at run time** shows the menu item in open browsers at once.
  Registering an address twice raises `ValueError` ("Overwriting panel"),
  unless `update=True`. `panel_custom.async_register_panel` has no `update`.
- **What an open page does when its panel changes:**

  | On the server | Open page |
  |---|---|
  | removed and added again in one go, no `await` between them, nothing changed | stays, same element, `panel` is set again |
  | `update=True`, nothing changed | stays, same element |
  | `update=True` with another title, `config` or module URL | same address, but built anew, what was typed is lost |
  | removed, added again a moment later (two commands in a row, or 300 ms) | goes to the user's default dashboard at once and **does not come back** |
  | removed | goes to the default dashboard, menu item gone |

  The frontend compares the whole panel, title and icon included, and builds
  the page anew on any difference (*read:* `partial-panel-resolver.ts`,
  `_updateRoutes`, frontend 20261125.7; *measured* with a new title on
  2027-01-01, Home Assistant 2026.12.4: a new element four times out of four).
- **Colors inside a page:** the frontend works out `--rgb-primary-color`,
  `--mdc-theme-primary`, `--ha-color-*-primary-*` and `--wa-color-brand-*` on
  the document. An own `--primary-color` on the page does not reach them, and
  `ha-button` takes its colors only from them, so the page sets them itself
  (*read:* `ha-button.ts`, `semantic.globals.ts`; *measured* 2027-01-01,
  frontend 20261125.7).

- **Config entry:** in `async_unload_entry`, `entry.disabled_by` is already set
  when the entry is being disabled and `None` for a reload or a removal. On a
  removal `async_remove_entry` follows.
- **In the background:** after 5 minutes hidden, a custom panel is taken out
  and a new element is created when the page is shown again (*read:*
  `partial-panel-resolver.ts`, `ha-panel-custom.ts`).
- **Safe areas:** Home Assistant puts padding for the edges of the phone around
  a custom panel, at the side of the sidebar only when the sidebar does not
  take it already, unless the panel is registered with
  `handle_safe_area=True`; then the panel uses `--safe-area-inset-*` itself
  (*read:* `ha-panel-custom.ts`, `home-assistant-main.ts`, the same in
  2026.10.0). Ours leaves it to Home Assistant; `design.css` takes top and
  bottom off the height of the page (#159).
- **The standard calendar works at a second address**
  (`async_register_built_in_panel` with `component_name` `calendar`, another
  `frontend_url_path` and `show_in_sidebar=False`): all calendars, the views
  and the "Add event" dialog, without a menu item.
- **Another panel at `/calendar`** (`update=True`): "Show more" in the dialog of
  a calendar entity opens it, `/calendar/today` too. Registering the old values
  again with `update=True` gives back an equal panel, and an open page changes
  to the standard calendar by itself.

## The sidebar of each user

- **Measured:** 2027-01-01, live Home Assistant 2026.12.4 with frontend
  20261125.7, with a user without administrator rights (as stated in #204).
  Points marked *read* come from `ha-sidebar.ts` of frontend 20261125.7 and
  `homeassistant/components/frontend/storage.py` (2026.10.4 and 2026.12.4).
- **No public interface.** The frontend keeps per user `{panelOrder,
  hiddenPanels}` under the key `sidebar` of its user store
  (`async_user_store(hass, user_id)`, file `frontend.user_data_<user_id>`),
  the list that "Edit sidebar" writes. `UserStore.async_set_item` saves at
  once and tells the subscribed browsers.
- Writing `hiddenPanels` there takes the entry out of that user's open
  browser at once; it stays gone after a reload and a restart, order and other
  hidden pages stay. Taking it out of the list brings it back at once.
- *read:* while the server has no `hiddenPanels` for a user, their browser
  uses `sidebarHiddenPanels` from its `localStorage`. An empty list `[]` on
  the server still covers the browser's list.
- *read:* a panel that is the user's default page stays in the sidebar
  whatever the list says.
- With "Replace the standard calendar" the entry at `/calendar` is the one in
  the sidebar; its list entry is `calendar`, which is also the standard
  calendar's, so only `cunning_plan` may ever be written.

## Changing events through the websocket commands

- **Measured:** 2027-01-01, live Home Assistant 2026.12.4, with a temporary
  **Local Calendar**:
  - `calendar/event/create` and `calendar/event/delete` answered within 15 ms,
    for a single event, a series, one occurrence and `THISANDFUTURE`.
    `calendar/event/subscribe` sent the new list within 10 ms of the answer.
  - The first message after subscribing is the current list. Every message is
    the **whole list** of the period, not the change.
  - **A message also comes without any change**: once a minute for a Local
    Calendar, because every poll writes the state.
  - Deleting an unknown `uid` is refused with code `failed` and a text.
- **`calendar/event/update`** (read: `calendar/__init__.py`, Home Assistant
  2026.12): `entity_id`, `uid`, optional `recurrence_id` and
  `recurrence_range`, and `event` (the whole event, as for create). It needs
  the user's control right and `supported_features` bit 4
  (`UPDATE_EVENT`), else it answers `not_supported`. Not tried out on a live
  system.
- **Google: read in the source, not measured.** There was no Google account on
  the test system, and nothing was written to a real calendar. Source of
  2026.12.4 (`google/calendar.py`, `google/coordinator.py`,
  `calendar/entity.py`) and gcal_sync 9.2.2:
  - **Our own change:** creating and deleting send the request to Google, then
    read the changes back (`coordinator.async_refresh()`), and only then
    answer. The state is written in that refresh, and the subscription sends
    the list at most about 1 second later (`EVENT_LISTENER_DEBOUNCE_COOLDOWN`).
    This assumes that Google's list of changes already has the event.
  - **A change made elsewhere** arrives with the next poll, after up to 15
    minutes (`MIN_TIME_BETWEEN_UPDATES`). The subscription does not make that
    faster, it only reports it.
  - **Deleting:** `uid` alone deletes the event or the whole series. With
    `recurrence_id` (Google's id of the occurrence) one occurrence is
    cancelled; with `THISANDFUTURE` the series gets an `UNTIL` before it, and
    from the first occurrence on it is the whole series.
  - **Errors:** a refusal by Google while creating comes back as `failed` with
    Google's text. While deleting it is not caught and comes back as
    `unknown_error`, "Unknown error". An event that is not in the local copy
    is `failed` with a text.
  - A calendar the account may only read, or a Google connection with read-only
    access, has `supported_features` 0.

## Home Assistant local_calendar

- **Read:** 2026-12-26, source of 2026.12.3
- **File:** `.storage/local_calendar.<storage_key>.ics`; `storage_key` is in
  the config entry's data, next to `calendar_name`.
- **Times:** written as floating local times. `_parse_event` converts an
  aware datetime to local time and drops the time zone, also for `UNTIL` in
  a recurrence rule, because `recurrence_id` does not handle time zones
  (home-assistant/core#87759).

## ical library

- **Measured:** 2026-12-26 with ical 14.3.1
- An unknown `X-` property survives reading and writing the file. The value
  comes back unchanged with quotes, commas, semicolons, backslashes, emoji
  and lines over 75 characters. Names are lower case after parsing
  (`x-cunning-plan`).
- `EventStore.edit` with an `Event` that sets no `extras` keeps the existing
  ones, for a whole series and for one occurrence
  (`recurrence_id`). Editing one occurrence creates an override that carries
  its own copy.
- `EventStore.edit` with `extras` set **replaces the whole list**, dropping
  other `X-` properties.
- **`CREATED`** (measured 2027-01-01 with ical 14.3.1, `EventStore`): `add`
  sets `CREATED` to the `DTSTAMP` of that moment, `SEQUENCE:0`. Every `edit`
  sets `CREATED` to the **previous `DTSTAMP`** and raises `SEQUENCE`, so it is
  the real creation only after the first change (`SEQUENCE:1`); after the
  second it is the time of the first change. Editing one occurrence of a
  series writes an override with `CREATED` = the series' `DTSTAMP` (not its
  own creation), `SEQUENCE:1` and no `RRULE`; the series itself stays at
  `SEQUENCE:0`. Import copies the file, so `CREATED` stays as it was. An
  event without `CREATED` reads as `None`. The integration gives `created`
  (UTC) only for `SEQUENCE` 0 or 1 and not for an override, else `null`.
- **Size:** a file with 3000 events (627 KB) writes in 0.06 s and parses in
  0.21 s on a desktop PC. Too slow for the event loop on small hardware, so
  both run in the executor.
- **Measured 2026-12-26 with ical 15.0.0** (`tests/test_calendar.py`,
  time zone `Europe/Zurich`): a single event with floating times keeps both
  local times across a clock change (22:00 to 07:00 stays 22:00 to 07:00).
  In a recurring series every occurrence keeps its local **start**, but its
  end is start plus the duration in absolute time: a nightly 22:00 to 07:00
  series ends at 08:00 local on the night the clock moves forward. Core's
  `local_calendar` behaves the same, since it uses the same timeline.
- `EventStore.edit` with an `Event` that sets only `extras` (no `dtstart`)
  changes nothing else, also for one occurrence of a series.
- Core pins an exact version (`ical==14.3.1` in 2026.12.3, `ical==14.3.0` in
  2026.10.4).
- **Measured 2026-12-30, ical 14.3.1, 14.4.0, 15.0.0 and 16.0.0**
  (`pytest -q` with each pinned in `requirements_test.txt`, and the source of
  `ical/store.py`). Home Assistant 2026.12.4 ships 14.3.1 (core's
  `local_calendar/manifest.json`); core's `dev` branch pins 14.4.0. The
  earlier entries above were measured with a newer version than users run
  and do not hold for 14.x:
  - **Editing one occurrence without times moves it.** In 14.3.1 and 14.4.0
    `_prepare_update` realigns `DTSTART`/`DTEND` to the recurrence id only
    for `Range.THIS_AND_FUTURE`. For `Range.NONE` the new override is a copy
    of the series, so an `Event` with only `extras`, summary, description or
    location lands on the series' first start. An occurrence that already is
    its own component (`RECURRENCE-ID`) has no `RRULE`, is not forked and
    keeps its times. 15.0.0 and 16.0.0 build the override from the
    occurrence itself. The integration therefore passes the occurrence's
    start and end on every such edit (`_occurrence_times` in `calendar.py`).
  - **A cut-off file parses to an empty calendar.** With 14.3.1,
    `BEGIN:VCALENDAR` + `BEGIN:VEVENT` without the matching `END` lines
    returns zero events instead of raising `CalendarParseError`. The store
    and the importer check that every component is closed before parsing.
  - Before this fix the suite had 4 failures with 14.3.1, 3 with 14.4.0 and
    none with 15.0.0 and 16.0.0 (#28). After it, 235 tests pass with all
    four versions.
  - 16.0.0 also changes "this and future": it truncates the series with
    `UNTIL` and forks a copy with a new uid linked by `RELATED-TO`, instead
    of keeping the uid. Not relied on here.
- **Measured 2026-12-31, ical 14.3.1 only** (a script on a daily
  `COUNT=9` series 21:00 to 07:00 with one override on the third day, and
  `tests/test_series.py`; 14.4.0, 15.0.0 and 16.0.0 could not be installed
  in that run). How `EventStore` treats a series edit when one occurrence has
  its own component (`RECURRENCE-ID`, no `RRULE`):
  - **An edit without `recurrence_id` matches every component of the uid**,
    the overrides too, and each match deletes all of them before it inserts
    its copy. With one override only that override survives: after a title
    change the file holds a single event with the override's times, and the
    series is gone.
  - **A new `RRULE` for the whole series is refused** ("Can't update single
    instance with rrule"): `_apply_edit` checks a differing rule whenever the
    range is `NONE`, also without `recurrence_id`.
  - **"This and future" anchored on an override** matches only that override
    (exact `RECURRENCE-ID`) and changes it alone, while the series is cut off
    with `UNTIL` before it: every later night disappears.
  - **"This and future" with a new start** keeps `COUNT` minus the
    occurrences before the *new* start, not before the anchor: moving the
    start later loses the last night. Its `DTEND` is the new start plus the
    old duration; a given end is dropped.
  - **"This and future" delete** only removes the override of the named
    occurrence; later overrides stay as orphans that the timeline still
    shows.
  - **"All" after a "this and future" split** (two components with the same
    uid, the second with `RECURRENCE-ID` and `RRULE`) keeps only the split-off
    part's nights; the earlier ones disappear. Not handled here yet.
  - The integration therefore takes the overrides out before every series
    edit and decides itself what becomes of them, sets a new whole-series
    `RRULE`, the `COUNT` and the end of a split-off part itself, and deletes
    the overrides of a "this and future" delete (`series.py`, ADR-0004
    amendment of 2026-12-31). It picks the series component the store
    created by comparing the components before and after, so a fork with a
    new uid (16.0.0) works the same way.
- **Measured 2026-12-31, ical 14.3.1** (#51; the tests in
  `tests/test_series.py` that record through the actions, and the source of
  `ical/store.py` and `ical/recur_adapter.py`). The entry above missed what a
  file the integration wrote itself looks like:
  - **`EventStore.edit` of one occurrence adds an `EXDATE`** for it to the
    series, next to the new override: `_apply_edit` calls `delete` with the
    recurrence id, which appends the `EXDATE`. Taking the overrides out
    before a series edit therefore left the day excluded: "this and future"
    anchored on it failed with "No existing item with uid/recurrence_id",
    and a planned occurrence moved on its own lost its day instead of
    following the new series.
  - **The timeline hides an occurrence by its override alone**:
    `merge_and_expand_items` drops every instance whose recurrence id an
    override of the same uid carries, `EXDATE` or not. A component with
    `RECURRENCE-ID` *and* `RRULE` (a split-off part) is expanded like a
    series; its own recurrence id hides nothing.
  - "This and future" from the **last** occurrence of a `COUNT` series with
    a later time counts down to 0 in the store, before a fix-up afterwards
    could correct it.
  - The integration no longer calls `EventStore.edit` for a series edit at
    all: `series.py` splits, moves and merges the components itself and
    sets `COUNT`, `UNTIL`, `DTEND` and `EXDATE`, so the result does not
    depend on the library version. A split-off part keeps the uid and gets
    `RECURRENCE-ID` and `RRULE`, as 14.x writes it; "all" after such a split
    is handled now (ADR-0004 amendment of 2026-12-31). Single occurrences
    and deletes still go through the store.
- **Measured 2026-12-31, ical 14.3.1** (#55; `tests/test_series_random.py`
  against the model in `tests/series_model.py`, the reproductions in
  `tests/test_series.py`, and the source of `ical/store.py`). What going
  through the store for single occurrences and deletes still lost:
  - **`_match_item` matches a split-off part and an override alike.** A
    part split off by "this and future" carries `RECURRENCE-ID` *and*
    `RRULE`, so its id equals that of the override of its first day. An edit
    of that day matched both; the store rebuilt the override from the part
    and the record was gone.
  - **"This and future" delete matches only the override** when the named
    day has one (an `EXDATE` next to an override): the part was not cut, and
    the later days stayed.
  - The component without `RECURRENCE-ID` is the *first* part of a split
    series, not the one that holds a later occurrence; reading type, fields
    and length from it gave a single change the wrong ones.
  - A move by days keeps the `RRULE` as it is: a `BYDAY` rule kept the old
    weekday, and only `DTSTART` moved.
  - `EXDATE` values that are no occurrence of the new rule were dropped
    (also by `_prune_invalid_exdates` in the store), so a day deleted before
    came back when the series moved back.
  - From 15.0.0 the length ical computes for an event (`computed_duration`)
    is elapsed time over a clock change (entry of 2026-12-26 above); taken
    as the length of a split-off part, every later night got an hour
    shorter. The suite runs on 14.3.1, so `tests/test_series.py` patches it
    to elapsed time to reproduce that; 15.0.0 itself could not be installed
    in that run.
  - The integration now calls `EventStore` only to add events and to change
    events without a series. `series.py` edits and deletes single
    occurrences of a series as well, and computes every length on the wall
    clock, also the end of each shown occurrence of a series.

## Test harness

- **Measured:** 2026-12-26
- Home Assistant 2026.10 and later need Python 3.14. On 3.13 pip silently
  installs a much older Home Assistant.
- The newest `pytest-homeassistant-custom-component` (0.13.375) ships
  2026.10.4 and does not import with 2026.12.3. Differences to newer
  releases are checked on a live system before a release.
- Without `package_constraints.txt` of the same release, pip installs a
  newer `habluetooth` and every `hass` test fails.
- `freezegun` active during an `aiohttp` request breaks the access log.
  Make the request first, or patch the clock the code under test uses.
