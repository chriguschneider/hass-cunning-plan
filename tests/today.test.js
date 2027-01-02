// The tab Today of the calendar page (issue #112) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeEvent } from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';
import {
  CunningPlanToday,
  TODAY_STYLE,
  TODAY_TAG,
  TODAY_TEXTS,
  clockText,
  emptyModel,
  isNow,
  needsCalls,
  renderToday,
  shownCalendars,
  todayModel,
  timeColumnChars,
  todaySpan,
  todayText,
} from '../custom_components/cunning_plan/frontend/cunning-plan-today.js';

const TZ = 'Europe/Zurich';

// An invented household: Alex has two calendars, Sam and Mia one each, the
// family and the garden calendars have no person.
const CALENDARS = {
  'calendar.alex_school': { name: 'Alex school', person: 'person.alex', color: '#c2185b' },
  'calendar.alex_sport': { name: 'Alex sport', person: 'person.alex', color: '#c2185b' },
  'calendar.sam': { name: 'Sam', person: 'person.sam', color: '#00796b' },
  'calendar.mia': { name: 'Mia', person: 'person.mia', color: '#5e35b1' },
  'calendar.family': { name: 'Family', icon: 'mdi:home', color: '#546e7a' },
  'calendar.garden': { name: 'Garden', icon: 'mdi:flower', color: '#689f38' },
};
const ENTITIES = Object.keys(CALENDARS);

const TYPES = {
  piano: { key: 'piano', name: 'Piano', icon: 'mdi:piano' },
  library: { key: 'library', name: 'Library', icon: 'mdi:bookshelf' },
  swimming: { key: 'swimming', name: 'Swimming', icon: 'mdi:swim' },
  football: { key: 'football', name: 'Football', icon: 'mdi:soccer' },
};

const person = (name) => ({ state: 'home', attributes: { friendly_name: name, entity_picture: `/local/${name}.png` } });

function hass({ language = 'en', timeFormat = '24', admin = true } = {}) {
  return {
    language,
    locale: { language, time_zone: 'server', time_format: timeFormat },
    config: { time_zone: TZ },
    user: { is_admin: admin },
    states: { 'person.alex': person('Alex'), 'person.sam': person('Sam'), 'person.mia': person('Mia') },
  };
}

let uid = 0;
/** A timed event of a calendar; times are local to Zurich ("2027-01-13T13:35"). */
function timed(entity, summary, start, end, extra = {}) {
  const offset = start.startsWith('2027-03-28') && start.slice(11) >= '03:00' ? '+02:00' : '+01:00';
  const endOffset = end.startsWith('2027-03-28') && end.slice(11) >= '03:00' ? '+02:00' : '+01:00';
  const raw = {
    uid: `e${++uid}`,
    summary,
    start: { dateTime: `${start}:00${offset}` },
    end: { dateTime: `${end}:00${endOffset}` },
    progress: 'planned',
    planned_start: `${start}:00${offset}`,
    planned_end: `${end}:00${endOffset}`,
    ...extra,
  };
  return normalizeEvent(raw, entity, TZ);
}

function allDay(entity, summary, start, end, extra = {}) {
  return normalizeEvent({ uid: `e${++uid}`, summary, start: { date: start }, end: { date: end }, ...extra }, entity, TZ);
}

// Wednesday 13 January 2027, 14:00 in Zurich.
const NOW = new Date('2027-01-13T13:00:00Z');

function day() {
  return [
    // Alex: Piano reported at 13:35, Swimming at 17:30 in the other calendar.
    timed('calendar.alex_school', 'Piano', '2027-01-13T13:35', '2027-01-13T14:15', {
      event_type: 'piano',
      progress: 'running',
      planned_start: '2027-01-13T13:30:00+01:00',
    }),
    timed('calendar.alex_sport', 'Swimming', '2027-01-13T17:30', '2027-01-13T18:30', { event_type: 'swimming' }),
    // Sam: Library not reported, the same Swimming (one block with Alex's).
    timed('calendar.sam', 'Library', '2027-01-13T13:15', '2027-01-13T14:30', { event_type: 'library' }),
    timed('calendar.sam', 'Swimming', '2027-01-13T17:30', '2027-01-13T18:30', { event_type: 'swimming' }),
    // Mia: nothing now, Football at 16:00; a skipped one before it.
    timed('calendar.mia', 'Drawing', '2027-01-13T13:00', '2027-01-13T15:00', { progress: 'skipped' }),
    timed('calendar.mia', 'Choir', '2027-01-13T15:00', '2027-01-13T15:30', { progress: 'skipped' }),
    timed('calendar.mia', 'Football', '2027-01-13T16:00', '2027-01-13T17:00', { event_type: 'football' }),
    // Family: grandparents until Friday (the end is exclusive).
    allDay('calendar.family', 'Grandparents visiting', '2027-01-12', '2027-01-16'),
  ];
}

function model(events = day(), options = {}) {
  return todayModel({
    entities: ENTITIES,
    events,
    calendars: CALENDARS,
    types: TYPES,
    hass: hass(options),
    now: options.now ?? NOW,
    errors: options.errors ?? [],
  });
}

const tile = (m, name) => m.tiles.find((item) => item.name === name);

