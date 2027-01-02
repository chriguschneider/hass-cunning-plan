// New event in a foreign calendar (ADR-0011, issue #127).
import { describe, expect, it } from 'vitest';
import {
  foreignEvent,
  FOREIGN_CREATE,
  newQuick,
  quickCalls,
  quickChange,
  quickError,
  quickModel,
  quickResultText,
  runQuickCalls,
  withOffset,
  writableForeign,
} from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';

const TZ = 'Europe/Zurich';
const ALEX = 'calendar.alex';
const GOOGLE = 'calendar.family_google';

const TYPES = {
  sleep: { key: 'sleep', name: 'Sleep', icon: 'mdi:sleep', color: null, fields: [] },
  school: { key: 'school', name: 'School', icon: 'mdi:school', color: null, fields: [] },
};
const OWN = {
  [ALEX]: { name: 'Alex calendar', person: 'person.alex', types: [], default_type: 'sleep', control: true },
};
const FOREIGN = {
  [GOOGLE]: { name: 'Family', control: true },
  'calendar.readonly': { name: 'Read only', control: false },
  'calendar.nofeature': { name: 'No feature', control: true },
  'calendar.nostate': { name: 'Unknown', control: true },
};
const hass = {
  states: {
    [GOOGLE]: { state: 'off', attributes: { supported_features: 3 } },
    'calendar.readonly': { state: 'off', attributes: { supported_features: 3 } },
    'calendar.nofeature': { state: 'off', attributes: { supported_features: 2 } },
    'calendar.nostate': { state: 'off', attributes: {} },
  },
};
const ctx = {
  lang: 'en',
  locale: 'en-GB',
  timeZone: TZ,
  hour12: false,
  types: TYPES,
  calendars: OWN,
  foreign: FOREIGN,
  looks: { [ALEX]: { name: 'Alex' }, [GOOGLE]: { name: 'Family' } },
  hass,
  events: [],
  offers: [],
};
const start = '2027-01-12 10:30:00';
const change = (quick, act, value) => quickChange(quick, { act, value }, ctx);

