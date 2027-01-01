# Architecture Decision Records

Short, dated records of decisions that shape this repo. They exist so a
later change (human or AI) does not silently undo a deliberate call.

## When to write one

Write an ADR when a change:

- adds a **new upstream endpoint, dataset, host or runtime dependency**,
- changes a **budget** (request cadence, traffic, bundle size, ...),
- adds a **platform**, a **public config/option key** or a public API,
- adds or moves a **quality gate** (a CI job, a lint rule, a coverage
  floor),
- introduces a **new architectural pattern** or breaks a module boundary,
- **deviates from an existing accepted ADR**.

Skip it for bug fixes that keep the contract, refactors inside a module,
added test coverage, and prose/style tweaks.

## How

1. Copy [`template.md`](template.md) to `NNNN-short-slug.md` (next free
   number).
2. Fill in Context, Decision, Consequences. Keep it to a screen.
3. Land it in the same PR as the code it describes, and add it to the
   index below.

## Changing an accepted ADR

Do not rewrite it. Append a section and keep the original text:

```
## Amendment YYYY-MM-DD (#issue)

What changed and why. Decided by: <owner | ADR-NNNN>.
```

A decision that reverses the ADR gets a new ADR, and the old one's status
becomes `Superseded by ADR-NNNN`.

## Index

- [0001 — Quality gates, release process and agent automation from repo-standard](0001-quality-gates-and-agent-automation.md)
- [0002 — Own local calendars, stored as iCalendar with one metadata property](0002-own-local-calendars-stored-as-icalendar.md)
- [0003 — Event types and calendars are config subentries](0003-types-and-calendars-as-config-subentries.md)
- [0004 — One event holds the plan and what happened](0004-planned-and-actual-times.md)
- [0005 — Own triggers, filtered by type and field](0005-triggers-by-type-and-field.md)
- [0006 — One bundled card shows the timeline and edits events](0006-one-card-for-timeline-and-editing.md)
- [0007 — The card has month, week, day and list views](0007-card-views.md)
- [0008 — Events can be linked; a foreign calendar leads the time](0008-linked-events.md)
- [0009 — One card for several calendars and people](0009-several-calendars-in-one-card.md)
- [0010 — A calendar page in the sidebar](0010-calendar-page.md)
- [0011 — People can change foreign calendars from the card and the page](0011-foreign-calendars-can-be-changed.md)
