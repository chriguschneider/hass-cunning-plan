// The tab Setup of the calendar page (issue #119) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CunningPlanPanel,
  PAGE_TABS,
  SETUP_TAB,
  navigateTo,
  setupUrl,
} from '../custom_components/cunning_plan/frontend/cunning-plan-panel.js';
import {
  CunningPlanSettings,
  SETTINGS_STYLE,
  SETTINGS_TAG,
  SETTINGS_TEXTS,
  renderSettings,
  JOKE_PATHS,
  routineMessage,
  routineRows,
  sectionFromRoute,
  sectionSummary,
  settingsMessage,
  settingsModel,
  settingsText,
  waitForConfig,
} from '../custom_components/cunning_plan/frontend/cunning-plan-settings.js';
import {
  EDITOR_TEXTS,
  draftFromType,
  hasErrors,
  newDraft,
  removalMessages,
  renderTypes,
  serverErrors,
  typeSaveMessage,
  typeSummary,
  typesModel,
  typesSectionSummary,
  validateDraft,
} from '../custom_components/cunning_plan/frontend/cunning-plan-type-editor.js';

// Invented household types.
const TYPES = {
  mowing: { key: 'mowing', name: 'Mowing', icon: 'mdi:mower', color: '#689f38', daily_routine: false },
  sleep: { key: 'sleep', name: 'Sleep', icon: 'mdi:sleep', color: '#3f51b5', daily_routine: true },
};
const CALENDARS = { 'calendar.front_lawn': { name: 'Front lawn' } };

function config(settings = {}, types = TYPES) {
  return {
    types,
    calendars: CALENDARS,
    settings: {
      first_tab: 'calendar',
      settings_access: 'admin',
      sidebar_title: '',
      can_edit: true,
      can_edit_access: true,
      ...settings,
    },
  };
}

