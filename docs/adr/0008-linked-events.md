# ADR-0008: Events can be linked; a foreign calendar leads the time

- **Status:** Accepted
- **Date:** 2026-12-31

## Context

A household keeps some appointments in a calendar we do not own, usually
Google. The same appointment is then in a typed calendar as well, because
automations need its type, fields and progress, often under another title.
Changed in one place, the two drift apart. Two people can also have the same
appointment in two typed calendars.

Home Assistant can create and delete Google events but not change them, and
it cannot store anything of ours in them (`docs/upstream.md`).

## Decision

- **The link is stored in our event**, in `X-CUNNING-PLAN`, as one of two new
  optional keys (`v` stays 1, older versions keep unknown keys):
  - `source`: `{"calendar", "uid", "recurrence_id", "missing"}`, the event of
    a **foreign** calendar that leads. `calendar` is the entity registry id,
    so a renamed entity keeps the link; the entity id only where there is no
    registry entry. Without `recurrence_id` the whole series is linked.
  - `group`: an id shared by linked events of **typed** calendars.
- Two actions: `cunning_plan.link_event` and `cunning_plan.unlink_event`. An
  unlinked event keeps its last times.
- **Who leads what.** Start, end and location of a `source` link come from
  the foreign event. Title, description, type, fields, progress and the
  record stay ours. We never write to a foreign calendar.
- **Following.** The integration reads the foreign calendar entity inside
  Home Assistant (`async_get_events`), for the next 60 days, at start, when
  the entity changes, and every 15 minutes. This is no network access of
  ours (ADR-0002): Home Assistant already has the calendar.
- **Only `planned` occurrences follow.** What is recorded never moves
  (ADR-0004).
- **Pairing a series.** An occurrence follows the foreign occurrence of the
  same `uid` on its local day; what is left over on both sides is paired by
  the nearest start, at most three days apart. Foreign `recurrence_id`s are
  compared, never parsed. Occurrences are not added to our series.
- **The foreign event is gone.** An occurrence missing in two successful
  reads at least 15 minutes apart becomes `skipped`, with a reason naming the
  calendar and `missing: true`. If it returns, it is `planned` again. Nothing
  is ever deleted.
- **The foreign calendar cannot be read** (unavailable, removed, an error, or
  an answer without any event at all): nothing changes, the last known times
  stay.
- New times for an event with a `source` are refused with an error that names
  the calendar; type, fields and progress can be changed as before.

## Consequences

- Triggers and automations see the followed times, because they are stored.
- Moving a linked appointment happens in the foreign calendar.
- This is not a sync: nothing is imported by itself and nothing is written
  back. Diagnostics may count links, never show their content.

## Amendment 2027-01-01 (#106)

- "We never write to a foreign calendar" now means the integration itself:
  the follower, the actions and the links. A person can create, delete and,
  where the calendar supports it, change foreign events from the card and the
  page (ADR-0011). A link still follows in one direction only.
- `X-CUNNING-PLAN` gets a third optional key, `not_same`: a list of
  `{"calendar", "uid"}` of events that somebody said are not the same as
  ours (ADR-0011).

## Amendment 2027-01-02 (#235)

- **Before an occurrence counts as gone** the foreign calendar is read once
  more, from one year back to two years ahead: one read per foreign calendar
  and run, and only when a `planned` occurrence has no partner in the 60 days.
  Found there, it is followed as usual, however far it moved. If this read
  fails, nothing counts as gone in that run.
- **An occurrence skipped as gone** is looked for in the same wide window at
  most once a day, also after its own day is over, and is `planned` again
  when it is found. Our occurrences of that window that are not to change
  still take part in the pairing, so a neighbour of a series is never taken
  for the one that is gone.
- The 15-minute read stays at 60 days.

Decided by: owner.
