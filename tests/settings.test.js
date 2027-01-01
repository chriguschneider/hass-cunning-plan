// The tab Setup of the calendar page (issue #119) in Node: no browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  routineMessage,
  routineRows,
  sectionFromRoute,
  sectionSummary,
  settingsMessage,
  settingsModel,
  settingsText,
  waitForConfig,
} from '../custom_components/cunning_plan/frontend/cunning-plan-settings.js';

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
      this.children.push(...nodes);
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

const doc = { createElement: fakeNode };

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
  it('names the open section from the address', () => {
    expect(sectionFromRoute({ path: '/setup/page' })).toBe('page');
    expect(sectionFromRoute({ path: '/setup/routine' })).toBe('routine');
    expect(sectionFromRoute({ path: '/setup' })).toBe(null);
    expect(sectionFromRoute({ path: '/today/page' })).toBe(null);
    expect(sectionFromRoute({ path: '/setup/nothing' })).toBe(null);
  });

  it('has the same texts in both languages', () => {
    expect(Object.keys(SETTINGS_TEXTS.de).sort()).toEqual(Object.keys(SETTINGS_TEXTS.en).sort());
    expect(settingsText('en', 'refused', { message: 'no' })).toBe('Not saved: no');
    expect(SETTINGS_TEXTS.en.routine_text).toBe(
      'These repeat nearly every day. Month and list sum them up in one line.',
    );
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
    expect(sectionSummary('routine', config(), 'en')).toBe('1 of 2 event types');
    expect(sectionSummary('routine', config({}, {}), 'en')).toBe('No event types yet');
    expect(sectionSummary('page', config({ first_tab: 'today' }), 'en')).toBe('Opens with: Today');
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
  it('draws the routine, then the page, on a wide screen', () => {
    const out = draw(config());
    expect(out.className).toBe('content settings');
    expect(out.children.map((node) => node.className)).toEqual(['box third', 'box wide']);
    const [routine] = out.children;
    expect(routine.textContent).toContain('These repeat nearly every day. Month and list sum them up in one line.');
    const switches = byRole(routine, 'switch');
    expect(switches.map((node) => node.attributes['aria-label'])).toEqual(['Mowing', 'Sleep']);
    expect(switches.map((node) => node.attributes['aria-checked'])).toEqual(['false', 'true']);
    expect(byClass(routine, 'round')).toHaveLength(2);
  });

  it('switches at once, and a switch asks the server for its type', () => {
    const toggle = vi.fn();
    const out = draw(config(), {}, { toggle });
    byRole(out, 'switch')[0].fire('click');
    expect(toggle).toHaveBeenCalledWith('mowing', true);
    byRole(out, 'switch')[1].fire('click');
    expect(toggle).toHaveBeenLastCalledWith('sleep', false);
  });

  it('has both roles in Page, and the note for each', () => {
    const out = draw(config());
    const page = out.children[1];
    const groups = byRole(page, 'radiogroup');
    expect(groups.map((node) => node.attributes['aria-label'])).toEqual(['Opens with', 'Who may change the settings']);
    expect(groups[0].children.map((node) => node.textContent)).toEqual(['Calendar', 'Today']);
    expect(groups[1].children.map((node) => node.textContent)).toEqual(['Only administrators', 'Everyone']);
    expect(groups[1].children.map((node) => node.attributes['aria-checked'])).toEqual(['true', 'false']);
    expect(page.textContent).toContain('Everyone who may change events');
  });

  it('shows the access choice disabled, with the reason, without the right to change it', () => {
    const pick = vi.fn();
    const out = draw(config({ can_edit_access: false }), {}, { pick });
    const group = byRole(out, 'radiogroup')[1];
    expect(group.children.map((node) => node.attributes['aria-disabled'])).toEqual(['true', 'true']);
    group.children[1].fire('click');
    expect(pick).not.toHaveBeenCalled();
    expect(out.textContent).toContain('Only an administrator can change this');
    expect(out.textContent).not.toContain('Everyone who may change events');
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

  it('shows the name field with the gray "Calendar" when empty, and the link only to administrators', () => {
    const out = draw(config());
    const input = all(out, (n) => n.tagName === 'input')[0];
    expect(input.value).toBe('');
    expect(input.attributes.placeholder).toBe('Calendar');
    expect(byClass(out, 'plain')).toHaveLength(1);
    const member = renderSettings(doc, settingsModel({ config: config(), hass: hass({ user: { is_admin: false } }) }));
    expect(byClass(member, 'plain')).toHaveLength(0);
  });

  it('is a list of sections when narrow, a section with a back arrow once opened', () => {
    const open = vi.fn();
    const back = vi.fn();
    const list = draw(config(), { narrow: true }, { open, back });
    expect(list.children.map((node) => node.className)).toEqual(['box rows wide']);
    const rows = byClass(list, 'row');
    expect(rows.map((row) => byClass(row, 'small')[0].textContent)).toEqual(['1 of 2 event types', 'Opens with: Calendar']);
    expect(rows[0].children.at(-1).attributes.icon).toBe('mdi:chevron-right');
    rows[1].fire('click');
    expect(open).toHaveBeenCalledWith('page');

    const section = draw(config(), { narrow: true, section: 'routine' }, { open, back });
    expect(section.children.map((node) => node.className)).toEqual(['back wide', 'box wide']);
    const button = byClass(section, 'round-only')[0];
    expect(button.attributes['aria-label']).toBe('Back');
    expect(section.children[0].textContent).toContain('Daily routine');
    button.fire('click');
    expect(back).toHaveBeenCalled();
  });

  it('writes every text with textContent', () => {
    const evil = { x: { key: 'x', name: '<img src=x onerror=alert(1)>', daily_routine: false } };
    const out = draw(config({ sidebar_title: '<b>' }, evil));
    expect(byRole(out, 'switch')[0].attributes['aria-label']).toBe('<img src=x onerror=alert(1)>');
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

  it('saves the name in the sidebar on leaving the field and with Enter', async () => {
    const callWS = vi.fn(async (msg) => config({ sidebar_title: msg.sidebar_title }).settings);
    const element = start(callWS);
    nameField(element).value = '  Family plan ';
    nameField(element).fire('change');
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', sidebar_title: 'Family plan' });
    expect(element.onChanged).toHaveBeenCalledWith(expect.objectContaining({ settings: expect.objectContaining({ sidebar_title: 'Family plan' }) }));
    expect(nameField(element).value).toBe('Family plan');

    nameField(element).value = 'Plan';
    nameField(element).fire('keydown', { key: 'Enter' });
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS).toHaveBeenLastCalledWith({ type: 'cunning_plan/settings/save', sidebar_title: 'Plan' });
  });

  it('saves an emptied name as empty, and nothing when it did not change', async () => {
    const callWS = vi.fn(async (msg) => config({ sidebar_title: msg.sidebar_title }).settings);
    const element = start(callWS, config({ sidebar_title: 'Family plan' }));
    nameField(element).value = '   ';
    nameField(element).fire('change');
    await Promise.resolve();
    await Promise.resolve();
    expect(callWS).toHaveBeenCalledWith({ type: 'cunning_plan/settings/save', sidebar_title: '' });
    expect(nameField(element).value).toBe('');
    callWS.mockClear();
    nameField(element).fire('change');
    await Promise.resolve();
    expect(callWS).not.toHaveBeenCalled();
  });

  it('says so and shows the saved name again when the server refuses the name', async () => {
    const callWS = vi.fn(async () => {
      throw { code: 'invalid_format', message: 'Name too long' };
    });
    const element = start(callWS, config({ sidebar_title: 'Plan' }));
    nameField(element).value = 'Something else';
    nameField(element).fire('change');
    await Promise.resolve();
    await Promise.resolve();
    const problem = byClass(content(element), 'problem')[0];
    expect(problem.textContent).toBe('Not saved: Name too long');
    expect(problem.attributes.role).toBe('alert');
    expect(nameField(element).value).toBe('Plan');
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
  });

  it('puts a refused switch back and says why', async () => {
    const callWS = vi.fn(async () => {
      throw { code: 'invalid_format', message: 'Type refused' };
    });
    const element = start(callWS);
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
  });

  it('says the change is saved, not failed, when the calendars do not come back in time', async () => {
    vi.useFakeTimers();
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'cunning_plan/type/save') return { key: 'mowing' };
      throw new Error('gone');
    });
    const element = start(callWS);
    byRole(content(element), 'switch')[0].fire('click');
    await vi.advanceTimersByTimeAsync(20000);
    const shown = content(element);
    expect(shown.textContent).toContain('Saved. Reload the page if the change does not show.');
    expect(byClass(shown, 'problem')).toHaveLength(0);
    expect(element.onChanged).toHaveBeenCalledWith(null);
  });

  it('shows the open section from the address', () => {
    const element = start(vi.fn());
    element.narrow = true;
    element.route = { prefix: '/cunning_plan', path: '/setup/page' };
    expect(element.section).toBe('page');
    expect(content(element).children[0].className).toBe('back wide');
    element.route = { prefix: '/cunning_plan', path: '/setup' };
    expect(content(element).children[0].className).toBe('box rows wide');
  });
});
