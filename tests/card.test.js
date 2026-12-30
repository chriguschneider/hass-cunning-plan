// The bundled card in Node: pure helpers and version sync. No browser.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CARD_DEFAULTS,
  CARD_TAG,
  CARD_VERSION,
  TEXTS,
  TypedCalendarCard,
  addDays,
  dayKey,
  dayTitle,
  editorData,
  editorSchema,
  eventTimeText,
  eventView,
  fieldEntries,
  groupByDay,
  normalizeConfig,
  normalizeEvent,
  planDiffers,
  progressState,
  renderDays,
  renderEvent,
  schemaNames,
  shouldReload,
  startOfDay,
  stubConfig,
  t,
  textLanguage,
  displayContext,
  timeWindow,
  typeInfo,
  typeOptions,
  applyFormChange,
  buttonAttributes,
  dialogTitle,
  dialogTitleAttributes,
  buildRrule,
  canControl,
  createData,
  errorText,
  fieldSchema,
  formError,
  formFromEvent,
  formLabel,
  formSchema,
  lifecycleActions,
  lifecycleCall,
  newForm,
  parseRrule,
  repeatChoices,
  scopeChoices,
  serviceMessage,
  updateChanges,
  weekdayOf,
  withScope,
} from '../custom_components/typed_calendar/frontend/typed-calendar-card.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const TZ = 'Europe/Zurich';
const EN = { lang: 'en', locale: 'en-GB', timeZone: TZ, hour12: false };
const DE = { lang: 'de', locale: 'de-CH', timeZone: TZ, hour12: false };
const ALEX = 'calendar.alex';

const TYPES = {
  sleep: {
    key: 'sleep',
    name: 'Sleep',
    icon: 'mdi:sleep',
    color: '#3f51b5',
    auto_done: false,
    fields: [
      { key: 'person', name: 'Person', kind: 'person', options: [] },
      { key: 'room', name: 'Room', kind: 'area', options: [] },
      { key: 'quality', name: 'Quality', kind: 'choice', options: ['good', 'bad'] },
    ],
  },
  school: { key: 'school', name: 'School', icon: null, color: null, auto_done: true, fields: [] },
};

const HASS = {
  states: { 'person.alex': { state: 'home', attributes: { friendly_name: 'Alex' } } },
  areas: { front_lawn: { area_id: 'front_lawn', name: 'Front lawn' } },
};

function event(raw) {
  return normalizeEvent(
    {
      summary: 'Sleep',
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      event_type: 'sleep',
      progress: 'planned',
      fields: {},
      ...raw,
    },
    ALEX,
    TZ,
  );
}

const at = (iso) => new Date(iso);

describe('metadata', () => {
  it('keeps CARD_VERSION, package.json and manifest.json in sync', () => {
    const pkg = JSON.parse(read('package.json'));
    const manifest = JSON.parse(read('custom_components/typed_calendar/manifest.json'));
    expect(CARD_VERSION).toBe(pkg.version);
    expect(CARD_VERSION).toBe(manifest.version);
  });

  it('uses a valid custom element name', () => {
    expect(CARD_TAG).toMatch(/^[a-z][a-z0-9._]*-[a-z0-9._-]*$/);
  });

  it('loads in Node without defining an element', () => {
    expect(globalThis.customCards).toBeUndefined();
  });
});

