# ADR-0007: The card has month, week, days, day and list views

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

ADR-0006 made the card a timeline grouped by day. Planning a week (sleep,
school, mowing) is easier on a time grid, and Home Assistant 2026.12's own
calendar card offers month, day and a 7-day list, but no week grid on
dashboards (#32). The card is often used in pop-ups about 320 px wide.

## Decision

- `custom:cunning-plan-card` offers five views: `month`, `week`, `days`,
  `day` and `list`. Two new public options choose them: `views` (which, in which
  order; default all five) and `default_view` (default `list`, or the first
  of `views` without it). An unknown view, an empty `views` or a
  `default_view` outside `views` is a config error.
- `list` is the timeline of ADR-0006, unchanged; `days_back` and
  `days_ahead` apply to it only.
- `days` (amendment, #33) is the time grid for `days_count` days, a public
  option from 2 to 7 (default 3; anything else is a config error), starting
  at the anchor, not at the first weekday. Around today the first column is
  today and moves on at midnight; previous and next move by `days_count`.
  Switching to `days` starts at today if the period shown before contains
  it, else at that period's first day (a month's 1st). Its toolbar button
  shows the number, with "3 days" as `aria-label` and `title`.
- Week, days and day are a time grid with one hour axis 0 to 24 and no scrolling
  inside the card. Positions are **wall-clock minutes** of the day, so on a
  day with a clock change an event sits at the time printed on it. A timed
  event is drawn in every day it touches; an end at exactly 00:00 draws
  nothing in the next day. All-day events sit in a row above the grid.
- The month is whole weeks; a timed event is listed on the day it starts.
- The first weekday follows `hass.locale.first_weekday`; `language` uses
  the locale's own first day (`Intl.Locale` week info), else Monday.
- The card asks `GET /api/calendars/<entity_id>` for exactly the shown
  days, as before; no new endpoint. View and shown day live in the card
  element only; they are not stored.
- Text on a type's color is black or white by WCAG 2.1 relative luminance;
  progress is marked by an icon and a border style, not by color alone.
- Still no build step and no runtime dependency (ADR-0006). Layout is pure
  helpers in the card module, tested in Node.

## Consequences

- One card covers looking back, planning ahead and editing; no second card
  is needed for a week grid.
- The card file grows; the layout helpers stay pure so vitest covers them.
- A future view (e.g. a year) is a new value of `views` and needs an
  amendment here.
- Out of scope, and not implied by this decision: drag and drop, creating
  an event by dragging, a print view.

## Amendment 2026-12-31 (#73)

For every card, also with one calendar:

- **Month:** a tap on a day chooses that day instead of opening the day view.
  Everything on the chosen day stands in the panel when it is at the side
  (ADR-0009), else in a list below the month. The heading of that list opens
  the day view if `views` has it. Without a choice today is the chosen day.
- An event over several days is one bar across them, not a line per day.
- **List and month** sum up the events of types with `daily_routine`
  (ADR-0003): one row per day that opens in the list, one small line in the
  month.

Decided by: owner.

## Amendment 2027-01-01 (#95)

For a card **with a panel** (ADR-0009; `panel: auto` in effect) the time
grid of week, days and day is higher and scrolls inside the card, as the
design pictures in `docs/images/design/` show that the owner approved on
2026-12-31:

- An hour is 48 px when the panel stands at the side, 34 px otherwise; the
  grid still covers 0 to 24 h, of which 720 px (side) or 480 px are
  visible. Day headings and the all-day row stay in place above it.
- It opens at 06:00 and then keeps its position on every redraw and on a
  change of view or period. The position lives in the card element only.
- The axis has a label every 2 hours. A block shows its time, and its
  smallest height is one line of text (18 px), still growing only into free
  space. Pictures never cover the text.
- Beside the panel the list may be as high as the grid (720 px).

Without a panel (one calendar, `panel: off`) nothing changes: the whole day
in 480 px, no scrolling inside the card.

Decided by: owner.

## Amendment 2027-01-01 (#106)

"View and shown day live in the card element only; they are not stored"
holds for a card in a dashboard. On the calendar page (ADR-0010) the last
view is remembered in the browser, per device. The shown day is not: the page
opens around today. Decided by: owner.
