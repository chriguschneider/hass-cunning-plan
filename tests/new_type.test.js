// "New type" in the quick view (issue #67): the flow calls, the waiting for
// the reload and who sees the tile.
import { describe, expect, it } from 'vitest';
import {
  TYPE_FLOW_PATH,
  TYPE_WAIT_MS,
  calendarsWithout,
  canCreateType,
  newQuick,
  quickChange,
  quickModel,
  renderQuick,
  runTypeFlow,
  typeFlowInput,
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
const admin = { ...base, hass: { user: { is_admin: true } }, entryId: 'entry1' };
const start = '2027-01-12 10:30:00';

const render = (quick, ctx) => walk(renderQuick(fakeDocument(), { ...quickModel(quick, ctx), sheet: false }, ctx));
const tiles = (ctx) => render(newQuick([ALEX], ctx, start), ctx).filter((n) => n.attributes['data-q'] === 'nt-open');

describe('new type from the quick view', () => {
  it('shows the tile to administrators with an entry id only', () => {
    expect(canCreateType(admin)).toBe(true);
    expect(tiles(admin)).toHaveLength(1);
    const other = { ...admin, hass: { user: { is_admin: false } } };
    expect(canCreateType(other)).toBe(false);
    expect(tiles(other)).toHaveLength(0);
    expect(canCreateType({ ...admin, entryId: null })).toBe(false);
    expect(tiles({ ...admin, entryId: undefined })).toHaveLength(0);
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
    expect(texts.some((text) => text.includes('integration page'))).toBe(true);
    expect(quickChange(quick, { act: 'nt-cancel' }, admin).newType).toBeNull();
  });

  it('sends name, icon and color to the flow in two calls', async () => {
    expect(typeFlowInput({ name: '  ', icon: '', color: '' })).toBeNull();
    const input = typeFlowInput({ name: ' Mowing ', icon: 'mdi:flower', color: '#ff8800' });
    expect(input).toEqual({ name: 'Mowing', icon: 'mdi:flower', color: [255, 136, 0] });
    expect(typeFlowInput({ name: 'Mowing', icon: '', color: '' })).toEqual({ name: 'Mowing' });
    const calls = [];
    const api = async (method, path, body) => {
      calls.push([method, path, body]);
      return path === TYPE_FLOW_PATH ? { type: 'form', flow_id: 'f1' } : { type: 'create_entry' };
    };
    expect(await runTypeFlow(api, 'entry1', input)).toEqual({ status: 'created' });
    expect(calls).toEqual([
      ['POST', TYPE_FLOW_PATH, { handler: ['entry1', 'event_type'] }],
      ['POST', `${TYPE_FLOW_PATH}/f1`, input],
    ]);
  });

  it('reports an error of the flow and keeps the flow open for another try', async () => {
    const api = async (method, path) =>
      path === TYPE_FLOW_PATH ? { type: 'form', flow_id: 'f1' } : { type: 'form', errors: { name: 'invalid' } };
    expect(await runTypeFlow(api, 'entry1', { name: 'x' })).toEqual({ status: 'form', flowId: 'f1', error: 'invalid' });
    const paths = [];
    const again = async (method, path) => {
      paths.push(path);
      return { type: 'create_entry' };
    };
    await runTypeFlow(again, 'entry1', { name: 'x' }, 'f1');
    expect(paths).toEqual([`${TYPE_FLOW_PATH}/f1`]);
    const refused = async () => {
      throw { body: { message: 'Unauthorized' } };
    };
    expect(await runTypeFlow(refused, 'entry1', { name: 'x' })).toEqual({ status: 'error', error: 'Unauthorized' });
  });

  it('waits for the new type and the calendars, and gives up after the timeout', async () => {
    const known = new Set(['sleep']);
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
    const found = await waitForType(send, known, [ALEX, SAM], clock);
    expect(found.key).toBe('mowing');
    expect(time).toBe(3000);

    time = 0;
    const never = async () => ({ types: { sleep: {} }, calendars: {} });
    expect(await waitForType(never, known, [ALEX], clock)).toBeNull();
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