describe('days', () => {
  it('finds the day of an instant in the time zone', () => {
    expect(dayKey(at('2027-01-11T23:30:00Z'), TZ)).toBe('2027-01-12');
    expect(dayKey(at('2027-01-11T22:30:00Z'), TZ)).toBe('2027-01-11');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('starts a day at local midnight, also around a clock change', () => {
    expect(startOfDay('2027-01-12', TZ).toISOString()).toBe('2027-01-11T23:00:00.000Z');
    expect(startOfDay('2027-03-28', TZ).toISOString()).toBe('2027-03-27T23:00:00.000Z');
    expect(startOfDay('2027-03-29', TZ).toISOString()).toBe('2027-03-28T22:00:00.000Z');
    expect(startOfDay('2027-10-31', TZ).toISOString()).toBe('2027-10-30T22:00:00.000Z');
  });

  it('shows days_back before and days_ahead after today', () => {
    const span = timeWindow(at('2027-01-12T10:00:00Z'), TZ, 1, 7);
    expect(span).toMatchObject({ today: '2027-01-12', firstDay: '2027-01-11', lastDay: '2027-01-19' });
    expect(span.start.toISOString()).toBe('2027-01-10T23:00:00.000Z');
    expect(span.end.toISOString()).toBe('2027-01-19T23:00:00.000Z');
  });
});

describe('events', () => {
  it('reads the API shape with type, fields, progress and plan', () => {
    const e = normalizeEvent(
      {
        summary: 'Sleep',
        start: { dateTime: '2027-01-11T21:25:00+01:00' },
        end: { dateTime: '2027-01-12T06:50:00+01:00' },
        uid: 'u1',
        recurrence_id: '20270111T210000',
        event_type: 'sleep',
        fields: { person: 'person.alex' },
        progress: 'done',
        reason: null,
        planned_start: { dateTime: '2027-01-11T21:00:00+01:00' },
        planned_end: { dateTime: '2027-01-12T07:00:00+01:00' },
      },
      ALEX,
      TZ,
    );
    expect(e).toMatchObject({
      entity: ALEX,
      uid: 'u1',
      recurrenceId: '20270111T210000',
      allDay: false,
      startDay: '2027-01-11',
      endDay: '2027-01-12',
      type: 'sleep',
      fields: { person: 'person.alex' },
      progress: 'done',
    });
    expect(e.plannedStart.toISOString()).toBe('2027-01-11T20:00:00.000Z');
  });

  it('reads an untyped event', () => {
    const e = normalizeEvent(
      { summary: 'Dentist', start: { dateTime: '2027-01-12T09:00:00+01:00' }, end: { dateTime: '2027-01-12T10:00:00+01:00' } },
      ALEX,
      TZ,
    );
    expect(e).toMatchObject({ type: null, progress: null, fields: {}, plannedStart: null });
    expect(progressState(e, at('2027-01-12T12:00:00Z'), null)).toBeNull();
    expect(typeInfo(e, TYPES)).toMatchObject({ name: '', icon: 'mdi:calendar' });
  });

  it('reads an all-day event with its exclusive end', () => {
    const e = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-14' } });
    expect(e).toMatchObject({ allDay: true, startDay: '2027-01-12', endDay: '2027-01-14' });
    expect(e.start.toISOString()).toBe('2027-01-11T23:00:00.000Z');
    expect(e.end.toISOString()).toBe('2027-01-13T23:00:00.000Z');
  });
});

describe('groupByDay', () => {
  const span = { firstDay: '2027-01-11', lastDay: '2027-01-14', today: '2027-01-12' };
  const night = event({
    summary: 'Night',
    start: { dateTime: '2027-01-11T21:00:00+01:00' },
    end: { dateTime: '2027-01-12T07:00:00+01:00' },
  });
  const earlier = event({
    summary: 'Long night',
    start: { dateTime: '2027-01-10T21:00:00+01:00' },
    end: { dateTime: '2027-01-11T07:00:00+01:00' },
  });
  const trip = event({ summary: 'Trip', start: { date: '2027-01-13' }, end: { date: '2027-01-15' } });
  const morning = event({
    summary: 'Morning',
    start: { dateTime: '2027-01-13T08:00:00+01:00' },
    end: { dateTime: '2027-01-13T09:00:00+01:00' },
  });

  it('puts an event across midnight under the day it starts', () => {
    const groups = groupByDay([night], span);
    expect(groups.map((g) => g.day)).toEqual(['2027-01-11', '2027-01-12']);
    expect(groups[0].events).toEqual([night]);
    expect(groups[1]).toMatchObject({ isToday: true, events: [] });
  });

  it('puts an event that began before the first day under the first day', () => {
    const [first] = groupByDay([earlier], span);
    expect(first.day).toBe('2027-01-11');
    expect(first.events).toEqual([earlier]);
  });

  it('shows an all-day event on every day it covers, before timed events', () => {
    const groups = groupByDay([morning, trip], span);
    expect(groups.map((g) => [g.day, g.events.map((e) => e.summary)])).toEqual([
      ['2027-01-12', []],
      ['2027-01-13', ['Trip', 'Morning']],
      ['2027-01-14', ['Trip']],
    ]);
  });

  it('always shows today and nothing past the last day', () => {
    const late = event({
      start: { dateTime: '2027-01-20T08:00:00+01:00' },
      end: { dateTime: '2027-01-20T09:00:00+01:00' },
    });
    expect(groupByDay([late], span)).toEqual([{ day: '2027-01-12', isToday: true, events: [] }]);
  });
});

describe('progress', () => {
  const e = (progress, extra = {}) =>
    event({
      progress,
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      ...extra,
    });
  const during = at('2027-01-12T08:30:00Z');
  const after = at('2027-01-12T10:00:00Z');

  it('names every state', () => {
    expect(progressState(e('planned'), during, TYPES.sleep)).toBe('planned');
    expect(progressState(e('running'), during, TYPES.sleep)).toBe('running');
    expect(progressState(e('running'), after, TYPES.sleep)).toBe('overrun');
    expect(progressState(e('done'), after, TYPES.sleep)).toBe('done');
    expect(progressState(e('skipped'), during, TYPES.sleep)).toBe('skipped');
    expect(progressState(e('planned'), after, TYPES.sleep)).toBe('not_recorded');
    expect(progressState(e('planned', { event_type: 'school' }), after, TYPES.school)).toBe('done');
  });

  it('shows the state as text and icon, not only as color', () => {
    for (const progress of ['planned', 'running', 'done', 'skipped']) {
      const view = eventView(e(progress), { ...EN, now: during, types: TYPES, hass: HASS });
      expect(view.stateText).toBe(TEXTS.en[progress]);
      expect(view.stateIcon).toMatch(/^mdi:/);
    }
    const overrun = eventView(e('running'), { ...EN, now: after, types: TYPES, hass: HASS });
    expect(overrun.stateText).toBe('Running past its end');
    const missed = eventView(e('planned'), { ...EN, now: after, types: TYPES, hass: HASS });
    expect(missed.stateText).toBe('Not recorded');
  });

  it('shows the reason of a skipped event', () => {
    const view = eventView(e('skipped', { reason: 'rain' }), { ...DE, now: during, types: TYPES, hass: HASS });
    expect(view.stateText).toBe('Ausgelassen: rain');
  });
});

describe('plan next to actual', () => {
  const done = (start, end) =>
    event({
      progress: 'done',
      start: { dateTime: start },
      end: { dateTime: end },
      planned_start: { dateTime: '2027-01-11T21:00:00+01:00' },
      planned_end: { dateTime: '2027-01-12T07:00:00+01:00' },
    });

  it('shows the plan when it differs by 5 minutes or more', () => {
    const e = done('2027-01-11T21:25:00+01:00', '2027-01-12T06:50:00+01:00');
    expect(planDiffers(e)).toBe(true);
    expect(eventTimeText(e, 'done', EN)).toBe('21:25 – 06:50 (planned 21:00 – 07:00)');
    expect(eventTimeText(e, 'done', DE)).toBe('21:25 – 06:50 (geplant 21:00 – 07:00)');
  });

  it('counts exactly 5 minutes as different', () => {
    expect(planDiffers(done('2027-01-11T21:05:00+01:00', '2027-01-12T07:00:00+01:00'))).toBe(true);
  });

  it('hides the plan under 5 minutes, without a plan and for other states', () => {
    const close = done('2027-01-11T21:04:00+01:00', '2027-01-12T07:04:00+01:00');
    expect(planDiffers(close)).toBe(false);
    expect(eventTimeText(close, 'done', EN)).toBe('21:04 – 07:04');
    const unplanned = event({
      progress: 'done',
      start: { dateTime: '2027-01-11T21:25:00+01:00' },
      end: { dateTime: '2027-01-12T06:50:00+01:00' },
    });
    expect(planDiffers(unplanned)).toBe(false);
    const running = done('2027-01-11T21:25:00+01:00', '2027-01-12T06:50:00+01:00');
    expect(eventTimeText(running, 'running', EN)).toBe('21:25 – 06:50');
  });

  it('says all day for all-day events', () => {
    const e = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-13' } });
    expect(eventTimeText(e, 'planned', EN)).toBe('All day');
    expect(eventTimeText(e, 'planned', DE)).toBe('Ganztägig');
  });
});

describe('types and fields', () => {
  it('shows names of persons and areas, and other values as they are', () => {
    const e = event({
      fields: { quality: 'good', room: 'front_lawn', person: 'person.alex', extra: 'x' },
    });
    expect(fieldEntries(e, TYPES.sleep, HASS)).toEqual([
      { key: 'person', label: 'Person', value: 'Alex' },
      { key: 'room', label: 'Room', value: 'Front lawn' },
      { key: 'quality', label: 'Quality', value: 'good' },
      { key: 'extra', label: 'extra', value: 'x' },
    ]);
  });

  it('falls back to the id of an unknown person or area and skips empty values', () => {
    const e = event({ fields: { person: 'person.sam', room: 'attic', quality: null } });
    expect(fieldEntries(e, TYPES.sleep, HASS)).toEqual([
      { key: 'person', label: 'Person', value: 'person.sam' },
      { key: 'room', label: 'Room', value: 'attic' },
    ]);
  });

  it('shows the key of an unknown type', () => {
    const e = event({ event_type: 'mowing', fields: { lawn: 'front' } });
    expect(typeInfo(e, TYPES)).toMatchObject({ name: 'mowing', icon: 'mdi:calendar-question', color: null });
    expect(fieldEntries(e, typeInfo(e, TYPES).def, HASS)).toEqual([
      { key: 'lawn', label: 'lawn', value: 'front' },
    ]);
  });

  it('uses icon and color of a known type', () => {
    expect(typeInfo(event({}), TYPES)).toMatchObject({ name: 'Sleep', icon: 'mdi:sleep', color: '#3f51b5' });
  });
});

describe('texts', () => {
  it('has every English text in German', () => {
    expect(Object.keys(TEXTS.de).sort()).toEqual(Object.keys(TEXTS.en).sort());
  });

  it('follows the Home Assistant language', () => {
    expect(textLanguage({ locale: { language: 'de-CH' } })).toBe('de');
    expect(textLanguage({ language: 'de' })).toBe('de');
    expect(textLanguage({ locale: { language: 'fr' } })).toBe('en');
    expect(textLanguage(undefined)).toBe('en');
    expect(t('de', 'load_error', { entity: ALEX })).toBe('calendar.alex konnte nicht geladen werden.');
    expect(t('en', 'nothing')).toBe('Nothing planned');
  });

  it('reads time zone and 12/24 h from the profile', () => {
    const hass = { locale: { language: 'de', time_zone: 'server', time_format: '24' }, config: { time_zone: TZ } };
    expect(displayContext(hass)).toEqual({ lang: 'de', locale: 'de', timeZone: TZ, hour12: false });
    expect(displayContext({ locale: { language: 'en', time_zone: 'local', time_format: '12' } })).toMatchObject({
      timeZone: undefined,
      hour12: true,
    });
  });

  it('marks today in the day title', () => {
    expect(dayTitle('2027-01-12', true, EN)).toBe('Today · Tuesday 12 January');
    expect(dayTitle('2027-01-12', false, DE)).toBe('Dienstag, 12. Januar');
  });
});

// A document that records what is written and refuses innerHTML.
function fakeDocument() {
  const createElement = (tag) => {
    const node = {
      tagName: tag,
      className: '',
      children: [],
      attributes: {},
      style: {},
      text: undefined,
      setAttribute(name, value) {
        this.attributes[name] = String(value);
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      get textContent() {
        return this.text ?? this.children.map((c) => c.textContent).join('');
      },
      set textContent(value) {
        this.text = String(value);
        this.children = [];
      },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() {
        throw new Error('innerHTML read');
      },
      set() {
        throw new Error('innerHTML written');
      },
    });
    return node;
  };
  return { createElement };
}

function walk(node) {
  return [node, ...node.children.flatMap(walk)];
}

describe('rendering', () => {
  const now = at('2027-01-12T08:30:00Z');
  const ctx = { ...EN, now, types: TYPES, hass: HASS };

  it('writes untrusted text with textContent only', () => {
    const html = '<img src=x onerror="alert(1)">';
    const e = event({
      summary: html,
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      fields: { quality: '<b>bold</b>' },
      progress: 'skipped',
      reason: '<script>x</script>',
    });
    const row = renderEvent(fakeDocument(), eventView(e, ctx));
    const nodes = walk(row);
    expect(nodes.some((n) => n.className === 'title' && n.text === html)).toBe(true);
    expect(nodes.some((n) => n.text === '<b>bold</b>')).toBe(true);
    expect(nodes.some((n) => n.text === 'Skipped: <script>x</script>')).toBe(true);
    expect(nodes.every((n) => ['div', 'span', 'ha-icon'].includes(n.tagName))).toBe(true);
    expect(row.attributes['data-progress']).toBe('skipped');
  });

  it('colors the type icon and shows calendar names for several calendars', () => {
    const e = event({
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
    });
    const hass = { ...HASS, states: { ...HASS.states, [ALEX]: { attributes: { friendly_name: 'Alex' } } } };
    const view = eventView(e, { ...ctx, hass, showCalendar: true });
    expect(view.fields[0]).toEqual({ key: '', label: '', value: 'Alex' });
    const icon = renderEvent(fakeDocument(), view).children[0];
    expect(icon.attributes.icon).toBe('mdi:sleep');
    expect(icon.style.color).toBe('#3f51b5');
  });

  it('marks the first event of today that is not over as now', () => {
    const past = event({
      summary: 'Past',
      start: { dateTime: '2027-01-12T07:00:00+01:00' },
      end: { dateTime: '2027-01-12T08:00:00+01:00' },
    });
    const next = event({
      summary: 'Next',
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
    });
    const groups = groupByDay([past, next], { firstDay: '2027-01-11', lastDay: '2027-01-13', today: '2027-01-12' });
    const [today] = renderDays(fakeDocument(), groups, ctx);
    const marked = walk(today).filter((n) => 'data-now' in n.attributes);
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toContain('Next');
    expect(today.className).toBe('day today');
  });

  it('marks the day title when today is empty', () => {
    const [today] = renderDays(fakeDocument(), [{ day: '2027-01-12', isToday: true, events: [] }], ctx);
    expect(today.children[0].attributes).toHaveProperty('data-now');
    expect(today.children[1].textContent).toBe('Nothing planned');
  });
});

describe('config', () => {
  it('fills in the defaults', () => {
    expect(normalizeConfig({ entities: [ALEX] })).toEqual({
      entities: [ALEX],
      title: '',
      days_back: 1,
      days_ahead: 7,
      types: [],
      views: ['month', 'week', 'day', 'list'],
      default_view: 'list',
    });
    expect(normalizeConfig({ entity: ALEX }).entities).toEqual([ALEX]);
    expect(normalizeConfig({ entities: ALEX, days_back: 0, types: ['sleep'] })).toMatchObject({
      entities: [ALEX],
      days_back: 0,
      types: ['sleep'],
    });
  });

  it('rejects wrong values', () => {
    expect(() => normalizeConfig(null)).toThrow(/mapping/);
    expect(() => normalizeConfig({ entities: [1] })).toThrow(/entities/);
    expect(() => normalizeConfig({ entities: [ALEX], days_ahead: -1 })).toThrow(/days_ahead/);
    expect(() => normalizeConfig({ entities: [ALEX], days_back: 'x' })).toThrow(/days_back/);
    expect(() => normalizeConfig({ entities: [ALEX], types: 'sleep' })).toThrow(/types/);
  });

  it('takes editor and runtime defaults from one place', () => {
    const runtime = normalizeConfig({ entities: [] });
    const editor = editorData({ entities: [] });
    for (const [key, value] of Object.entries(CARD_DEFAULTS)) {
      expect(runtime[key]).toBe(value);
      expect(editor[key]).toBe(value);
    }
    expect(editorData({ days_back: 3 }).days_back).toBe(3);
  });

  it('has an editor field for every key of the stub config and every default', () => {
    const hass = {
      entities: {
        'calendar.sam': { platform: 'typed_calendar' },
        [ALEX]: { platform: 'typed_calendar' },
        'calendar.other': { platform: 'local_calendar' },
      },
    };
    const stub = stubConfig(hass);
    expect(stub.entities).toEqual([ALEX]);
    expect(TypedCalendarCard.getStubConfig(hass)).toEqual(stub);
    expect(normalizeConfig(stub)).toBeTruthy();
    const names = schemaNames(editorSchema());
    for (const key of [...Object.keys(stub), ...Object.keys(CARD_DEFAULTS), 'title', 'types']) {
      expect(names).toContain(key);
    }
    expect(stubConfig(undefined).entities).toEqual([]);
  });

  it('offers known types and keeps chosen unknown ones', () => {
    expect(typeOptions(TYPES, ['mowing'])).toEqual([
      { value: 'sleep', label: 'Sleep' },
      { value: 'school', label: 'School' },
      { value: 'mowing', label: 'mowing' },
    ]);
  });
});

describe('shouldReload', () => {
  const hass = (revision, other = 'on') => ({
    states: { [ALEX]: { state: 'off', attributes: { revision } }, 'light.x': { state: other } },
  });

  it('reloads when a revision changes, not on other state changes', () => {
    expect(shouldReload(undefined, hass(1), [ALEX])).toBe(true);
    expect(shouldReload(hass(1), hass(1, 'off'), [ALEX])).toBe(false);
    expect(shouldReload(hass(1), hass(2), [ALEX])).toBe(true);
    expect(shouldReload(hass(1), { states: {} }, [ALEX])).toBe(true);
  });
});

// --- Editing -------------------------------------------------------------

const EDIT_TYPES = {
  ...TYPES,
  nap: {
    key: 'nap',
    name: 'Nap',
    icon: 'mdi:sleep',
    color: null,
    auto_done: false,
    fields: [
      { key: 'person', name: 'Person', kind: 'person', options: [] },
      { key: 'mood', name: 'Mood', kind: 'text', options: [] },
    ],
  },
};
const CALENDARS = {
  [ALEX]: { name: 'Alex', types: ['sleep', 'nap'], default_type: 'sleep', control: true },
  'calendar.school': { name: 'School', types: ['school'], default_type: null, control: true },
  'calendar.sam': { name: 'Sam', types: [], default_type: null, control: false },
};
const EDIT = { lang: 'en', locale: 'en-GB', timeZone: TZ, types: EDIT_TYPES, calendars: CALENDARS };
const NOW = at('2027-01-12T08:20:00Z');

describe('repetition rules', () => {
  it('reads and builds the rules the form can show (round trip)', () => {
    const rules = [
      ['FREQ=DAILY', false, { repeat: 'daily', weekdays: [], until: '' }],
      ['FREQ=DAILY;UNTIL=20270131T235959', false, { repeat: 'daily', weekdays: [], until: '2027-01-31' }],
      ['FREQ=WEEKLY;BYDAY=MO,WE,FR', false, { repeat: 'weekly', weekdays: ['MO', 'WE', 'FR'], until: '' }],
      ['FREQ=WEEKLY;BYDAY=SA;UNTIL=20270630', true, { repeat: 'weekly', weekdays: ['SA'], until: '2027-06-30' }],
    ];
    for (const [rule, allDay, form] of rules) {
      expect(parseRrule(rule)).toEqual(form);
      expect(buildRrule(form, allDay)).toBe(rule);
      expect(parseRrule(buildRrule(form, allDay))).toEqual(form);
    }
    expect(parseRrule(null)).toEqual({ repeat: 'never', weekdays: [], until: '' });
    expect(buildRrule({ repeat: 'never' }, false)).toBe('');
  });

  it('reads any key order, INTERVAL=1 and any weekday order', () => {
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=1;UNTIL=20270131T235959;BYDAY=FR,MO')).toEqual({
      repeat: 'weekly',
      weekdays: ['MO', 'FR'],
      until: '2027-01-31',
    });
  });

  it('keeps every other rule as custom', () => {
    for (const rule of [
      'FREQ=DAILY;COUNT=5',
      'FREQ=DAILY;INTERVAL=2',
      'FREQ=WEEKLY',
      'FREQ=WEEKLY;BYDAY=1MO',
      'FREQ=MONTHLY;BYMONTHDAY=1',
      'FREQ=DAILY;UNTIL=20270131T235959Z',
      'FREQ=DAILY;UNTIL=20270131T210000',
      'FREQ=WEEKLY;BYDAY=MO;WKST=SU',
      'FREQ=DAILY;FREQ=DAILY',
      'garbage',
    ]) {
      expect(parseRrule(rule).repeat).toBe('custom');
    }
  });

  it('knows the weekday of a day', () => {
    expect(weekdayOf('2027-01-04')).toBe('MO');
    expect(weekdayOf('2027-01-10')).toBe('SU');
  });
});

