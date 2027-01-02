// Provisional events of other calendars (#226): status `tentative`.
import { describe, expect, it } from 'vitest';
import {
  calendarLooks,
  eventDetails,
  eventLabel,
  eventView,
  isProvisional,
  mergeEvents,
  normalizeEvent,
  renderBlock,
  renderDetails,
  renderDayRows,
  renderEvent,
  renderMonth,
  viewPeriod,
} from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';

const TZ = 'Europe/Zurich';
const EN = { lang: 'en', locale: 'en-GB', timeZone: TZ, hour12: false };
const DE = { lang: 'de', locale: 'de-CH', timeZone: TZ, hour12: false };
const MINE = 'calendar.alex';
const HOLIDAYS = 'calendar.holidays';
const SCHOOL = 'calendar.school';
const TYPES = { sleep: { key: 'sleep', name: 'Sleep', icon: 'mdi:sleep', color: '#3f51b5', fields: [] } };
const OURS = { [MINE]: { name: 'Alex calendar', person: 'person.alex', control: true } };
const HASS = { states: { 'person.alex': { state: 'home', attributes: { friendly_name: 'Alex' } } } };
const LOOKS = calendarLooks([{ entity: MINE }, { entity: HOLIDAYS }, { entity: SCHOOL }], OURS, HASS, {
  [HOLIDAYS]: { name: 'Holidays' },
  [SCHOOL]: { name: 'School' },
});
const BEFORE = new Date('2027-01-12T07:30:00Z'); // 08:30, before the events
const AFTER = new Date('2027-01-12T12:00:00Z'); // 13:00, after them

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

let count = 0;
function on(entity, raw = {}) {
  return normalizeEvent(
    {
      uid: `u${++count}`,
      summary: 'Dentist',
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      ...raw,
    },
    entity,
    TZ,
  );
}
const indexed = (events) => events.map((e, index) => Object.assign(e, { index }));
const ctxAt = (now, extra = {}) => ({
  ...EN,
  now,
  today: '2027-01-12',
  types: TYPES,
  hass: HASS,
  calendars: OURS,
  looks: LOOKS,
  showCalendar: true,
  views: ['month', 'week', 'days', 'day', 'list'],
  ...extra,
});

describe('normalizeEvent reads status', () => {
  it('reads tentative; confirmed, missing and unknown values change nothing', () => {
    expect(on(HOLIDAYS, { status: 'tentative' }).tentative).toBe(true);
    for (const status of ['confirmed', undefined, null, 'cancelled', 'TENTATIVE', 1, {}]) {
      expect(on(HOLIDAYS, { status }).tentative).toBe(false);
    }
  });
});

