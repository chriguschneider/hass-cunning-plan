// The section "Calendars and people" of the tab Setup (issue #123) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CunningPlanSettings, SECTIONS, renderSettings, sectionSummary, settingsModel } from '../custom_components/cunning_plan/frontend/cunning-plan-settings.js';
import {
  CALENDAR_TEXTS,
  applyCalendarsResult,
  calendarMatches,
  calendarRows,
  calendarSaveMessage,
  calendarServerErrors,
  calendarsMessage,
  calendarsModel,
  draftFromCalendar,
  foreignLine,
  newCalendarDraft,
  orderedIds,
  personList,
  renderCalendars,
  validateCalendarDraft,
} from '../custom_components/cunning_plan/frontend/cunning-plan-calendar-editor.js';

// Invented household.
const TYPES = {
  sport: { key: 'sport', name: 'Sport' },
  nap: { key: 'nap', name: 'Nap' },
};

const OWN = {
  'calendar.alex_plan': { name: 'Alex', types: ['sport'], default_type: 'sport', person: 'person.alex', color: '#1565c0', icon: null, control: true },
  'calendar.front_lawn': { name: 'Front lawn', types: [], default_type: null, person: null, color: '#2e7d32', icon: 'mdi:mower', control: true },
};
const FOREIGN = {
  'calendar.google_home': { name: 'Home', person: null, color: null, icon: null, control: true },
  'calendar.school': { name: 'School', person: null, color: null, icon: null, control: false },
};
const ORDER = ['calendar.alex_plan', 'calendar.google_home', 'calendar.front_lawn'];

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
    locale: { language: 'en' },
    user: { is_admin: true },
    states: {
      'person.alex': { attributes: { friendly_name: 'Alex', entity_picture: '/local/alex.png' } },
      'person.sam': { attributes: { friendly_name: 'Sam' } },
      'calendar.google_home': { attributes: { friendly_name: 'Home', supported_features: 3 } },
      'calendar.school': { attributes: { friendly_name: 'School', supported_features: 0 } },
    },
    entities: {
      'calendar.google_home': { platform: 'google' },
      'calendar.school': { platform: 'caldav' },
    },
    ...extra,
  };
}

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

const editorOf = (draft, extra = {}) => ({ draft, original: JSON.parse(JSON.stringify(draft)), errors: {}, query: '', waiting: false, note: null, ...extra });

function draw(cfg, editor = null, handlers = {}, { narrow = false } = {}) {
  const model = calendarsModel({ config: cfg, hass: hass(), lang: 'en', narrow, editor });
  return renderCalendars(doc, model, handlers);
}