describe('form', () => {
  it('has the matching input for each field kind', () => {
    const [person, room, quality] = EDIT_TYPES.sleep.fields;
    expect(fieldSchema(person)).toEqual({
      name: 'field_person',
      selector: { entity: { filter: { domain: 'person' } } },
    });
    expect(fieldSchema(room)).toEqual({ name: 'field_room', selector: { area: {} } });
    expect(fieldSchema(quality)).toEqual({
      name: 'field_quality',
      selector: {
        select: {
          mode: 'dropdown',
          options: [
            { value: 'good', label: 'good' },
            { value: 'bad', label: 'bad' },
          ],
        },
      },
    });
    expect(fieldSchema(EDIT_TYPES.nap.fields[1])).toEqual({ name: 'field_mood', selector: { text: {} } });
    const kept = fieldSchema(quality, 'awful').selector.select.options.map((o) => o.value);
    expect(kept).toEqual(['good', 'bad', 'awful']);
  });

  it('preselects the default type and starts at the next full hour', () => {
    expect(newForm(ALEX, EDIT, NOW)).toMatchObject({
      calendar: ALEX,
      type: 'sleep',
      all_day: false,
      start: '2027-01-12 10:00:00',
      end: '2027-01-12 11:00:00',
      repeat: 'never',
    });
    expect(newForm('calendar.school', EDIT, NOW).type).toBe('school');
    expect(newForm('calendar.sam', EDIT, NOW).type).toBeUndefined();
  });

  it('shows the type fields and hides the type when the calendar allows only one', () => {
    const names = (form, opts) => schemaNames(formSchema(form, EDIT, opts));
    const alex = newForm(ALEX, EDIT, NOW);
    expect(names(alex)).toEqual([
      'type',
      'summary',
      'field_person',
      'field_room',
      'field_quality',
      'all_day',
      'start',
      'end',
      'repeat',
      'description',
    ]);
    const school = newForm('calendar.school', EDIT, NOW);
    expect(names(school)).not.toContain('type');
    expect(names(school, { calendars: [ALEX, 'calendar.school'] })[0]).toBe('calendar');
    expect(names({ ...alex, all_day: true, repeat: 'weekly' })).toEqual(
      expect.arrayContaining(['start_date', 'end_date', 'weekdays', 'until']),
    );
    expect(names({ ...alex, repeat: 'custom' })).not.toContain('repeat');
  });

  it('labels fields by their own name and the rest in the user language', () => {
    const form = { type: 'sleep' };
    expect(formLabel({ name: 'field_room' }, EDIT, form)).toBe('Room');
    expect(formLabel({ name: 'start_date' }, { ...EDIT, lang: 'de' }, form)).toBe('Beginn');
    expect(formLabel({ name: 'repeat' }, EDIT, form)).toBe('Repeat');
  });

  it('keeps the values of fields both types have when the type changes', () => {
    const before = { ...newForm(ALEX, EDIT, NOW), field_person: 'person.alex', field_quality: 'good' };
    const after = applyFormChange(before, { ...before, type: 'nap' }, EDIT);
    expect(after.field_person).toBe('person.alex');
    expect('field_quality' in after).toBe(false);
  });

  it('brings the default type of another calendar and the weekday of the start', () => {
    const before = newForm(ALEX, EDIT, NOW);
    expect(applyFormChange(before, { ...before, calendar: 'calendar.school' }, EDIT).type).toBe('school');
    expect(applyFormChange(before, { ...before, repeat: 'weekly' }, EDIT).weekdays).toEqual(['TU']);
  });

  it('takes the days of the times when switching to all day', () => {
    const before = { ...newForm(ALEX, EDIT, NOW), start: '2027-01-12 22:00:00', end: '2027-01-14 00:00:00' };
    const after = applyFormChange(before, { ...before, all_day: true }, EDIT);
    expect(after).toMatchObject({ start_date: '2027-01-12', end_date: '2027-01-13' });
  });

  it('refuses an end before the start', () => {
    const form = newForm(ALEX, EDIT, NOW);
    expect(formError(form)).toBeNull();
    expect(formError({ ...form, end: '2027-01-12 09:00:00' })).toBe('error_end_before_start');
    expect(formError({ ...form, end: form.start })).toBe('error_end_before_start');
    expect(formError({ ...form, end: '' })).toBe('error_time_required');
    const allDay = { ...form, all_day: true, start_date: '2027-01-12', end_date: '2027-01-12' };
    expect(formError(allDay)).toBeNull();
    expect(formError({ ...allDay, end_date: '2027-01-11' })).toBe('error_end_before_start');
    expect(formError({ ...form, repeat: 'weekly', weekdays: [] })).toBe('error_weekdays');
    expect(formError({ ...form, repeat: 'daily', until: '2027-01-11' })).toBe('error_until');
  });
});

