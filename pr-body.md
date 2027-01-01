Closes #125

## What changed

New section **Linked with other calendars** in the tab Setup (after "Calendars and people"), in the new `frontend/cunning-plan-links.js`, built from the classes of `cunning-plan-design.js` (unchanged) and the helpers of the other sections.

- Reads the next 30 days of all listed calendars only when the section is shown (wide: with the tab; narrow: when the section opens, and again each time it is reopened).
- **Same event?** box (notice color, exclamation mark, "1 of 3"): one question at a time with **Link them** (`link_event`) and **Not the same** (`keep_apart`). A failed call keeps the question and shows the error under the buttons.
- List of links: pictures of both calendars overlapping, our title, gray `Same as "…"`, chain that asks "Separate them? Our event keeps its last times." and then calls `unlink_event`. Series once, `group` links once (not per side), a gone foreign event says so (not claimed when its calendar could not be read). "No linked events" when empty.
- The matching rule is the card's `linkOffers`, shared: it now also carries `keep` (the `keep_apart` call), `apart` (pair marked as not the same, read from the new `notSame` of `normalizeEvent`) and `other`. The opened event still offers `apart` pairs (the way back); the questions leave them out, as well as linked pairs, other times, daily routine types and calendars the user may not control.
- README, German guide, CHANGELOG (*frontend only (browser reload)*).

## Verified

- `ruff check custom_components tests`: clean
- `pytest -q`: 685 passed, 4 skipped
- `npm test`: 647 passed (new `tests/links.test.js`: links of single events and series, gone event, group once, pairs found and left out, series once, exact calls of the three buttons, failed call keeps the question, lazy reading); `npm run check`: ok

## Notes

- No ADR needed: no new endpoint, option, platform or dependency; uses the existing actions of ADR-0008/0011. Python is unchanged.
- The narrow list's gray line for this section is static ("Same events in several calendars"), as the links are not read before the section is opened.
- A group of three or more members is shown as one row; "Separate" removes the first member you may control from the group.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

Agent status: done