# ADR-0006: One bundled card shows the timeline and edits events

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

The built-in event dialog rejects unknown fields, so typed events need their
own form. The same place should show plan and actual side by side.

## Decision

- One custom card, `custom:typed-calendar-card`, bundled with the
  integration as a plain ES module without a build step or npm runtime
  dependency.
- **Reading:** Home Assistant's own `GET /api/calendars/<entity_id>`, which
  already returns our extra attributes. **Writing:** the actions of ADR-0004.
  Type and calendar definitions come from one read-only websocket command,
  `typed_calendar/config`.
- The card uses the elements Home Assistant already ships (`ha-card`,
  `ha-form`, `ha-icon`, `ha-dialog`) and theme variables, and works on a
  360 px wide phone and in dark mode.
- Texts come from the card itself in English and German and follow the
  user's Home Assistant language; dates and times follow the user's locale.
- User text is written with `textContent`, never as HTML.

## Consequences

- No separate download and no version mismatch between card and integration.
- The card cannot be used without the integration.
