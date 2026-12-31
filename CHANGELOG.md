# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Release tags carry a `v` prefix (e.g. `v0.1.0`); the release workflow turns
an annotated tag into a GitHub release using the matching section below as
release notes.

## [Unreleased]

### Added

- Typed calendars: every calendar you add is a normal Home Assistant
  calendar, stored in its own file. Its events can carry a type, custom
  fields and progress, and keep them when you move, rename or delete events
  in the calendar panel, also for one occurrence of a series. Events created
  in the panel get the calendar's default type. Automations with the built-in
  calendar trigger can read `trigger.calendar_event.fields.<key>`. A calendar
  file that cannot be read leaves only that calendar unavailable and is never
  overwritten. *Requires restart.*
- Event types and calendars are added and edited on the integration page,
  without YAML. An event type has a name, icon, color, "counts as done when
  it is over" and a list of fields (text, choice, person or area). A calendar
  has a name, the event types it allows and a default type. Keys for types
  and fields are generated from the name and stay the same when you rename
  them, so automations keep working. A new calendar appears right away; a
  renamed one keeps its entity and events. *Requires restart.*
- Actions `cunning_plan.create_event`, `get_events`, `update_event` and
  `delete_event` let automations and scripts create, find, change and delete
  typed events. `get_events` returns type, fields, progress and the ids of
  each occurrence, filtered by type, field values or progress, for one or
  several calendars. `update_event` changes only what you give, also for one
  occurrence or "this and future" of a series; fields are merged and a field
  set to `null` is removed. Values are checked against the event type, and
  the error names the field and the allowed values. *Requires restart.*
- Actions `cunning_plan.start_event`, `finish_event` and `skip_event`
  record what really happened, while the plan is kept next to it. An event
  is found by its uid, or by its type and field values: start and skip take
  the planned event starting closest to now (within 3 hours, or a tolerance
  you set) or one that is under way, however long ago it began; finish takes
  the most recently started one. Starting with nothing planned adds a new
  running event that ends an hour later, so "event ended" fires after an hour
  unless it is finished first. Start and finish accept a time in the past, and
  only the one occurrence of a series changes. Each action returns the event
  as it is now. *Requires restart.*
- Triggers "Typed event started", "Typed event ended" and "Typed event
  progress changed" (`cunning_plan.event_started`, `event_ended`,
  `progress_changed`) start automations for events of a type, optionally
  only with certain field values, without looking at the title. Start and
  end fire at the planned time, or right away when an event is started or
  finished early, and never twice; skipped events fire neither. An offset
  moves the moment before (negative) or after it. Progress changed fires
  when an event is started, finished, skipped or its progress is set, with
  `trigger.from_progress` and `trigger.to_progress`, optionally only for
  certain new values. Changes to a calendar are picked up at once.
  *Requires restart.*
- Import an existing Local Calendar: when adding a calendar, choose "Import
  from a Local Calendar", pick a loaded one, then name, allowed types and a
  default type. Every event is copied with its series, skipped dates, moved
  occurrences, description, location and extra properties, and gets the
  default type if you chose one. The result says how many events were
  copied. The Local Calendar is only read and stays as it is. If its file is
  missing or broken, the form shows an error and nothing is created. Without
  any Local Calendar the choice is not offered. *Requires restart.*
- The Cunning Plan card shows a timeline of one or more typed calendars,
  grouped by day, with today marked and scrolled into view. Each event shows
  its time, the type's icon in its color, the title and its fields, with
  persons and areas by name. Progress is shown as text and icon: planned,
  running, running past its end, done, skipped (with the reason) and "not
  recorded" for a planned event that is over. A done event shows the plan
  next to what happened when they differ by 5 minutes or more, e.g.
  `21:25 – 06:50 (planned 21:00 – 07:00)`. Options: calendars, title, days
  back (1) and ahead (7), and which event types to show, all in the visual
  editor. The card updates when a calendar changes, after a reconnect and at
  midnight, and speaks English and German. *Requires restart.*
- Create, change and delete events in the card. "Add event" opens a form;
  tapping an event opens it for editing. Choosing a type shows its fields
  with a fitting input (text, choice, person, area) and keeps the values of
  fields both types have; the calendar's default type is preselected. The
  form has start and end (the end must be after the start), all day, an
  optional title, a description and a repetition: never, daily or weekly on
  chosen days, each with an optional end date. A repetition the form cannot
  show is displayed as text and kept as it is. For a repeating event the
  card asks whether to change or delete only this one, this and the
  following ones, or all. "Start now", "Finish now" and "Skip" (with an
  optional reason) report what happened. Errors from Home Assistant appear
  in the form without losing the input, and deleting asks first. Users who
  may not control a calendar see no buttons. *Requires restart.*
- The card has a month, week, next days, day and list view, switched with buttons
  above the events, with "Previous", "Today" and "Next" and the shown period
  as text. The week and day view are a time grid from 0 to 24 h with each
  event as a block in its type's color: overlapping events side by side, a
  night in both days, all-day events in a row above and a line at the
  current time. The month shows short event lines per day and "+2" for the
  rest; tapping a day opens it in the day view. The week starts on the first
  weekday of your profile, and a new event starts on the shown day. New
  options `views` and `default_view`, also in the visual editor; `days_back`
  and `days_ahead` now apply to the list only. The next days view (`days`)
  is the same time grid for 2 to 7 days starting today, set with
  `days_count` (default 3), so on a Friday it does not show the past week;
  its button shows the number. Fits a 320 px wide card and
  works with the keyboard. *Frontend only (browser reload).*
- A guide in the README and in German (`docs/de/anleitung.md`): setting up
  types, fields and calendars, importing a Local Calendar, the card's
  options, a table of every action with its fields and defaults, every
  trigger with its options, examples for creating and starting an event and
  for a trigger, where the calendar files are and how to back them up, what
  removing a calendar or the integration does, and the limits. Two
  importable blueprints in `examples/`: turn an `input_boolean` on while an
  event of a type and field value runs, and record an event from a switch
  turning on and off. Used together on one switch they do not loop or add a
  second event; with nothing planned, the recorded event lasts an hour, so
  a switch still on after that hour is turned off. Documentation and
  examples only, nothing to restart or reload.

## [v0.0.1] — 2026-12-26

### Added

- Repository scaffold from `repo-standard`: conventions (`AGENTS.md`), ADR
  process, CI, release workflow and opt-in agent automation.

[Unreleased]: https://github.com/chriguschneider/hass-cunning-plan/compare/v0.0.1...HEAD
[v0.0.1]: https://github.com/chriguschneider/hass-cunning-plan/releases/tag/v0.0.1
