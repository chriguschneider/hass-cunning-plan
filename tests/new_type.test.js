// "New type" in the quick view (issue #67): the flow calls, the waiting for
// the reload and who sees the tile.
import { describe, expect, it } from 'vitest';
import {
  TYPE_WAIT_MS,
  allowSwitches,
  calendarsWithout,
  canCreateType,
  newQuick,
  quickChange,
  quickModel,
  renderQuick,
  errorText,
  sendRetrying,
  typeSaveMessage,
  waitForType,
} from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';

function fakeDocument() {
  const createElement = (tag) => ({
    tagName: tag,
    className: '',
    children: [],
    attributes: {},
    style: {},
    text: undefined,
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    get textContent() {
      return this.text ?? this.children.map((c) => c.textContent).join('');
    },
    set textContent(value) {
      this.text = String(value);
      this.children = [];
    },
  });
  return { createElement };
}

const walk = (node) => [node, ...node.children.flatMap(walk)];

const ALEX = 'calendar.alex';
const SAM = 'calendar.sam';
const TYPES = { sleep: { key: 'sleep', name: 'Sleep', fields: [] } };
const CALS = {
  [ALEX]: { name: 'Alex', types: [], default_type: null, control: true },
  [SAM]: { name: 'Sam', types: ['sleep'], default_type: null, control: true },
};
const base = { lang: 'en', locale: 'en-GB', timeZone: 'UTC', types: TYPES, calendars: CALS, events: [], offers: [] };
const admin = { ...base, canEdit: true };
const start = '2027-01-12 10:30:00';

const render = (quick, ctx) => walk(renderQuick(fakeDocument(), { ...quickModel(quick, ctx), sheet: false }, ctx));
const tiles = (ctx) => render(newQuick([ALEX], ctx, start), ctx).filter((n) => n.attributes['data-q'] === 'nt-open');

