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
  formErrors,
  formTypeDraft,
  hasErrors,
  newDraft,
  newForm,
  parentPath,
  limitedCalendars,
  removalMessages,
  renderTypes,
  resolveTypePage,
  serverErrors,
  typePageFromRoute,
  typePath,
  typeSaveMessage,
  typeSummary,
  typesModel,
  typesSectionSummary,
  validateDraft,
} from '../custom_components/cunning_plan/frontend/cunning-plan-type-editor.js';
import { viewerColor, viewerSummary } from '../custom_components/cunning_plan/frontend/cunning-plan-steps.js';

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
    expect(out.children.map((node) => node.className)).toEqual(['ways wide', 'col two-thirds', 'col third']);
    const areas = out.children[1].children[0];
    expect(all(areas, (n) => n.tagName === 'h2')[0].textContent).toBe('Areas');
    expect(out.children[2].children.map((node) => node.tagName)).toEqual(['section', 'p']);
    expect(out.children[2].children[1].attributes.role).toBe('status');
    const narrow = draw(config(), { narrow: true });
    expect(narrow.children.map((node) => node.className)).toEqual(['ways wide', 'col']);
    expect(narrow.children[1].children.map((node) => node.tagName)).toEqual(['section', 'section', 'p']);
  });

  it('has one row per area with its icon, name, summary and a chevron', () => {
    const open = vi.fn();
    const out = draw(config(), {}, { open });
    const rows = all(out.children[1], (n) => n.tagName === 'button' && n.className === 'row');
    expect(rows.map((row) => row.children[1].children[0].text)).toEqual(['Event types', 'Calendars and people', 'Linked events', 'Daily routine']);
    expect(rows.map((row) => byClass(row, 'small')[0].textContent)).toEqual(['2 types, 1 of them daily routine', '1 calendar', 'Same events in several calendars', 'Sleep']);
    expect(rows.map((row) => row.children[0].children[0].attributes.icon)).toEqual(['mdi:shape', 'mdi:calendar-account', 'mdi:link-variant', 'mdi:repeat']);
    expect(rows.every((row) => row.children.at(-1).attributes.icon === 'mdi:chevron-right')).toBe(true);
    rows[3].fire('click');
    expect(open).toHaveBeenCalledWith('routine');
    const german = renderSettings(doc, settingsModel({ config: config(), hass: hass({ language: 'de', locale: { language: 'de' } }) }), {});
    const names = all(german.children[1], (n) => n.tagName === 'button' && n.className === 'row').map((row) => row.children[1].children[0].text);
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
      'Who sees the page',
      'Name in the sidebar',
      'Replace the standard calendar',
      'Opens with',
      'Who may change the settings',
      'More in Home Assistant',
    ]);
    expect(rows.map((row) => row.className)).toEqual(['row setting', 'row', 'row', 'row setting', 'row setting', 'row setting', 'row']);
    // Sidebar on: no note; the name row says the name or Calendar.
    expect(byClass(rows[0], 'small')).toHaveLength(0);
    expect(rows[1].attributes['data-focus']).toBe('who');
    expect(byClass(rows[2], 'small')[0].textContent).toBe('Calendar');
    expect(byClass(rows[3], 'small')[0].textContent).toBe('This page opens under /calendar. The standard one stays under /cunning-plan-standard.');
    expect(byClass(rows[5], 'small')[0].textContent).toBe('Only an administrator can change this. Everyone means all who may change events.');
    expect(byClass(rows[6], 'small')[0].textContent).toBe('Import');
    expect(rows[2].children.at(-1).attributes.icon).toBe('mdi:chevron-right');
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
    const [, opens, who] = byRole(out, 'radiogroup');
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
    expect(types.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide types']);
    expect(types.children[0].textContent).toContain('Event types');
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
    byRole(content(element), 'radiogroup')[1].children[1].fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(byClass(content(element), 'problem')[0].textContent).toBe('You may no longer change the settings.');
    expect(element.onDenied).toHaveBeenCalled();
  });

  it('saves a choice and hands the answer to the page', async () => {
    const callWS = vi.fn(async (msg) => ({ ...config().settings, first_tab: msg.first_tab }));
    const element = start(callWS);
    byRole(content(element), 'radiogroup')[1].children[1].fire('click');
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', first_tab: 'today' });
    expect(byRole(content(element), 'radiogroup')[1].children[1].attributes['aria-checked']).toBe('true');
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
    for (let tick = 0; tick < 5; tick += 1) await Promise.resolve();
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
    expect([...store.keys()]).toEqual(['cunning-plan-setup-note']);
    expect(byClass(content(failing), 'problem')[0].textContent).toBe('Not saved: No');
  });

  it('forgets "Saved" when the page it stands on is left (issue #213)', async () => {
    const callWS = vi.fn(async (msg) => config({ first_tab: msg.first_tab }).settings);
    const element = start(callWS);
    element.route = { prefix: '/cunning_plan', path: '/setup' };
    await element._pick('first_tab', 'today');
    expect(content(element).textContent).toContain('Saved');
    for (const path of ['/setup/routine', '/setup']) element.route = { prefix: '/cunning_plan', path };
    expect(content(element).textContent).not.toContain('Saved');
    // The same for the page of a setting, and for another tab.
    element._note('routine', 'Saved', false, true);
    element.route = { prefix: '/cunning_plan', path: '/setup/routine' };
    element._note('routine', 'Saved', false, true);
    for (const path of ['/setup', '/setup/routine']) element.route = { prefix: '/cunning_plan', path };
    expect(content(element).textContent).not.toContain('Saved');
    element.route = { prefix: '/cunning_plan', path: '/setup' };
    await element._pick('first_tab', 'calendar');
    element.route = { prefix: '/cunning_plan', path: '/calendar' };
    element.route = { prefix: '/cunning_plan', path: '/setup' };
    element.hass = hass({ callWS });
    expect(content(element).textContent).not.toContain('Saved');
  });

  describe('the answer of a panel change', () => {
    function memory() {
      const store = new Map();
      vi.stubGlobal('sessionStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
      return store;
    }
    const flush = async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    };

    it.each([
      ['the sidebar', (el) => byRole(content(el), 'switch')[0].fire('click')],
      ['replace', (el) => byRole(content(el), 'switch')[1].fire('click')],
      ['the name', (el) => el._saveTitle('Plans')],
    ])('shows Saved once on the element built anew after %s', async (name, act) => {
      memory();
      const callWS = vi.fn(async (msg) => ({ ...config().settings, sidebar: msg.sidebar ?? true, replace_calendar: msg.replace_calendar ?? true, sidebar_title: msg.sidebar_title ?? '' }));
      const old = start(callWS, config({ sidebar: true, replace_calendar: false }));
      act(old);
      await flush();
      const second = start(vi.fn());
      expect(content(second).textContent).toContain('Saved');
      const third = start(vi.fn());
      expect(content(third).textContent).not.toContain('Saved');
    });

    it('shows an error after the rebuild', async () => {
      memory();
      const old = start(vi.fn(async () => Promise.reject({ code: 'invalid_format', message: 'No' })));
      byRole(content(old), 'switch')[0].fire('click');
      await flush();
      const second = start(vi.fn());
      expect(byClass(content(second), 'problem')[0].textContent).toBe('Not saved: No');
      expect(content(start(vi.fn())).textContent).not.toContain('Not saved');
    });

    it('forgets an answer that is old', async () => {
      const store = memory();
      store.set('cunning-plan-setup-note', JSON.stringify({ text: 'Saved', problem: false, done: true, at: Date.now() - 60000 }));
      expect(content(start(vi.fn())).textContent).not.toContain('Saved');
      expect(store.size).toBe(0);
    });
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
      expect(content(element).children[1].className).toContain('col');
      element.route = { prefix: '/cunning_plan', path: '/setup/page' };
      expect(element.section).toBe(null);
      expect(content(element).children[1].className).toContain('col');
    }
  });
});

