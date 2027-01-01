# ADR-0002: Own local calendars, stored as iCalendar with one metadata property

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Home Assistant's calendar events have a title, times, a description and a
location. Automations therefore recognise an event by its title, and break
when somebody edits it. We want a type, custom fields and a plan/actual
record per event, while the built-in calendar panel and triggers keep
working. Core drops everything it does not know, so an event needs a home
that keeps it. The iCalendar library core uses (`ical`) preserves unknown
`X-` properties; see the measurements in [`docs/upstream.md`](../upstream.md).

## Decision

- The integration provides its own `calendar` entities. It never patches
  core, never replaces a built-in integration, and never writes another
  integration's files.
- Each calendar is one file, `.storage/cunning_plan.<subentry_id>.ics`,
  read and written with `ical`. Writes are atomic (temporary file, then
  replace), happen in the executor and are serialised by a lock per calendar.
- Everything beyond standard iCalendar lives in **one** property,
  `X-CUNNING-PLAN`, holding compact JSON:

  ```json
  {"v": 1, "type": "sleep", "fields": {"person": "person.alex"},
   "progress": "done", "reason": null,
   "planned": {"start": "2027-01-11T21:00:00+01:00", "end": "2027-01-12T07:00:00+01:00"}}
  ```

  Only `v` is required. Unknown keys are kept on write. Invalid JSON or a
  newer `v` makes the event untyped, never an error, and its raw value stays
  in the file until somebody sets a type.
- Changing the metadata carries the event's other `X-` properties over:
  `EventStore.edit` replaces the whole `extras` list.
- `CalendarEvent` is extended by subclassing (`TypedEvent`), adding
  `event_type`, `fields`, `progress`, `planned_start`, `planned_end` and
  `reason`. `as_dict()` is overridden so `fields` reaches triggers as a
  mapping instead of a string.
- `ical` is required as a minimum version without a pin. Core pins its own
  exact version for `local_calendar`; a second pin would fight it.
- Local only: no network, no telemetry. Diagnostics carry counts and
  structure, never event text, names, field values or times.
- Removing a calendar in the UI leaves its file on disk. History is the
  point of this integration, and a wrong click must not erase it. Removing
  the whole integration deletes its files.

## Consequences

- Dragging, renaming or deleting an event in the built-in panel works and
  keeps type and fields, also for one occurrence of a series.
- The built-in event dialog cannot show or edit our fields; the card does
  (ADR-0006).
- `calendar.get_events` returns only core's fields. Our own `get_events`
  action returns everything (ADR-0004).
- A new metadata key is backwards compatible. A changed meaning needs `v: 2`
  and a migration.

## Amendment 2026-12-31 (rename)

The integration was called Typed Calendar (`typed_calendar`) and is renamed to
**Cunning Plan** (`cunning_plan`) before its first release, so no public name
has to be kept and the code carries no migration. The names in the texts of
the ADRs were changed along with it, including the file name and the metadata
property, nothing else in them. The name nods to a line from a British comedy
series: a wink in the name only. No pictures or quotes, and no jokes in
states, errors or logs. Decided by: owner.

## Amendment 2027-01-01 (#106)

"Never replaces a built-in integration" stays true for the calendar
component. Its **page** may be replaced, as an option that is off by default
(ADR-0010): only the panel at `/calendar` changes, the component, its
entities, triggers, actions and dialogs are not touched, the standard page
stays reachable at a second address, and switching the option off puts the
original panel back. Decided by: owner.

## Amendment 2027-01-01 (#178)

For states on the calendar page the amendment above ("no jokes in states") no
longer holds: a short expression may stand beside the plain statement, never
instead of it, as the section "Humour" of the common design in repo-standard
says. The setting `no_humor` (**I have no sense of humour**) takes every
expression away; it is off from the start. Only approved expressions, only on
the page, never in cards on dashboards, buttons, errors, questions, messages or
names and states of entities, and never about a person or what an event is
about. No pictures and no whole quotes stays. Decided by: owner.
