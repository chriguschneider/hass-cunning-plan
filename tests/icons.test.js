// The icon set of the sidebar entry (#139), in Node with stand-ins for the frontend.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  ICONS,
  ICON_SET,
  getIcon,
  install,
  knownHidden,
  redrawEntry,
  sendKnown,
} from '../custom_components/cunning_plan/frontend/cunning-plan-icons.js';

const MODULE = 'custom_components/cunning_plan/frontend/cunning-plan-icons.js';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// An element that finds exactly one selector, in its light or its shadow DOM.
const finds = (selector, found) => ({ querySelector: (s) => (s === selector ? found : null) });
const host = (selector, found) => ({ shadowRoot: finds(selector, found) });

const sidebarIcon = (icon) =>
  finds(
    'home-assistant',
    host(
      'home-assistant-main',
      host('ha-sidebar', host('#sidebar-panel-cunning_plan ha-icon', icon)),
    ),
  );

const haIcon = () => {
  const seen = [];
  const icon = {
    _icon: 'cunning_plan:cunning_plan',
    get icon() {
      return this._icon;
    },
    set icon(value) {
      seen.push(value);
      this._icon = value;
    },
    get updateComplete() {
      seen.push('updateComplete');
      return Promise.resolve(true);
    },
  };
  return { icon, seen };
};

