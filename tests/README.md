# Tests

## How to run

```
pip install -r requirements_test.txt
ruff check custom_components tests
pytest -q
```

Python 3.14 is required. Integration tests use
`pytest-homeassistant-custom-component` (`hass` fixture). Nothing touches the
network.

## Fixtures

`cunning-plan-sidebar.svg` is the sidebar symbol of repo-standard,
[`docs/icons/sidebar/cunning-plan.svg`](https://github.com/chriguschneider/repo-standard/blob/master/docs/icons/sidebar/cunning-plan.svg),
unchanged (git blob `9011cf0`, added in repo-standard PR 28).
`tests/icons.test.js` compares the path of `frontend/cunning-plan-icons.js`
with it.

`tests/fixtures/joke.svg` is `docs/home-assistant-design/joke.svg` of
repo-standard at commit a73b3e5, unchanged. `tests/settings.test.js` compares
the paths of the sheet in `frontend/cunning-plan-settings.js` with it.

### Shared test cases

`tests/foreign_count_cases.json` is no fixture cut from a file but a table of
test cases that two test files share (#237): `tests/foreign-count.test.js`
checks that the card sends the rule in `sent` and finds the listed `days`;
`tests/test_foreign_count.py` gives that rule to core's Local Calendar through
`calendar/event/update` and checks that it makes exactly those days. The days
were counted by hand on a calendar; the pytest confirms them against `ical`.

### Calendar files

Calendar files live in `tests/fixtures/`. They have the structure Home
Assistant's Local Calendar writes (header, property order, `EXDATE` folding,
floating times), with **invented** titles, people and times: real calendars
describe a household and this repo is public. Keep each file small and add a
row here.

| Fixture | Produced by | Date | What it covers |
|---|---|---|---|
| `local_calendar_household.ics` | ical 15.0.0 (core's Local Calendar runs 14.3.1); `EXDATE` joined into one folded line as RFC 5545 folds it | 2026-12-27 | Weekly series with `UNTIL`, weekly series with 11 `EXDATE`s folded over three lines, one moved occurrence (`RECURRENCE-ID`), an all-day event, a single event, an emoji in a title, a foreign `X-` property. Invented content. |