describe('who does what now and next', () => {
  it('has one tile per person, in the order of the calendars', () => {
    const m = model();
    expect(m.tiles.map((item) => item.name)).toEqual(['Alex', 'Sam', 'Mia', 'Family']);
  });

  it('shares one tile for two calendars of one person', () => {
    const alex = tile(model(), 'Alex');
    expect(alex.entities).toEqual(['calendar.alex_school', 'calendar.alex_sport']);
    expect(alex.picture).toBe('/local/Alex.png');
    expect(alex.color).toBe('#c2185b');
    expect(alex.nowView.title).toBe('Piano');
    expect(alex.nextView).toEqual({ time: 'Next 17:30', title: 'Swimming', icon: 'mdi:swim', isNew: false });
  });

  it('shows a reported event filled, since its start', () => {
    const view = tile(model(), 'Alex').nowView;
    expect(view).toMatchObject({ icon: 'mdi:piano', filled: true, time: 'Since 13:35 · 15 min left', left: '15 min left' });
    expect(view.progress).toBeCloseTo(25 / 40);
  });

  it('shows an unreported event as an outline, with its times', () => {
    const view = tile(model(), 'Sam').nowView;
    expect(view).toMatchObject({ filled: false, time: '13:15 – 14:30 · 30 min left' });
    expect(view.progress).toBeCloseTo(45 / 75);
  });

  it('says nothing now, and nothing else today', () => {
    const m = model();
    const mia = tile(m, 'Mia');
    expect(mia.now).toBeNull();
    expect(mia.nextView.time).toBe('Next 16:00');
    expect(tile(m, 'Family').nextView).toBeNull();
    const out = render(m);
    expect(out.textContent).toContain('Nothing on right now');
    expect(out.textContent).toContain('Nothing else today');
  });

  it('never takes a skipped event as now or next', () => {
    const m = model();
    expect(tile(m, 'Mia').now).toBeNull();
    expect(tile(m, 'Mia').next.member.summary).toBe('Football');
    const skipped = timed('calendar.mia', 'Drawing', '2027-01-13T13:00', '2027-01-13T15:00', { progress: 'skipped' });
    expect(isNow(skipped, NOW, '2027-01-13')).toBe(false);
  });

  it('says until Friday for an all-day event of several days, all day for one day, without a bar', () => {
    const family = tile(model(), 'Family').nowView;
    expect(family).toMatchObject({ time: 'Until Friday', until: 'until Fri', progress: null, left: null });
    const one = model([allDay('calendar.family', 'Paper', '2027-01-13', '2027-01-14')]);
    expect(tile(one, 'Family').nowView).toMatchObject({ time: 'All day', progress: null });
  });

  it('puts a running event whose end was never reported behind one in its time', () => {
    const over = timed('calendar.alex_school', 'Sleep', '2027-01-12T22:00', '2027-01-13T07:00', { progress: 'running' });
    const alone = tile(model([over]), 'Alex');
    expect(alone.nowView.title).toBe('Sleep');
    expect(alone.nowView.left).toBeNull();
    const both = model([over, timed('calendar.alex_sport', 'Piano', '2027-01-13T13:35', '2027-01-13T15:00')]);
    expect(tile(both, 'Alex').nowView.title).toBe('Piano');
  });

  it('takes a timed event before an all-day one, and a reported before an unreported one', () => {
    const events = [
      allDay('calendar.sam', 'Holiday', '2027-01-13', '2027-01-14'),
      timed('calendar.sam', 'Homework', '2027-01-13T13:00', '2027-01-13T15:00'),
      timed('calendar.sam', 'Reading', '2027-01-13T13:50', '2027-01-13T14:20', { progress: 'running' }),
    ];
    expect(tile(model(events), 'Sam').nowView.title).toBe('Reading');
    expect(tile(model(events.slice(0, 2)), 'Sam').nowView.title).toBe('Homework');
  });

  it('keeps an event over midnight: now in the morning, next in the evening, not tomorrow', () => {
    const night = timed('calendar.sam', 'Sleep', '2027-01-12T22:00', '2027-01-13T07:00', { progress: 'running' });
    const morning = model([night], { now: new Date('2027-01-13T05:00:00Z') });
    expect(tile(morning, 'Sam').nowView.time).toBe('Since 22:00 · 1 h left');
    const late = timed('calendar.sam', 'Sleep', '2027-01-13T22:00', '2027-01-14T07:00');
    const evening = model([late]);
    expect(tile(evening, 'Sam').nextView.time).toBe('Next 22:00');
    expect(evening.status.title).toBe('1 more event today');
    expect(evening.tomorrow.rows).toEqual([]);
  });

  it('gives a calendar without a person a tile only with an event today', () => {
    const m = model();
    expect(tile(m, 'Garden')).toBeUndefined();
    const garden = model([...day(), timed('calendar.garden', 'Mowing', '2027-01-13T18:00', '2027-01-13T19:00')]);
    expect(tile(garden, 'Garden').nextView.title).toBe('Mowing');
    // A person keeps the tile on an empty day.
    expect(model([]).tiles.map((item) => item.name)).toEqual(['Alex', 'Sam', 'Mia']);
  });

  it('puts a merged event into both tiles but counts it once', () => {
    const m = model();
    expect(tile(m, 'Alex').next.block).toBe(tile(m, 'Sam').next.block);
    expect(tile(m, 'Sam').nextView.title).toBe('Swimming');
    // Football and Swimming: two, not three.
    expect(m.status.title).toBe('2 more events today');
  });

  it('works on a day with a clock change', () => {
    // 28 March 2027: 02:00 becomes 03:00 in Zurich. 01:30 local is 00:30 UTC.
    const now = new Date('2027-03-28T00:30:00Z');
    const span = todaySpan(now, TZ);
    expect(span.today).toBe('2027-03-28');
    expect(span.tomorrowStart.toISOString()).toBe('2027-03-28T22:00:00.000Z');
    const events = [
      timed('calendar.sam', 'Night shift', '2027-03-28T01:00', '2027-03-28T04:00'),
      timed('calendar.sam', 'Breakfast', '2027-03-28T10:00', '2027-03-28T11:00'),
      timed('calendar.mia', 'Late call', '2027-03-28T23:30', '2027-03-28T23:45'),
    ];
    const m = model(events, { now });
    // 01:30 to 04:00 is one and a half hours on this night.
    expect(tile(m, 'Sam').nowView.time).toBe('01:00 – 04:00 · 1 h 30 min left');
    expect(tile(m, 'Sam').nextView.time).toBe('Next 10:00');
    expect(tile(m, 'Mia').nextView.time).toBe('Next 23:30');
    expect(m.status.title).toBe('2 more events today');
  });
});

describe('status field', () => {
  it('counts what is still to come and names the next with its people', () => {
    const m = model();
    expect(m.status).toEqual({ kind: 'ok', title: '2 more events today', detail: 'Next: Football at 16:00, Mia' });
    const one = model(day().filter((event) => event.summary !== 'Swimming'));
    expect(one.status.title).toBe('1 more event today');
  });

  it('names everyone of a merged event', () => {
    const m = model(day().filter((event) => event.summary !== 'Football'));
    expect(m.status.detail).toBe('Next: Swimming at 17:30, Alex and Sam');
  });

  it('says what runs now when nothing more is to come', () => {
    const m = model(day().filter((event) => ['Piano', 'Grandparents visiting'].includes(event.summary)));
    expect(m.status).toEqual({ kind: 'ok', title: 'Nothing more today', detail: 'Now: Piano, Alex' });
  });

  it('says what tomorrow holds when nothing runs', () => {
    const evening = new Date('2027-01-13T20:00:00Z');
    const tomorrow = [
      allDay('calendar.family', 'Paper', '2027-01-14', '2027-01-15'),
      timed('calendar.sam', 'School', '2027-01-14T08:15', '2027-01-14T12:00'),
      timed('calendar.alex_school', 'School', '2027-01-14T08:15', '2027-01-14T12:00'),
    ];
    expect(model(tomorrow, { now: evening }).status.detail).toBe('Tomorrow: 2 events');
    expect(model(tomorrow.slice(0, 1), { now: evening }).status.detail).toBe('Tomorrow: 1 event');
    expect(model([], { now: evening }).status).toEqual({
      kind: 'ok',
      title: 'No events today',
      detail: 'Tomorrow: nothing planned',
    });
  });

  it('says when a calendar cannot be read, with its name', () => {
    expect(model(day(), { errors: ['calendar.sam'] }).status).toEqual({
      kind: 'problem',
      title: 'A calendar cannot be read',
      detail: 'Sam',
    });
    const two = model(day(), { errors: ['calendar.sam', 'calendar.family'] }).status;
    expect(two.title).toBe('2 calendars cannot be read');
    expect(two.detail).toBe('Sam and Family');
  });
});

describe('tomorrow', () => {
  it('has one row per event, all-day first, skipped ones marked', () => {
    const events = [
      timed('calendar.sam', 'Piano', '2027-01-14T15:30', '2027-01-14T16:00', { event_type: 'piano', progress: 'skipped' }),
      timed('calendar.sam', 'School', '2027-01-14T08:15', '2027-01-14T12:00'),
      timed('calendar.alex_school', 'School', '2027-01-14T08:15', '2027-01-14T12:00'),
      allDay('calendar.family', 'Paper', '2027-01-14', '2027-01-15'),
    ];
    const m = model(events);
    expect(m.tomorrow.day).toBe('Thursday, January 14');
    expect(m.tomorrow.rows.map((row) => [row.time, row.title, row.skipped])).toEqual([
      ['All day', 'Paper', false],
      ['08:15', 'School', false],
      ['15:30', 'Piano', true],
    ]);
    expect(m.tomorrow.rows[1].people.map((look) => look.name)).toEqual(['Alex', 'Sam']);
    expect(m.tomorrow.rows[2].icon).toBe('mdi:piano');
    expect(m.tomorrow.rows[2].people[0].skipped).toBe(true);
  });

  it('says nothing planned', () => {
    expect(model().tomorrow.rows.filter((row) => row.title !== 'Grandparents visiting')).toEqual([]);
    const out = render(model([]));
    expect(out.textContent).toContain('Nothing planned');
  });
});

