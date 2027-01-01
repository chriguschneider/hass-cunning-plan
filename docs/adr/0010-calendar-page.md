# ADR-0010: A calendar page in the sidebar

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

The card shows several calendars at once (ADR-0009), but only inside a
dashboard, and its settings are spread over Home Assistant's subentry
dialogs, which need an administrator, and the YAML of each card. A household
wants one place for the calendar, for today and for the settings (#105).

Pictures of the target: Calendar
([wide](../images/design/page-calendar.png),
[phone](../images/design/page-calendar-phone.png)), Today
([wide](../images/design/page-today.png),
[phone](../images/design/page-today-phone.png)), Settings
([wide](../images/design/page-settings.png),
[phone](../images/design/page-settings-phone.png)). How Home Assistant treats
panels is measured in [`docs/upstream.md`](../upstream.md).

## Decision

- **A page of its own** at `/cunning_plan`, registered with `panel_custom`,
  next to Home Assistant's calendar. It shows the card, it does not replace
  it. Plain ES modules without a build step or runtime dependency, as the
  card (ADR-0006). It is there after the installation; the options dialog of
  the integration can switch it off.
- **The panel stays registered while the entry reloads.** Any moment without
  it throws an open page back to the user's default dashboard. It is removed
  only when switched off, disabled or removed. Nothing that changes in use
  goes into the panel's `config`, because a changed `config` builds the page
  anew.
- **Three tabs:** Calendar, Today, Settings; at the top on a wide page, at
  the bottom on a narrow one. Whether Calendar or Today opens first is a
  setting, default Calendar.
- **The view icons are those of the card:** a calendar sheet with 1, 3, 7 or
  31, and with lines for the list (#102).
- **Who may change the settings** is a setting: `admin` (default) or
  `everyone`. `everyone` means every user who may control at least one
  calendar of this integration. The server checks it in every command that
  writes; hiding the tab is only convenience. Only administrators may change
  this one setting.
- **Own websocket commands** save types, calendars and settings, because
  Home Assistant's subentry flow needs an administrator. They use the same
  validation as the dialogs. Types and calendars stay config subentries
  (ADR-0003). Page settings and the looks of foreign calendars are in the
  options of the config entry.
- **Where a setting lives.** On the server, shared by the household: first
  tab, who may change settings, order and looks of the calendars. In the
  browser, per device: the last view and the calendars switched off.
- **Replacing the standard calendar** comes last, as an option, off by
  default. Only the page at `/calendar` is replaced. The calendar component,
  its entities and its dialogs are not touched, and the standard page stays
  reachable at a second address. Switching it off puts the original panel
  back.

## Not decided yet

- The name of the menu item. Proposed: "Cunning Plan" next to the standard
  calendar, "Calendar" once it replaces it. The pictures show the proposal.
- Repeating events monthly or yearly.
- A search.

Each of them needs a decision by the owner before it is built.

## Consequences

- New public options: `sidebar`, `first_tab`, `settings_access`, `calendars`
  and, with the last step, `replace_calendar`.
- Until the replacement is switched on, the sidebar has two calendars. A user
  can hide the standard one for himself.
- With `everyone`, a user who is not an administrator can change types and
  calendars. Deleting them stays on the integration page, for administrators.
- Home Assistant does not promise that the panel functions stay as they are.
  Only replacing needs more than `panel_custom`.
- Amends ADR-0002 (replacing), ADR-0007 and ADR-0009 (what is stored, new
  type).