describe('the list', () => {
  it('says what each calendar is, with and without a person', () => {
    const rows = calendarRows(config(), hass(), 'en');
    expect(rows.map((row) => [row.entity, row.summary])).toEqual([
      ['calendar.alex_plan', 'Person: Alex'],
      ['calendar.google_home', 'Google calendar, create and delete'],
      ['calendar.front_lawn', 'No person, symbol only'],
      ['calendar.school', 'CalDAV calendar, read only'],
    ]);
    const withPerson = config({ foreign: { ...FOREIGN, 'calendar.google_home': { ...FOREIGN['calendar.google_home'], person: 'person.sam' } } });
    expect(calendarRows(withPerson, hass(), 'en')[1].summary).toBe('Google calendar, create and delete · Person: Sam');
  });

  it('names what a foreign calendar can do from its supported features', () => {
    const line = (platform, supported_features) =>
      foreignLine('calendar.x', hass({ states: { 'calendar.x': { attributes: { supported_features } } }, entities: { 'calendar.x': { platform } } }), 'en');
    expect(line('google', 0)).toBe('Google calendar, read only');
    expect(line('google', 1)).toBe('Google calendar, create');
    expect(line('caldav', 3)).toBe('CalDAV calendar, create and delete');
    expect(line('caldav', 7)).toBe('CalDAV calendar, create, change and delete');
    expect(line('nextcloud', 2)).toBe('Calendar (nextcloud), delete');
    expect(foreignLine('calendar.none', {}, 'en')).toBe('Calendar, read only');
    expect(foreignLine('calendar.x', hass({ states: { 'calendar.x': { attributes: { supported_features: 3 } } }, entities: { 'calendar.x': { platform: 'google' } } }), 'de')).toBe(
      'Google-Kalender, anlegen und löschen',
    );
  });

  it('lists the shown ones in order, and the others below under "Not shown", pale', () => {
    expect(orderedIds(config())).toEqual({ shown: ORDER, hidden: ['calendar.school'] });
    const out = draw(config());
    const rows = byClass(out, 'row');
    expect(rows.map((row) => row.className)).toEqual(['row', 'row', 'row', 'row pale']);
    expect(byClass(out, 'not-shown')[0].textContent).toBe('Not shown');
    // Picture of the person in a ring in the color of the calendar; others an icon.
    expect(all(rows[0], (n) => n.tagName === 'img')[0].attributes.src).toBe('/local/alex.png');
    expect(all(rows[1], (n) => n.tagName === 'ha-icon').map((n) => n.attributes.icon)).toEqual(['mdi:calendar', 'mdi:chevron-right']);
    expect(byClass(rows[0], 'dot')).toHaveLength(1);
    expect(out.textContent).toContain('A Local Calendar can be imported on the integration page.');
  });

  it('shows the link to the integration page only to administrators', () => {
    const member = calendarsModel({ config: config(), hass: hass({ user: { is_admin: false } }), lang: 'en', narrow: false, editor: null });
    expect(byClass(renderCalendars(doc, member), 'plain')).toHaveLength(0);
    const integration = vi.fn();
    const out = draw(config(), null, { integration });
    byClass(out, 'plain')[0].fire('click');
    expect(integration).toHaveBeenCalled();
  });

  it('is a section of Setup with a one-line summary', () => {
    expect(SECTIONS.map((s) => s.key)).toEqual(['types', 'calendars', 'links', 'routine']);
    expect(sectionSummary('calendars', config(), 'en')).toMatch(/^4 calendars/);
    expect(sectionSummary('calendars', { calendars: {} }, 'en')).toBe('No calendars yet');
    expect(sectionSummary('calendars', { calendars: OWN, foreign: {} }, 'de')).toBe('2 Kalender für 1 Person');
  });

  it('lists the persons of Home Assistant by name', () => {
    expect(personList(hass()).map((p) => [p.entity, p.name, p.picture])).toEqual([
      ['person.alex', 'Alex', '/local/alex.png'],
      ['person.sam', 'Sam', null],
    ]);
  });

  it('writes every text with textContent', () => {
    const evil = { 'calendar.x': { name: '<img src=x onerror=alert(1)>', types: [], person: null, control: true } };
    const out = draw(config({ calendars: evil, foreign: {}, order: ['calendar.x'] }));
    expect(byClass(out, 'cut')[0].textContent).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('the messages', () => {
  it('sends only what changed for an own calendar, and nothing if only Show moved', () => {
    const original = draftFromCalendar('calendar.front_lawn', config(), hass());
    expect(calendarSaveMessage({ ...original }, original)).toBe(null);
    expect(calendarSaveMessage({ ...original, shown: false }, original)).toBe(null);
    expect(calendarSaveMessage({ ...original, name: ' Back lawn ', person: 'person.sam' }, original)).toEqual({
      type: 'cunning_plan/calendar/save',
      entity_id: 'calendar.front_lawn',
      name: 'Back lawn',
      person: 'person.sam',
    });
  });

  it('clears person and color with null', () => {
    const original = draftFromCalendar('calendar.alex_plan', config(), hass());
    expect(calendarSaveMessage({ ...original, person: '', color: '' }, original)).toEqual({
      type: 'cunning_plan/calendar/save',
      entity_id: 'calendar.alex_plan',
      person: null,
      color: null,
    });
    const foreign = config({ foreign: { ...FOREIGN, 'calendar.google_home': { ...FOREIGN['calendar.google_home'], person: 'person.alex', color: '#1565c0' } } });
    const message = calendarsMessage(foreign, hass(), { entity: 'calendar.google_home', patch: { person: '', color: '' } });
    expect(message.calendars[1]).toEqual({ entity_id: 'calendar.google_home', shown: true });
  });

  it('limits the types to certain ones and lifts the limit again', () => {
    const front = draftFromCalendar('calendar.front_lawn', config(), hass());
    expect(front.limit).toBe(false);
    expect(calendarSaveMessage({ ...front, limit: true, types: ['nap', 'sport'] }, front)).toEqual({
      type: 'cunning_plan/calendar/save',
      entity_id: 'calendar.front_lawn',
      types: ['nap', 'sport'],
    });
    const alex = draftFromCalendar('calendar.alex_plan', config(), hass());
    expect(alex).toMatchObject({ limit: true, types: ['sport'], default_type: 'sport' });
    // Lifting the limit allows every type, so the default stays valid.
    expect(calendarSaveMessage({ ...alex, limit: false }, alex)).toEqual({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex_plan', types: [] });
    // Taking the default type out of the list clears the default too.
    expect(calendarSaveMessage({ ...alex, types: ['nap'] }, alex)).toEqual({
      type: 'cunning_plan/calendar/save',
      entity_id: 'calendar.alex_plan',
      types: ['nap'],
      default_type: null,
    });
    expect(calendarSaveMessage({ ...alex, default_type: '' }, alex)).toEqual({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex_plan', default_type: null });
  });

  it('creates an empty calendar with name, person, color and symbol only', () => {
    expect(calendarSaveMessage({ ...newCalendarDraft(), name: ' Garden ' }, null)).toEqual({ type: 'cunning_plan/calendar/save', name: 'Garden' });
    expect(calendarSaveMessage({ ...newCalendarDraft(), name: 'Garden', person: 'person.sam', color: '#2e7d32', icon: 'mdi:flower' }, null)).toEqual({
      type: 'cunning_plan/calendar/save',
      name: 'Garden',
      person: 'person.sam',
      color: '#2e7d32',
      icon: 'mdi:flower',
    });
  });

  it('sends a foreign calendar with the whole list, the order and the looks of the others as they are', () => {
    const message = calendarsMessage(config(), hass(), {
      entity: 'calendar.google_home',
      patch: { shown: true, person: 'person.sam', color: '#1565c0', icon: 'mdi:home', name: ' Home plan ' },
    });
    expect(message).toEqual({
      type: 'cunning_plan/settings/calendars',
      calendars: [
        { entity_id: 'calendar.alex_plan', shown: true },
        { entity_id: 'calendar.google_home', shown: true, person: 'person.sam', color: '#1565c0', icon: 'mdi:home', name: 'Home plan' },
        { entity_id: 'calendar.front_lawn', shown: true },
        { entity_id: 'calendar.school', shown: false },
      ],
    });
  });

  it('keeps a stored name, and leaves the name of the entity unstored', () => {
    const renamed = config({ foreign: { ...FOREIGN, 'calendar.google_home': { ...FOREIGN['calendar.google_home'], name: 'Our home' } } });
    expect(draftFromCalendar('calendar.google_home', renamed, hass()).name).toBe('Our home');
    expect(draftFromCalendar('calendar.google_home', config(), hass()).name).toBe('');
    expect(calendarsMessage(renamed, hass()).calendars[1]).toEqual({ entity_id: 'calendar.google_home', shown: true, name: 'Our home' });
    expect(calendarsMessage(config(), hass()).calendars[1]).toEqual({ entity_id: 'calendar.google_home', shown: true });
  });

  it('moves a shown calendar and keeps the hidden ones below', () => {
    const ids = (message) => message.calendars.map((row) => `${row.entity_id}:${row.shown}`);
    expect(ids(calendarsMessage(config(), hass(), { entity: 'calendar.google_home', move: -1 }))).toEqual([
      'calendar.google_home:true',
      'calendar.alex_plan:true',
      'calendar.front_lawn:true',
      'calendar.school:false',
    ]);
    // At the end nothing moves, and a hidden one does not move at all.
    expect(ids(calendarsMessage(config(), hass(), { entity: 'calendar.front_lawn', move: 1 }))).toEqual(ids(calendarsMessage(config(), hass())));
    expect(ids(calendarsMessage(config(), hass(), { entity: 'calendar.school', move: -1 }))).toEqual(ids(calendarsMessage(config(), hass())));
  });

  it('shows a hidden calendar at the end and hides a shown one below', () => {
    const ids = (message) => message.calendars.map((row) => `${row.entity_id}:${row.shown}`);
    expect(ids(calendarsMessage(config(), hass(), { entity: 'calendar.school', patch: { shown: true } }))).toEqual([
      'calendar.alex_plan:true',
      'calendar.google_home:true',
      'calendar.front_lawn:true',
      'calendar.school:true',
    ]);
    expect(ids(calendarsMessage(config(), hass(), { entity: 'calendar.alex_plan', patch: { shown: false } }))).toEqual([
      'calendar.google_home:true',
      'calendar.front_lawn:true',
      'calendar.school:false',
      'calendar.alex_plan:false',
    ]);
  });

  it('takes the answer of the server for foreign and order', () => {
    const next = applyCalendarsResult(config(), { foreign: {}, order: ['calendar.front_lawn'] });
    expect(next.order).toEqual(['calendar.front_lawn']);
    expect(next.calendars).toBe(OWN);
  });

  it('knows when the stored calendar shows what was saved', () => {
    expect(calendarMatches(OWN['calendar.alex_plan'], { name: 'Alex', types: ['sport'], person: 'person.alex' })).toBe(true);
    expect(calendarMatches(OWN['calendar.alex_plan'], { person: null })).toBe(false);
    expect(calendarMatches(OWN['calendar.front_lawn'], { person: null, default_type: null, types: [] })).toBe(true);
    expect(calendarMatches(undefined, { name: 'x' })).toBe(false);
  });

  it('needs a name for an own calendar and puts the server refusals at their place', () => {
    expect(validateCalendarDraft({ ...newCalendarDraft(), name: ' ' }, 'en')).toEqual({ name: 'Give the calendar a name.' });
    expect(validateCalendarDraft({ ...draftFromCalendar('calendar.google_home', config(), hass()) }, 'en')).toEqual({});
    expect(calendarServerErrors({ code: 'unknown_person' }, 'en')).toEqual({ person: 'This person does not exist.' });
    expect(calendarServerErrors({ code: 'default_type_not_allowed' }, 'en').types).toContain('must be one of the allowed types');
    expect(calendarServerErrors({ code: 'x', message: 'nope' }, 'en').general).toContain('Not saved');
  });

  it('has the same texts in both languages', () => {
    expect(Object.keys(CALENDAR_TEXTS.de).sort()).toEqual(Object.keys(CALENDAR_TEXTS.en).sort());
  });
});

describe('the editor', () => {
  it('has, for a foreign calendar, show, person, color, symbol and a name with a note, and no types', () => {
    const draft = draftFromCalendar('calendar.google_home', config(), hass());
    const out = draw(config(), editorOf(draft));
    expect(byClass(out, 'editor-title')[0].textContent).toContain('Edit Home');
    expect(byFocus(out, 'show').attributes['aria-checked']).toBe('true');
    expect(byFocus(out, 'person')).toBeDefined();
    expect(all(byFocus(out, 'person'), (n) => n.tagName === 'option').map((n) => n.textContent)).toEqual(['No person', 'Alex', 'Sam']);
    expect(out.textContent).toContain('Name on the page');
    expect(out.textContent).toContain('Empty means the name of the calendar entity.');
    expect(out.textContent).toContain('The calendar itself is not changed');
    expect(out.textContent).toContain('Only used without a person');
    expect(byFocus(out, 'name').attributes.placeholder).toBe('Home');
    expect(byFocus(out, 'default-type')).toBeUndefined();
    expect(byFocus(out, 'limit-some')).toBeUndefined();
  });

  it('has, for an own calendar, name, types as chips and the type for Home Assistant\'s dialog', () => {
    const draft = draftFromCalendar('calendar.alex_plan', config(), hass());
    const set = vi.fn();
    const type = vi.fn();
    const out = draw(config(), editorOf(draft), { set, type });
    expect(out.textContent).toContain('Event types');
    expect(out.textContent).toContain('Type for events from Home Assistant’s own dialog');
    const chips = byClass(out, 'chip');
    expect(chips.map((chip) => [chip.textContent, chip.attributes['aria-pressed']])).toEqual([
      ['Sport', 'true'],
      ['Nap', 'false'],
    ]);
    chips[1].fire('click');
    expect(type).toHaveBeenCalledWith('nap', true);
    byFocus(out, 'limit-all').fire('click');
    expect(set).toHaveBeenCalledWith('limit', false);
    // Only the allowed types can be the default.
    expect(all(byFocus(out, 'default-type'), (n) => n.tagName === 'option').map((n) => n.textContent)).toEqual(['None', 'Sport']);
  });

  it('shows no chips while all types are allowed', () => {
    const draft = draftFromCalendar('calendar.front_lawn', config(), hass());
    const out = draw(config(), editorOf(draft));
    expect(byClass(out, 'chip')).toHaveLength(0);
    expect(all(byFocus(out, 'default-type'), (n) => n.tagName === 'option').map((n) => n.textContent)).toEqual(['None', 'Sport', 'Nap']);
  });

  it('offers Move up and Move down, not at the ends and not while hidden', () => {
    const state = (id) => {
      const out = draw(config(), editorOf(draftFromCalendar(id, config(), hass())));
      return [byFocus(out, 'move-up').attributes['aria-disabled'], byFocus(out, 'move-down').attributes['aria-disabled']];
    };
    expect(state('calendar.alex_plan')).toEqual(['true', undefined]);
    expect(state('calendar.google_home')).toEqual([undefined, undefined]);
    expect(state('calendar.front_lawn')).toEqual([undefined, 'true']);
    expect(state('calendar.school')).toEqual(['true', 'true']);
    const move = vi.fn();
    byFocus(draw(config(), editorOf(draftFromCalendar('calendar.google_home', config(), hass())), { move }), 'move-down').fire('click');
    expect(move).toHaveBeenCalledWith(1);
  });

  it('shows a calendar the user may not control, but cannot edit it', () => {
    const draft = draftFromCalendar('calendar.school', config(), hass());
    const save = vi.fn();
    const set = vi.fn();
    const out = draw(config(), editorOf(draft), { save, set });
    expect(out.textContent).toContain('You may not change this calendar.');
    expect(byFocus(out, 'save')).toBeUndefined();
    expect(byFocus(out, 'show').attributes['aria-disabled']).toBe('true');
    byFocus(out, 'show').fire('click');
    expect(set).not.toHaveBeenCalled();
    expect(byFocus(out, 'name').attributes.disabled).toBe('disabled');
    expect(byFocus(out, 'person').attributes['aria-disabled']).toBe('true');
    expect(byClass(out, 'cp-symbols')).toHaveLength(0);
  });

  it('creates with name, person, color and symbol only, and points administrators to the import', () => {
    const out = draw(config(), editorOf(newCalendarDraft()));
    expect(out.textContent).toContain('New calendar');
    expect(byFocus(out, 'show')).toBeUndefined();
    expect(byFocus(out, 'limit-all')).toBeUndefined();
    expect(byFocus(out, 'save').children.at(-1).textContent).toBe('Create');
    expect(out.textContent).toContain('A Local Calendar can be imported on the integration page.');
  });

  it('is a page of its own on a phone', () => {
    const out = draw(config(), editorOf(draftFromCalendar('calendar.front_lawn', config(), hass())), {}, { narrow: true });
    expect(out.className).toBe('types wide calendars');
    expect(byFocus(out, 'back')).toBeDefined();
    const wrapped = renderSettings(doc, settingsModel({ config: config(), hass: hass(), narrow: true, section: 'calendars', calendarEditor: editorOf(draftFromCalendar('calendar.front_lawn', config(), hass())) }), {});
    expect(byClass(wrapped, 'back')).toHaveLength(0);
  });
});

describe('the editor in the element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function start(callWS, cfg = config()) {
    vi.stubGlobal('document', doc);
    const element = new CunningPlanSettings();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.onChanged = vi.fn();
    element.onDenied = vi.fn();
    element.connectedCallback();
    element.hass = hass({ callWS });
    element.config = cfg;
    element.section = 'calendars';
    return element;
  }
  const root = (element) => element._content.children[0];
  const focus = (element, key) => byFocus(root(element), key);

  it('adds a calendar and waits until the new entity is listed, through the reload', async () => {
    vi.useFakeTimers();
    let stored = config();
    let reloading = false;
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/calendar/save') {
        stored = config({ calendars: { ...OWN, 'calendar.garden': { name: msg.name, types: [], person: msg.person, control: true } } });
        reloading = true;
        setTimeout(() => (reloading = false), 1500);
        return { subentry_id: 'x' };
      }
      if (reloading) throw { code: 'unknown_command', message: 'gone' };
      return stored;
    });
    const element = start(callWS);
    focus(element, 'add-calendar').fire('click');
    focus(element, 'save').fire('click');
    expect(byClass(root(element), 'problem')[0].textContent).toBe('Give the calendar a name.');
    expect(callWS).not.toHaveBeenCalled();
    focus(element, 'name').value = 'Garden';
    focus(element, 'name').fire('input');
    focus(element, 'person').value = 'person.sam';
    focus(element, 'person').fire('change');
    focus(element, 'save').fire('click');
    await vi.advanceTimersByTimeAsync(10);
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/calendar/save', name: 'Garden', person: 'person.sam' });
    expect(root(element).textContent).toContain('Saving and reloading the calendars…');
    await vi.advanceTimersByTimeAsync(5000);
    expect(Object.keys(element.config.calendars)).toContain('calendar.garden');
    expect(byClass(root(element), 'types-editor')).toHaveLength(0);
    expect(element.onChanged).toHaveBeenLastCalledWith(element.config);
  });

  it('saves a foreign calendar in one settings/calendars and takes the answer without a reload', async () => {
    const callWS = vi.fn(async (msg) => ({ foreign: { ...FOREIGN, 'calendar.google_home': { ...FOREIGN['calendar.google_home'], person: msg.calendars[1].person } }, order: ORDER }));
    const element = start(callWS);
    focus(element, 'calendar-calendar.google_home').fire('click');
    focus(element, 'person').value = 'person.alex';
    focus(element, 'person').fire('change');
    focus(element, 'save').fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS).toHaveBeenCalledTimes(1);
    expect(callWS.mock.calls[0][0].calendars[1]).toEqual({ entity_id: 'calendar.google_home', shown: true, person: 'person.alex' });
    expect(element.config.foreign['calendar.google_home'].person).toBe('person.alex');
    expect(focus(element, 'calendar-calendar.google_home').textContent).toContain('Person: Alex');
  });

  it('moves with one message and shows the refusal at the editor', async () => {
    const callWS = vi.fn(async () => ({ foreign: FOREIGN, order: ['calendar.google_home', 'calendar.alex_plan', 'calendar.front_lawn'] }));
    const element = start(callWS);
    focus(element, 'calendar-calendar.google_home').fire('click');
    focus(element, 'move-up').fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS.mock.calls[0][0].calendars.map((row) => row.entity_id)).toEqual(['calendar.google_home', 'calendar.alex_plan', 'calendar.front_lawn', 'calendar.school']);
    expect(element.config.order[0]).toBe('calendar.google_home');
    callWS.mockRejectedValueOnce({ code: 'unauthorized', message: 'no' });
    focus(element, 'move-down').fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(element.onDenied).toHaveBeenCalled();
  });

  it('keeps what the server refused and lets the user correct it', async () => {
    const callWS = vi.fn().mockRejectedValue({ code: 'unknown_person', message: 'Unknown person: person.zed' });
    const element = start(callWS);
    focus(element, 'calendar-calendar.front_lawn').fire('click');
    focus(element, 'person').value = 'person.zed';
    focus(element, 'person').fire('change');
    focus(element, 'save').fire('click');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(byClass(root(element), 'problem')[0].textContent).toBe('This person does not exist.');
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.front_lawn', person: 'person.zed' });
    expect(focus(element, 'person').value).toBe('person.zed');
  });
});
