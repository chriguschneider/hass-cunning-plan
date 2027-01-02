// The calendar page in the sidebar (issues #110, #111) in Node: no browser.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CARD_CHANGED_EVENT,
  CARD_SEARCH_EVENT,
  SEARCH_STATE,
  isSearchRoute,
  pushedSearch,
  searchPath,
  CunningPlanPanel,
  GONE_DELAY_MS,
  PAGE_TABS,
  PAGE_TITLE,
  PANEL_TAG,
  STYLE,
  TAB_ICONS,
  badgeCount,
  calendarIdsKey,
  cardUrl,
  designUrl,
  frameLayout,
  iconUrl,
  isDark,
  navigateTo,
  noCalendarAtAll,
  orderTabs,
  pageAccess,
  pageCalendars,
  pageConfig,
  pageWidth,
  panelLanguage,
  panelText,
  tabFromRoute,
  tabKeyTarget,
  tabLabel,
  tabPath,
  stepsUrl,
  todayUrl,
} from '../custom_components/cunning_plan/frontend/cunning-plan-panel.js';
import { CunningPlanCard, PAGE_CHANGED_EVENT, SEARCH_EVENT } from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';
import { DESIGN } from '../custom_components/cunning_plan/frontend/cunning-plan-design.js';
import * as stepsLib from '../custom_components/cunning_plan/frontend/cunning-plan-steps.js';
import { TODAY_STYLE } from '../custom_components/cunning_plan/frontend/cunning-plan-today.js';

const FRONTEND = new URL('../custom_components/cunning_plan/frontend/', import.meta.url);

const calendar = (name) => ({ state: 'off', attributes: { friendly_name: name } });

// Invented household: two of our calendars, two foreign ones, one hidden.
function hass(extra = {}) {
  return {
    language: 'en',
    states: {
      'calendar.sleep_alex': calendar('Sleep Alex'),
      'calendar.mowing': calendar('Mowing'),
      'calendar.school': calendar('School'),
      'calendar.birthdays': calendar('Birthdays'),
      'calendar.hidden_one': calendar('Archive'),
      'light.front_lawn': { state: 'on', attributes: { friendly_name: 'Front lawn' } },
    },
    entities: {
      'calendar.hidden_one': { entity_id: 'calendar.hidden_one', hidden: true },
      'calendar.school': { entity_id: 'calendar.school', hidden: false },
    },
    callWS: vi.fn(async () => ({ calendars: OWN, settings: {} })),
    // An administrator sees the page at once; the others wait for the server (#205).
    user: { is_admin: true },
    ...extra,
  };
}

const OWN = {
  'calendar.sleep_alex': { name: 'Sleep Alex' },
  'calendar.mowing': { name: 'Mowing' },
};

function fakeCard() {
  return {
    configs: [],
    pages: [],
    setConfig(config) {
      this.configs.push(config);
    },
    set page(value) {
      this.pages.push(value);
    },
  };
}

describe('pageCalendars', () => {
  it('lists our calendars first, then the others, each by name', () => {
    expect(pageCalendars(hass(), OWN)).toEqual([
      'calendar.mowing',
      'calendar.sleep_alex',
      'calendar.birthdays',
      'calendar.school',
    ]);
  });

  it('leaves out calendars hidden in the entity registry, ours too', () => {
    const own = { ...OWN, 'calendar.hidden_one': { name: 'Archive' } };
    expect(pageCalendars(hass(), own)).not.toContain('calendar.hidden_one');
  });

  it('shows every calendar before cunning_plan/config answered', () => {
    expect(pageCalendars(hass(), {})).toEqual([
      'calendar.birthdays',
      'calendar.mowing',
      'calendar.school',
      'calendar.sleep_alex',
    ]);
  });

  it('leaves out other calendars that are unavailable, but never ours', () => {
    const states = {
      ...hass().states,
      'calendar.school': { state: 'unavailable', attributes: { friendly_name: 'School' } },
      'calendar.mowing': { state: 'unavailable', attributes: { friendly_name: 'Mowing' } },
    };
    expect(pageCalendars(hass({ states }), OWN)).toEqual([
      'calendar.mowing',
      'calendar.sleep_alex',
      'calendar.birthdays',
    ]);
    const keep = new Set(['calendar.school']);
    expect(pageCalendars(hass({ states }), OWN, { keep })).toContain('calendar.school');
  });

  it('keeps the order while an unavailable calendar has lost its name', () => {
    const states = { ...hass().states, 'calendar.mowing': { state: 'unavailable', attributes: {} } };
    const own = { ...OWN, 'calendar.mowing': { name: 'Zone' } };
    const names = new Map([['calendar.mowing', 'Mowing']]);
    expect(pageCalendars(hass({ states }), own, { names })[0]).toBe('calendar.mowing');
  });

  it('takes only calendar entities', () => {
    expect(pageCalendars(hass(), OWN)).not.toContain('light.front_lawn');
  });
});

describe('pageConfig', () => {
  it('opens on the week when wide and on some days when narrow', () => {
    expect(pageConfig(['calendar.mowing'], false)).toEqual({ entities: ['calendar.mowing'], default_view: 'week' });
    expect(pageConfig(['calendar.mowing'], true).default_view).toBe('days');
  });
});

describe('cardUrl', () => {
  it('is the card beside the page, with the same query', () => {
    expect(cardUrl('http://ha.local:8123/cunning_plan/frontend/cunning-plan-panel.js?v=1.2.3')).toBe(
      'http://ha.local:8123/cunning_plan/frontend/cunning-plan-card.js?v=1.2.3',
    );
  });
});

describe('calendarIdsKey', () => {
  it('changes only when a calendar comes or goes', () => {
    const before = hass();
    const after = hass({ states: { ...before.states, 'light.x': { state: 'on' } } });
    expect(calendarIdsKey(after)).toBe(calendarIdsKey(before));
    const more = hass({ states: { ...before.states, 'calendar.new': calendar('New') } });
    expect(calendarIdsKey(more)).not.toBe(calendarIdsKey(before));
  });
});

describe('CunningPlanPanel', () => {
  it('keeps the name of its head', () => {
    expect(PAGE_TITLE).toBe('Cunning Plan');
    expect(PANEL_TAG).toBe('cunning-plan-panel');
  });

  it('passes hass and narrow on to the card', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    const first = hass();
    panel.narrow = true;
    panel.hass = first;
    expect(card.hass).toBe(first);
    expect(card.pages.at(-1)).toEqual({ narrow: true });

    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    expect(first.callWS).toHaveBeenCalledWith({ type: 'cunning_plan/config' });
    expect(card.configs[0]).toEqual({
      entities: ['calendar.mowing', 'calendar.sleep_alex', 'calendar.birthdays', 'calendar.school'],
      default_view: 'days',
    });

    panel.narrow = false;
    expect(card.pages.at(-1)).toEqual({ narrow: false });
    const next = hass({ callWS: first.callWS });
    panel.hass = next;
    expect(card.hass).toBe(next);
    // Same calendars: no new config, which would load the events again.
    expect(card.configs).toHaveLength(1);
    expect(first.callWS).toHaveBeenCalledTimes(1);
  });

  it('asks again and sets a new config when a calendar is added', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    const first = hass();
    panel.hass = first;
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    const own = { ...OWN, 'calendar.chores': { name: 'Chores' } };
    const callWS = vi.fn(async () => ({ calendars: own, settings: {} }));
    panel.hass = hass({ states: { ...first.states, 'calendar.chores': calendar('Chores') }, callWS });
    await vi.waitFor(() => expect(card.configs).toHaveLength(3));
    expect(card.configs.at(-1).entities.slice(0, 3)).toEqual([
      'calendar.chores',
      'calendar.mowing',
      'calendar.sleep_alex',
    ]);
  });

  it('shows the other calendars when cunning_plan/config fails', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    panel.hass = hass({ callWS: vi.fn(async () => Promise.reject(new Error('no'))) });
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    expect(card.configs[0].entities).toEqual([
      'calendar.birthdays',
      'calendar.mowing',
      'calendar.school',
      'calendar.sleep_alex',
    ]);
  });
});

