// The section "Linked with other calendars" of the tab Setup (issue #125) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CunningPlanSettings, SECTIONS, sectionSummary } from '../custom_components/cunning_plan/frontend/cunning-plan-settings.js';
import { linkOffers, normalizeEvent } from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';
import {
  LINK_DAYS,
  LINK_TEXTS,
  linkCalendars,
  linkQuestions,
  linkRows,
  linksContext,
  linksModel,
  linksSpan,
  loadLinkEvents,
  renderLinks,
} from '../custom_components/cunning_plan/frontend/cunning-plan-links.js';

// Invented household.
const ALEX = 'calendar.alex_plan';
const KIM = 'calendar.kim_plan';
const LAWN = 'calendar.front_lawn';
const GOOGLE = 'calendar.google_home';
const SCHOOL = 'calendar.school';

const TYPES = {
  sport: { key: 'sport', name: 'Sport', daily_routine: false },
  sleep: { key: 'sleep', name: 'Sleep', daily_routine: true },
};
const OWN = {
  [ALEX]: { name: 'Alex', types: [], person: null, color: '#1565c0', icon: null, control: true },
  [KIM]: { name: 'Kim', types: [], person: 'person.kim', color: '#ad1457', icon: null, control: true },
  [LAWN]: { name: 'Front lawn', types: [], person: null, color: '#2e7d32', icon: 'mdi:mower', control: false },
};
const FOREIGN = {
  [GOOGLE]: { name: 'Home', person: null, color: null, icon: null, control: true },
  [SCHOOL]: { name: 'School', person: null, color: null, icon: null, control: false },
};
const ORDER = [ALEX, KIM, GOOGLE, LAWN, SCHOOL];

function config(extra = {}) {
  return {
    types: TYPES,
    calendars: OWN,
    foreign: FOREIGN,
    order: ORDER,
    settings: { first_tab: 'calendar', settings_access: 'admin', sidebar_title: '', can_edit: true, can_edit_access: true },
    ...extra,
  };
}

function hass(extra = {}) {
  return {
    language: 'en',
    locale: { language: 'en', time_zone: 'server', time_format: '24' },
    config: { time_zone: 'UTC' },
    user: { is_admin: true },
    states: { 'person.kim': { attributes: { friendly_name: 'Kim', entity_picture: '/local/kim.png' } } },
    ...extra,
  };
}

// The raw answer of GET /api/calendars/<entity>.
function raw(uid, summary, { day = '2027-01-12', from = '14:00', to = '15:00', ...rest } = {}) {
  return { uid, summary, start: `${day}T${from}:00Z`, end: `${day}T${to}:00Z`, ...rest };
}

const event = (entity, data) => normalizeEvent(data, entity, 'UTC');

function ctxOf(events, { cfg = config(), failed = [] } = {}) {
  events.forEach((e, index) => {
    e.index = index;
  });
  return linksContext(cfg, hass(), events, { now: new Date('2027-01-11T08:00:00Z'), failed });
}

describe('reading', () => {
  it('reads from the start of today for 30 days', () => {
    expect(LINK_DAYS).toBe(30);
    const span = linksSpan(new Date('2027-01-11T08:00:00Z'), 'UTC');
    expect(span.start.toISOString()).toBe('2027-01-11T00:00:00.000Z');
    expect(span.end.toISOString()).toBe('2027-02-10T00:00:00.000Z');
  });

  it('asks every listed calendar, shown or not, and names the ones it could not read', async () => {
    expect(linkCalendars(config({ order: [ALEX] })).sort()).toEqual([ALEX, GOOGLE, KIM, LAWN, SCHOOL].sort());
    const callApi = vi.fn(async (method, path) => {
      if (path.startsWith(`calendars/${SCHOOL}?`)) throw new Error('offline');
      return path.startsWith(`calendars/${ALEX}?`) ? [raw('a-1', 'Swim')] : [];
    });
    const out = await loadLinkEvents(hass({ callApi }), [ALEX, SCHOOL], new Date('2027-01-11T08:00:00Z'));
    expect(callApi).toHaveBeenCalledTimes(2);
    expect(callApi.mock.calls[0][1]).toBe(
      'calendars/calendar.alex_plan?start=2027-01-11T00%3A00%3A00.000Z&end=2027-02-10T00%3A00%3A00.000Z',
    );
    expect(out.events.map((e) => [e.entity, e.uid])).toEqual([[ALEX, 'a-1']]);
    expect(out.failed).toEqual([SCHOOL]);
  });
});

