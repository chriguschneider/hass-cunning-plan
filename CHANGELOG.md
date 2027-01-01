# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Release tags carry a `v` prefix (e.g. `v0.1.0`); the release workflow turns
an annotated tag into a GitHub release using the matching section below as
release notes.

## [Unreleased]

### Added

- A calendar page in the sidebar: the item "Calendar" (in each user's language) opens the card on a full page, next to Home Assistant's own calendar, for every user. It shows the Cunning Plan calendars first, then every other calendar that is not hidden, opens on the week (the next days on a phone) and remembers the view per device. **Configure** on the integration page switches it off or gives it another name; both apply at once, and neither a change of the settings nor a changed type takes an open page away; requires restart.
- The calendar page has its own head: the Cunning Plan icon and name and, at the right, **New event**. On a phone Home Assistant's menu button stands before them and New event is a blue + at the lower right, hidden while an event is open. The page is in the blue of the icons, light and dark; cards on dashboards keep Home Assistant's color. It is ready for more tabs (Today, Setup), each with its own address, so Back and bookmarks work; until they come there is no tab bar; frontend only (browser reload).
- The calendar page's settings live on the server, shared by the household: which tab opens first (Calendar or Today) and who may change the settings (administrators, the default, or everyone who may change at least one Cunning Plan calendar). Only administrators may change who may change them. The server checks this on every save; the page does not use the settings yet; requires restart.

- The card has a `look` option, `home-assistant` (default) or `bubble`, so it fits dashboards made of Home Assistant's cards and those made of Bubble Card: no card border, large radius, pills, round icons and a sheet with large upper corners, in every view, the panel, the opened event and the new event. Bubble Card is not required; colors come from the theme. Choose it in the visual editor; frontend only (browser reload).
- Presence: an event type can say where its person is during such an event, away or at home, and a single event can override it with `presence` in `create_event` and `update_event` (`inherit`, `away`, `home` or `none`). `get_events` and triggers show `presence` (what applies) and `presence_override` (what the event stores), so an automation can compare it with a person without a list of type names. Nothing is compared or acted on by the integration; requires restart.
- The card shows presence: the form of an event has the choice "Presence" (as the type, away, at home or nothing), and the opened event shows where the person should be, with "(only this event)" for an own value that differs from the type's; frontend only (browser reload).
- An event type has the switch "Daily routine" for events that repeat nearly every day, such as getting up or school. The card's list sums them up (see below); requires restart.
- A calendar can have a person, a color and an icon, all optional, in the form to add, import or edit it, and the card shows them; requires restart.
- Actions `cunning_plan.link_event` and `cunning_plan.unlink_event` link an event with an event of another calendar, such as Google, or of another typed calendar. An event linked to a foreign calendar refuses new times, in the actions and the calendar panel. `get_events`, the calendar API and triggers show `source` and `group`; requires restart.
- An event linked to a foreign calendar follows it: start, end and location come from the foreign event, read every 15 minutes, when that calendar changes and right after linking. Only planned occurrences move. If the foreign event is gone, ours is skipped with the reason "Removed in" and the calendar's name, and planned again when it returns. While the foreign calendar cannot be read, nothing changes; requires restart.
- The card shows several calendars, also foreign ones such as Google (read-only): `entities` takes `{entity, person, color, icon, name}`, and `color_by` colors by `type` or `calendar` (the default with several calendars). The same event of several calendars is one block when its shown start and end are the same to the minute, with a band per person and their pictures. A card with one calendar looks as before; frontend only (browser reload).
- With several calendars the card has a panel (option `panel`: `auto` or `off`): the event running now or coming next, a small month to jump to a day, and a switch per calendar to hide it in every view. From 900 px card width it stands on the left with "Add event", and beside it one row holds the period's name in large type, previous, Today, next and the views. In a narrower card the first row holds the period's name (a tap opens the panel), previous, Today and next, then the pictures and the next event, then the views in one row of equal widths, and a + floats at the bottom right to add an event. The views are calendar-sheet icons with the number of days in every card, named in words for screen readers. A card with one calendar keeps its toolbar and its "Add event" button; frontend only (browser reload).
- Tapping an event in the card shows it first and edits it only on demand: in the panel beside the calendar, else as a sheet from below. Title, date and time stand in a block painted like the event in the calendar (bands with several people, an outline while planned, filled once it happened). It shows the plan next to what happened when they differ, what all people share once and a row per person with what differs, place and description with tappable links, the links between events and an offer to link an event of another calendar at the same time. A person's row shows one line while closed and, opened, every differing entry in full with its line breaks and links. A skipped person does not move the state of the others into their rows, and a foreign event someone is linked with is not compared: its row says its own title and "Linked with …". A foreign event on its own names its calendar. Edit, start, finish, skip, undo a skip and delete act on everyone or, from a person's row, on that person alone. Events of foreign calendars open too, without actions; frontend only (browser reload).
- The card's list shows one clear row per event: the type's icon on a round badge in the event's color (bands with several people), title, time, the place or else the first field with a value, the state and the pictures. When an event took place at another time than planned, the plan stands beside the actual time in a second color. Events of types with "Daily routine" are one row at the top of their day, with their icons, the first start of each type and how many there are; a tap opens it and shows their rows, another tap closes it. A day with only one such event shows it as a normal row. On a narrow card the place gets its own line and the state words are left out; frontend only (browser reload).
- A new event takes a few taps: tap an empty place in the week, next days or day view to start one at that time (rounded down to the half hour), or use "Add event". Choose who (one or several calendars, each gets the same event, shown as one), what (a tile per event type all of them allow, with its fields) and when (the day, the start in steps of 15 minutes, the length as 30 min, 1 h, 2 h or an end time, preset from the last event of the type). Title, place and description are under "More". An event of a shown foreign calendar, such as Google, can be taken over: its title, times and place are used and each new event is linked with it. It opens in the panel beside the calendar, else as a sheet from below; frontend only (browser reload).
- Action `cunning_plan.keep_apart` remembers that two events, of two calendars, are not the same, so the calendar page will not ask again. It is refused for linked events, `link_event` removes it, and `get_events`, the calendar API and triggers show `not_same` on the event. Nothing is merged or separated by it; requires restart.

- Administrators can create an event type from the card: the tile "New type" among the types of a new event asks for name, icon and color, uses Home Assistant's own flow and then chooses the new type, with the rest of the form kept. If a chosen calendar limits its types, the card says it does not allow the new one and leaves the limit alone. Fields and "counts as done when it is over" stay on the integration page. `cunning_plan/config` gives administrators the `entry_id` for it; requires restart.

### Changed

- The edit form of the card also opens on a calendar page without a dashboard: the card waits for Home Assistant to load its form elements and shows "Loading…" meanwhile. After 10 seconds it says that the form could not be loaded and offers "Try again" instead of an empty dialog; frontend only (browser reload).
- The card's month can be read without opening anything: lines with time and title on the event's color, "+n more", all-day events of several days as one bar per week across their days, and the daily routine as up to three icons with "Daily routine" once per day. A tap on a day no longer opens the day view, it chooses the day: beside the calendar the panel shows all its events and "Add event" for it, otherwise its rows stand below the month; its heading opens the day view. On a narrow card lines and bars are thin bars; frontend only (browser reload).

- In the card, planned is an outline and happened is filled, in every view and also with one calendar: an event is a 2 px border in its color around a faint tint until it runs or was recorded, and filled afterwards. Events nobody reports (foreign calendars, untyped events) are filled once they are over; unreported and skipped events stay outlines. A merged event is filled when every member that is not skipped is filled, and one skipped person shows as a faded picture. Blocks name the state in their label and title. **Cards that showed what lies ahead filled now show it as an outline**; frontend only (browser reload).
- With several calendars the week, next days and day views are readable: the grid is higher (48 px an hour beside the panel, 34 px otherwise) and scrolls inside the card, opening at 06:00 and keeping its place on every redraw, in another view and another period. Day headings and the all-day row stay above it, the axis has a label every 2 hours, blocks show their time below the title (only the start when narrow and no time where even that does not fit, behind the title in a one-line block), titles wrap only between words, short events are one line of text high instead of a colored line, and pictures stand stacked at the lower right without covering the title, with "+n" for those that have no room. Beside the panel the list may be 720 px high. A card with one calendar or `panel: off` looks as before; frontend only (browser reload).
- In the week and next days views an all-day event over several days, such as school holidays, is one bar across its days instead of one entry per day, with the pictures and the title at its start and an arrow where it goes on before or after the days shown; frontend only (browser reload).
- Small painting faults of the card with several calendars are fixed: in the Bubble look today stays readable in the panel's small month and a chosen type tile or offer has the primary color; the panel's event is an outline until it is reported, and a reported one goes first when several run; a calendar without a person is a filled circle in its color, and all pictures have a thin ring in their calendar's color; the chosen day's rows leave out the state icon of planned and happened events so titles are cut less; the hour axis reads `03` instead of "03 Uhr" in 24 hour formats; in the opened event a linked foreign calendar's row no longer sticks out and a time range never breaks inside; frontend only (browser reload).

## [v0.1.0-beta.1] — 2026-12-31

![A week of an invented calendar with sleep, school, vacuum and training next to the list view, where a night planned 21:00 to 07:00 also shows it really was 21:25 to 07:10](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/0.1.0-week-and-list.png)

**Calendars that know what an event is.** Give your events a type such as Sleep, School or Vacuum, with your own fields, and let automations react to that instead of reading titles. The plan stays, and next to it stands what really happened.

*Baldrick's cunning plans usually involved a turnip. This one has tests.*

**What you need to do:** this is the first beta, for people who like to try things and have a backup. In the Marketplace (HACS before Home Assistant 2026.11) add this repository, choose *Include pre-releases* in its ⋮ menu and download it. Then restart Home Assistant and add the integration.

### Details

#### Added

- **Typed calendars.** Each one is a normal Home Assistant calendar in its own local file. Types, fields and progress survive moving and renaming in the calendar panel, also for single days of a series.
- **Event types without YAML.** Name, icon, color, "counts as done when it is over" and fields of the kinds text, choice, person or area. Keys stay the same when you rename things, so automations keep working.
- **Plan and reality.** An event is planned, running, done or skipped. Changing a series later does not touch the days that are already recorded.
- **Seven actions** to create, find, change, delete, start, finish and skip events, by id or by type and field values.
- **Three triggers**: event started, event ended (both with an offset) and progress changed, for one type and, if you like, certain field values.
- **A card** with month, week, next days, day and list view. Create, edit, start, finish and skip events in it. English and German, from phone to wall tablet.
- **Import** from a Local Calendar, which is only read and stays as it is.
- **Two example blueprints**: a switch that is on while an event runs, and recording an event from a switch.
- **Guide** in the README and in German in `docs/de/anleitung.md`.

#### Good to know

- Needs Home Assistant 2026.10 or newer.
- Home Assistant's own event dialog does not show the fields; the card does.
- There is no sync with Google or CalDAV.

[Unreleased]: https://github.com/chriguschneider/hass-cunning-plan/compare/v0.1.0-beta.1...HEAD
[v0.1.0-beta.1]: https://github.com/chriguschneider/hass-cunning-plan/releases/tag/v0.1.0-beta.1
