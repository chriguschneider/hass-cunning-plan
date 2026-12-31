# ADR-0003: Event types and calendars are config subentries

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Types must be shared between calendars (every person's calendar knows
"sleep"), and both types and calendars must be manageable in the UI without
YAML. Automations refer to types and fields, so renaming one must not break
them.

## Decision

- One config entry. It has two kinds of subentries: `event_type` and
  `calendar`.
- **`event_type`** data: `key`, `name`, `icon`, `color` (`#rrggbb`),
  `auto_done` (bool, ADR-0004) and `fields`, a list of
  `{key, name, kind, options}` with `kind` one of `text`, `choice`,
  `person`, `area`. `options` is only used by `choice`.
- **`calendar`** data: `name`, `types` (list of type keys, empty means all)
  and `default_type` (optional). An event created in Home Assistant's own
  dialog gets `default_type` with empty fields.
- Keys are slugs generated from the name when the type or field is created.
  They are unique (types per entry, fields per type), shown in the UI, and
  never change when the name changes. A field's key travels through the
  reconfigure form.
- Stored values: `person` and `area` fields hold the entity id or area id,
  `choice` holds the option text, `text` any string.
- Deleting a type or field leaves events untouched. An event whose type or
  field no longer exists shows the raw key.
- A calendar entity's `unique_id` is its subentry id.

## Consequences

- A type is defined once and used by every calendar.
- Values are validated when they are written through our actions, never when
  reading: old events stay readable after a type changed.
- Changing a key, or its meaning, breaks users' automations and needs a new
  ADR.

## Amendment 2026-12-31 (#73)

An event type has one more optional value, `daily_routine` (bool, default
false): events of this type repeat nearly every day, such as school or
getting up. The card sums them up in the month and in the list (ADR-0009);
nothing else changes for them. A type stored without the value counts as
false, no migration. Decided by: owner.

## Amendment 2027-01-01 (#83)

An event type has one more optional value, `presence` (`away` or `home`):
where the person is during such an event. Every single event can override it
with the optional key `presence` in its metadata (`away`, `home` or `none`,
which says nothing although the type does); a new key is compatible
(ADR-0002). Without its own value an event follows its type. What applies is
worked out when reading and never copied into the event, so changing a type
changes all events that follow it. The integration only states the presence:
it never compares it with a person, checks it or acts on it. A type or event
stored without the value says nothing, no migration. Decided by: owner.
