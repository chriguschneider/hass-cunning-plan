// The form for a new event is brought to its new state on a redraw, never
// built anew: the field being typed in and the button being pressed stay.
import { describe, expect, it } from 'vitest';
import { keepListKey, newQuick, quickChange, quickModel, renderQuick, syncNode } from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';

/** The few parts of the DOM that the form and its redraw use. */
class Node {
  constructor(name) {
    this.localName = name;
    this.tagName = name;
    this.nodeType = name === '#text' ? 3 : 1;
    this.map = new Map();
    this.childNodes = [];
    this.parent = null;
    this.moved = 0;
    this.style = { setProperty: () => {} };
    if (['input', 'select', 'textarea'].includes(name)) Object.assign(this, { value: '', checked: false });
  }
  get attributes() {
    return [...this.map].map(([name, value]) => ({ name, value }));
  }
  getAttribute(name) {
    return this.map.get(name) ?? null;
  }
  hasAttribute(name) {
    return this.map.has(name);
  }
  setAttribute(name, value) {
    this.map.set(name, String(value));
  }
  removeAttribute(name) {
    this.map.delete(name);
  }
  get className() {
    return this.getAttribute('class') ?? '';
  }
  set className(value) {
    this.setAttribute('class', value);
  }
  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1);
  }
  get textContent() {
    return this.nodeType === 3 ? this.data : this.childNodes.map((n) => n.textContent).join('');
  }
  set textContent(value) {
    if (this.nodeType === 3) this.data = value;
    else {
      const text = new Node('#text');
      text.data = String(value);
      this.childNodes = [];
      this.appendChild(text);
    }
  }
  remove() {
    if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((n) => n !== this);
    this.parent = null;
    this.moved += 1;
  }
  insertBefore(child, before) {
    child.remove();
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(at, 0, child);
    child.parent = this;
  }
  appendChild(child) {
    this.insertBefore(child, null);
    return child;
  }
  append(...children) {
    children.forEach((child) => this.appendChild(child));
  }
  querySelector(selector) {
    const name = selector.slice(1, -1);
    return all(this).slice(1).find((n) => n.hasAttribute?.(name)) ?? null;
  }
}

const all = (node) => [node, ...node.childNodes.flatMap(all)];
const doc = { createElement: (name) => new Node(name) };
const ALEX = 'calendar.alex';
const CTX = {
  lang: 'en',
  locale: 'en-GB',
  timeZone: 'Europe/Zurich',
  hour12: false,
  types: { school: { key: 'school', name: 'School', icon: 'mdi:school', color: '#3f51b5', fields: [] } },
  calendars: { [ALEX]: { name: 'Alex', types: ['school'], default_type: 'school', control: true } },
  looks: [{ entity: ALEX, name: 'Alex', color: '#3f51b5' }],
  hass: { states: { [ALEX]: { state: 'off', attributes: { friendly_name: 'Alex', supported_features: 7 } } }, entities: {} },
  events: [],
  offers: [],
};
const draw = (quick) => renderQuick(doc, { ...quickModel(quick, CTX), sheet: false }, CTX);
const control = (box, act, name = null) =>
  all(box).find((n) => n.getAttribute?.('data-q') === act && (!name || n.localName === name));
const steps = (quick, ...changes) => changes.reduce((q, [act, value]) => quickChange(q, { act, value }, CTX), quick);

describe('redraw of the form for a new event', () => {
  const quick = newQuick([ALEX], CTX, '2027-01-12 10:30:00');

  it('keeps a date being typed in, also when rows come and go', () => {
    const box = draw(quick);
    const date = control(box, 'day', 'input');
    date.moved = 0;
    // Chrome reports the month alone; the day is not typed yet.
    date.value = '2027-11-12';
    syncNode(box, draw(steps(quick, ['day', '2027-11-12'], ['repeat', 'weekly'])), date);
    expect(control(box, 'day', 'input')).toBe(date);
    expect(date.moved).toBe(0);
    expect(control(box, 'weekday')).toBeTruthy();
  });

  it('leaves a half-typed date alone and knows what the form holds', () => {
    const box = draw(quick);
    const date = control(box, 'day', 'input');
    date.value = '';
    syncNode(box, draw(quick), date);
    expect(date.value).toBe('');
    expect(date.settled).toBe('2027-01-12');
    syncNode(box, draw(quick), null);
    expect(date.value).toBe('2027-01-12');
  });

  it('keeps Save when a number changes, so the click that leaves the field counts', () => {
    const series = steps(quick, ['repeat', 'monthly'], ['more'], ['ends', 'count']);
    const box = draw(series);
    const save = control(box, 'save');
    const count = control(box, 'count');
    save.moved = 0;
    syncNode(box, draw(steps(series, ['count', '3'])), count);
    expect(control(box, 'save')).toBe(save);
    expect(save.moved).toBe(0);
    expect(count.value).toBe('3');
  });

  it('ends in the same state as a form drawn anew', () => {
    const describeNode = (n) =>
      n.nodeType === 3 ? n.data : [n.localName, [...n.map].sort(), n.value, n.checked, n.childNodes.map(describeNode)];
    const states = [
      quick,
      steps(quick, ['day', '2027-01-31'], ['repeat', 'monthly'], ['more']),
      steps(quick, ['all_day'], ['repeat', 'weekly'], ['more'], ['ends', 'until'], ['until', '2027-03-01']),
      steps(quick, ['time', '23:45'], ['length', 30]),
      { ...quick, busy: true },
      { ...quick, error: 'Not saved' },
      quick,
    ];
    const box = draw(states[0]);
    for (const state of states) {
      syncNode(box, draw(state), null);
      expect(describeNode(box)).toEqual(describeNode(draw(state)));
    }
  });

  it('always takes a part with listeners of its own anew', () => {
    const [box, fresh] = [0, 1].map(() => {
      const outer = doc.createElement('div');
      const part = doc.createElement('div');
      part.setAttribute('data-redraw', '');
      outer.appendChild(part);
      return outer;
    });
    const part = fresh.childNodes[0];
    syncNode(box, fresh);
    expect(box.childNodes).toEqual([part]);
  });
});

it('keeps a letter typed in a select list from Home Assistant shortcuts', () => {
  const stopped = (key, localName) => {
    let stop = false;
    keepListKey({ key, target: { localName }, stopPropagation: () => (stop = true) });
    return stop;
  };
  expect(stopped('a', 'select')).toBe(true);
  expect(stopped('Escape', 'select')).toBe(false);
  expect(stopped('a', 'button')).toBe(false);
});