describe('empty tab', () => {
  it('is only a line, without the old button: the first page of the panel replaces it', () => {
    expect(emptyModel(hass({ admin: true }))).toEqual({ text: 'No calendar to show yet.' });
    expect(emptyModel(hass({ language: 'de', admin: false })).text).toBe('Noch kein Kalender zum Zeigen.');
    const m = todayModel({ entities: [], events: null, hass: hass(), now: NOW });
    const out = render(m, { iconUrl: '/icon.svg' });
    expect(all(out, (node) => node.tagName === 'img')).toHaveLength(0);
    expect(all(out, (node) => node.tagName === 'button')).toHaveLength(0);
    expect(out.textContent).toContain('No calendar to show yet.');
  });

  it('leaves out the calendars switched off on this device', () => {
    expect(shownCalendars(ENTITIES, new Set(['calendar.sam', 'calendar.mia']))).toEqual([
      'calendar.alex_school',
      'calendar.alex_sport',
      'calendar.family',
      'calendar.garden',
    ]);
  });
});

describe('texts', () => {
  it('has every text in English and German', () => {
    expect(Object.keys(TODAY_TEXTS.de).sort()).toEqual(Object.keys(TODAY_TEXTS.en).sort());
    expect(todayText('fr', 'tomorrow')).toBe('Tomorrow');
  });

  it('speaks German', () => {
    const m = model(day(), { language: 'de' });
    expect(m.status).toEqual({ kind: 'ok', title: 'Heute noch 2 Termine', detail: 'Als Nächstes: Football um 16:00, Mia' });
    expect(tile(m, 'Alex').nowView.time).toBe('Seit 13:35 · noch 15 Min.');
    expect(tile(m, 'Family').nowView.time).toBe('Bis Freitag');
    expect(tile(m, 'Mia').nextView.time).toBe('Als Nächstes 16:00');
    expect(m.tomorrow.day).toBe('Donnerstag, 14. Januar');
    const one = model(day().filter((event) => event.summary === 'Football'), { language: 'de' });
    expect(one.status.title).toBe('Heute noch 1 Termin');
    const none = model([], { language: 'de', now: new Date('2027-01-13T20:00:00Z') });
    expect(none.status).toEqual({ kind: 'ok', title: 'Heute keine Termine', detail: 'Morgen: nichts geplant' });
    const problem = model(day(), { language: 'de', errors: ['calendar.sam'] });
    expect(problem.status.title).toBe('Ein Kalender kann nicht gelesen werden');
    expect(render(m).textContent).toContain('Morgen');
  });

  it('writes times in 12 and 24 hours', () => {
    const twelve = model(day(), { timeFormat: '12' });
    expect(twelve.status.detail).toBe('Next: Football at 04:00 PM, Mia');
    expect(tile(twelve, 'Alex').nowView.time).toBe('Since 01:35 PM · 15 min left');
    expect(tile(twelve, 'Mia').nextView.time).toBe('Next 04:00 PM');
    const ctx = { locale: 'en', timeZone: TZ, hour12: false };
    expect(clockText(new Date('2027-01-13T23:05:00Z'), ctx)).toBe('00:05');
  });
});

// --- Drawing ---------------------------------------------------------------

function fakeNode(tag) {
  const node = {
    tagName: tag,
    className: '',
    children: [],
    attributes: {},
    listeners: {},
    text: undefined,
    style: { setProperty() {} },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    addEventListener(type, fn) {
      (this.listeners[type] ??= []).push(fn);
    },
    fire(type) {
      for (const fn of this.listeners[type] ?? []) fn({});
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren(...nodes) {
      this.children = [...nodes];
    },
    get textContent() {
      return this.text ?? this.children.map((c) => c.textContent).join(' ');
    },
    set textContent(value) {
      this.text = String(value);
    },
  };
  Object.defineProperty(node, 'innerHTML', {
    set() {
      throw new Error('innerHTML written');
    },
  });
  return node;
}

const doc = { createElement: fakeNode };

function render(m, options = {}) {
  return renderToday(doc, m, options);
}

function all(node, test, found = []) {
  if (test(node)) found.push(node);
  for (const child of node.children ?? []) all(child, test, found);
  return found;
}

const byClass = (root, name) => all(root, (n) => String(n.className).split(' ').includes(name));

describe('drawing', () => {
  it('goes from the status field to tiles and tomorrow', () => {
    const out = render(model());
    // The boxes are children of .content, so design.css puts as many side by side as fit.
    expect(out.className).toBe('content today');
    expect(out.children.map((node) => node.className)).toEqual([
      'status wide ok',
      ...Array(4).fill('box tile third'),
      'box tomorrow wide',
    ]);
    expect(byClass(out, 'bar')).toHaveLength(2);
    expect(byClass(out, 'filled').length).toBeGreaterThan(0);
    const problem = render(model(day(), { errors: ['calendar.sam'] }));
    expect(problem.children[0].className).toBe('status wide problem');
  });

  it('becomes one list when narrow, with the time left as a pill', () => {
    const out = render(model(), { narrow: true });
    expect(out.children.map((node) => node.className)).toEqual(['status wide ok', 'box rows wide', 'box tomorrow wide']);
    const rows = byClass(byClass(out, 'rows')[0], 'row');
    expect(rows).toHaveLength(4);
    expect(byClass(rows[0], 'pill')[0].textContent).toBe('15 min left');
    expect(byClass(rows[0], 'small')[0].textContent).toBe('Next 17:30 Swimming');
    expect(byClass(rows[2], 'cut')[0].className).toContain('muted');
    expect(byClass(rows[2], 'muted')[0].textContent).toBe('Nothing on');
    expect(byClass(rows[3], 'small')[1].textContent).toBe('until Fri');
  });

  it('opens a tapped event in Calendar', () => {
    const open = vi.fn();
    const out = render(model(), { open });
    byClass(out, 'now')[0].fire('click');
    expect(open).toHaveBeenLastCalledWith(
      expect.objectContaining({ entity: 'calendar.alex_school', day: '2027-01-13', recurrenceId: null }),
    );
    byClass(out, 'next')[2].fire('click');
    expect(open.mock.lastCall[0]).toMatchObject({ entity: 'calendar.mia', day: '2027-01-13' });
  });

  it('leaves colors, boxes and the empty state to design.css', () => {
    expect(TODAY_STYLE).not.toMatch(/#84d1fd|#db4437|#44739e|\[hidden\]|grid-template-columns|@keyframes|max-width/);
    expect(TODAY_STYLE).not.toMatch(/^\s*\.(status|mark|box|empty|button|bar) \{/m);
  });
});

describe('element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is loading, not empty, until the page gave its calendars', () => {
    vi.stubGlobal('document', doc);
    const element = new CunningPlanToday();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.connectedCallback();
    element.hass = { ...hass(), callApi: vi.fn(async () => []), callWS: vi.fn(async () => ({})) };
    const shape = byClass(element.shadow, 'loading')[0];
    expect(shape.attributes).toMatchObject({ role: 'status', 'aria-label': 'Loading…' });
    expect(element.shadow.textContent).not.toContain('No calendar to show yet.');
    expect(element.hass.callApi).not.toHaveBeenCalled();
    element.disconnectedCallback();
  });

  it('draws anew only when something shown changes, so a tap never misses its button', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('document', doc);
    const base = { ...hass(), callApi: vi.fn(async () => []), callWS: vi.fn(async () => ({ types: TYPES, calendars: CALENDARS })) };
    const element = new CunningPlanToday();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.hass = base;
    element.calendars = ENTITIES;
    element.connectedCallback();
    await vi.advanceTimersByTimeAsync(0);
    element._events = day();
    element._render();
    const drawn = () => element._content.children[0];
    const first = drawn();
    expect(byClass(first, 'tile')).toHaveLength(4);
    element.hass = { ...base, states: { ...base.states, 'light.hall': { state: 'on', attributes: {} } } };
    expect(drawn()).toBe(first);
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(drawn()).not.toBe(first);
    expect(drawn().textContent).toContain('14 min left');
    element.disconnectedCallback();
  });

  it('loads today and tomorrow of the shown calendars and moves on each minute', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('document', doc);
    const callApi = vi.fn(async (method, path) => (path.startsWith('calendars/calendar.sam') ? Promise.reject(new Error('no')) : []));
    const callWS = vi.fn(async () => ({ types: TYPES, calendars: CALENDARS, settings: {} }));
    const element = new CunningPlanToday();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.hass = { ...hass(), callApi, callWS };
    element.calendars = ['calendar.sam', 'calendar.mia'];
    element.connectedCallback();
    await vi.advanceTimersByTimeAsync(0);
    const [, path] = callApi.mock.calls.at(-1);
    // Seven days back, for Needs you.
    expect(path).toContain('start=2027-01-05T23%3A00%3A00.000Z');
    expect(path).toContain('end=2027-01-14T23%3A00%3A00.000Z');
    expect(element.shadow.textContent).toContain('A calendar cannot be read');
    const calls = callApi.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(callApi.mock.calls.length).toBe(calls);
    // At midnight today moves: the events are loaded again.
    vi.setSystemTime(new Date('2027-01-13T23:00:30Z'));
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(callApi.mock.calls.length).toBeGreaterThan(calls);
    element.disconnectedCallback();
    expect(TODAY_TAG).toBe('cunning-plan-today');
  });

  // Issue #126: a foreign calendar tells its changes through calendar/event/subscribe.
  describe('foreign calendars', () => {
    const GOOGLE = 'calendar.google';
    const fakeConnection = ({ refuse = false } = {}) => {
      const listeners = {};
      const subs = [];
      return {
        subs,
        live: () => subs.filter((sub) => !sub.ended && !refuse),
        addEventListener: (type, fn) => (listeners[type] ??= new Set()).add(fn),
        removeEventListener: (type, fn) => listeners[type]?.delete(fn),
        fire: (type) => [...(listeners[type] ?? [])].forEach((fn) => fn()),
        subscribeMessage(callback, message) {
          const sub = { callback, message, ended: false };
          subs.push(sub);
          if (refuse) return Promise.reject(new Error('unknown_command'));
          return Promise.resolve(async () => {
            sub.ended = true;
          });
        },
      };
    };
    const start = async ({ refuse } = {}) => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      vi.stubGlobal('document', doc);
      const connection = fakeConnection({ refuse });
      const callApi = vi.fn(async () => []);
      const base = hass();
      const element = new CunningPlanToday();
      element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
      element.isConnected = true;
      element.hass = {
        ...base,
        connection,
        callApi,
        callWS: vi.fn(async () => ({ types: TYPES, calendars: { 'calendar.sam': CALENDARS['calendar.sam'] } })),
        states: {
          ...base.states,
          'calendar.sam': { state: 'off', attributes: { revision: 2 } },
          [GOOGLE]: { state: 'off', attributes: {} },
        },
      };
      element.calendars = ['calendar.sam', GOOGLE];
      element.connectedCallback();
      await vi.advanceTimersByTimeAsync(0);
      return { element, connection, callApi };
    };

    it('subscribes for the loaded days, reloads on a changed list and ends with the tab', async () => {
      const { element, connection, callApi } = await start();
      expect(connection.live().map((sub) => sub.message)).toEqual([
        {
          type: 'calendar/event/subscribe',
          entity_id: GOOGLE,
          start: '2027-01-05T23:00:00.000Z',
          end: '2027-01-14T23:00:00.000Z',
        },
      ]);
      const [sub] = connection.live();
      const calls = callApi.mock.calls.length;
      sub.callback({ events: [] });
      sub.callback({ events: [] });
      sub.callback({ events: null });
      await vi.advanceTimersByTimeAsync(5000);
      expect(callApi.mock.calls.length).toBe(calls);
      sub.callback({ events: [{ summary: 'Dentist' }] });
      sub.callback({ events: [{ summary: 'Haircut' }] });
      await vi.advanceTimersByTimeAsync(5000);
      expect(callApi.mock.calls.length).toBe(calls + 2);
      expect(connection.subs).toHaveLength(1);
      // A lost connection: made again once it is back, not twice.
      connection.fire('disconnected');
      connection.fire('ready');
      await vi.advanceTimersByTimeAsync(0);
      expect(connection.subs).toHaveLength(2);
      element.disconnectedCallback();
      await vi.advanceTimersByTimeAsync(0);
      // The one of the lost connection is gone with it.
      expect(connection.subs[1].ended).toBe(true);
    });

    it('works as before when subscribing fails', async () => {
      const { element, connection } = await start({ refuse: true });
      expect(connection.subs).toHaveLength(1);
      expect(element.shadow.textContent).not.toContain('A calendar cannot be read');
      element.disconnectedCallback();
    });
  });
});

