// Setup step by step and the first page (issue #199) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { textColorOn } from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';
import { contrastWithWhite } from '../custom_components/cunning_plan/frontend/cunning-plan-symbols.js';
import { CunningPlanSettings, SETTINGS_STYLE } from '../custom_components/cunning_plan/frontend/cunning-plan-settings.js';
import {
  PERSON_COLORS,
  PRESETS,
  STEPS_STYLE,
  STEPS_TEXTS,
  createCalendarsMessage,
  createTypesMessage,
  doneMessage,
  firstModel,
  leaveOutMessage,
  newStepsState,
  pageChanges,
  peopleRows,
  presetRows,
  renderFirst,
  stepFromRoute,
  stepTarget,
  stepsText,
  summaryRows,
} from '../custom_components/cunning_plan/frontend/cunning-plan-steps.js';

function fakeNode(tag) {
  return {
    tagName: tag,
    className: '',
    children: [],
    attributes: {},
    listeners: {},
    text: undefined,
    value: '',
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
const focus = (root, key) => all(root, (n) => n.attributes?.['data-focus'] === key)[0];

// Invented household: three people, one with a calendar already.
const person = (name) => ({ state: 'home', attributes: { friendly_name: name } });
const STATES = {
  'person.alex': person('Alex'),
  'person.sam': person('Sam'),
  'person.mia': person('Mia'),
  'calendar.holidays': { state: 'off', attributes: { friendly_name: 'Holidays', supported_features: 0 } },
  'calendar.school_dates': { state: 'off', attributes: { friendly_name: 'School dates', supported_features: 0 } },
};

function setup(extra = {}) {
  return { done: false, step: 1, left_out: [], ...extra };
}

function config({ settings = {}, setupState = setup(), calendars, foreign, types = {}, order } = {}) {
  return {
    types,
    calendars: calendars ?? { 'calendar.sam': { name: 'Sam', person: 'person.sam', color: '#5e4bb5', types: [] } },
    foreign: foreign ?? {
      'calendar.holidays': { name: 'Holidays', person: null },
      'calendar.school_dates': { name: 'School dates', person: null },
    },
    order: order ?? ['calendar.sam', 'calendar.school_dates'],
    settings: {
      first_tab: 'calendar',
      settings_access: 'admin',
      sidebar_title: '',
      sidebar: true,
      replace_calendar: false,
      can_edit: true,
      can_edit_access: true,
      setup: setupState,
      ...settings,
    },
  };
}

function hass(extra = {}) {
  return { language: 'en', locale: { language: 'en' }, user: { is_admin: true }, states: STATES, entities: {}, ...extra };
}

describe('helpers', () => {
  it('names the step the address names', () => {
    expect(stepFromRoute({ path: '/setup/steps/1' })).toBe(1);
    expect(stepFromRoute({ path: '/setup/steps/4' })).toBe(4);
    expect(stepFromRoute({ path: '/setup/steps/done' })).toBe('done');
    for (const path of ['/setup', '/setup/overview', '/setup/steps', '/setup/steps/5', '/setup/steps/0', '/setup/steps/x', '/today/steps/1']) {
      expect(stepFromRoute({ path })).toBe(null);
    }
  });

  it('goes to the saved step, or the first one when done, and to the summary after step 4', () => {
    expect(stepTarget(config({ setupState: setup({ step: 3 }) }))).toBe('3');
    expect(stepTarget(config({ setupState: setup({ done: true, step: 5 }) }))).toBe('1');
    expect(stepTarget(config({ setupState: setup({ step: 5 }) }))).toBe('done');
    expect(stepTarget({ settings: {} })).toBe('1');
  });

  it('has the same texts in both languages', () => {
    expect(Object.keys(STEPS_TEXTS.de).sort()).toEqual(Object.keys(STEPS_TEXTS.en).sort());
    expect(stepsText('de', 'create_calendars_many', { count: 3 })).toBe('3 Kalender anlegen');
  });

  it('builds the messages of done and left out', () => {
    const cfg = config({ setupState: setup({ left_out: [1, 2] }) });
    expect(doneMessage(cfg, 2)).toEqual({ type: 'cunning_plan/setup/save', step: 3, left_out: [1] });
    expect(leaveOutMessage(cfg, 3)).toEqual({ type: 'cunning_plan/setup/save', step: 4, left_out: [1, 2, 3] });
    expect(doneMessage(cfg, 4)).toEqual({ type: 'cunning_plan/setup/save', step: 5, left_out: [1, 2], done: true });
    expect(leaveOutMessage(cfg, 4)).toEqual({ type: 'cunning_plan/setup/save', step: 5, left_out: [1, 2, 4], done: true });
  });

  it('gives each person a color in turn and locks who has a calendar', () => {
    const rows = peopleRows(config(), hass(), newStepsState(), 'en');
    expect(rows.map((row) => [row.name, row.color, row.locked, row.on])).toEqual([
      ['Alex', PERSON_COLORS[0], false, true],
      ['Mia', PERSON_COLORS[1], false, true],
      ['Sam', '#5e4bb5', true, true],
      ['One for everybody', '#546e7a', false, false],
    ]);
    expect(rows[0].note).toBe('gets the calendar “Alex”');
    expect(rows[2].note).toBe('has the calendar “Sam”');
    const off = peopleRows(config(), hass(), { ...newStepsState(), people: { 'person.mia': false } }, 'en');
    expect(off[1].note).toBe('no calendar');
    const family = config({ calendars: { 'calendar.family': { name: 'Family', person: null } } });
    expect(peopleRows(family, hass(), newStepsState(), 'en').at(-1)).toMatchObject({ locked: true, on: true });
  });

  it('creates only what is on and not there yet', () => {
    const state = { ...newStepsState(), family: true, colors: { 'person.mia': '#1565c0' } };
    const rows = peopleRows(config(), hass(), state, 'en');
    expect(createCalendarsMessage(rows, 'en')).toEqual({
      type: 'cunning_plan/setup/create',
      calendars: [
        { name: 'Alex', person: 'person.alex', color: '#c2185b' },
        { name: 'Mia', person: 'person.mia', color: '#1565c0' },
        { name: 'Family', color: '#546e7a' },
      ],
    });
    expect(createCalendarsMessage(peopleRows(config(), hass({ states: {} }), newStepsState(), 'en'), 'en')).toBe(null);
  });

  it('offers the presets: four on, none when a type exists, existing ones locked', () => {
    const rows = presetRows(config(), 'en', newStepsState());
    expect(rows.map((row) => [row.name, row.on])).toEqual([
      ['School', true],
      ['Sleep', true],
      ['Piano', true],
      ['Football', true],
      ['Swimming', false],
      ['Library', false],
      ['Meal', false],
    ]);
    // Every preset gets a white symbol by the rule for chosen colors (#238).
    for (const preset of PRESETS) {
      expect(textColorOn(preset.color), preset.key).toBe('#ffffff');
      expect(contrastWithWhite(preset.color), preset.key).toBeGreaterThanOrEqual(3);
    }
    expect(PRESETS.map((preset) => preset.icon)).toEqual(['mdi:school', 'mdi:weather-night', 'mdi:piano', 'mdi:soccer', 'mdi:swim', 'mdi:bookshelf', 'mdi:silverware-fork-knife']);
    const some = presetRows(config({ types: { school: { key: 'school', name: 'School' } } }), 'en', newStepsState());
    expect(some.map((row) => [row.name, row.on, row.locked])).toEqual([
      ['School', true, true],
      ['Sleep', false, false],
      ['Piano', false, false],
      ['Football', false, false],
      ['Swimming', false, false],
      ['Library', false, false],
      ['Meal', false, false],
    ]);
    expect(presetRows(config(), 'de', newStepsState())[0]).toMatchObject({ name: 'Schule', note: 'Alltag · unterwegs' });
  });

  it('sends the presets with their daily routine, presence and field', () => {
    const message = createTypesMessage(presetRows(config(), 'en', newStepsState()), 'en');
    expect(message).toEqual({
      type: 'cunning_plan/setup/create',
      types: [
        { name: 'School', icon: 'mdi:school', color: '#1565c0', daily_routine: true, presence: 'away' },
        { name: 'Sleep', icon: 'mdi:weather-night', color: '#5e4bb5', daily_routine: true, presence: 'home' },
        { name: 'Piano', icon: 'mdi:piano', color: '#c2185b', presence: 'away', fields: [{ name: 'Teacher', kind: 'text' }] },
        { name: 'Football', icon: 'mdi:soccer', color: '#2e7d32', presence: 'away' },
      ],
    });
    const plain = presetRows(config(), 'de', { ...newStepsState(), types: { library: true, school: false, sleep: false, piano: false, football: false } });
    expect(createTypesMessage(plain, 'de').types).toEqual([{ name: 'Bibliothek', icon: 'mdi:bookshelf', color: '#a15f00' }]);
  });

  it('sends only the settings of the page that changed', () => {
    const settings = config().settings;
    expect(pageChanges(settings, newStepsState())).toEqual({});
    expect(pageChanges(settings, { ...newStepsState(), title: '  Plan ', replace: true })).toEqual({ sidebar_title: 'Plan', replace_calendar: true });
    expect(pageChanges(settings, { ...newStepsState(), title: '', replace: false })).toEqual({});
    expect(pageChanges({ ...settings, sidebar: false }, { ...newStepsState(), replace: true })).toEqual({});
  });
});

describe('element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Answers as the server does: what is created shows after the reload.
  function server(cfg, { created, users = [], refuseViewers = null } = {}) {
    let current = cfg;
    let viewers = structuredClone(users);
    const calls = [];
    const callWS = vi.fn(async (msg) => {
      calls.push(msg);
      switch (msg.type) {
        case 'cunning_plan/config':
          return current;
        case 'cunning_plan/viewers':
          return { users: viewers };
        case 'cunning_plan/viewers/save':
          if (refuseViewers) throw refuseViewers;
          viewers = viewers.map((user) => {
            const change = msg.changes.find((item) => item.user_id === user.id);
            return change ? { ...user, sees: change.sees, pending: !change.sees } : user;
          });
          return { users: viewers };
        case 'cunning_plan/setup/create':
          current = created ? created(current, msg) : current;
          return { calendars: (msg.calendars ?? []).map((_, i) => `c${i}`), types: (msg.types ?? []).map((_, i) => `t${i}`) };
        case 'cunning_plan/setup/save': {
          const { type, ...rest } = msg;
          current = { ...current, settings: { ...current.settings, setup: { ...current.settings.setup, ...rest } } };
          return current.settings;
        }
        case 'cunning_plan/settings/save': {
          const { type, ...rest } = msg;
          current = { ...current, settings: { ...current.settings, ...rest } };
          return current.settings;
        }
        case 'cunning_plan/settings/calendars':
          return { foreign: current.foreign, order: msg.calendars.filter((row) => row.shown).map((row) => row.entity_id) };
        default:
          throw new Error(`unexpected ${msg.type}`);
      }
    });
    // The reads change nothing; the tests look at what is sent.
    return { callWS, calls: () => calls.filter((msg) => msg.type !== 'cunning_plan/config' && msg.type !== 'cunning_plan/viewers') };
  }

  function start(cfg, { path, user = { is_admin: true }, prefix = '/cunning_plan', srv = server(cfg) } = {}) {
    vi.stubGlobal('document', doc);
    const element = new CunningPlanSettings();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.onChanged = vi.fn();
    element.onDenied = vi.fn();
    element.onNavigate = vi.fn();
    element.onPath = vi.fn();
    element.onNewEvent = vi.fn();
    element.onSelectTab = vi.fn();
    element.connectedCallback();
    element.hass = hass({ callWS: srv.callWS, user });
    element.config = cfg;
    element.route = { prefix, path };
    return { element, srv };
  }

  const content = (element) => element._content.children[0];
  const press = (element, key) => focus(content(element), key);
  const later = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };
  const switches = (element) => all(content(element), (n) => n.attributes?.role === 'switch');

  it('goes to the saved step from the bare tab while the setup is not done, and shows it', () => {
    const { element } = start(config({ setupState: setup({ step: 3 }) }), { path: '/setup' });
    expect(element.onPath).toHaveBeenCalledTimes(1);
    expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/steps/3', { replace: true });
    expect(byClass(content(element), 'steps')).toHaveLength(1);
    expect(stepText(element)).toContain('Step 3 of 4');
    // Drawn again, it does not go again.
    element.hass = element.hass;
    expect(element.onPath).toHaveBeenCalledTimes(1);
    // The saved step 5 is the summary.
    const done = start(config({ setupState: setup({ step: 5 }) }), { path: '/setup' });
    expect(done.element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/steps/done', { replace: true });
  });

  const stepText = (element) => content(element).textContent;

  it('shows the overview, with the choice, when the setup is done or the address says so', () => {
    for (const [cfg, path] of [
      [config({ setupState: setup({ done: true, step: 5 }) }), '/setup'],
      [config({ setupState: setup({ step: 2 }) }), '/setup/overview'],
      [config({ settings: { setup: undefined } }), '/setup'],
    ]) {
      const { element } = start(cfg, { path });
      expect(element.onPath).not.toHaveBeenCalled();
      expect(byClass(content(element), 'steps')).toHaveLength(0);
      const ways = byClass(content(element), 'ways')[0];
      expect(all(ways, (n) => n.attributes?.role === 'radio').map((n) => [n.textContent, n.attributes['aria-checked']])).toEqual([
        ['Overview', 'true'],
        ['Step by step', 'false'],
      ]);
      expect(byClass(ways, 'small')).toHaveLength(0);
    }
  });

  it('leads the choice to the overview or to the steps', () => {
    const { element } = start(config({ setupState: setup({ done: true, step: 5 }) }), { path: '/setup/overview' });
    const radios = all(content(element), (n) => n.attributes?.role === 'radio');
    radios[1].fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('steps/1');
    const saved = start(config({ setupState: setup({ step: 3 }) }), { path: '/setup/steps/2' });
    const on = all(content(saved.element), (n) => n.attributes?.role === 'radio');
    expect(on.map((n) => n.attributes['aria-checked'])).toEqual(['false', 'true']);
    on[0].fire('click');
    expect(saved.element.onNavigate).toHaveBeenLastCalledWith('overview');
  });

  it('has neither the choice nor the steps for others than administrators', () => {
    const { element } = start(config({ setupState: setup({ step: 3 }) }), { path: '/setup/steps/3', user: { is_admin: false } });
    expect(byClass(content(element), 'ways')).toHaveLength(0);
    expect(byClass(content(element), 'steps')).toHaveLength(0);
    expect(byClass(content(element), 'col').length).toBeGreaterThan(0);
    const bare = start(config({ setupState: setup({ step: 3 }) }), { path: '/setup', user: { is_admin: false } });
    expect(bare.element.onPath).not.toHaveBeenCalled();
    expect(byClass(content(bare.element), 'ways')).toHaveLength(0);
  });

  it('marks the indicator: done, current, next and left out', () => {
    const { element } = start(config({ setupState: setup({ step: 3, left_out: [2] }) }), { path: '/setup/steps/3' });
    const list = byClass(content(element), 'steps')[0];
    expect(list.attributes['aria-label']).toBe('Steps');
    const items = list.children;
    expect(items.map((li) => li.className)).toEqual(['done', 'left-out', '', '']);
    expect(items[2].attributes['aria-current']).toBe('step');
    expect(items[0].children[0].tagName).toBe('button');
    expect(items[1].children[0].tagName).toBe('span');
    expect(items[2].children[0].tagName).toBe('span');
    expect(items[0].textContent).toContain('People');
    expect(items[2].textContent).toContain('Event types');
    items[0].children[0].fire('click');
    expect(element.onNavigate).toHaveBeenCalledWith('steps/1');
  });

  it('step 1: creates the calendars, waits for them, stores the step, goes on', async () => {
    const cfg = config({ setupState: setup({ step: 1, left_out: [1] }) });
    const srv = server(cfg, {
      created: (current, msg) => ({
        ...current,
        calendars: { ...current.calendars, ...Object.fromEntries(msg.calendars.map((row, i) => [`calendar.n${i}`, { name: row.name }])) },
      }),
    });
    const { element } = start(cfg, { path: '/setup/steps/1', srv });
    expect(press(element, 'main').textContent).toBe('Create 2 calendars');
    press(element, 'title');
    // Switch Mia off, Family on: the button follows.
    press(element, 'person-person.mia').fire('click');
    press(element, 'person-family').fire('click');
    expect(press(element, 'main').textContent).toBe('Create 2 calendars');
    press(element, 'person-person.mia').fire('click');
    press(element, 'color-person.alex').fire('click');
    expect(all(content(element), (n) => n.attributes?.role === 'radiogroup').length).toBeGreaterThan(1);
    const swatch = all(content(element), (n) => n.attributes?.['data-color'] === '#1565c0')[0];
    swatch.onclick();
    expect(press(element, 'main').textContent).toBe('Create 3 calendars');
    press(element, 'main').fire('click');
    expect(press(element, 'main').attributes['data-busy']).toBe('true');
    await later();
    expect(srv.calls()).toEqual([
      {
        type: 'cunning_plan/setup/create',
        calendars: [
          { name: 'Alex', person: 'person.alex', color: '#1565c0' },
          { name: 'Mia', person: 'person.mia', color: '#00796b' },
          { name: 'Family', color: '#546e7a' },
        ],
      },
      { type: 'cunning_plan/setup/save', step: 2, left_out: [] },
    ]);
    expect(element.onNavigate).toHaveBeenCalledWith('steps/2');
    expect(element.onChanged).toHaveBeenCalled();
  });

  it('step 1: locks a person who has a calendar, and only goes on when there is nothing to create', async () => {
    const cfg = config({ calendars: { 'calendar.sam': { name: 'Sam', person: 'person.sam' } } });
    const { element, srv } = start(cfg, { path: '/setup/steps/1' });
    const locked = press(element, 'person-person.sam');
    expect(locked.attributes['aria-disabled']).toBe('true');
    expect(byClass(content(element), 'tap').map((node) => node.attributes['aria-label'])).toEqual(['Color of Alex', 'Color of Mia']);
    for (const key of ['person-person.alex', 'person-person.mia']) press(element, key).fire('click');
    expect(press(element, 'main').textContent).toBe('Next');
    press(element, 'main').fire('click');
    await later();
    expect(srv.calls()).toEqual([{ type: 'cunning_plan/setup/save', step: 2, left_out: [] }]);
    // A refusal stays on the step and says why.
    const refusing = server(cfg);
    const base = refusing.callWS.getMockImplementation();
    refusing.callWS.mockImplementation(async (msg) => {
      if (msg.type === 'cunning_plan/setup/create') throw { code: 'unknown_person', message: 'Unknown person' };
      return base(msg);
    });
    const again = start(cfg, { path: '/setup/steps/1', srv: refusing });
    press(again.element, 'main').fire('click');
    await later();
    expect(again.element.onNavigate).not.toHaveBeenCalled();
    expect(byClass(content(again.element), 'problem')[0].textContent).toContain('Not saved');
    expect(press(again.element, 'main').attributes['data-busy']).toBeUndefined();
  });

  it('step 2: one settings/calendars message that keeps the other rows', async () => {
    const { element, srv } = start(config({ setupState: setup({ step: 2 }) }), { path: '/setup/steps/2' });
    expect(press(element, 'main').textContent).toBe('Show 1 calendar');
    expect(byClass(content(element), 'small').map((n) => n.textContent)).toContain('Calendar, read only');
    press(element, 'show-calendar.holidays').fire('click');
    const select = press(element, 'person-calendar.school_dates');
    select.value = 'person.alex';
    select.fire('change');
    expect(press(element, 'main').textContent).toBe('Show 2 calendars');
    press(element, 'main').fire('click');
    await later();
    const [message, save] = srv.calls();
    expect(message.type).toBe('cunning_plan/settings/calendars');
    const rows = Object.fromEntries(message.calendars.map((row) => [row.entity_id, row]));
    expect(rows['calendar.holidays']).toMatchObject({ shown: true });
    expect(rows['calendar.school_dates']).toMatchObject({ shown: true, person: 'person.alex' });
    expect(rows['calendar.sam']).toEqual({ entity_id: 'calendar.sam', shown: true });
    expect(save).toEqual({ type: 'cunning_plan/setup/save', step: 3, left_out: [] });
    expect(element.onNavigate).toHaveBeenCalledWith('steps/3');
  });

  it('step 2: says so without other calendars, and changes nothing when nothing changed', async () => {
    const none = start(config({ setupState: setup({ step: 2 }), foreign: {} }), { path: '/setup/steps/2' });
    expect(stepText(none.element)).toContain('Home Assistant has no other calendar yet.');
    expect(press(none.element, 'main').textContent).toBe('Next');
    const same = start(config({ setupState: setup({ step: 2 }) }), { path: '/setup/steps/2' });
    press(same.element, 'main').fire('click');
    await later();
    expect(same.srv.calls()).toEqual([{ type: 'cunning_plan/setup/save', step: 3, left_out: [] }]);
  });

  it('step 3: creates the ticked types, locks the existing ones', async () => {
    const cfg = config({ setupState: setup({ step: 3 }) });
    const srv = server(cfg, { created: (current, msg) => ({ ...current, types: Object.fromEntries(msg.types.map((type, i) => [`t${i}`, type])) }) });
    const { element } = start(cfg, { path: '/setup/steps/3', srv });
    expect(press(element, 'main').textContent).toBe('Create 4 event types');
    press(element, 'preset-football').fire('click');
    press(element, 'preset-meal').fire('click');
    expect(press(element, 'main').textContent).toBe('Create 4 event types');
    press(element, 'main').fire('click');
    await later();
    const [create, save] = srv.calls();
    expect(create.types.map((type) => type.name)).toEqual(['School', 'Sleep', 'Piano', 'Meal']);
    expect(save).toEqual({ type: 'cunning_plan/setup/save', step: 4, left_out: [] });
    expect(element.onNavigate).toHaveBeenCalledWith('steps/4');

    const there = start(config({ setupState: setup({ step: 3 }), types: { sleep: { key: 'sleep', name: 'Sleep' } } }), { path: '/setup/steps/3' });
    expect(press(there.element, 'preset-sleep').attributes['aria-disabled']).toBe('true');
    expect(press(there.element, 'preset-school').attributes['aria-checked']).toBe('false');
    expect(press(there.element, 'main').textContent).toBe('Next');
  });

  it('step 4: finishes, then saves the page settings that changed', async () => {
    const { element, srv } = start(config({ setupState: setup({ step: 4, left_out: [4] }) }), { path: '/setup/steps/4' });
    const field = all(content(element), (n) => n.tagName === 'input')[0];
    expect(field.attributes.placeholder).toBe('Calendar');
    field.value = 'Plan';
    field.fire('input');
    press(element, 'replace').fire('click');
    expect(press(element, 'main').textContent).toBe('Finish');
    press(element, 'main').fire('click');
    await later();
    expect(srv.calls()).toEqual([
      { type: 'cunning_plan/setup/save', step: 5, left_out: [], done: true },
      { type: 'cunning_plan/settings/save', sidebar_title: 'Plan', replace_calendar: true },
    ]);
    expect(element.onNavigate).toHaveBeenCalledWith('steps/done');
  });

  it('step 4: without a change only the setup is stored; with the sidebar off the switch is locked', async () => {
    const { element, srv } = start(config({ setupState: setup({ step: 4 }) }), { path: '/setup/steps/4' });
    press(element, 'main').fire('click');
    await later();
    expect(srv.calls()).toEqual([{ type: 'cunning_plan/setup/save', step: 5, left_out: [], done: true }]);
    const off = start(config({ setupState: setup({ step: 4 }), settings: { sidebar: false } }), { path: '/setup/steps/4' });
    expect(press(off.element, 'replace').attributes['aria-disabled']).toBe('true');
    expect(stepText(off.element)).toContain('It is not in the sidebar; you change that in the overview.');
  });

  it('step 4: leaves the page at /calendar before it gives the calendar back', async () => {
    const cfg = config({ setupState: setup({ step: 4 }), settings: { replace_calendar: true } });
    const { element, srv } = start(cfg, { path: '/setup/steps/4', prefix: '/calendar' });
    press(element, 'replace').fire('click');
    press(element, 'main').fire('click');
    await later();
    expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/steps/done', { replace: true });
    expect(srv.calls().map((msg) => msg.type)).toEqual(['cunning_plan/setup/save', 'cunning_plan/settings/save']);
    expect(element.onNavigate).not.toHaveBeenCalled();
  });

  it('puts the main button first, then Back, then Leave out', () => {
    const { element } = start(config({ setupState: setup({ step: 2 }) }), { path: '/setup/steps/2' });
    const order = all(content(element), (n) => ['main', 'back', 'leave-out'].includes(n.attributes?.['data-focus'])).map((n) => n.attributes['data-focus']);
    expect(order).toEqual(['main', 'back', 'leave-out']);
  });

  it('tells to tap the picture for the color, in both languages', () => {
    expect(stepsText('en', 'people_why')).toContain('For the color tap the picture.');
    expect(stepsText('de', 'people_why')).toContain('Für die Farbe tippe auf das Bild.');
  });

  it('"Leave out" only stores, Back and the indicator store nothing', async () => {
    const cfg = config({ setupState: setup({ step: 2 }) });
    const { element, srv } = start(cfg, { path: '/setup/steps/2' });
    press(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('steps/1');
    expect(srv.callWS).not.toHaveBeenCalled();
    press(element, 'leave-out').fire('click');
    await later();
    expect(srv.calls()).toEqual([{ type: 'cunning_plan/setup/save', step: 3, left_out: [2] }]);
    expect(element.onNavigate).toHaveBeenLastCalledWith('steps/3');
    // No Back on the first step.
    const first = start(cfg, { path: '/setup/steps/1' });
    expect(press(first.element, 'back')).toBeUndefined();
  });

  it('"Leave out" of the last step also finishes', async () => {
    const { element, srv } = start(config({ setupState: setup({ step: 4 }) }), { path: '/setup/steps/4' });
    press(element, 'leave-out').fire('click');
    await later();
    expect(srv.calls()).toEqual([{ type: 'cunning_plan/setup/save', step: 5, left_out: [4], done: true }]);
    expect(element.onNavigate).toHaveBeenLastCalledWith('steps/done');
  });

  describe('who sees the page in step 4 (#205)', () => {
    // Invented users: one administrator, Alex on, Sam switched off.
    const USERS = [
      { id: 'u-robin', name: 'Robin', admin: true, sees: true, pending: false },
      { id: 'u-alex', name: 'Alex', admin: false, sees: true, pending: false },
      { id: 'u-sam', name: 'Sam', admin: false, sees: false, pending: true },
    ];
    const step4 = (extra = {}, settings = {}) => {
      const cfg = config({ setupState: setup({ step: 4 }), settings });
      return start(cfg, { path: '/setup/steps/4', srv: server(cfg, { users: USERS, ...extra }) });
    };

    it('has the heading, one row per user and the sentence below "Replace the standard calendar"', async () => {
      const { element } = step4();
      await later();
      const box = byClass(content(element), 'box')[0];
      const heading = all(box, (n) => n.tagName === 'h3')[0];
      expect(heading.textContent).toBe('Who sees the page?');
      // After the replace switch, before the note and the buttons.
      const replaceRow = box.children.findIndex((child) => all(child, (n) => n.attributes?.['data-focus'] === 'replace').length > 0);
      expect(box.children.indexOf(heading)).toBe(replaceRow + 1);
      const labels = switches(element).map((node) => node.attributes['aria-label']);
      expect(labels).toEqual(['Replace the standard calendar', 'Alex', 'Sam']);
      expect(box.textContent).toContain('Administrator');
      expect(box.textContent).toContain('always');
      expect(box.textContent).toContain('Not in their sidebar yet: that happens when they next open Home Assistant.');
      expect(box.textContent).toContain(stepsText('en', 'who_note'));
      expect(box.textContent).not.toContain(stepsText('en', 'who_replace'));
      // Switched on here, the replacement adds where their entry leads.
      press(element, 'replace').fire('click');
      expect(byClass(content(element), 'box')[0].textContent).toContain(stepsText('en', 'who_replace'));
    });

    it('sends the switches only with Finish, as one viewers/save before setup/save', async () => {
      const { element, srv } = step4();
      await later();
      press(element, 'viewer-u-alex').fire('click');
      press(element, 'viewer-u-sam').fire('click');
      await later();
      expect(srv.calls()).toEqual([]);
      expect(press(element, 'viewer-u-alex').attributes['aria-checked']).toBe('false');
      press(element, 'main').fire('click');
      await later();
      expect(srv.calls()).toEqual([
        {
          type: 'cunning_plan/viewers/save',
          changes: [
            { user_id: 'u-alex', sees: false },
            { user_id: 'u-sam', sees: true },
          ],
        },
        { type: 'cunning_plan/setup/save', step: 5, left_out: [], done: true },
      ]);
      expect(element.onNavigate).toHaveBeenCalledWith('steps/done');
    });

    it('sends only what changed: a switch moved back sends nothing', async () => {
      const { element, srv } = step4();
      await later();
      press(element, 'viewer-u-alex').fire('click');
      press(element, 'viewer-u-alex').fire('click');
      press(element, 'main').fire('click');
      await later();
      expect(srv.calls().map((msg) => msg.type)).toEqual(['cunning_plan/setup/save']);
    });

    it('"Leave out", Back and the indicator send nothing', async () => {
      const { element, srv } = step4();
      await later();
      press(element, 'viewer-u-alex').fire('click');
      press(element, 'back').fire('click');
      expect(srv.calls()).toEqual([]);
      press(element, 'leave-out').fire('click');
      await later();
      expect(srv.calls()).toEqual([{ type: 'cunning_plan/setup/save', step: 5, left_out: [4], done: true }]);
    });

    it('stays on the step when viewers/save is refused, and stores nothing', async () => {
      const { element, srv } = step4({ refuseViewers: { code: 'invalid_format', message: 'Unknown user: u-alex' } });
      await later();
      press(element, 'viewer-u-alex').fire('click');
      press(element, 'main').fire('click');
      await later();
      expect(srv.calls().map((msg) => msg.type)).toEqual(['cunning_plan/viewers/save']);
      expect(byClass(content(element), 'problem')[0].textContent).toContain('Not saved: Unknown user: u-alex');
      expect(element.onNavigate).not.toHaveBeenCalled();
    });

    it('leaves heading, rows and sentence out without a user who is not an administrator', async () => {
      const { element } = step4({ users: [USERS[0]] });
      await later();
      expect(all(content(element), (n) => n.tagName === 'h3')).toHaveLength(0);
      expect(stepText(element)).not.toContain(stepsText('en', 'who_note'));
      expect(switches(element).map((node) => node.attributes['aria-label'])).toEqual(['Replace the standard calendar']);
    });

    it('adds who is switched off to the line "This page" of the summary', async () => {
      const cfg = config({ setupState: setup({ done: true, step: 5 }) });
      const { element } = start(cfg, { path: '/setup/steps/done', srv: server(cfg, { users: USERS }) });
      await later();
      expect(stepText(element)).toContain('Calendar, beside the standard calendar, all but Sam');
      const german = summaryRows(cfg, hass({ language: 'de', locale: { language: 'de' } }), 'de', USERS).at(-1).text;
      expect(german).toBe('Kalender, neben dem Standardkalender, alle ausser Sam');
      const allOff = USERS.map((user) => (user.admin ? user : { ...user, sees: false }));
      expect(summaryRows(cfg, hass(), 'en', allOff).at(-1).text).toBe('Calendar, beside the standard calendar, administrators only');
      expect(summaryRows(cfg, hass(), 'de', allOff).at(-1).text).toBe('Kalender, neben dem Standardkalender, nur Admins');
      // Nobody switched off: the line stays as it was.
      const nobody = USERS.map((user) => ({ ...user, sees: true }));
      expect(summaryRows(cfg, hass(), 'en', nobody).at(-1).text).toBe('Calendar, beside the standard calendar');
    });
  });

  it('says the right is gone when the server refuses for it', async () => {
    const srv = server(config());
    srv.callWS.mockImplementation(async () => {
      throw { code: 'unauthorized', message: 'no' };
    });
    const { element } = start(config({ setupState: setup({ step: 2 }) }), { path: '/setup/steps/2', srv });
    press(element, 'leave-out').fire('click');
    await later();
    expect(byClass(content(element), 'problem')[0].textContent).toBe('You may no longer change the settings.');
    expect(element.onDenied).toHaveBeenCalled();
  });

  it('the title of a step takes the focus and every step has its why', () => {
    for (const [step, why] of [
      [1, 'These are the people Home Assistant knows.'],
      [2, 'Home Assistant already has these.'],
      [3, 'An event type gives events a symbol and a color.'],
      [4, 'It is in the sidebar already.'],
    ]) {
      const { element } = start(config({ setupState: setup({ step }) }), { path: `/setup/steps/${step}` });
      const title = press(element, 'title');
      expect(title.tagName).toBe('h2');
      expect(title.attributes.tabindex).toBe('-1');
      expect(byClass(content(element), 'why')[0].textContent).toContain(why);
    }
    expect(switches(start(config(), { path: '/setup/steps/1' }).element).length).toBe(4);
  });

  describe('the summary', () => {
    const types = { school: { key: 'school', name: 'School' }, sleep: { key: 'sleep', name: 'Sleep' } };

    it('says what is set and that nothing was left out', () => {
      const { element } = start(config({ setupState: setup({ done: true, step: 5 }), types }), { path: '/setup/steps/done' });
      const text = stepText(element);
      expect(text).toContain('Cunning Plan is set up');
      expect(text).toContain('Nothing was left out');
      expect(text).toContain('1 calendar: Sam');
      expect(text).toContain('1 shown: School dates');
      expect(text).toContain('2 types: School, Sleep');
      expect(text).toContain('Calendar, beside the standard calendar');
      expect(byClass(content(element), 'ok').length).toBeGreaterThan(0);
      expect(all(content(element), (n) => n.tagName === 'button' && n.textContent === 'Change')).toHaveLength(4);
      expect(byClass(content(element), 'steps')[0].children.map((li) => li.className)).toEqual(['done', 'done', 'done', 'done']);
      expect(all(content(element), (n) => String(n.className).includes('small') && n.textContent.startsWith('Step '))).toHaveLength(0);
    });

    it('uses the whole width, with the two buttons inside the box', () => {
      const { element } = start(config({ setupState: setup({ done: true, step: 5 }), types }), { path: '/setup/steps/done' });
      const nodes = content(element).children;
      expect(nodes.slice(-2).map((n) => n.className)).toEqual(['status wide ok', 'box wide']);
      const box = nodes.at(-1);
      expect(box.children.at(-1).className).toBe('actions');
      expect(box.children.at(-1).children.map((n) => n.attributes['data-focus'])).toEqual(['enter-first', 'go-today']);
    });

    it('marks left out steps, offers to catch up and leads on', () => {
      const cfg = config({ setupState: setup({ done: true, step: 5, left_out: [2, 3] }), types, settings: { replace_calendar: true, sidebar_title: 'Plan' } });
      const { element } = start(cfg, { path: '/setup/steps/done' });
      const text = stepText(element);
      expect(text).toContain('2 steps were left out');
      expect(text).toContain('Plan, replaces the standard calendar');
      expect(byClass(content(element), 'unknown')).toHaveLength(2);
      const catchUp = all(content(element), (n) => n.tagName === 'button' && n.textContent === 'Catch up');
      expect(catchUp).toHaveLength(2);
      catchUp[0].fire('click');
      expect(element.onNavigate).toHaveBeenLastCalledWith('steps/2');
      press(element, 'enter-first').fire('click');
      expect(element.onNewEvent).toHaveBeenCalled();
      press(element, 'go-today').fire('click');
      expect(element.onSelectTab).toHaveBeenCalledWith('today');
      const one = start(config({ setupState: setup({ done: true, step: 5, left_out: [4] }) }), { path: '/setup/steps/done' });
      expect(stepText(one.element)).toContain('One step was left out');
      expect(byClass(content(one.element), 'steps')[0].children.map((li) => li.className)).toEqual(['done', 'done', 'done', 'left-out']);
    });
  });
});

describe('the first page', () => {
  const model = (settings, user) => firstModel({ config: config({ settings }), hass: hass({ user }) });

  it('offers both ways to an administrator', () => {
    const handlers = { steps: vi.fn(), myself: vi.fn() };
    const out = renderFirst(doc, model({}, { is_admin: true }), handlers, '/icon.svg');
    expect(out.className).toBe('box wide empty');
    expect(all(out, (n) => n.tagName === 'img')[0].attributes.src).toBe('/icon.svg');
    expect(all(out, (n) => n.tagName === 'h2')[0].textContent).toBe('No calendar yet');
    expect(out.textContent).toContain('Four steps. You can stop at any time and go on later.');
    const buttons = all(out, (n) => n.tagName === 'button');
    expect(buttons.map((b) => [b.textContent, b.className])).toEqual([
      ['Step by step', 'button main'],
      ['Do it myself', 'button'],
    ]);
    buttons[0].fire('click');
    buttons[1].fire('click');
    expect(handlers.steps).toHaveBeenCalled();
    expect(handlers.myself).toHaveBeenCalled();
  });

  it('offers only "Do it myself", without the line about steps, to who may change settings', () => {
    const out = renderFirst(doc, model({ can_edit: true }, { is_admin: false }), {});
    expect(all(out, (n) => n.tagName === 'button').map((b) => b.textContent)).toEqual(['Do it myself']);
    expect(out.textContent).not.toContain('Four steps');
  });

  it('only says that an administrator sets this up to the others', () => {
    const out = renderFirst(doc, model({ can_edit: false }, { is_admin: false }), {});
    expect(all(out, (n) => n.tagName === 'button')).toHaveLength(0);
    expect(all(out, (n) => n.tagName === 'p')[0].textContent).toBe('An administrator sets this up.');
  });

  it('is in German too, and leads to the saved step', () => {
    const german = firstModel({ config: config({ setupState: setup({ step: 3 }) }), hass: hass({ language: 'de', locale: { language: 'de' } }) });
    expect(german).toMatchObject({ title: 'Noch kein Kalender', steps: 'Schritt für Schritt', myself: 'Selber einrichten', target: '3' });
  });
});

describe('layout of Setup (issue #213)', () => {
  it('styles the rows and the title of a step', () => {
    expect(SETTINGS_STYLE).toContain('.row.setting > .text { flex: 1 1 0; }');
    expect(SETTINGS_STYLE).toContain('.row.setting:has(.select, .choice) > .text { flex: 1 1 16em; }');
    expect(STEPS_STYLE).toContain('h2[data-focus="title"]:focus { outline: none; }');
  });
});
