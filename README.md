<p align="center">
  <img src="https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/icon.svg" alt="Cunning Plan icon: a calendar sheet that is a sly fox, with ears and a tail" width="120" />
</p>

<h1 align="center">Cunning Plan</h1>

<p align="center"><strong>Home Assistant calendars whose events have a type, custom fields, and both planned and actual times.</strong></p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  <a href="https://hacs.xyz/"><img alt="HACS Custom" src="https://img.shields.io/badge/HACS-Custom-orange.svg" /></a>
  <a href="https://github.com/chriguschneider/hass-cunning-plan/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/chriguschneider/hass-cunning-plan/total" /></a>
  <a href="https://github.com/chriguschneider/hass-cunning-plan/actions/workflows/ci.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/chriguschneider/hass-cunning-plan/ci.yml?branch=master&label=CI" /></a>
  <a href="https://github.com/chriguschneider/hass-cunning-plan/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/chriguschneider/hass-cunning-plan" /></a>
  <a href="https://github.com/chriguschneider/hass-cunning-plan/commits/master"><img alt="Last commit" src="https://img.shields.io/github/last-commit/chriguschneider/hass-cunning-plan" /></a>
  <a href="https://buymeacoffee.com/chriguschneider"><img alt="Buy Me a Coffee" src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00.svg" /></a>
  <a href="#ai-assisted-development"><img alt="AI Assisted" src="https://img.shields.io/badge/AI-assisted-2196F3.svg" /></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=chriguschneider&repository=hass-cunning-plan&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open in HACS" /></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/chriguschneider/hass-cunning-plan/issues">Issues</a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

## What it does

Home Assistant's calendar knows titles and times. If an automation should
react to "school" but not to "holiday", it has to read the title, and
breaks as soon as somebody edits it.

Cunning Plan adds calendars whose events know what they are:

- **Types with fields.** You define types such as *Sleep*, *School* or
  *Mowing*, each with its own fields: a person, a room, a choice, free text.
  The title is just text for you.
- **Plan and reality.** An event is planned, running, done or skipped. When
  something really started and ended is stored next to the plan.
- **Triggers that understand it.** "Sleep starts for Alex" or "mowing ended
  on the front lawn", without templates.
- **A card** that shows the timeline and edits types and fields.

The calendars also appear in Home Assistant's own calendar, where you can
drag and rename events as usual. Everything stays on your system.

![A week in the card, and next to it the list with planned and actual times](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/0.1.0-week-and-list.png)