describe('a provisional event', () => {
  const view = (now, extra, raw = { status: 'tentative' }) => {
    const [event] = indexed([on(HOLIDAYS, raw)]);
    return eventView(event, ctxAt(now, extra));
  };

  it('is dotted and never filled, also once it is over, in block, chip and month', () => {
    for (const now of [BEFORE, AFTER]) {
      const v = view(now);
      expect(v.provisional).toBe(true);
      expect(v.filled).toBe(false);
      for (const className of ['block', 'chip']) {
        const node = renderBlock(fakeDocument(), v, className);
        expect(node.attributes['data-fill']).toBe('outline');
        expect(node.attributes).toHaveProperty('data-provisional');
        expect(node.style.borderStyle).toBe('dotted');
        expect(node.style.backgroundColor).toBeUndefined();
      }
      const [event] = indexed([on(HOLIDAYS, { status: 'tentative' })]);
      const month = walk(renderMonth(fakeDocument(), viewPeriod('month', '2027-01-12', { firstWeekday: 1 }), [event], ctxAt(now)));
      const line = month.find((n) => n.className === 'month-event');
      expect(line.style.borderStyle).toBe('dotted');
      expect(line.attributes['data-fill']).toBe('outline');
    }
  });

  it('is dotted in the list row and says the word as a tag', () => {
    const row = renderEvent(fakeDocument(), view(AFTER));
    const tag = walk(row).find((n) => String(n.className).includes('tag-provisional'));
    expect(tag.textContent).toBe('Provisional');
    expect(walk(row).find((n) => n.className === 'type-badge').style.borderStyle).toBe('dotted');
    expect(row.attributes['aria-label']).toContain('Provisional');
    expect(row.attributes['aria-label']).not.toContain('Happened');
  });

  it('is part of the accessible name of blocks, chips and month entries, in English and German', () => {
    for (const [lang, word] of [
      [EN, 'Provisional'],
      [DE, 'Provisorisch'],
    ]) {
      const v = view(BEFORE, lang);
      expect(eventLabel(v)).toContain(word);
      for (const className of ['block', 'chip']) {
        expect(renderBlock(fakeDocument(), v, className).attributes['aria-label']).toContain(word);
      }
      const [event] = indexed([on(HOLIDAYS, { status: 'tentative' })]);
      const month = walk(renderMonth(fakeDocument(), viewPeriod('month', '2027-01-12', { firstWeekday: 1 }), [event], ctxAt(BEFORE, lang)));
      expect(month.find((n) => n.className === 'month-event').attributes['aria-label']).toContain(word);
    }
  });

  it('says the word in the opened event, in English and German', () => {
    for (const [lang, word] of [
      [EN, 'Provisional'],
      [DE, 'Provisorisch'],
    ]) {
      const all = indexed([on(HOLIDAYS, { status: 'tentative' })]);
      const ctx = ctxAt(AFTER, { ...lang, all });
      const details = eventDetails(all[0], ctx);
      expect(details.provisional).toBe(true);
      const nodes = walk(renderDetails(fakeDocument(), details, ctx));
      expect(nodes.find((n) => String(n.className).includes('tag-provisional')).textContent).toBe(word);
      const head = nodes.find((n) => n.className === 'details-block');
      expect(head.style.borderStyle).toBe('dotted');
    }
  });

  it('says the word in a list of days', () => {
    const [event] = indexed([on(HOLIDAYS, { status: 'tentative' })]);
    const { nodes } = renderDayRows(fakeDocument(), { day: '2027-01-12', isToday: true, events: [event] }, ctxAt(AFTER));
    expect(walk(nodes[0]).some((n) => n.textContent === 'Provisional')).toBe(true);
  });

  it('looks as before without a status, with confirmed, and for our own calendar', () => {
    for (const raw of [{}, { status: 'confirmed' }, { status: 'weird' }]) {
      const v = view(AFTER, {}, raw);
      expect(v.provisional).toBe(false);
      expect(v.filled).toBe(true);
      expect(eventLabel(v)).not.toContain('Provisional');
      const node = renderBlock(fakeDocument(), v);
      expect(node.attributes).not.toHaveProperty('data-provisional');
      expect(node.style.borderStyle).toBeUndefined();
    }
    const [mine] = indexed([on(MINE, { status: 'tentative', event_type: 'sleep', progress: 'planned' })]);
    expect(eventView(mine, ctxAt(AFTER)).provisional).toBe(false);
  });
});

describe('merged provisional events', () => {
  const merged = (a, b) => {
    const events = indexed([on(HOLIDAYS, a), on(SCHOOL, b)]);
    const [block] = mergeEvents(events, LOOKS);
    return { block, ctx: ctxAt(AFTER, { all: events }) };
  };

  it('is provisional as a whole only if every member is', () => {
    const all = merged({ status: 'tentative' }, { status: 'tentative' });
    expect(all.block.members).toHaveLength(2);
    expect(isProvisional(all.block, LOOKS)).toBe(true);
    expect(eventView(all.block, all.ctx)).toMatchObject({ provisional: true, filled: false });
    // The block already says it: no row repeats it.
    expect(eventDetails(all.block, all.ctx).rows.some((row) => row.provisional)).toBe(false);
  });

  it('looks as today with one confirmed member, and its row says the word', () => {
    const { block, ctx } = merged({ status: 'tentative' }, {});
    expect(block.members).toHaveLength(2);
    const v = eventView(block, ctx);
    expect(v).toMatchObject({ provisional: false, filled: true });
    expect(renderBlock(fakeDocument(), v).attributes).not.toHaveProperty('data-provisional');
    const details = eventDetails(block, ctx);
    expect(details.provisional).toBe(false);
    expect(details.rows.map((row) => [row.name, row.provisional])).toEqual([
      ['Holidays', true],
      ['School', false],
    ]);
    const nodes = walk(renderDetails(fakeDocument(), details, ctx));
    expect(nodes.filter((n) => String(n.className).includes('tag-provisional')).map((n) => n.textContent)).toEqual([
      'Provisional',
    ]);
  });
});