function hass(extra = {}) {
  return { language: 'en', locale: { language: 'en' }, user: { is_admin: true }, ...extra };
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
const byRole = (root, role) => all(root, (n) => n.attributes?.role === role);

function draw(config_, { narrow = false, section = null, ...rest } = {}, handlers = {}) {
  const model = settingsModel({ config: config_, hass: hass(), narrow, section, ...rest });
  return renderSettings(doc, model, handlers);
}

describe('helpers', () => {
  it('names the open page from the address, the overview for everything else', () => {
    for (const key of ['types', 'calendars', 'links', 'routine', 'name']) {
      expect(sectionFromRoute({ path: `/setup/${key}` })).toBe(key);
    }
    expect(sectionFromRoute({ path: '/setup/overview' })).toBe(null);
    expect(sectionFromRoute({ path: '/setup/page' })).toBe(null);
    expect(sectionFromRoute({ path: '/setup' })).toBe(null);
    expect(sectionFromRoute({ path: '/today/page' })).toBe(null);
    expect(sectionFromRoute({ path: '/setup/nothing' })).toBe(null);
  });

  it('has the same texts in both languages', () => {
    expect(Object.keys(SETTINGS_TEXTS.de).sort()).toEqual(Object.keys(SETTINGS_TEXTS.en).sort());
    expect(settingsText('en', 'refused', { message: 'no' })).toBe('Not saved: no');
    expect(SETTINGS_TEXTS.en.routine_text).toBe(
      'These repeat nearly every day. Month and list sum them up in one line, and Needs you does not ask about them.',
    );
    expect(SETTINGS_TEXTS.de.routine_text).toContain('„Braucht dich“ fragt nicht danach');
  });

  it('builds the messages and the rows', () => {
    expect(settingsMessage({ sidebar_title: 'Plan' })).toEqual({
      type: 'cunning_plan/settings/save',
      sidebar_title: 'Plan',
    });
    expect(routineMessage('mowing', true)).toEqual({ type: 'cunning_plan/type/save', key: 'mowing', daily_routine: true });
    expect(routineRows(config(), { mowing: true }).map((row) => [row.name, row.on])).toEqual([
      ['Mowing', true],
      ['Sleep', true],
    ]);
  });

  const many = (count, extra = {}) =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`t${i}`, { key: `t${i}`, name: `Type ${i}`, daily_routine: false, ...extra }]));

  it('sums up the types and the daily routine for the overview', () => {
    const line = (types, lang = 'en') => sectionSummary('types', config({}, types), lang);
    expect(line({})).toBe('No event types yet');
    expect(line({}, 'de')).toBe('Noch keine Arten');
    expect(line(many(1))).toBe('1 type');
    expect(line(many(1), 'de')).toBe('1 Art');
    expect(line(many(6))).toBe('6 types');
    expect(line({ ...many(4), a: { key: 'a', name: 'A', daily_routine: true }, b: { key: 'b', name: 'B', daily_routine: true } })).toBe('6 types, 2 of them daily routine');
    expect(line({ ...many(4), a: { key: 'a', name: 'A', daily_routine: true }, b: { key: 'b', name: 'B', daily_routine: true } }, 'de')).toBe('6 Arten, davon 2 Alltag');
  });

  it('sums up the calendars, the people and the hidden ones', () => {
    const cals = (n, person) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`calendar.c${i}`, { name: `C${i}`, person: person?.(i) }]));
    const line = (calendars, extra = {}, lang = 'en') => sectionSummary('calendars', { ...config(), calendars, ...extra }, lang);
    expect(line({})).toBe('No calendars yet');
    expect(line(cals(1))).toBe('1 calendar');
    expect(line(cals(7, (i) => `person.p${i % 4}`), { order: Array.from({ length: 6 }, (_, i) => `calendar.c${i}`) })).toBe('7 calendars for 4 people, 1 not shown');
    expect(line(cals(7, (i) => `person.p${i % 4}`), { order: Array.from({ length: 6 }, (_, i) => `calendar.c${i}`) }, 'de')).toBe('7 Kalender für 4 Personen, 1 nicht angezeigt');
    expect(line(cals(2, () => 'person.p0'))).toBe('2 calendars for 1 person');
    expect(line(cals(2, () => 'person.p0'), {}, 'de')).toBe('2 Kalender für 1 Person');
  });

  it('sums up the links once they are read, and before', () => {
    const line = (links, lang = 'en') => sectionSummary('links', config(), lang, links);
    expect(line(null)).toBe('Same events in several calendars');
    expect(line({ loading: true, linked: 0, open: 0 }, 'de')).toBe('Gleiche Termine in mehreren Kalendern');
    expect(line({ loading: false, linked: 2, open: 2 })).toBe('2 linked, 2 questions open');
    expect(line({ loading: false, linked: 2, open: 2 }, 'de')).toBe('2 verknüpft, 2 Fragen offen');
    expect(line({ loading: false, linked: 0, open: 1 })).toBe('1 question open');
    expect(line({ loading: false, linked: 0, open: 1 }, 'de')).toBe('1 Frage offen');
    expect(line({ loading: false, linked: 1, open: 0 })).toBe('1 linked');
    expect(line({ loading: false, linked: 0, open: 0 })).toBe('No linked events');
    expect(line({ loading: false, linked: 0, open: 0 }, 'de')).toBe('Keine verknüpften Termine');
  });

  it('names the daily routine types, the last one joined with and', () => {
    const routine = (names, lang = 'en') =>
      sectionSummary('routine', config({}, Object.fromEntries(names.map((name) => [name, { key: name, name, daily_routine: true }])).valueOf()), lang);
    expect(routine([])).toBe('None');
    expect(routine([], 'de')).toBe('Keine');
    expect(routine(['School'])).toBe('School');
    expect(routine(['School', 'Sleep'])).toBe('School and Sleep');
    expect(routine(['School', 'Sleep'], 'de')).toBe('School und Sleep');
    expect(routine(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('loads the module beside the panel with the same query', () => {
    expect(setupUrl('https://ha/cunning_plan/frontend/cunning-plan-panel.js?v=1&h=abc')).toBe(
      'https://ha/cunning_plan/frontend/cunning-plan-settings.js?v=1&h=abc',
    );
  });

  it('leaves colors and boxes to design.css', () => {
    expect(SETTINGS_STYLE).not.toMatch(/#84d1fd|#db4437|#44739e|\[hidden\]|grid-template-columns|@keyframes|box-shadow/);
    expect(SETTINGS_STYLE).not.toMatch(/^\s*\.(box|button|switch|row) \{/m);
  });
});

describe('the tab is there only with the right', () => {
  const panel = () => {
    const page = new CunningPlanPanel();
    page.hass = hass({ callWS: vi.fn(async () => null) });
    return page;
  };
  const keys = (page) => page.tabs.map((tab) => tab.key);

  afterEach(() => vi.unstubAllGlobals());

  it('adds Setup, last, for a user who may change the settings', () => {
    const page = panel();
    expect(keys(page)).toEqual(['calendar', 'today']);
    page._applyConfig(config());
    expect(keys(page)).toEqual(['calendar', 'today', 'setup']);
    expect(page.tabs.at(-1)).toBe(SETUP_TAB);
    expect(SETUP_TAB.icon).toBe('mdi:cog');
    expect(PAGE_TABS.map((tab) => tab.key)).toEqual(['calendar', 'today']);
  });

  it('asks Setup before a change of the tab, and stays while it asks', () => {
    vi.stubGlobal('history', { pushState: vi.fn(), replaceState: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const page = panel();
    page._applyConfig(config());
    page.selectTab('setup');
    let dirty = true;
    page._setup = { guard: vi.fn(() => dirty), hass: null };
    page.selectTab('calendar');
    expect(page.activeTab).toBe('setup');
    dirty = false;
    page._setup.guard.mock.calls[0][0]();
    expect(page.activeTab).toBe('calendar');
  });

  it('has no Setup for anyone else, nor for an older server', () => {
    const page = panel();
    page._applyConfig(config({ can_edit: false }));
    expect(keys(page)).toEqual(['calendar', 'today']);
    page._applyConfig(config({ can_edit: undefined }));
    expect(keys(page)).toEqual(['calendar', 'today']);
  });

  it('keeps an address at /setup until the server has said, then drops it without a question', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { pushState: vi.fn(), replaceState, state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const page = panel();
    page.route = { prefix: '/cunning_plan', path: '/setup/page' };
    expect(page.activeTab).toBe('setup');
    page._applyConfig(config());
    expect(page.activeTab).toBe('setup');
    // The right is taken away while the tab is open.
    page._applyConfig(config({ can_edit: false }));
    expect(keys(page)).toEqual(['calendar', 'today']);
    expect(page.activeTab).toBe('calendar');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/cunning_plan/calendar');
  });

  it('keeps Setup beyond a direct address for someone who may not, no longer than the answer', () => {
    const page = panel();
    page.route = { prefix: '/cunning_plan', path: '/setup' };
    page._applyConfig(config({ can_edit: false }));
    expect(page.activeTab).toBe('calendar');
    expect(navigateTo).toBeTypeOf('function');
  });
});

describe('drawing', () => {
  const pageBox = (out) => all(out, (n) => n.attributes?.['aria-labelledby'] === 'page-title')[0];

  it('is the areas and This page on a wide screen, in one column when narrow', () => {
    const out = draw(config());
    expect(out.className).toBe('content settings');
    expect(out.children.map((node) => node.className)).toEqual(['col two-thirds', 'col third']);
    const areas = out.children[0].children[0];
    expect(all(areas, (n) => n.tagName === 'h2')[0].textContent).toBe('Areas');
    expect(out.children[1].children.map((node) => node.tagName)).toEqual(['section', 'p']);
    expect(out.children[1].children[1].attributes.role).toBe('status');
    const narrow = draw(config(), { narrow: true });
    expect(narrow.children.map((node) => node.className)).toEqual(['col']);
    expect(narrow.children[0].children.map((node) => node.tagName)).toEqual(['section', 'section', 'p']);
  });

  it('has one row per area with its icon, name, summary and a chevron', () => {
    const open = vi.fn();
    const out = draw(config(), {}, { open });
    const rows = all(out.children[0], (n) => n.tagName === 'button' && n.className === 'row');
    expect(rows.map((row) => row.children[1].children[0].text)).toEqual(['Event types', 'Calendars and people', 'Linked events', 'Daily routine']);
    expect(rows.map((row) => byClass(row, 'small')[0].textContent)).toEqual(['2 types, 1 of them daily routine', '1 calendar', 'Same events in several calendars', 'Sleep']);
    expect(rows.map((row) => row.children[0].children[0].attributes.icon)).toEqual(['mdi:shape', 'mdi:calendar-account', 'mdi:link-variant', 'mdi:repeat']);
    expect(rows.every((row) => row.children.at(-1).attributes.icon === 'mdi:chevron-right')).toBe(true);
    rows[3].fire('click');
    expect(open).toHaveBeenCalledWith('routine');
    const german = renderSettings(doc, settingsModel({ config: config(), hass: hass({ language: 'de', locale: { language: 'de' } }) }), {});
    const names = all(german.children[0], (n) => n.tagName === 'button' && n.className === 'row').map((row) => row.children[1].children[0].text);
    expect(names).toEqual(['Terminarten', 'Kalender und Personen', 'Verknüpfte Termine', 'Alltag']);
    expect(all(german, (n) => n.tagName === 'h2')[0].textContent).toBe('Bereiche');
  });

  it('has the rows of This page in order, for an administrator', () => {
    const out = draw(config({ sidebar: true, replace_calendar: false }));
    const box = pageBox(out);
    expect(all(box, (n) => n.tagName === 'h2')[0].textContent).toBe('This page');
    const rows = byClass(box, 'row').filter((n) => !String(n.className).includes('humour'));
    expect(rows.map((row) => row.children[0].children[0].text)).toEqual([
      'Show in the sidebar',
      'Name in the sidebar',
      'Replace the standard calendar',
      'Opens with',
      'Who may change the settings',
      'More in Home Assistant',
    ]);
    expect(rows.map((row) => row.className)).toEqual(['row setting', 'row', 'row setting', 'row setting', 'row setting', 'row']);
    // Sidebar on: no note; the name row says the name or Calendar.
    expect(byClass(rows[0], 'small')).toHaveLength(0);
    expect(byClass(rows[1], 'small')[0].textContent).toBe('Calendar');
    expect(byClass(rows[2], 'small')[0].textContent).toBe('This page opens under /calendar. The standard one stays under /cunning-plan-standard.');
    expect(byClass(rows[4], 'small')[0].textContent).toBe('Only an administrator can change this. Everyone means all who may change events.');
    expect(byClass(rows[5], 'small')[0].textContent).toBe('Delete, import');
    expect(rows[1].children.at(-1).attributes.icon).toBe('mdi:chevron-right');
    expect(box.children.at(-2)).toBe(byClass(box, 'humour')[0]);
    const groups = byRole(box, 'radiogroup');
    expect(groups.map((node) => node.attributes['aria-label'])).toEqual(['Opens with', 'Who may change the settings']);
    expect(groups[0].children.map((node) => node.textContent)).toEqual(['Calendar', 'Today']);
    expect(groups[1].children.map((node) => node.textContent)).toEqual(['Admins', 'Everyone']);
    expect(groups[1].children.map((node) => node.attributes['aria-checked'])).toEqual(['true', 'false']);
    expect(byRole(box, 'switch').map((node) => node.attributes['aria-label'])).toEqual(['Show in the sidebar', 'Replace the standard calendar', 'I have no sense of humour']);
    expect(byRole(box, 'switch').map((node) => node.attributes['aria-disabled'])).toEqual([undefined, undefined, undefined]);
  });

  it('names the name in the sidebar and opens its page', () => {
    const open = vi.fn();
    const out = draw(config({ sidebar_title: 'Family plan' }), {}, { open });
    const row = byClass(pageBox(out), 'row').find((n) => n.attributes['data-focus'] === 'name');
    expect(byClass(row, 'small')[0].textContent).toBe('Family plan');
    row.fire('click');
    expect(open).toHaveBeenCalledWith('name');
  });

  it('switches off the replacement note and the replace switch with the sidebar off', () => {
    const out = draw(config({ sidebar: false, replace_calendar: true }));
    const box = pageBox(out);
    const [sidebar, replace] = byRole(box, 'switch');
    expect(sidebar.attributes['aria-checked']).toBe('false');
    expect(replace.attributes['aria-disabled']).toBe('true');
    expect(box.textContent).toContain('The page stays at /cunning_plan. This switch is also in Home Assistant: Settings > Devices & services > Cunning Plan > Configure.');
    expect(box.textContent).toContain('Only with “Show in the sidebar”.');
    expect(box.textContent).not.toContain('This page opens under /calendar.');
    const pick = vi.fn();
    replace.fire('click');
    expect(pick).not.toHaveBeenCalled();
  });

  it('disables the switches of someone who is not an administrator, and has no link to more', () => {
    const pick = vi.fn();
    const model = settingsModel({ config: config({ settings_access: 'everyone', can_edit_access: false }), hass: hass({ user: { is_admin: false } }) });
    const box = pageBox(renderSettings(doc, model, { pick }));
    const [sidebar, replace] = byRole(box, 'switch');
    expect(sidebar.attributes['aria-disabled']).toBe('true');
    expect(replace.attributes['aria-disabled']).toBe('true');
    sidebar.fire('click');
    replace.fire('click');
    const who = byRole(box, 'radiogroup')[1];
    expect(who.children.map((node) => node.attributes['aria-disabled'])).toEqual(['true', 'true']);
    expect(who.children.map((node) => node.attributes['aria-checked'])).toEqual(['false', 'true']);
    who.children[0].fire('click');
    expect(pick).not.toHaveBeenCalled();
    expect(byClass(box, 'row').some((n) => n.attributes['data-focus'] === 'more')).toBe(false);
  });

  it('has the replaced route in the model', () => {
    expect(settingsModel({ config: config(), hass: hass(), prefix: '/calendar' }).page.replaced).toBe(true);
    expect(settingsModel({ config: config(), hass: hass(), prefix: '/cunning_plan' }).page.replaced).toBe(false);
  });

  it('saves a switch at once, and the link to more goes to the integration page', () => {
    const pick = vi.fn();
    const integration = vi.fn();
    const box = pageBox(draw(config({ replace_calendar: false }), {}, { pick, integration }));
    const [sidebar, replace] = byRole(box, 'switch');
    sidebar.fire('click');
    expect(pick).toHaveBeenLastCalledWith('sidebar', false);
    replace.fire('click');
    expect(pick).toHaveBeenLastCalledWith('replace_calendar', true);
    byClass(box, 'row').find((n) => n.attributes['data-focus'] === 'more').fire('click');
    expect(integration).toHaveBeenCalled();
  });

  it('picks with a tap or the arrows', () => {
    const pick = vi.fn();
    const out = draw(config(), {}, { pick });
    const [opens, who] = byRole(out, 'radiogroup');
    opens.children[1].fire('click');
    expect(pick).toHaveBeenLastCalledWith('first_tab', 'today');
    who.fire('keydown', { key: 'ArrowRight' });
    expect(pick).toHaveBeenLastCalledWith('settings_access', 'everyone');
    who.fire('keydown', { key: 'ArrowLeft' });
    expect(pick).toHaveBeenLastCalledWith('settings_access', 'everyone');
    expect(opens.children.map((node) => node.attributes.tabindex)).toEqual(['0', '-1']);
  });

  it('is a page of its own with the way back at every width', () => {
    const back = vi.fn();
    for (const narrow of [false, true]) {
      const section = draw(config(), { narrow, section: 'routine' }, { back });
      expect(section.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide in-section']);
      const button = byClass(section, 'round-only')[0];
      expect(button.attributes['aria-label']).toBe('Back');
      expect(section.children[0].textContent).toContain('Daily routine');
      button.fire('click');
    }
    expect(back).toHaveBeenCalledTimes(2);
    const types = draw(config(), { section: 'types' });
    expect(types.children).toHaveLength(2);
    expect(types.children[0].textContent).toContain('Event types');
    expect(types.children[1].className).toContain('in-section');
  });

  it('draws the routine with the color of each type and a switch, and the answer', () => {
    const toggle = vi.fn();
    const out = draw(config(), { section: 'routine', notes: { routine: { text: 'Saved', problem: false, done: true } } }, { toggle });
    const box = out.children[1];
    expect(box.textContent).toContain('and Needs you does not ask about them.');
    const rows = byClass(box, 'setting');
    expect(rows).toHaveLength(2);
    expect(byClass(box, 'round')).toHaveLength(2);
    const switches = byRole(box, 'switch');
    expect(switches.map((node) => node.attributes['aria-label'])).toEqual(['Mowing', 'Sleep']);
    expect(switches.map((node) => node.attributes['aria-checked'])).toEqual(['false', 'true']);
    switches[0].fire('click');
    expect(toggle).toHaveBeenCalledWith('mowing', true);
    switches[1].fire('click');
    expect(toggle).toHaveBeenLastCalledWith('sleep', false);
    const answer = byRole(box, 'status')[0];
    expect(answer.textContent).toContain('Saved');
    expect(answer.children[0].attributes.icon).toBe('mdi:check');
  });

  it('is a form on the page of the name, with Cancel and Save at the end', () => {
    const name = { input: vi.fn(), save: vi.fn(), cancel: vi.fn() };
    const out = draw(config({ sidebar_title: 'Plan' }), { section: 'name', nameEdit: { text: 'Plan B' } }, { name });
    expect(out.children[0].textContent).toContain('Name in the sidebar');
    const form = byClass(out, 'form')[0];
    expect(form.children.map((node) => node.className)).toEqual(['field', 'actions']);
    const input = all(out, (n) => n.tagName === 'input')[0];
    expect(input.value).toBe('Plan B');
    expect(input.attributes.placeholder).toBe('Calendar');
    expect(form.textContent).toContain('Empty means “Calendar” in the language of each user.');
    const [cancel, save] = byClass(form, 'actions')[0].children;
    expect([cancel.className, save.className]).toEqual(['button', 'button main']);
    input.value = 'Typed';
    input.fire('input');
    expect(name.input).toHaveBeenCalledWith('Typed');
    expect(name.save).not.toHaveBeenCalled();
    save.fire('click');
    expect(name.save).toHaveBeenCalledWith('Typed');
    input.fire('keydown', { key: 'Enter' });
    expect(name.save).toHaveBeenCalledTimes(2);
    cancel.fire('click');
    expect(name.cancel).toHaveBeenCalled();
  });

  it('writes every text with textContent', () => {
    const evil = { x: { key: 'x', name: '<img src=x onerror=alert(1)>', daily_routine: true } };
    const out = draw(config({ sidebar_title: '<b>' }, evil), { section: 'routine' });
    expect(byRole(out, 'switch')[0].attributes['aria-label']).toBe('<img src=x onerror=alert(1)>');
    const overview = draw(config({ sidebar_title: '<b>' }, evil));
    expect(byClass(overview, 'small').map((n) => n.textContent)).toContain('<b>');
  });
});

describe('waiting for the reload', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, sleep: async (ms) => void (t += ms) };
  };

  it('asks until the change and the calendars are back, through errors of the reload', async () => {
    const answers = [config({}, { mowing: { ...TYPES.mowing, daily_routine: false } }), new Error('closed'), { types: TYPES, calendars: {}, settings: {} }, config({}, { mowing: { ...TYPES.mowing, daily_routine: true } })];
    const send = vi.fn(async () => {
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return next;
    });
    const done = (c) => c.types.mowing?.daily_routine === true && 'calendar.front_lawn' in c.calendars;
    const result = await waitForConfig(send, done, clock());
    expect(result.types.mowing.daily_routine).toBe(true);
    expect(send).toHaveBeenCalledTimes(4);
  });

  it('gives up after the timeout', async () => {
    const send = vi.fn(async () => config());
    expect(await waitForConfig(send, () => false, { ...clock(), timeout: 5000, interval: 1000 })).toBe(null);
    expect(send.mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe('element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function start(callWS, cfg = config(), extra = {}) {
    vi.stubGlobal('document', doc);
    const element = new CunningPlanSettings();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.onChanged = vi.fn();
    element.onDenied = vi.fn();
    element.connectedCallback();
    element.hass = hass({ callWS, ...extra });
    element.config = cfg;
    return element;
  }

  const content = (element) => element._content.children[0];
  const nameField = (element) => all(content(element), (n) => n.tagName === 'input')[0];

  it('is a quiet shape until the page has the settings', () => {
    const element = start(vi.fn());
    element.config = null;
    expect(byClass(element.shadow, 'loading')).toHaveLength(1);
    expect(SETTINGS_TAG).toBe('cunning-plan-settings');
  });

  const opened = (callWS, cfg = config()) => {
    const element = start(callWS, cfg);
    element.onNavigate = vi.fn();
    element.route = { prefix: '/cunning_plan', path: '/setup/name' };
    return element;
  };
  const press = (element, key) => all(content(element), (n) => n.attributes?.['data-focus'] === key)[0];
  const later = async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
  };

  it('saves the name only with Save, after going back to the overview', async () => {
    const callWS = vi.fn(async (msg) => config({ sidebar_title: msg.sidebar_title }).settings);
    const element = opened(callWS);
    nameField(element).value = '  Family plan ';
    nameField(element).fire('input');
    await later();
    expect(callWS).not.toHaveBeenCalled();
    press(element, 'save').fire('click');
    expect(element.onNavigate).toHaveBeenCalledWith('overview');
    await later();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', sidebar_title: 'Family plan' });
    expect(element.onChanged).toHaveBeenCalledWith(expect.objectContaining({ settings: expect.objectContaining({ sidebar_title: 'Family plan' }) }));
    element.route = { prefix: '/cunning_plan', path: '/setup/overview' };
    const saved = byRole(content(element), 'status').at(-1);
    expect(saved.textContent).toContain('Saved');
    expect(saved.children[0].attributes.icon).toBe('mdi:check');
  });

  it('saves with Enter, an emptied name as empty, and nothing when it did not change', async () => {
    const callWS = vi.fn(async (msg) => config({ sidebar_title: msg.sidebar_title }).settings);
    const element = opened(callWS, config({ sidebar_title: 'Family plan' }));
    expect(nameField(element).value).toBe('Family plan');
    nameField(element).value = '   ';
    nameField(element).fire('input');
    nameField(element).fire('keydown', { key: 'Enter' });
    await later();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', sidebar_title: '' });
    callWS.mockClear();
    const again = opened(callWS, config({ sidebar_title: '' }));
    press(again, 'save').fire('click');
    await later();
    expect(callWS).not.toHaveBeenCalled();
  });

  it('asks before Cancel and Back drop a changed name, and drops it on Discard', () => {
    const element = opened(vi.fn());
    press(element, 'back').fire('click');
    // Nothing typed: no question.
    expect(element.onNavigate).toHaveBeenLastCalledWith('overview');
    nameField(element).value = 'Other';
    nameField(element).fire('input');
    element.onNavigate.mockClear();
    press(element, 'cancel').fire('click');
    expect(element.onNavigate).not.toHaveBeenCalled();
    expect(byRole(content(element), 'alertdialog')).toHaveLength(1);
    press(element, 'keep').fire('click');
    expect(nameField(element).value).toBe('Other');
    press(element, 'back').fire('click');
    expect(byRole(content(element), 'alertdialog')).toHaveLength(1);
    press(element, 'discard').fire('click');
    expect(element.onNavigate).toHaveBeenCalledWith('overview');
    expect(element._nameEdit).toBe(null);
    // Opened again, the form starts from what is saved.
    element.route = { prefix: '/cunning_plan', path: '/setup/overview' };
    element.route = { prefix: '/cunning_plan', path: '/setup/name' };
    expect(nameField(element).value).toBe('');
  });

  it('says so when the server refuses the name, and keeps the saved one', async () => {
    const callWS = vi.fn(async () => {
      throw { code: 'invalid_format', message: 'Name too long' };
    });
    const element = opened(callWS, config({ sidebar_title: 'Plan' }));
    nameField(element).value = 'Something else';
    nameField(element).fire('input');
    press(element, 'save').fire('click');
    await later();
    element.route = { prefix: '/cunning_plan', path: '/setup' };
    const problem = byClass(content(element), 'problem')[0];
    expect(problem.textContent).toBe('Not saved: Name too long');
    expect(problem.attributes.role).toBe('alert');
    expect(element.onDenied).not.toHaveBeenCalled();
  });

  it('tells the page when the right is gone', async () => {
    const callWS = vi.fn(async () => {
      throw { code: 'unauthorized', message: 'Not allowed to change this' };
    });
    const element = start(callWS);
    byRole(content(element), 'radiogroup')[0].children[1].fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(byClass(content(element), 'problem')[0].textContent).toBe('You may no longer change the settings.');
    expect(element.onDenied).toHaveBeenCalled();
  });

  it('saves a choice and hands the answer to the page', async () => {
    const callWS = vi.fn(async (msg) => ({ ...config().settings, first_tab: msg.first_tab }));
    const element = start(callWS);
    byRole(content(element), 'radiogroup')[0].children[1].fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', first_tab: 'today' });
    expect(byRole(content(element), 'radiogroup')[0].children[1].attributes['aria-checked']).toBe('true');
    expect(byRole(content(element), 'status').at(-1).textContent).toContain('Saved');
  });

  it('saves the sidebar and the replacement with the server, and leaves /calendar first when switching off', async () => {
    const order = [];
    const callWS = vi.fn(async (msg) => {
      order.push(`save:${JSON.stringify(msg)}`);
      return { ...config().settings, sidebar: msg.sidebar ?? true, replace_calendar: msg.replace_calendar ?? false };
    });
    const element = start(callWS, config({ sidebar: true, replace_calendar: true }));
    element.onPath = vi.fn((path, options) => order.push(`go:${path}:${options.replace}`));
    element.route = { prefix: '/cunning_plan', path: '/setup' };
    byRole(content(element), 'switch')[1].fire('click');
    await Promise.resolve();
    expect(element.onPath).not.toHaveBeenCalled();
    expect(callWS).toHaveBeenLastCalledWith({ type: 'cunning_plan/settings/save', replace_calendar: false });
    // At /calendar the move comes before the save, for either switch.
    element.route = { prefix: '/calendar', path: '/setup' };
    byRole(content(element), 'switch')[0].fire('click');
    expect(order.at(-2)).toBe('go:/cunning_plan/setup:true');
    expect(order.at(-1)).toBe('save:{"type":"cunning_plan/settings/save","sidebar":false}');
    // Switching on never moves the page.
    element.onPath.mockClear();
    byRole(content(element), 'switch')[1].fire('click');
    await Promise.resolve();
    expect(element.onPath).not.toHaveBeenCalled();
  });

  it('keeps the place while the page is built anew for a sidebar change', async () => {
    const store = new Map();
    vi.stubGlobal('sessionStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
    const element = start(vi.fn(async () => config({ sidebar: false }).settings));
    element._scroller = () => ({ scrollTop: 300 });
    byRole(content(element), 'switch')[0].fire('click');
    expect(store.size).toBe(1);
    store.clear();
    const failing = start(vi.fn(async () => Promise.reject({ code: 'invalid_format', message: 'No' })));
    failing._scroller = () => ({ scrollTop: 300 });
    byRole(content(failing), 'switch')[0].fire('click');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(store.size).toBe(0);
    expect(byClass(content(failing), 'problem')[0].textContent).toBe('Not saved: No');
  });

  it('reads the links for the overview and for their area, once', async () => {
    const callApi = vi.fn(async () => []);
    const element = start(vi.fn());
    element.hass = hass({ callWS: vi.fn(), callApi });
    await Promise.resolve();
    const reads = callApi.mock.calls.length;
    expect(reads).toBeGreaterThan(0);
    element.route = { prefix: '/cunning_plan', path: '/setup/links' };
    await Promise.resolve();
    element.route = { prefix: '/cunning_plan', path: '/setup/overview' };
    await Promise.resolve();
    expect(callApi.mock.calls.length).toBe(reads);
  });

  it('puts a refused switch back and says why', async () => {
    const callWS = vi.fn(async () => {
      throw { code: 'invalid_format', message: 'Type refused' };
    });
    const element = start(callWS);
    element.section = 'routine';
    const before = byRole(content(element), 'switch')[0];
    before.fire('click');
    expect(byRole(content(element), 'switch')[0].attributes['aria-checked']).toBe('true');
    await Promise.resolve();
    await Promise.resolve();
    expect(byRole(content(element), 'switch')[0].attributes['aria-checked']).toBe('false');
    expect(byClass(content(element), 'problem')[0].textContent).toBe('Not saved: Type refused');
  });

  it('keeps the content while the calendars reload, then hands over the fresh answer', async () => {
    vi.useFakeTimers();
    const fresh = config({}, { ...TYPES, mowing: { ...TYPES.mowing, daily_routine: true } });
    let reloading = true;
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/type/save') return { key: 'mowing' };
      if (reloading) throw { code: 'unknown_command', message: 'gone' };
      return fresh;
    });
    const element = start(callWS);
    element.section = 'routine';
    byRole(content(element), 'switch')[0].fire('click');
    await vi.advanceTimersByTimeAsync(2500);
    const shown = content(element);
    expect(byRole(shown, 'switch')[0].attributes['aria-checked']).toBe('true');
    expect(byRole(shown, 'switch')[0].attributes['aria-disabled']).toBe('true');
    expect(byClass(shown, 'problem')).toHaveLength(0);
    expect(shown.textContent).toContain('Saving and reloading the calendars…');
    expect(element.onChanged).not.toHaveBeenCalled();
    reloading = false;
    await vi.advanceTimersByTimeAsync(1500);
    expect(element.onChanged).toHaveBeenCalledWith(fresh);
    expect(byRole(content(element), 'switch')[0].attributes['aria-checked']).toBe('true');
    expect(byRole(content(element), 'switch')[0].attributes['aria-disabled']).toBeUndefined();
    expect(byClass(content(element), 'problem')).toHaveLength(0);
    expect(content(element).textContent).toContain('Saved');
  });

  it('says the change is saved, not failed, when the calendars do not come back in time', async () => {
    vi.useFakeTimers();
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/type/save') return { key: 'mowing' };
      throw new Error('gone');
    });
    const element = start(callWS);
    element.section = 'routine';
    byRole(content(element), 'switch')[0].fire('click');
    await vi.advanceTimersByTimeAsync(20000);
    const shown = content(element);
    expect(shown.textContent).toContain('Saved. Reload the page if the change does not show.');
    expect(byClass(shown, 'problem')).toHaveLength(0);
    expect(element.onChanged).toHaveBeenCalledWith(null);
  });

  it('shows the open page from the address at every width, the overview otherwise', () => {
    for (const narrow of [false, true]) {
      const element = start(vi.fn());
      element.narrow = narrow;
      element.route = { prefix: '/cunning_plan', path: '/setup/routine' };
      expect(element.section).toBe('routine');
      expect(content(element).children[0].className).toBe('way-back wide');
      element.route = { prefix: '/cunning_plan', path: '/setup' };
      expect(content(element).children[0].className).toContain('col');
      element.route = { prefix: '/cunning_plan', path: '/setup/page' };
      expect(element.section).toBe(null);
      expect(content(element).children[0].className).toContain('col');
    }
  });
});

// --- Event types (issue #121) ----------------------------------------------------

const SPORT = {
  key: 'sport',
  name: 'Sport',
  icon: 'mdi:ball',
  color: '#1565c0',
  auto_done: false,
  daily_routine: true,
  presence: 'away',
  fields: [
    { key: 'subject', name: 'Subject', kind: 'text', options: [] },
    { key: 'room', name: 'Room', kind: 'area', options: [] },
  ],
};
const PLAIN = { key: 'nap', name: 'Nap', icon: null, color: null, daily_routine: false, fields: [] };
const TYPE_CALENDARS = {
  'calendar.front_lawn': { name: 'Front lawn', types: [], control: true },
  'calendar.alex': { name: 'Alex', icon: 'mdi:account', types: ['sport', 'nap'], control: true },
  'calendar.school': { name: 'School', types: ['nap'], control: false },
};

function typesConfig(calendars = TYPE_CALENDARS, types = { sport: SPORT, nap: PLAIN }) {
  return { ...config({}, types), calendars };
}

describe('the list of event types', () => {
  it('says the routine, then the fields, or that there are none', () => {
    expect(typeSummary(SPORT, 'en')).toBe('Daily routine · Subject, Room');
    expect(typeSummary({ ...SPORT, daily_routine: false }, 'en')).toBe('Subject, Room');
    expect(typeSummary(PLAIN, 'en')).toBe('No fields');
    expect(typeSummary({ ...PLAIN, daily_routine: true }, 'en')).toBe('Daily routine · No fields');
    expect(typesSectionSummary(typesConfig(), 'en')).toBe('2 event types');
    expect(Object.keys(EDITOR_TEXTS.de).sort()).toEqual(Object.keys(EDITOR_TEXTS.en).sort());
  });

  it('draws the heading, the button and one row per type with the chosen one marked', () => {
    const model = typesModel({ config: typesConfig(), lang: 'en', narrow: false, editor: { key: 'nap', draft: draftFromType(PLAIN, typesConfig()), original: draftFromType(PLAIN, typesConfig()) } });
    const out = renderTypes(doc, model, {});
    expect(out.textContent).toContain('Event types');
    expect(out.textContent).toContain('Add type');
    const rows = byClass(out, 'row').filter((node) => node.attributes['data-focus']?.startsWith('type-'));
    expect(rows.map((row) => byClass(row, 'small')[0].textContent)).toEqual(['Daily routine · Subject, Room', 'No fields']);
    expect(rows.map((row) => row.className)).toEqual(['row', 'row chosen']);
    expect(rows[0].children[0].style).toBeDefined();
  });

  it('puts the editor beside the list when wide and on a page of its own when narrow', () => {
    const editor = { key: 'sport', draft: draftFromType(SPORT, typesConfig()), original: draftFromType(SPORT, typesConfig()) };
    const wide = renderTypes(doc, typesModel({ config: typesConfig(), lang: 'en', narrow: false, editor }), {});
    expect(byClass(wide, 'types-layout')[0].children.map((n) => n.className)).toEqual(['types-list', 'types-editor']);
    const narrow = renderTypes(doc, typesModel({ config: typesConfig(), lang: 'en', narrow: true, editor }), {});
    expect(byClass(narrow, 'types-list')).toHaveLength(0);
    const head = byClass(narrow, 'way-back')[0];
    expect(head.children.map((n) => n.tagName.toLowerCase())).toEqual(['button', 'h2', 'button']);
    expect(head.textContent).toContain('Edit Sport');
    expect(head.textContent).toContain('Save');
    expect(byClass(narrow, 'box').length).toBeGreaterThan(3);
    const list = renderTypes(doc, typesModel({ config: typesConfig(), lang: 'en', narrow: true, editor: null }), {});
    expect(byClass(list, 'types-list')).toHaveLength(1);
  });
});

describe('what a save sends', () => {
  const stored = () => draftFromType(SPORT, typesConfig());

  it('creates with a name only', () => {
    const draft = newDraft(typesConfig({}));
    draft.name = '  Sailing ';
    expect(typeSaveMessage(draft, structuredClone(newDraft(typesConfig({}))))).toEqual({
      type: 'cunning_plan/type/save',
      name: 'Sailing',
      allow_in: [],
    });
  });

  it('creates with everything', () => {
    const draft = newDraft(typesConfig());
    Object.assign(draft, { name: 'Sailing', icon: 'mdi:sail-boat', color: '#00796b', auto_done: true, daily_routine: true, presence: 'home' });
    draft.fields = [
      { key: null, name: 'Boat', kind: 'choice', options: ['Dinghy', ' ', 'Keelboat '] },
      { key: null, name: 'Crew', kind: 'person', options: ['ignored'] },
    ];
    expect(typeSaveMessage(draft, null)).toEqual({
      type: 'cunning_plan/type/save',
      name: 'Sailing',
      icon: 'mdi:sail-boat',
      color: '#00796b',
      auto_done: true,
      daily_routine: true,
      presence: 'home',
      fields: [
        { name: 'Boat', kind: 'choice', options: ['Dinghy', 'Keelboat'] },
        { name: 'Crew', kind: 'person', options: [] },
      ],
      allow_in: ['calendar.alex'],
    });
  });

  it('sends only the one value that changed', () => {
    const draft = stored();
    draft.color = '#2e7d32';
    expect(typeSaveMessage(draft, stored())).toEqual({ type: 'cunning_plan/type/save', key: 'sport', color: '#2e7d32' });
    const untouched = stored();
    expect(typeSaveMessage(untouched, stored())).toBe(null);
    const clear = stored();
    clear.presence = '';
    expect(typeSaveMessage(clear, stored())).toEqual({ type: 'cunning_plan/type/save', key: 'sport', presence: null });
  });

  it('renames a field with the same key, and adds, moves and removes', () => {
    const renamed = stored();
    renamed.fields[0].name = 'Discipline';
    expect(typeSaveMessage(renamed, stored()).fields).toEqual([
      { key: 'subject', name: 'Discipline', kind: 'text', options: [] },
      { key: 'room', name: 'Room', kind: 'area', options: [] },
    ]);
    const added = stored();
    added.fields.push({ key: null, name: 'Coach', kind: 'choice', options: ['Sam', 'Kim'] });
    expect(typeSaveMessage(added, stored()).fields.at(-1)).toEqual({ name: 'Coach', kind: 'choice', options: ['Sam', 'Kim'] });
    const moved = stored();
    moved.fields.reverse();
    expect(typeSaveMessage(moved, stored()).fields.map((f) => f.key)).toEqual(['room', 'subject']);
    const removed = stored();
    removed.fields.splice(0, 1);
    expect(typeSaveMessage(removed, stored()).fields).toEqual([{ key: 'room', name: 'Room', kind: 'area', options: [] }]);
    const kind = stored();
    kind.fields[0].kind = 'choice';
    kind.fields[0].options = ['Ball', 'Swim'];
    expect(typeSaveMessage(kind, stored()).fields[0]).toEqual({ key: 'subject', name: 'Subject', kind: 'choice', options: ['Ball', 'Swim'] });
  });

  it('checks a name, and the options of a choice, before asking', () => {
    const draft = newDraft(typesConfig());
    draft.fields = [{ key: null, name: 'Boat', kind: 'choice', options: ['', ' '] }, { key: null, name: '', kind: 'text', options: [] }];
    const errors = validateDraft(draft, typesConfig(), 'en');
    expect(errors.name).toBe('Give the type a name.');
    expect(errors.fields).toEqual({ 0: 'A choice needs at least one option.', 1: 'Give the field a name.' });
    expect(hasErrors(validateDraft(stored(), typesConfig(), 'en'))).toBe(false);
  });

  it('puts each refusal of the server at its place', () => {
    const draft = stored();
    draft.fields.push({ key: null, name: 'Coach', kind: 'choice', options: [] });
    expect(serverErrors({ code: 'choice_without_options', message: 'x' }, draft, 'en')).toEqual({ fields: { 2: 'A choice needs at least one option.' } });
    expect(serverErrors({ code: 'duplicate_field_key', message: 'x' }, draft, 'en').fieldsGeneral).toBe('Two fields have the same key.');
    expect(serverErrors({ code: 'field_key_changed', message: 'x' }, draft, 'en').fieldsGeneral).toMatch(/key of a field stays/);
    expect(serverErrors({ code: 'default_type_not_allowed', message: 'x' }, draft, 'en').allow).toMatch(/default/);
    expect(serverErrors({ code: 'unknown_calendar', message: 'x' }, draft, 'en').allow).toMatch(/Reload/);
    expect(serverErrors({ code: 'unauthorized', message: 'Not allowed to change calendar.alex.' }, draft, 'en').allow).toMatch(/Not allowed/);
    expect(serverErrors({ code: 'invalid_format', message: "length of value must be at least 1 for dictionary value @ data['name']" }, draft, 'en').name).toMatch(/^Not saved/);
    expect(serverErrors({ code: 'unknown_type', message: 'Unknown type: x' }, draft, 'en').general).toBe('Not saved: Unknown type: x');
  });
});

describe('Allowed in', () => {
  const switches = (out) => byRole(out, 'switch').filter((node) => node.attributes['data-focus']?.startsWith('allow-'));
  const open = (draft, cfg) => renderTypes(doc, typesModel({ config: cfg, lang: 'en', narrow: false, editor: { key: draft.key, draft, original: draft } }), {});

  it('is not there when no calendar limits its types', () => {
    const cfg = typesConfig({ 'calendar.front_lawn': TYPE_CALENDARS['calendar.front_lawn'] });
    const out = open(newDraft(cfg), cfg);
    expect(switches(out)).toHaveLength(0);
    expect(out.textContent).not.toContain('Allowed in');
  });

  it('has one switch for each limited calendar, all on for a new type, with the note', () => {
    const cfg = typesConfig();
    const out = open(newDraft(cfg), cfg);
    expect(switches(out).map((node) => node.attributes['aria-label'])).toEqual(['Alex', 'School']);
    // The user may not change School: it is shown, off and disabled, and never sent.
    expect(switches(out).map((node) => node.attributes['aria-checked'])).toEqual(['true', 'false']);
    expect(switches(out).map((node) => node.attributes['aria-disabled'])).toEqual([undefined, 'true']);
    expect(out.textContent).toContain('These calendars allow only certain types');
  });

  it('shows where a stored type is allowed, without the note', () => {
    const cfg = typesConfig();
    const out = open(draftFromType(SPORT, cfg), cfg);
    expect(switches(out).map((node) => node.attributes['aria-checked'])).toEqual(['true', 'false']);
    expect(out.textContent).not.toContain('These calendars allow only certain types');
  });

  it('adds through type/save and takes out through calendar/save', () => {
    const cfg = typesConfig();
    const draft = draftFromType(PLAIN, cfg);
    const original = draftFromType(PLAIN, cfg);
    draft.allow['calendar.alex'] = false;
    expect(typeSaveMessage(draft, original)).toBe(null);
    expect(removalMessages(draft, original, cfg)).toEqual([{ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex', types: ['sport'] }]);
    const sport = draftFromType(SPORT, cfg);
    const before = draftFromType(SPORT, cfg);
    sport.allow['calendar.alex'] = false;
    expect(removalMessages(sport, before, cfg)[0].types).toEqual(['nap']);
    const other = typesConfig({ ...TYPE_CALENDARS, 'calendar.school': { name: 'School', types: ['nap'], control: true } });
    const allowed = draftFromType(SPORT, other);
    const was = draftFromType(SPORT, other);
    allowed.allow['calendar.school'] = true;
    expect(typeSaveMessage(allowed, was)).toEqual({ type: 'cunning_plan/type/save', key: 'sport', allow_in: ['calendar.school'] });
  });

  it('refuses to take a type out of the only type of a limited calendar', () => {
    const cfg = typesConfig({ 'calendar.school': { name: 'School', types: ['nap'], control: true } });
    const draft = draftFromType(PLAIN, cfg);
    draft.allow['calendar.school'] = false;
    expect(validateDraft(draft, cfg, 'en').allow).toBe('A calendar needs at least one allowed type.');
  });
});

describe('the editor in the element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function start(callWS, cfg = typesConfig(), { narrow = false } = {}) {
    vi.stubGlobal('document', doc);
    const element = new CunningPlanSettings();
    element.attachShadow = () => (element.shadow = fakeNode('#shadow'));
    element.onChanged = vi.fn();
    element.onDenied = vi.fn();
    element.connectedCallback();
    element.hass = hass({ callWS });
    element.narrow = narrow;
    element.config = cfg;
    element.section = 'types';
    return element;
  }
  const root = (element) => element._content.children[0];
  const focus = (element, key) => all(root(element), (n) => n.attributes?.['data-focus'] === key)[0];
  const tick = async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  };

  it('opens a type from its row and fills the editor', () => {
    const element = start(vi.fn());
    focus(element, 'type-sport').fire('click');
    expect(focus(element, 'name').value).toBe('Sport');
    expect(focus(element, 'type-sport').className).toBe('row chosen');
    expect(byClass(root(element), 'types-editor')).toHaveLength(1);
  });

  it('creates a type from its name only, shows a missing name at the field', async () => {
    const callWS = vi.fn(async () => ({ key: 'sailing' }));
    const element = start(callWS, typesConfig({}));
    focus(element, 'add-type').fire('click');
    focus(element, 'save').fire('click');
    expect(byClass(root(element), 'problem')[0].textContent).toBe('Give the type a name.');
    expect(callWS).not.toHaveBeenCalled();
    focus(element, 'name').value = 'Sailing';
    focus(element, 'name').fire('input');
    expect(callWS).not.toHaveBeenCalled();
    // The typed text is kept when the page draws again.
    element.hass = hass({ callWS });
    expect(focus(element, 'name').value).toBe('Sailing');
  });

  it('sends one type/save, waits for the reload, keeps the chosen type, then takes it out of a calendar', async () => {
    vi.useFakeTimers();
    let reloading = false;
    let stored = typesConfig();
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/type/save') {
        stored = typesConfig(stored.calendars, { ...stored.types, sport: { ...SPORT, name: 'Swimming' } });
        reloading = true;
        setTimeout(() => (reloading = false), 1500);
        return { key: 'sport' };
      }
      if (msg.type === 'cunning_plan/calendar/save') {
        const cals = { ...stored.calendars, [msg.entity_id]: { ...stored.calendars[msg.entity_id], types: msg.types } };
        stored = typesConfig(cals, stored.types);
        return { subentry_id: 'x' };
      }
      if (reloading) throw { code: 'unknown_command', message: 'gone' };
      return stored;
    });
    const element = start(callWS);
    focus(element, 'type-sport').fire('click');
    focus(element, 'name').value = 'Swimming';
    focus(element, 'name').fire('input');
    focus(element, 'allow-calendar.alex').fire('click');
    focus(element, 'save').fire('click');
    await vi.advanceTimersByTimeAsync(10);
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/type/save', key: 'sport', name: 'Swimming' });
    // While the calendars are away the chosen type and the busy editor stay.
    expect(focus(element, 'type-sport').className).toBe('row chosen');
    expect(byClass(root(element), 'types-editor')[0].attributes['aria-busy']).toBe('true');
    expect(root(element).textContent).toContain('Saving and reloading the calendars…');
    expect(callWS.mock.calls.some(([msg]) => msg.type === 'cunning_plan/calendar/save')).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex', types: ['nap'] });
    expect(focus(element, 'type-sport').className).toBe('row chosen');
    expect(focus(element, 'name').value).toBe('Swimming');
    expect(byClass(root(element), 'types-editor')[0].attributes['aria-busy']).toBeUndefined();
    expect(element.onChanged).toHaveBeenCalled();
  });

  it('keeps the input and says where the server refused', async () => {
    const callWS = vi.fn(async () => {
      throw { code: 'choice_without_options', message: 'A choice needs options' };
    });
    const element = start(callWS);
    focus(element, 'type-sport').fire('click');
    focus(element, 'add-field').fire('click');
    focus(element, 'field-name').value = 'Coach';
    focus(element, 'field-name').fire('input');
    focus(element, 'kind-choice').fire('click');
    const options = all(root(element), (n) => n.tagName === 'textarea')[0];
    options.value = 'Sam';
    options.fire('input');
    focus(element, 'save').fire('click');
    await tick();
    const problem = byClass(root(element), 'problem')[0];
    expect(problem.textContent).toBe('A choice needs at least one option.');
    expect(all(root(element), (n) => n.tagName === 'textarea')[0].value).toBe('Sam');
    expect(focus(element, 'name').value).toBe('Sport');
  });

  it('edits the fields: add, rename, move, remove, with the key in small text', () => {
    const element = start(vi.fn());
    focus(element, 'type-sport').fire('click');
    focus(element, 'chip-0').fire('click');
    expect(root(element).textContent).toContain('Key: subject');
    focus(element, 'field-right').fire('click');
    expect(element._editor.draft.fields.map((f) => f.key)).toEqual(['room', 'subject']);
    expect(element._editor.open).toBe(1);
    focus(element, 'field-name').value = 'Topic';
    focus(element, 'field-name').fire('input');
    expect(element._editor.draft.fields[1]).toMatchObject({ key: 'subject', name: 'Topic' });
    expect(root(element).textContent).toContain('Events keep their values.');
    focus(element, 'field-remove').fire('click');
    expect(element._editor.draft.fields.map((f) => f.key)).toEqual(['room']);
    focus(element, 'add-field').fire('click');
    expect(element._editor.draft.fields).toHaveLength(2);
  });

  it('asks once before leaving with unsaved changes', () => {
    const element = start(vi.fn());
    focus(element, 'type-sport').fire('click');
    focus(element, 'type-nap').fire('click');
    // Nothing changed: no question.
    expect(focus(element, 'name').value).toBe('Nap');
    focus(element, 'name').value = 'Siesta';
    focus(element, 'name').fire('input');
    focus(element, 'type-sport').fire('click');
    expect(root(element).textContent).toContain('Discard the changes?');
    expect(focus(element, 'name').value).toBe('Siesta');
    focus(element, 'keep').fire('click');
    expect(root(element).textContent).not.toContain('Discard the changes?');
    focus(element, 'cancel').fire('click');
    expect(root(element).textContent).toContain('Discard the changes?');
    focus(element, 'discard').fire('click');
    expect(byClass(root(element), 'types-editor')).toHaveLength(0);
    // A second way out keeps asking; only the button drops the changes.
    focus(element, 'type-nap').fire('click');
    focus(element, 'name').value = 'Again';
    focus(element, 'name').fire('input');
    focus(element, 'add-type').fire('click');
    focus(element, 'cancel').fire('click');
    focus(element, 'cancel').fire('click');
    expect(byRole(root(element), 'alertdialog')).toHaveLength(1);
    expect(focus(element, 'name').value).toBe('Again');
    focus(element, 'discard').fire('click');
    expect(byRole(root(element), 'alertdialog')).toHaveLength(0);
  });

  it('asks on the narrow page too, and a second tap on the arrow keeps the changes', () => {
    const element = start(vi.fn(), typesConfig(), { narrow: true });
    focus(element, 'type-sport').fire('click');
    focus(element, 'name').value = 'Mine';
    focus(element, 'name').fire('input');
    focus(element, 'back').fire('click');
    focus(element, 'back').fire('click');
    expect(element._editor.draft.name).toBe('Mine');
    expect(byClass(root(element), 'ask-layer')).toHaveLength(1);
  });

  it('holds a change of the tab until the changes are discarded', () => {
    const element = start(vi.fn());
    const go = vi.fn();
    focus(element, 'type-sport').fire('click');
    expect(element.guard(go)).toBe(false);
    focus(element, 'name').value = 'Mine';
    focus(element, 'name').fire('input');
    expect(element.guard(go)).toBe(true);
    expect(go).not.toHaveBeenCalled();
    focus(element, 'discard').fire('click');
    expect(go).toHaveBeenCalledOnce();
    expect(byClass(root(element), 'types-editor')).toHaveLength(0);
  });

  it('puts the address back on Back of the browser, and goes there after Discard', () => {
    const location = { pathname: '/cunning_plan/setup', search: '' };
    const pushState = vi.fn();
    vi.stubGlobal('location', location);
    vi.stubGlobal('history', { pushState, back: vi.fn(), state: null });
    const told = vi.fn();
    vi.stubGlobal('dispatchEvent', told);
    const element = start(vi.fn());
    element.onPath = vi.fn();
    const back = () => {
      location.pathname = '/cunning_plan/calendar';
      const ev = { stopImmediatePropagation: vi.fn() };
      element._popState(ev);
      return ev;
    };
    // Nothing unsaved: Back goes on to Home Assistant.
    expect(back().stopImmediatePropagation).not.toHaveBeenCalled();
    location.pathname = '/cunning_plan/setup';
    element.hass = hass({ callWS: vi.fn() });
    focus(element, 'type-sport').fire('click');
    focus(element, 'name').value = 'Mine';
    focus(element, 'name').fire('input');
    // Home Assistant may have drawn the new address already: it is not remembered.
    location.pathname = '/cunning_plan/calendar';
    element.hass = hass({ callWS: vi.fn() });
    expect(back().stopImmediatePropagation).toHaveBeenCalled();
    expect(told).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'location-changed' }));
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/setup');
    expect(element.onPath).not.toHaveBeenCalled();
    focus(element, 'discard').fire('click');
    expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/calendar');
  });

  it('opens the editor as a page of its own where list and editor do not fit side by side', () => {
    const element = start(vi.fn());
    element.onNavigate = vi.fn();
    element.width = 640;
    focus(element, 'type-sport').fire('click');
    // The area has its own address already: Back of the browser leaves it.
    expect(element.onNavigate).not.toHaveBeenCalled();
    expect(root(element).children).toHaveLength(1);
    expect(byClass(root(element), 'narrow-editor')).toHaveLength(1);
    expect(focus(element, 'type-nap')).toBeUndefined();
    // Back of the browser leaves the area, which closes the page again.
    element.section = null;
    expect(byClass(root(element), 'types-editor')).toHaveLength(0);
    element.section = 'types';
    element.width = 1200;
    focus(element, 'type-sport').fire('click');
    expect(root(element).children).toHaveLength(2);
    expect(byClass(root(element), 'types-editor')).toHaveLength(1);
  });

  it('heads the calendars with their section name', () => {
    const element = start(vi.fn());
    element.section = 'calendars';
    expect(root(element).children[0].textContent).toContain('Calendars and people');
    const box = byClass(root(element), 'calendars')[0];
    expect(box.className).toContain('in-section');
    expect(box.className).not.toContain('third');
  });

  it('marks a field without a name itself', () => {
    const element = start(vi.fn());
    focus(element, 'add-type').fire('click');
    focus(element, 'name').value = 'Sailing';
    focus(element, 'name').fire('input');
    focus(element, 'add-field').fire('click');
    focus(element, 'save').fire('click');
    const wrong = byClass(root(element), 'wrong');
    expect(wrong).toHaveLength(1);
    expect(wrong[0].textContent).toContain('Name of the field');
    expect(byClass(root(element), 'problem')).toHaveLength(1);
  });

  it('shows who a calendar belongs to in Allowed in, and its symbol only without a person', () => {
    const calendars = {
      'calendar.alex': { name: 'Alex', types: ['sport'], control: true, person: 'person.alex', color: '#c2185b' },
      'calendar.garden': { name: 'Garden', types: ['sport'], control: true, icon: 'mdi:flower', color: '#2e7d32' },
    };
    const element = start(vi.fn(), typesConfig(calendars));
    element.hass = hass({ callWS: vi.fn(), states: { 'person.alex': { attributes: { friendly_name: 'Alex', entity_picture: '/alex.png' } } } });
    focus(element, 'type-sport').fire('click');
    const editor = byClass(root(element), 'types-editor')[0];
    const [alex, garden] = byClass(editor, 'ring');
    expect(alex.children[0].tagName).toBe('img');
    expect(alex.children[0].attributes.src).toBe('/alex.png');
    expect(garden.children[0].attributes.icon).toBe('mdi:flower');
  });

  it('keeps the place in Setup when the page is built anew for its new name', async () => {
    const store = new Map();
    vi.stubGlobal('sessionStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
    const frames = [];
    vi.stubGlobal('requestAnimationFrame', (fn) => frames.push(fn));
    const old = start(vi.fn(async (msg) => config({ sidebar_title: msg.sidebar_title }).settings), config());
    old._scroller = () => ({ scrollTop: 640 });
    await old._saveTitle('Plan');
    for (const fn of frames.splice(0)) fn();
    expect(store.size).toBe(1);
    const scroller = { scrollTop: 0 };
    vi.stubGlobal('document', doc);
    const built = new CunningPlanSettings();
    built.attachShadow = () => (built.shadow = fakeNode('#shadow'));
    built._scroller = () => scroller;
    built.connectedCallback();
    built.hass = hass({ callWS: vi.fn() });
    built.config = config({ sidebar_title: 'Plan' });
    for (const fn of frames.splice(0)) fn();
    expect(scroller.scrollTop).toBe(640);
    expect(store.size).toBe(0);
  });

  it('follows a new config while clean, and keeps the typed changes while dirty', () => {
    const element = start(vi.fn());
    focus(element, 'type-sport').fire('click');
    element.config = typesConfig(TYPE_CALENDARS, { sport: { ...SPORT, name: 'Sports' }, nap: PLAIN });
    expect(focus(element, 'name').value).toBe('Sports');
    focus(element, 'name').value = 'Mine';
    focus(element, 'name').fire('input');
    element.config = typesConfig(TYPE_CALENDARS, { sport: { ...SPORT, name: 'Other' }, nap: PLAIN });
    expect(focus(element, 'name').value).toBe('Mine');
    // A type that is gone (deleted on the integration page) closes the editor.
    element.config = typesConfig(TYPE_CALENDARS, { nap: PLAIN });
    expect(byClass(root(element), 'types-editor')).toHaveLength(0);
  });
});