> **Beta:** everything below works, but few people have used it yet. Have a
> backup, and tell me in the
> [issues](https://github.com/chriguschneider/hass-cunning-plan/issues) what
> goes wrong.

## Installation

Requires Home Assistant 2026.10.0 or newer.

### Marketplace (HACS before Home Assistant 2026.11)

1. Use **Open in HACS** above, or in Settings → Marketplace → ⋮ → *Custom
   repositories* add `https://github.com/chriguschneider/hass-cunning-plan` as
   type *Integration*.
2. There is only a beta so far: first choose *Include pre-releases* in the ⋮
   menu of Cunning Plan (in HACS: *Need a different version?* while
   downloading). Then download it and restart Home Assistant.
3. Settings → Devices & services → **Add integration** → *Cunning Plan*.

### Manual

Copy `custom_components/cunning_plan/` into your Home Assistant
`config/custom_components/` folder and restart.

Deutsche Anleitung: [`docs/de/anleitung.md`](docs/de/anleitung.md).

## Configuration

Everything is set up on the integration page (Settings → Devices & services
→ Cunning Plan), without YAML. There are two kinds of entries, both added
with **Add** next to the integration: event types and calendars.

### Event types

An event type is shared by all calendars. Examples: *Sleep*, *School*,
*Mowing*. It has:

- a **name**, an **icon** and a **color**, shown in the card;
- **Counts as done when it is over**: a planned event of this type reads as
  done once its end has passed, which suits things nobody reports (school);
- **Daily routine**: events of this type repeat nearly every day, such as
  getting up or school. The list of the card sums them up in one row per
  day, the month in one small line;
- **Presence**: where the person is during such an event, *away* or *at
  home*, or not set. Automations can read it; the calendar itself does
  nothing with it. A single event can override it (see
  [Presence](#presence));
- a list of **fields**. Each field has a name and a kind: *text*, *choice*
  (with its options), *person* or *area*.

The type and each field get a **key** generated from the name (`mowing`,
`area`). Automations use the key, and it never changes when you rename
the type or a field.

Example: the type *Mowing* with the fields *Area* (choice: `front_lawn`,
`back_lawn`) and *Note* (text).

### Calendars

A calendar has a name, the event types it allows (none selected means all)
and a default type for events created without one, for example in Home
Assistant's own calendar panel. Each calendar becomes a calendar entity,
such as `calendar.alex`, and shows up in the calendar panel where you can
drag and rename events as usual; type, fields and progress are kept.

A calendar can also have a person (a `person` entity), a color and an icon,
all optional. They are set in the same form, also when importing, and are
passed on to the card; clear a field to remove it.

### Import a Local Calendar

When adding a calendar choose **Import from a Local Calendar**, pick one of
the loaded ones, then give a name, the allowed types and a default type.
Every event is copied with its series, skipped dates, moved occurrences,
description, location and extra properties. The Local Calendar is only read
and stays as it is. Without a Local Calendar the choice is not offered.

### Plan and progress

An event is *planned*, *running*, *done* or *skipped*. What really happened
is stored next to the plan, and the plan is never overwritten: a night
planned 21:00 – 07:00 and recorded 21:25 – 06:50 keeps both.

### The calendar page

After the installation the sidebar has an item **Calendar** (in each user's
language, with Cunning Plan's own symbol, so it is told apart from the
standard one), next to Home Assistant's own calendar. It opens the card on a full page, for every user:
your Cunning Plan calendars first, then every other calendar that is not
hidden, each by name. Another calendar that is unavailable is left out until
it is back. It opens on the week, on a phone on the next days, and remembers
the view and the calendars switched off on each device.

The page has the tabs **Calendar** and **Today**. On a wide screen the head
and the content of Today stand in the middle, at most 1240 px wide; Calendar
uses the whole width. **Today** shows the day of the household at a glance,
from top to bottom:

- **A status field**: "3 more events today" with "Next: Football at 16:00,
  Mia" below it (an event of several people counts once). With nothing more
  to come it says what runs now ("Now: Piano, Alex") or what tomorrow holds
  ("Tomorrow: 5 events", "Tomorrow: nothing planned"). On a day without any
  event besides daily routine it says "No events today"; "Nothing more today"
  is for a day that is over. When a calendar cannot be read, the field is red
  and names it.
- **Needs you**: directly below the status field, at every width, the
  question "Did this happen?" for events that are over and that nobody
  reported: planned, ended in the last 7 days, newest first, of calendars
  you may change (not events of types that count as done by themselves, nor
  untyped, foreign, skipped or running ones, nor types marked daily routine,
  which nobody reports). Each row has the picture, the
  title and "Today, 12:00 – 13:15" (or "Yesterday", or the date). **Took
  place** finishes the event at the shown end and keeps the planned start (an
  all-day event is marked done); **Skipped** skips it without a reason. An
  event of several people is one row and the buttons apply to everyone not
  recorded yet. A tap on the row opens the event in Calendar, where the time
  can be changed. The row goes when Home Assistant has answered; if the call
  fails it stays with the message. On a phone the buttons are two round ones
  at the right, a cross and a check. The number of rows stands beside
  "Needs you" and on the tab Today, also while another tab is open; it counts
  all rows, but only the newest five are shown until you tap "Show all".
  Without any the block is not shown; after you
  answered the last row it stays with "All answered" until you leave the tab.
- **One tile per person**: calendars with the same person share one; a
  calendar without a person gets one only on a day with an event. It shows
  the event on now in the calendar's color, filled once it runs or was
  recorded, else as an outline, with "Since 13:35 · 15 min left" (or the
  planned times) and a bar for the time passed; an all-day event says "Until
  Friday" or "All day". Below it the next event of today. Skipped events are
  never now or next.
- **Tomorrow**: one row per event with time or "All day", the type's icon,
  the title and the pictures; skipped ones are pale and struck through.

On a phone the tiles become one list with the time left as a pill. A tap on
an event opens it in Calendar. Today shows the same calendars as Calendar,
without those switched off on this device, and moves on every minute.

**Search**: the magnifier beside the view buttons of Calendar opens a search
field in place of the calendar (`/cunning_plan/calendar/search`; Back of the
browser, Esc and the arrow close it). It searches every calendar the page
shows, also those switched off, from one year ago to one year ahead, from 2
characters on. Case, accents and umlauts do not matter ("zurich" finds
"Zürich", `ß` is `ss`), and several words must all occur, in title, place,
description, the values of the fields (a person or area by its name), the
name of the type or of the calendar or person. The results look like the list
view with the date: first what runs or comes, then under **Past** the newest
first, 50 of each before **Show all**. A series appears once, with its next
matching occurrence (else its last) and "repeats"; an event of several
calendars once. A tap opens the event on its day (its calendar is switched on
first if it was off), and Back returns to the same results. A calendar that
does not answer gets one line; the others are shown. The search reads the
calendars once when it opens, typing only filters. Cards on dashboards have
no search.

**Provisional events**: an event of another calendar that reports the status
`tentative` is drawn with a **dotted** line in its color and no fill, in every
view of the card and in Today, also once it is over: it is never shown as
"happened". The word **Provisional** stands in the opened event, as a small tag
in list and Today rows, and in the accessible name of blocks, chips and month
entries. An event without a status or with `confirmed` looks as before, and so
do the events of our own calendars. A merged event is provisional as a whole
only if every calendar reports it so; otherwise it looks as before and the
row of the provisional calendar in the opened event says the word. This is the
status of the *event*, as Google or a Local Calendar file sets it, not your own
"Maybe" to an invitation: Home Assistant does not pass that on. Nothing is
written back; the card only shows the status.

While there is **no calendar at all** (ours, others and hidden ones all count),
Calendar and Today show a first page instead of their content, with no "New
event" and no number on a tab: "No calendar yet" and, for an administrator,
the buttons **Step by step** (to the saved step, or the first one) and **Do
it myself** (stores that the setup is done and opens the overview). Someone
who may change settings but is no administrator sees only **Do it myself**,
without saving anything; everyone else reads "An administrator sets this up."
An installation from before this page counts as set up, so with calendars
nobody sees any of it.

**Step by step** is the guided setup for administrators, in four steps with a
summary. At the top of the overview and of the steps a choice **Overview | Step
by step** says where you are, and in the steps "Step 2 of 4". The bare address
`/cunning_plan/setup` opens the saved step while the setup is not done, and the
overview once it is; `/setup/overview` is always the overview. The steps have
the addresses `/setup/steps/1` to `/setup/steps/4` and `/setup/steps/done`, and
the row of steps above shows them: done ones (tap to go back), the current one
and the ones left out. Every step has its main button, **Back** from step 2
and **Leave out**, which only stores that the step was left out. Every step is
saved at once; you can stop at any time and go on later.

1. **People**: one row per person Home Assistant knows, with a ring in a color
   (tap the picture to change it), a note "gets the calendar “Alex”" and a
   switch; a person who has a calendar already is locked on. The last row,
   **One for everybody**, creates a calendar "Family" without a person. The
   button says "Create 3 calendars".
2. **Calendars**: the calendars Home Assistant has already. Switched off only
   hides one on this page; the select says whose it is.
3. **Event types**: School, Sleep, Piano, Football, Swimming, Library and Meal
   as presets with symbol, color, daily routine and presence (Piano has a text
   field "Teacher"). The first four are on; with a type existing already the
   others start off and one of the same name is locked on.
4. **This page**: the name in the sidebar, **Replace the standard
   calendar** and, when there is a user who is not an administrator, **Who
   sees the page?** with the same rows as on its own page (see below). All of
   it only takes effect with **Finish**; Leave out, Back and the row of steps
   send nothing.

The summary, **Cunning Plan is set up**, says what is set for each step and
how many steps were left out ("Calendar, beside the standard calendar, all
but Alex" when somebody is switched off); **Change** or **Catch up** goes to
a step, and **Enter the first event** and **Go to Today** lead on.

The last tab, **Setup**, is there for whoever may change the settings (see
below) and has its own address, `/cunning_plan/setup`. It starts with an
**overview** at every width: the box **Areas**, one row per area with its
icon, name, one gray line of what is set and an arrow, and the box **This
page** with one row per setting. A tap on an area opens it as a page of its own
under the head, with a back arrow and the area's name; Back of the browser
returns to the overview. The addresses are `/setup` and `/setup/overview` for
the overview and `/setup/types`, `/setup/calendars`, `/setup/links`,
`/setup/routine` and `/setup/name` for the pages (the old `/setup/page` shows
the overview). The areas are:

- **Event types**: a list that only leads on, and one page per type, the
  same at every width. Each page has its own address and starts with a back
  arrow to the page above it: `/setup/types` the list, `/setup/types/new`,
  `/setup/types/<key>` one type, `/setup/types/<key>/looks`,
  `/setup/types/<key>/field/new` and `/setup/types/<key>/field/<field key>`.
  An address that names no type or field shows the list.
  - The **list** has one row per type: its icon in white on a round badge in
    its color, its name, below it in gray "Daily routine · Subject · Room ·
    away" (the routine if on, the fields, and away or at home; "No fields"
    when there is nothing) and an arrow. Below the rows **Add event type**.
  - **One type** has, in its first box, a row **Name, symbol and color**
    that leads to those, then **Daily routine** ("Summed up in month and list,
    never asked about in Needs you"), **Done when it is over** ("Nobody has to
    confirm it") and **Presence** (away, says nothing or at home). The box
    **Fields** lists the fields (name and kind, each leading to its page) with
    **Add field**. The box **Allowed in** is there only if calendars limit
    their types: one switch per such calendar (a calendar you may not change
    is shown but disabled). Administrators also get **Delete event type** at
    the end of the page (see below).
  - **Deleting an event type** asks first: the question names the type, one
    sentence says how many events have it and that this cannot be undone, and
    the buttons are **Keep** and **Delete event type**. If the type is the
    only allowed type of a calendar, the question names that calendar: nothing
    can be chosen there until you allow another. Events stay with their title
    and field values, but lose the type's name, symbol, color and rules: the
    card shows the type's key instead of its name, with a question-mark
    symbol and no color, and fields show their keys. Daily routine, presence
    and "done when it is over" no longer apply, so a past planned event of
    such a type reads as not recorded again. A new type with the same name
    gets the same key, and the events belong to it again. Afterwards the list
    says "Deleted".
  - The settings of one type work at once: a tap moves the switch, sends one
    change with only what changed, waits for the reload and says "Saved"; if
    the server refuses, the control goes back and its message is shown.
    Switching a calendar on sends `cunning_plan/type/save`, off
    `cunning_plan/calendar/save`. The last type of a calendar and a
    calendar's default type cannot be taken out.
  - **Name, symbol and color** and **New event type** are forms: the name,
    the symbol picker and the colors, for a new type also Allowed in (all on)
    and the note that fields and the rest are set after saving. Nothing is
    saved before **Save**; a new type then opens its page.
  - A **field** is a form too: its name (a stored field shows "Key for
    automations: teacher"; the key never changes), its kind (text, choice,
    person or area) and, for a choice, its options one per line. A stored
    field also has **Order** (move up or down, saved at once) and **Remove
    field**, which asks first; events keep their values.
  - A form with unsaved changes asks before the back arrow, Cancel, another
    tab or Back of the browser drops it. An error of the server stands at its
    field and the input stays.- **Calendars and people** is a list that leads to one page per calendar, the
  same at every width, each with its own address
  (`/setup/calendars/<entity_id>`). The list is one box: one row per shown
  calendar in its order (the person's picture or the symbol in a ring in the
  calendar's color, the name, in gray "Person: Alex" or "No person, symbol
  only"; for another calendar first what it is and can do, "Google calendar,
  create and delete", read from the entity's platform and supported features;
  an arrow), then "Not shown" with the others, pale, then **Add calendar**.
  Administrators also get **Import a local calendar in Home Assistant**, which
  opens the integration page.
  - The page of **one calendar** has **Name, symbol and color** (for another
    calendar "Name on the page, symbol and color"), **Person** (a list of the
    `person` entities, or none), **Show on the page** and **Order** (move up
    or down, no dragging; not at the ends and not while the calendar is not
    shown; a calendar hidden and shown again returns to its old place). Our own calendars have a box **Event types**: which ones are
    allowed (all, or only certain ones as chips; the last one cannot be
    switched off) and the type that events from Home Assistant's own dialog
    get. For another calendar a note says it is not changed, only how this
    page shows it. Administrators find **Delete calendar** under an own
    calendar, never under a foreign one.
  - **Deleting a calendar** asks first and says how many events disappear
    with it (or that they cannot be counted because the file is unreadable),
    that automations and cards using it stop working, and that this cannot be
    undone here; the buttons are **Keep** and **Delete calendar**. The
    calendar's file stays in `.storage` until the integration is removed and
    is not picked up by a new calendar. Deleting on the integration page
    still works.
  - Each setting works at once: a tap moves the control, sends one change with
    only what changed and says "Saved"; if the server refuses, the control
    goes back and the message is shown. Our own calendar's person and types go
    through `cunning_plan/calendar/save` (the integration reloads, the page
    waits), showing, the order and a foreign calendar's person and looks
    through `cunning_plan/settings/calendars`, without a reload. A calendar you
    may not control is shown with a note and disabled controls.
  - **Name, symbol and color** and **New calendar** (name, person, symbol,
    color) are forms saved only with **Save**; a new calendar then shows the
    list. A form with unsaved changes asks before the back arrow, Cancel,
    another tab or Back of the browser drops it. Deleting a calendar stays on
    the integration page.
- **Linked events** (a page with a small line: "The same event in one of our
  calendars and in another one, looked for in the next 30 days."): reads the next 30 days of all calendars when the overview
  or this page is shown (once for both, not for the other pages) and shows two
  things. Above, when
  there is something to ask, a box in the notice color (orange at 20 %) with
  an exclamation mark beside the heading **Same event?** and one question at a
  time, "1 of 3" when there are several: an event of ours and one of another
  calendar with exactly the same time and another title, neither linked nor
  marked as not the same, both titles in quotes with calendar, day and time.
  **Link them** (`link_event`) links the pair, **Not the same** (`keep_apart`)
  stops asking about it; then the next question follows. A failed call keeps
  the question and says why under the buttons. The rule which events match is
  `linkOffers`, the one of the opened event, and not written a second time; a
  series is asked once, and events of a type with "Daily routine" are not
  asked about. Only calendars you may control are asked about. Below, one row
  per link, a series once and a link between two of our own calendars once:
  the pictures of both calendars overlapping, the title of our event, in gray
  `Same as "Dance class Alex"` (the title in the other calendar), and a chain
  at the right. A tap on the chain asks "Separate them? Our event keeps its
  last times." and then calls `unlink_event`. If the other event is gone the
  row says so. Nothing to show: "No linked events". The opened event in the
  calendar still offers to link a pair marked as not the same: that is the
  way back.
- **Daily routine**: "These repeat nearly every day. Month and list sum them
  up in one line." One row per event type with its icon on a round badge in its
  color, its name and a switch. A switch moves at once and goes back with the
  server's message if it is refused, and "Saved" follows. The integration
  reloads after a change; the tab keeps its content and waits until the
  calendars are back.

The lines of the overview: "6 types, 2 of them daily routine"; "7 calendars
for 4 people, 1 not shown" (parts that are 0 are left out); "2 linked, 2
questions open" or "No linked events" (until the events are read: "Same events
in several calendars"); and the names of the daily routine types, "School and
Sleep", or "None".

**This page** has these rows, in this order; each works at once and is
followed by "Saved" below the box, a refusal by its reason:

- **Show in the sidebar** (switch; with it off a note says the page stays at
  `/cunning_plan` and that the switch is also in Home Assistant).
- **Who sees the page** (administrators only): "Everyone", "All but Alex and
  Sam", "All but 3" or "Administrators only", and an arrow to its own page
  (see [Who sees the page](#who-sees-the-page)).
- **Name in the sidebar**: the name, or "Calendar", and an arrow to a form of
  its own. Nothing is saved before **Save**, which goes back to the overview
  and then saves; an empty name means "Calendar" in each user's language.
  Cancel and the back arrow ask before they drop a changed name.
- **Replace the standard calendar** (switch, only with the sidebar on). The
  page opens under `/calendar`; the standard one stays under
  `/cunning-plan-standard`. Switching this or the sidebar off while the page is
  open at `/calendar` moves it to `/cunning_plan/setup` first.
- **Opens with** Calendar or Today.
- **Who may change the settings**: Admins or Everyone (everyone who may change
  events).
- **More in Home Assistant** (administrators only): the integration page, for
  importing.
- **I have no sense of humour**, always last.

The sidebar, replace and "who" settings can only be changed by an
administrator; for others they are shown but disabled.

The server decides about the rights; if yours is taken away while the tab is
open, the next save says so and the tab goes.

### Who sees the page

An administrator can keep the page from some users, for example a child. The
page **Who sees the page** (`/cunning_plan/setup/who`) has one row per user:
the first letter in the color of their own calendar (gray without one);
administrators with "always" and no switch, as they always see the page;
everybody else with a switch that is saved at once. A user switched off whose
browser has not been open since says "Not in their sidebar yet: that happens
when they next open Home Assistant." The switches also work with "Show in the
sidebar" off.

What the switch does for a user who is switched off:

- The page's entry goes from their sidebar (once; they can bring it back with
  "Edit sidebar", and it comes back when they are switched on again, the
  integration is disabled or removed).
- `/cunning_plan` shows only "This page is not switched on for you." and
  **Open the calendar**. With "Replace the standard calendar" on, their one
  calendar entry stays (with the name and symbol of the page) and `/calendar`
  goes on to the standard calendar at `/cunning-plan-standard`; off, they see
  Home Assistant's Calendar as always.
- The commands of the page that change settings, calendars or types refuse
  them. Until the server has answered, a user who is not an administrator sees
  only the head of the page, never the calendar.

What it does **not** protect: cards on dashboards stay exactly as they are,
and so does what Home Assistant lets this person see and change in the
calendars themselves (the calendar entities, the `cunning_plan.*` actions,
Home Assistant's own calendar and its dialogs).

### Humour

The page adds a short expression behind a few plain statements; the statement
is always there too:

| Where | Expression |
|---|---|
| "3 more events today" | A cunning plan |
| "No events today" | Hakuna Matata |
| "Two events at the same time" | Time-Turner needed |
| The first event still to come that was added today, in its person's tile | Nobody expects the Spanish Inquisition |
| "All answered" in Needs you | A plan that came together |
| Today's summed up daily routine in the list view of Calendar | Groundhog Day |

"At the same time" means at least a minute in common between now and the end of
today; all-day, skipped and done events, daily routine, calendars without a
person and events shown as one do not count. Cards on dashboards, buttons,
errors and entities never have an expression.

Two things of Today are plain statements, with or without humour:

- **Two events of one person at the same time**: the status field says "Two
  events at the same time" (with more than one pair "3 times two events at the
  same time") and below it person, time and titles of the next one, e.g.
  "Mia, 16:30: Football and Piano". It comes after "A calendar cannot be read"
  and before the usual sentence.
- **Added today**: an event still to come that was added to one of the
  integration's calendars today has a small gray "New today" at "Next" in the
  person's tile and in the narrow list. Foreign calendars and events without a
  reliable date (an event changed twice, a single changed occurrence of a
  series, an old file) are never new. `get_events` and the events of the
  calendar page carry this as `created` (UTC), `null` where it is not known.

The last setting under **Page**, **I have no sense of humour** ("Plain words
only."), takes every expression away. It is off from the
start, stored on the server for the whole household and applies at once; other
open browser tabs follow when they are loaded again.

**Configure** on the integration page has three settings for it:

- **Show in the sidebar**: on by default. Off, only the item in the sidebar
  goes: the page stays at `/cunning_plan`, so whoever has it open keeps it.
- **Name in the sidebar**: empty means "Calendar" in each user's language;
  anything else is shown as you type it. The head of the page keeps
  "Cunning Plan".
- **Replace the standard calendar**: off by default. On, the page takes the
  place of Home Assistant's **Calendar** in the sidebar and opens at
  `/calendar`, with the name and symbol above, so "Show more" in the dialog of
  a calendar and every link to `/calendar` (also `/calendar/today`) open it.
  Its own item goes from the sidebar, the address `/cunning_plan` keeps
  working. The standard calendar stays at `/cunning-plan-standard`, without
  an item in the sidebar. Only the page is replaced: calendar entities,
  triggers, actions and Home Assistant's dialogs stay as they are. A user who
  has hidden "Calendar" in their sidebar does not see the page there either;
  they show it again in their profile, where the items of the sidebar are
  ordered and hidden. To get the standard page back, switch this off, switch
  "Show in the sidebar" off, or disable or remove the integration: the
  standard calendar is put back at `/calendar` exactly as it was. While "Show
  in the sidebar" is off this switch is kept but has no effect; switched on
  again, the page replaces the standard calendar again. If Home Assistant has no standard calendar
  page at that moment, a warning is logged and the page stays at
  `/cunning_plan`.

All apply at once, without reloading the calendars. With a new name, and when
the page moves to `/calendar` or back, an open page is built anew, so save an
event you are editing there first. A name an administrator gave the item in
Home Assistant itself (`frontend/update_panel`) wins over this setting.

## The card

Add the card to a dashboard from the card picker ("Cunning Plan"), or in
YAML:

```yaml
type: custom:cunning-plan-card
entities:
  - calendar.alex
  - entity: calendar.family_google
    person: person.sam
    color: "#ff9800"
    icon: mdi:google
    name: Sam
title: Alex and Sam
color_by: calendar
panel: auto
look: home-assistant
days_back: 1
days_ahead: 7
types:
  - mowing
views:
  - week
  - month
  - list
default_view: week
days_count: 3
```

| Option | Meaning |
|---|---|
| `entities` | The calendars to show, as entity ids or as `{entity, person, color, icon, name}`. Required. |
| `title` | Header of the card. Optional. |
| `color_by` | `type` (the event type's color) or `calendar` (the calendar's color). Default `type` with one calendar, `calendar` with several. |
| `panel` | `auto` (the panel with today, next event, small month and the calendars) or `off`. Default `off` with one calendar, `auto` with several. |
| `look` | `home-assistant` (follows `ha-card` and the theme) or `bubble` (no card border, large radius, pills, round icons, a sheet with large upper corners). Bubble Card is not needed; if it sets `--bubble-*` variables the background and radius follow them. Only the style changes. Default `home-assistant`. |
| `days_back` | Days before today the list shows. Default 1. |
| `days_ahead` | Days after today the list shows. Default 7. |
| `types` | Keys of the event types to show. Empty shows all. |
| `views` | The views offered, in this order: `month`, `week`, `days`, `day`, `list`. Default: all five. |
| `default_view` | The view shown first. Default: `list`, or the first of `views` without it. |
| `days_count` | How many days the `days` view shows, 2 to 7. Default 3. |

The card has five views, switched with the buttons above the events
(hidden when only one view is offered):

- **Month**: whole weeks, readable without opening anything. Each day has
  its events as lines with start time and title on the event's color (one
  band per person when several share it) and "+2 more" for what does not
  fit. All-day events of two days or more are one bar per week across their
  days, with icon and title, above the lines; several at once lie below each
  other, and every day of that week keeps room for them. Events of types
  with *Daily routine* get no line: below the lines stand up to three of
  their icons and "Daily routine", once per day. On a narrow card lines and
  bars become thin colored bars, at most three per day, without the daily
  routine.

  **Choosing a day.** Tapping a day chooses it and marks it with a ring;
  today is chosen at the start, and another month starts without a choice
  (today if it has it, else its 1st). The days are buttons, also for the
  keyboard. In a card of 900 px or more with the panel, a chosen day takes
  the panel's place: its heading, every event of the day with time, color,
  icon, title and pictures (those of the daily routine too) and "Add event"
  for that day. Tapping an event opens it there and marks its line; back
  leads to the day, and from there to today and the next event. Otherwise
  (narrow card, `panel: off`, one calendar) the chosen day stands below the
  month with the rows of the list. Tapping the day's heading opens the day
  view, if `views` has it.
- **Week**: a time grid of seven days from 0 to 24 h, the whole day at
  once. Each event is a block in its type's color; overlapping events share
  the column, a night is drawn in both days, all-day events sit in a row
  above, and a line marks the current time. An all-day event over two days
  or more is one bar across its days, with the pictures and the title at its
  start and an arrow where it goes on before or after the shown days; bars
  that do not touch share a line. Tapping a day's header opens
  the day view. With a panel (several calendars) the grid is higher and
  scrolls inside the card, beside the panel 48 px an hour with 15 hours
  visible, otherwise 34 px with 14 hours: it opens at 06:00 and then stays
  where you scrolled, also in another view or period. The day headings and
  the all-day row stay in place above it, the axis has a label every 2
  hours, a block shows its time below the title (only the start when it is
  narrow) and its pictures stacked at the lower right, never over the text.
  A card with one calendar or `panel: off` keeps the whole day in 480 px.
- **Next days** (button "3"): the same grid for `days_count` days starting
  today, not on the first weekday, so on a Friday it shows Friday to
  Sunday. Easier to read on a phone than seven columns. At midnight it moves
  on with today, unless you navigated elsewhere.
- **Day**: the same grid for one day.
- **List**: the timeline grouped by day, `days_back` before and
  `days_ahead` after the shown day, today's heading in the accent color.
  Each event is one row: its type's icon on a round badge in the event's
  color (one band per person when several share it), title, time, the place
  or else the first field with a value, the state and, with several
  calendars, the pictures. If it took place at another time than planned (5
  minutes or more), "planned 17:00 – 18:30" stands beside the actual time in
  a second color. On a narrow card the place gets its own line and the state
  words are left out; the row's label still names them.

  **Daily routine.** Events of types with *Daily routine* are one row at the
  top of their day: up to four type icons, "Daily routine", the first start
  of each type and the number of events. Tapping it opens it and shows their
  rows; another tap closes it. Which days are open is kept only while the
  card is shown. A day with only one such event shows it as a normal row.

**Several calendars.** `entities` can list any calendar, also one Cunning
Plan does not own, such as Google; that one is only shown, not changed. As
an object, a calendar gets a `person`, `color`, `icon` and `name` in the
card, which win over those of the calendar's own settings. Name and picture
come from the person; without a picture the first letter of the name is
shown, without a person the icon (default `mdi:home`). A calendar without a
color gets one from a fixed palette, by its place in the list.

The same event of several calendars is shown once: events that are linked,
or have the same title (case and outer spaces do not count) and are both
all-day or both timed, become one block when the start and end shown for
them are the same to the minute. The actual times count where there are
any, else the planned ones; a skipped event and one of a foreign calendar
count with their plan. Different times stand apart, also for linked events;
different fields, description or place do not. An event linked to a
foreign calendar always takes its copy along. Such a block has a diagonal
band per person in the order of `entities` (a foreign calendar without a
person adds only its icon), the pictures at the lower right and the type as
the icon before the title; its label names the people. The day view is one
area like a day of the week, overlapping events side by side.

**Planned is an outline, happened is filled.** In every view, also with one
calendar, an event is an outline until it takes place: a 2 px border in its
color around a faint tint of it, with the theme's text color (bands of the
same look with several people). It fills once it runs or was recorded as
done, and a type that counts as done when it is over fills at its end. An
event nobody reports (a foreign calendar, an untyped event) is an outline
until its end and filled afterwards. An event that is over but was never
reported, and a skipped one, stay outlines, the skipped one faded and struck
through. A merged event is filled when every member that is not skipped is
filled; it is struck through only when all are skipped, and a single skipped
person shows as a faded picture. The label and title of every block name the
state too, so the shape is never the only hint. The list, the lines and bars
of the month and the event running now in the panel follow the same rule; the
small icons of the daily routine have none.

**Panel.** With several calendars (or `panel: auto`) the card has a panel.
It shows the event running now or coming next, also past the shown period
(up to 7 days ahead, all-day, skipped and done events do not count), a
small month with today and the shown days marked, and every calendar with
its picture, name and a switch. Tapping a day of the small month shows that
day in the current view; the month view has no small month. A calendar
switched off disappears from every view, also from merged events; the
choice is kept until the page is reloaded, nothing is stored.

- From a card width of 900 px the panel is a column on the left, with
  today's date on top and "Add event" at the bottom. Beside it one row: the
  shown period in large type, "Previous", "Today", "Next" and at the right
  edge the views as icons (in the order of `views`); if they do not fit,
  the views go to a second row.
- In a narrower card the first row holds the name of the shown period,
  "Previous", "Today" and "Next". Below it the pictures (tap one to switch
  that calendar off or on) and the next event, then the views as icons in
  one row of equal widths. Tapping the name of the shown period opens the
  small month and the full list of switches, tapping it again closes it.
  Below 350 px, and for days that span New Year, the name leaves out the
  year. For those who may add events a round-cornered **+** floats at the
  bottom right and stays in view while you scroll; it does what "Add event"
  does, is hidden while an event, the new event or a dialog is open, and the
  card leaves room at its end so that the last event can be scrolled out
  from under it.

The views are drawn as a calendar sheet with the number of days (1 to 7 for
Day, *n* days and Week; 31 for Month, lines for List) in every card.
Each button is named in words (Day, 3 days, Week, Month, List) for screen
readers and as a tooltip. A card with one calendar or `panel: off` keeps
its toolbar and its "Add event" button below the calendar.

The width of the card decides, not the screen's, and it follows a change
at once.

The week starts on the first weekday of your Home Assistant profile.
"Previous", "Today" and "Next" move by a month, week, `days_count` days, a
day or the length of the list. Switching to the next days starts at today
if the period shown before contains it, otherwise at its first day (the 1st
for a month). The view and day you chose stay when the calendar changes.

**Opened event.** Tapping an event shows it; it is edited only on demand.
In a card of 900 px or more with the panel, the event takes the panel's
place, with a back button, and a ring marks it in the calendar. Otherwise,
also in a card with one calendar, it opens as a sheet from below. Escape,
the back button and a tap beside the sheet close it. From top to bottom,
leaving out what is empty:

- Title with the type's icon, date and time in a block painted like the
  event in the calendar: bands with several people, an outline while
  planned, filled once it has happened. An event of a foreign calendar on
  its own names its calendar below the time.
- A skipped event says so with its reason at the very top; with several
  people only if all of them skipped it.
- If the actual times differ from the plan by 5 minutes or more: both, the
  difference in words and two bars on one scale.
- What all people share, once: repetition, place, fields, description and
  state. A skipped person does not count for the state of the others.
  `http://` and `https://` addresses in place, description and text
  fields are links that open in a new tab; long ones are cut in the display.
- With several people, a row per person with picture, name and only what
  differs from the others (own title, planned time, fields, description).
  Closed, the row shows the first of it in one line (of a text of several
  lines its first line). A skipped person has a "Skipped" chip. Tapping the
  row shows all of it with label, full text, line breaks and links, the
  reason, and "Edit" (and "Undo skip") for this person alone.
- A foreign event that a person's event is linked with is not compared: its
  row shows its own title if it differs and "Linked with …", and opens only
  for a description of its own.
- Links: "Linked with …" with "Unlink". If another shown calendar has an
  event at exactly the same planned time under another title and neither is
  linked, the card asks "Same event?" and offers "Link them"; an occurrence
  of a series links the whole series.
- The actions, as far as the event allows them: "Edit", "Start now",
  "Finish now", "Skip", "Undo skip" (back to planned) and "Delete". Two
  stand as buttons, the rest behind "⋯"; for a skipped event "Undo skip"
  comes first. With several people they act on everyone ("Edit for
  everyone"): one call per calendar, start and finish with the same time.
  If one calendar fails, the card names it; the others stay done.
- **Delete in a foreign calendar** (such as Google): an opened event of a
  foreign calendar has "Delete" if you may control the calendar and it supports
  deleting. The card asks first and names the calendar; for a series you choose
  only this one, this and all following, or all. It uses Home Assistant's own
  `calendar/event/delete`, and nothing of ours is written there. With a merged
  event, "Delete for everyone" lists the calendars, the foreign ones switched
  off at first; from a person's row only that one goes. If one of our events
  follows the deleted one, the card says it stays and is marked as skipped. If
  the calendar refuses, the event stays and the card shows its message; Google
  answers only "The calendar did not delete the event".
- **Edit in a foreign calendar**: an opened event of a foreign calendar has
  "Edit" if you may control the calendar and it supports changing events
  (Home Assistant's Local Calendar does). Google does not: there the event
  shows a gray line "Google events can only be created and deleted here"
  instead of the button, with the platform's name. The form has only what
  such a calendar knows: title, start, end or all day, place, repetition and
  description; no type, fields, presence or progress. It uses Home Assistant's
  own `calendar/event/update`, which needs the whole event, so the unchanged
  values are sent along. For a series you choose only this one, or this and
  all following; "all" is not offered, because the card does not know where
  the series starts and would move it to this occurrence; a repetition
  the form cannot show is kept as it is. With a merged event "Edit for
  everyone" changes only ours; the foreign event is changed from its row.

An event linked to a foreign calendar shows its times in the form, but they
come from that calendar and cannot be changed there; if that calendar can be
changed, the note "The times come from …" has a button "Edit in …" that opens
the form of the foreign event. An event only of a foreign calendar that
cannot be changed, and every event for a user who may not change the
calendar, shows its details without "Edit".

**Repeat.** The form offers the repetitions of Home Assistant's own dialog,
for new and existing events, in our calendars and in foreign ones:

- **Repeat**: never, daily, weekly, monthly or yearly.
- **Every**: 1 to 99 days, weeks, months or years.
- **On these days** (weekly), or **Monthly on**: the date ("On the 15th"), the
  n-th weekday ("On the third Monday", for days 1 to 28) or the last weekday
  ("On the last Monday", for the last seven days of a month). The choices come
  from the start day and follow it when it changes. Monthly on the 29th to
  31st skips months without that day, yearly on 29 February skips years
  without it; a gray line says so.
- **Ends**: never, on a date, or after 1 to 999 times (10 at first).

An opened event says its repetition in one sentence: "Every month on the
third Monday, 10 times", "Every 2 weeks on Mon, Thu, until 31 December 2027".
A rule the form cannot show (say `BYSETPOS`, or an occurrence moved off its
rule) is shown as text and kept unchanged; a save that does not touch the
repetition never rewrites it. Moving one occurrence of a monthly series to
another day is no new repetition, so "only this one" stays offered; for the
following ones the rule follows the new day. A repetition newly chosen as
monthly or yearly on a later occurrence, or a new number of times, applies to
"This and future ones" only. For a series that ends after n times the scope
question says how the number is read: unchanged, the total stays, earlier
ones included; another number counts from this event on. In a calendar that
is not ours the total stays only while the repetition is untouched; once
anything of it changes, the n times count from this event on, and the card
sends the day of the n-th one as the last day, because such a calendar may
read a number as the total of the whole series. In the quick form of a new event the Repeat list has all
five entries with the defaults; every n, the monthly kind and the end are
under "More".

**New event.** Tapping an empty place in the week, next days or day view
starts a new event there, at that time rounded down to the half hour. A tap
on an event only opens it, and scrolling creates nothing. "Add event" starts
one at the next full hour, in the month on the chosen day, in the other views
on the shown day. The new event opens where an opened event does: in the
panel beside the calendar, else as a sheet from below.

- **Who**: the typed calendars you may change; choose one or several. Each
  gets its own event with the same title and times, so they show as one.
  Calendars that are not ours, such as Google, are offered after ours if you
  may change them and the calendar supports creating events; one is never
  chosen by itself, unless the card has no other. With only such calendars
  chosen there are no type tiles and no fields, and the title, needed there,
  stands at the top instead of under "More". With ours and a foreign one
  together, type and fields apply to ours and the card says so in a gray line
  ("Type and fields are only kept in Alex"); the title is needed. A foreign
  calendar gets title, times (with Home Assistant's time zone), place,
  description and the repetition through Home Assistant's own command; nothing
  of ours is written into it, and the new event is not linked by itself. The
  card shows it as soon as the calendar reports it, at the latest after one
  more reload 5 seconds later. If one calendar fails, the card names it and
  the others stay created.
- **What**: a tile per event type that every chosen calendar allows, and the
  type's fields below it. Everyone who may change the page's settings (administrators, or
  everyone if the settings say so) also sees the tile "New type": name, symbol
  and color create an event type without leaving the card. For each chosen
  calendar that limits its types there is a switch "Also allow it for Alex",
  on by default. The card keeps what you entered, waits until the calendars
  are back after the reload and chooses the new type. If that takes 15
  seconds, it says the type was created and can be chosen after reloading the
  page. A calendar whose switch you turned off does not allow the new type;
  the card says which, the limit stays as it is. Fields and "counts as done when
  it is over" are set on the integration page.
- **When**: the day, the start (− and + move it by 15 minutes, or type a
  time) and the length (30 min, 1 h, 2 h, or an end time). The length starts
  at that of the last loaded event of the type, else one hour. All day and
  Repeat work as in the form.
- **More**: title, place and description; with a repetition also every n,
  monthly on and the end.
- **Or take over**: the events of the shown foreign calendars in the shown
  period that are not linked yet. Choosing one takes its title, times and
  place; saving links each new event with it, so it follows that calendar's
  times. If a link fails, the event stays and the card says so.

Everything can be reached with the keyboard; Escape closes. The card is
loaded by the integration, there is nothing to add as a dashboard resource.

## Actions

All actions take a typed calendar as target.

| Action | What it does | Fields (default) |
|---|---|---|
| `cunning_plan.create_event` | Adds an event; returns its `uid`. | `start_date_time` and `end_date_time`, or `start_date` (and `end_date`); `event_type` (the calendar's default type), `fields`, `summary` (the type's name), `description`, `location`, `rrule`, `progress`, `reason`, `presence` (`inherit`) |
| `cunning_plan.get_events` | Returns the `events` of each calendar given, with all properties and the plan. | `start_date_time` (now), `end_date_time` or `duration` (one day); filters `event_type`, `fields`, `progress` |
| `cunning_plan.update_event` | Changes what is given; the rest stays. | `uid`, `recurrence_id` (one occurrence), `recurrence_range: THISANDFUTURE` (and the following ones); the fields of create; `fields` are merged, one set to `null` is removed |
| `cunning_plan.delete_event` | Deletes an event or series, one occurrence, or it and the following ones. | `uid`, `recurrence_id`, `recurrence_range` |
| `cunning_plan.start_event` | Records that an event started. | `time` (now), `tolerance` (3 hours), `summary` |
| `cunning_plan.finish_event` | Records that an event ended. | `time` (now) |
| `cunning_plan.skip_event` | Marks a planned event as skipped. | `tolerance` (3 hours), `reason` |
| `cunning_plan.link_event` | Links an event with an event of another calendar. | `uid`, `recurrence_id` (one occurrence, else the whole series), `with_calendar`, `with_uid`, `with_recurrence_id` |
| `cunning_plan.unlink_event` | Removes the link; the event keeps its last times. | `uid`, `recurrence_id` |
| `cunning_plan.keep_apart` | Remembers that two events are not the same, so the calendar page does not ask again. Always the whole series; linking the two removes it; linked events are refused. | `uid`, `with_calendar`, `with_uid` |

Start, finish and skip find the event by `uid` (and `recurrence_id`), or by
`event_type` and `fields`: start and skip take the planned event starting
closest to the time, within the `tolerance`, or one under way however long ago
it began; finish takes the most recently started one. Starting with nothing
planned adds a running event that ends an hour later, so `event_ended` fires
then unless it is finished first. All three return the `uid`, `recurrence_id`
and the updated `event`.

A link to a calendar Cunning Plan does not own, such as Google, makes that
event lead the times: new times for the linked event are refused, everything
else can still be changed. Two events of typed calendars share a `group`
instead; linking two groups makes them one. Nothing is written to the other
calendar. You need control of every typed calendar that changes and read
access to a foreign one. `source` and `group` are part of every event in
`get_events`, the calendar API and triggers; `source.calendar` is the other
calendar's entity id, also after it was renamed.

A linked event follows the foreign one: start, end and location come from
it, read inside Home Assistant for the next 60 days at start, when that
calendar changes, every 15 minutes and right after linking. Only planned
occurrences move; one that is running, done or skipped stays as recorded.
The occurrences of a series follow the foreign occurrence of the same day,
otherwise the nearest one at most three days apart. Before a foreign event
counts as gone it is looked for from one year back to two years ahead, so
one moved far is followed there. A foreign event gone in two reads at least
15 minutes apart makes ours `skipped`, with the reason "Removed in" and the
calendar's name, and `source.missing` true; once a day it is looked for
again in the same wide range, and if it comes back, ours is planned again
with the new times. While the foreign calendar
cannot be read, nothing changes and the log has one warning.

### Presence

An event says where its person should be. Its type gives the default
(*Presence* in the type's form); `create_event` and `update_event` can
override it for one event with `presence`:

| Value | Meaning |
|---|---|
| `inherit` | As the type (the default; nothing is stored). |
| `away` | Away, whatever the type says. |
| `home` | At home, whatever the type says. |
| `none` | Says nothing, although the type does. |

In a series it behaves like `fields`: one occurrence, this and the following
ones, or all. Every event in `get_events` and in triggers has two keys:
`presence`, what applies (`away`, `home` or `null`), and `presence_override`,
what the event itself stores (`away`, `home`, `none` or `null`). What applies
is worked out when reading, so changing a type changes all its events that
inherit. An event without a type, or whose type was deleted, has `null`
unless it has its own value. The integration only states the presence; it
never compares it with a person.

The card shows it too. The form of an event has the choice **Presence**
below the fields of the type: *As the type* (naming what the type says),
*Away*, *At home* or *Nothing*. The opened event has one line with an icon,
"Away" or "At home", left out when it says nothing; an own value that differs
from the type's adds "(only this event)". With several calendars the line
stands once on top when it is the same for everyone, otherwise in each
person's row. The month, week, day and list views do not show it.

One rule for both directions, for example in a template condition over the
events of `get_events`:

```yaml
# Alex should be away or at home, and is not
{{ e.progress != 'skipped' and e.presence in ['away', 'home']
   and (states('person.alex') == 'home') != (e.presence == 'home') }}
```

The example leaves out a grace time after the start, and `unknown` or
`unavailable` of the person, which is not "away".

Plan a mowing:

```yaml
action: cunning_plan.create_event
target:
  entity_id: calendar.alex
data:
  event_type: mowing
  start_date_time: "2027-01-11 15:00:00"
  end_date_time: "2027-01-11 16:00:00"
  fields:
    area: front_lawn
```

Record that it started:

```yaml
action: cunning_plan.start_event
target:
  entity_id: calendar.alex
data:
  event_type: mowing
  fields:
    area: front_lawn
```

## Triggers

| Trigger | Fires |
|---|---|
| `cunning_plan.event_started` | When an event starts. |
| `cunning_plan.event_ended` | When an event ends. |
| `cunning_plan.progress_changed` | When an event is started, finished, skipped or its progress is set. |

All three take a typed calendar as target and the options `event_type` and
`fields` (only events with these field values). Start and end also take an
`offset`; negative is before the moment. Progress changed takes `to`, a list of
the new progress values to react to.

Start and end fire at the planned time, or right away when an event is started
or finished early, and never twice. Skipped events fire neither.

```yaml
triggers:
  - trigger: cunning_plan.event_started
    target:
      entity_id: calendar.alex
    options:
      event_type: mowing
      fields:
        area: front_lawn
      offset:
        minutes: -5
actions:
  - action: notify.notify
    data:
      message: >
        Mowing starts soon, event {{ trigger.calendar_event.uid }}
```

The event is `trigger.calendar_event`, with its `event_type`, `fields`,
`progress`, `presence` and `presence_override`. Progress changed also has `trigger.from_progress` and
`trigger.to_progress`.

## Example blueprints

Import them from [`examples/`](examples/):

- [`set_switch_during_event.yaml`](examples/set_switch_during_event.yaml)
  turns an `input_boolean` on when an event of a type (and field values)
  starts and off when it ends.
- [`record_from_state.yaml`](examples/record_from_state.yaml) starts and
  finishes an event when an entity turns on and off, so a real mower run is
  recorded next to the plan.

Used together on the same switch they do not trigger each other in a loop: an
event that is running already is not started again, and finishing one that is
done does nothing. With nothing planned, switching on records a one-hour
event: if the switch is still on after that hour, the first blueprint turns it
off.

## Where the data is, backup and removal

Each calendar is one standard iCalendar file,
`.storage/cunning_plan.<id>.ics`, in your Home Assistant configuration
folder. The type, fields and progress of an event are in one extra property
`X-CUNNING-PLAN`; other tools ignore it and keep it. Event types and the
list of calendars are part of the integration's configuration entry.
Home Assistant backups include both.

- **Deleting a calendar**, in Setup or on the integration page, keeps its
  file, so nothing is lost by mistake. It is not picked up by a new calendar.
- **Removing the integration** deletes all calendar files. Take a backup
  first if you want to keep them.
- A file that cannot be read makes only that calendar unavailable. It is
  never overwritten.

The diagnostics download holds counts only, no event text, names or times.

## Limits

- Home Assistant's own event dialog shows title, time, description and
  location, but not the fields. Edit them in the card, or with the actions.
- It is a timeline for things you want to look up or plan: sleep, school,
  mowing, heating. High-frequency data such as temperatures or power belongs
  in Home Assistant's history.
- It reports times and does not control devices; automations do that.
- Everything stays local. There is no network access and no telemetry.
- It does not sync with Google or CalDAV calendars. A linked event takes its
  times and location from a calendar Home Assistant already has; nothing is
  written back, and foreign events are never imported by themselves. Only your
  tap creates an event in such a calendar (New event), through Home Assistant's
  own command, and only if the calendar supports it; our type and fields are
  never stored there, and such an event is not linked by itself.

## AI-assisted development

Built by Chrigu Schneider & Claude, a human and an LLM working together. The
architecture calls and the trade-offs are human; a good share of the
typing, refactors and tests is [Claude Code](https://claude.com/claude-code),
locally and as unattended agents on GitHub (see
[`docs/agent-automation.md`](docs/agent-automation.md)).

AI-assisted commits carry a `Co-Authored-By:` trailer, so the history stays
honest. The badge is there because being upfront about how software gets
made beats pretending otherwise.

If this is useful to you, [a coffee](https://buymeacoffee.com/chriguschneider) is a nice way to say thanks. (Claude doesn't drink coffee. More for me.)

## Contributing

Issues and PRs are welcome. Conventions for humans and AI assistants are in
[`AGENTS.md`](AGENTS.md), decisions in [`docs/adr/`](docs/adr/). The repo
layout and automation come from [repo-standard](https://github.com/chriguschneider/repo-standard).

## Licence

[MIT](LICENSE)