describe('data sent', () => {
  const series = event({
    uid: 'u1',
    recurrence_id: '20270112T090000',
    rrule: 'FREQ=DAILY',
    fields: { person: 'person.alex', quality: 'good' },
    description: 'Front lawn',
  });

  it('creates an event with type, fields, times and repetition', () => {
    const form = {
      ...newForm(ALEX, EDIT, NOW),
      field_person: 'person.alex',
      field_quality: '',
      repeat: 'weekly',
      weekdays: ['TU', 'TH'],
      until: '2027-02-28',
    };
    expect(createData(form, EDIT)).toEqual({
      start_date_time: '2027-01-12 10:00:00',
      end_date_time: '2027-01-12 11:00:00',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20270228T235959',
      event_type: 'sleep',
      fields: { person: 'person.alex' },
    });
    const allDay = {
      ...form,
      all_day: true,
      start_date: '2027-01-12',
      end_date: '2027-01-13',
      repeat: 'never',
      summary: ' Holiday ',
    };
    expect(createData(allDay, EDIT)).toMatchObject({
      start_date: '2027-01-12',
      end_date: '2027-01-14',
      summary: 'Holiday',
    });
    expect(createData(allDay, EDIT)).not.toHaveProperty('rrule');
  });

  it('reads an event into the form in the server time zone', () => {
    expect(formFromEvent(series, EDIT)).toMatchObject({
      calendar: ALEX,
      type: 'sleep',
      start: '2027-01-12 09:00:00',
      end: '2027-01-12 10:00:00',
      repeat: 'daily',
      description: 'Front lawn',
      field_person: 'person.alex',
      field_quality: 'good',
    });
    const allDay = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-14' } });
    expect(formFromEvent(allDay, EDIT)).toMatchObject({
      all_day: true,
      start_date: '2027-01-12',
      end_date: '2027-01-13',
    });
  });

  it('sends only what changed, and nothing when nothing did', () => {
    const initial = formFromEvent(series, EDIT);
    expect(updateChanges(initial, { ...initial }, series, EDIT)).toEqual({
      data: {},
      timesChanged: false,
      repeatChanged: false,
    });
    const form = { ...initial, field_quality: undefined, summary: 'Night' };
    expect(updateChanges(initial, form, series, EDIT).data).toEqual({
      summary: 'Night',
      fields: { quality: null },
    });
  });

  it('removes the fields the new type does not have', () => {
    const initial = formFromEvent(series, EDIT);
    const form = applyFormChange(initial, { ...initial, type: 'nap', field_mood: 'calm' }, EDIT);
    expect(updateChanges(initial, form, series, EDIT).data).toEqual({
      event_type: 'nap',
      fields: { person: 'person.alex', mood: 'calm', quality: null },
    });
  });

  it('sends both times and a new rule when they change', () => {
    const initial = formFromEvent(series, EDIT);
    const form = { ...initial, end: '2027-01-12 11:00:00', repeat: 'weekly', weekdays: ['TU'] };
    expect(updateChanges(initial, form, series, EDIT)).toEqual({
      data: {
        start_date_time: '2027-01-12 09:00:00',
        end_date_time: '2027-01-12 11:00:00',
        rrule: 'FREQ=WEEKLY;BYDAY=TU',
      },
      timesChanged: true,
      repeatChanged: true,
    });
  });

  it('never sends a rule it could not read', () => {
    const custom = event({ uid: 'u2', recurrence_id: '20270112T090000', rrule: 'FREQ=MONTHLY;BYMONTHDAY=12' });
    const initial = formFromEvent(custom, EDIT);
    expect(initial.repeat).toBe('custom');
    expect(repeatChoices(custom)).toEqual([]);
    const form = { ...initial, end: '2027-01-12 11:00:00' };
    expect(updateChanges(initial, form, custom, EDIT).data).not.toHaveProperty('rrule');
  });

  it('asks which occurrences of a series, and offers only what fits', () => {
    expect(scopeChoices(event({ uid: 'single' }))).toEqual([]);
    expect(scopeChoices(series)).toEqual(['this', 'future', 'all']);
    expect(scopeChoices(series, { timesChanged: true })).toEqual(['this', 'future']);
    expect(scopeChoices(series, { repeatChanged: true })).toEqual(['future', 'all']);
    expect(repeatChoices(series)).toEqual(['daily', 'weekly']);
    expect(repeatChoices(null)).toEqual(['never', 'daily', 'weekly']);
  });

  it('names the occurrences for each scope', () => {
    const data = { summary: 'Night' };
    expect(withScope(data, series, 'this')).toEqual({
      uid: 'u1',
      recurrence_id: '20270112T090000',
      summary: 'Night',
    });
    expect(withScope(data, series, 'future')).toEqual({
      uid: 'u1',
      recurrence_id: '20270112T090000',
      recurrence_range: 'THISANDFUTURE',
      summary: 'Night',
    });
    expect(withScope(data, series, 'all')).toEqual({ uid: 'u1', summary: 'Night' });
    expect(withScope({}, event({ uid: 'single' }), null)).toEqual({ uid: 'single' });
  });

  it('calls the integration action on the calendar', () => {
    expect(serviceMessage('delete_event', ALEX, { uid: 'u1' })).toEqual({
      type: 'call_service',
      domain: 'typed_calendar',
      service: 'delete_event',
      service_data: { uid: 'u1' },
      target: { entity_id: ALEX },
    });
  });

  it('shows the error Home Assistant gave', () => {
    const err = { code: 'service_validation_error', message: 'Quality must be good or bad' };
    expect(errorText(err, 'en')).toBe('Quality must be good or bad');
    expect(errorText({}, 'de')).toBe(TEXTS.de.error_unknown);
  });
});