describe('calendars of the server (#116)', () => {
  const answer = (order, first_tab = 'calendar') => ({
    calendars: OWN,
    settings: { first_tab },
    foreign: {},
    order,
  });

  it('shows the calendars of `order` in that order and only those', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    panel.hass = hass({ callWS: vi.fn(async () => answer(['calendar.school', 'calendar.mowing'])) });
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    expect(card.configs[0].entities).toEqual(['calendar.school', 'calendar.mowing']);
  });

  it('adds a calendar that came, and drops one switched off, without a reload', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    const first = hass({ callWS: vi.fn(async () => answer(['calendar.mowing', 'calendar.school'])) });
    panel.hass = first;
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    const states = { ...first.states, 'calendar.chores': calendar('Chores') };
    const callWS = vi.fn(async () => answer(['calendar.chores', 'calendar.mowing', 'calendar.school']));
    panel.hass = hass({ states, callWS });
    await vi.waitFor(() => expect(card.configs).toHaveLength(2));
    expect(card.configs[1].entities).toEqual(['calendar.chores', 'calendar.mowing', 'calendar.school']);
    // Switched off in Setup: no state changes, coming back to a tab asks again.
    panel._tabs = orderTabs(PAGE_TABS);
    callWS.mockImplementation(async () => answer(['calendar.chores', 'calendar.school']));
    panel._active = 'calendar';
    panel.selectTab('today');
    await vi.waitFor(() => expect(card.configs).toHaveLength(3));
    expect(card.configs[2].entities).toEqual(['calendar.chores', 'calendar.school']);
  });

  it('lists the calendars itself when the server sends no order', () => {
    const list = pageCalendars(hass(), OWN, { order: null });
    expect(list).toEqual(pageCalendars(hass(), OWN));
    expect(list).toContain('calendar.birthdays');
  });

  it('opens with first_tab, and an address with a tab goes first', async () => {
    const tabs = orderTabs(PAGE_TABS);
    expect(tabFromRoute({ path: '' }, tabs, 'today')).toBe('today');
    expect(tabFromRoute({ path: '/calendar' }, tabs, 'today')).toBe('calendar');
    expect(tabFromRoute({ path: '/today' }, tabs, 'calendar')).toBe('today');
    expect(tabFromRoute({ path: '/nothing' }, tabs, 'today')).toBe('today');
    expect(tabFromRoute({ path: '' }, tabs, 'setup')).toBe('calendar');
    expect(tabFromRoute({ path: '' }, tabs)).toBe('calendar');

    const open = async (path, first) => {
      const panel = new CunningPlanPanel();
      panel._card = fakeCard();
      panel.route = { prefix: '/cunning_plan', path };
      panel.hass = hass({ callWS: vi.fn(async () => answer(['calendar.mowing'], first)) });
      await vi.waitFor(() => expect(panel._order).not.toBeNull());
      return panel;
    };
    expect((await open('', 'today')).activeTab).toBe('today');
    expect((await open('/calendar', 'today')).activeTab).toBe('calendar');
    expect((await open('', 'calendar')).activeTab).toBe('calendar');
  });

  it('does not take a tab away that the user already chose', async () => {
    const panel = new CunningPlanPanel();
    panel._card = fakeCard();
    panel.route = { prefix: '/cunning_plan', path: '' };
    panel.selectTab('calendar');
    panel.hass = hass({ callWS: vi.fn(async () => answer(['calendar.mowing'], 'today')) });
    await vi.waitFor(() => expect(panel._order).not.toBeNull());
    expect(panel.activeTab).toBe('calendar');
  });

  it('works with a server that sends neither order nor first_tab', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    panel.hass = hass();
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    expect(panel._order).toBeNull();
    expect(panel.activeTab).toBe('calendar');
    expect(card.configs[0].entities).toContain('calendar.birthdays');
  });
});

