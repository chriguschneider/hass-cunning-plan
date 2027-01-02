// The search of the calendar page (issue #225) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CunningPlanCard,
  SEARCH_BUTTON_PX,
  SEARCH_EVENT,
  STYLES,
  TEXTS,
  calendarLooks,
  normalizeConfig,
  normalizeEvent,
  t,
  viewPeriod,
  viewRowFits,
} from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';
import * as search from '../custom_components/cunning_plan/frontend/cunning-plan-search.js';

const {
  SEARCH_ROWS,
  SEARCH_TEXTS,
  createSearchView,
  foldText,
  loadSearch,
  prepareSearch,
  renderSearchResults,
  searchModel,
  searchParts,
  searchRange,
  searchResults,
  searchText,
  searchWords,
} = search;

const TZ = 'Europe/Zurich';
const ALEX = 'calendar.alex';
const SAM = 'calendar.sam';
const FAMILY = 'calendar.family';
const NOW = new Date('2027-01-12T08:30:00Z');

// Invented household: two of our calendars with a person, one foreign one.
const HASS = {
  language: 'en',
  states: {
    [ALEX]: { state: 'off', attributes: { friendly_name: 'Alex calendar' } },
    [SAM]: { state: 'off', attributes: { friendly_name: 'Sam calendar' } },
    [FAMILY]: { state: 'off', attributes: { friendly_name: 'Family' } },
    'person.alex': { state: 'home', attributes: { friendly_name: 'Alex' } },
    'person.sam': { state: 'home', attributes: { friendly_name: 'Sam' } },
    'person.mia': { state: 'home', attributes: { friendly_name: 'Mia' } },
  },
  areas: { front_lawn: { name: 'Front lawn' } },
};
const CALENDARS = {
  [ALEX]: { name: 'Alex', person: 'person.alex' },
  [SAM]: { name: 'Sam', person: 'person.sam' },
};
const TYPES = {
  mowing: {
    key: 'mowing',
    name: 'Mowing',
    icon: 'mdi:mower',
    color: '#4caf50',
    fields: [
      { key: 'area', name: 'Area', kind: 'area' },
      { key: 'helper', name: 'Helper', kind: 'person' },
      { key: 'note', name: 'Note', kind: 'text' },
    ],
  },
  school: { key: 'school', name: 'School', icon: 'mdi:school', color: '#2196f3', fields: [] },
};
const ENTRIES = [ALEX, SAM, FAMILY].map((entity) => ({ entity }));
const LOOKS = calendarLooks(ENTRIES, CALENDARS, HASS, {});

function ctx(lang = 'en') {
  return {
    lang,
    locale: lang === 'de' ? 'de-CH' : 'en-GB',
    timeZone: TZ,
    now: NOW,
    hass: HASS,
    types: TYPES,
    calendars: CALENDARS,
    foreign: {},
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'type',
  };
}

let counter = 0;
/** An answer of GET /api/calendars, normalized as the card does. */
function raw({ day = '2027-01-14', from = '10:00', to = '11:00', ...extra } = {}) {
  counter += 1;
  return {
    uid: `uid-${counter}`,
    summary: 'Event',
    start: { dateTime: `${day}T${from}:00+01:00` },
    end: { dateTime: `${day}T${to}:00+01:00` },
    ...extra,
  };
}
function events(list) {
  return list.map(([entity, data], index) => ({ ...normalizeEvent(raw(data), entity, TZ), index }));
}
const find = (list, query, c = ctx()) => searchResults(prepareSearch(list, c), searchWords(query), c.now);
const titles = (items) => items.map((item) => item.event.summary);

