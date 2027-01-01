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
  renderToday,
  shownCalendars,
  todayModel,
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
    expect(alex.nextView).toEqual({ time: 'Next 17:30', title: 'Swimming', icon: 'mdi:swim' });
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
      title: 'Nothing more today',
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
  it('offers the integration page to administrators and the calendar to everyone else', () => {
    expect(emptyModel(hass({ admin: true }))).toEqual({
      text: 'No calendar to show yet.',
      button: 'Set up calendars',
      action: 'integration',
    });
    expect(emptyModel(hass({ admin: false }))).toEqual({
      text: 'No calendar to show yet.',
      button: 'Open calendar',
      action: 'calendar',
    });
    expect(emptyModel(hass({ language: 'de', admin: false })).button).toBe('Kalender öffnen');
  });

  it('is there without a calendar to show, with the icon and one button', () => {
    const empty = vi.fn();
    const m = todayModel({ entities: [], events: null, hass: hass(), now: NOW });
    const out = render(m, { iconUrl: '/icon.svg', empty });
    expect(all(out, (node) => node.tagName === 'img')[0].attributes.src).toBe('/icon.svg');
    const buttons = all(out, (node) => node.tagName === 'button');
    expect(buttons).toHaveLength(1);
    buttons[0].fire('click');
    expect(empty).toHaveBeenCalledWith('integration');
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
    expect(none.status).toEqual({ kind: 'ok', title: 'Heute nichts mehr', detail: 'Morgen: nichts geplant' });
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
    expect(path).toContain('start=2027-01-12T23%3A00%3A00.000Z');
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
});