describe('calendars that come and go (#111)', () => {
  afterEach(() => vi.useRealTimers());

  const SCHOOL = 'calendar.school';
  const down = { state: 'unavailable', attributes: {} };
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const start = async (first) => {
    vi.useFakeTimers();
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    panel.hass = first;
    await settle();
    return { panel, card, shown: () => card.configs.at(-1).entities };
  };

  it('is not there when unavailable at the start, and comes without a reload', async () => {
    const first = hass();
    const { panel, card, shown } = await start({ ...first, states: { ...first.states, [SCHOOL]: down } });
    expect(shown()).not.toContain(SCHOOL);
    panel.hass = first;
    expect(shown()).toContain(SCHOOL);
    expect(card.configs).toHaveLength(2);
  });

  it('stays during a short outage, without a new config', async () => {
    const first = hass();
    const { panel, card } = await start(first);
    panel.hass = { ...first, states: { ...first.states, [SCHOOL]: down } };
    await vi.advanceTimersByTimeAsync(GONE_DELAY_MS - 1000);
    // Without an entry in the registry the entity is gone for a moment.
    const { [SCHOOL]: _gone, ...without } = first.states;
    panel.hass = { ...first, states: without };
    await settle();
    panel.hass = first;
    await vi.advanceTimersByTimeAsync(2 * GONE_DELAY_MS);
    expect(card.configs).toHaveLength(1);
  });

  it('goes after a longer outage by itself, and comes back', async () => {
    const first = hass();
    const { panel, card, shown } = await start(first);
    panel.hass = { ...first, states: { ...first.states, [SCHOOL]: down } };
    await vi.advanceTimersByTimeAsync(GONE_DELAY_MS);
    expect(card.configs).toHaveLength(2);
    expect(shown()).not.toContain(SCHOOL);
    panel.hass = first;
    expect(shown()).toContain(SCHOOL);
  });

  it('keeps our calendars while the integration reloads, and asks again', async () => {
    const first = hass();
    const { panel, card } = await start(first);
    // The answer while it loads: no settings, calendars missing.
    const early = vi.fn(async () => ({ types: {}, calendars: {} }));
    const states = { ...first.states, 'calendar.mowing': down, 'calendar.new_one': calendar('New') };
    panel.hass = { ...first, states, callWS: early };
    await settle();
    expect(early).toHaveBeenCalledTimes(1);
    expect(card.configs.at(-1).entities.slice(0, 2)).toEqual(['calendar.mowing', 'calendar.sleep_alex']);
    const own = { ...OWN, 'calendar.new_one': { name: 'New' } };
    const ready = vi.fn(async () => ({ calendars: own, settings: {} }));
    await vi.advanceTimersByTimeAsync(3000);
    panel.hass = { ...first, states: { ...states, ...first.states }, callWS: ready };
    await settle();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(card.configs.at(-1).entities.slice(0, 3)).toEqual([
      'calendar.mowing',
      'calendar.new_one',
      'calendar.sleep_alex',
    ]);
    panel.hass = { ...first, states: { ...states, ...first.states }, callWS: ready };
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('drops a deleted calendar of ours at once', async () => {
    const first = hass();
    const { panel, shown } = await start(first);
    const { 'calendar.mowing': _gone, ...states } = first.states;
    const callWS = async () => ({ calendars: { 'calendar.sleep_alex': OWN['calendar.sleep_alex'] }, settings: {} });
    panel.hass = { ...first, states, callWS };
    await settle();
    expect(shown()).not.toContain('calendar.mowing');
  });
});

// --- The frame: head, tabs and New event (issue #111) ---------------------

// A document just big enough for the page: nodes that move between parents,
// listeners and attributes. innerHTML is refused, as in the card's tests.
function fakeNode(tag) {
  const node = {
    tagName: tag,
    className: '',
    id: '',
    hidden: false,
    parent: null,
    children: [],
    attributes: {},
    listeners: {},
    text: undefined,
    style: fakeStyle(),
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
    addEventListener(type, fn) {
      (this.listeners[type] ??= []).push(fn);
    },
    removeEventListener(type, fn) {
      this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn);
    },
    fire(type, ev = {}) {
      for (const fn of this.listeners[type] ?? []) fn({ preventDefault() {}, ...ev });
    },
    dispatchEvent(ev) {
      this.fire(ev.type, ev);
      return true;
    },
    _take(child) {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
      child.parent = this;
    },
    append(...nodes) {
      for (const item of nodes) {
        const child = typeof item === 'string' ? Object.assign(fakeNode('#text'), { text: item }) : item;
        this._take(child);
        this.children.push(child);
      }
    },
    appendChild(child) {
      this.append(child);
      return child;
    },
    insertBefore(child, before) {
      this._take(child);
      const index = this.children.indexOf(before);
      if (index < 0) this.children.push(child);
      else this.children.splice(index, 0, child);
    },
    replaceChildren(...nodes) {
      for (const child of this.children) child.parent = null;
      this.children = [];
      this.append(...nodes);
    },
    focus() {
      focused = this;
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
}

let focused = null;

function fakeClassList() {
  const names = new Set();
  return {
    names,
    toggle(name, on) {
      if (on) names.add(name);
      else names.delete(name);
    },
    contains: (name) => names.has(name),
  };
}

function fakeStyle() {
  const values = {};
  return {
    values,
    setProperty(name, value) {
      values[name] = value;
    },
  };
}

function all(node, test, found = []) {
  if (test(node)) found.push(node);
  for (const child of node.children ?? []) all(child, test, found);
  return found;
}

const byClass = (root, name) => all(root, (n) => String(n.className).split(' ').includes(name));
const byTag = (root, tag) => all(root, (n) => n.tagName === tag);

/** Shown: neither the node nor one of its parents is hidden. */
function shown(node) {
  for (let n = node; n; n = n.parent) if (n.hidden) return false;
  return true;
}

const built = {};
const simpleTab = (key, extra = {}) => ({
  key,
  icon: TAB_ICONS[key],
  build: () => (built[key] = fakeNode('div')),
  ...extra,
});

function addCard(canAdd = true) {
  return {
    ...fakeCard(),
    canAdd,
    covering: false,
    openNew: vi.fn(async () => {}),
    listeners: {},
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
    removeEventListener() {},
  };
}

/** A page in Node: shadow root, class list and `tabs` given. */
function page({ tabs, narrow = false, path = '', prefix = '/cunning_plan', card = addCard(), language = 'en', hassExtra = {} } = {}) {
  vi.stubGlobal('document', { createElement: fakeNode, createElementNS: (ns, tag) => fakeNode(tag) });
  const panel = new CunningPlanPanel();
  panel.classList = fakeClassList();
  panel.attachShadow = () => (panel.shadow = fakeNode('#shadow'));
  // The card is loaded by the calendar tab's content in a browser.
  panel._buildCalendar = () => {
    panel._useCard(card);
    return (built.calendar = fakeNode('div'));
  };
  if (tabs) panel.tabs = tabs;
  panel.route = { prefix, path };
  panel.narrow = narrow;
  panel.hass = hass({ language, ...hassExtra });
  panel.connectedCallback();
  // Seen once design.css has loaded; the tests here do not wait for it.
  shell(panel.shadow).hidden = false;
  return { panel, card, root: panel.shadow };
}

const tabButtons = (root) => all(root, (n) => n.attributes?.role === 'tab');
const selected = (root) => tabButtons(root).find((b) => b.attributes['aria-selected'] === 'true');
const tablist = (root) => all(root, (n) => n.attributes?.role === 'tablist')[0];
const header = (root) => byTag(root, 'header')[0];
// One button: in the head, or floating when the page is narrow (design.css).
const action = (root) => byClass(root, 'action')[0];
const frame = (root) => byClass(root, 'frame')[0];
const shell = (root) => frame(root).parent;
const shellClasses = (root) => shell(root).className.split(' ').filter(Boolean);

const TWO = [simpleTab('calendar', { add: true, full: true, build: (p) => p._buildCalendar() }), simpleTab('today', { add: true })];
const THREE = [simpleTab('setup'), ...TWO];

describe('page tabs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has Calendar and Today, in the order with Setup last', () => {
    expect(PAGE_TABS.map((tab) => tab.key)).toEqual(['calendar', 'today']);
    expect(PAGE_TABS[0].icon).toBe('mdi:calendar-month');
    expect(PAGE_TABS[1]).toMatchObject({ icon: 'mdi:calendar-check', add: true });
    expect(PAGE_TABS[1].full).toBeFalsy();
    expect(orderTabs(THREE).map((tab) => tab.key)).toEqual(['calendar', 'today', 'setup']);
    expect(TAB_ICONS).toEqual({ calendar: 'mdi:calendar-month', today: 'mdi:calendar-check', setup: 'mdi:cog' });
  });

  it('names the tabs and the button in English and German', () => {
    expect(['calendar', 'today', 'setup', 'new_event'].map((key) => panelText('en', key))).toEqual([
      'Calendar',
      'Today',
      'Setup',
      'New event',
    ]);
    expect(['calendar', 'today', 'setup', 'new_event'].map((key) => panelText('de', key))).toEqual([
      'Kalender',
      'Heute',
      'Einrichten',
      'Neuer Termin',
    ]);
    expect(panelLanguage({ locale: { language: 'de-CH' } })).toBe('de');
    expect(panelLanguage({ language: 'fr' })).toBe('en');
  });

  it('finds the tab of an address, and the first for an unknown one', () => {
    expect(tabFromRoute({ path: '/today' }, THREE)).toBe('today');
    expect(tabFromRoute({ path: '/setup/' }, THREE)).toBe('setup');
    expect(tabFromRoute({ path: '' }, orderTabs(THREE))).toBe('calendar');
    expect(tabFromRoute({ path: '/series' }, orderTabs(THREE))).toBe('calendar');
    expect(tabFromRoute(null, TWO)).toBe('calendar');
    expect(tabPath('/cunning_plan', 'today')).toBe('/cunning_plan/today');
    expect(tabPath(undefined, 'setup')).toBe('/cunning_plan/setup');
  });

  it('moves with the arrow keys around, Home and End', () => {
    expect(tabKeyTarget('ArrowRight', 0, 3)).toBe(1);
    expect(tabKeyTarget('ArrowRight', 2, 3)).toBe(0);
    expect(tabKeyTarget('ArrowLeft', 0, 3)).toBe(2);
    expect(tabKeyTarget('Home', 2, 3)).toBe(0);
    expect(tabKeyTarget('End', 0, 3)).toBe(2);
    expect(tabKeyTarget('Enter', 0, 3)).toBeNull();
  });

  it('says the number in the label, only above zero', () => {
    expect(tabLabel('Today', 2)).toBe('Today, 2');
    expect(tabLabel('Today', 0)).toBe('Today');
    expect(badgeCount('3')).toBe(3);
    expect(badgeCount(-1)).toBe(0);
    expect(badgeCount(undefined)).toBe(0);
  });

  it('places head, tabs and New event by width', () => {
    const wide = frameLayout({ narrow: false, tabs: TWO, active: 'calendar', canAdd: true });
    expect(wide).toEqual({ menu: false, headTabs: true, bar: false, mainButton: true, fab: false });
    const narrow = frameLayout({ narrow: true, tabs: TWO, active: 'calendar', canAdd: true });
    expect(narrow).toEqual({ menu: true, headTabs: false, bar: true, mainButton: false, fab: true });
    expect(frameLayout({ narrow: true, tabs: TWO, active: 'calendar', canAdd: true, covering: true }).fab).toBe(false);
    expect(frameLayout({ narrow: false, tabs: THREE, active: 'setup', canAdd: true }).mainButton).toBe(false);
    expect(frameLayout({ narrow: false, tabs: TWO, active: 'today', canAdd: false }).mainButton).toBe(false);
    const single = [PAGE_TABS[0]];
    const one = frameLayout({ narrow: true, tabs: single, active: 'calendar', canAdd: true });
    expect(one.bar).toBe(false);
    expect(frameLayout({ narrow: false, tabs: single, active: 'calendar', canAdd: true }).headTabs).toBe(false);
  });

  it('shows no tab bar with one tab, and one with two', () => {
    const one = page({ tabs: [TWO[0]] });
    expect(tablist(one.root).hidden).toBe(true);
    const oneNarrow = page({ tabs: [TWO[0]], narrow: true });
    expect(tablist(oneNarrow.root).hidden).toBe(true);
    expect(shellClasses(oneNarrow.root)).not.toContain('has-bar');

    const two = page({ tabs: TWO });
    expect(tablist(two.root).hidden).toBe(false);
    // design.css places the children of .frame: head, tabs, button, content.
    expect(frame(two.root).children.map((n) => n.className)).toEqual(['brand', 'tabs', 'button main action', 'content full']);
    expect(tabButtons(two.root).map((b) => b.attributes['aria-label'])).toEqual(['Calendar', 'Today']);
  });

  it('has a wide head with icon, name, tabs and New event', () => {
    const { root, panel } = page({ tabs: TWO });
    const head = header(root);
    const logo = byTag(head, 'img')[0];
    expect(logo.attributes.src).toMatch(/cunning-plan-icon\.svg$/);
    expect(byTag(head, 'h1')[0].textContent).toBe('Cunning Plan');
    expect(shown(byTag(head, 'ha-menu-button')[0])).toBe(false);
    expect(shown(action(root))).toBe(true);
    expect(action(root).textContent).toBe('New event');
    expect([...panel.classList.names]).toEqual(['page']);
    expect(shellClasses(root)).toEqual([]);
  });

  it('has a narrow head with menu, icon and name, and the tabs at the bottom', () => {
    const { root, panel } = page({ tabs: TWO, narrow: true, language: 'de' });
    const head = header(root);
    expect(shown(byTag(head, 'ha-menu-button')[0])).toBe(true);
    expect(byTag(head, 'h1')[0].textContent).toBe('Cunning Plan');
    expect(tabButtons(root).map((n) => byTag(n, 'span')[0].textContent)).toEqual(['Kalender', 'Heute']);
    expect(shown(tablist(root))).toBe(true);
    expect(shown(action(root))).toBe(true);
    expect(action(root).attributes['aria-label']).toBe('Neuer Termin');
    // `narrow` is on the element around .frame, not on the host.
    expect(shellClasses(root)).toEqual(['narrow', 'has-bar', 'has-fab']);
    expect([...panel.classList.names]).toEqual(['page']);
  });

  it('goes from address to tab and back, and keeps the calendar', () => {
    const pushState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', dispatchEvent);
    const { panel, root } = page({ tabs: TWO, path: '/today' });
    expect(panel.activeTab).toBe('today');
    expect(selected(root).id).toBe('tab-today');
    tabButtons(root)[0].fire('click');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/calendar');
    expect(dispatchEvent.mock.calls.at(-1)[0].type).toBe('location-changed');
    expect(panel.activeTab).toBe('calendar');
    const calendar = built.calendar;
    // Back: Home Assistant sets the route again.
    panel.route = { prefix: '/cunning_plan', path: '/today' };
    expect(selected(root).id).toBe('tab-today');
    expect(shown(calendar)).toBe(false);
    panel.route = { prefix: '/cunning_plan', path: '/calendar' };
    expect(built.calendar).toBe(calendar);
    expect(shown(calendar)).toBe(true);
    panel.route = { prefix: '/cunning_plan', path: '/nowhere' };
    expect(panel.activeTab).toBe('calendar');
  });

  // With replace_calendar (#130) Home Assistant opens the page at /calendar.
  it.each(['/cunning_plan', '/calendar'])('switches tabs at the address %s', (prefix) => {
    const pushState = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const { panel, root } = page({ tabs: THREE, path: '/today', prefix });
    expect(panel.activeTab).toBe('today');
    tabButtons(root)[0].fire('click');
    expect(pushState).toHaveBeenLastCalledWith(null, '', `${prefix}/calendar`);
    tabButtons(root)[2].fire('click');
    expect(pushState).toHaveBeenLastCalledWith(null, '', `${prefix}/setup`);
    panel.route = { prefix, path: '/today' };
    expect(selected(root).id).toBe('tab-today');
    // /calendar itself is the first tab, as /cunning_plan is.
    panel.route = { prefix, path: '' };
    expect(panel.activeTab).toBe('calendar');
  });

  it('opens New event on the calendar from another tab', async () => {
    vi.stubGlobal('history', { pushState: vi.fn(), replaceState: vi.fn() });
    const { panel, root, card } = page({ tabs: TWO });
    panel.route = { prefix: '/cunning_plan', path: '/today' };
    expect(shown(action(root))).toBe(true);
    action(root).fire('click');
    expect(panel.activeTab).toBe('calendar');
    await vi.waitFor(() => expect(card.openNew).toHaveBeenCalledTimes(1));
  });

  it('hides New event without the right to add, and on Setup', () => {
    const { root } = page({ tabs: TWO, card: addCard(false) });
    expect(shown(action(root))).toBe(false);
    const narrow = page({ tabs: TWO, narrow: true, card: addCard(false) });
    expect(shown(action(narrow.root))).toBe(false);
    const setup = page({ tabs: THREE, path: '/setup' });
    expect(shown(action(setup.root))).toBe(false);
  });

  it('hides the floating button while an event covers the page', () => {
    const { root, card } = page({ tabs: TWO, narrow: true });
    expect(shown(action(root))).toBe(true);
    card.covering = true;
    card.listeners[CARD_CHANGED_EVENT]();
    expect(shown(action(root))).toBe(false);
    card.covering = false;
    card.listeners[CARD_CHANGED_EVENT]();
    expect(shown(action(root))).toBe(true);
    expect(CARD_CHANGED_EVENT).toBe(PAGE_CHANGED_EVENT);
  });

  it('shows a number on a tab and in its label', () => {
    let count = 2;
    const tabs = [TWO[0], simpleTab('today', { badge: () => count })];
    const { panel, root } = page({ tabs });
    const today = tabButtons(root)[1];
    expect(today.attributes['aria-label']).toBe('Today, 2');
    const badge = byClass(today, 'count')[0];
    expect(badge.textContent).toBe('2');
    expect(shown(badge)).toBe(true);
    count = 0;
    panel.hass = hass();
    expect(today.attributes['aria-label']).toBe('Today');
    expect(shown(badge)).toBe(false);
  });

  it('shows the number of Needs you on Today before Today was opened (#113)', () => {
    const today = PAGE_TABS[1];
    expect(today.early).toBe(true);
    expect(today.badge({ _today: { needsCount: 3 } })).toBe(3);
    expect(today.badge({ _today: null })).toBe(0);
    // Built while the calendar is open, and its number is on the tab.
    let count = 0;
    const tabs = [TWO[0], simpleTab('today', { early: true, badge: () => count })];
    delete built.today;
    const { panel, root } = page({ tabs, path: '/calendar' });
    expect(panel.activeTab).toBe('calendar');
    expect(built.today).toBeDefined();
    expect(shown(built.today)).toBe(false);
    count = 4;
    panel.hass = hass();
    const tab = tabButtons(root)[1];
    expect(tab.attributes['aria-label']).toBe('Today, 4');
    expect(byClass(tab, 'count')[0].textContent).toBe('4');
  });

  it('is a tablist with arrow keys, Home and End', () => {
    vi.stubGlobal('history', { pushState: vi.fn(), replaceState: vi.fn() });
    const { panel, root } = page({ tabs: THREE });
    const list = tablist(root);
    expect(tabButtons(root).map((b) => b.attributes.tabindex)).toEqual(['0', '-1', '-1']);
    list.fire('keydown', { key: 'ArrowRight' });
    expect(panel.activeTab).toBe('today');
    expect(focused.id).toBe('tab-today');
    list.fire('keydown', { key: 'End' });
    expect(panel.activeTab).toBe('setup');
    list.fire('keydown', { key: 'ArrowRight' });
    expect(panel.activeTab).toBe('calendar');
    list.fire('keydown', { key: 'Home' });
    list.fire('keydown', { key: 'ArrowLeft' });
    expect(panel.activeTab).toBe('setup');
    expect(selected(root).attributes.tabindex).toBe('0');
  });

  it('sets the history through location-changed', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState, state: null });
    vi.stubGlobal('dispatchEvent', dispatchEvent);
    navigateTo('/cunning_plan/today');
    navigateTo('/cunning_plan/calendar', { replace: true });
    expect(pushState).toHaveBeenCalledWith(null, '', '/cunning_plan/today');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/cunning_plan/calendar');
    expect(dispatchEvent.mock.calls.map((c) => c[0].detail)).toEqual([{ replace: false }, { replace: true }]);
  });
});

