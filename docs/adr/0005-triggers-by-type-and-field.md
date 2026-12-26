# ADR-0005: Own triggers, filtered by type and field

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Core's calendar triggers fire for every event of a calendar, so automations
filter on the title. They also re-read the calendar only every 15 minutes
(`docs/upstream.md`), so an event that is started or finished early would be
noticed late.

## Decision

Three triggers, defined in `trigger.py` and `triggers.yaml`, each targeting
calendar entities of this integration:

- `typed_calendar.event_started` and `typed_calendar.event_ended`, with
  optional `event_type`, `fields` and `offset`
- `typed_calendar.progress_changed`, with optional `event_type`, `fields`
  and `to`

Rules:

- The moment of an edge is **the earlier of the planned and the actual
  time**. An event started 20 minutes late fires at its planned start and
  not again. An event finished early fires when it is finished and not again
  at its planned end. This is a function of the stored event, so no
  bookkeeping of fired triggers is needed.
- `skipped` events never fire `event_started` or `event_ended`.
- All-day events fire at local midnight.
- Edges that pass while Home Assistant is down are not replayed.
- The next edge is recomputed as soon as an event changes, and at least
  every 15 minutes.
- `trigger.calendar_event` holds the full `TypedCalendarEvent.as_dict()`;
  `progress_changed` adds `trigger.from_progress` and `trigger.to_progress`.

Core's own calendar triggers keep working on our entities and see the same
fields.

## Consequences

- An automation can end sleep at the planned time and report the actual time
  back with `finish_event` without triggering itself again.
- Trigger names and option names are public API: renaming one breaks users.
