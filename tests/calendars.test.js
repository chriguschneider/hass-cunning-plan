// The area "Calendars and people" of the tab Setup (issues #123 and #198) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CunningPlanSettings, SECTIONS, sectionSummary } from '../custom_components/cunning_plan/frontend/cunning-plan-settings.js';
import {
  CALENDARS_STYLE,
  CALENDAR_TEXTS,
  applyCalendarsResult,
  calendarMatches,
  calendarPageFromRoute,
  calendarParentPath,
  calendarPath,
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
  resolveCalendarPage,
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


const LIST = { view: 'list' };

/** The nodes of a page under one root, as the tab puts them into its content. */
function draw(cfg, page = LIST, { form = null, handlers = {}, admin = true, busy = null, note = null, lang = 'en' } = {}) {
  const model = calendarsModel({ config: cfg, hass: hass({ user: { is_admin: admin } }), lang, page, form, busy, note, admin });
  const root = fakeNode('div');
  root.append(...renderCalendars(doc, model, handlers));
  return root;
}

const optionsOf = (node) => all(node, (n) => n.tagName === 'option').map((n) => n.textContent);

describe('the addresses', () => {
  it('names the page of the list, a new calendar, one calendar and its looks', () => {
    const page = (path) => calendarPageFromRoute({ path });
    expect(page('/setup/calendars')).toEqual(LIST);
    expect(page('/setup/calendars/new')).toEqual({ view: 'new' });
    expect(page('/setup/calendars/calendar.google_home')).toEqual({ view: 'calendar', entity: 'calendar.google_home' });
    expect(page('/setup/calendars/calendar.google_home/looks')).toEqual({ view: 'looks', entity: 'calendar.google_home' });
    expect(page('/setup/calendars/new/looks')).toEqual(LIST);
    expect(page('/setup/calendars/calendar.google_home/other')).toEqual(LIST);
    expect(page('/setup/types')).toEqual(LIST);
  });

  it('gives every page its address and its way back', () => {
    const pages = [LIST, { view: 'new' }, { view: 'calendar', entity: 'calendar.google_home' }, { view: 'looks', entity: 'calendar.google_home' }];
    expect(pages.map(calendarPath)).toEqual(['calendars', 'calendars/new', 'calendars/calendar.google_home', 'calendars/calendar.google_home/looks']);
    expect(pages.map(calendarParentPath)).toEqual([null, 'calendars', 'calendars', 'calendars/calendar.google_home']);
  });

  it('shows the list for a calendar that is not there', () => {
    expect(resolveCalendarPage({ view: 'calendar', entity: 'calendar.gone' }, config())).toEqual(LIST);
    expect(resolveCalendarPage({ view: 'looks', entity: 'calendar.gone' }, config())).toEqual(LIST);
    expect(resolveCalendarPage({ view: 'new' }, config())).toEqual({ view: 'new' });
  });
});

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

  it('wraps the gray line of a calendar, and "No color" is as wide as its text', () => {
    const lines = byClass(draw(config()), 'row').map((row) => byClass(row, 'small')[0].className);
    expect(lines).toEqual(['small', 'small', 'small', 'small']);
    expect(CALENDARS_STYLE).toContain('.field > [data-focus="color-clear"] { justify-self: start; }');
    expect(CALENDARS_STYLE).not.toContain('ellipsis');
  });

  it('is one box: the shown ones in order, then "Not shown" with the hidden ones pale, then Add', () => {
    expect(orderedIds(config())).toEqual({ shown: ORDER, hidden: ['calendar.school'] });
    const out = draw(config());
    expect(byClass(out.children[0], 'wide')).toHaveLength(1);
    expect(out.children[0].className).toBe('way-back wide');
    expect(byClass(out, 'box')).toHaveLength(1);
    const rows = byClass(out, 'row');
    expect(rows.map((row) => row.className)).toEqual(['row', 'row', 'row', 'row pale']);
    const sub = all(out, (n) => n.tagName === 'h3');
    expect(sub.map((n) => [n.className, n.textContent])).toEqual([['sub', 'Not shown']]);
    // A ring in the color of the calendar: the picture of the person, else the symbol; a chevron at the end.
    expect(all(rows[0], (n) => n.tagName === 'img')[0].attributes.src).toBe('/local/alex.png');
    expect(all(rows[1], (n) => n.tagName === 'ha-icon').map((n) => n.attributes.icon)).toEqual(['mdi:calendar', 'mdi:chevron-right']);
    expect(rows[1].textContent).toContain('Home');
    expect(rows[1].textContent).toContain('Google calendar, create and delete');
    const add = byFocus(out, 'add-calendar');
    expect(add.textContent.trim()).toBe('Add calendar');
    expect(all(add, (n) => n.attributes?.icon === 'mdi:plus')).toHaveLength(1);
    // The heading of the page is the way back's, not a second one in the box.
    expect(all(out, (n) => n.tagName === 'h2').map((n) => n.textContent)).toEqual(['Calendars and people']);
  });

  it('opens a calendar and a new one from the list', () => {
    const open = vi.fn();
    const out = draw(config(), LIST, { handlers: { open } });
    byFocus(out, 'calendar-calendar.google_home').fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'calendar', entity: 'calendar.google_home' });
    byFocus(out, 'add-calendar').fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'new' });
  });

  it('has no "Not shown" when every calendar is shown', () => {
    const out = draw(config({ order: [...ORDER, 'calendar.school'] }));
    expect(all(out, (n) => n.tagName === 'h3')).toHaveLength(0);
    expect(byClass(out, 'pale')).toHaveLength(0);
  });

  it('offers the import of a local calendar only to administrators', () => {
    const member = draw(config(), LIST, { admin: false });
    expect(byClass(member, 'plain')).toHaveLength(0);
    const integration = vi.fn();
    const out = draw(config(), LIST, { handlers: { integration } });
    const more = byClass(out, 'actions').find((node) => node.className === 'actions wide');
    expect(more).toBeDefined();
    const link = byClass(more, 'plain')[0];
    expect(link.textContent).toBe('Import a local calendar in Home Assistant');
    link.fire('click');
    expect(integration).toHaveBeenCalled();
  });

  it('is an area of Setup with a one-line summary', () => {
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
    expect(byClass(out, 'cut').map((n) => n.textContent)).toContain('<img src=x onerror=alert(1)>');
  });

  it('speaks German', () => {
    const out = draw(config(), LIST, { lang: 'de' });
    expect(byFocus(out, 'add-calendar').textContent.trim()).toBe('Kalender hinzufügen');
    expect(all(out, (n) => n.tagName === 'h3')[0].textContent).toBe('Nicht angezeigt');
    expect(byClass(out, 'plain')[0].textContent).toBe('Lokalen Kalender in Home Assistant importieren');
  });
});