describe('the links', () => {
  const source = (uid, extra = {}) => ({ calendar: GOOGLE, uid, ...extra });

  it('lists a single event with the title of the other one and the call that separates them', () => {
    const events = [
      event(ALEX, raw('a-1', 'Dance', { event_type: 'sport', source: source('g-1') })),
      event(GOOGLE, raw('g-1', 'Dance class Alex')),
    ];
    const rows = linkRows(events, ctxOf(events));
    expect(rows).toHaveLength(1);
    expect(rows[0].other.summary).toBe('Dance class Alex');
    expect(rows[0].gone).toBe(false);
    expect(rows[0].call).toEqual({ entity: ALEX, service: 'unlink_event', data: { uid: 'a-1' } });
  });

  it('lists a series once, and a link of one occurrence for that one', () => {
    const day = (n) => `2027-01-${String(12 + n).padStart(2, '0')}`;
    const whole = [0, 1, 2].map((n) =>
      event(ALEX, raw('a-1', 'Dance', { day: day(n), event_type: 'sport', recurrence_id: `r${n}`, source: source('g-1') })),
    );
    const foreign = [0, 1, 2].map((n) => event(GOOGLE, raw('g-1', 'Dance class', { day: day(n), recurrence_id: `f${n}` })));
    const all = [...whole, ...foreign];
    const rows = linkRows(all, ctxOf(all));
    expect(rows).toHaveLength(1);
    expect(rows[0].call.data).toEqual({ uid: 'a-1' });

    const single = [0, 1].map((n) =>
      event(ALEX, raw('a-1', 'Dance', { day: day(n), event_type: 'sport', recurrence_id: `r${n}`, source: source('g-1', { recurrence_id: `f${n}` }) })),
    );
    const some = [...single, ...foreign.slice(0, 2)];
    const each = linkRows(some, ctxOf(some));
    expect(each.map((row) => row.call.data)).toEqual([
      { uid: 'a-1', recurrence_id: 'r0' },
      { uid: 'a-1', recurrence_id: 'r1' },
    ]);
    expect(each.map((row) => row.other.recurrenceId)).toEqual(['f0', 'f1']);
  });

  it('says so when the other event is gone, but not when its calendar could not be read', () => {
    const events = [event(ALEX, raw('a-1', 'Dance', { event_type: 'sport', source: source('g-1') }))];
    expect(linkRows(events, ctxOf(events))[0]).toMatchObject({ other: null, gone: true });
    expect(linkRows(events, ctxOf(events, { failed: [GOOGLE] }))[0]).toMatchObject({ other: null, gone: false });
    const model = linksModel({ config: config(), hass: hass(), state: { events, failed: [] }, now: new Date('2027-01-11T08:00:00Z') });
    expect(model.rows[0].sub).toBe('The other event is gone');
    expect(model.rows[0].gone).toBe(true);
  });

  it('lists a link between our own calendars once, not per side, a series too', () => {
    const one = [
      event(ALEX, raw('a-1', 'Swim', { event_type: 'sport', group: 'g1' })),
      event(KIM, raw('k-1', 'Lessons', { event_type: 'sport', group: 'g1' })),
    ];
    const rows = linkRows(one, ctxOf(one));
    expect(rows).toHaveLength(1);
    expect(rows[0].entities).toEqual([ALEX, KIM]);
    expect(rows[0].other.summary).toBe('Lessons');
    expect(rows[0].call).toEqual({ entity: ALEX, service: 'unlink_event', data: { uid: 'a-1' } });

    const series = ['12', '13', '14'].flatMap((d) => [
      event(ALEX, raw('a-1', 'Swim', { day: `2027-01-${d}`, event_type: 'sport', group: 'g1', recurrence_id: `a${d}` })),
      event(KIM, raw('k-1', 'Lessons', { day: `2027-01-${d}`, event_type: 'sport', group: 'g1', recurrence_id: `k${d}` })),
    ]);
    expect(linkRows(series, ctxOf(series))).toHaveLength(1);
  });

  it('draws both pictures overlapping, the title, the gray line and a chain to separate', () => {
    const events = [
      event(KIM, raw('k-1', 'Dance', { event_type: 'sport', source: source('g-1') })),
      event(GOOGLE, raw('g-1', 'Dance class Alex')),
    ];
    const model = linksModel({ config: config(), hass: hass(), state: { events, failed: [] }, now: new Date('2027-01-11T08:00:00Z') });
    expect(model.rows[0].pictures.map((p) => p.picture)).toEqual(['/local/kim.png', null]);
    expect(model.rows[0].sub).toBe('Same as "Dance class Alex"');
    const out = render(model, {});
    expect(byClass(out, 'pair')).toHaveLength(1);
    expect(byClass(byClass(out, 'pair')[0], 'ring')).toHaveLength(2);
    const chain = byFocus(out, `unlink-${model.rows[0].key}`);
    expect(chain.attributes['aria-label']).toBe('Separate');
    expect(all(chain, (n) => n.attributes?.icon === 'mdi:link-variant')).toHaveLength(1);
  });

  it('asks before separating, and only then calls', () => {
    const events = [
      event(ALEX, raw('a-1', 'Dance', { event_type: 'sport', source: source('g-1') })),
      event(GOOGLE, raw('g-1', 'Dance class')),
    ];
    const ask = vi.fn();
    const separate = vi.fn();
    const state = { events, failed: [] };
    const now = new Date('2027-01-11T08:00:00Z');
    const key = linksModel({ config: config(), hass: hass(), state, now }).rows[0].key;
    byFocus(render(linksModel({ config: config(), hass: hass(), state, now }), { ask, separate }), `unlink-${key}`).fire('click');
    expect(ask).toHaveBeenCalledWith(key);
    expect(separate).not.toHaveBeenCalled();
    const asking = render(linksModel({ config: config(), hass: hass(), state: { ...state, asking: key }, now }), { ask, separate });
    expect(asking.textContent).toContain('Separate them? Our event keeps its last times.');
    byFocus(asking, `separate-${key}`).fire('click');
    expect(separate).toHaveBeenCalledWith(expect.objectContaining({ call: { entity: ALEX, service: 'unlink_event', data: { uid: 'a-1' } } }));
    byFocus(asking, `cancel-${key}`).fire('click');
    expect(ask).toHaveBeenLastCalledWith(null);
  });

  it('offers no chain for a calendar the user may not control', () => {
    const events = [event(LAWN, raw('l-1', 'Mowing', { event_type: 'sport', source: source('g-1') })), event(GOOGLE, raw('g-1', 'Mow'))];
    const rows = linkRows(events, ctxOf(events));
    expect(rows[0].call).toBeNull();
    const model = linksModel({ config: config(), hass: hass(), state: { events, failed: [] }, now: new Date('2027-01-11T08:00:00Z') });
    expect(byClass(render(model, {}), 'round-only')).toHaveLength(0);
  });

  it('says "No linked events" when there is nothing to show', () => {
    const model = linksModel({ config: config(), hass: hass(), state: { events: [], failed: [] }, now: new Date() });
    expect(render(model, {}).textContent).toContain('No linked events');
  });

  it('is a quiet shape until the events are read', () => {
    const model = linksModel({ config: config(), hass: hass(), state: null });
    const out = render(model, {});
    expect(out.attributes['aria-busy']).toBe('true');
    expect(byClass(out, 'loading')).toHaveLength(1);
  });
});