// A document that records what is written and refuses innerHTML.
function fakeDocument() {
  const createElement = (tag) => {
    const node = {
      tagName: tag,
      className: '',
      children: [],
      attributes: {},
      listeners: {},
      style: {},
      text: undefined,
      value: '',
      setAttribute(name, value) {
        this.attributes[name] = String(value);
      },
      getAttribute(name) {
        return this.attributes[name] ?? null;
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      append(...nodes) {
        this.children.push(...nodes);
      },
      replaceChildren(...nodes) {
        this.children = [...nodes];
      },
      addEventListener(type, fn) {
        (this.listeners[type] ??= []).push(fn);
      },
      focus: vi.fn(),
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
const walk = (node) => [node, ...(node.children ?? []).flatMap(walk)];
const byClass = (nodes, name) => nodes.flatMap(walk).filter((n) => String(n.className).split(' ').includes(name));

describe('matching', () => {
  it('starts at 2 characters', () => {
    expect(searchWords('')).toBeNull();
    expect(searchWords(' a ')).toBeNull();
    expect(searchWords('ab')).toEqual(['ab']);
    expect(searchWords('  Front   LAWN ')).toEqual(['front', 'lawn']);
  });

  it('ignores case, accents and umlauts, and takes ß as ss', () => {
    expect(foldText('Zürich')).toBe('zurich');
    expect(foldText('Crème BRÛLÉE')).toBe('creme brulee');
    expect(foldText('Straße')).toBe('strasse');
    const list = events([
      [ALEX, { summary: 'Piano in Zürich' }],
      [ALEX, { summary: 'Walk along the Hauptstrasse' }],
      [SAM, { summary: 'Fußball' }],
    ]);
    expect(titles(find(list, 'zurich').upcoming)).toEqual(['Piano in Zürich']);
    expect(titles(find(list, 'ZÜRICH').upcoming)).toEqual(['Piano in Zürich']);
    expect(titles(find(list, 'hauptstraße').upcoming)).toEqual(['Walk along the Hauptstrasse']);
    expect(titles(find(list, 'fussball').upcoming)).toEqual(['Fußball']);
  });

  it('needs every word, in any order and in any part', () => {
    const list = events([
      [ALEX, { summary: 'Mowing', location: 'Front lawn' }],
      [ALEX, { summary: 'Front door paint' }],
    ]);
    expect(titles(find(list, 'lawn mowing').upcoming)).toEqual(['Mowing']);
    // At the same time, by title.
    expect(titles(find(list, 'front').upcoming)).toEqual(['Front door paint', 'Mowing']);
    expect(find(list, 'front garage').upcoming).toEqual([]);
  });

  it('searches title, place, description, fields, type and calendar or person', () => {
    const [mowing] = events([
      [
        ALEX,
        {
          summary: 'Saturday job',
          location: 'Behind the shed',
          description: 'Take the new blades',
          event_type: 'mowing',
          fields: { area: 'front_lawn', helper: 'person.mia', note: 'Robin lends the trimmer' },
        },
      ],
    ]);
    const parts = searchParts(mowing, ctx());
    // A person and an area field by the name shown, not by their id.
    expect(parts).toEqual(
      expect.arrayContaining(['Saturday job', 'Behind the shed', 'Take the new blades', 'Front lawn', 'Mia', 'Robin lends the trimmer', 'Mowing', 'Alex']),
    );
    expect(parts).not.toContain('front_lawn');
    for (const query of ['saturday', 'shed', 'blades', 'front lawn', 'mia', 'trimmer', 'mowing', 'alex']) {
      expect(find([mowing], query).upcoming, query).toHaveLength(1);
    }
    expect(find([mowing], 'kim').upcoming).toHaveLength(0);
    // A foreign calendar by its name.
    const [party] = events([[FAMILY, { summary: 'Party' }]]);
    expect(find([party], 'family').upcoming).toHaveLength(1);
  });
});

describe('results', () => {
  it('lists what runs or comes by start, and the past newest first', () => {
    const list = events([
      [ALEX, { summary: 'Piano next week', day: '2027-01-19' }],
      [ALEX, { summary: 'Piano running', day: '2027-01-12', from: '09:00', to: '10:00' }],
      [ALEX, { summary: 'Piano tomorrow', day: '2027-01-13' }],
      [ALEX, { summary: 'Piano last month', day: '2026-12-10' }],
      [ALEX, { summary: 'Piano yesterday', day: '2027-01-11' }],
    ]);
    const found = find(list, 'piano');
    expect(titles(found.upcoming)).toEqual(['Piano running', 'Piano tomorrow', 'Piano next week']);
    expect(titles(found.past)).toEqual(['Piano yesterday', 'Piano last month']);
  });

  it('shows a series once: its next matching occurrence, else its last', () => {
    const rrule = 'FREQ=WEEKLY';
    const occurrence = (entity, uid, day) => [entity, { summary: 'Swimming', uid, rrule, recurrence_id: day.replaceAll('-', ''), day }];
    const list = events([
      occurrence(ALEX, 'swim', '2027-01-05'),
      occurrence(ALEX, 'swim', '2027-01-19'),
      occurrence(ALEX, 'swim', '2027-01-26'),
      occurrence(SAM, 'old', '2026-11-02'),
      occurrence(SAM, 'old', '2026-11-09'),
    ]);
    const found = find(list, 'swimming');
    expect(found.upcoming).toHaveLength(1);
    expect(found.upcoming[0]).toMatchObject({ repeats: true, event: { startDay: '2027-01-19', uid: 'swim' } });
    expect(found.past).toHaveLength(1);
    expect(found.past[0]).toMatchObject({ repeats: true, event: { startDay: '2026-11-09', uid: 'old' } });
    // A single event does not say it repeats.
    expect(find(events([[ALEX, { summary: 'Swimming gala' }]]), 'swimming').upcoming[0].repeats).toBe(false);
  });

  it('shows the same event of several calendars once', () => {
    const list = events([
      [ALEX, { summary: 'Dentist', day: '2027-01-20' }],
      [SAM, { summary: 'Dentist', day: '2027-01-20' }],
      [SAM, { summary: 'Dentist', day: '2027-02-03' }],
    ]);
    const found = find(list, 'dentist');
    expect(found.upcoming).toHaveLength(2);
    expect(found.upcoming[0].event.members.map((m) => m.entity)).toEqual([ALEX, SAM]);
  });

  it('draws 50 rows per group, then "Show all (n)"', () => {
    const many = events(Array.from({ length: SEARCH_ROWS + 3 }, (_, i) => [ALEX, { summary: `Walk ${i}`, day: '2027-02-01', from: `1${i % 10}:00`, to: `1${i % 10}:30` }]));
    const c = ctx();
    const state = { text: 'walk', events: many, prepared: prepareSearch(many, c), failed: [], showAll: {} };
    const model = searchModel(state, c);
    expect(model.upcoming).toMatchObject({ total: SEARCH_ROWS + 3, more: true });
    expect(model.upcoming.rows).toHaveLength(SEARCH_ROWS);
    const nodes = renderSearchResults(fakeDocument(), model, c);
    const [more] = byClass(nodes, 'search-more');
    expect(more.textContent).toBe('Show all (53)');
    expect(more.attributes['data-more']).toBe('upcoming');
    const all = searchModel({ ...state, showAll: { upcoming: true } }, c);
    expect(all.upcoming.rows).toHaveLength(SEARCH_ROWS + 3);
    expect(byClass(renderSearchResults(fakeDocument(), all, c), 'search-more')).toHaveLength(0);
    expect(searchText('de', 'show_all', { count: 53 })).toBe('Alle anzeigen (53)');
  });

  it('draws rows as the list does, with the date, and the heading Past', () => {
    const list = events([
      [ALEX, { summary: 'Piano', day: '2027-01-14', uid: 'p', rrule: 'FREQ=WEEKLY', recurrence_id: '20270114' }],
      [ALEX, { summary: 'Piano exam', day: '2027-01-04' }],
    ]);
    for (const [lang, past, repeats, date] of [
      ['en', 'Past', 'repeats', 'Thu, 14 Jan 2027'],
      ['de', 'Vorbei', 'wiederholt sich', 'Do., 14. Jan. 2027'],
    ]) {
      const c = ctx(lang);
      const model = searchModel({ text: 'piano', events: list, prepared: prepareSearch(list, c), failed: [] }, c);
      const nodes = renderSearchResults(fakeDocument(), model, c);
      const rows = byClass(nodes, 'event');
      expect(rows).toHaveLength(2);
      expect(rows.map((row) => row.attributes['data-index'])).toEqual(['0', '1']);
      expect(byClass([rows[0]], 'time')[0].textContent).toContain(date);
      expect(byClass([rows[0]], 'repeats')[0].textContent).toBe(repeats);
      // The dot stays with the time (a no-break space); only the gap after it may break (#237).
      const time = byClass([rows[0]], 'time')[0];
      expect(time.className).toBe('time with-repeats');
      expect(time.children.map((n) => n.className)).toEqual(['time-text', 'gap', 'repeats']);
      expect(time.children[0].textContent).toMatch(/\d\u00a0·$/);
      expect(time.children[1].textContent).toBe(' ');
      expect(rows[0].attributes['aria-label']).toContain(repeats);
      expect(byClass([rows[1]], 'repeats')).toHaveLength(0);
      expect(byClass(nodes, 'day-title').map((n) => n.textContent)).toEqual([past]);
    }
  });

  it('says so under 2 characters and when nothing is found, in English and German', () => {
    const list = events([[ALEX, { summary: 'Piano' }]]);
    const texts = (lang, text) => {
      const c = ctx(lang);
      const model = searchModel({ text, events: list, prepared: prepareSearch(list, c), failed: [] }, c);
      return renderSearchResults(fakeDocument(), model, c).map((n) => n.textContent);
    };
    expect(texts('en', 'p')).toEqual(['Type at least 2 characters.']);
    expect(texts('de', 'p')).toEqual(['Gib mindestens 2 Zeichen ein.']);
    expect(texts('en', 'violin')).toEqual(['No events found from one year ago to one year ahead.']);
    expect(texts('de', 'violin')).toEqual(['Keine Termine gefunden, von vor einem Jahr bis in einem Jahr.']);
    expect(Object.keys(SEARCH_TEXTS.de).sort()).toEqual(Object.keys(SEARCH_TEXTS.en).sort());
  });

  it('writes untrusted text with textContent only', () => {
    const list = events([[ALEX, { summary: '<img src=x onerror=alert(1)> piano' }]]);
    const c = ctx();
    const model = searchModel({ text: 'piano', events: list, prepared: prepareSearch(list, c), failed: [] }, c);
    const nodes = renderSearchResults(fakeDocument(), model, c);
    expect(byClass(nodes, 'title')[0].textContent).toBe('<img src=x onerror=alert(1)> piano');
  });
});

describe('loading', () => {
  const answering = (failing = []) =>
    vi.fn(async (method, path) => {
      const entity = path.split('?')[0].replace('calendars/', '');
      if (failing.includes(entity)) throw new Error('timeout');
      return [raw({ summary: `Piano ${entity}` })];
    });

  it('reads a year back to a year ahead', () => {
    const range = searchRange('2027-01-12', TZ);
    expect(range).toMatchObject({ firstDay: '2026-01-12', lastDay: '2028-01-12' });
    expect(range.start.toISOString()).toBe('2026-01-11T23:00:00.000Z');
    expect(range.end.toISOString()).toBe('2028-01-12T23:00:00.000Z');
  });

  it('asks each calendar once; one that fails gets its line, the others are shown', async () => {
    const callApi = answering([SAM]);
    const range = searchRange('2027-01-12', TZ);
    const result = await loadSearch({ callApi }, [ALEX, SAM, FAMILY], range, TZ);
    expect(callApi).toHaveBeenCalledTimes(3);
    const query = `start=${encodeURIComponent(range.start.toISOString())}&end=${encodeURIComponent(range.end.toISOString())}`;
    expect(callApi.mock.calls.map((call) => call[1])).toEqual([ALEX, SAM, FAMILY].map((e) => `calendars/${e}?${query}`));
    expect(result.failed).toEqual([SAM]);
    expect(result.events.map((e) => e.entity)).toEqual([ALEX, FAMILY]);
    for (const [lang, line] of [
      ['en', 'Sam does not answer.'],
      ['de', 'Sam antwortet nicht.'],
    ]) {
      const c = ctx(lang);
      const model = searchModel({ text: 'piano', events: result.events, prepared: prepareSearch(result.events, c), failed: result.failed }, c);
      const nodes = renderSearchResults(fakeDocument(), model, c);
      expect(byClass(nodes, 'search-failed').map((n) => n.textContent)).toEqual([line]);
      expect(byClass(nodes, 'event')).toHaveLength(2);
    }
  });
});

// --- The card on a page ----------------------------------------------------

function pageCard({ hidden = [], failing = [] } = {}) {
  const card = new CunningPlanCard();
  card._render = vi.fn();
  card._load = vi.fn();
  card._storePage = vi.fn();
  card.openEvent = vi.fn(async () => {});
  card.dispatchEvent = vi.fn();
  card._page = { narrow: true };
  card._config = normalizeConfig({ entities: [ALEX, SAM, FAMILY] });
  card._entries = ENTRIES;
  card._hidden = new Set(hidden);
  card._hass = {
    ...HASS,
    config: { time_zone: TZ },
    callApi: vi.fn(async (method, path) => {
      const entity = path.split('?')[0].replace('calendars/', '');
      if (failing.includes(entity)) throw new Error('timeout');
      return [raw({ summary: `Piano ${entity.split('.')[1]}` })];
    }),
  };
  return card;
}
const asked = (card) => card.dispatchEvent.mock.calls.map(([ev]) => ev.type === SEARCH_EVENT && ev.detail.action);
const settled = (card) => vi.waitFor(() => expect(card._searchState?.events).toBeTruthy());

describe('the card', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks every calendar of the page once per opening, also those switched off, none while typing', async () => {
    const card = pageCard({ hidden: [SAM] });
    card.search = true;
    await settled(card);
    expect(card._hass.callApi.mock.calls.map((call) => call[1].split('?')[0])).toEqual([
      `calendars/${ALEX}`,
      `calendars/${SAM}`,
      `calendars/${FAMILY}`,
    ]);
    // Typing filters what is loaded.
    card._searchState.text = 'piano';
    card._searchState.text = 'piano sam';
    const model = search.searchModel(card._searchContext(ctx()), ctx());
    expect(titles(model.items)).toEqual(['Piano sam']);
    expect(card._hass.callApi).toHaveBeenCalledTimes(3);
    // Closing and opening again loads again.
    card.search = false;
    expect(card._searchState).toBeNull();
    card.search = true;
    await vi.waitFor(() => expect(card._hass.callApi).toHaveBeenCalledTimes(6));
  });

  it('only searches on a page', () => {
    const card = pageCard();
    card._page = null;
    card.search = true;
    expect(card.search).toBe(false);
    expect(card._hass.callApi).not.toHaveBeenCalled();
  });

  it('keeps the search for Back from a result, and loads it again only after a change', async () => {
    const card = pageCard();
    card.search = true;
    await settled(card);
    card._searchState.text = 'piano';
    card._searchItems = search.searchModel(card._searchContext(ctx()), ctx()).items;
    card._openResult(0);
    expect(asked(card)).toEqual(['result']);
    expect(card.search).toBe(false);
    // The page pushes the calendar's address; the card hears it as closed.
    card.search = false;
    card.search = true;
    expect(card._searchState.text).toBe('piano');
    expect(card._hass.callApi).toHaveBeenCalledTimes(3);
    // Another result, a change meanwhile, Back: the same text, loaded again.
    card._openResult(0);
    card._searchDirty = true;
    card.search = false;
    card.search = true;
    expect(card._searchState.text).toBe('piano');
    await vi.waitFor(() => expect(card._hass.callApi).toHaveBeenCalledTimes(6));
  });

  it('switches the calendar of a result on, then opens it on its day', async () => {
    const card = pageCard({ hidden: [SAM] });
    card.search = true;
    await settled(card);
    card._searchState.text = 'piano sam';
    card._searchItems = search.searchModel(card._searchContext(ctx()), ctx()).items;
    card._openResult(0);
    expect(card._hidden.has(SAM)).toBe(false);
    expect(card._storePage).toHaveBeenCalled();
    const [{ entity, uid, day }] = card.openEvent.mock.calls[0];
    expect({ entity, day }).toEqual({ entity: SAM, day: '2027-01-14' });
    expect(uid).toMatch(/^uid-/);
  });

  it('closes with the way back and with Esc', async () => {
    const card = pageCard();
    card.search = true;
    await settled(card);
    card._searchClick({ target: { closest: (s) => (s === '[data-act="search-back"]' ? {} : null) } });
    expect(asked(card)).toEqual(['close']);
    const preventDefault = vi.fn();
    card._keydown({ key: 'Escape', preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(asked(card)).toEqual(['close', 'close']);
    // Not while a dialog is open above it; a closed search does not ask.
    card._edit = {};
    card._keydown({ key: 'Escape', preventDefault });
    card._edit = null;
    card.search = false;
    card._keydown({ key: 'Escape', preventDefault });
    expect(asked(card)).toEqual(['close', 'close']);
  });

  it('draws the field once, focused, and the results below it as the text changes', async () => {
    vi.stubGlobal('document', fakeDocument());
    const card = pageCard();
    card.search = true;
    await settled(card);
    card._searchHost = document.createElement('div');
    card._root = { activeElement: null };
    card._renderSearch(ctx());
    const [style, root] = card._searchHost.children;
    expect(style.textContent).toBe(search.SEARCH_STYLES);
    const view = card._searchView;
    expect(view.root).toBe(root);
    expect(view.input.focus).toHaveBeenCalledTimes(1);
    expect(view.results.children.map((n) => n.textContent)).toEqual(['Type at least 2 characters.']);
    // Typing: the same field, new rows, no request.
    view.input.value = 'piano';
    view.input.listeners.input[0]();
    expect(card._render).toHaveBeenCalled();
    card._renderSearch(ctx());
    expect(card._searchView).toBe(view);
    expect(byClass(view.results.children, 'event')).toHaveLength(3);
    expect(view.input.focus).toHaveBeenCalledTimes(1);
    expect(card._hass.callApi).toHaveBeenCalledTimes(3);
    // Back from a result: the list where it was, once (#237).
    card._searchItems = search.searchModel(card._searchContext(ctx()), ctx()).items;
    view.results.scrollTop = 180;
    card._openResult(0);
    expect(card._searchState.scroll).toBe(180);
    view.results.scrollTop = 0;
    card.search = false;
    card.search = true;
    card._renderSearch(ctx());
    expect(view.results.scrollTop).toBe(180);
    expect(card._searchState.scroll).toBeNull();
  });

  it('the magnifier asks for a new search', () => {
    const card = pageCard();
    card._searchState = { kept: true, text: 'old' };
    card._askSearch();
    expect(card._searchState).toBeNull();
    expect(asked(card)).toEqual(['open']);
  });
});

describe('the magnifier', () => {
  afterEach(() => vi.unstubAllGlobals());

  const toolbar = (page, layout = 'narrow') => {
    vi.stubGlobal('document', fakeDocument());
    const card = new CunningPlanCard();
    card._page = page;
    card._config = normalizeConfig({ entities: [ALEX, SAM] });
    card._toolbar = card._createToolbar();
    card._renderToolbar(viewPeriod('week', '2027-01-12'), ctx(), layout);
    return card;
  };

  it('is beside the views on a page, and not in a card on a dashboard', () => {
    for (const layout of ['narrow', 'wide']) {
      const onPage = toolbar({ narrow: layout === 'narrow' }, layout);
      const row = onPage._toolbar.children.find((n) => n.className === 'view-row');
      expect(row.children.map((n) => n.className)).toEqual(['view-buttons', 'search-button']);
      expect(onPage._searchButton.attributes['aria-label']).toBe('Search');
      expect(onPage._searchButton.children[0].attributes.icon).toBe('mdi:magnify');
      const onDashboard = toolbar(null, layout);
      expect(walk(onDashboard._toolbar).some((n) => n.className === 'search-button')).toBe(false);
      expect(onDashboard._toolbar.children.some((n) => n.className === 'view-buttons')).toBe(true);
    }
    expect(t('de', 'search')).toBe('Suchen');
    expect(TEXTS.en.search).toBe('Search');
  });

  it('keeps the row of views in one line at 390 and 320 px', () => {
    expect(SEARCH_BUTTON_PX).toBe(44);
    expect(viewRowFits(390)).toBe(true);
    expect(viewRowFits(320)).toBe(true);
    expect(STYLES).toMatch(/\.view-row \{ display: flex; flex-wrap: nowrap;/);
    expect(STYLES).toMatch(/button\.search-button \{ position: relative; flex: none;\s+width: 32px; min-width: 32px; padding: 0;\s+margin: 0 6px;/);
    expect(STYLES).toMatch(/search-button::after \{ content: ''; position: absolute;\s+inset: -7px; \}/);
    // The page keeps no room to scroll sideways either.
    expect(STYLES).toContain('.layout.narrow .view-row .view-buttons { flex: 1 1 auto; }');
  });

  it('builds the field once, focused by the card', () => {
    const view = createSearchView(fakeDocument());
    expect(view.input.attributes.type).toBe('search');
    expect(view.back.attributes['data-act']).toBe('search-back');
    search.labelSearchView(view, 'de');
    expect(view.back.attributes['aria-label']).toBe('Zurück');
    expect(view.input.attributes['aria-label']).toBe('Suchen');
  });
});
