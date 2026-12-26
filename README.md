<h1 align="center">Typed Calendar</h1>

<p align="center"><strong>Home Assistant calendars whose events have a type, custom fields, and both planned and actual times.</strong></p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  <a href="https://hacs.xyz/"><img alt="HACS Custom" src="https://img.shields.io/badge/HACS-Custom-orange.svg" /></a>
  <a href="https://github.com/chriguschneider/hass-typed-calendar/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/chriguschneider/hass-typed-calendar/total" /></a>
  <a href="https://github.com/chriguschneider/hass-typed-calendar/actions/workflows/ci.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/chriguschneider/hass-typed-calendar/ci.yml?branch=master&label=CI" /></a>
  <a href="https://github.com/chriguschneider/hass-typed-calendar/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/chriguschneider/hass-typed-calendar" /></a>
  <a href="https://github.com/chriguschneider/hass-typed-calendar/commits/master"><img alt="Last commit" src="https://img.shields.io/github/last-commit/chriguschneider/hass-typed-calendar" /></a>
  <a href="https://buymeacoffee.com/chriguschneider"><img alt="Buy Me a Coffee" src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00.svg" /></a>
  <a href="#ai-assisted-development"><img alt="AI Assisted" src="https://img.shields.io/badge/AI-assisted-2196F3.svg" /></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=chriguschneider&repository=hass-typed-calendar&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open in HACS" /></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/chriguschneider/hass-typed-calendar/issues">Issues</a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

## What it does

Home Assistant's calendar knows titles and times. If an automation should
react to "school" but not to "holiday", it has to read the title, and
breaks as soon as somebody edits it.

Typed Calendar adds calendars whose events know what they are:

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

> **Status:** in development, not usable yet. The first release will be
> v0.1.0; progress is in the
> [issues](https://github.com/chriguschneider/hass-typed-calendar/issues).

## Installation

### HACS (recommended)

1. Click **Open in HACS** above, or in HACS → ⋮ → *Custom repositories* add
   `https://github.com/chriguschneider/hass-typed-calendar` as type *Integration*.
2. Download **Typed Calendar** and restart Home Assistant.
3. Settings → Devices & services → **Add integration** → *Typed Calendar*.

### Manual

Copy `custom_components/typed_calendar/` into your Home Assistant
`config/custom_components/` folder and restart.

## Configuration

Written with the first release.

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