describe('the search of the Calendar tab (#225)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const history = (state = null) => {
    const stub = { pushState: vi.fn(), replaceState: vi.fn(), back: vi.fn(), state };
    vi.stubGlobal('history', stub);
    vi.stubGlobal('dispatchEvent', vi.fn());
    return stub;
  };
  const ask = (card, action) => card.listeners[CARD_SEARCH_EVENT]({ detail: { action } });

  it('knows its address below the Calendar tab', () => {
    expect(isSearchRoute({ path: '/calendar/search' })).toBe(true);
    expect(isSearchRoute({ path: '/calendar/search/' })).toBe(true);
    expect(isSearchRoute({ path: '/calendar' })).toBe(false);
    expect(isSearchRoute({ path: '/today/search' })).toBe(false);
    expect(isSearchRoute(null)).toBe(false);
    // The card sends what the page listens to.
    expect(CARD_SEARCH_EVENT).toBe(SEARCH_EVENT);
    expect(searchPath('/cunning_plan')).toBe('/cunning_plan/calendar/search');
    expect(searchPath('/calendar')).toBe('/calendar/calendar/search');
    expect(pushedSearch(SEARCH_STATE)).toBe(true);
    expect(pushedSearch(null)).toBe(false);
  });

  it.each(['/cunning_plan', '/calendar'])('opens and closes by the address at %s', (prefix) => {
    const stub = history();
    const { panel, card } = page({ tabs: TWO, prefix, path: '/calendar' });
    expect(card.search).toBe(false);
    // The magnifier: a new history entry, marked as the page's own.
    ask(card, 'open');
    expect(stub.pushState).toHaveBeenLastCalledWith(SEARCH_STATE, '', `${prefix}/calendar/search`);
    panel.route = { prefix, path: '/calendar/search' };
    expect(panel.activeTab).toBe('calendar');
    expect(card.search).toBe(true);
    // Back of the browser: Home Assistant sets the route again.
    panel.route = { prefix, path: '/calendar' };
    expect(card.search).toBe(false);
    panel.route = { prefix, path: '/calendar/search' };
    panel.route = { prefix, path: '/today' };
    expect(card.search).toBe(false);
  });

  it('closes with Esc or the way back to the entry before, or replaces a search opened by its address', () => {
    const pushed = history(SEARCH_STATE);
    const { panel, card } = page({ tabs: TWO, path: '/calendar/search' });
    expect(card.search).toBe(true);
    ask(card, 'close');
    expect(pushed.back).toHaveBeenCalledTimes(1);
    expect(pushed.replaceState).not.toHaveBeenCalled();
    // Opened directly: nothing of ours before it, so it becomes the Calendar tab.
    const direct = history(null);
    ask(card, 'close');
    expect(direct.back).not.toHaveBeenCalled();
    expect(direct.replaceState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/calendar');
    // The tab Calendar on the search closes it too.
    panel.selectTab('calendar');
    expect(direct.replaceState).toHaveBeenCalledTimes(2);
  });

  it('pushes the calendar for a result, so Back returns to the search', () => {
    const stub = history(SEARCH_STATE);
    const { panel, card } = page({ tabs: TWO, path: '/calendar/search' });
    ask(card, 'result');
    expect(stub.pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/calendar');
    panel.route = { prefix: '/cunning_plan', path: '/calendar' };
    expect(card.search).toBe(false);
    panel.route = { prefix: '/cunning_plan', path: '/calendar/search' };
    expect(card.search).toBe(true);
  });

  it('comes back from a result to the same search, with the real card (#237)', async () => {
    const stub = history(null);
    const card = new CunningPlanCard();
    card._render = vi.fn();
    card._load = vi.fn();
    card._storePage = vi.fn();
    card.openEvent = vi.fn(async () => {});
    card.listeners = {};
    card.addEventListener = (type, fn) => (card.listeners[type] = fn);
    card.removeEventListener = () => {};
    card.dispatchEvent = (ev) => card.listeners[ev.type]?.(ev);
    const lesson = { uid: 'uid-1', summary: 'Piano lesson', start: { dateTime: '2027-01-14T10:00:00+01:00' }, end: { dateTime: '2027-01-14T11:00:00+01:00' } };
    const callApi = vi.fn(async () => [lesson]);
    const prefix = '/cunning_plan';
    const { panel } = page({ tabs: TWO, prefix, path: '/calendar', card, hassExtra: { callApi, config: { time_zone: 'Europe/Zurich' } } });
    await vi.waitFor(() => expect(card._config).toBeTruthy());
    // The magnifier, then Home Assistant sets the search's address.
    card._askSearch();
    expect(stub.pushState).toHaveBeenLastCalledWith(SEARCH_STATE, '', `${prefix}/calendar/search`);
    panel.route = { prefix, path: '/calendar/search' };
    await vi.waitFor(() => expect(card._searchState?.events?.length).toBeGreaterThan(0));
    const reads = callApi.mock.calls.length;
    card._searchState.text = 'piano';
    const results = card._searchState.events;
    card._searchItems = [{ event: results[0] }];
    card._searchView = { results: { scrollTop: 240 } };
    // A result: the card asks for the calendar, and the event opens.
    card._openResult(0);
    expect(stub.pushState).toHaveBeenLastCalledWith(null, '', `${prefix}/calendar`);
    expect(card.openEvent).toHaveBeenCalledTimes(1);
    // While it opens, the page draws once more with the old address still there.
    panel.route = { prefix, path: '/calendar/search' };
    panel.hass = hass({ callApi, config: { time_zone: 'Europe/Zurich' } });
    expect(card.search).toBe(false);
    // Then the new address; later Back of the browser.
    panel.route = { prefix, path: '/calendar' };
    expect(card.search).toBe(false);
    panel.route = { prefix, path: '/calendar/search' };
    expect(card.search).toBe(true);
    expect(card._searchState.text).toBe('piano');
    expect(card._searchState.events).toBe(results);
    expect(card._searchState.scroll).toBe(240);
    expect(callApi).toHaveBeenCalledTimes(reads);
    // The magnifier afterwards starts anew.
    panel.route = { prefix, path: '/calendar' };
    card._askSearch();
    panel.route = { prefix, path: '/calendar/search' };
    expect(card._searchState.text).toBe('');
  });

  it('gives nothing of it to a user switched off for the page', async () => {
    history();
    const callWS = vi.fn(async () => ({ calendars: {}, settings: { page: false, can_edit: false } }));
    const { panel, card } = page({ tabs: TWO, path: '/calendar/search', hassExtra: { user: { is_admin: false }, callWS } });
    await vi.waitFor(() => expect(callWS).toHaveBeenCalled());
    panel.route = { prefix: '/cunning_plan', path: '/calendar/search' };
    // No calendar is built for them, so there is no search either.
    expect(card.search).toBeFalsy();
    expect(panel._card).toBeNull();
  });
});

