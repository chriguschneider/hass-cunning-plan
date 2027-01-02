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
  <a href="docs/guide.md">Guide</a>
  &nbsp;·&nbsp;
  <a href="docs/de/anleitung.md">Anleitung (Deutsch)</a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

## What it does

Home Assistant's calendar knows titles and times. Cunning Plan adds calendars whose events know what they are, so an automation does not have to guess from the title.

- **Your own kinds of events.** *Sleep*, *School* or *Mowing*, each with its own fields, such as a person, a room or a choice.
- **Plan and reality.** An event is planned, running, done or skipped, and what really happened is kept next to the plan.
- **A calendar page in the sidebar.** *Calendar* shows everyone's week, *Today* shows what is on now and asks whether past events took place.
- **Your other calendars too.** Google and others appear beside yours, and an event of yours can follow one of theirs.
- **Automations without templates.** "Sleep starts for Alex" or "mowing ended on the front lawn".
- **A dashboard card** with month, week, day and list views.

The calendars also appear in Home Assistant's own calendar. Everything stays on your system.

![The calendar page with the week of four people and the garden, and beside it the tab Today on a phone](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/0.1.0-beta.2.png)

> **Beta:** everything below works, but few people have used it yet. Have a backup, and tell me in the [issues](https://github.com/chriguschneider/hass-cunning-plan/issues) what goes wrong.

## Installation

Requires Home Assistant 2026.10.0 or newer.

1. Use **Open in HACS** above, or in Settings → Marketplace → ⋮ → *Custom repositories* (HACS before Home Assistant 2026.11) add `https://github.com/chriguschneider/hass-cunning-plan` as type *Integration*.
2. There is only a beta so far: first choose *Include pre-releases* in the ⋮ menu of Cunning Plan (in HACS: *Need a different version?* while downloading). Then download it and restart Home Assistant.
3. Settings → Devices & services → **Add integration** → *Cunning Plan*.

Without HACS, copy `custom_components/cunning_plan/` into your Home Assistant `config/custom_components/` folder and restart.

## First start

Open **Calendar** with the Cunning Plan symbol in the sidebar. As long as there is no calendar, an administrator can choose **Step by step**:

1. **People**: one calendar per person, or one for everybody.
2. **Calendars**: which of your other calendars the page shows, and whose they are.
3. **Event types**: pick ready-made ones such as School, Sleep or Football.
4. **This page**: its name in the sidebar, whether it replaces the standard calendar, and who sees it.

Every step is saved at once (step 4 with **Finish**), and you can stop at any time. Everything can be changed later on the tab **Setup**, including your own event types and fields. [More on setting up](docs/guide.md#configuration)

![Step 3 of 4 of Step by step: event types such as School, Sleep and Football, each with a switch](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/page-steps.png)

## The calendar page

The page has three tabs: **Calendar** (your calendars first, then the others, with a search), **Today** (the day at a glance, and "Did this happen?" for events nobody reported) and **Setup** (for administrators, or everyone who may change events if you allow it). An administrator can rename it, let it replace the standard calendar or keep it from single users. [The calendar page in detail](docs/guide.md#the-calendar-page)

![The tab Calendar: a week with the events of all calendars, and at the left what runs now, a small month and a switch per calendar](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/page-calendar.png)

![The tab Today: the next event, the question whether football practice took place, one tile per person and the events of tomorrow](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/page-today.png)

![Three phone screens of the page: the week in Calendar, Today and the overview of Setup](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/page-phone.png)

## The card

Add the card from the card picker ("Cunning Plan"), or in YAML:

```yaml
type: custom:cunning-plan-card
entities:
  - calendar.alex
  - calendar.mia
```

An event is an outline while it is planned and filled once it happened. Tap an event to see, edit, start, finish or skip it; tap an empty place to add one, also repeating monthly or yearly. [All card options and views](docs/guide.md#the-card)

## Automations

Every event type can trigger automations, filtered by its fields. This one notifies five minutes before a mowing of the front lawn, given a type *Mowing* with a field *Area*:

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
      message: Mowing starts soon
```

Actions create, change, start, finish, skip and link events. See [actions](docs/guide.md#actions), [triggers](docs/guide.md#triggers) and two [example blueprints](docs/guide.md#example-blueprints).

## Your data

Each calendar is a standard iCalendar file in `.storage`, included in Home Assistant backups. **Removing the integration deletes these files**, so take a backup first. [Backup and removal](docs/guide.md#where-the-data-is-backup-and-removal)

## Limits

- Home Assistant's own event dialog shows title, time, description and location, but not the fields.
- It is a timeline for things you look up or plan, not a history for temperatures or power.
- It reports times and does not control devices; automations do that.
- No network access and no telemetry.
- It does not sync with Google or CalDAV. It reads the calendars Home Assistant already has, and changes them only when you tap.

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
