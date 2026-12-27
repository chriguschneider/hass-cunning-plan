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

Calendar files live in `tests/fixtures/`. They have the structure Home
Assistant's Local Calendar writes (header, property order, `EXDATE` folding,
floating times), with **invented** titles, people and times: real calendars
describe a household and this repo is public. Keep each file small and add a
row here.

| Fixture | Produced by | Date | What it covers |
|---|---|---|---|
| `local_calendar_household.ics` | ical 15.0.0, the writer core's Local Calendar uses; `EXDATE` joined into one folded line as RFC 5545 folds it | 2026-12-27 | Weekly series with `UNTIL`, weekly series with 11 `EXDATE`s folded over three lines, one moved occurrence (`RECURRENCE-ID`), an all-day event, a single event, an emoji in a title, a foreign `X-` property. Invented content. |