// --- Needs you (issue #113) ------------------------------------------------

const CONTROLLED = Object.fromEntries(Object.entries(CALENDARS).map(([id, value]) => [id, { ...value, control: true }]));
const NEEDS_TYPES = {
  ...TYPES,
  sleep: { key: 'sleep', name: 'Sleep', icon: 'mdi:sleep', auto_done: true },
  school: { key: 'school', name: 'School', icon: 'mdi:school', daily_routine: true },
};

function needs(events, { calendars = CONTROLLED, ...options } = {}) {
  return todayModel({
    entities: [...ENTITIES, 'calendar.holidays'],
    events,
    calendars,
    types: NEEDS_TYPES,
    hass: hass(options),
    now: options.now ?? NOW,
    problems: options.problems,
  });
}

function overdue() {
  return [
    timed('calendar.sam', 'Library', '2027-01-12T12:00', '2027-01-12T13:15', { event_type: 'library' }),
    timed('calendar.mia', 'Football', '2027-01-13T12:00', '2027-01-13T13:15', { event_type: 'football' }),
  ];
}

describe('Needs you', () => {
  it('lists events that are over and unreported, newest first', () => {
    const m = needs(overdue());
    expect(m.needs.map((row) => [row.title, row.when])).toEqual([
      ['Football', 'Today, 12:00 – 13:15'],
      ['Library', 'Yesterday, 12:00 – 13:15'],
    ]);
    const older = timed('calendar.sam', 'Choir', '2027-01-09T09:00', '2027-01-09T10:00', { event_type: 'piano' });
    expect(needs([...overdue(), older]).needs.at(-1).when).toMatch(/^Sat.*Jan.*9.*, 09:00 – 10:00$/);
  });

  it('leaves out what is older than 7 days, running, later, done, skipped, untyped, foreign or auto_done', () => {
    const events = [
      ...overdue(),
      timed('calendar.sam', 'Old', '2027-01-05T10:00', '2027-01-05T11:00', { event_type: 'library' }),
      timed('calendar.sam', 'Running', '2027-01-13T12:00', '2027-01-13T13:30', { event_type: 'library', progress: 'running' }),
      timed('calendar.sam', 'Later', '2027-01-13T15:00', '2027-01-13T16:00', { event_type: 'library' }),
      timed('calendar.sam', 'Done', '2027-01-12T09:00', '2027-01-12T10:00', { event_type: 'library', progress: 'done' }),
      timed('calendar.sam', 'Skipped', '2027-01-12T09:00', '2027-01-12T10:00', { event_type: 'library', progress: 'skipped' }),
      timed('calendar.sam', 'Untyped', '2027-01-12T09:00', '2027-01-12T10:00', { progress: null }),
      timed('calendar.holidays', 'Foreign', '2027-01-12T09:00', '2027-01-12T10:00', { progress: null }),
      timed('calendar.sam', 'Night', '2027-01-12T09:00', '2027-01-12T10:00', { event_type: 'sleep' }),
    ];
    expect(needs(events).needs.map((row) => row.title)).toEqual(['Football', 'Library']);
    // Only calendars the user may control.
    const some = { ...CONTROLLED, 'calendar.mia': { ...CALENDARS['calendar.mia'], control: false } };
    expect(needs(overdue(), { calendars: some }).needs.map((row) => row.title)).toEqual(['Library']);
    expect(needs(overdue(), { calendars: CALENDARS }).needs).toEqual([]);
  });

  it('leaves daily routine out of the list and the number', () => {
    const events = [
      ...overdue(),
      timed('calendar.sam', 'School', '2027-01-12T08:00', '2027-01-12T12:00', { event_type: 'school' }),
    ];
    const m = needs(events);
    expect(m.needs.map((row) => row.title)).toEqual(['Football', 'Library']);
  });

  it('does not change what the rest of the tab shows', () => {
    const old = timed('calendar.sam', 'Running', '2027-01-12T12:00', '2027-01-12T13:30', { event_type: 'library', progress: 'running' });
    const m = needs([old]);
    expect(tile(m, 'Sam').now).toBe(null);
    expect(m.status.detail).toBe('Tomorrow: nothing planned');
  });

  it('is one row for a merged event, with those not recorded yet as targets', () => {
    const swim = (entity, extra) =>
      timed(entity, 'Swimming', '2027-01-12T17:00', '2027-01-12T18:00', { event_type: 'swimming', ...extra });
    const one = needs([swim('calendar.alex_sport'), swim('calendar.sam', { progress: 'done' })]);
    expect(one.needs).toHaveLength(1);
    expect(one.needs[0].targets.map((target) => target.entity)).toEqual(['calendar.alex_sport']);
    expect(needsCalls(one.needs[0], 'skip').map((call) => call.entity)).toEqual(['calendar.alex_sport']);
    const both = needs([swim('calendar.alex_sport'), swim('calendar.sam')]);
    expect(both.needs).toHaveLength(1);
    expect(needsCalls(both.needs[0], 'done').map((call) => call.entity)).toEqual(['calendar.alex_sport', 'calendar.sam']);
  });

  it('finishes at the shown end, skips without a reason, and marks an all-day event done', () => {
    const [row] = needs([overdue()[0]]).needs;
    const uid = row.targets[0].uid;
    expect(needsCalls(row, 'done')).toEqual([
      { entity: 'calendar.sam', service: 'finish_event', data: { uid, time: '2027-01-12T12:15:00.000Z' } },
    ]);
    expect(needsCalls(row, 'skip')).toEqual([{ entity: 'calendar.sam', service: 'skip_event', data: { uid } }]);
    const mowing = allDay('calendar.family', 'Mowing', '2027-01-11', '2027-01-12', { event_type: 'library', progress: 'planned' });
    const [day] = needs([mowing]).needs;
    expect(day.when).toMatch(/^Mon.*11.*, All day$/);
    expect(needsCalls(day, 'done')).toEqual([
      { entity: 'calendar.family', service: 'update_event', data: { uid: mowing.uid, progress: 'done' } },
    ]);
    expect(needsCalls(day, 'skip')[0].service).toBe('skip_event');
  });

  it('acts on this occurrence only', () => {
    const one = timed('calendar.sam', 'Library', '2027-01-12T12:00', '2027-01-12T13:15', {
      event_type: 'library',
      recurrence_id: '20270112T120000',
    });
    const [row] = needs([one]).needs;
    for (const action of ['done', 'skip']) {
      expect(needsCalls(row, action)[0].data).toMatchObject({ uid: one.uid, recurrence_id: '20270112T120000' });
    }
  });
});