describe('new event in a foreign calendar', () => {
  it('offers foreign calendars only with the right and the create feature', () => {
    const all = [ALEX, GOOGLE, 'calendar.readonly', 'calendar.nofeature', 'calendar.nostate', 'calendar.gone'];
    expect(writableForeign(all, ctx)).toEqual([GOOGLE]);
    expect(writableForeign([GOOGLE], { ...ctx, hass: { states: { [GOOGLE]: { attributes: {} } } } })).toEqual([]);
    expect(writableForeign([GOOGLE], { ...ctx, foreign: {} })).toEqual([]);
  });

  it('never chooses a foreign calendar by itself while one of ours is there', () => {
    expect(newQuick([ALEX, GOOGLE], ctx, start).chosen).toEqual([ALEX]);
    expect(newQuick([ALEX, GOOGLE], ctx, start, new Set([ALEX])).chosen).toEqual([ALEX]);
    expect(newQuick([GOOGLE], ctx, start).chosen).toEqual([GOOGLE]);
  });

  it('shows no type or fields for only a foreign calendar, and the title on top', () => {
    const quick = newQuick([GOOGLE], ctx, start);
    expect(quickModel(quick, ctx)).toMatchObject({
      types: [],
      fields: [],
      presence: null,
      canCreateType: false,
      titleTop: true,
      foreignNote: '',
    });
    expect(quickError(quick, ctx)).toBe('error_title');
    expect(quickError(change(quick, 'summary', 'Dentist'), ctx)).toBeNull();
  });

  it('keeps the form of ours, and says where type and fields are kept, with both', () => {
    const ours = newQuick([ALEX, GOOGLE], ctx, start);
    expect(quickModel(ours, ctx)).toMatchObject({ titleTop: false, foreignNote: '' });
    expect(quickModel(ours, ctx).types).toHaveLength(2);
    const both = change(ours, 'who', GOOGLE);
    expect(both.chosen).toEqual([ALEX, GOOGLE]);
    const model = quickModel(both, ctx);
    expect(model.types).toHaveLength(2);
    expect(model).toMatchObject({ titleTop: true, foreignNote: 'Type and fields are only kept in Alex.' });
    expect(quickError(both, ctx)).toBe('error_title');
  });

  it('drops type and taken-over event when only a foreign calendar stays', () => {
    let quick = change(newQuick([ALEX, GOOGLE], ctx, start), 'who', GOOGLE);
    quick = change(quick, 'who', ALEX);
    expect(quick).toMatchObject({ chosen: [GOOGLE], type: undefined, source: null });
  });

  it('sends the exact message for a timed event', () => {
    let quick = change(newQuick([GOOGLE], ctx, start), 'summary', ' Dentist ');
    quick = change(change(quick, 'location', 'Main street'), 'description', 'Bring the card');
    expect(quickCalls(quick, ctx)).toEqual([
      {
        entity: GOOGLE,
        service: FOREIGN_CREATE,
        data: {
          dtstart: '2027-01-12T10:30:00+01:00',
          dtend: '2027-01-12T11:30:00+01:00',
          summary: 'Dentist',
          description: 'Bring the card',
          location: 'Main street',
        },
      },
    ]);
  });

  it('sends dates for an all-day event, the end being the day after the last', () => {
    let quick = change(change(newQuick([GOOGLE], ctx, start), 'summary', 'Trip'), 'all_day');
    quick = change(quick, 'end_date', '2027-01-13');
    expect(quickCalls(quick, ctx)[0].data).toEqual({ dtstart: '2027-01-12', dtend: '2027-01-14', summary: 'Trip' });
  });

  it('sends the repetition; a zoned event ends it in UTC, an all-day one on a date', () => {
    let quick = change(newQuick([GOOGLE], ctx, start), 'summary', 'Choir');
    quick = change(quick, 'repeat', 'weekly');
    quick = change(quick, 'until', '2027-02-26');
    expect(quickCalls(quick, ctx)[0].data.rrule).toBe('FREQ=WEEKLY;BYDAY=TU;UNTIL=20270226T225959Z');
    const allDay = change(quick, 'all_day');
    expect(quickCalls(allDay, ctx)[0].data.rrule).toBe('FREQ=WEEKLY;BYDAY=TU;UNTIL=20270226');
  });

  it('sends monthly and yearly rules, every n and after n times', () => {
    // 12 January 2027 is the second Tuesday.
    let quick = change(newQuick([GOOGLE], ctx, start), 'summary', 'Choir');
    expect(quickCalls(change(quick, 'repeat', 'monthly'), ctx)[0].data.rrule).toBe('FREQ=MONTHLY');
    expect(quickCalls(change(quick, 'repeat', 'yearly'), ctx)[0].data.rrule).toBe('FREQ=YEARLY');
    quick = change(change(quick, 'repeat', 'monthly'), 'monthly', 'nth');
    quick = change(change(change(quick, 'interval', '2'), 'ends', 'count'), 'count', '6');
    expect(quickCalls(quick, ctx)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=2;BYDAY=2TU;COUNT=6');
    const last = change(change(change(quick, 'day', '2027-01-26'), 'monthly', 'last'), 'ends', 'until');
    const until = change(last, 'until', '2027-06-30');
    expect(quickCalls(until, ctx)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=2;BYDAY=-1TU;UNTIL=20270630T215959Z');
    expect(quickCalls(change(until, 'all_day'), ctx)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=2;BYDAY=-1TU;UNTIL=20270630');
  });

  it('takes the offset of the day over a clock change', () => {
    // 28 March 2027: Zurich goes from +01:00 to +02:00 at 02:00.
    expect(withOffset('2027-03-28 01:30:00', TZ)).toBe('2027-03-28T01:30:00+01:00');
    expect(withOffset('2027-03-28 03:30:00', TZ)).toBe('2027-03-28T03:30:00+02:00');
    const form = { all_day: false, start: '2027-03-28 01:30:00', end: '2027-03-28 03:30:00', summary: 'Night', repeat: 'never' };
    expect(foreignEvent(form, ctx)).toEqual({
      dtstart: '2027-03-28T01:30:00+01:00',
      dtend: '2027-03-28T03:30:00+02:00',
      summary: 'Night',
    });
    expect(withOffset('2027-01-12 10:00:00', 'America/St_Johns')).toBe('2027-01-12T10:00:00-03:30');
  });

  it('sends ours through the action and the foreign one through the command, without our type', async () => {
    let quick = change(newQuick([ALEX, GOOGLE], ctx, start), 'who', GOOGLE);
    quick = change(quick, 'summary', 'Dentist');
    const calls = quickCalls(quick, ctx);
    expect(calls.map((c) => [c.entity, c.service])).toEqual([
      [ALEX, 'create_event'],
      [GOOGLE, FOREIGN_CREATE],
    ]);
    expect(JSON.stringify(calls[1].data)).not.toMatch(/event_type|fields|presence/);
    const sent = [];
    const result = await runQuickCalls(calls, async (message) => {
      sent.push(message);
      return { response: { uid: 'x' } };
    });
    expect(result).toEqual({ created: [ALEX, GOOGLE], failed: [], unlinked: [] });
    expect(sent[0]).toMatchObject({ type: 'call_service', service: 'create_event', return_response: true });
    expect(sent[1]).toEqual({ type: FOREIGN_CREATE, entity_id: GOOGLE, event: calls[1].data });
  });

  it('keeps what worked and names the calendar that failed', async () => {
    let quick = change(newQuick([ALEX, GOOGLE], ctx, start), 'who', GOOGLE);
    quick = change(quick, 'summary', 'Dentist');
    const calls = quickCalls(quick, ctx);
    const result = await runQuickCalls(calls, async (message) => {
      if (message.type === FOREIGN_CREATE) throw new Error('Quota exceeded');
      return {};
    });
    expect(result.created).toEqual([ALEX]);
    expect(result.failed.map((f) => f.call.entity)).toEqual([GOOGLE]);
    expect(quickResultText(result, calls.length, ctx)).toBe('Not changed in Family: Quota exceeded');
  });

  it('behaves as before for a calendar of ours', () => {
    const quick = newQuick([ALEX], ctx, start);
    expect(quickModel(quick, ctx)).toMatchObject({ titleTop: false, foreignNote: '' });
    expect(quickError(quick, ctx)).toBeNull();
    expect(quickCalls(quick, ctx)[0].service).toBe('create_event');
  });
});