describe('progress buttons', () => {
  it('offers start and skip for planned, finish for running, nothing else', () => {
    const actions = (progress) => lifecycleActions(event({ uid: 'u1', progress }));
    expect(actions('planned')).toEqual(['start', 'skip']);
    expect(actions('running')).toEqual(['finish']);
    expect(actions('done')).toEqual([]);
    expect(actions('skipped')).toEqual([]);
    expect(actions(null)).toEqual([]);
    expect(lifecycleActions(event({ progress: 'planned' }))).toEqual([]);
    expect(lifecycleActions(null)).toEqual([]);
  });

  it('reports exactly this occurrence, with the reason for skipping', () => {
    const occurrence = event({ uid: 'u1', recurrence_id: '20270112T090000' });
    expect(lifecycleCall(occurrence, 'start')).toEqual({
      service: 'start_event',
      data: { uid: 'u1', recurrence_id: '20270112T090000' },
    });
    expect(lifecycleCall(event({ uid: 'u1' }), 'finish', 'ignored')).toEqual({
      service: 'finish_event',
      data: { uid: 'u1' },
    });
    expect(lifecycleCall(event({ uid: 'u1' }), 'skip', ' Rain ')).toEqual({
      service: 'skip_event',
      data: { uid: 'u1', reason: 'Rain' },
    });
    expect(lifecycleCall(event({ uid: 'u1' }), 'skip', '').data).toEqual({ uid: 'u1' });
  });
});