describe('Needs you, drawn', () => {
  it('stands below the status field and above the tiles', () => {
    const out = render(needs(overdue()));
    expect(out.children[0].className).toContain('status');
    expect(out.children[1].className).toBe('box needs wide');
    expect(out.children[2].className).toContain('tile');
    const head = byClass(out.children[1], 'top')[0];
    expect(head.textContent).toContain('Needs you');
    expect(byClass(head, 'count')[0].textContent).toBe('2');
    expect(head.textContent).toContain('Did this happen?');
    expect(render(needs([])).children.map((node) => node.className)).not.toContain('box needs wide');
  });

  it('has two labelled buttons wide and two round ones narrow', () => {
    const wide = render(needs(overdue()));
    const buttons = byClass(byClass(wide, 'answers')[0], 'button');
    expect(buttons.map((b) => b.textContent.trim())).toEqual(['Took place', 'Skipped']);
    expect(buttons[0].className).toContain('main');
    const narrow = render(needs(overdue()), { narrow: true });
    const round = byClass(byClass(narrow, 'answers')[0], 'button');
    expect(round.map((b) => b.attributes['aria-label'])).toEqual(['Skipped', 'Took place']);
    expect(round.every((b) => b.className.includes('round-only'))).toBe(true);
    expect(round[1].className).toContain('main');
    expect(todayText('de', 'needs_title')).toBe('Braucht dich');
    expect(todayText('de', 'needs_question')).toBe('Hat das stattgefunden?');
  });

  it('opens a tapped row in Calendar and answers with the button', () => {
    const open = vi.fn();
    const answer = vi.fn();
    const out = render(needs(overdue()), { open, answer });
    byClass(out, 'open')[1].fire('click');
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ entity: 'calendar.sam', day: '2027-01-12' }));
    byClass(byClass(out, 'answers')[1], 'button')[1].fire('click');
    expect(answer).toHaveBeenCalledWith(expect.objectContaining({ title: 'Library' }), 'skip');
  });

  function many(count) {
    return Array.from({ length: count }, (_, i) =>
      timed('calendar.sam', `Lesson ${i}`, `2027-01-12T${String(8 + i).padStart(2, '0')}:00`, `2027-01-12T${String(8 + i).padStart(2, '0')}:30`, {
        event_type: 'library',
      }),
    );
  }

  it('shows the newest five and a button with six or more, all after a tap, none with five', () => {
    const six = needs(many(6));
    const out = render(six);
    expect(byClass(out, 'need')).toHaveLength(5);
    expect(byClass(out, 'count')[0].textContent).toBe('6');
    const more = byClass(out, 'more');
    expect(more).toHaveLength(1);
    expect(more[0].textContent).toBe('Show all 6');
    expect(byClass(out, 'need')[0].textContent).toContain('Lesson 5');
    const toggle = vi.fn();
    byClass(render(six, { toggle }), 'more')[0].fire('click');
    expect(toggle).toHaveBeenCalled();
    const open = render(six, { expanded: true });
    expect(byClass(open, 'need')).toHaveLength(6);
    expect(byClass(open, 'more')[0].textContent).toBe('Show less');
    expect(byClass(render(needs(many(5))), 'more')).toHaveLength(0);
    expect(todayText('de', 'needs_all').replace('{count}', '12')).toBe('Alle 12 anzeigen');
    expect(todayText('de', 'needs_less')).toBe('Weniger anzeigen');
  });

  it('puts symbol and title in one line and heading and number in one element', () => {
    const out = render(needs(overdue()));
    const line = byClass(out, 'title-line')[0];
    expect(line.children[0].tagName).toBe('ha-icon');
    expect(line.children[1].className).toContain('cut');
    const head = byClass(out, 'top')[0];
    const first = head.children[0];
    expect(first.children.map((node) => node.tagName)).toEqual(['h2', 'span']);
    expect(first.children[1].className).toBe('count');
  });

  it('never cuts off day and time on a narrow page', () => {
    const line = (narrow) => byClass(render(needs(overdue()), { narrow }), 'small').find((node) => node.textContent.startsWith('Today,'));
    expect(line(true).className).toBe('small when-line');
    expect(line(false).className).toBe('small cut');
  });

  it('shows the message of a failed call on its row', () => {
    const events = overdue();
    const key = needs(events).needs[1].key;
    const out = render(needs(events, { problems: { [key]: 'Not allowed' } }));
    expect(byClass(out, 'problem')[0].textContent).toBe('Not allowed');
    expect(byClass(out, 'problem')[0].attributes.role).toBe('alert');
  });
});

