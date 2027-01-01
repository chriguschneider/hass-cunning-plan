# ADR-0011: People can change foreign calendars from the card and the page

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

ADR-0008 and ADR-0009 treat foreign calendars, such as Google, as read-only.
On a page that stands beside the standard calendar (ADR-0010), and may take
its place, that is the largest gap: most appointments of a household are in
such a calendar. Home Assistant already has commands for it, checks the
user's rights in them, and each entity says what it supports. Google can
create and delete, but not change (`docs/upstream.md`).

## Decision

- **Create, delete, change.** Events of a foreign calendar can be created
  and deleted, and changed where the entity supports it
  (`supported_features`), always through Home Assistant's own commands
  `calendar/event/create`, `calendar/event/delete` and
  `calendar/event/update`. A Google event is never changed by deleting and
  creating it again: it would lose guests and links.
- **Nothing of ours is written into them**: no type, no field, no progress,
  no marker. Another integration's files are never written.
- **Always a person's tap.** The integration itself, its actions and the
  follower still never write to a foreign calendar. A link (ADR-0008) still
  follows in one direction only.
- **"Not the same event" is remembered in our event**, in a new optional key
  `not_same` of `X-CUNNING-PLAN` (`v` stays 1): a list of
  `{"calendar", "uid"}`, with `calendar` as in `source` (ADR-0008). It only
  says "do not ask again"; nothing is merged or separated by it.

## Consequences

- What can be done differs per calendar. The card offers only what the entity
  supports and says so where something is missing.
- Creating returns no `uid`, so a new foreign event is not linked by itself.
- Deleting a foreign event that one of ours follows makes ours `skipped`, as
  ADR-0008 already says for an event that is gone. The card says it before.
- Amends ADR-0008 and ADR-0009.