describe('one calendar', () => {
  const page = (entity) => ({ view: 'calendar', entity });

  it('has, for a foreign calendar, the looks, person, show, order and the note, and no types', () => {
    const out = draw(config(), page('calendar.google_home'));
    expect(out.children[0].textContent).toContain('Home');
    const looks = byFocus(out, 'looks');
    expect(looks.textContent).toContain('Name on the page, symbol and color');
    expect(looks.textContent).toContain('Home');
    expect(optionsOf(byFocus(out, 'person'))).toEqual(['No person', 'Alex', 'Sam']);
    expect(byFocus(out, 'show').attributes['aria-checked']).toBe('true');
    expect(out.textContent).toContain('Place among the calendars');
    const note = byClass(out, 'small').filter((n) => n.className === 'small wide');
    expect(note.map((n) => n.textContent)).toEqual(['The calendar itself is not changed, only how this page shows it.']);
    expect(byFocus(out, 'limit-all')).toBeUndefined();
    expect(byFocus(out, 'default-type')).toBeUndefined();
    expect(byFocus(out, 'delete-calendar')).toBeUndefined();
  });

  it('has, for an own calendar, the types box and the type for Home Assistant\'s dialog', () => {
    const out = draw(config(), page('calendar.alex_plan'));
    expect(byFocus(out, 'looks').textContent).toContain('Name, symbol and color');
    expect(out.textContent).toContain('Event types');
    expect(out.textContent).toContain('Which ones are allowed');
    expect(out.textContent).toContain('For events from Home Assistant’s own dialog');
    expect(out.textContent).toContain('Which type they get');
    expect(byFocus(out, 'limit-some').attributes['aria-checked']).toBe('true');
    expect(byClass(out, 'chip').map((chip) => [chip.textContent, chip.attributes['aria-pressed']])).toEqual([
      ['Sport', 'true'],
      ['Nap', 'false'],
    ]);
    // Only the allowed types can be the default.
    expect(optionsOf(byFocus(out, 'default-type'))).toEqual(['None', 'Sport']);
    expect(byFocus(out, 'default-type').value).toBe('sport');
    expect(out.textContent).not.toContain('The calendar itself is not changed');
  });

  it('shows no chips while all types are allowed, and every type as a default', () => {
    const out = draw(config(), page('calendar.front_lawn'));
    expect(byFocus(out, 'limit-all').attributes['aria-checked']).toBe('true');
    expect(byClass(out, 'chip')).toHaveLength(0);
    expect(optionsOf(byFocus(out, 'default-type'))).toEqual(['None', 'Sport', 'Nap']);
  });

  it('cannot switch off the last allowed type', () => {
    const change = vi.fn();
    const out = draw(config(), page('calendar.alex_plan'), { handlers: { change } });
    const [sport, nap] = byClass(out, 'chip');
    expect(sport.attributes['aria-disabled']).toBe('true');
    sport.fire('click');
    expect(change).not.toHaveBeenCalled();
    nap.fire('click');
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('disables Move up and Move down at the ends and while the calendar is not shown', () => {
    const state = (id) => {
      const out = draw(config(), page(id));
      return [byFocus(out, 'move-up').attributes['aria-disabled'], byFocus(out, 'move-down').attributes['aria-disabled']];
    };
    expect(state('calendar.alex_plan')).toEqual(['true', undefined]);
    expect(state('calendar.google_home')).toEqual([undefined, undefined]);
    expect(state('calendar.front_lawn')).toEqual([undefined, 'true']);
    expect(state('calendar.school')).toEqual(['true', 'true']);
    const move = vi.fn();
    const out = draw(config(), page('calendar.google_home'), { handlers: { move } });
    byFocus(out, 'move-down').fire('click');
    byFocus(out, 'move-up').fire('click');
    expect(move.mock.calls).toEqual([[1], [-1]]);
    expect(byFocus(out, 'move-up').attributes['aria-label']).toBe('Move up');
  });

  it('offers the delete button for an own calendar, to administrators only', () => {
    const integration = vi.fn();
    const removeCalendar = vi.fn();
    const out = draw(config(), page('calendar.front_lawn'), { handlers: { integration, removeCalendar } });
    const link = byFocus(out, 'delete-calendar');
    expect(link.textContent).toBe('Delete calendar');
    expect(link.className).toBe('button plain');
    link.fire('click');
    expect(removeCalendar).toHaveBeenCalled();
    expect(integration).not.toHaveBeenCalled();
    expect(byFocus(draw(config(), page('calendar.front_lawn'), { admin: false }), 'delete-calendar')).toBeUndefined();
  });

  it('shows a calendar the user may not control, with its note and disabled controls', () => {
    const change = vi.fn();
    const out = draw(config(), page('calendar.school'), { handlers: { change } });
    expect(out.textContent).toContain('You may not change this calendar.');
    expect(byFocus(out, 'show').attributes['aria-disabled']).toBe('true');
    byFocus(out, 'show').fire('click');
    expect(byFocus(out, 'person').attributes.disabled).toBe('disabled');
    byFocus(out, 'person').fire('change');
    expect(change).not.toHaveBeenCalled();
  });

  it('shows what is being saved while it saves, and the answer at its box', () => {
    const busy = { entity: 'calendar.google_home', draft: { ...draftFromCalendar('calendar.google_home', config(), hass()), person: 'person.sam', shown: false } };
    const out = draw(config(), page('calendar.google_home'), { busy, note: { at: 'settings', path: 'calendars/calendar.google_home', text: 'Saved', done: true } });
    expect(byFocus(out, 'person').value).toBe('person.sam');
    expect(byFocus(out, 'show').attributes['aria-checked']).toBe('false');
    expect(byFocus(out, 'show').attributes['aria-disabled']).toBe('true');
    expect(byClass(out, 'answer').map((n) => n.textContent)).toContain('Saved');
  });
});

describe('the forms', () => {
  it('has for the looks of a foreign calendar a name with a note, the symbol with its note and the color', () => {
    const out = draw(config(), { view: 'looks', entity: 'calendar.google_home' });
    expect(out.children[0].textContent).toContain('Name on the page, symbol and color');
    expect(out.textContent).toContain('Name on the page');
    expect(out.textContent).toContain('Empty means the name of the calendar.');
    expect(out.textContent).toContain('Only used without a person');
    expect(byFocus(out, 'name').attributes.placeholder).toBe('Home');
    expect(byClass(out, 'cp-symbols').length).toBeGreaterThan(0);
    expect(byFocus(out, 'color-clear').textContent).toBe('No color');
    expect(byFocus(out, 'person')).toBeUndefined();
    expect(byFocus(out, 'cancel')).toBeDefined();
    expect(byFocus(out, 'save')).toBeDefined();
  });

  it('is for a new calendar the name, a person, the symbol and the color', () => {
    const out = draw(config(), { view: 'new' });
    expect(out.children[0].textContent).toContain('New calendar');
    expect(byFocus(out, 'name')).toBeDefined();
    expect(optionsOf(byFocus(out, 'person'))).toEqual(['No person', 'Alex', 'Sam']);
    expect(byFocus(out, 'show')).toBeUndefined();
    expect(byFocus(out, 'limit-all')).toBeUndefined();
    expect(byFocus(out, 'save').textContent).toBe('Save');
  });

  it('sends nothing before Save, and reports a missing name at the name', () => {
    const set = vi.fn();
    const save = vi.fn();
    const cancel = vi.fn();
    const out = draw(config(), { view: 'new' }, { handlers: { set, save, cancel } });
    byFocus(out, 'name').value = 'Garden';
    byFocus(out, 'name').fire('input');
    expect(set).toHaveBeenCalledWith('name', 'Garden', true);
    byFocus(out, 'cancel').fire('click');
    byFocus(out, 'save').fire('click');
    expect(cancel).toHaveBeenCalled();
    expect(save).toHaveBeenCalled();
  });

  it('cannot be saved for a calendar the user may not control', () => {
    const out = draw(config(), { view: 'looks', entity: 'calendar.school' });
    expect(out.textContent).toContain('You may not change this calendar.');
    expect(byFocus(out, 'save')).toBeUndefined();
    expect(byFocus(out, 'name').attributes.disabled).toBe('disabled');
    expect(byClass(out, 'cp-symbols')).toHaveLength(0);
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

  it('keeps a calendar limited whose allowed types are all deleted, and lifts it on request', () => {
    const base = config();
    const gone = config({ calendars: { ...base.calendars, 'calendar.alex_plan': { ...base.calendars['calendar.alex_plan'], types: [], limited: true, default_type: null } } });
    const original = draftFromCalendar('calendar.alex_plan', gone, hass());
    expect(original).toMatchObject({ limit: true, types: [] });
    expect(calendarSaveMessage({ ...original }, original)).toBe(null);
    expect(calendarSaveMessage({ ...original, types: ['sport'] }, original)).toMatchObject({ types: ['sport'] });
    expect(calendarSaveMessage({ ...original, limit: false }, original)).toMatchObject({ types: [] });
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

describe('the calendars in the element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** A server that keeps what it is sent, and tells the config it has. */
  function server(initial = config()) {
    const state = { stored: structuredClone(initial), refuse: null, sent: [], reload: false };
    state.callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/config') {
        if (state.reload) throw { code: 'unknown_command', message: 'gone' };
        return structuredClone(state.stored);
      }
      // Read with the overview (#205); it changes nothing.
      if (msg.type === 'cunning_plan/viewers') return { users: [] };
      state.sent.push(msg);
      if (state.refuse) throw state.refuse;
      const stored = state.stored;
      if (msg.type === 'cunning_plan/calendar/save') {
        if (msg.entity_id) {
          const own = stored.calendars[msg.entity_id];
          for (const prop of ['name', 'person', 'color', 'icon', 'default_type', 'types']) if (prop in msg) own[prop] = msg[prop];
        } else {
          stored.calendars = { ...stored.calendars, 'calendar.garden': { name: msg.name, types: [], person: msg.person ?? null, control: true } };
        }
        // The integration reloads: the calendars are gone for a moment.
        state.reload = true;
        setTimeout(() => (state.reload = false), 1500);
        return { subentry_id: 'x' };
      }
      if (msg.type === 'cunning_plan/settings/calendars') {
        const order = msg.calendars.filter((row) => row.shown).map((row) => row.entity_id);
        const foreign = {};
        for (const row of msg.calendars) {
          if (row.entity_id in stored.foreign) foreign[row.entity_id] = { ...stored.foreign[row.entity_id], person: row.person ?? null, color: row.color ?? null, icon: row.icon ?? null, name: row.name ?? stored.foreign[row.entity_id].name };
        }
        stored.foreign = { ...stored.foreign, ...foreign };
        stored.order = order;
        return { foreign: stored.foreign, order };
      }
      return {};
    });
    return state;
  }

  function start(srv, path = '/setup/calendars', { admin = true } = {}) {
    vi.useFakeTimers();
    vi.stubGlobal('document', doc);
    const element = new CunningPlanSettings();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.onChanged = vi.fn();
    element.onDenied = vi.fn();
    element.onIntegration = vi.fn();
    // As the page does: a new address comes back as the route.
    element.onNavigate = vi.fn((to) => {
      element.route = { prefix: '/cunning_plan', path: to === 'overview' ? '/setup' : `/setup/${to}` };
    });
    element.connectedCallback();
    element.hass = hass({ callWS: srv.callWS, user: { is_admin: admin } });
    element.config = structuredClone(srv.stored);
    element.route = { prefix: '/cunning_plan', path };
    return element;
  }
  const root = (element) => element._content.children[0];
  const focus = (element, key) => byFocus(root(element), key);
  const settle = () => vi.advanceTimersByTimeAsync(50);
  const sentOf = (srv) => srv.sent.map((msg) => msg.type.replace('cunning_plan/', ''));

  it('opens a calendar from the list and its looks from the calendar, each at its own address', () => {
    const srv = server();
    const element = start(srv);
    focus(element, 'calendar-calendar.google_home').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.google_home');
    expect(root(element).children[0].textContent).toContain('Home');
    focus(element, 'looks').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.google_home/looks');
    expect(focus(element, 'name').attributes.placeholder).toBe('Home');
    focus(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.google_home');
    focus(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars');
    focus(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('overview');
    expect(srv.sent).toEqual([]);
  });

  it('shows the list for an unknown calendar or address', () => {
    const element = start(server(), '/setup/calendars/calendar.gone');
    expect(focus(element, 'add-calendar')).toBeDefined();
    element.route = { prefix: '/cunning_plan', path: '/setup/calendars/calendar.google_home/nonsense' };
    expect(focus(element, 'add-calendar')).toBeDefined();
  });

  it('no longer has a side-by-side layout or a width', () => {
    const element = new CunningPlanSettings();
    expect('width' in element).toBe(false);
    expect('_paged' in element).toBe(false);
  });

  it('sends exactly one calendar/save for the person of an own calendar, moves at once and waits for the reload', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.front_lawn');
    focus(element, 'person').value = 'person.sam';
    focus(element, 'person').fire('change');
    expect(srv.sent).toEqual([{ type: 'cunning_plan/calendar/save', entity_id: 'calendar.front_lawn', person: 'person.sam' }]);
    expect(focus(element, 'person').value).toBe('person.sam');
    expect(focus(element, 'person').attributes.disabled).toBe('disabled');
    await vi.advanceTimersByTimeAsync(10);
    expect(root(element).textContent).toContain('Saving and reloading the calendars…');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent).toHaveLength(1);
    expect(element.config.calendars['calendar.front_lawn'].person).toBe('person.sam');
    expect(root(element).textContent).toContain('Saved');
    expect(focus(element, 'person').attributes.disabled).toBeUndefined();
    expect(element.onChanged).toHaveBeenLastCalledWith(element.config);
  });

  it('sends exactly one settings/calendars for the person of a foreign calendar, without a reload', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.google_home');
    focus(element, 'person').value = 'person.alex';
    focus(element, 'person').fire('change');
    await settle();
    expect(sentOf(srv)).toEqual(['settings/calendars']);
    expect(srv.sent[0].calendars[1]).toEqual({ entity_id: 'calendar.google_home', shown: true, person: 'person.alex' });
    expect(element.config.foreign['calendar.google_home'].person).toBe('person.alex');
    expect(root(element).textContent).toContain('Saved');
    // The list says it.
    element.route = { prefix: '/cunning_plan', path: '/setup/calendars' };
    expect(focus(element, 'calendar-calendar.google_home').textContent).toContain('Person: Alex');
  });

  it('shows and hides through settings/calendars only, also for an own calendar', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.front_lawn');
    focus(element, 'show').fire('click');
    expect(focus(element, 'show').attributes['aria-checked']).toBe('false');
    await settle();
    expect(sentOf(srv)).toEqual(['settings/calendars']);
    expect(srv.sent[0].calendars.map((row) => `${row.entity_id}:${row.shown}`)).toEqual([
      'calendar.alex_plan:true',
      'calendar.google_home:true',
      'calendar.school:false',
      'calendar.front_lawn:false',
    ]);
    // Hidden, it cannot move.
    expect(focus(element, 'move-up').attributes['aria-disabled']).toBe('true');
    expect(focus(element, 'move-down').attributes['aria-disabled']).toBe('true');
    element.route = { prefix: '/cunning_plan', path: '/setup/calendars' };
    expect(byClass(root(element), 'pale')).toHaveLength(2);
  });

  it('moves with one settings/calendars per tap', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.google_home');
    focus(element, 'move-up').fire('click');
    await settle();
    expect(sentOf(srv)).toEqual(['settings/calendars']);
    expect(srv.sent[0].calendars.map((row) => row.entity_id)).toEqual(['calendar.google_home', 'calendar.alex_plan', 'calendar.front_lawn', 'calendar.school']);
    expect(element.config.order[0]).toBe('calendar.google_home');
    expect(focus(element, 'move-up').attributes['aria-disabled']).toBe('true');
    focus(element, 'move-down').fire('click');
    await settle();
    expect(srv.sent).toHaveLength(2);
    expect(element.config.order).toEqual(ORDER);
  });

  it('goes back to the old value and says why when the server refuses', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.front_lawn');
    srv.refuse = { code: 'unknown_person', message: 'Unknown person: person.zed' };
    focus(element, 'person').value = 'person.zed';
    focus(element, 'person').fire('change');
    expect(focus(element, 'person').value).toBe('person.zed');
    await settle();
    expect(byClass(root(element), 'problem')[0].textContent).toBe('This person does not exist.');
    expect(focus(element, 'person').value).toBe('');
    expect(element.config.calendars['calendar.front_lawn'].person).toBe(null);
    expect(focus(element, 'person').attributes.disabled).toBeUndefined();
    // A refused switch and a refused move come back as well.
    srv.refuse = { code: 'home_assistant_error', message: 'nope' };
    focus(element, 'show').fire('click');
    await settle();
    expect(focus(element, 'show').attributes['aria-checked']).toBe('true');
    expect(byClass(root(element), 'problem')[0].textContent).toContain('Not saved: nope');
    focus(element, 'move-up').fire('click');
    await settle();
    expect(byClass(root(element), 'problem')[0].textContent).toContain('Not saved: nope');
    expect(element.config.order).toEqual(ORDER);
  });

  it('asks again for the right when the server says it is gone', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.google_home');
    srv.refuse = { code: 'unauthorized', message: 'no' };
    focus(element, 'show').fire('click');
    await settle();
    expect(element.onDenied).toHaveBeenCalled();
    expect(root(element).textContent).toContain('You may no longer change the settings.');
  });

  it('limits the types with one calendar/save per tap, and lifts the limit again', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.front_lawn');
    focus(element, 'limit-some').fire('click');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent).toEqual([{ type: 'cunning_plan/calendar/save', entity_id: 'calendar.front_lawn', types: ['sport', 'nap'] }]);
    expect(byClass(root(element), 'chip')).toHaveLength(2);
    byClass(root(element), 'chip')[0].fire('click');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent[1]).toEqual({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.front_lawn', types: ['nap'] });
    // The last one stays.
    expect(byClass(root(element), 'chip')[1].attributes['aria-disabled']).toBe('true');
    byClass(root(element), 'chip')[1].fire('click');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent).toHaveLength(2);
    focus(element, 'limit-all').fire('click');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent[2]).toEqual({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.front_lawn', types: [] });
    expect(byClass(root(element), 'chip')).toHaveLength(0);
  });

  it('sends the type for Home Assistant\'s dialog alone', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.alex_plan');
    focus(element, 'default-type').value = '';
    focus(element, 'default-type').fire('change');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent).toEqual([{ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex_plan', default_type: null }]);
    expect(element.config.calendars['calendar.alex_plan'].default_type).toBe(null);
  });

  it('does not change a calendar the user may not control', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.school');
    focus(element, 'show').fire('click');
    await settle();
    expect(srv.sent).toEqual([]);
  });

  it('sends the looks of an own calendar with Save only, and goes back to its page', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.front_lawn/looks');
    focus(element, 'name').value = 'Back lawn';
    focus(element, 'name').fire('input');
    expect(srv.sent).toEqual([]);
    focus(element, 'save').fire('click');
    await vi.advanceTimersByTimeAsync(5000);
    expect(srv.sent).toEqual([{ type: 'cunning_plan/calendar/save', entity_id: 'calendar.front_lawn', name: 'Back lawn' }]);
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.front_lawn');
    expect(root(element).textContent).toContain('Saved');
    expect(root(element).textContent).toContain('Back lawn');
  });

  it('sends the looks of a foreign calendar as one settings/calendars', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.google_home/looks');
    focus(element, 'name').value = 'Our home';
    focus(element, 'name').fire('input');
    focus(element, 'save').fire('click');
    await settle();
    expect(sentOf(srv)).toEqual(['settings/calendars']);
    expect(srv.sent[0].calendars[1]).toEqual({ entity_id: 'calendar.google_home', shown: true, name: 'Our home' });
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.google_home');
    expect(element.config.foreign['calendar.google_home'].name).toBe('Our home');
  });

  it('asks before unsaved changes of a form go, and keeps them on "Keep"', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/calendar.front_lawn/looks');
    focus(element, 'name').value = 'Back lawn';
    focus(element, 'name').fire('input');
    focus(element, 'back').fire('click');
    expect(byClass(root(element), 'ask-layer')).toHaveLength(1);
    expect(element.onNavigate).not.toHaveBeenCalled();
    focus(element, 'keep').fire('click');
    expect(byClass(root(element), 'ask-layer')).toHaveLength(0);
    expect(focus(element, 'name').value).toBe('Back lawn');
    focus(element, 'cancel').fire('click');
    expect(byClass(root(element), 'ask-layer')).toHaveLength(1);
    focus(element, 'discard').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.front_lawn');
    expect(srv.sent).toEqual([]);
    expect(element.guard(() => {})).toBe(false);
  });

  it('does not ask when nothing was changed in the form', () => {
    const element = start(server(), '/setup/calendars/calendar.front_lawn/looks');
    focus(element, 'cancel').fire('click');
    expect(byClass(root(element), 'ask-layer')).toHaveLength(0);
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars/calendar.front_lawn');
  });

  it('creates a calendar with Save only, waits through the reload, and then shows the list', async () => {
    const srv = server();
    const element = start(srv, '/setup/calendars/new');
    focus(element, 'save').fire('click');
    expect(byClass(root(element), 'problem')[0].textContent).toBe('Give the calendar a name.');
    expect(srv.sent).toEqual([]);
    focus(element, 'name').value = 'Garden';
    focus(element, 'name').fire('input');
    focus(element, 'person').value = 'person.sam';
    focus(element, 'person').fire('change');
    expect(srv.sent).toEqual([]);
    focus(element, 'save').fire('click');
    await vi.advanceTimersByTimeAsync(10);
    expect(srv.sent).toEqual([{ type: 'cunning_plan/calendar/save', name: 'Garden', person: 'person.sam' }]);
    expect(root(element).textContent).toContain('Saving and reloading the calendars…');
    await vi.advanceTimersByTimeAsync(5000);
    expect(Object.keys(element.config.calendars)).toContain('calendar.garden');
    expect(element.onNavigate).toHaveBeenLastCalledWith('calendars');
    expect(focus(element, 'add-calendar')).toBeDefined();
    expect(root(element).textContent).toContain('Saved');
    expect(element.onChanged).toHaveBeenLastCalledWith(element.config);
  });

  it('keeps the form and says why when the server refuses a new calendar', async () => {
    const srv = server();
    srv.refuse = { code: 'unknown_person', message: 'Unknown person: person.zed' };
    const element = start(srv, '/setup/calendars/new');
    focus(element, 'name').value = 'Garden';
    focus(element, 'name').fire('input');
    focus(element, 'save').fire('click');
    await settle();
    expect(byClass(root(element), 'problem')[0].textContent).toBe('This person does not exist.');
    expect(focus(element, 'name').value).toBe('Garden');
  });

  it('points administrators to the import in Home Assistant, and deletes on the page', () => {
    const element = start(server());
    byFocus(root(element), 'import-calendar').fire('click');
    expect(element.onIntegration).toHaveBeenCalledTimes(1);
    element.route = { prefix: '/cunning_plan', path: '/setup/calendars/calendar.front_lawn' };
    expect(focus(element, 'delete-calendar').textContent).toBe('Delete calendar');
    expect(element.onIntegration).toHaveBeenCalledTimes(1);
    const member = start(server(), '/setup/calendars', { admin: false });
    expect(focus(member, 'import-calendar')).toBeUndefined();
    member.route = { prefix: '/cunning_plan', path: '/setup/calendars/calendar.front_lawn' };
    expect(focus(member, 'delete-calendar')).toBeUndefined();
  });

  describe('deleting a calendar (#219)', () => {
    const LAWN = '/setup/calendars/calendar.front_lawn';
    function deleter(events = 2) {
      const srv = server();
      const base = srv.callWS;
      srv.callWS = vi.fn(async (msg) => {
        if (msg.type === 'cunning_plan/calendar/delete') {
          srv.sent.push(msg);
          if (srv.refuse) throw srv.refuse;
          if (msg.confirm !== true) return { events };
          const { [msg.entity_id]: gone, ...rest } = srv.stored.calendars;
          srv.stored.calendars = rest;
          return {};
        }
        return base(msg);
      });
      return srv;
    }
    function open(srv, path = LAWN, lang = 'en') {
      const element = start(srv, path);
      element.hass = hass({ callWS: srv.callWS, language: lang, locale: { language: lang }, user: { is_admin: true } });
      element.onPath = vi.fn((to) => {
        element.route = { prefix: '/cunning_plan', path: to.replace('/cunning_plan', '') };
      });
      return element;
    }
    const dialog = (element) => byClass(root(element), 'dialog')[0];

    for (const [events, text] of [
      [0, 'It has no events. Automations and cards that use this calendar stop working with it. This cannot be undone.'],
      [1, 'Its 1 event disappears with it. Automations and cards that use this calendar stop working with it. This cannot be undone here.'],
      [5, 'Its 5 events disappear with it. Automations and cards that use this calendar stop working with it. This cannot be undone here.'],
      [null, 'Its events cannot be counted, the file cannot be read. They disappear with the calendar. This cannot be undone here.'],
    ]) {
      it(`asks first without confirm, for ${events ?? 'an unknown number of'} events`, async () => {
        const srv = deleter(events);
        const element = open(srv);
        focus(element, 'delete-calendar').fire('click');
        await settle();
        expect(srv.sent).toEqual([{ type: 'cunning_plan/calendar/delete', entity_id: 'calendar.front_lawn' }]);
        expect(dialog(element).children[0].textContent).toBe('Delete the calendar "Front lawn"?');
        expect(dialog(element).children[1].textContent).toBe(text);
        expect(byClass(dialog(element), 'button').map((b) => b.textContent)).toEqual(['Keep', 'Delete calendar']);
      });
    }

    it('has the German texts', async () => {
      const element = open(deleter(1), LAWN, 'de');
      focus(element, 'delete-calendar').fire('click');
      await settle();
      expect(dialog(element).children[0].textContent).toBe('Den Kalender „Front lawn“ löschen?');
      expect(dialog(element).children[1].textContent).toBe(
        'Sein 1 Termin verschwindet mit ihm. Automationen und Karten, die diesen Kalender nutzen, funktionieren damit nicht mehr. Hier lässt sich das nicht rückgängig machen.',
      );
      expect(byClass(dialog(element), 'button').map((b) => b.textContent)).toEqual(['Behalten', 'Kalender löschen']);
    });

    it('sends nothing more for Keep and Escape', async () => {
      const srv = deleter();
      const element = open(srv);
      focus(element, 'delete-calendar').fire('click');
      await settle();
      focus(element, 'keep').fire('click');
      expect(dialog(element)).toBeUndefined();
      focus(element, 'delete-calendar').fire('click');
      await settle();
      dialog(element).fire('keydown', { key: 'Escape' });
      expect(dialog(element)).toBeUndefined();
      expect(srv.sent.every((msg) => msg.confirm === undefined)).toBe(true);
      expect(srv.stored.calendars['calendar.front_lawn']).toBeDefined();
    });

    it('deletes with confirm, and shows the list with Deleted though the calendar never comes back', async () => {
      const srv = deleter();
      const element = open(srv);
      focus(element, 'delete-calendar').fire('click');
      await settle();
      focus(element, 'discard').fire('click');
      await settle();
      expect(srv.sent.map((msg) => msg.confirm)).toEqual([undefined, true]);
      expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/calendars', { replace: true });
      expect(focus(element, 'add-calendar')).toBeDefined();
      expect(byClass(root(element), 'answer').some((node) => node.textContent.includes('Deleted'))).toBe(true);
    });

    it('stays on the page with the message when it is refused', async () => {
      const srv = deleter();
      srv.refuse = { code: 'invalid_format', message: 'No' };
      const element = open(srv);
      focus(element, 'delete-calendar').fire('click');
      await settle();
      expect(dialog(element)).toBeUndefined();
      expect(byClass(root(element), 'problem')[0].textContent).toBe('Not deleted: No');
      expect(focus(element, 'delete-calendar').attributes['aria-disabled']).toBeUndefined();
      expect(element.onPath).not.toHaveBeenCalled();
    });

    it('goes to the list and says so when it was deleted elsewhere', async () => {
      const srv = deleter();
      srv.refuse = { code: 'unknown_calendar', message: 'gone' };
      const element = open(srv);
      focus(element, 'delete-calendar').fire('click');
      await settle();
      expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/calendars', { replace: true });
      expect(byClass(root(element), 'answer').some((node) => node.textContent.includes('It was already deleted.'))).toBe(true);
    });

    it('says to reload when the calendar does not go in time', async () => {
      const srv = deleter();
      const element = open(srv);
      element._waitOptions = { timeout: 200, interval: 50 };
      focus(element, 'delete-calendar').fire('click');
      await settle();
      const base = srv.callWS;
      srv.callWS = vi.fn(async (msg) => (msg.type === 'cunning_plan/calendar/delete' ? {} : base(msg)));
      element.hass = hass({ callWS: srv.callWS, user: { is_admin: true } });
      focus(element, 'discard').fire('click');
      await vi.advanceTimersByTimeAsync(500);
      expect(byClass(root(element), 'answer').some((node) => node.textContent.includes('Deleted. Reload the page if the change does not show.'))).toBe(true);
    });

    it('has no delete button on a foreign calendar', () => {
      const element = open(deleter(), '/setup/calendars/calendar.google_home');
      expect(focus(element, 'delete-calendar')).toBeUndefined();
    });
  });
});
