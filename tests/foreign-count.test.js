// "This and future ones" of a foreign series that ends after n times (issue
// #237). The cases are shared with tests/test_foreign_count.py, which gives
// the rule sent here to the `ical` library of Local Calendar.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  countNote,
  foreignChanges,
  foreignFormFromEvent,
  foreignScopeChoices,
  foreignUpdateEvent,
  nthOccurrenceDay,
  normalizeEvent,
  withOffset,
} from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';

const TABLE = JSON.parse(readFileSync(new URL('./foreign_count_cases.json', import.meta.url), 'utf8'));
const TZ = TABLE.time_zone;
const EN = { lang: 'en', locale: 'en-GB', timeZone: TZ, hour12: false, types: {} };
const DE = { ...EN, lang: 'de', locale: 'de-CH' };
const HOUSEHOLD = 'calendar.household';

/** The occurrence of a foreign series as Home Assistant lists it. */
function occurrence(item) {
  const time = (local) => (item.all_day ? { date: local } : { dateTime: withOffset(local, TZ) });
  const end = item.all_day ? { date: nextDay(item.end) } : time(item.end);
  return normalizeEvent(
    { uid: 'lc-1', recurrence_id: item.recurrence_id, summary: 'Front lawn', start: time(item.start), end, rrule: item.stored },
    HOUSEHOLD,
    TZ,
  );
}

function nextDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

describe('a foreign series split with a number of times (#237)', () => {
  for (const item of TABLE.cases) {
    describe(item.name, () => {
      const event = occurrence(item);
      const initial = foreignFormFromEvent(event, EN);
      const form = { ...initial, ...item.change, ends: 'count' };

      it('reads the stored rule as the form shows it', () => {
        expect(initial.ends).toBe('count');
        expect(initial.count).toBe(10);
      });

      it('finds each occurrence from this event on, as listed by hand', () => {
        item.days.forEach((day, i) => expect(nthOccurrenceDay(form, i + 1), `${i + 1}`).toBe(day));
      });

      it('sends the last day instead of the number, and says the number counts from here', () => {
        expect(foreignUpdateEvent(form, event, EN, 'future').rrule).toBe(item.sent);
        const change = foreignChanges(initial, form, event, EN);
        expect(foreignScopeChoices(event, change)).toEqual(['future']);
        const count = item.change.count;
        expect(countNote(change, form, EN)).toBe(`The ${count} times count from this event on.`);
        expect(countNote(change, form, DE)).toBe(`Die ${count} Mal zählen ab diesem Termin.`);
      });

      it('keeps the number for a new series', () => {
        // No recurrence id: the event becomes a series of its own.
        const single = { ...event, recurrenceId: null, rrule: null };
        expect(foreignUpdateEvent(form, single, EN).rrule).toMatch(/;COUNT=\d+$/);
      });
    });
  }

  it('keeps the number when the repetition stays the same', () => {
    const item = TABLE.untouched;
    const event = occurrence(item);
    const initial = foreignFormFromEvent(event, EN);
    const renamed = { ...initial, summary: 'Back lawn' };
    expect(foreignUpdateEvent(renamed, event, EN, 'future').rrule).toBe(item.stored);
    const change = foreignChanges(initial, renamed, event, EN);
    expect(foreignScopeChoices(event, change)).toEqual(['this', 'future']);
    expect(countNote(change, renamed, EN)).toBe('The total stays 10 times, earlier ones included.');
    expect(countNote(change, renamed, DE)).toBe('Es bleiben insgesamt 10 Mal, die früheren mitgezählt.');
    // The same number with another interval is a new repetition: from here.
    const every2 = { ...initial, interval: 2 };
    expect(countNote(foreignChanges(initial, every2, event, EN), every2, EN)).toBe('The 10 times count from this event on.');
    expect(foreignUpdateEvent(every2, event, EN, 'future').rrule).toBe('FREQ=MONTHLY;INTERVAL=2;UNTIL=20280715T215959Z');
  });

  it('says nothing about a number when the series ends otherwise', () => {
    const event = occurrence({ ...TABLE.untouched, stored: 'FREQ=MONTHLY' });
    const initial = foreignFormFromEvent(event, EN);
    const renamed = { ...initial, summary: 'Back lawn' };
    expect(countNote(foreignChanges(initial, renamed, event, EN), renamed, EN)).toBe('');
  });

  it('gives up past the year 9999 and for weekly without days', () => {
    const form = { repeat: 'yearly', interval: 99, all_day: true, start_date: '2028-02-29' };
    expect(nthOccurrenceDay(form, 999)).toBeNull();
    expect(nthOccurrenceDay({ repeat: 'weekly', weekdays: [], all_day: true, start_date: '2027-01-12' }, 3)).toBeNull();
  });
});