describe('new type from the quick view', () => {
  it('shows the tile by the right to change settings, not by role', () => {
    expect(canCreateType(admin)).toBe(true);
    expect(tiles(admin)).toHaveLength(1);
    // An administrator without the right, and a non-administrator with it.
    const denied = { ...admin, canEdit: false, hass: { user: { is_admin: true } } };
    expect(canCreateType(denied)).toBe(false);
    expect(tiles(denied)).toHaveLength(0);
    const everyone = { ...admin, hass: { user: { is_admin: false } } };
    expect(canCreateType(everyone)).toBe(true);
    expect(tiles(everyone)).toHaveLength(1);
    expect(tiles({ ...admin, canEdit: undefined })).toHaveLength(0);
  });

  it('opens a form that keeps its input next to the event, and cancels', () => {
    let quick = newQuick([ALEX], admin, start);
    quick = quickChange(quick, { act: 'summary', value: 'Dentist' }, admin);
    quick = quickChange(quick, { act: 'nt-open' }, admin);
    quick = quickChange(quick, { act: 'nt-name', value: 'Mowing' }, admin);
    quick = quickChange(quick, { act: 'nt-color', value: '#00ff00' }, admin);
    expect(quick.newType).toMatchObject({ name: 'Mowing', color: '#00ff00' });
    expect(quick.summary).toBe('Dentist');
    const texts = render(quick, admin).map((n) => n.textContent);
    expect(texts.some((text) => text.includes('Setup on the calendar page'))).toBe(true);
    expect(quickChange(quick, { act: 'nt-cancel' }, admin).newType).toBeNull();
  });

  it('sends name, symbol, color and the calendars to allow in one message', () => {
    const open = (chosen, act) => {
      let quick = { ...newQuick([ALEX, SAM], admin, start), chosen };
      quick = quickChange(quick, { act: 'nt-open' }, admin);
      return act ? act(quick) : quick;
    };
    const set = (quick, act, value) => quickChange(quick, { act, value }, admin);
    expect(typeSaveMessage(open([ALEX]), admin)).toBeNull();
    let quick = set(set(set(open([ALEX, SAM]), 'nt-name', ' Mowing '), 'nt-icon', 'mdi:flower'), 'nt-color', '#ff8800');
    // Alex has no limit and needs no switch; Sam limits his types.
    expect(allowSwitches(quick, admin)).toEqual([{ entity: SAM, name: 'Sam', on: true }]);
    expect(typeSaveMessage(quick, admin)).toEqual({
      type: 'cunning_plan/type/save',
      name: 'Mowing',
      icon: 'mdi:flower',
      color: '#ff8800',
      allow_in: [SAM],
    });
    quick = set(quick, 'nt-allow', SAM);
    expect(allowSwitches(quick, admin)[0].on).toBe(false);
    expect(typeSaveMessage(quick, admin).allow_in).toEqual([]);
    quick = set(quick, 'nt-allow', SAM);
    expect(typeSaveMessage(quick, admin).allow_in).toEqual([SAM]);
    // Nothing is sent for a symbol and color left alone; no switch without a limited calendar.
    const plain = set(open([ALEX]), 'nt-name', 'Mowing');
    expect(typeSaveMessage(plain, admin)).toEqual({ type: 'cunning_plan/type/save', name: 'Mowing', allow_in: [] });
    expect(allowSwitches(plain, admin)).toEqual([]);
  });

  it('draws one switch per limited calendar, on by default', () => {
    const quick = quickChange({ ...newQuick([ALEX, SAM], admin, start), chosen: [ALEX, SAM] }, { act: 'nt-open' }, admin);
    const switches = render(quick, admin).filter((n) => n.attributes['data-q'] === 'nt-allow');
    expect(switches).toHaveLength(1);
    expect(switches[0].attributes.checked).toBe('');
    const texts = render(quick, admin).map((n) => n.textContent);
    expect(texts).toContain('Also allow it for Sam');
    const off = quickChange(quick, { act: 'nt-allow', value: SAM }, admin);
    expect(render(off, admin).find((n) => n.attributes['data-q'] === 'nt-allow').attributes.checked).toBeUndefined();
  });

  it('draws the check box as a row with its text, not as a text field', () => {
    const quick = quickChange({ ...newQuick([ALEX, SAM], admin, start), chosen: [ALEX, SAM] }, { act: 'nt-open' }, admin);
    const nodes = render(quick, admin);
    const box = nodes.find((n) => n.attributes['data-q'] === 'nt-allow');
    expect(box.className).not.toContain('quick-input');
    const row = nodes.find((n) => n.tagName === 'label' && n.children.includes(box));
    expect(row).toBeDefined();
    expect(row.textContent).toBe('Also allow it for Sam');
  });

  it('uses the pickers once they are loaded, and the plain fields before', () => {
    const quick = quickChange(newQuick([ALEX], admin, start), { act: 'nt-open' }, admin);
    expect(render(quick, admin).some((n) => n.attributes['data-q'] === 'nt-icon')).toBe(true);
    const picked = [];
    const pickers = {
      renderSymbolPicker: (doc, options) => {
        picked.push(['symbol', options.value]);
        return doc.createElement('div');
      },
      renderColorPicker: (doc, options) => {
        picked.push(['color', options.value]);
        return doc.createElement('div');
      },
    };
    const ctx = { ...admin, pickers };
    const nodes = render(quick, ctx);
    expect(nodes.some((n) => n.attributes['data-q'] === 'nt-icon')).toBe(false);
    expect(picked).toEqual([
      ['symbol', ''],
      ['color', ''],
    ]);
    expect(quickChange(quick, { act: 'nt-query', value: 'flo' }, admin).newType.query).toBe('flo');
  });

  it('waits for the new type and the calendars, and gives up after the timeout', async () => {
    const answers = [
      { types: {}, calendars: {} },
      null,
      { types: { sleep: {}, mowing: {} }, calendars: { [ALEX]: {} } },
      { types: { sleep: {}, mowing: {} }, calendars: { [ALEX]: {}, [SAM]: {} } },
    ];
    let time = 0;
    const clock = { now: () => time, sleep: async (ms) => void (time += ms) };
    const send = async () => {
      const answer = answers.shift();
      if (!answer) throw new Error('reloading');
      return answer;
    };
    const found = await waitForType(send, 'mowing', [ALEX, SAM], clock);
    expect(found.key).toBe('mowing');
    expect(time).toBe(3000);

    time = 0;
    const never = async () => ({ types: { sleep: {} }, calendars: {} });
    expect(await waitForType(never, 'mowing', [ALEX], clock)).toBeNull();
    expect(time).toBeGreaterThanOrEqual(TYPE_WAIT_MS - 1000);
    expect(time).toBeLessThanOrEqual(TYPE_WAIT_MS);
  });

  it('names the calendars whose limit leaves the new type out', () => {
    const ctx = { ...base, types: { ...TYPES, mowing: { key: 'mowing', name: 'Mowing' } } };
    const quick = { ...newQuick([ALEX, SAM], ctx, start), chosen: [ALEX, SAM] };
    expect(calendarsWithout(quick, 'mowing', ctx)).toEqual(['Sam']);
    expect(calendarsWithout(quick, 'sleep', ctx)).toEqual([]);
  });
});