describe('width of the page and the tab Today (#112)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gives head and content one width, which changes with the tab', () => {
    vi.stubGlobal('history', { pushState: vi.fn(), replaceState: vi.fn() });
    expect(pageWidth(TWO, 'calendar')).toBe('100%');
    expect(pageWidth(TWO, 'today')).toBe('1240px');
    expect(pageWidth(PAGE_TABS, 'today')).toBe('1240px');
    const { panel, root } = page({ tabs: TWO });
    // .frame of design.css takes it for head and content alike.
    const width = () => frame(root).style.values['--page-width'];
    const content = () => byTag(root, 'main')[0].className;
    expect([width(), content()]).toEqual(['100%', 'content full']);
    panel.selectTab('today');
    expect([width(), content()]).toEqual(['1240px', 'content']);
    panel.selectTab('calendar');
    expect([width(), content()]).toEqual(['100%', 'content full']);
  });

  it('offers New event on Today too when the page was opened there', () => {
    const { root, card } = page({ tabs: TWO, path: '/today' });
    expect(shown(action(root))).toBe(true);
    expect(shown(built.calendar)).toBe(false);
    card.canAdd = false;
    card.listeners[CARD_CHANGED_EVENT]();
    expect(shown(action(root))).toBe(false);
  });

  it('loads Today beside the page, with the same query', () => {
    expect(todayUrl('http://ha.local:8123/cunning_plan/frontend/cunning-plan-panel.js?v=1')).toBe(
      'http://ha.local:8123/cunning_plan/frontend/cunning-plan-today.js?v=1',
    );
  });

  function withToday() {
    vi.stubGlobal('history', { pushState: vi.fn(), replaceState: vi.fn() });
    const today = { refresh: vi.fn(), calendarsSet: [] };
    Object.defineProperty(today, 'calendars', {
      set(value) {
        this.calendarsSet.push(value);
      },
    });
    const tabs = [TWO[0], simpleTab('today', { build: (p) => (p._useToday(today), fakeNode('div')) })];
    const opened = page({ tabs, path: '/today' });
    return { ...opened, today };
  }

  it('passes hass, narrow and the calendars of the page on to Today', async () => {
    const { panel, today } = withToday();
    await vi.waitFor(() => expect(today.calendarsSet.length).toBeGreaterThan(0));
    expect(today.calendarsSet.at(-1)).toEqual([
      'calendar.mowing',
      'calendar.sleep_alex',
      'calendar.birthdays',
      'calendar.school',
    ]);
    expect(today.hass).toBe(panel.hass);
    expect(today.narrow).toBe(false);
    expect(today.refresh).toHaveBeenCalled();
  });

  it('opens a tapped event in Calendar', async () => {
    const { panel, card, today } = withToday();
    card.openEvent = vi.fn(async () => {});
    const target = { entity: 'calendar.mowing', uid: 'u1', recurrenceId: null, day: '2027-01-14' };
    await today.onOpen(target);
    expect(panel.activeTab).toBe('calendar');
    expect(card.openEvent).toHaveBeenCalledWith(target);
  });
});