describe('Needs you, element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function start(callWS, rawEvents) {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('document', doc);
    const base = {
      ...hass(),
      callApi: vi.fn(async (method, path) => (path.includes('calendar.sam') ? rawEvents() : [])),
      callWS,
    };
    const element = new CunningPlanToday();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.hass = base;
    element.calendars = ['calendar.sam'];
    element.connectedCallback();
    await vi.advanceTimersByTimeAsync(0);
    return element;
  }

  const raw = (extra = {}) => ({
    uid: 'u1',
    summary: 'Library',
    event_type: 'library',
    progress: 'planned',
    start: { dateTime: '2027-01-12T12:00:00+01:00' },
    end: { dateTime: '2027-01-12T13:15:00+01:00' },
    ...extra,
  });

  it('tells the page the number, and drops the row once the server answered', async () => {
    let answered = false;
    const callWS = vi.fn(async (message) => {
      if (message.type === 'cunning_plan/config') return { types: NEEDS_TYPES, calendars: CONTROLLED };
      answered = true;
      return null;
    });
    const counts = [];
    const element = new CunningPlanToday();
    element.onCount = (count) => counts.push(count);
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('document', doc);
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.hass = {
      ...hass(),
      callApi: vi.fn(async (method, path) => (path.includes('calendar.sam') ? (answered ? [raw({ progress: 'done' })] : [raw()]) : [])),
      callWS,
    };
    element.calendars = ['calendar.sam'];
    element.connectedCallback();
    await vi.advanceTimersByTimeAsync(0);
    expect(counts).toEqual([1]);
    expect(element.needsCount).toBe(1);
    byClass(element.shadow, 'answers')[0].children[0].fire('click');
    await vi.advanceTimersByTimeAsync(0);
    expect(callWS).toHaveBeenCalledWith({
      type: 'call_service',
      domain: 'cunning_plan',
      service: 'finish_event',
      service_data: { uid: 'u1', time: '2027-01-12T12:15:00.000Z' },
      target: { entity_id: 'calendar.sam' },
    });
    expect(byClass(element.shadow, 'need')).toHaveLength(0);
    expect(byClass(element.shadow, 'needs')[0].textContent).toContain('All answered');
    expect(counts).toEqual([1, 0]);
    // Until the tab is left; no expression before the page says so.
    expect(byClass(element.shadow, 'quip')).toHaveLength(0);
    element.quips = true;
    expect(byClass(byClass(element.shadow, 'needs')[0], 'quip')[0].textContent).toContain('A plan that came together');
    element.leave();
    expect(byClass(element.shadow, 'needs')).toHaveLength(0);
    element.disconnectedCallback();
  });

  it('counts nothing from an answer given while the integration reloads, and asks again', async () => {
    let loading = true;
    // The calendars are back before the types and the settings are.
    const callWS = vi.fn(async () => (loading ? { types: {}, calendars: CONTROLLED } : { types: NEEDS_TYPES, calendars: CONTROLLED, settings: {} }));
    const element = await start(callWS, () => [raw({ event_type: 'sleep' }), raw({ uid: 'u2' })]);
    expect(element.needsCount).toBe(0);
    loading = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(element.needsCount).toBe(1);
    element.disconnectedCallback();
  });

  it('keeps the types it has when a reload answers without them', async () => {
    let loading = false;
    const callWS = vi.fn(async () => (loading ? { types: {}, calendars: CONTROLLED } : { types: NEEDS_TYPES, calendars: CONTROLLED, settings: {} }));
    const element = await start(callWS, () => [raw({ event_type: 'sleep' }), raw({ uid: 'u2' })]);
    expect(element.needsCount).toBe(1);
    loading = true;
    await element._load();
    expect(element.needsCount).toBe(1);
    element.disconnectedCallback();
  });

  it('keeps the row with the message when the call fails', async () => {
    const callWS = vi.fn(async (message) => {
      if (message.type === 'cunning_plan/config') return { types: NEEDS_TYPES, calendars: CONTROLLED };
      throw new Error('Not allowed');
    });
    const element = await start(callWS, () => [raw()]);
    byClass(element.shadow, 'answers')[0].children[1].fire('click');
    await vi.advanceTimersByTimeAsync(0);
    expect(byClass(element.shadow, 'problem')[0].textContent).toBe('Not allowed');
    expect(byClass(element.shadow, 'need')).toHaveLength(1);
    expect(element.needsCount).toBe(1);
    element.disconnectedCallback();
  });
});

// --- Expressions (issue #178) ----------------------------------------------

describe('expressions', () => {
  function quipped(events, { quips = true, language = 'en', ...options } = {}) {
    return todayModel({
      entities: ENTITIES,
      events,
      calendars: CALENDARS,
      types: NEEDS_TYPES,
      hass: hass({ language }),
      now: NOW,
      errors: options.errors ?? [],
      quips,
      answeredOne: options.answeredOne,
    });
  }
  const at = (entity, summary, start, end, extra) =>
    timed(entity, summary, `2027-01-13T${start}`, `2027-01-13T${end}`, extra);
  const shown = (m) => byClass(render(m), 'quip').map((node) => node.textContent);

  it('says "A cunning plan" beside the events still to come', () => {
    const events = [at('calendar.mia', 'Football', '16:00', '17:00')];
    const m = quipped(events);
    expect(m.status).toMatchObject({ title: '1 more event today', quip: 'A cunning plan' });
    expect(shown(m)).toEqual(['\u00b7 A cunning plan']);
    expect(render(m).textContent).toContain('1 more event today');
    expect(quipped(events, { language: 'de' }).status.quip).toBe('Ein schlauer Plan');
  });

  it('says "Hakuna Matata" on a day without events besides daily routine', () => {
    const empty = quipped([]);
    expect(empty.status).toMatchObject({ title: 'No events today', quip: 'Hakuna Matata' });
    const routine = [at('calendar.sam', 'School', '16:00', '17:00', { event_type: 'school' })];
    expect(quipped(routine).status).toMatchObject({ title: 'No events today', quip: 'Hakuna Matata' });
    // Over, or all day: there was something today.
    const over = quipped([at('calendar.mia', 'Football', '09:00', '10:00')]);
    expect(over.status.title).toBe('Nothing more today');
    expect(over.status.quip).toBeUndefined();
    const whole = quipped([allDay('calendar.family', 'Visit', '2027-01-13', '2027-01-14')]);
    expect(whole.status.title).toBe('Nothing more today');
    // A skipped event does not take place.
    const off = quipped([at('calendar.mia', 'Football', '16:00', '17:00', { progress: 'skipped' })]);
    expect(off.status.title).toBe('No events today');
  });

  it('has no "cunning plan" when two events of one person overlap', () => {
    const pair = (a, b) => quipped([a, b]).status.quip;
    const football = at('calendar.mia', 'Football', '16:00', '17:00');
    expect(pair(football, at('calendar.mia', 'Piano', '16:59', '17:30'))).toBe('Time-Turner needed');
    // Two calendars of one person.
    expect(
      pair(at('calendar.alex_school', 'Choir', '16:00', '17:00'), at('calendar.alex_sport', 'Judo', '16:30', '17:30')),
    ).toBe('Time-Turner needed');
    // Not counted: one after the other, another person, no person, all-day,
    // skipped, done, daily routine, over already, and shown as one.
    const fine = [
      at('calendar.mia', 'Piano', '17:00', '18:00'),
      at('calendar.sam', 'Piano', '16:00', '17:00'),
      allDay('calendar.mia', 'Visit', '2027-01-13', '2027-01-14'),
      at('calendar.mia', 'Piano', '16:00', '17:00', { progress: 'skipped' }),
      at('calendar.mia', 'Piano', '16:00', '17:00', { progress: 'done' }),
      at('calendar.mia', 'School', '16:00', '17:00', { event_type: 'school' }),
      at('calendar.sam', 'Football', '16:00', '17:00'),
    ];
    for (const other of fine) expect(pair(football, other)).toBe('A cunning plan');
    expect(
      quipped([
        at('calendar.family', 'A', '16:00', '17:00'),
        at('calendar.family', 'B', '16:00', '17:00'),
        at('calendar.mia', 'Over', '09:00', '10:00'),
        at('calendar.mia', 'Over too', '09:00', '10:00'),
        football,
      ]).status.quip,
    ).toBe('A cunning plan');
  });

  it('has none for a problem, with the switch on or by itself', () => {
    const events = [at('calendar.mia', 'Football', '16:00', '17:00')];
    expect(quipped(events, { errors: ['calendar.sam'] }).status.quip).toBeUndefined();
    expect(shown(quipped(events, { quips: false }))).toEqual([]);
    expect(shown(quipped([], { quips: false }))).toEqual([]);
    expect(quipped([], { quips: false }).status.title).toBe('No events today');
    expect(shown(quipped([], { quips: false, answeredOne: true }))).toEqual([]);
  });

  it('keeps "Needs you" with "All answered" once the last row was answered here', () => {
    const m = quipped([], { answeredOne: true });
    const box = byClass(render(m), 'needs')[0];
    expect(box.textContent).toContain('All answered');
    expect(byClass(box, 'quip')[0].textContent).toContain('A plan that came together');
    expect(byClass(box, 'count')).toHaveLength(0);
    expect(quipped([], { answeredOne: true, language: 'de' }).ctx.quips).toBe(true);
    expect(byClass(render(quipped([])), 'needs')).toHaveLength(0);
    // Not while a calendar cannot be read: rows may be missing.
    expect(byClass(render(quipped([], { answeredOne: true, errors: ['calendar.sam'] })), 'needs')).toHaveLength(0);
  });
});

