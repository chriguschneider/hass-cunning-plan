# AGENTS.md

Conventions for AI-assisted contributions to this repo (Claude Code,
Cursor, Codex, Aider, or any other assistant). Read this first if you are
an AI assistant working on a branch, or a human driving one.

---

## Shared Skeleton

These conventions apply across all of chriguschneider's repos and come from
[`repo-standard`](https://github.com/chriguschneider/repo-standard). Repo-specific sections follow below.

### Commit attribution

Commits made with AI assistance carry a `Co-Authored-By:` trailer that
names the tool and model honestly, e.g.:

```
Co-Authored-By: Claude <noreply@anthropic.com>
Co-Authored-By: Codex <noreply@openai.com>
```

The exact string is not load-bearing; what matters is that git history
reflects what did the typing.

### Language

English only in code, comments, commit messages, and these repo docs.
Non-English is fine in chat, but never gets persisted to a file or a
commit.

**Exception:** `docs/de/anleitung.md` is the German user guide and stays
German. It mirrors `docs/guide.md`; `tests/test_examples.py` checks that both
name the same actions, triggers and card options.

### Comment discipline

Inline comments earn their place by explaining the *why* (a hidden
constraint, a subtle invariant, a workaround), not by restating the
code. The PR description is the place for context that does not survive
the diff.

### Model selection

Route the model to the difficulty, not the other way round:

- **Haiku** — trivial mechanical: typos, docs, a config default, a bumped
  constant, value validation.
- **Sonnet** — the default: normal bug fixes, tests, CI, well-scoped
  features.
- **Opus** — architectural surface: lifecycle/teardown, concurrency,
  hardening, ambiguous root-cause hunting, anything ADR-worthy.

### Parallel work

- **Branch naming**: `<tool-or-initials>/<issue>-<slug>`, e.g.
  `claude/4-config-flow`.
- **Issue claiming**: `gh issue edit <N> --add-assignee @me` before
  starting, so parallel contributors (and the autopilot) see it is taken.
- **Worktrees**: parallelize along module boundaries, one worktree each:
  `git worktree add ../hass-cunning-plan-<issue> <branch>`. One file, one lane.

### Draft PRs

CI runs on every push. If you iterate with several pushes, open the PR as
a **draft** until you expect CI to pass, then mark ready. Direct push to
`master` is not the flow; open a PR.

### Changelog entries

Every PR that changes user-visible behavior adds an entry to
`CHANGELOG.md` under `## [Unreleased]` in the right subsection
(Added/Changed/Deprecated/Removed/Fixed/Security, per
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/)).

**Exemption:** a fix for a feature that never appeared in a released
version needs no entry — it has no user-visible before-state.

Write entries for users: would they click *Update* because of this line?
HACS and release pages show the section as is. Internal work (refactors,
CI, tests) goes in a short *Under the hood* list at the end of the section,
or nowhere.

The release commit (`chore(release): vX.Y.Z`) renames `## [Unreleased]`
to `## [vX.Y.Z] — YYYY-MM-DD`; the release workflow extracts that section
verbatim as the GitHub release notes.

### Generated files and data

- A committed build output (bundle, generated table, PDF) has a CI check
  that it matches its sources, and is regenerated in the same commit as
  the source change. On a rebase conflict, regenerate; never hand-merge it.
- Test fixtures are trimmed real files (keep the real header, encoding and
  a handful of rows), never hand-written. `tests/README.md` says where each
  one was cut from.
- Domain data (lookup tables, codes, thresholds) cites its source:
  `docs/upstream.md`, a URL or a fixture. Nothing is invented.

### Architectural decisions

If a change adds an upstream endpoint or dependency, adds a platform or a
public option, adds a quality gate, or deviates from an existing ADR, it
needs an ADR. Triggers and the template are in
[`docs/adr/README.md`](docs/adr/README.md). Land the ADR with the code.

Claude Code users get automatic prompts via the repo-local skills in
`.claude/skills/`:

- **`commit-guardian`** — before any `git commit`, checks the staged diff
  against accepted ADRs and these conventions. Non-blocking.
- **`documentation-guardian`** — proposes an ADR when an architectural
  change happens and flags changes that contradict an existing decision.

### Automation

Agents open draft PRs, never push to `master` (see
[`docs/agent-automation.md`](docs/agent-automation.md)). Add the
**`agent:go`** label to hand an issue to Claude, or write **@claude** in a
comment (owner/collaborators only). The autopilot also takes the owner's
P-labelled issues by itself. A PR the reviewer approves is merged once CI
is green. The model comes from
the issue's labels via `.github/scripts/pick-model.sh`. Unattended runs
use a tool allowlist, cannot write to `.github/` or `.claude/` (path guard
hook), and only act on issue text from people with write access.