describe('page colors', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is light or dark with the theme, on the host', () => {
    expect(isDark({ themes: { darkMode: true } })).toBe(true);
    expect(isDark({ themes: { darkMode: false } })).toBe(false);
    for (const narrow of [false, true]) {
      const { panel, root } = page({ tabs: TWO, narrow });
      expect([...panel.classList.names]).toEqual(['page']);
      panel.hass = hass({ themes: { darkMode: true } });
      expect([...panel.classList.names]).toEqual(['page', 'dark']);
      expect(shellClasses(root).includes('narrow')).toBe(narrow);
      panel.hass = hass({ themes: { darkMode: false } });
      expect([...panel.classList.names]).toEqual(['page']);
    }
  });

  // Home Assistant computes these on the document, so --primary-color alone
  // does not reach its buttons (measured with frontend 20261125.7).
  it('gives the buttons of Home Assistant the blue too', () => {
    const host = STYLE.slice(0, STYLE.indexOf('}'));
    expect(host).toContain('--rgb-primary-color: 68, 115, 158;');
    for (const [name, value] of [
      ['ha-color-fill-primary-loud-resting', 'var(--accent)'],
      ['ha-color-fill-primary-loud-hover', 'var(--page-accent-hover)'],
      ['ha-color-on-primary-loud', '#fff'],
      ['ha-color-on-primary-normal', 'var(--accent-text)'],
      ['wa-color-brand-fill-loud', 'var(--ha-color-fill-primary-loud-resting)'],
      ['wa-color-brand-on-loud', 'var(--ha-color-on-primary-loud)'],
      ['wa-color-brand-on-normal', 'var(--ha-color-on-primary-normal)'],
    ]) {
      expect(host).toContain(`--${name}: ${value};`);
    }
  });

  it('leaves the color of a card on a dashboard alone', () => {
    const card = readFileSync(new URL('cunning-plan-card.js', FRONTEND), 'utf8');
    expect(card).not.toMatch(/--primary-color\s*:/);
    expect(card).not.toContain('--page-accent');
    // Tints come from --primary-color, which the page sets.
    expect(card).not.toContain('--rgb-primary-color');
  });

  it('never scrolls sideways and leaves the edges of the phone to Home Assistant', () => {
    expect(STYLE).toMatch(/\.content \{[^}]*overflow-x: hidden;/);
    // ha-panel-custom has the padding and design.css the height: room of our
    // own would be there twice.
    expect(STYLE).not.toContain('safe-area');
    expect(TODAY_STYLE).not.toContain('safe-area');
    expect(DESIGN).toMatch(/\.frame \{ height: calc\(var\(--screen\) - var\(--safe-area-inset-top, 0px\) - var\(--safe-area-inset-bottom, 0px\)\); \}/);
  });
});

