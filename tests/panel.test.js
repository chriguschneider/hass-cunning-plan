// The calendar page in the sidebar (issue #110) in Node: no browser.
import { describe, expect, it, vi } from 'vitest';
import {
  CunningPlanPanel,
  PAGE_TITLE,
  PANEL_TAG,
  calendarIdsKey,
  cardUrl,
  pageCalendars,
  pageConfig,
} from '../custom_components/cunning_plan/frontend/cunning-plan-panel.js';

const calendar = (name) => ({ state: 'off', attributes: { friendly_name: name } });

// Invented household: two of our calendars, two foreign ones, one hidden.
function hass(extra = {}) {
  return {
    language: 'en',
    states: {
      'calendar.sleep_alex': calendar('Sleep Alex'),
      'calendar.mowing': calendar('Mowing'),
      'calendar.school': calendar('School'),
      'calendar.birthdays': calendar('Birthdays'),
      'calendar.hidden_one': calendar('Archive'),
      'light.front_lawn': { state: 'on', attributes: { friendly_name: 'Front lawn' } },
    },
    entities: {
      'calendar.hidden_one': { entity_id: 'calendar.hidden_one', hidden: true },
      'calendar.school': { entity_id: 'calendar.school', hidden: false },
    },
    callWS: vi.fn(async () => ({ calendars: OWN })),
    ...extra,
  };
}

const OWN = {
  'calendar.sleep_alex': { name: 'Sleep Alex' },
  'calendar.mowing': { name: 'Mowing' },
};

function fakeCard() {
  return {
    configs: [],
    pages: [],
    setConfig(config) {
      this.configs.push(config);
    },
    set page(value) {
      this.pages.push(value);
    },
  };
}

describe('pageCalendars', () => {
  it('lists our calendars first, then the others, each by name', () => {
    expect(pageCalendars(hass(), OWN)).toEqual([
      'calendar.mowing',
      'calendar.sleep_alex',
      'calendar.birthdays',
      'calendar.school',
    ]);
  });

  it('leaves out calendars hidden in the entity registry, ours too', () => {
    const own = { ...OWN, 'calendar.hidden_one': { name: 'Archive' } };
    expect(pageCalendars(hass(), own)).not.toContain('calendar.hidden_one');
  });

  it('shows every calendar before cunning_plan/config answered', () => {
    expect(pageCalendars(hass(), {})).toEqual([
      'calendar.birthdays',
      'calendar.mowing',
      'calendar.school',
      'calendar.sleep_alex',
    ]);
  });

  it('takes only calendar entities', () => {
    expect(pageCalendars(hass(), OWN)).not.toContain('light.front_lawn');
  });
});

describe('pageConfig', () => {
  it('opens on the week when wide and on some days when narrow', () => {
    expect(pageConfig(['calendar.mowing'], false)).toEqual({ entities: ['calendar.mowing'], default_view: 'week' });
    expect(pageConfig(['calendar.mowing'], true).default_view).toBe('days');
  });
});

describe('cardUrl', () => {
  it('is the card beside the page, with the same query', () => {
    expect(cardUrl('http://ha.local:8123/cunning_plan/frontend/cunning-plan-panel.js?v=1.2.3')).toBe(
      'http://ha.local:8123/cunning_plan/frontend/cunning-plan-card.js?v=1.2.3',
    );
  });
});

describe('calendarIdsKey', () => {
  it('changes only when a calendar comes or goes', () => {
    const before = hass();
    const after = hass({ states: { ...before.states, 'light.x': { state: 'on' } } });
    expect(calendarIdsKey(after)).toBe(calendarIdsKey(before));
    const more = hass({ states: { ...before.states, 'calendar.new': calendar('New') } });
    expect(calendarIdsKey(more)).not.toBe(calendarIdsKey(before));
  });
});

describe('CunningPlanPanel', () => {
  it('keeps the name of its head', () => {
    expect(PAGE_TITLE).toBe('Cunning Plan');
    expect(PANEL_TAG).toBe('cunning-plan-panel');
  });

  it('passes hass and narrow on to the card', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    const first = hass();
    panel.narrow = true;
    panel.hass = first;
    expect(card.hass).toBe(first);
    expect(card.pages.at(-1)).toEqual({ narrow: true });

    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    expect(first.callWS).toHaveBeenCalledWith({ type: 'cunning_plan/config' });
    expect(card.configs[0]).toEqual({
      entities: ['calendar.mowing', 'calendar.sleep_alex', 'calendar.birthdays', 'calendar.school'],
      default_view: 'days',
    });

    panel.narrow = false;
    expect(card.pages.at(-1)).toEqual({ narrow: false });
    const next = hass({ callWS: first.callWS });
    panel.hass = next;
    expect(card.hass).toBe(next);
    // Same calendars: no new config, which would load the events again.
    expect(card.configs).toHaveLength(1);
    expect(first.callWS).toHaveBeenCalledTimes(1);
  });

  it('asks again and sets a new config when a calendar is added', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    const first = hass();
    panel.hass = first;
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    const own = { ...OWN, 'calendar.chores': { name: 'Chores' } };
    const callWS = vi.fn(async () => ({ calendars: own }));
    panel.hass = hass({ states: { ...first.states, 'calendar.chores': calendar('Chores') }, callWS });
    await vi.waitFor(() => expect(card.configs).toHaveLength(3));
    expect(card.configs.at(-1).entities.slice(0, 3)).toEqual([
      'calendar.chores',
      'calendar.mowing',
      'calendar.sleep_alex',
    ]);
  });

  it('shows the other calendars when cunning_plan/config fails', async () => {
    const panel = new CunningPlanPanel();
    const card = (panel._card = fakeCard());
    panel.hass = hass({ callWS: vi.fn(async () => Promise.reject(new Error('no'))) });
    await vi.waitFor(() => expect(card.configs).toHaveLength(1));
    expect(card.configs[0].entities).toEqual([
      'calendar.birthdays',
      'calendar.mowing',
      'calendar.school',
      'calendar.sleep_alex',
    ]);
  });
});
