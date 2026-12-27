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
  (`x-typed-calendar`).
- `EventStore.edit` with an `Event` that sets no `extras` keeps the existing
  ones, for a whole series and for one occurrence
  (`recurrence_id`). Editing one occurrence creates an override that carries
  its own copy.
- `EventStore.edit` with `extras` set **replaces the whole list**, dropping
  other `X-` properties.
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