// The common design (issue #159). A newer one is copied whole, with its commit
// and its hash here.
describe('design.css', () => {
  const COMMIT = '6892710';
  const SHA256 = 'f0bf7438899495ff2ece0e8e10539caa53ad7eec116b34b7a01f38a86bdbcf47';

  it('has the way back, the steps, the ways, a setting and a select', () => {
    for (const part of ['.way-back {', '.steps {', '.ways {', '.setting {', '.select {']) {
      expect(DESIGN).toContain(part);
    }
  });

  it('is the whole file of repo-standard, unchanged, with its commit', () => {
    expect(createHash('sha256').update(DESIGN).digest('hex')).toBe(SHA256);
    const file = readFileSync(new URL('cunning-plan-design.js', FRONTEND), 'utf8');
    expect(file.split('\n')[0]).toContain(`docs/home-assistant-design/design.css at commit ${COMMIT}, unchanged`);
  });

  it('is loaded beside the page with the same query, and the page is unseen until then', async () => {
    expect(designUrl('http://ha.local:8123/cunning_plan/frontend/cunning-plan-panel.js?v=1&h=2')).toBe(
      'http://ha.local:8123/cunning_plan/frontend/cunning-plan-design.js?v=1&h=2',
    );
    const { root } = page({ tabs: TWO });
    shell(root).hidden = true;
    await vi.waitFor(() => expect(shell(root).hidden).toBe(false));
    expect(byTag(root, 'style')[0].textContent).toBe(DESIGN + STYLE);
  });

  it('gives the height, the middle, the colors and the spinner; the page defines none of them again', () => {
    for (const part of ['--screen: 100dvh', '--edge:', '--primary-color: var(--accent)', '[hidden]', '.switch {', '@keyframes turn']) {
      expect(DESIGN).toContain(part);
    }
    expect(STYLE).not.toMatch(/\b(100%|100vh|100dvh|max-width|margin[^:;]*:[^;]*auto|--edge|--page-width|--primary-color:)/);
    expect(STYLE).not.toMatch(/\[hidden\]|\.switch|@keyframes|animation|#44739e|#84d1fd/);
  });

  it('is imported by no module without a query, which could be an old copy', () => {
    for (const name of ['card', 'panel', 'today', 'design', 'symbols', 'icons', 'steps']) {
      const file = readFileSync(new URL(`cunning-plan-${name}.js`, FRONTEND), 'utf8');
      expect(file).not.toMatch(/^\s*(import|export)\b[^(\n]*from\s*['"]/m);
      expect(file).not.toMatch(/import\(\s*['"]/);
    }
  });
});

describe('page icon', () => {
  it('is a copy of docs/images/icon.svg beside the page', () => {
    const copy = readFileSync(new URL('cunning-plan-icon.svg', FRONTEND), 'utf8');
    const source = readFileSync(new URL('../docs/images/icon.svg', import.meta.url), 'utf8');
    expect(copy).toBe(source);
    expect(iconUrl('http://ha.local:8123/cunning_plan/frontend/cunning-plan-panel.js?v=1')).toBe(
      'http://ha.local:8123/cunning_plan/frontend/cunning-plan-icon.svg?v=1',
    );
  });
});

describe('the first page', () => {
  afterEach(() => vi.unstubAllGlobals());

  const SETTINGS = { can_edit: true, setup: { done: false, step: 2, left_out: [] } };

  function firstPage({ config, user = { is_admin: true }, path = '/calendar', card = addCard() }) {
    const opened = page({ tabs: TWO, path, card });
    opened.panel._stepsLib = stepsLib;
    opened.panel.hass = hass({ user, callWS: vi.fn(async () => config) });
    opened.panel._applyConfig(config);
    return opened;
  }

  const firstBox = (root) => byClass(root, 'first')[0];
  const panels = (root) => all(root, (n) => n.attributes?.role === 'tabpanel');

  it('is no calendar at all: ours, foreign and hidden ones all count', () => {
    expect(noCalendarAtAll({ settings: {}, calendars: {}, foreign: {} })).toBe(true);
    expect(noCalendarAtAll({ settings: {}, calendars: {} })).toBe(true);
    expect(noCalendarAtAll({ settings: {}, calendars: { 'calendar.a': {} }, foreign: {} })).toBe(false);
    expect(noCalendarAtAll({ settings: {}, calendars: {}, foreign: { 'calendar.b': {} } })).toBe(false);
    // Not before the server has said.
    expect(noCalendarAtAll({ calendars: {}, foreign: {} })).toBe(false);
    expect(noCalendarAtAll(null)).toBe(false);
    expect(stepsUrl('http://ha.local:8123/cunning_plan/frontend/cunning-plan-panel.js?v=1&h=2')).toBe(
      'http://ha.local:8123/cunning_plan/frontend/cunning-plan-steps.js?v=1&h=2',
    );
  });

  it.each(['/calendar', '/today'])('takes the place of %s, without New event', (path) => {
    const { root } = firstPage({ config: { calendars: {}, foreign: {}, settings: SETTINGS }, path });
    expect(shown(firstBox(root))).toBe(true);
    expect(firstBox(root).textContent).toContain('No calendar yet');
    expect(panels(root).every((panel) => !shown(panel))).toBe(true);
    expect(shown(action(root))).toBe(false);
    expect(all(firstBox(root), (n) => n.tagName === 'button').map((b) => b.textContent)).toEqual(['Step by step', 'Do it myself']);
  });

  it('is not there with only a foreign or only a hidden calendar, nor with our own', () => {
    for (const config of [
      { calendars: {}, foreign: { 'calendar.holidays': { name: 'Holidays' } }, order: [], settings: SETTINGS },
      { calendars: {}, foreign: { 'calendar.holidays': { name: 'Holidays' } }, order: ['calendar.holidays'], settings: SETTINGS },
      { calendars: { 'calendar.alex': { name: 'Alex' } }, foreign: {}, settings: SETTINGS },
    ]) {
      const { root } = firstPage({ config });
      expect(shown(firstBox(root))).toBe(false);
      expect(panels(root).some((panel) => shown(panel))).toBe(true);
    }
  });

  it('has no number on a tab meanwhile', () => {
    const { panel, root } = firstPage({ config: { calendars: {}, foreign: {}, settings: SETTINGS }, path: '/today' });
    panel._today = { needsCount: 3 };
    panel._renderFrame();
    expect(byClass(root, 'count').every((node) => node.textContent === '')).toBe(true);
  });

  it('leads to the saved step with "Step by step"', () => {
    const pushState = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const { root } = firstPage({ config: { calendars: {}, foreign: {}, settings: SETTINGS } });
    all(firstBox(root), (n) => n.tagName === 'button')[0].fire('click');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/setup/steps/2');
  });

  it('stores done with "Do it myself" for an administrator, then opens the overview', async () => {
    const pushState = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const { panel, root } = firstPage({ config: { calendars: {}, foreign: {}, settings: SETTINGS } });
    const callWS = vi.fn(async () => ({ calendars: {}, foreign: {}, settings: SETTINGS }));
    panel.hass = hass({ user: { is_admin: true }, callWS });
    all(firstBox(root), (n) => n.tagName === 'button')[1].fire('click');
    await vi.waitFor(() => expect(pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/setup/overview'));
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/setup/save', done: true });
  });

  it('only opens the overview for who may change settings, and says nothing more to the others', async () => {
    const pushState = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const editor = firstPage({ config: { calendars: {}, foreign: {}, settings: SETTINGS }, user: { is_admin: false } });
    const callWS = vi.fn(async () => ({ calendars: {}, foreign: {}, settings: SETTINGS }));
    editor.panel.hass = hass({ user: { is_admin: false }, callWS });
    const buttons = all(firstBox(editor.root), (n) => n.tagName === 'button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Do it myself']);
    buttons[0].fire('click');
    await Promise.resolve();
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/setup/overview');
    expect(callWS).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'cunning_plan/setup/save' }));
    const viewer = firstPage({ config: { calendars: {}, foreign: {}, settings: { ...SETTINGS, can_edit: false } }, user: { is_admin: false } });
    expect(all(firstBox(viewer.root), (n) => n.tagName === 'button')).toHaveLength(0);
    expect(firstBox(viewer.root).textContent).toContain('An administrator sets this up.');
  });
});

describe('who sees the page (#205)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const panels = (root) => all(root, (n) => n.attributes?.role === 'tabpanel');
  const offBox = (root) => byClass(root, 'off')[0];
  const OFF = { calendars: OWN, foreign: {}, settings: { page: false, can_edit: false, can_edit_access: false } };

  /** A page for Alex, who is no administrator; the server answers when `answer` is called. */
  function alexPage({ path = '/calendar', prefix = '/cunning_plan', narrow = true, language = 'en' } = {}) {
    let answer;
    const reply = new Promise((resolve) => (answer = resolve));
    const callWS = vi.fn(() => reply);
    const opened = page({ tabs: TWO, path, prefix, narrow, language, hassExtra: { user: { is_admin: false }, callWS } });
    return { ...opened, answer: async (config) => {
      answer(config);
      await vi.waitFor(() => expect(opened.panel._config).not.toBe(null));
    } };
  }

  it('is on for administrators at once and for everyone the server does not switch off', () => {
    const admin = { user: { is_admin: true } };
    expect(pageAccess(null, admin)).toBe('on');
    expect(pageAccess(OFF, admin)).toBe('on');
    const alex = { user: { is_admin: false } };
    expect(pageAccess(null, alex)).toBe('wait');
    expect(pageAccess({ calendars: {} }, alex)).toBe('wait');
    expect(pageAccess({ settings: {} }, alex)).toBe('on');
    expect(pageAccess({ settings: { page: true } }, alex)).toBe('on');
    expect(pageAccess(OFF, alex)).toBe('off');
    // Before Home Assistant knows the user, nothing is shown either.
    expect(pageAccess(null, {})).toBe('wait');
  });

  it('builds nothing for someone who is no administrator before the answer: only the head with the menu', async () => {
    delete built.calendar;
    const { root, answer } = alexPage();
    expect(panels(root)).toHaveLength(0);
    expect(built.calendar).toBeUndefined();
    expect(shown(tablist(root))).toBe(false);
    expect(shown(action(root))).toBe(false);
    expect(shown(byTag(header(root), 'ha-menu-button')[0])).toBe(true);
    expect(byTag(header(root), 'h1')[0].textContent).toBe('Cunning Plan');
    // `page` missing: as today.
    await answer({ calendars: OWN, foreign: {}, settings: { can_edit: false } });
    expect(panels(root).some((section) => shown(section))).toBe(true);
    expect(shown(tablist(root))).toBe(true);
    expect(offBox(root)).toBeUndefined();
  });

  it('is as today with page true', async () => {
    const { root, answer } = alexPage({ narrow: false });
    await answer({ calendars: OWN, foreign: {}, settings: { page: true } });
    expect(panels(root).some((section) => shown(section))).toBe(true);
    expect(shown(action(root))).toBe(true);
  });

  it('builds the content of an administrator at once', () => {
    const { root } = page({ tabs: TWO, path: '/calendar' });
    expect(panels(root).some((section) => shown(section))).toBe(true);
  });

  it('switched off at /calendar, goes on to the standard calendar with replace and keeps the query', async () => {
    const replaceState = vi.fn();
    const pushState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState, state: null });
    vi.stubGlobal('dispatchEvent', dispatchEvent);
    vi.stubGlobal('location', { pathname: '/calendar/today', search: '?day=2027-01-05' });
    delete built.calendar;
    const { root, answer } = alexPage({ prefix: '/calendar', path: '/today' });
    await answer(OFF);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/cunning-plan-standard?day=2027-01-05');
    expect(pushState).not.toHaveBeenCalled();
    expect(dispatchEvent.mock.calls.at(-1)[0].detail).toEqual({ replace: true });
    // Nothing of the page is built.
    expect(panels(root)).toHaveLength(0);
    expect(built.calendar).toBeUndefined();
    expect(shown(frame(root))).toBe(false);
    expect(offBox(root)).toBeUndefined();
  });

  it('switched off at /cunning_plan, shows only the notice, which leads to the calendar', async () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('history', { pushState, replaceState, state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    delete built.calendar;
    const { root, answer } = alexPage({ path: '/setup' });
    await answer(OFF);
    expect(panels(root)).toHaveLength(0);
    expect(shown(tablist(root))).toBe(false);
    expect(shown(action(root))).toBe(false);
    expect(shown(offBox(root))).toBe(true);
    expect(all(offBox(root), (n) => n.tagName === 'p')[0].textContent).toBe('This page is not switched on for you.');
    const button = all(offBox(root), (n) => n.tagName === 'button')[0];
    expect(button.textContent).toBe('Open the calendar');
    // The address stays as it is, the tab Setup is not asked for.
    expect(replaceState).not.toHaveBeenCalled();
    button.fire('click');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/calendar');
    const german = alexPage({ language: 'de' });
    await german.answer(OFF);
    expect(all(offBox(german.root), (n) => n.tagName === 'p')[0].textContent).toBe('Diese Seite ist für dich nicht eingeschaltet.');
    expect(all(offBox(german.root), (n) => n.tagName === 'button')[0].textContent).toBe('Kalender öffnen');
  });

  it('hides what was built when the page is switched off while open, and shows it again when on', async () => {
    const { panel, root, answer } = alexPage();
    await answer({ calendars: OWN, foreign: {}, settings: {} });
    expect(panels(root).some((section) => shown(section))).toBe(true);
    panel._applyConfig(OFF);
    expect(panels(root).every((section) => !shown(section))).toBe(true);
    expect(shown(offBox(root))).toBe(true);
    panel._applyConfig({ calendars: OWN, foreign: {}, settings: { page: true } });
    expect(panels(root).some((section) => shown(section))).toBe(true);
    expect(shown(offBox(root))).toBe(false);
  });
});
