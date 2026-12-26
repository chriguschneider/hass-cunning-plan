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
| _none yet_ | | | |