describe('the questions', () => {
  const swim = (extra = {}) => event(ALEX, raw('a-1', 'Swim', { event_type: 'sport', ...extra }));
  const pool = (extra = {}, entity = GOOGLE) => event(entity, raw('g-1', 'Pool', extra));
  const ask = (events, options) => linkQuestions(events, ctxOf(events, options));

  it('finds an event of ours and one of another calendar at exactly the same time', () => {
    const [question] = ask([swim(), pool()]);
    expect(question.link).toEqual({
      entity: ALEX,
      service: 'link_event',
      data: { uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' },
    });
    expect(question.keep).toEqual({
      entity: ALEX,
      service: 'keep_apart',
      data: { uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' },
    });
  });

  it('asks about a pair of our own calendars once, not from both sides', () => {
    const events = [swim(), event(KIM, raw('k-1', 'Lessons', { event_type: 'sport' }))];
    expect(ask(events)).toHaveLength(1);
  });

  it('leaves out what is linked, not the same, at another time, daily routine or not ours to change', () => {
    expect(ask([swim({ source: { calendar: GOOGLE, uid: 'g-1' } }), pool()])).toEqual([]);
    expect(ask([swim({ group: 'g1' }), pool()])).toEqual([]);
    expect(ask([swim(), pool({ source: null, group: 'g9' })])).toEqual([]);
    expect(ask([swim({ not_same: [{ calendar: GOOGLE, uid: 'g-1' }] }), pool()])).toEqual([]);
    expect(ask([swim(), pool({ not_same: [{ calendar: ALEX, uid: 'a-1' }] })])).toEqual([]);
    expect(ask([swim(), pool({ from: '14:05' })])).toEqual([]);
    expect(ask([swim(), pool({ day: '2027-01-13' })])).toEqual([]);
    expect(ask([swim({ event_type: 'sleep' }), pool()])).toEqual([]);
    expect(ask([event(LAWN, raw('l-1', 'Mowing', { event_type: 'sport' })), pool()])).toEqual([]);
    expect(ask([swim(), pool({}, SCHOOL)])).toHaveLength(1);
    expect(ask([swim(), pool({ title: 'x' }, ALEX)])).toEqual([]);
    expect(ask([swim(), event(GOOGLE, raw('g-1', 'swim'))])).toEqual([]);
  });

  it('asks about a series once', () => {
    const days = ['12', '13', '14'];
    const events = [
      ...days.map((d) => swim({ day: `2027-01-${d}`, recurrence_id: `a${d}` })),
      ...days.map((d) => pool({ day: `2027-01-${d}`, recurrence_id: `g${d}` })),
    ];
    expect(ask(events)).toHaveLength(1);
  });

  it('is still offered by the opened event when marked as not the same: the way back', () => {
    const marked = swim({ not_same: [{ calendar: GOOGLE, uid: 'g-1' }] });
    const events = [marked, pool()];
    const offers = linkOffers(marked, { ...ctxOf(events), all: events });
    expect(offers).toHaveLength(1);
    expect(offers[0].apart).toBe(true);
    expect(linkOffers(swim(), { ...ctxOf([swim(), pool()]), all: [swim(), pool()] })[0].apart).toBe(false);
  });

  it('shows one question at a time with "1 of 3", both titles in quotes with day and time', () => {
    const events = [
      swim(),
      pool(),
      event(ALEX, raw('a-2', 'Piano', { event_type: 'sport', day: '2027-01-13' })),
      event(GOOGLE, raw('g-2', 'Lesson', { day: '2027-01-13' })),
      event(ALEX, raw('a-3', 'Yoga', { event_type: 'sport', day: '2027-01-14' })),
      event(GOOGLE, raw('g-3', 'Stretch', { day: '2027-01-14' })),
    ];
    const state = { events, failed: [] };
    const now = new Date('2027-01-11T08:00:00Z');
    const model = linksModel({ config: config(), hass: hass(), state, now });
    expect(model.question.position).toBe(1);
    expect(model.question.total).toBe(3);
    expect(model.question.lines).toEqual([
      '"Swim" · Alex · Tue, Jan 12, 14:00 – 15:00',
      '"Pool" · Home · Tue, Jan 12, 14:00 – 15:00',
    ]);
    const out = render(model, {});
    expect(out.textContent).toContain('Same event?');
    expect(out.textContent).toContain('1 of 3');
    expect(byClass(out, 'notice').length).toBeGreaterThan(0);
    expect(model.rows).toEqual([]);
    expect(out.textContent).not.toContain('No linked events');
    // After one answer the next is the second of three.
    const next = linksModel({ config: config(), hass: hass(), state: { ...state, answered: 1, events: events.slice(2) }, now });
    expect(next.question.position).toBe(2);
    expect(next.question.total).toBe(3);
    // A single question has no counter.
    const one = linksModel({ config: config(), hass: hass(), state: { events: events.slice(0, 2), failed: [] }, now });
    expect(render(one, {}).textContent).not.toMatch(/\d of \d/);
  });

  it('has "Link them" as the main button and "Not the same" plain, each with its call', () => {
    const events = [swim(), pool()];
    const model = linksModel({ config: config(), hass: hass(), state: { events, failed: [] }, now: new Date('2027-01-11T08:00:00Z') });
    const link = vi.fn();
    const keep = vi.fn();
    const out = render(model, { link, keep });
    expect(byFocus(out, 'link-them').className).toBe('button main');
    expect(byFocus(out, 'not-the-same').className).toBe('button plain');
    byFocus(out, 'link-them').fire('click');
    expect(link).toHaveBeenCalledWith(expect.objectContaining({ link: model.question.link }));
    byFocus(out, 'not-the-same').fire('click');
    expect(keep).toHaveBeenCalledWith(expect.objectContaining({ keep: model.question.keep }));
  });

  it('has the same words in German', () => {
    expect(Object.keys(LINK_TEXTS.de).sort()).toEqual(Object.keys(LINK_TEXTS.en).sort());
  });
});

describe('in the element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function start({ callApi, callWS, narrow = false, section = 'links' }) {
    vi.stubGlobal('document', doc);
    const element = new CunningPlanSettings();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.onChanged = vi.fn();
    element.onDenied = vi.fn();
    element.connectedCallback();
    element.hass = hass({ callApi, callWS });
    element.narrow = narrow;
    element.section = section;
    element.config = config();
    return element;
  }
  const root = (element) => element._content.children[0];
  const flush = async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  };
  const message = (service, entity, data) => ({
    type: 'call_service',
    domain: 'cunning_plan',
    service,
    service_data: data,
    target: { entity_id: entity },
  });

  function calendars(data) {
    return vi.fn(async (method, path) => data[path.slice('calendars/'.length).split('?')[0]] ?? []);
  }

  it('is an area of Setup, read for the overview and its page with one fetch, and not for the others', async () => {
    expect(SECTIONS.map((s) => s.key)).toContain('links');
    expect(sectionSummary('links', config(), 'en')).toBe('Same events in several calendars');
    const callApi = calendars({});
    const element = start({ callApi, callWS: vi.fn(), narrow: true, section: null });
    await flush();
    expect(callApi).toHaveBeenCalledTimes(5);
    // Switching between the overview and the page does not read again.
    element.section = 'links';
    await flush();
    element.section = null;
    await flush();
    expect(callApi).toHaveBeenCalledTimes(5);
    element.section = 'routine';
    await flush();
    expect(callApi).toHaveBeenCalledTimes(5);
    // Leaving and coming back reads again.
    element.section = 'links';
    await flush();
    expect(callApi).toHaveBeenCalledTimes(10);
  });

  it('has the title "Linked events" and says in a small line what is looked for', async () => {
    const element = start({ callApi: calendars({}), callWS: vi.fn(), section: 'links' });
    await flush();
    const page = element._content.children[0];
    expect(page.children[0].className).toBe('way-back wide');
    expect(page.children[0].textContent).toContain('Linked events');
    const intro = byClass(page, 'small').find((node) => node.textContent === 'The same event in one of our calendars and in another one, looked for in the next 30 days.');
    expect(intro).toBeDefined();
    expect(LINK_TEXTS.de.intro).toBe('Derselbe Termin in einem eigenen und in einem anderen Kalender, gesucht in den nächsten 30 Tagen.');
    expect(LINK_TEXTS.de.name).toBe('Verknüpfte Termine');
  });

  it('counts the links and the open questions in the overview once they are read', async () => {
    const callApi = calendars({ [ALEX]: [raw('a-1', 'Swim', { event_type: 'sport' })], [SCHOOL]: [raw('s-1', 'PE', { day: '2027-01-12' })] });
    const element = start({ callApi, callWS: vi.fn(), section: null });
    expect(element._content.children[0].textContent).toContain('Same events in several calendars');
    await flush();
    expect(element._content.children[0].textContent).not.toContain('Same events in several calendars');
  });

  const data = () => ({
    [ALEX]: [raw('a-1', 'Swim', { event_type: 'sport' }), raw('a-2', 'Piano', { event_type: 'sport', day: '2027-01-13' })],
    [GOOGLE]: [raw('g-1', 'Pool'), raw('g-2', 'Lesson', { day: '2027-01-13' })],
  });

  it('calls exactly link_event for "Link them", then shows the link and the next question', async () => {
    const store = data();
    const callApi = vi.fn(async (method, path) => store[path.slice('calendars/'.length).split('?')[0]] ?? []);
    const callWS = vi.fn(async (msg) => {
      if (msg.service === 'link_event') store[ALEX][0] = { ...store[ALEX][0], source: { calendar: GOOGLE, uid: 'g-1' } };
    });
    const element = start({ callApi, callWS });
    await flush();
    expect(root(element).textContent).toContain('1 of 2');
    byFocus(root(element), 'link-them').fire('click');
    await flush();
    expect(callWS).toHaveBeenCalledTimes(1);
    expect(callWS).toHaveBeenCalledWith(message('link_event', ALEX, { uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' }));
    const text = root(element).textContent;
    expect(text).toContain('2 of 2');
    expect(text).toContain('Same as "Pool"');
  });

  it('calls exactly keep_apart for "Not the same" and leaves the pair out afterwards', async () => {
    const store = data();
    const callApi = vi.fn(async (method, path) => store[path.slice('calendars/'.length).split('?')[0]] ?? []);
    const callWS = vi.fn(async (msg) => {
      if (msg.service === 'keep_apart') store[ALEX][0] = { ...store[ALEX][0], not_same: [{ calendar: GOOGLE, uid: 'g-1' }] };
    });
    const element = start({ callApi, callWS });
    await flush();
    byFocus(root(element), 'not-the-same').fire('click');
    await flush();
    expect(callWS).toHaveBeenCalledWith(message('keep_apart', ALEX, { uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' }));
    expect(root(element).textContent).toContain('"Piano"');
    expect(root(element).textContent).not.toContain('"Swim"');
  });

  it('keeps the question and says why when a call fails', async () => {
    const store = data();
    const callApi = vi.fn(async (method, path) => store[path.slice('calendars/'.length).split('?')[0]] ?? []);
    const callWS = vi.fn(async () => {
      throw { code: 'home_assistant_error', message: 'Calendar is read only' };
    });
    const element = start({ callApi, callWS });
    await flush();
    const reads = callApi.mock.calls.length;
    byFocus(root(element), 'link-them').fire('click');
    await flush();
    const text = root(element).textContent;
    expect(text).toContain('"Swim"');
    expect(text).toContain('1 of 2');
    expect(text).toContain('Not saved: Calendar is read only');
    expect(callApi.mock.calls.length).toBe(reads);
    // A second tap tries again.
    byFocus(root(element), 'not-the-same').fire('click');
    await flush();
    expect(callWS).toHaveBeenCalledTimes(2);
    expect(callWS.mock.calls[1][0].service).toBe('keep_apart');
  });

  it('separates after the question with unlink_event and lists the links', async () => {
    const store = {
      [ALEX]: [raw('a-1', 'Dance', { event_type: 'sport', source: { calendar: GOOGLE, uid: 'g-1' } })],
      [GOOGLE]: [raw('g-1', 'Dance class Alex')],
    };
    const callApi = vi.fn(async (method, path) => store[path.slice('calendars/'.length).split('?')[0]] ?? []);
    const callWS = vi.fn(async (msg) => {
      if (msg.service === 'unlink_event') store[ALEX][0] = raw('a-1', 'Dance', { event_type: 'sport' });
    });
    const element = start({ callApi, callWS });
    await flush();
    expect(root(element).textContent).toContain('Same as "Dance class Alex"');
    const key = all(root(element), (n) => String(n.attributes?.['data-focus']).startsWith('unlink-'))[0].attributes['data-focus'];
    byFocus(root(element), key).fire('click');
    expect(callWS).not.toHaveBeenCalled();
    expect(root(element).textContent).toContain('Separate them? Our event keeps its last times.');
    byFocus(root(element), `separate-${key.slice('unlink-'.length)}`).fire('click');
    await flush();
    expect(callWS).toHaveBeenCalledWith(message('unlink_event', ALEX, { uid: 'a-1' }));
    expect(root(element).textContent).not.toContain('Same as');
  });
});

// --- helpers of the fake document -------------------------------------------

function fakeNode(tag) {
  return {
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
    fire(type, event = {}) {
      for (const fn of this.listeners[type] ?? []) fn({ preventDefault() {}, ...event });
    },
    append(...nodes) {
      this.children.push(...nodes.map((node) => (typeof node === 'string' ? Object.assign(fakeNode('#text'), { text: node }) : node)));
    },
    appendChild(node) {
      this.children.push(node);
      return node;
    },
    prepend(node) {
      this.children.unshift(node);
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
}

const doc = { createElement: fakeNode, createElementNS: (ns, tag) => fakeNode(tag) };

function all(node, test, found = []) {
  if (test(node)) found.push(node);
  for (const child of node.children ?? []) all(child, test, found);
  return found;
}

const byClass = (root, name) => all(root, (n) => String(n.className).split(' ').includes(name));
const byFocus = (root, key) => all(root, (n) => n.attributes?.['data-focus'] === key)[0];
const render = (model, handlers) => renderLinks(doc, model, handlers);
