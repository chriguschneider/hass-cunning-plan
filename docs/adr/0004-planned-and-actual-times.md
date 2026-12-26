# ADR-0004: One event holds the plan and what happened

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

The calendar is meant to be a timeline: what is planned ahead, what really
happened behind. Overwriting the plan loses it; a second event for the
actual times clutters the calendar and has to be matched up again.

## Decision

An event has a `progress`: `planned` (default), `running`, `done` or
`skipped`.

| Step | `start` / `end` | `planned.start` / `planned.end` | `progress` |
|---|---|---|---|
| Created | the plan | not stored | `planned` |
| `start_event` | `start` = actual start, `end` still the plan | the plan, stored once | `running` |
| `finish_event` | both actual | unchanged | `done` |
| `skip_event` | unchanged | not stored | `skipped`, with an optional `reason` |

- `start` and `end` are always what the calendar shows: the plan ahead, the
  truth behind.
- If the actual start is at or after the planned end, `end` moves to the
  actual start plus the planned duration. A finished event lasts at least
  one minute.
- `start_event` and `finish_event` accept an optional `time` in the past.
- **Finding the event.** With `uid` (and `recurrence_id`) exactly that event
  is used. Otherwise the calendar, the type and the given `fields` select
  candidates: `start_event` takes the `planned` event whose planned start is
  closest to now within `tolerance` (default 3 hours), or whose planned time
  covers now; `finish_event` takes the most recently started `running` one;
  `skip_event` searches like `start_event`.
- **Nothing planned.** `start_event` creates a new event with
  `progress: running` and no `planned` block; its provisional end is one
  hour later. `finish_event` and `skip_event` raise
  `ServiceValidationError`.
- Repeated calls are harmless: starting a running event changes nothing.
- For a series, only the one occurrence is changed.
- **`auto_done`** on a type is for things nobody reports, such as school: a
  `planned` event of that type reads as `done` once it is over. This is
  computed when reading and never written. Without `auto_done` it stays
  `planned`, which the card shows as "not recorded".

Actions: `create_event`, `get_events`, `update_event`, `delete_event`,
`start_event`, `finish_event`, `skip_event`, all under `typed_calendar.`
and targeting a calendar entity.

## Consequences

- Plan and actual can be compared per event, forever.
- A `running` event that is never finished stays `running` past its end;
  the card marks it.
- High-frequency data (lights, motion) does not belong here. It stays in
  Home Assistant's history.