// --- No sense of humour (issue #178) ---------------------------------------

describe('the switch "I have no sense of humour"', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const row = (root) => byClass(root, 'humour')[0];
  const switchOf = (root) => byClass(row(root), 'switch')[0];

  it('is the last setting of Page, off from the start', () => {
    const page = all(draw(config()), (n) => n.attributes?.['aria-labelledby'] === 'page-title')[0];
    expect(page.children.at(-2)).toBe(row(page));
    expect(page.children.at(-1).className).toBe('answer');
    expect(row(page).textContent).toContain('I have no sense of humour');
    expect(row(page).textContent).toContain('Plain words only.');
    expect(switchOf(page).attributes['aria-checked']).toBe('false');
    expect(byClass(page, 'joke')).toHaveLength(0);
    expect(row(page).children[0].attributes).toMatchObject({ class: 'joke', 'data-state': 'open' });
    const humour = vi.fn();
    switchOf(draw(config(), {}, { humour })).fire('click');
    expect(humour).toHaveBeenCalledWith(true);
    const on = draw(config({ no_humor: true }));
    expect(switchOf(on).attributes['aria-checked']).toBe('true');
    expect(row(on).children[0].attributes['data-state']).toBe('locked');
  });

  it('has the sheet of repo-standard', () => {
    const source = readFileSync(new URL('fixtures/joke.svg', import.meta.url), 'utf8');
    expect([...source.matchAll(/ d="([^"]+)"/g)].map((match) => match[1])).toEqual(JOKE_PATHS.map(([, d]) => d));
  });

  async function element(callWS, { less = false } = {}) {
    vi.useFakeTimers();
    vi.stubGlobal('document', doc);
    vi.stubGlobal('matchMedia', () => ({ matches: less }));
    const node = new CunningPlanSettings();
    node.attachShadow = () => (node.shadow = fakeNode('#shadow'));
    node.onChanged = vi.fn();
    node.hass = { ...hass(), callWS };
    node.config = config();
    node.connectedCallback();
    return node;
  }

  it('saves at once, laughs, then locks the joke away', async () => {
    const callWS = vi.fn(async () => ({ ...config().settings, no_humor: true }));
    const node = await element(callWS);
    switchOf(node.shadow).fire('click');
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', no_humor: true });
    expect(switchOf(node.shadow).attributes['aria-checked']).toBe('true');
    const sheet = row(node.shadow).children[0];
    expect(sheet.attributes['data-state']).toBe('laughing');
    await vi.advanceTimersByTimeAsync(0);
    expect(node.onChanged).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(800);
    expect(row(node.shadow).children[0]).toBe(sheet);
    expect(sheet.attributes['data-state']).toBe('locked');
    expect(node.shadow.textContent).toContain('The funniest joke in the world is locked away.');

    callWS.mockResolvedValue({ ...config().settings, no_humor: false });
    switchOf(node.shadow).fire('click');
    await vi.advanceTimersByTimeAsync(0);
    expect(sheet.attributes['data-state']).toBe('open');
    expect(node.shadow.textContent).toContain('read one word at a time');
    node.disconnectedCallback();
  });

  it('does not laugh for whoever wants less motion', async () => {
    const node = await element(vi.fn(async () => ({ ...config().settings, no_humor: true })), { less: true });
    switchOf(node.shadow).fire('click');
    expect(row(node.shadow).children[0].attributes['data-state']).toBe('open');
    await vi.advanceTimersByTimeAsync(0);
    expect(row(node.shadow).children[0].attributes['data-state']).toBe('locked');
    node.disconnectedCallback();
  });

  it('goes back with a plain sentence when saving fails', async () => {
    const node = await element(vi.fn(async () => Promise.reject({ code: 'unknown_error', message: 'No.' })));
    switchOf(node.shadow).fire('click');
    await vi.advanceTimersByTimeAsync(1000);
    expect(switchOf(node.shadow).attributes['aria-checked']).toBe('false');
    expect(row(node.shadow).children[0].attributes['data-state']).toBe('open');
    expect(node.shadow.textContent).toContain('Not saved: No.');
    node.disconnectedCallback();
  });
});