// --- Overlaps and events added today (issue #179) --------------------------

describe('two events at the same time', () => {
  const build = (events, { quips = true, language = 'en', errors = [] } = {}) =>
    todayModel({
      entities: ENTITIES,
      events,
      calendars: CALENDARS,
      types: NEEDS_TYPES,
      hass: hass({ language }),
      now: NOW,
      errors,
      quips,
    });
  const at = (entity, summary, start, end, extra) =>
    timed(entity, summary, `2027-01-13T${start}`, `2027-01-13T${end}`, extra);
  const football = () => at('calendar.mia', 'Football', '16:30', '17:30');

  it('names person, time and both titles', () => {
    const m = build([football(), at('calendar.mia', 'Piano', '16:00', '17:00')]);
    expect(m.status).toEqual({
      kind: 'notice',
      title: 'Two events at the same time',
      detail: 'Mia, 16:30: Piano and Football',
      quip: 'Time-Turner needed',
    });
    const box = byClass(render(m), 'status')[0];
    expect(box.className).toContain('notice');
    expect(byClass(box, 'quip')[0].textContent).toBe('· Time-Turner needed');
  });

  it('says it in German, and without the expression when the switch is off', () => {
    const events = [football(), at('calendar.mia', 'Piano', '16:00', '17:00')];
    expect(build(events, { language: 'de' }).status).toMatchObject({
      title: 'Zwei Termine gleichzeitig',
      detail: 'Mia, 16:30: Piano und Football',
      quip: 'Zeitumkehrer nötig',
    });
    const off = build(events, { quips: false });
    expect(off.status.title).toBe('Two events at the same time');
    expect(off.status.quip).toBeUndefined();
    expect(byClass(render(off), 'quip')).toHaveLength(0);
  });

  it('counts the pairs and shows the next one', () => {
    const m = build([
      at('calendar.mia', 'Late', '19:00', '20:00'),
      at('calendar.mia', 'Later', '19:30', '20:30'),
      football(),
      at('calendar.mia', 'Piano', '16:00', '17:00'),
      at('calendar.sam', 'Chess', '18:00', '19:00'),
      at('calendar.sam', 'Swim', '18:30', '19:30'),
    ]);
    expect(m.status.title).toBe('3 times two events at the same time');
    expect(m.status.detail).toBe('Mia, 16:30: Piano and Football');
    expect(build([football(), at('calendar.mia', 'Piano', '16:00', '17:00')], { language: 'de' }).status.title).toBe(
      'Zwei Termine gleichzeitig',
    );
    expect(
      build(
        [
          at('calendar.mia', 'A', '16:00', '17:00'),
          at('calendar.mia', 'B', '16:10', '17:00'),
          at('calendar.mia', 'C', '16:20', '17:00'),
        ],
        { language: 'de' },
      ).status.title,
    ).toBe('3 Mal zwei Termine gleichzeitig');
  });

  it('counts only from now, and at least a minute', () => {
    const running = build([at('calendar.mia', 'Long', '13:00', '17:00'), at('calendar.mia', 'Other', '13:30', '15:00')]);
    expect(running.status.detail).toBe('Mia, 14:00: Long and Other');
    // Only the time after now counts: 13:00-14:01 and 13:30-15:00 share one minute since 14:00.
    expect(build([at('calendar.mia', 'A', '13:00', '14:01'), at('calendar.mia', 'B', '13:30', '15:00')]).status.kind).toBe('notice');
    expect(build([at('calendar.mia', 'A', '13:00', '14:00'), at('calendar.mia', 'B', '13:30', '15:00')]).status.kind).toBe('ok');
    expect(build([football(), at('calendar.mia', 'Touch', '17:29', '18:00')]).status.kind).toBe('notice');
    expect(build([football(), at('calendar.mia', 'Touch', '17:30', '18:00')]).status.kind).toBe('ok');
    // Over already: before now.
    expect(build([at('calendar.mia', 'A', '09:00', '10:00'), at('calendar.mia', 'B', '09:30', '10:30')]).status.kind).toBe('ok');
    // Overlap that starts after today does not count.
    const tomorrow = (summary, start, end) =>
      timed('calendar.mia', summary, `2027-01-14T${start}`, `2027-01-14T${end}`);
    expect(build([tomorrow('A', '09:00', '10:00'), tomorrow('B', '09:30', '10:30')]).status.kind).toBe('ok');
  });

  it('does not count what is not a clash', () => {
    const fine = [
      allDay('calendar.mia', 'Visit', '2027-01-13', '2027-01-14'),
      at('calendar.mia', 'Piano', '16:00', '17:00', { progress: 'skipped' }),
      at('calendar.mia', 'Piano', '16:00', '17:00', { progress: 'done' }),
      at('calendar.mia', 'School', '16:00', '17:00', { event_type: 'school' }),
      at('calendar.sam', 'Football', '16:30', '17:30'),
      at('calendar.family', 'Dinner', '16:30', '17:30'),
    ];
    for (const other of fine) expect(build([football(), other]).status.kind).toBe('ok');
    // Two events without a person, and two shown as one.
    expect(build([at('calendar.family', 'A', '16:00', '17:00'), at('calendar.garden', 'B', '16:30', '17:30')]).status.kind).toBe('ok');
    expect(
      build([at('calendar.alex_school', 'Swim', '16:00', '17:00'), at('calendar.alex_sport', 'Swim', '16:00', '17:00')]).status
        .kind,
    ).toBe('ok');
  });

  it('comes after a calendar that cannot be read', () => {
    const m = build([football(), at('calendar.mia', 'Piano', '16:00', '17:00')], { errors: ['calendar.sam'] });
    expect(m.status.kind).toBe('problem');
    expect(m.status.title).toBe('A calendar cannot be read');
  });
});

