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
`start_event`, `finish_event`, `skip_event`, all under `cunning_plan.`
and targeting a calendar entity.

## Consequences

- Plan and actual can be compared per event, forever.
- A `running` event that is never finished stays `running` past its end;
  the card marks it.
- High-frequency data (lights, motion) does not belong here. It stays in
  Home Assistant's history.

## Amendment 2026-12-31 (review before v0.1.0)

An edit of a series must not touch what is recorded. An occurrence is
**recorded** when its progress is `running`, `done` or `skipped`.

- **Only single occurrences carry a record.** The metadata of a series, and
  of every part a "this and future" edit splits off, never holds `running`,
  `done`, `skipped`, a `planned` block or a `reason`.
- **An edit without new times or a new repetition** ("all" or "this and
  future") leaves every occurrence that has its own component as it is:
  recorded ones, and planned ones that were moved or edited on their own.
  If the edit is anchored on such an occurrence, the given title,
  description, type and fields also apply to that one; its times and
  progress stay.
- **An edit with new times or a new repetition** creates new occurrences.
  Recorded ones in the edited range become single events of their own: same
  title, times, progress, plan, fields and foreign properties, new uid, no
  recurrence. The series gets an `EXDATE` for its new occurrence on the same
  local day, so the day does not show up twice. Planned occurrences moved on
  their own follow the new series, as in other calendars.
- **An `EXDATE` on the day of an override means "replaced"**, not
  "deleted". An `EXDATE` without an override means the user deleted that
  day, and it stays deleted, also after the series moved.
- **"All" applies to every part of a split series.** Title, description,
  type and fields go to each part; new times move each part to the new time
  of day; a new repetition gives one series from the first day on, and the
  later parts are absorbed.
- **Deleting is different.** Deleting a series, or "this and future", deletes
  the recorded occurrences in that range too: the user asked for it.
- **One place for series** (#55). Every edit and delete of a uid that has a
  series, single occurrences included, is done in `series.py`; ical's
  `EventStore` only adds events and changes events without a series.
  Reading and writing agree on two helpers: *the override of an occurrence*
  (same uid and recurrence id, **no** `RRULE`) and *the part that holds an
  occurrence*. An occurrence without an override takes type, fields, title
  and length from the part that holds it.
- **Deleting one occurrence** removes its override and leaves an `EXDATE`
  in the part. **Deleting "this and future"** ends the part before the
  anchor and removes later parts and every override from the anchor on,
  recorded ones too. Anchored on the first day, the series is gone;
  recorded occurrences detached earlier (own uid) stay.
- **Moving to another weekday.** If an edit moves the anchor (for "all": the
  first occurrence) to another day and the rule is weekly with `BYDAY`, the
  anchor's weekday is replaced by the new one; the other weekdays stay. A
  rule that cannot be adapted this way (for example monthly with `BYDAY` or
  `BYMONTHDAY`) is refused with an error asking for a new repetition;
  nothing changes.
- **Excluded days stay with the series**, also where the new rule has no
  occurrence. A move by days moves the exclusions of the occurrences it
  moves; a new repetition keeps them by date.
- **Length is wall-clock time**: 21:00 to 07:00 stays 21:00 to 07:00 on
  every night and with every `ical` version, also when an occurrence on the
  night of a clock change is started, skipped or renamed.
- The same rules hold for the actions, the card and Home Assistant's own
  calendar panel, and for every `ical` version the manifest allows.
- Setting the progress back to `planned` removes the `planned` block and the
  `reason`: `start` and `end` are the plan again.

Decided by: the review for v0.1.0; the owner approved fixing the data loss, the
rules above are the detail.