describe('sendRetrying (#222)', () => {
  const NOT_LOADED = { code: 'not_found', message: 'Cunning Plan is not loaded' };
  const fast = { sleep: async () => {}, interval: 1 };

  function channel({ refusals = 1, error = NOT_LOADED, configAfter = 0 } = {}) {
    const sent = [];
    let asked = 0;
    const send = async (msg) => {
      sent.push(msg);
      if (msg.type === 'cunning_plan/config') {
        asked += 1;
        if (asked <= configAfter) throw error;
        return { settings: {} };
      }
      if (refusals > 0) {
        refusals -= 1;
        throw error;
      }
      return { ok: true };
    };
    return { send, sent };
  }

  it('waits for the config and sends the same message once more', async () => {
    const ch = channel({ configAfter: 2 });
    const message = { type: 'cunning_plan/type/save', name: 'Sport' };
    await expect(sendRetrying(ch.send, message, fast)).resolves.toEqual({ ok: true });
    expect(ch.sent.filter((m) => m === message)).toHaveLength(2);
  });

  it('gives up after a second refusal, and when the config does not come back', async () => {
    const message = { type: 'cunning_plan/type/save' };
    const twice = channel({ refusals: 9 });
    await expect(sendRetrying(twice.send, message, fast)).rejects.toBe(NOT_LOADED);
    expect(twice.sent.filter((m) => m === message)).toHaveLength(2);
    let clock = 0;
    const never = channel({ refusals: 9, configAfter: 99 });
    await expect(
      sendRetrying(never.send, message, {
        sleep: async () => {
          clock += 1000;
        },
        now: () => clock,
      }),
    ).rejects.toBe(NOT_LOADED);
    expect(never.sent.filter((m) => m === message)).toHaveLength(1);
  });

  it('does not retry other refusals', async () => {
    for (const error of [
      { code: 'unauthorized', message: 'no' },
      { code: 'unknown_type', message: 'No such type' },
      { code: 'unknown_calendar', message: 'No such calendar' },
      { code: 'not_found', message: 'No such thing' },
    ]) {
      const ch = channel({ error, refusals: 9 });
      await expect(sendRetrying(ch.send, { type: 'x' }, fast)).rejects.toBe(error);
      expect(ch.sent).toHaveLength(1);
    }
  });

  it('words the refusal in en and de', () => {
    expect(errorText(NOT_LOADED, 'en')).toBe('Cunning Plan is still loading. Try again in a moment.');
    expect(errorText(NOT_LOADED, 'de')).toBe('Cunning Plan lädt noch. Versuch es gleich noch einmal.');
  });
});