describe('permissions', () => {
  it('lets only users who may control a calendar edit its events', () => {
    expect(canControl(CALENDARS, ALEX)).toBe(true);
    expect(canControl(CALENDARS, 'calendar.sam')).toBe(false);
    expect(canControl(CALENDARS, 'calendar.unknown')).toBe(false);
    const ctx = { ...EN, now: NOW, types: TYPES };
    const editable = (entity, calendars) =>
      eventView({ ...event({ uid: 'u1' }), entity, index: 0 }, { ...ctx, calendars }).editable;
    expect(editable(ALEX, CALENDARS)).toBe(true);
    expect(editable('calendar.sam', CALENDARS)).toBe(false);
    expect(editable(ALEX, undefined)).toBe(false);
  });
});

describe('dialog title and buttons', () => {
  it('sets the title for the new and the old ha-dialog', () => {
    expect(dialogTitle('New event')).toEqual({ headerTitle: 'New event', heading: 'New event' });
    expect(dialogTitleAttributes('New event')).toEqual({ 'header-title': 'New event', heading: 'New event' });
  });

  it('keeps the primary button strong (no appearance)', () => {
    const attrs = buttonAttributes({ primary: true });
    expect(attrs).not.toHaveProperty('appearance');
    expect(attrs).toHaveProperty('raised');
  });

  it('makes Cancel and Back plain', () => {
    expect(buttonAttributes({ plain: true })).toEqual({ appearance: 'plain' });
  });

  it('makes other actions weaker than the primary button', () => {
    expect(buttonAttributes()).toEqual({ appearance: 'filled' });
  });

  it('keeps Delete red but weaker than Save', () => {
    expect(buttonAttributes({ danger: true })).toEqual({ variant: 'danger', appearance: 'filled' });
  });
});