describe('the icon set', () => {
  it('draws the symbol of repo-standard, path for path', () => {
    const svg = read('tests/fixtures/cunning-plan-sidebar.svg');
    const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
    expect(paths).toHaveLength(1);
    expect(ICONS.cunning_plan.path).toBe(paths[0]);
    // One colour: no second path, and the viewBox of the drawing is the default.
    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(svg).not.toContain('opacity');
    expect(Object.keys(ICONS)).toEqual(['cunning_plan']);
    expect(ICONS.cunning_plan.secondaryPath).toBeUndefined();
    expect(ICONS.cunning_plan.viewBox).toBeUndefined();
  });

  it('gives the symbol, and nothing for an unknown name', async () => {
    expect(ICON_SET).toBe('cunning_plan');
    expect(await getIcon('cunning_plan')).toBe(ICONS.cunning_plan);
    // ha-icon reads the fields; an object without a path draws nothing, quietly.
    const unknown = await getIcon('turnip');
    expect(unknown).toEqual({});
    expect(unknown.path).toBeUndefined();
  });

  it('keeps the sets of others', async () => {
    const other = { getIcon: async () => ({ path: 'M0 0' }) };
    const win = { customIcons: { other } };
    await install(win);
    expect(win.customIcons.other).toBe(other);
    expect(win.customIcons.cunning_plan.getIcon).toBe(getIcon);

    const bare = {};
    await install(bare);
    expect(Object.keys(bare.customIcons)).toEqual(['cunning_plan']);
  });

  it('imports nothing and draws no number', () => {
    const source = read(MODULE);
    expect(source).not.toMatch(/^\s*import\b/m);
    expect(source).not.toMatch(/\bimport\s*\(/);
    // Always the same symbol: no state, no badge, no change of the sidebar.
    // (`hass` is read only to send the hidden pages, #204.)
    expect(source).not.toMatch(/badge|appendChild|insertBefore|innerHTML|states\b/);
  });
});

describe('an entry that is drawn already', () => {
  it('gets its symbol: another one, a finished update, and back', async () => {
    const { icon, seen } = haIcon();
    await redrawEntry(sidebarIcon(icon));
    expect(seen).toEqual(['mdi:calendar-check', 'updateComplete', 'cunning_plan:cunning_plan']);
    expect(icon.icon).toBe('cunning_plan:cunning_plan');
  });

  it('is redrawn when the set is installed', async () => {
    const { icon, seen } = haIcon();
    await install({ document: sidebarIcon(icon) });
    expect(seen).toHaveLength(3);
  });

  it('with any part of the way missing, nothing happens and nothing throws', async () => {
    const { icon, seen } = haIcon();
    const ways = [
      undefined,
      null,
      {},
      finds('home-assistant', null),
      finds('home-assistant', {}),
      finds('home-assistant', host('home-assistant-main', null)),
      finds('home-assistant', host('home-assistant-main', {})),
      finds('home-assistant', host('home-assistant-main', host('ha-sidebar', null))),
      finds('home-assistant', host('home-assistant-main', host('ha-sidebar', {}))),
      sidebarIcon(null),
    ];
    for (const doc of ways) {
      await expect(redrawEntry(doc)).resolves.toBeUndefined();
      await expect(install({ document: doc })).resolves.toBeUndefined();
    }
    expect(seen).toEqual([]);
    expect(icon.icon).toBe('cunning_plan:cunning_plan');
  });

  it('without updateComplete still sets the symbol back', async () => {
    const icon = { icon: 'cunning_plan:cunning_plan' };
    await redrawEntry(sidebarIcon(icon));
    expect(icon.icon).toBe('cunning_plan:cunning_plan');
  });

  it('uses no timer and no observer', () => {
    const source = read(MODULE);
    // The only timer is the wait of sendKnown (#204).
    expect(source.match(/setTimeout/g)).toHaveLength(1);
    expect(source).not.toMatch(/setInterval|requestAnimationFrame|Observer/);
    const spy = vi.spyOn(globalThis, 'setTimeout');
    redrawEntry(sidebarIcon(haIcon().icon));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

// The browser's own hidden pages for the server (#204).
const storage = (value) => ({ getItem: (key) => (key === 'sidebarHiddenPanels' ? value : null) });
const appWith = (hass) => ({ querySelector: (s) => (s === 'home-assistant' ? { hass } : null) });

describe('the hidden pages of this browser', () => {
  it('are read from localStorage, [] when missing or not valid', () => {
    expect(knownHidden(storage('["energy","logbook"]'))).toEqual(['energy', 'logbook']);
    expect(knownHidden(storage(null))).toEqual([]);
    expect(knownHidden(storage('not json'))).toEqual([]);
    expect(knownHidden(storage('{"a":1}'))).toEqual([]);
    expect(knownHidden(storage('["energy",3]'))).toEqual(['energy']);
    expect(knownHidden(undefined)).toEqual([]);
    expect(knownHidden({ getItem: () => { throw new Error('denied'); } })).toEqual([]);
  });

  it('are sent once, as soon as the frontend is there', async () => {
    const sent = [];
    const hass = { callWS: async (msg) => sent.push(msg) };
    let calls = 0;
    const doc = { querySelector: (s) => (s === 'home-assistant' && ++calls > 2 ? { hass } : null) };
    const sleep = vi.fn(async () => {});
    const win = { document: doc, localStorage: storage('["energy"]') };
    expect(await sendKnown(win, { sleep })).toBe(true);
    expect(sent).toEqual([{ type: 'cunning_plan/entry', known: ['energy'] }]);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('send [] without a list, and ignore an error of the server', async () => {
    const sent = [];
    const hass = { callWS: async (msg) => { sent.push(msg); throw new Error('unknown_command'); } };
    expect(await sendKnown({ document: appWith(hass) }, { sleep: async () => {} })).toBe(true);
    expect(sent).toEqual([{ type: 'cunning_plan/entry', known: [] }]);
  });

  it('give up quietly after a few tries', async () => {
    const sleep = vi.fn(async () => {});
    expect(await sendKnown({ document: appWith(undefined) }, { tries: 3, sleep })).toBe(false);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('do nothing without a document, as in Node', async () => {
    const sleep = vi.fn(async () => {});
    expect(await sendKnown({}, { sleep })).toBe(false);
    expect(await sendKnown(undefined, { sleep })).toBe(false);
    expect(sleep).not.toHaveBeenCalled();
  });
});
