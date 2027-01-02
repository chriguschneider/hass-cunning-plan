# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Release tags carry a `v` prefix (e.g. `v0.1.0`); the release workflow turns
an annotated tag into a GitHub release using the matching section below as
release notes.

## [Unreleased]

## [v0.1.0-beta.3] — 2027-01-02

**Adding events works properly with a keyboard.** You can type a date or time in one go, and one click on Save is always enough. Events linked to another calendar follow more reliably when something moves far away. A small update for everyone who tests the beta: choose *Include pre-releases* to get it.

**What you need to do:** restart Home Assistant after updating, then reload your browser.

### Details

#### Fixed

- In the form for a new event, a date or time can be typed in one go, and one tap on Save is enough after changing a number. *Frontend only (browser reload).*
- A letter typed in a list to pick from no longer opens Home Assistant's assistant. *Frontend only (browser reload).*
- The form for a new event shows the time it saves, also when you tap a second place while it is open. *Frontend only (browser reload).*
- The question before deleting an event of yours is titled "Delete", not "Edit event". *Frontend only (browser reload).*
- Linked events: an event moved far away is followed even when the other calendar has nothing else in the next 60 days, and a dropped first day of a nearly daily series is marked skipped instead of moving back. *Requires restart.*

## [v0.1.0-beta.2] — 2027-01-02

![The calendar page with a week of an invented family of four, their school, sport and sleep side by side, and next to it the tab Today on a phone](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/0.1.0-beta.2.png)

**Your family calendar now has its own page.** See everyone's week, check what is on today, and set things up step by step. Google and other calendars show up too, and repeating events now go monthly or yearly. A beta for curious people with a backup: choose *Include pre-releases* to get it.

**What you need to do:** restart Home Assistant after updating, then reload your browser.

### Details

#### Added

- **A calendar page in the sidebar**, next to Home Assistant's own calendar, with your calendars and your other ones. It can be renamed, hidden from the sidebar or take the place of the standard calendar, which stays reachable and comes back when you switch this off. *Requires restart.*
- **Today**: what is on now and next for each person, tomorrow, two events of one person at the same time, and "Did this happen?" for events of the last 7 days that nobody reported. *Requires restart.*
- **Setup without leaving the page**: event types with their fields, calendars and people, daily routine and links, including deleting. Administrators also get **Step by step**, a guided setup in four steps. *Requires restart.*
- **Who sees the page**: administrators can switch it off for single users, for example a child. Dashboard cards and Home Assistant's own calendar are not affected. *Requires restart.*
- **Search** on the page, from a year back to a year ahead. *Frontend only (browser reload).*
- **Monthly and yearly repeats**, every *n* days, weeks, months or years, ending never, on a date or after a number of times. *Requires restart.*
- **Google and other calendars** show beside yours, on the page and in the card. Where the calendar supports it, you can create, edit and delete events there (Google: create and delete only). Events marked as provisional get a dotted outline. *Requires restart.*
- **Several calendars in one card**, each with a person, color and symbol. The same event shows once, and a panel shows what is next, a small month and a switch per calendar. *Requires restart.*
- **Linked events**: an event of yours can follow one in another calendar and takes over its times and place. The page asks when two events look like the same one. New actions `link_event`, `unlink_event` and `keep_apart`. *Requires restart.*
- **Presence**: a type or a single event can say "away" or "at home", for your automations to read. *Requires restart.*
- **Daily routine** types, such as school or getting up, are summed up in the month and list views. *Requires restart.*
- **A Bubble look** for the card (`look: bubble`). *Frontend only (browser reload).*
- **Some humour** on the page. "I have no sense of humour" in Setup switches it off. *Requires restart.*

#### Changed

- In the card, a planned event is now an outline and fills once it happened. *Frontend only (browser reload).*
- Tapping an event shows it first; you edit it from there. Adding one takes a few taps: who, what, when. *Frontend only (browser reload).*
- The month and list views are easier to read, and tapping a day in the month shows its events instead of jumping to the day view. *Frontend only (browser reload).*

#### Fixed

- On a phone, events at the same time in the week and days views no longer shrink to a single letter: a narrow one shows the symbol of its type and the person. *Frontend only (browser reload).*
- An action with a repeat rule that cannot be read is refused with a clear message instead of an error in the log. *Requires restart.*
- A change cut off by a lost connection now says to check whether it was saved. *Frontend only (browser reload).*

#### Under the hood

- The README is short now; the details are in the new guide, `docs/guide.md`. *No restart or reload needed.*
- New internal commands between the calendar page and Home Assistant for settings and setup. *Requires restart.*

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

[Unreleased]: https://github.com/chriguschneider/hass-cunning-plan/compare/v0.1.0-beta.3...HEAD
[v0.1.0-beta.3]: https://github.com/chriguschneider/hass-cunning-plan/releases/tag/v0.1.0-beta.3
[v0.1.0-beta.2]: https://github.com/chriguschneider/hass-cunning-plan/releases/tag/v0.1.0-beta.2
[v0.1.0-beta.1]: https://github.com/chriguschneider/hass-cunning-plan/releases/tag/v0.1.0-beta.1
