# ADR-0009: One card for several calendars and people

- **Status:** Accepted
- **Date:** 2026-12-31

## Context

With several calendars in one card the same school morning appears once per
person, side by side, and the week becomes unreadable. The card also opens a
form at once, although most taps only want to look. Pictures of the target:
[wide](../images/design/wide.png), [event open](../images/design/event-open.png),
[phone](../images/design/phone.png),
[new event](../images/design/new-event.png).

## Decision

- **Person, color, icon.** A typed calendar has an optional person, color and
  icon (config subentry, ADR-0003). `entities` of the card also takes
  `{entity, person, color, icon, name}`; this is how a foreign calendar gets
  them, and it wins over the calendar's own. Name and picture come from the
  `person` entity. Without a person the icon is shown (default `mdi:home`).
- **Foreign calendars** may be listed in `entities`. They are read-only.
- **`color_by`**: `type` or `calendar`. Default `type` with one calendar,
  `calendar` with several, so existing cards look the same.
- **One event, one block**, in every view. Events merge when they are linked
  (ADR-0008), or when title (case and outer spaces ignored) and planned times
  are equal. A typed event with a `source` always absorbs its foreign copy.
  Otherwise a member whose shown times are 5 minutes or more away gets its
  own block, because one block cannot show two times.
- A merged block has one diagonal band per person and their pictures. A
  foreign calendar without a person adds its icon but no band. Type stays
  visible as the icon.
- Same time but another title is never merged by itself. The opened event
  offers to link them.
- **Day view** with several calendars: a column per calendar; a merged event
  spans neighbouring columns.
- **Planned and actual**: one shape per event, at the actual times if there
  are any, else at the planned ones. The difference is shown only in the
  opened event. How a block tells which of the two it shows is decided
  separately.
- **Panel.** `panel`: `auto` or `off`; default `auto` with several calendars,
  `off` with one. From 900 px card width it stands left of the calendar
  (today, next event, small month, people to switch on and off, add), below
  that it is a row above it that opens. The width of the card decides, not
  the screen.
- **An event opens as a view, not as a form**: in the panel when it stands at
  the side, else as a sheet from below. Edit, skip and link start there, for
  everyone or for one person.
- **New event**: tapping an empty place presets day and time; who, what and
  when are chosen by buttons.
- **A new type** from the card uses Home Assistant's own subentry flow, which
  needs an administrator. Others do not see the button.
- **`look`**: `home-assistant` (default) or `bubble`, a style in the manner of
  Bubble Card made of our own CSS. Bubble Card is not needed.

## Consequences

- New public options: `entities` objects, `color_by`, `panel`, `look`.
- Merging, columns and layout are pure helpers, tested in Node (ADR-0007).
- People switched off and panel state live in the card element, not stored.
- Still no build step and no runtime dependency (ADR-0006).

## Amendment 2026-12-31 (#73)

Pictures: [month](../images/design/month.png),
[month on a phone](../images/design/month-phone.png),
[day](../images/design/day.png), [list](../images/design/list.png),
[opened event](../images/design/event-details.png).

- **Merging needs the same shown time.** This replaces "5 minutes or more
  away". Events that are linked, or have the same title, are one block only
  if the start and end shown for them are the same to the minute: actual
  times where there are any, else planned ones. Otherwise they stand apart.
  - A skipped event and a foreign event have no actual times. They are
    compared by the planned times, so neither separates a block.
  - A typed event with a `source` still always absorbs its foreign copy.
  - Different fields, description or place never separate.
- **Day view:** no column per calendar. This replaces the "Day view" point.
  The day is drawn like one day of the week, only wider: one common area,
  overlapping events side by side, with the pictures. Columns get too narrow
  with several people.
- **Planned is an outline, happened is filled.** An event is drawn as an
  outline until it takes place and filled from then on, in every view and in
  cards with one calendar too. One shape per event, no second one for the
  plan.
- **Month:** lines with time and title in the colors of the people, below
  them the daily routine as one small line (ADR-0007). In a narrow card thin
  bars. The panel shows the chosen day with all its events, those of the
  daily routine too; a tap on one shows the event, back leads to the day and
  from there to today.
- **List:** one row per event with the round icon in the colors of the
  people, time, place or first field, and the pictures. A planned time that
  differs from the actual one stands beside it in another color.
- **Opened event:** what all share stands once on top. Below it one row per
  person with only what differs; it opens and has its own Edit. What is empty
  is left out. The reason of a skipped event stands at the very top. Place and
  description are shown; `http` and `https` addresses in them are links,
  built as elements and never as HTML.

Decided by: owner.

## Amendment 2027-01-01 (#106)

- **Foreign calendars** are no longer read-only. What a person can do with
  them depends on the rights and on what the entity supports (ADR-0011).
- **A new type** is saved with our own websocket command instead of Home
  Assistant's subentry flow. The button is shown to whoever may change the
  settings (ADR-0010), by default still only administrators.
- "People switched off and panel state live in the card element, not stored"
  holds for a card in a dashboard. On the calendar page the calendars switched
  off are remembered in the browser, per device (ADR-0010).
- **Person, color, icon, name** of a foreign calendar can also come from the
  server. The card's own `entities` still win.

Decided by: owner.