// --- Event types (issues #121 and #197) ------------------------------------------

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

const byFocus = (root, key) => all(root, (n) => n.attributes?.['data-focus'] === key)[0];

/** The nodes of one page of the area, in one box to search. */
function typesPage(cfg, page, { form = null, busy = null, note = null, admin = true, handlers = {} } = {}) {
  const root = fakeNode('div');
  root.append(...renderTypes(doc, typesModel({ config: cfg, hass: hass(), lang: 'en', page, form, busy, note, admin }), handlers));
  return root;
}

describe('the pages of the event types', () => {
  it('reads the page from the address, and the list for anything else', () => {
    const at = (path) => typePageFromRoute({ prefix: '/cunning_plan', path });
    expect(at('/setup/types')).toEqual({ view: 'list' });
    expect(at('/setup/types/new')).toEqual({ view: 'new' });
    expect(at('/setup/types/sport')).toEqual({ view: 'type', key: 'sport' });
    expect(at('/setup/types/sport/looks')).toEqual({ view: 'looks', key: 'sport' });
    expect(at('/setup/types/sport/field/new')).toEqual({ view: 'field', key: 'sport', field: null });
    expect(at('/setup/types/sport/field/room')).toEqual({ view: 'field', key: 'sport', field: 'room' });
    expect(at('/setup/types/sport/other')).toEqual({ view: 'list' });
    expect(at('/setup/types/sport/field/room/more')).toEqual({ view: 'list' });
    expect(at('/setup/routine')).toEqual({ view: 'list' });
    expect(sectionFromRoute({ path: '/setup/types/sport/field/room' })).toBe('types');
    for (const page of [at('/setup/types/new'), at('/setup/types/sport'), at('/setup/types/sport/looks'), at('/setup/types/sport/field/new'), at('/setup/types/sport/field/room')]) {
      expect(at(`/setup/${typePath(page)}`)).toEqual(page);
    }
    expect(parentPath(at('/setup/types'))).toBe(null);
    expect(parentPath(at('/setup/types/new'))).toBe('types');
    expect(parentPath(at('/setup/types/sport'))).toBe('types');
    expect(parentPath(at('/setup/types/sport/looks'))).toBe('types/sport');
    expect(parentPath(at('/setup/types/sport/field/room'))).toBe('types/sport');
  });

  it('shows the list for an address that names nothing', () => {
    const cfg = typesConfig();
    expect(resolveTypePage({ view: 'type', key: 'gone' }, cfg)).toEqual({ view: 'list' });
    expect(resolveTypePage({ view: 'looks', key: 'gone' }, cfg)).toEqual({ view: 'list' });
    expect(resolveTypePage({ view: 'field', key: 'sport', field: 'gone' }, cfg)).toEqual({ view: 'list' });
    expect(resolveTypePage({ view: 'field', key: 'sport', field: null }, cfg)).toEqual({ view: 'field', key: 'sport', field: null });
    const out = typesPage(cfg, { view: 'type', key: 'gone' });
    expect(out.children[0].textContent).toContain('Event types');
    expect(byFocus(out, 'add-type')).toBeDefined();
  });

  it('joins the gray line of a type with dots, or says it has no fields', () => {
    expect(typeSummary(SPORT, 'en')).toBe('Daily routine · Subject · Room · away');
    expect(typeSummary({ ...SPORT, daily_routine: false, presence: 'home' }, 'en')).toBe('Subject · Room · at home');
    expect(typeSummary(SPORT, 'de')).toBe('Alltag · Subject · Room · unterwegs');
    expect(typeSummary(PLAIN, 'en')).toBe('No fields');
    expect(typeSummary(PLAIN, 'de')).toBe('Keine Felder');
    expect(typeSummary({ ...PLAIN, daily_routine: true }, 'en')).toBe('Daily routine');
    expect(typesSectionSummary(typesConfig(), 'en')).toBe('2 event types');
    expect(Object.keys(EDITOR_TEXTS.de).sort()).toEqual(Object.keys(EDITOR_TEXTS.en).sort());
  });

  it('draws the list: the way back, one row per type that leads on, and the add button', () => {
    const open = vi.fn();
    const back = vi.fn();
    const out = typesPage(typesConfig(), { view: 'list' }, { handlers: { open, back } });
    expect(out.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide types']);
    expect(out.children[0].textContent).toContain('Event types');
    const rows = all(out.children[1], (n) => n.tagName === 'button' && n.className === 'row');
    expect(rows.map((row) => byClass(row, 'small')[0].textContent)).toEqual(['Daily routine · Subject · Room · away', 'No fields']);
    expect(rows.map((row) => row.children.map((n) => n.className))).toEqual([
      ['round', 'text', 'symbol'],
      ['round', 'text', 'symbol'],
    ]);
    expect(rows[0].children[2].attributes.icon).toBe('mdi:chevron-right');
    rows[0].fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'type', key: 'sport' });
    const add = byFocus(out, 'add-type');
    expect(add.className).toBe('button');
    expect(add.textContent).toContain('Add event type');
    expect(add.children[0].attributes.icon).toBe('mdi:plus');
    expect(byClass(out, 'actions')[0].children).toEqual([add]);
    add.fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'new' });
    byFocus(out, 'back').fire('click');
    expect(back).toHaveBeenCalledWith(null);
    expect(typesPage(typesConfig({}, {}), { view: 'list' }).textContent).toContain('No event types yet');
  });

  it('draws one type: the looks, the three settings in order, the fields, where it is allowed, and the delete link', () => {
    const open = vi.fn();
    const integration = vi.fn();
    const removeType = vi.fn();
    const out = typesPage(typesConfig(), { view: 'type', key: 'sport' }, { handlers: { open, integration, removeType } });
    // "Fields" and "Allowed in" are half the width each, so they stand side by side.
    expect(out.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide types', 'box types', 'box types', 'actions wide', 'answer']);
    expect(out.children[0].textContent).toContain('Sport');
    const [, settings, fields, allowed, more] = out.children;
    expect(settings.children.map((node) => node.className)).toEqual(['row', 'row setting', 'row setting', 'row setting', 'answer']);
    const looks = settings.children[0];
    expect(looks.tagName).toBe('button');
    expect(looks.children[0].className).toBe('round');
    expect(looks.textContent).toContain('Name, symbol and color');
    expect(byClass(looks, 'small')[0].textContent).toBe('Sport');
    looks.fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'looks', key: 'sport' });
    expect(settings.children[1].textContent).toContain('Daily routine');
    expect(settings.children[1].textContent).toContain('Summed up in month and list, never asked about in Needs you');
    expect(settings.children[2].textContent).toContain('Done when it is over');
    expect(settings.children[2].textContent).toContain('Nobody has to confirm it');
    expect(settings.children[3].textContent).toContain('What it says about being at home');
    const select = byClass(settings.children[3], 'select')[0];
    expect(select.tagName).toBe('span');
    expect(select.children.map((n) => n.tagName)).toEqual(['select', 'ha-icon']);
    expect(select.children[0].attributes['aria-label']).toBe('Presence');
    expect(select.children[0].children.map((n) => n.textContent)).toEqual(['Away', 'Says nothing', 'At home']);
    expect(select.children[0].value).toBe('away');
    expect(select.children[1].attributes.icon).toBe('mdi:chevron-down');

    expect(byClass(fields, 'sub')[0].textContent).toBe('Fields');
    const rows = all(fields, (n) => n.tagName === 'button' && n.className === 'row');
    expect(rows.map((row) => byClass(row, 'small')[0].textContent)).toEqual(['Text', 'Area']);
    rows[1].fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'field', key: 'sport', field: 'room' });
    byFocus(fields, 'add-field').fire('click');
    expect(open).toHaveBeenLastCalledWith({ view: 'field', key: 'sport', field: null });
    expect(byFocus(fields, 'add-field').textContent).toContain('Add field');

    expect(allowed.textContent).toContain('Allowed in');
    expect(allowed.textContent).toContain('Only calendars that allow certain event types are listed.');
    const switches = byRole(allowed, 'switch');
    expect(switches.map((node) => node.attributes['aria-label'])).toEqual(['Alex', 'School']);
    expect(switches.map((node) => node.attributes['aria-checked'])).toEqual(['true', 'false']);
    // The user may not change School: it is shown and disabled.
    expect(switches.map((node) => node.attributes['aria-disabled'])).toEqual([undefined, 'true']);
    expect(byClass(allowed, 'ring')).toHaveLength(2);

    expect(more.children[0].className).toBe('button plain');
    expect(more.textContent).toBe('Delete event type');
    more.children[0].fire('click');
    expect(removeType).toHaveBeenCalled();
    expect(integration).not.toHaveBeenCalled();
  });

  it('says a type has no fields yet, leaves out Allowed in where no calendar limits, and the delete link for others than admins', () => {
    const cfg = typesConfig({ 'calendar.front_lawn': TYPE_CALENDARS['calendar.front_lawn'] });
    const out = typesPage(cfg, { view: 'type', key: 'nap' }, { admin: false });
    expect(out.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide types', 'box wide types']);
    expect(out.textContent).toContain('No fields yet. A field is something each event can carry, such as a teacher.');
    expect(out.textContent).not.toContain('Allowed in');
    expect(out.textContent).not.toContain('Delete this event type');
    expect(byFocus(out, 'delete-type')).toBeUndefined();
  });

  it('draws the looks and a new type as forms, the new one with Allowed in and the note', () => {
    const cfg = typesConfig();
    const looks = typesPage(cfg, { view: 'looks', key: 'sport' });
    expect(looks.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide types']);
    expect(looks.children[0].textContent).toContain('Name, symbol and color');
    expect(byFocus(looks, 'name').value).toBe('Sport');
    expect(looks.textContent).toContain('Symbol');
    expect(looks.textContent).toContain('Color');
    expect(looks.textContent).not.toContain('Allowed in');
    expect(byFocus(looks, 'save').className).toBe('button main');
    expect(byFocus(looks, 'cancel').textContent).toContain('Cancel');

    const fresh = typesPage(cfg, { view: 'new' });
    expect(fresh.children[0].textContent).toContain('New event type');
    expect(byFocus(fresh, 'name').value).toBe('');
    const switches = byRole(fresh, 'switch');
    expect(switches.map((node) => node.attributes['aria-label'])).toEqual(['Alex', 'School']);
    expect(switches.map((node) => node.attributes['aria-checked'])).toEqual(['true', 'false']);
    expect(fresh.textContent).toContain('Fields and the rest you set after saving.');
    const de = fakeNode('div');
    de.append(...renderTypes(doc, typesModel({ config: cfg, hass: hass(), lang: 'de', page: { view: 'new' } }), {}));
    expect(byFocus(de, 'save').textContent).toContain('Speichern');
  });

  it('draws a field: name, kind, options for a choice, and for a stored one the key, order and remove', () => {
    const cfg = typesConfig();
    const stored = typesPage(cfg, { view: 'field', key: 'sport', field: 'subject' });
    expect(stored.children.map((node) => node.className)).toEqual(['way-back wide', 'box wide types', 'box wide types']);
    expect(stored.children[0].textContent).toContain('Subject');
    expect(stored.textContent).toContain('Key for automations: subject');
    const kinds = all(stored, (n) => n.tagName === 'select')[0];
    expect(kinds.children.map((n) => n.textContent)).toEqual(['Text', 'Choice', 'Person', 'Area']);
    expect(all(stored, (n) => n.tagName === 'textarea')).toHaveLength(0);
    const order = stored.children[2];
    expect(order.textContent).toContain('Order');
    expect(order.textContent).toContain('Place among the fields');
    const up = byFocus(order, 'field-up');
    const down = byFocus(order, 'field-down');
    expect([up.attributes['aria-label'], down.attributes['aria-label']]).toEqual(['Move up', 'Move down']);
    expect([up.children[0].attributes.icon, down.children[0].attributes.icon]).toEqual(['mdi:chevron-up', 'mdi:chevron-down']);
    // The first field cannot go up.
    expect([up.attributes['aria-disabled'], down.attributes['aria-disabled']]).toEqual(['true', undefined]);
    expect(byFocus(order, 'field-remove').className).toBe('button danger');
    expect(order.textContent).toContain('Events keep their values. It asks first.');
    const last = typesPage(cfg, { view: 'field', key: 'sport', field: 'room' });
    expect(byFocus(last, 'field-down').attributes['aria-disabled']).toBe('true');
    expect(byFocus(last, 'field-up').attributes['aria-disabled']).toBeUndefined();

    const fresh = typesPage(cfg, { view: 'field', key: 'sport', field: null });
    expect(fresh.children).toHaveLength(2);
    expect(fresh.children[0].textContent).toContain('New field');
    expect(fresh.textContent).not.toContain('Key for automations');
    const choice = typesPage(cfg, { view: 'field', key: 'sport', field: null }, { form: { view: 'field', key: 'sport', field: null, draft: { key: null, name: 'Boat', kind: 'choice', options: ['Dinghy'] }, original: null, errors: {} } });
    expect(all(choice, (n) => n.tagName === 'textarea')[0].value).toBe('Dinghy');
    expect(choice.textContent).toContain('Options, one per line');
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
  });

  it('builds the whole type from a form of the looks or of one field', () => {
    const cfg = typesConfig();
    const looks = newForm({ view: 'looks', key: 'sport' }, cfg);
    looks.draft.color = '#2e7d32';
    const { full, stored: before } = formTypeDraft(looks, cfg);
    expect(typeSaveMessage(full, before)).toEqual({ type: 'cunning_plan/type/save', key: 'sport', color: '#2e7d32' });
    const field = newForm({ view: 'field', key: 'sport', field: 'room' }, cfg);
    field.draft.name = 'Place';
    const whole = formTypeDraft(field, cfg);
    expect(whole.index).toBe(1);
    expect(typeSaveMessage(whole.full, whole.stored).fields.map((f) => [f.key, f.name])).toEqual([
      ['subject', 'Subject'],
      ['room', 'Place'],
    ]);
    const added = newForm({ view: 'field', key: 'sport', field: null }, cfg);
    Object.assign(added.draft, { name: 'Coach', kind: 'person' });
    const next = formTypeDraft(added, cfg);
    expect(next.index).toBe(2);
    expect(typeSaveMessage(next.full, next.stored).fields.at(-1)).toEqual({ name: 'Coach', kind: 'person', options: [] });
  });

  it('checks a name, and the options of a choice, before asking', () => {
    const draft = newDraft(typesConfig());
    draft.fields = [{ key: null, name: 'Boat', kind: 'choice', options: ['', ' '] }, { key: null, name: '', kind: 'text', options: [] }];
    const errors = validateDraft(draft, typesConfig(), 'en');
    expect(errors.name).toBe('Give the type a name.');
    expect(errors.fields).toEqual({ 0: 'A choice needs at least one option.', 1: 'Give the field a name.' });
    expect(hasErrors(validateDraft(stored(), typesConfig(), 'en'))).toBe(false);
    // A form shows each where it has a place for it.
    expect(formErrors(errors, 'field', 1)).toEqual({ field: 'Give the field a name.', general: 'Give the type a name.' });
    expect(formErrors(errors, 'looks')).toEqual({ name: 'Give the type a name.', general: 'A choice needs at least one option.' });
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

  it('adds to a calendar through type/save and takes out through calendar/save', () => {
    const cfg = typesConfig();
    const draft = draftFromType(PLAIN, cfg);
    const original = draftFromType(PLAIN, cfg);
    draft.allow['calendar.alex'] = false;
    expect(typeSaveMessage(draft, original)).toBe(null);
    expect(removalMessages(draft, original, cfg)).toEqual([{ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex', types: ['sport'] }]);
    const other = typesConfig({ ...TYPE_CALENDARS, 'calendar.school': { name: 'School', types: ['nap'], control: true } });
    const allowed = draftFromType(SPORT, other);
    const was = draftFromType(SPORT, other);
    allowed.allow['calendar.school'] = true;
    expect(typeSaveMessage(allowed, was)).toEqual({ type: 'cunning_plan/type/save', key: 'sport', allow_in: ['calendar.school'] });
  });

  it('never puts a key into a message that the config does not have', () => {
    // The server gives out only types that exist, so a deleted key cannot come back.
    const cfg = typesConfig();
    const known = new Set(Object.keys(cfg.types));
    const draft = draftFromType(PLAIN, cfg);
    const original = draftFromType(PLAIN, cfg);
    for (const entity of Object.keys(draft.allow)) draft.allow[entity] = false;
    for (const message of removalMessages(draft, original, cfg)) {
      expect(message.types.every((key) => known.has(key))).toBe(true);
    }
  });

  it('counts a calendar with only deleted types as limited', () => {
    const cfg = typesConfig({ 'calendar.old': { name: 'Old', types: [], limited: true, control: true } });
    expect(limitedCalendars(cfg, 'sport').find((row) => row.entity === 'calendar.old')).toMatchObject({ allowed: false });
  });

  it('refuses to take out the only type of a limited calendar, or its default type', () => {
    const cfg = typesConfig({ 'calendar.school': { name: 'School', types: ['nap'], control: true } });
    const draft = draftFromType(PLAIN, cfg);
    draft.allow['calendar.school'] = false;
    expect(validateDraft(draft, cfg, 'en').allow).toBe('A calendar needs at least one allowed type.');
    const withDefault = typesConfig({ 'calendar.alex': { name: 'Alex', types: ['sport', 'nap'], default_type: 'sport', control: true } });
    const sport = draftFromType(SPORT, withDefault);
    sport.allow['calendar.alex'] = false;
    expect(validateDraft(sport, withDefault, 'en').allow).toBe('This type is the default of a calendar. Choose another default first.');
  });
});

describe('the event types in the element', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const CALS = {
    ...TYPE_CALENDARS,
    'calendar.garden': { name: 'Garden', types: ['nap'], control: true },
  };

  /** A server that keeps what it is sent, and tells the config it has. */
  function server(initial = typesConfig(CALS)) {
    const state = { stored: structuredClone(initial), refuse: null, sent: [] };
    state.callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/config') return structuredClone(state.stored);
      // Read with the overview (#205); it changes nothing.
      if (msg.type === 'cunning_plan/viewers') return { users: [] };
      state.sent.push(msg);
      if (state.refuse) throw state.refuse;
      const stored = state.stored;
      if (msg.type === 'cunning_plan/type/save') {
        const key = msg.key ?? msg.name.toLowerCase();
        const type = { fields: [], ...stored.types[key], key };
        for (const prop of ['name', 'icon', 'color', 'auto_done', 'daily_routine', 'presence']) if (prop in msg) type[prop] = msg[prop];
        if (msg.fields) type.fields = msg.fields.map((field) => ({ key: field.key ?? field.name.toLowerCase(), ...field }));
        stored.types = { ...stored.types, [key]: type };
        for (const entity of msg.allow_in ?? []) stored.calendars[entity].types = [...stored.calendars[entity].types, key];
        return { key };
      }
      if (msg.type === 'cunning_plan/calendar/save') {
        stored.calendars[msg.entity_id].types = msg.types;
        return { subentry_id: 'x' };
      }
      return {};
    });
    return state;
  }

  function start(srv, path = '/setup/types', { admin = true } = {}) {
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
  const checked = (element, key) => focus(element, key).attributes['aria-checked'];
  const settle = () => vi.advanceTimersByTimeAsync(50);
  const type = (element, key, text) => {
    focus(element, key).value = text;
    focus(element, key).fire('input');
  };

  it('opens a type from the list and its looks from the type, each at its own address', () => {
    const srv = server();
    const element = start(srv);
    focus(element, 'type-sport').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport');
    expect(root(element).children[0].textContent).toContain('Sport');
    focus(element, 'looks').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport/looks');
    expect(focus(element, 'name').value).toBe('Sport');
    focus(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport');
    focus(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types');
    focus(element, 'back').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('overview');
    expect(srv.sent).toEqual([]);
  });

  it('shows the list for an unknown type and the delete button only to administrators', () => {
    const srv = server();
    const element = start(srv, '/setup/types/gone/looks');
    expect(focus(element, 'add-type')).toBeDefined();
    element.route = { prefix: '/cunning_plan', path: '/setup/types/sport' };
    expect(focus(element, 'delete-type').textContent).toBe('Delete event type');
    expect(element.onIntegration).not.toHaveBeenCalled();
    const other = start(server(), '/setup/types/sport', { admin: false });
    expect(focus(other, 'delete-type')).toBeUndefined();
  });

  describe('deleting a type (#219)', () => {
    /** The server counts `events`, and with confirm removes the type. */
    function deleter(events = 2, only = [], { lang = 'en' } = {}) {
      const srv = server();
      const base = srv.callWS;
      srv.callWS = vi.fn(async (msg) => {
        if (msg.type === 'cunning_plan/type/delete') {
          srv.sent.push(msg);
          if (srv.refuse) throw srv.refuse;
          if (msg.confirm !== true) return { events, only_type_in: only };
          const { [msg.key]: gone, ...rest } = srv.stored.types;
          srv.stored.types = rest;
          return {};
        }
        return base(msg);
      });
      return srv;
    }
    function open(srv, { lang = 'en', admin = true } = {}) {
      const element = start(srv, '/setup/types/sport', { admin });
      element.hass = hass({ callWS: srv.callWS, user: { is_admin: admin }, language: lang, locale: { language: lang } });
      element.onPath = vi.fn((path) => {
        element.route = { prefix: '/cunning_plan', path: path.replace('/cunning_plan', '') };
      });
      return element;
    }
    const dialog = (element) => byClass(root(element), 'dialog')[0];

    it('sends no confirm on the first tap and asks, with Keep and Escape sending nothing more', async () => {
      const srv = deleter(2);
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(srv.sent).toEqual([{ type: 'cunning_plan/type/delete', key: 'sport' }]);
      expect(dialog(element).children[0].textContent).toBe('Delete the event type "Sport"?');
      expect(dialog(element).children[1].textContent).toBe('2 events have this type. They stay, but lose the type’s name, symbol, color and rules. This cannot be undone.');
      const buttons = byClass(dialog(element), 'button');
      expect(buttons.map((b) => b.textContent)).toEqual(['Keep', 'Delete event type']);
      expect(buttons[1].className).toBe('button danger');
      focus(element, 'keep').fire('click');
      expect(dialog(element)).toBeUndefined();
      focus(element, 'delete-type').fire('click');
      await settle();
      dialog(element).fire('keydown', { key: 'Escape' });
      expect(dialog(element)).toBeUndefined();
      expect(srv.sent.every((msg) => msg.confirm === undefined)).toBe(true);
      expect(srv.stored.types.sport).toBeDefined();
    });

    for (const [events, text] of [
      [0, 'No event has this type. This cannot be undone.'],
      [1, '1 event has this type. It stays, but loses the type’s name, symbol, color and rules. This cannot be undone.'],
      [null, 'Events of this type stay, but lose the type’s name, symbol, color and rules. This cannot be undone.'],
    ]) {
      it(`words the question for ${events ?? 'an unknown number of'} events`, async () => {
        const element = open(deleter(events));
        focus(element, 'delete-type').fire('click');
        await settle();
        expect(dialog(element).children[1].textContent).toBe(text);
      });
    }

    it('names the calendars that only_type_in lists, in German too', async () => {
      const element = open(deleter(3, ['calendar.garden']), { lang: 'de' });
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(dialog(element).children[0].textContent).toBe('Die Terminart „Sport“ löschen?');
      expect(dialog(element).children[1].textContent).toBe(
        '3 Termine haben diese Art. Sie bleiben, verlieren aber Name, Symbol, Farbe und Regeln der Art. Das lässt sich nicht rückgängig machen. Nur diese Art ist erlaubt in: Garden. Dort lässt sich keine Terminart wählen, bis du eine andere erlaubst.',
      );
      expect(byClass(dialog(element), 'button').map((b) => b.textContent)).toEqual(['Behalten', 'Terminart löschen']);
    });

    it('also names them in English', async () => {
      const element = open(deleter(1, ['calendar.garden']));
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(dialog(element).children[1].textContent).toContain('Only this type is allowed in: Garden. No event type can be chosen there until you allow another.');
    });

    it('sends confirm only with the danger button, shows the list and says Deleted', async () => {
      const srv = deleter(2);
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      focus(element, 'discard').fire('click');
      await settle();
      expect(srv.sent.map((msg) => msg.confirm)).toEqual([undefined, true]);
      expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/types', { replace: true });
      expect(focus(element, 'add-type')).toBeDefined();
      expect(byRole(root(element), 'status').some((node) => node.textContent.includes('Deleted'))).toBe(true);
      expect(element.onChanged).toHaveBeenCalledWith(expect.objectContaining({ types: expect.any(Object) }));
    });

    it('stays on the page and says why when the dry run is refused, and the button works again', async () => {
      const srv = deleter(2);
      srv.refuse = { code: 'invalid_format', message: 'No' };
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(dialog(element)).toBeUndefined();
      expect(byClass(root(element), 'problem')[0].textContent).toBe('Not deleted: No');
      expect(focus(element, 'delete-type').attributes['aria-disabled']).toBeUndefined();
      expect(element.onPath).not.toHaveBeenCalled();
    });

    const NOT_LOADED = { code: 'not_found', message: 'Cunning Plan is not loaded' };
    /** Refuse the first `times` delete messages as not loaded. */
    function reloading(times, error = NOT_LOADED) {
      const srv = deleter(2);
      const inner = srv.callWS;
      let left = times;
      srv.callWS = vi.fn(async (msg) => {
        if (msg.type === 'cunning_plan/type/delete' && left > 0) {
          left -= 1;
          srv.sent.push(msg);
          throw error;
        }
        return inner(msg);
      });
      return srv;
    }

    it('sends count and confirm again once the config is back, without a word about the refusal (#222)', async () => {
      const srv = reloading(1);
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(srv.sent.map((msg) => msg.confirm)).toEqual([undefined, undefined]);
      expect(byClass(root(element), 'problem')).toEqual([]);
      focus(element, 'discard').fire('click');
      await settle();
      expect(srv.sent.map((msg) => msg.confirm)).toEqual([undefined, undefined, true]);
      expect(srv.stored.types.sport).toBeUndefined();
      expect(byClass(root(element), 'problem')).toEqual([]);
    });

    for (const [lang, sentence] of [
      ['en', 'Cunning Plan is still loading. Try again in a moment.'],
      ['de', 'Cunning Plan lädt noch. Versuch es gleich noch einmal.'],
    ]) {
      it(`says a clear sentence in ${lang} when it is refused twice, after two sends at most (#222)`, async () => {
        const srv = reloading(5);
        const element = open(srv, { lang });
        focus(element, 'delete-type').fire('click');
        await settle();
        expect(srv.sent).toHaveLength(2);
        const problem = byClass(root(element), 'problem')[0].textContent;
        expect(problem).toContain(sentence);
        expect(problem).not.toContain('is not loaded');
      });
    }

    it('does not send again after any other refusal (#222)', async () => {
      for (const error of [
        { code: 'unknown_type', message: 'No such type' },
        { code: 'not_found', message: 'No such thing' },
        { code: 'unknown_calendar', message: 'No such calendar' },
      ]) {
        const srv = reloading(5, error);
        const element = open(srv);
        focus(element, 'delete-type').fire('click');
        await settle();
        expect(srv.sent).toHaveLength(1);
      }
    });

    it('tells a refusal of the right to the page', async () => {
      const srv = deleter(2);
      srv.refuse = { code: 'unauthorized', message: 'no' };
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(element.onDenied).toHaveBeenCalled();
      expect(byClass(root(element), 'problem')).toHaveLength(1);
    });

    it('stays on the page when the delete itself fails', async () => {
      const srv = deleter(0);
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      srv.refuse = { code: 'invalid_format', message: 'Broken' };
      focus(element, 'discard').fire('click');
      await settle();
      expect(byClass(root(element), 'problem')[0].textContent).toBe('Not deleted: Broken');
      expect(element.onPath).not.toHaveBeenCalled();
      expect(srv.stored.types.sport).toBeDefined();
    });

    it('goes to the list and says so when the type was deleted elsewhere', async () => {
      const srv = deleter(0);
      srv.refuse = { code: 'unknown_type', message: 'Unknown type: sport' };
      const element = open(srv);
      focus(element, 'delete-type').fire('click');
      await settle();
      expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/setup/types', { replace: true });
      expect(byRole(root(element), 'status').some((node) => node.textContent.includes('It was already deleted.'))).toBe(true);
    });

    it('says to reload when the type does not go from the config in time', async () => {
      const srv = deleter(0);
      const element = open(srv);
      element._waitOptions = { timeout: 200, interval: 50 };
      focus(element, 'delete-type').fire('click');
      await settle();
      const base = srv.callWS;
      srv.callWS = vi.fn(async (msg) => {
        if (msg.type === 'cunning_plan/type/delete') return {};
        return base(msg);
      });
      element.hass = hass({ callWS: srv.callWS, user: { is_admin: true } });
      focus(element, 'discard').fire('click');
      await vi.advanceTimersByTimeAsync(500);
      expect(byRole(root(element), 'status').some((node) => node.textContent.includes('Deleted. Reload the page if the change does not show.'))).toBe(true);
    });
  });

  for (const [name, act, sent, before, after] of [
    ['Daily routine', (element) => focus(element, 'routine').fire('click'), { daily_routine: false }, 'true', 'false'],
    ['Done when it is over', (element) => focus(element, 'auto-done').fire('click'), { auto_done: true }, 'false', 'true'],
  ]) {
    it(`sends exactly one message for the switch ${name}, moves it at once, and says Saved`, async () => {
      const srv = server();
      const element = start(srv, '/setup/types/sport');
      const key = name === 'Daily routine' ? 'routine' : 'auto-done';
      expect(checked(element, key)).toBe(before);
      act(element);
      expect(checked(element, key)).toBe(after);
      expect(focus(element, key).attributes['aria-disabled']).toBe('true');
      expect(root(element).textContent).toContain('Saving and reloading the calendars…');
      await settle();
      expect(srv.sent).toEqual([{ type: 'cunning_plan/type/save', key: 'sport', ...sent }]);
      expect(checked(element, key)).toBe(after);
      expect(focus(element, key).attributes['aria-disabled']).toBeUndefined();
      const answer = byRole(root(element), 'status').find((node) => node.textContent.includes('Saved'));
      expect(answer.children[0].attributes.icon).toBe('mdi:check');
      expect(element.onChanged).toHaveBeenCalledWith(expect.objectContaining({ types: expect.any(Object) }));
    });

    it(`puts the switch ${name} back when the server refuses`, async () => {
      const srv = server();
      srv.refuse = { code: 'invalid_format', message: 'No' };
      const element = start(srv, '/setup/types/sport');
      const key = name === 'Daily routine' ? 'routine' : 'auto-done';
      act(element);
      await settle();
      expect(srv.sent).toHaveLength(1);
      expect(checked(element, key)).toBe(before);
      expect(byClass(root(element), 'problem')[0].textContent).toBe('Not saved: No');
    });
  }

  it('sends the presence from the select, and puts it back when refused', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport');
    const select = () => all(root(element), (n) => n.tagName === 'select')[0];
    select().value = 'home';
    select().fire('change');
    expect(select().value).toBe('home');
    expect(select().attributes.disabled).toBe('disabled');
    await settle();
    select().value = '';
    select().fire('change');
    await settle();
    expect(srv.sent).toEqual([
      { type: 'cunning_plan/type/save', key: 'sport', presence: 'home' },
      { type: 'cunning_plan/type/save', key: 'sport', presence: null },
    ]);
    srv.refuse = { code: 'invalid_format', message: 'No' };
    select().value = 'away';
    select().fire('change');
    await settle();
    expect(select().value).toBe('');
    expect(srv.sent).toHaveLength(3);
  });

  it('allows a type in a calendar with type/save and takes it out with calendar/save', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport');
    expect(checked(element, 'allow-calendar.garden')).toBe('false');
    focus(element, 'allow-calendar.garden').fire('click');
    expect(checked(element, 'allow-calendar.garden')).toBe('true');
    await settle();
    expect(srv.sent).toEqual([{ type: 'cunning_plan/type/save', key: 'sport', allow_in: ['calendar.garden'] }]);
    focus(element, 'allow-calendar.alex').fire('click');
    await settle();
    expect(srv.sent.at(-1)).toEqual({ type: 'cunning_plan/calendar/save', entity_id: 'calendar.alex', types: ['nap'] });
    expect(srv.sent).toHaveLength(2);
    expect(checked(element, 'allow-calendar.alex')).toBe('false');
    expect(root(element).textContent).toContain('Saved');
  });

  it('refuses to take out the last type of a calendar or its default, without asking the server', async () => {
    const srv = server(typesConfig({ ...CALS, 'calendar.alex': { name: 'Alex', types: ['sport', 'nap'], default_type: 'sport', control: true } }));
    const element = start(srv, '/setup/types/nap');
    focus(element, 'allow-calendar.garden').fire('click');
    await settle();
    expect(checked(element, 'allow-calendar.garden')).toBe('true');
    expect(byClass(root(element), 'problem')[0].textContent).toBe('A calendar needs at least one allowed type.');
    element.route = { prefix: '/cunning_plan', path: '/setup/types/sport' };
    focus(element, 'allow-calendar.alex').fire('click');
    await settle();
    expect(checked(element, 'allow-calendar.alex')).toBe('true');
    expect(byClass(root(element), 'problem')[0].textContent).toMatch(/default of a calendar/);
    expect(srv.sent).toEqual([]);
  });

  it('saves the looks only with Save, then goes to the type', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport/looks');
    type(element, 'name', 'Swimming');
    await settle();
    expect(srv.sent).toEqual([]);
    // The typed text stays when the page draws again.
    element.hass = hass({ callWS: srv.callWS });
    expect(focus(element, 'name').value).toBe('Swimming');
    focus(element, 'save').fire('click');
    expect(root(element).textContent).toContain('Saving and reloading the calendars…');
    await settle();
    expect(srv.sent).toEqual([{ type: 'cunning_plan/type/save', key: 'sport', name: 'Swimming' }]);
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport');
    expect(root(element).children[0].textContent).toContain('Swimming');
    expect(root(element).textContent).toContain('Saved');
  });

  it('shows a missing name at the field and the server refusal in the form', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport/looks');
    type(element, 'name', ' ');
    focus(element, 'save').fire('click');
    expect(byClass(root(element), 'wrong')[0].textContent).toContain('Give the type a name.');
    expect(srv.sent).toEqual([]);
    type(element, 'name', 'Swimming');
    srv.refuse = { code: 'invalid_format', message: "bad value @ data['name']" };
    focus(element, 'save').fire('click');
    await settle();
    expect(byClass(root(element), 'wrong')[0].textContent).toMatch(/^Name/);
    expect(focus(element, 'name').value).toBe('Swimming');
    expect(element.onNavigate).not.toHaveBeenCalledWith('types/sport');
  });

  it('creates a type with its calendars, and then goes to its page', async () => {
    const srv = server();
    const element = start(srv, '/setup/types');
    focus(element, 'add-type').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/new');
    expect(checked(element, 'allow-calendar.alex')).toBe('true');
    expect(checked(element, 'allow-calendar.garden')).toBe('true');
    focus(element, 'allow-calendar.garden').fire('click');
    type(element, 'name', 'Sailing');
    focus(element, 'save').fire('click');
    await settle();
    expect(srv.sent).toEqual([{ type: 'cunning_plan/type/save', name: 'Sailing', allow_in: ['calendar.alex'] }]);
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sailing');
    expect(root(element).children[0].textContent).toContain('Sailing');
    expect(focus(element, 'routine')).toBeDefined();
  });

  it('asks before the way back, Cancel, a tab change and Back of the browser drop a form', () => {
    const location = { pathname: '/cunning_plan/setup/types/sport/looks', search: '' };
    const pushState = vi.fn();
    vi.stubGlobal('location', location);
    vi.stubGlobal('history', { pushState, back: vi.fn(), state: null });
    vi.stubGlobal('dispatchEvent', vi.fn());
    const srv = server();
    const element = start(srv, '/setup/types/sport/looks');
    element.onPath = vi.fn();
    // Nothing typed: no question.
    focus(element, 'cancel').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport');
    element.route = { prefix: '/cunning_plan', path: '/setup/types/sport/looks' };
    element.onNavigate.mockClear();
    type(element, 'name', 'Mine');
    focus(element, 'back').fire('click');
    expect(byRole(root(element), 'alertdialog')).toHaveLength(1);
    expect(root(element).textContent).toContain('Discard the changes?');
    focus(element, 'keep').fire('click');
    expect(focus(element, 'name').value).toBe('Mine');
    focus(element, 'cancel').fire('click');
    expect(byRole(root(element), 'alertdialog')).toHaveLength(1);
    focus(element, 'keep').fire('click');
    const go = vi.fn();
    expect(element.guard(go)).toBe(true);
    focus(element, 'keep').fire('click');
    location.pathname = '/cunning_plan/calendar';
    const ev = { stopImmediatePropagation: vi.fn() };
    element._popState(ev);
    expect(ev.stopImmediatePropagation).toHaveBeenCalled();
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/cunning_plan/setup/types/sport/looks');
    expect(element.onNavigate).not.toHaveBeenCalled();
    focus(element, 'discard').fire('click');
    expect(element.onPath).toHaveBeenCalledWith('/cunning_plan/calendar');
    expect(element._editor).toBe(null);
    expect(go).not.toHaveBeenCalled();
    expect(srv.sent).toEqual([]);
  });

  it('adds a field with Save only, and renames one with the same key', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport');
    focus(element, 'add-field').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport/field/new');
    expect(root(element).children[0].textContent).toContain('New field');
    type(element, 'field-name', 'Coach');
    const kind = all(root(element), (n) => n.tagName === 'select')[0];
    kind.value = 'choice';
    kind.fire('change');
    const options = all(root(element), (n) => n.tagName === 'textarea')[0];
    options.value = 'Sam\nKim';
    options.fire('input');
    await settle();
    expect(srv.sent).toEqual([]);
    focus(element, 'save').fire('click');
    await settle();
    expect(srv.sent).toEqual([
      {
        type: 'cunning_plan/type/save',
        key: 'sport',
        fields: [
          { key: 'subject', name: 'Subject', kind: 'text', options: [] },
          { key: 'room', name: 'Room', kind: 'area', options: [] },
          { name: 'Coach', kind: 'choice', options: ['Sam', 'Kim'] },
        ],
      },
    ]);
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport');
    focus(element, 'field-room').fire('click');
    expect(root(element).textContent).toContain('Key for automations: room');
    type(element, 'field-name', 'Place');
    focus(element, 'save').fire('click');
    await settle();
    expect(srv.sent.at(-1).fields.map((field) => [field.key, field.name])).toEqual([
      ['subject', 'Subject'],
      ['room', 'Place'],
      ['coach', 'Coach'],
    ]);
  });

  it('marks a field without a name or a choice without options at the field', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport/field/new');
    focus(element, 'save').fire('click');
    expect(byClass(root(element), 'wrong')[0].textContent).toContain('Give the field a name.');
    type(element, 'field-name', 'Boat');
    const kind = all(root(element), (n) => n.tagName === 'select')[0];
    kind.value = 'choice';
    kind.fire('change');
    focus(element, 'save').fire('click');
    const wrong = byClass(root(element), 'wrong');
    expect(wrong).toHaveLength(1);
    expect(wrong[0].textContent).toContain('A choice needs at least one option.');
    expect(srv.sent).toEqual([]);
  });

  it('moves a field at once with its key, and stops at the ends', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport/field/subject');
    focus(element, 'field-up').fire('click');
    focus(element, 'field-down').fire('click');
    expect(focus(element, 'field-down').attributes['aria-disabled']).toBe('true');
    await settle();
    expect(srv.sent).toEqual([
      {
        type: 'cunning_plan/type/save',
        key: 'sport',
        fields: [
          { key: 'room', name: 'Room', kind: 'area', options: [] },
          { key: 'subject', name: 'Subject', kind: 'text', options: [] },
        ],
      },
    ]);
    expect(focus(element, 'field-down').attributes['aria-disabled']).toBe('true');
    expect(focus(element, 'field-up').attributes['aria-disabled']).toBeUndefined();
    expect(root(element).textContent).toContain('Saved');
  });

  it('asks before it removes a field, then removes it and keeps the other keys', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport/field/subject');
    focus(element, 'field-remove').fire('click');
    const dialog = byRole(root(element), 'alertdialog')[0];
    expect(dialog.textContent).toContain('Remove the field Subject?');
    expect(focus(element, 'discard').textContent).toContain('Remove');
    expect(focus(element, 'discard').className).toBe('button danger');
    expect(focus(element, 'keep').textContent).toContain('Cancel');
    focus(element, 'keep').fire('click');
    await settle();
    expect(srv.sent).toEqual([]);
    focus(element, 'field-remove').fire('click');
    focus(element, 'discard').fire('click');
    expect(element.onNavigate).toHaveBeenLastCalledWith('types/sport');
    await settle();
    expect(srv.sent).toEqual([{ type: 'cunning_plan/type/save', key: 'sport', fields: [{ key: 'room', name: 'Room', kind: 'area', options: [] }] }]);
    expect(all(root(element), (n) => n.attributes?.['data-focus']?.startsWith('field-'))).toHaveLength(1);
    expect(root(element).textContent).toContain('Saved');
  });

  it('follows a new config while a form is clean, keeps the typed changes while dirty', () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport/looks');
    element.config = typesConfig(CALS, { sport: { ...SPORT, name: 'Sports' }, nap: PLAIN });
    expect(focus(element, 'name').value).toBe('Sports');
    type(element, 'name', 'Mine');
    element.config = typesConfig(CALS, { sport: { ...SPORT, name: 'Other' }, nap: PLAIN });
    expect(focus(element, 'name').value).toBe('Mine');
  });

  it('says the change is saved, not failed, when the calendars do not come back in time', async () => {
    const srv = server();
    const element = start(srv, '/setup/types/sport');
    const callWS = srv.callWS;
    element.hass = hass({
      callWS: vi.fn(async (msg) => {
        if (msg.type === 'cunning_plan/config') throw new Error('gone');
        return callWS(msg);
      }),
    });
    focus(element, 'routine').fire('click');
    await vi.advanceTimersByTimeAsync(20000);
    expect(root(element).textContent).toContain('Saved. Reload the page if the change does not show.');
    expect(byClass(root(element), 'problem')).toHaveLength(0);
    expect(element.onChanged).toHaveBeenCalledWith(null);
  });

  it('heads the calendars with their area name', () => {
    const element = start(server());
    element.route = { prefix: '/cunning_plan', path: '/setup/calendars' };
    expect(root(element).children[0].textContent).toContain('Calendars and people');
    // One box on its own page, with the way back above; nothing side by side.
    expect(root(element).children[0].className).toBe('way-back wide');
    expect(byClass(root(element), 'third')).toHaveLength(0);
    expect(byClass(root(element), 'types-layout')).toHaveLength(0);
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

describe('who sees the page (#205)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Invented users: one administrator and three others.
  const user = (id, name, extra = {}) => ({ id, name, admin: false, sees: true, pending: false, ...extra });
  const ROBIN = { id: 'u-robin', name: 'Robin', admin: true, sees: true, pending: false };
  const USERS = [ROBIN, user('u-alex', 'Alex'), user('u-sam', 'Sam'), user('u-mia', 'Mia')];
  const off = (...ids) => USERS.map((item) => (ids.includes(item.id) ? { ...item, sees: false } : item));
  const pageBox = (out) => all(out, (n) => n.attributes?.['aria-labelledby'] === 'page-title')[0];
  const whoRow = (out) => all(pageBox(out), (n) => n.attributes?.['data-focus'] === 'who')[0];
  const draw = (cfg, extra = {}, handlers = {}, hassExtra = {}) =>
    renderSettings(doc, settingsModel({ config: cfg, hass: hass(hassExtra), ...extra }), handlers);

  it('sums up who is switched off, in English and German', () => {
    const cases = [
      [USERS, 'Everyone', 'Alle'],
      [off('u-alex'), 'All but Alex', 'Alle ausser Alex'],
      [off('u-alex', 'u-sam'), 'All but Alex and Sam', 'Alle ausser Alex und Sam'],
      [[...off('u-alex', 'u-sam', 'u-mia'), user('u-lou', 'Lou')], 'All but 3', 'Alle ausser 3'],
      [off('u-alex', 'u-sam', 'u-mia'), 'Administrators only', 'Nur Admins'],
      [[ROBIN, user('u-alex', 'Alex', { sees: false })], 'Administrators only', 'Nur Admins'],
    ];
    for (const [users, en, de] of cases) {
      expect(viewerSummary(users, 'en')).toBe(en);
      expect(viewerSummary(users, 'de')).toBe(de);
    }
    // Only an administrator: nobody to switch off.
    expect(viewerSummary([ROBIN], 'en')).toBe('Everyone');
    expect(viewerSummary(null, 'en')).toBe(null);
    expect(viewerSummary(off('u-alex'), 'en', { lower: true })).toBe('all but Alex');
    expect(viewerSummary(USERS, 'en', { lower: true })).toBe(null);
  });

  it('has the row directly below "Show in the sidebar", with the summary, and opens its page', () => {
    const open = vi.fn();
    const out = draw(config(), { viewers: off('u-alex', 'u-sam') }, { open });
    const rows = byClass(pageBox(out), 'row');
    expect(byClass(rows[0], 'switch')[0].attributes['data-focus']).toBe('sidebar');
    expect(rows[1]).toBe(whoRow(out));
    expect(whoRow(out).tagName).toBe('button');
    expect(whoRow(out).children[0].children[0].text).toBe('Who sees the page');
    expect(byClass(whoRow(out), 'small')[0].textContent).toBe('All but Alex and Sam');
    expect(whoRow(out).children.at(-1).attributes.icon).toBe('mdi:chevron-right');
    whoRow(out).fire('click');
    expect(open).toHaveBeenCalledWith('who');
    const german = draw(config(), { viewers: USERS }, {}, { language: 'de', locale: { language: 'de' } });
    expect(whoRow(german).children[0].children[0].text).toBe('Wer die Seite sieht');
    expect(byClass(whoRow(german), 'small')[0].textContent).toBe('Alle');
  });

  it('is not shown to someone who is not an administrator, nor its page', () => {
    const out = draw(config(), { viewers: USERS }, {}, { user: { is_admin: false } });
    expect(whoRow(out)).toBeUndefined();
    const page = draw(config(), { section: 'who', viewers: USERS }, {}, { user: { is_admin: false } });
    expect(all(page, (n) => n.attributes?.role === 'switch')).toHaveLength(0);
    expect(sectionFromRoute({ path: '/setup/who' })).toBe('who');
  });

  const STATES = {
    'person.alex': { state: 'home', attributes: { friendly_name: 'Alex', user_id: 'u-alex' } },
    'person.sam': { state: 'home', attributes: { friendly_name: 'Sam', user_id: 'u-sam' } },
  };
  const CAL_CONFIG = () => ({ ...config(), calendars: { 'calendar.alex': { name: 'Alex', person: 'person.alex', color: '#c2185b' } } });

  it('has one row per user on /setup/who: the letter, an administrator without switch, the others with one', () => {
    const viewer = vi.fn();
    const back = vi.fn();
    const users = [ROBIN, user('u-alex', 'Alex'), user('u-sam', 'Sam', { sees: false, pending: true })];
    const out = draw(CAL_CONFIG(), { section: 'who', viewers: users }, { viewer, back }, { states: STATES });
    const head = byClass(out, 'way-back')[0];
    expect(all(head, (n) => n.tagName === 'h2')[0].textContent).toBe('Who sees the page');
    all(head, (n) => n.tagName === 'button')[0].fire('click');
    expect(back).toHaveBeenCalled();
    const box = all(out, (n) => n.tagName === 'section' && n.className === 'box wide')[0];
    const rows = box.children.filter((n) => String(n.className).split(' ').includes('row'));
    expect(rows.map((row) => row.className)).toEqual(['row', 'row setting', 'row setting']);
    // The administrator: "Administrator" below the name and "always" at the end.
    expect(byClass(rows[0], 'small')[0].textContent).toBe('Administrator');
    expect(rows[0].children.at(-1).className).toBe('value');
    expect(rows[0].children.at(-1).textContent).toBe('always');
    expect(all(rows[0], (n) => n.attributes?.role === 'switch')).toHaveLength(0);
    // The letters: Alex in the color of their calendar, Sam without one in gray, Robin without a person too.
    const letters = rows.map((row) => byClass(row, 'ring')[0]);
    expect(letters.map((node) => byClass(node, 'initial')[0].textContent)).toEqual(['R', 'A', 'S']);
    expect(viewerColor('u-alex', CAL_CONFIG(), { states: STATES })).toBe('#c2185b');
    expect(viewerColor('u-sam', CAL_CONFIG(), { states: STATES })).toBe('#546e7a');
    expect(viewerColor('u-robin', CAL_CONFIG(), { states: STATES })).toBe('#546e7a');
    // The switches are named after the users; Sam is not out of the sidebar yet.
    const switches = all(box, (n) => n.attributes?.role === 'switch');
    expect(switches.map((node) => [node.attributes['aria-label'], node.attributes['aria-checked']])).toEqual([
      ['Alex', 'true'],
      ['Sam', 'false'],
    ]);
    expect(byClass(rows[1], 'small')).toHaveLength(0);
    expect(byClass(rows[2], 'small')[0].textContent).toBe('Not in their sidebar yet: that happens when they next open Home Assistant.');
    switches[0].fire('click');
    expect(viewer).toHaveBeenCalledWith('u-alex', false);
    // The sentence, exactly, at the end of the box; and the answer below the box.
    expect(box.children.at(-1).className).toBe('small');
    expect(box.children.at(-1).textContent).toBe(
      'Who is switched off does not get this page: not in the sidebar and not by its address. Cards on dashboards stay as they are, and so does what Home Assistant lets this person see and change in the calendars themselves.',
    );
    expect(out.children.at(-1).attributes.role).toBe('status');
  });

  it('adds where their entry leads when the page replaces the standard calendar, and says it in German', () => {
    const replaced = draw(config({ sidebar: true, replace_calendar: true }), { section: 'who', viewers: USERS });
    expect(replaced.textContent).toContain('and change in the calendars themselves. Their calendar entry in the sidebar stays and opens the standard calendar.');
    // Without the sidebar nothing is replaced.
    const hidden = draw(config({ sidebar: false, replace_calendar: true }), { section: 'who', viewers: USERS });
    expect(hidden.textContent).not.toContain('Their calendar entry');
    // The switches stay usable with the sidebar off.
    expect(all(hidden, (n) => n.attributes?.role === 'switch').every((node) => node.attributes['aria-disabled'] === undefined)).toBe(true);
    const german = draw(config({ sidebar: true, replace_calendar: true }), { section: 'who', viewers: [ROBIN, user('u-alex', 'Alex', { sees: false, pending: true })] }, {}, { language: 'de', locale: { language: 'de' } });
    expect(german.textContent).toContain(
      'Wer ausgeschaltet ist, bekommt diese Seite nicht: nicht in der Seitenleiste und nicht über die Adresse. Karten auf Dashboards bleiben, wie sie sind, ebenso das, was Home Assistant dieser Person in den Kalendern selbst zu sehen und zu ändern erlaubt. Ihr Kalender-Eintrag in der Seitenleiste bleibt und öffnet den bisherigen Kalender.',
    );
    expect(german.textContent).toContain('Noch in der Seitenleiste: Das ändert sich, wenn diese Person Home Assistant das nächste Mal öffnet.');
    expect(german.textContent).toContain('Administrator');
    expect(german.textContent).toContain('immer');
    expect(all(german, (n) => n.tagName === 'h2')[0].textContent).toBe('Wer die Seite sieht');
  });

  function element(callWS, path = '/setup/who') {
    vi.stubGlobal('document', doc);
    const node = new CunningPlanSettings();
    node.attachShadow = () => (node.shadow = fakeNode('#shadow'));
    node.onNavigate = vi.fn();
    node.onDenied = vi.fn();
    node.connectedCallback();
    node.route = { prefix: '/cunning_plan', path };
    node.hass = hass({ callWS });
    node.config = config();
    return node;
  }
  const later = async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  };
  const switchOf = (node, id) => all(node._content, (n) => n.attributes?.['data-focus'] === `viewer-${id}`)[0];

  it('reads the users with the page and saves a switch at once, with this one change', async () => {
    let users = [ROBIN, user('u-alex', 'Alex')];
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/viewers') return { users };
      if (msg.type === 'cunning_plan/viewers/save') {
        users = users.map((item) => (item.id === msg.changes[0].user_id ? { ...item, sees: msg.changes[0].sees, pending: true } : item));
        return { users };
      }
      throw new Error(`unexpected ${msg.type}`);
    });
    const node = element(callWS);
    await later();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/viewers' });
    switchOf(node, 'u-alex').fire('click');
    await later();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/viewers/save', changes: [{ user_id: 'u-alex', sees: false }] });
    expect(switchOf(node, 'u-alex').attributes['aria-checked']).toBe('false');
    expect(node._content.textContent).toContain('Not in their sidebar yet');
    const answer = all(node._content, (n) => n.attributes?.role === 'status').at(-1);
    expect(answer.textContent).toContain('Saved');
  });

  it('puts the switch back and says why when the server refuses', async () => {
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/viewers') return { users: [ROBIN, user('u-alex', 'Alex')] };
      throw { code: 'invalid_format', message: 'Unknown user: u-alex' };
    });
    const node = element(callWS);
    await later();
    switchOf(node, 'u-alex').fire('click');
    await later();
    expect(switchOf(node, 'u-alex').attributes['aria-checked']).toBe('true');
    expect(byClass(node._content, 'problem')[0].textContent).toBe('Not saved: Unknown user: u-alex');
  });

  it('reads the users with the overview, for the summary of the row', async () => {
    const callWS = vi.fn(async () => ({ users: [ROBIN, user('u-alex', 'Alex', { sees: false })] }));
    const node = element(callWS, '/setup/overview');
    await later();
    expect(byClass(whoRow(node._content), 'small')[0].textContent).toBe('Administrators only');
  });
});