A PR that changes CI, agent config, ADRs, this file or dependencies is
judged by a separate guard before it can merge. Change such files only
when the issue asks for it, and say in the PR why.

---

## Repo-Specific: Cunning Plan

### What this is

Home Assistant calendars whose events have a type, custom fields, and both planned and actual times.

It is a timeline for things a household wants to look up later or plan
ahead: sleep, school, mowing, heating. An event knows its type and fields,
so automations do not depend on the title, and it keeps the plan next to
what happened.

It is **not** a device scheduler (it reports times, automations act), not a
replacement for Home Assistant's history, and not a sync client for Google
or CalDAV: a linked event follows a calendar Home Assistant already has, and
the integration itself writes nothing back (ADR-0008). Only a person's tap
creates, deletes or changes an event in such a calendar, through Home
Assistant's own commands (ADR-0011). Core's Local Calendar stays untouched next
to it.

**No personal data in this repo.** It is public. Examples, tests, fixtures
and screenshots use invented people, rooms and times ("Alex", "Front
lawn"), never a real household's.

### Design of pages and cards

The page in the sidebar and the card follow the design shared by the owner's
Home Assistant extensions:
[`docs/design.md` in repo-standard](https://github.com/chriguschneider/repo-standard/blob/master/docs/design.md).
Read it before building or changing anything visible. Where a rule is
missing or contradicts an issue or an ADR, ask the owner.

### Repo structure

```
custom_components/cunning_plan/
├── __init__.py          # entry setup/unload, card registration
├── model.py             # TypedEvent, metadata JSON (pure Python)
├── store.py             # one .ics file per calendar, locking, atomic writes
├── calendar.py          # calendar entities
├── lifecycle.py         # planned -> running -> done / skipped (pure Python)
├── services.py / services.yaml   # actions
├── trigger.py / triggers.yaml    # triggers by type and field
├── importer.py          # copy an existing Local Calendar
├── websocket_api.py     # cunning_plan/config for the card
├── config_flow.py       # setup, subentry flows for types and calendars
├── diagnostics.py       # counts only, no event text
├── const.py             # DOMAIN, VERSION, constants
├── frontend/
│   └── cunning-plan-card.js  # the card: plain ES module, no build step
├── brand/               # icon.png, icon@2x.png
├── icons.json           # icons of the actions and triggers
├── strings.json / translations/
└── manifest.json
tests/                   # pytest (+ HA harness) and vitest (*.test.js)
├── fixtures/            # .ics files (tests/README.md)
└── README.md            # fixture inventory
package.json             # card tests only (vitest), nothing is shipped
docs/adr/                # decisions
```

### Non-negotiables from the ADRs

- **Local only.** No network access at runtime, no telemetry (ADR-0002).
- **Core stays untouched.** No monkey-patching, no writes to another
  integration's files; importing only reads (ADR-0002).
- **No event is ever lost.** Unreadable metadata makes an event untyped,
  never an exception; a file that cannot be parsed is never overwritten;
  foreign `X-` properties survive every write (ADR-0002).
- **Metadata lives in one property**, `X-CUNNING-PLAN` (ADR-0002).
- **Keys never change** when a name changes (ADR-0003).
- **The plan is stored once** and never overwritten by actual times
  (ADR-0004).
- **Trigger edge = earlier of planned and actual**, computed from the stored
  event, no record of what fired (ADR-0005).
- **The card has no build step and no runtime dependency** (ADR-0006).
- **`model.py` and `lifecycle.py` import nothing from Home Assistant except
  `CalendarEvent` and `homeassistant.util.dt`,** so they are tested without
  a running instance.
- **Diagnostics never contain event text, names, field values or times**
  (ADR-0002).

### Release procedure

Releases are automated via tag push (`.github/workflows/release.yml`, ADR-0001):

1. **Update version and changelog**: write the new version into every
   version-synced file; `tests/test_metadata.py` and
   `tests/card.test.js` fail if one differs:

   | File | Field |
   |---|---|
   | `custom_components/cunning_plan/manifest.json` | `version` |
   | `custom_components/cunning_plan/const.py` | `VERSION` |
   | `custom_components/cunning_plan/frontend/cunning-plan-card.js` | `CARD_VERSION` |
   | `package.json` (and `package-lock.json`) | `version` |

   For the last row use `npm version X.Y.Z --no-git-tag-version`, which
   writes both files. No test reads `package-lock.json`.
   Then rename `## [Unreleased]` to `## [vX.Y.Z] — YYYY-MM-DD`, add a
   fresh empty `## [Unreleased]` and the link definition. Commit as
   `chore(release): vX.Y.Z`.
2. **Verify**: `pytest -q tests/test_metadata.py tests/test_changelog.py`
   and `npm test`.
3. **Wait for CI on the merge commit**: the release workflow refuses a
   tag whose commit has no *finished* green CI run, and a run that is
   still in progress does not count. `gh run list --workflow ci.yml
   --commit <sha>` must show `completed` / `success` before you tag.
4. **Tag** with an **annotated** tag whose message is the release title:
   `git tag -a vX.Y.Z -m "what changed"`.
5. **Push**: `git push origin vX.Y.Z`. The workflow verifies the tag
   against the manifest, extracts the notes, packages `cunning_plan.zip`
   and creates the release. HACS reads it.

### Testing

- `pip install -r requirements_test.txt` once.
- **Lint**: `ruff check custom_components tests`.
- **Tests**: `pytest -q`. Metadata/changelog tests are stdlib-only;
  integration tests use `pytest-homeassistant-custom-component`
  (`hass` fixture, `enable_custom_integrations`), on Python 3.14, never on the
  network. The harness version and Home Assistant's constraints are pinned
  together in `requirements_test.txt`.
- **New behavior gets a test**: a config-flow field gets a flow test, a
  new kind of stored data gets a diagnostics assertion that it stays out.
- **Card**: `npm ci` once, then `npm test` (vitest, Node, no browser) and
  `npm run check` (syntax). The card's pure helpers are exported so they
  can be tested without a DOM.

### Home Assistant pitfalls

Lessons from real integrations; several shipped with every test green.

- **`vol.Required` with an empty-string default blocks the form.** The UI
  treats `""` as "not filled in" and refuses to submit, while a test that
  calls `async_configure` with a value passes. Use `vol.Optional` for
  fields that may stay empty, or a real default; give a required field no
  default at all.
- **Open cards only see state changes.** After every change to a calendar
  the entity writes its state and the triggers recompute their next edge,
  through one shared notification. The entity's state often stays the same,
  so the card also needs an attribute that changes (`revision`).
- **Never block the event loop.** No synchronous I/O, and no parsing of big
  CSV/JSON payloads on the loop: `await hass.async_add_executor_job(parse,
  payload)`. HA logs "Detected blocking call" and the whole UI stalls.
- **Series.** An occurrence is `uid` plus `recurrence_id`. Every read, edit
  and trigger must handle a moved or edited single occurrence, and every
  change to a series has a test for "only this one".
- **Daylight saving.** Times are stored as floating local time, like core's
  Local Calendar. Compare aware datetimes, and test one night with a clock
  change.

### The bundled card

The card lives in `custom_components/cunning_plan/frontend/cunning-plan-card.js`
and ships in the release zip with the integration. It is a plain ES module
with **no build step**: the committed file is what browsers run. The root
`package.json` exists only for the card's tests (vitest); nothing from npm
is shipped.

- **Registration.** `__init__.py` serves `frontend/` as a static path (once
  per HA run: it cannot be unregistered, and registering it twice raises)
  and adds the module URL with `add_extra_js_url` on every setup, removing
  it on every unload. A reload must neither lose nor double the card;
  `tests/test_card.py` checks it. There is only ever one config entry
  (`single_config_entry`).
- **Versions.** `manifest.json`, `const.py` `VERSION`, the card's
  `CARD_VERSION` and `package.json` move together (`tests/test_metadata.py`,
  `tests/card.test.js`). The URL carries `?v=VERSION&h=HASH`, `HASH` being a
  hash of the names and contents of all `.js` and `.svg` files in `frontend/`,
  read once per HA run, so browsers fetch a changed file after an update, even
  one that kept the version. The page and the symbol in the sidebar have the
  same query, and every module loads what lies beside it with its own query
  (`besideUrl`), never with a static `import './…'`: that would have no query
  and could be an old copy.
- **Untrusted text.** The card writes states with `textContent`, never
  `innerHTML`.
- **Changelog: say what the user must do.** Every changelog entry ends with
  *frontend only (browser reload)* when only the card changed, or *requires
  restart* when Python changed (the integration, or how the card is
  registered). An entry that touches both says *requires restart*.