describe('events added today', () => {
  const build = (events, { quips = true, language = 'en' } = {}) =>
    todayModel({
      entities: ENTITIES,
      events,
      calendars: CALENDARS,
      types: NEEDS_TYPES,
      hass: hass({ language }),
      now: NOW,
      quips,
    });
  const at = (entity, summary, start, end, extra) =>
    timed(entity, summary, `2027-01-13T${start}`, `2027-01-13T${end}`, extra);
  const tile = (m, name) => m.tiles.find((item) => item.name === name);

  it('marks the next event when it was added today', () => {
    const m = build([at('calendar.mia', 'Football', '16:00', '17:00', { created: '2027-01-13T07:10:00+00:00' })]);
    expect(tile(m, 'Mia').nextView.isNew).toBe(true);
    const wide = render(m);
    expect(byClass(wide, 'new-badge').map((node) => node.textContent)).toEqual(['New today']);
    expect(byClass(wide, 'quip-new').map((node) => node.textContent)).toEqual(['Nobody expects the Spanish Inquisition']);
    // Narrow: the note, but no room for the expression.
    const narrow = render(m, { narrow: true });
    expect(byClass(narrow, 'new-badge').map((node) => node.textContent)).toEqual(['New today']);
    expect(byClass(narrow, 'quip-new')).toHaveLength(0);
  });

  it('keeps the note out of the line that cuts its text (#188)', () => {
    const m = build([at('calendar.mia', 'Football', '16:00', '17:00', { created: '2027-01-13T07:10:00+00:00' })]);
    for (const narrow of [false, true]) {
      const root = render(m, { narrow });
      for (const cut of byClass(root, 'cut')) {
        expect(byClass(cut, 'new-badge')).toHaveLength(0);
        expect(byClass(cut, 'quip-new')).toHaveLength(0);
      }
      expect(byClass(root, 'new-badge')).toHaveLength(1);
    }
    // Without the note the next line is the plain line.
    const plain = render(build([at('calendar.mia', 'Football', '16:00', '17:00')]));
    expect(byClass(plain, 'next-group')).toHaveLength(0);
    expect(byClass(plain, 'new-note')).toHaveLength(0);
  });

  it('says it in German and leaves the expression out with the switch off', () => {
    const events = [at('calendar.mia', 'Football', '16:00', '17:00', { created: '2027-01-13T07:10:00+00:00' })];
    const de = render(build(events, { language: 'de' }));
    expect(byClass(de, 'new-badge')[0].textContent).toBe('Heute neu dazugekommen');
    expect(byClass(de, 'quip-new')[0].textContent).toBe('Niemand erwartet die spanische Inquisition');
    const off = render(build(events, { quips: false }));
    expect(byClass(off, 'new-badge')).toHaveLength(1);
    expect(byClass(off, 'quip-new')).toHaveLength(0);
  });

  it('puts the expression only at the first new event', () => {
    const m = build([
      at('calendar.sam', 'Chess', '16:00', '17:00', { created: '2027-01-13T07:10:00+00:00' }),
      at('calendar.mia', 'Football', '16:00', '17:00', { created: '2027-01-13T07:20:00+00:00' }),
    ]);
    const root = render(m);
    expect(byClass(root, 'new-badge')).toHaveLength(2);
    expect(byClass(root, 'quip-new')).toHaveLength(1);
  });

  it('reads created as core sends it (an object) and as a string (#186)', () => {
    const isNew = (created) =>
      tile(build([at('calendar.mia', 'Football', '16:00', '17:00', { created })]), 'Mia').nextView.isNew;
    expect(isNew({ dateTime: '2027-01-13T07:10:00+00:00' })).toBe(true);
    expect(isNew('2027-01-13T07:10:00+00:00')).toBe(true);
    expect(isNew({ dateTime: '2027-01-12T07:10:00+00:00' })).toBe(false);
    for (const bad of [undefined, null, {}, { dateTime: 'garbage' }, 'garbage', 42, { date: '2027-01-13' }, '2027-01-13', []]) {
      expect(isNew(bad)).toBe(false);
    }
    const event = at('calendar.mia', 'Football', '16:00', '17:00', { created: { dateTime: '2027-01-13T07:10:00+00:00' } });
    expect(event.created.toISOString()).toBe('2027-01-13T07:10:00.000Z');
  });

  it('is never new without a value, from another day, or when it is not to come', () => {
    const cases = [
      at('calendar.mia', 'Football', '16:00', '17:00'),
      at('calendar.mia', 'Football', '16:00', '17:00', { created: null }),
      at('calendar.mia', 'Football', '16:00', '17:00', { created: 'garbage' }),
      at('calendar.mia', 'Football', '16:00', '17:00', { created: '2027-01-12T07:10:00+00:00' }),
      // 23:30 UTC of the day before is 00:30 in Zurich: today.
    ];
    for (const event of cases) expect(tile(build([event]), 'Mia').nextView.isNew).toBe(false);
    const edge = at('calendar.mia', 'Football', '16:00', '17:00', { created: '2027-01-12T23:30:00+00:00' });
    expect(tile(build([edge]), 'Mia').nextView.isNew).toBe(true);
    // Already on now: no "Next", so no note.
    const running = at('calendar.mia', 'Football', '13:30', '15:00', { created: '2027-01-13T07:10:00+00:00' });
    expect(byClass(render(build([running])), 'new-badge')).toHaveLength(0);
    // Skipped: no note either.
    const skippedOne = at('calendar.mia', 'Football', '16:00', '17:00', {
      created: '2027-01-13T07:10:00+00:00',
      progress: 'skipped',
    });
    expect(byClass(render(build([skippedOne])), 'new-badge')).toHaveLength(0);
  });
});

describe('provisional events of other calendars (#226)', () => {
  const FOREIGN = { 'calendar.holidays': { name: 'Holidays', person: 'person.kim' } };
  const at = (entity, summary, start, end, extra) =>
    timed(entity, summary, `2027-01-13T${start}`, `2027-01-13T${end}`, extra);
  const kim = (m) => m.tiles.find((item) => item.name === 'Kim');
  const withKim = (language) => ({ ...hass({ language }), states: { ...hass().states, 'person.kim': person('Kim') } });
  const buildKim = (events, language = 'en') =>
    todayModel({
      entities: [...ENTITIES, 'calendar.holidays'],
      events,
      calendars: CALENDARS,
      foreign: FOREIGN,
      types: TYPES,
      hass: withKim(language),
      now: NOW,
    });

  it('dots and words the event on now, never filled, in English and German', () => {
    const events = [at('calendar.holidays', 'Dentist', '13:00', '15:00', { status: 'tentative' })];
    for (const [language, word] of [
      ['en', 'Provisional'],
      ['de', 'Provisorisch'],
    ]) {
      const m = buildKim(events, language);
      expect(kim(m).nowView).toMatchObject({ filled: false, provisional: true, provisionalText: word });
      const [now] = byClass(render(m), 'provisional');
      expect(now.className).toBe('now provisional');
      expect(byClass(now, 'provisional-tag').map((n) => n.textContent)).toEqual([word]);
    }
  });

  it('words the next event and the rows of tomorrow', () => {
    const m = buildKim([at('calendar.holidays', 'Dentist', '16:00', '17:00', { status: 'tentative' })]);
    expect(kim(m).nextView).toMatchObject({ provisional: true, provisionalText: 'Provisional' });
    const nexts = byClass(render(m), 'next').filter((n) => byClass(n, 'provisional-tag').length);
    expect(nexts).toHaveLength(1);
    const trip = timed('calendar.holidays', 'Trip', '2027-01-14T09:00', '2027-01-14T10:00', { status: 'tentative' });
    const t = buildKim([trip]);
    expect(t.tomorrow.rows[0]).toMatchObject({ provisional: true, provisionalText: 'Provisional' });
    expect(byClass(render(t), 'provisional-tag')).toHaveLength(1);
  });

  it('leaves confirmed, missing and own events as they are', () => {
    const m = buildKim([
      at('calendar.holidays', 'Dentist', '13:00', '15:00', { status: 'confirmed' }),
      at('calendar.sam', 'Library', '13:15', '14:30', { event_type: 'library', status: 'tentative' }),
    ]);
    expect(JSON.stringify(m.tiles)).not.toContain('provisional');
    expect(byClass(render(m), 'provisional-tag')).toHaveLength(0);
  });
});

describe('Tomorrow time column (#238)', () => {
  it('is as wide as the widest time, no more', () => {
    expect(timeColumnChars([{ time: '08:30' }, { time: 'All day' }, { time: '8:30 PM' }])).toBe(7);
    expect(timeColumnChars([{ time: '08:30' }])).toBe(5);
    expect(timeColumnChars([])).toBe(0);
    expect(TODAY_STYLE).toContain('.tomorrow .time { min-width: calc(var(--time-ch');
  });
});
