// The bundled card in Node: pure helpers and version sync. No browser.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addButtons,
  cardHeader,
  pageClasses,
  scrollingSwitches,
  switchEdges,
  SWIPE_SLOP_PX,
  pageLoadErrors,
  pageMode,
  PAGE_CHANGED_EVENT,
  PAGE_STORAGE_KEY,
  pageHiddenCalendars,
  readPageState,
  rememberedCalendars,
  renderLoadErrors,
  writePageState,
  axisHourText,
  CARD_DEFAULTS,
  CARD_TAG,
  CARD_VERSION,
  TEXTS,
  CunningPlanCard,
  CalendarWatch,
  WATCH_MESSAGE,
  WATCH_RELOAD_MS,
  watchedCalendars,
  watchWanted,
  addDays,
  dayKey,
  dayTitle,
  editorData,
  editorSchema,
  LOOK,
  eventTimeText,
  eventView,
  isFilled,
  outlineBackground,
  fieldEntries,
  groupByDay,
  normalizeConfig,
  normalizeEvent,
  planDiffers,
  plannedText,
  progressState,
  renderDays,
  renderDayRows,
  renderEvent,
  renderRoutine,
  dayRows,
  isRoutine,
  routineSummary,
  rowDetail,
  ROUTINE_ICONS_MAX,
  schemaNames,
  shouldReload,
  startOfDay,
  stubConfig,
  t,
  textLanguage,
  displayContext,
  timeWindow,
  typeInfo,
  typeOptions,
  applyFormChange,
  buttonAttributes,
  dialogTitle,
  editHeading,
  dialogTitleAttributes,
  buildRrule,
  canControl,
  createData,
  errorText,
  fieldSchema,
  formError,
  formFromEvent,
  formLabel,
  formSchema,
  lifecycleActions,
  lifecycleCall,
  newForm,
  parseRrule,
  repeatChoices,
  scopeChoices,
  scopeEvent,
  serviceMessage,
  updateChanges,
  weekdayOf,
  withScope,
  BLOCK_MIN_MINUTES,
  MONTH_MAX_LINES,
  VIEWS,
  addMonths,
  allDayBars,
  allDayOn,
  daySegment,
  editorConfig,
  eventLabel,
  firstView,
  firstWeekday,
  fitLines,
  layoutDay,
  BLOCK_MIN_PX,
  GRID_START_MINUTES,
  blockContent,
  symbolSize,
  blockMinMinutes,
  columnWidth,
  gridScale,
  gridScrollMinutes,
  gridScrollTop,
  gridStartTop,
  fitPictures,
  picturesBesideTitle,
  picturesThatFit,
  picturesWidth,
  BLOCK_EDGE_PX,
  BLOCK_SYMBOL_PX,
  monthDayEvents,
  monthWeeks,
  MONTH_ROUTINE_ICONS,
  chosenDayGroup,
  isMultiDay,
  monthBars,
  monthCell,
  monthChoice,
  renderChosenDay,
  renderDayPanel,
  nowMinutes,
  periodSpan,
  periodTitle,
  renderBlock,
  renderMonth,
  renderTimeGrid,
  startOfWeek,
  stepAnchor,
  textColorOn,
  viewPeriod,
  DAYS_COUNT_MAX,
  DAYS_COUNT_MIN,
  STYLES,
  crossesYear,
  TOOLBAR_BUTTON_PX,
  TOOLBAR_GAP_PX,
  TOOLBAR_TIGHT_PX,
  isTight,
  toolbarLayout,
  viewButtonContent,
  viewIcon,
  fabState,
  switchAnchor,
  viewLabel,
  CALENDAR_PALETTE,
  COLOR_BY,
  bandBackground,
  bandText,
  DEFAULT_CALENDAR_ICON,
  calendarEntries,
  calendarLooks,
  membersOf,
  mergeEvents,
  renderPeople,
  NEXT_DAYS,
  PANEL,
  PANEL_HYSTERESIS_PX,
  PANEL_MORE_ID,
  PANEL_WIDE_PX,
  PANEL_WIDTH_PX,
  durationText,
  hideCalendars,
  miniMonth,
  nextEvent,
  nextText,
  panelCalendars,
  panelLayout,
  renderPanel,
  LINK_TEXT_MAX,
  actionCalls,
  actionLabel,
  actionTargets,
  actionTime,
  detailActions,
  entryLine,
  eventDetails,
  eventTargets,
  failureText,
  FOREIGN_DELETE,
  callErrorText,
  callMessage,
  deletePrompt,
  deleteTargets,
  foreignDeletable,
  foreignChangeable,
  foreignChanges,
  foreignScopeChoices,
  foreignEditTarget,
  foreignFormFromEvent,
  foreignEvent,
  foreignLimit,
  foreignUpdateCalls,
  foreignUpdateEvent,
  FOREIGN_UPDATE,
  sourceLeader,
  findOpened,
  fixedTimesNote,
  linkOffers,
  linkParts,
  openedKey,
  planBars,
  planDifferenceText,
  renderDetails,
  renderLinkedText,
  QUICK_DEFAULT_MINUTES,
  addLocalMinutes,
  commonTypes,
  dayTime,
  isTap,
  newQuick,
  offerKey,
  presetLength,
  quickCalls,
  quickChange,
  quickError,
  quickForm,
  quickModel,
  quickResultText,
  renderQuick,
  runQuickCalls,
  shiftZone,
  takeOverOffers,
  tapMinutes,
  ensureFormElements,
  countNote,
  eventRule,
  monthlyChoices,
  monthlyOptions,
  repeatNote,
  repeatSentence,
  repeatText,
  scopedData,
} from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// A fake custom element registry: define() resolves whenDefined().
function fakeRegistry(defined = false) {
  const waiting = [];
  let has = defined;
  return {
    get: (name) => (has && name === 'ha-form' ? class {} : undefined),
    whenDefined: () => (has ? Promise.resolve() : new Promise((resolve) => waiting.push(resolve))),
    define() {
      has = true;
      waiting.forEach((resolve) => resolve());
    },
  };
}

describe('form elements', () => {
  it('is ready at once when ha-form exists', async () => {
    const loadHelpers = vi.fn();
    expect(await ensureFormElements({ registry: fakeRegistry(true), loadHelpers })).toBe(true);
    expect(loadHelpers).not.toHaveBeenCalled();
  });

  it('loads it through the card helpers', async () => {
    const registry = fakeRegistry();
    const loadHelpers = vi.fn(async () => ({
      createCardElement: async () => ({
        constructor: {
          getConfigElement: async () => registry.define(),
        },
      }),
    }));
    expect(await ensureFormElements({ registry, loadHelpers })).toBe(true);
    expect(loadHelpers).toHaveBeenCalledOnce();
  });

  it('waits for it to appear without helpers', async () => {
    const registry = fakeRegistry();
    const result = ensureFormElements({ registry, loadHelpers: undefined });
    setTimeout(() => registry.define(), 5);
    expect(await result).toBe(true);
  });

  it('gives up after the timeout and can be tried again', async () => {
    vi.useFakeTimers();
    try {
      const registry = fakeRegistry();
      const first = ensureFormElements({ registry, loadHelpers: undefined, timeout: 10000 });
      await vi.advanceTimersByTimeAsync(10000);
      expect(await first).toBe(false);
      const second = ensureFormElements({ registry, loadHelpers: undefined, timeout: 10000 });
      registry.define();
      expect(await second).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('has English and German texts', () => {
    for (const lang of ['en', 'de']) {
      expect(TEXTS[lang].form_unavailable).toBeTruthy();
      expect(TEXTS[lang].try_again).toBeTruthy();
    }
  });
});

const TZ = 'Europe/Zurich';
const EN = { lang: 'en', locale: 'en-GB', timeZone: TZ, hour12: false };
const DE = { lang: 'de', locale: 'de-CH', timeZone: TZ, hour12: false };
const ALEX = 'calendar.alex';

const TYPES = {
  sleep: {
    key: 'sleep',
    name: 'Sleep',
    icon: 'mdi:sleep',
    color: '#3f51b5',
    auto_done: false,
    fields: [
      { key: 'person', name: 'Person', kind: 'person', options: [] },
      { key: 'room', name: 'Room', kind: 'area', options: [] },
      { key: 'quality', name: 'Quality', kind: 'choice', options: ['good', 'bad'] },
    ],
  },
  school: { key: 'school', name: 'School', icon: null, color: null, auto_done: true, fields: [] },
};

const HASS = {
  states: { 'person.alex': { state: 'home', attributes: { friendly_name: 'Alex' } } },
  areas: { front_lawn: { area_id: 'front_lawn', name: 'Front lawn' } },
};

function event(raw) {
  return normalizeEvent(
    {
      summary: 'Sleep',
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      event_type: 'sleep',
      progress: 'planned',
      fields: {},
      ...raw,
    },
    ALEX,
    TZ,
  );
}

const at = (iso) => new Date(iso);

// An occurrence of a monthly series on the third Monday, 18 January 2027.
function monthlyEvent(raw = {}) {
  return event({
    uid: 'm1',
    recurrence_id: '20270118T090000',
    rrule: 'FREQ=MONTHLY;BYDAY=3MO;COUNT=10',
    start: { dateTime: '2027-01-18T09:00:00+01:00' },
    end: { dateTime: '2027-01-18T10:00:00+01:00' },
    ...raw,
  });
}

describe('metadata', () => {
  it('keeps CARD_VERSION, package.json and manifest.json in sync', () => {
    const pkg = JSON.parse(read('package.json'));
    const manifest = JSON.parse(read('custom_components/cunning_plan/manifest.json'));
    expect(CARD_VERSION).toBe(pkg.version);
    expect(CARD_VERSION).toBe(manifest.version);
  });

  it('uses a valid custom element name', () => {
    expect(CARD_TAG).toMatch(/^[a-z][a-z0-9._]*-[a-z0-9._-]*$/);
  });

  it('loads in Node without defining an element', () => {
    expect(globalThis.customCards).toBeUndefined();
  });
});

describe('days', () => {
  it('finds the day of an instant in the time zone', () => {
    expect(dayKey(at('2027-01-11T23:30:00Z'), TZ)).toBe('2027-01-12');
    expect(dayKey(at('2027-01-11T22:30:00Z'), TZ)).toBe('2027-01-11');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('starts a day at local midnight, also around a clock change', () => {
    expect(startOfDay('2027-01-12', TZ).toISOString()).toBe('2027-01-11T23:00:00.000Z');
    expect(startOfDay('2027-03-28', TZ).toISOString()).toBe('2027-03-27T23:00:00.000Z');
    expect(startOfDay('2027-03-29', TZ).toISOString()).toBe('2027-03-28T22:00:00.000Z');
    expect(startOfDay('2027-10-31', TZ).toISOString()).toBe('2027-10-30T22:00:00.000Z');
  });

  it('shows days_back before and days_ahead after today', () => {
    const span = timeWindow(at('2027-01-12T10:00:00Z'), TZ, 1, 7);
    expect(span).toMatchObject({ today: '2027-01-12', firstDay: '2027-01-11', lastDay: '2027-01-19' });
    expect(span.start.toISOString()).toBe('2027-01-10T23:00:00.000Z');
    expect(span.end.toISOString()).toBe('2027-01-19T23:00:00.000Z');
  });
});

describe('events', () => {
  it('reads the API shape with type, fields, progress and plan', () => {
    const e = normalizeEvent(
      {
        summary: 'Sleep',
        start: { dateTime: '2027-01-11T21:25:00+01:00' },
        end: { dateTime: '2027-01-12T06:50:00+01:00' },
        uid: 'u1',
        recurrence_id: '20270111T210000',
        event_type: 'sleep',
        fields: { person: 'person.alex' },
        progress: 'done',
        reason: null,
        planned_start: { dateTime: '2027-01-11T21:00:00+01:00' },
        planned_end: { dateTime: '2027-01-12T07:00:00+01:00' },
      },
      ALEX,
      TZ,
    );
    expect(e).toMatchObject({
      entity: ALEX,
      uid: 'u1',
      recurrenceId: '20270111T210000',
      allDay: false,
      startDay: '2027-01-11',
      endDay: '2027-01-12',
      type: 'sleep',
      fields: { person: 'person.alex' },
      progress: 'done',
    });
    expect(e.plannedStart.toISOString()).toBe('2027-01-11T20:00:00.000Z');
  });

  it('reads an untyped event', () => {
    const e = normalizeEvent(
      { summary: 'Dentist', start: { dateTime: '2027-01-12T09:00:00+01:00' }, end: { dateTime: '2027-01-12T10:00:00+01:00' } },
      ALEX,
      TZ,
    );
    expect(e).toMatchObject({ type: null, progress: null, fields: {}, plannedStart: null });
    expect(progressState(e, at('2027-01-12T12:00:00Z'), null)).toBeNull();
    expect(typeInfo(e, TYPES)).toMatchObject({ name: '', icon: 'mdi:calendar' });
  });

  it('reads an all-day event with its exclusive end', () => {
    const e = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-14' } });
    expect(e).toMatchObject({ allDay: true, startDay: '2027-01-12', endDay: '2027-01-14' });
    expect(e.start.toISOString()).toBe('2027-01-11T23:00:00.000Z');
    expect(e.end.toISOString()).toBe('2027-01-13T23:00:00.000Z');
  });
});

describe('groupByDay', () => {
  const span = { firstDay: '2027-01-11', lastDay: '2027-01-14', today: '2027-01-12' };
  const night = event({
    summary: 'Night',
    start: { dateTime: '2027-01-11T21:00:00+01:00' },
    end: { dateTime: '2027-01-12T07:00:00+01:00' },
  });
  const earlier = event({
    summary: 'Long night',
    start: { dateTime: '2027-01-10T21:00:00+01:00' },
    end: { dateTime: '2027-01-11T07:00:00+01:00' },
  });
  const trip = event({ summary: 'Trip', start: { date: '2027-01-13' }, end: { date: '2027-01-15' } });
  const morning = event({
    summary: 'Morning',
    start: { dateTime: '2027-01-13T08:00:00+01:00' },
    end: { dateTime: '2027-01-13T09:00:00+01:00' },
  });

  it('puts an event across midnight under the day it starts', () => {
    const groups = groupByDay([night], span);
    expect(groups.map((g) => g.day)).toEqual(['2027-01-11', '2027-01-12']);
    expect(groups[0].events).toEqual([night]);
    expect(groups[1]).toMatchObject({ isToday: true, events: [] });
  });

  it('puts an event that began before the first day under the first day', () => {
    const [first] = groupByDay([earlier], span);
    expect(first.day).toBe('2027-01-11');
    expect(first.events).toEqual([earlier]);
  });

  it('shows an all-day event on every day it covers, before timed events', () => {
    const groups = groupByDay([morning, trip], span);
    expect(groups.map((g) => [g.day, g.events.map((e) => e.summary)])).toEqual([
      ['2027-01-12', []],
      ['2027-01-13', ['Trip', 'Morning']],
      ['2027-01-14', ['Trip']],
    ]);
  });

  it('always shows today and nothing past the last day', () => {
    const late = event({
      start: { dateTime: '2027-01-20T08:00:00+01:00' },
      end: { dateTime: '2027-01-20T09:00:00+01:00' },
    });
    expect(groupByDay([late], span)).toEqual([{ day: '2027-01-12', isToday: true, events: [] }]);
  });
});

describe('progress', () => {
  const e = (progress, extra = {}) =>
    event({
      progress,
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      ...extra,
    });
  const during = at('2027-01-12T08:30:00Z');
  const after = at('2027-01-12T10:00:00Z');

  it('names every state', () => {
    expect(progressState(e('planned'), during, TYPES.sleep)).toBe('planned');
    expect(progressState(e('running'), during, TYPES.sleep)).toBe('running');
    expect(progressState(e('running'), after, TYPES.sleep)).toBe('overrun');
    expect(progressState(e('done'), after, TYPES.sleep)).toBe('done');
    expect(progressState(e('skipped'), during, TYPES.sleep)).toBe('skipped');
    expect(progressState(e('planned'), after, TYPES.sleep)).toBe('not_recorded');
    expect(progressState(e('planned', { event_type: 'school' }), after, TYPES.school)).toBe('done');
  });

  it('shows the state as text and icon, not only as color', () => {
    for (const progress of ['planned', 'running', 'done', 'skipped']) {
      const view = eventView(e(progress), { ...EN, now: during, types: TYPES, hass: HASS });
      expect(view.stateText).toBe(TEXTS.en[progress]);
      expect(view.stateIcon).toMatch(/^mdi:/);
    }
    const overrun = eventView(e('running'), { ...EN, now: after, types: TYPES, hass: HASS });
    expect(overrun.stateText).toBe('Running past its end');
    const missed = eventView(e('planned'), { ...EN, now: after, types: TYPES, hass: HASS });
    expect(missed.stateText).toBe('Not recorded');
  });

  it('shows the reason of a skipped event', () => {
    const view = eventView(e('skipped', { reason: 'rain' }), { ...DE, now: during, types: TYPES, hass: HASS });
    expect(view.stateText).toBe('Übersprungen: rain');
  });
});

describe('plan next to actual', () => {
  const done = (start, end) =>
    event({
      progress: 'done',
      start: { dateTime: start },
      end: { dateTime: end },
      planned_start: { dateTime: '2027-01-11T21:00:00+01:00' },
      planned_end: { dateTime: '2027-01-12T07:00:00+01:00' },
    });

  it('shows the plan beside the actual time when it differs by 5 minutes or more', () => {
    const e = done('2027-01-11T21:25:00+01:00', '2027-01-12T06:50:00+01:00');
    expect(planDiffers(e)).toBe(true);
    expect(eventTimeText(e, EN)).toBe('21:25 – 06:50');
    expect(plannedText(e, 'done', EN)).toBe('planned 21:00 – 07:00');
    expect(plannedText(e, 'done', DE)).toBe('geplant 21:00 – 07:00');
    // Also while it runs: the start already moved.
    expect(plannedText(e, 'running', EN)).toBe('planned 21:00 – 07:00');
  });

  it('counts exactly 5 minutes as different', () => {
    expect(planDiffers(done('2027-01-11T21:05:00+01:00', '2027-01-12T07:00:00+01:00'))).toBe(true);
  });

  it('hides the plan under 5 minutes, without a plan and for a skipped event', () => {
    const close = done('2027-01-11T21:04:00+01:00', '2027-01-12T07:04:00+01:00');
    expect(planDiffers(close)).toBe(false);
    expect(plannedText(close, 'done', EN)).toBe('');
    const unplanned = event({
      progress: 'done',
      start: { dateTime: '2027-01-11T21:25:00+01:00' },
      end: { dateTime: '2027-01-12T06:50:00+01:00' },
    });
    expect(planDiffers(unplanned)).toBe(false);
    expect(plannedText(unplanned, 'done', EN)).toBe('');
    const skipped = done('2027-01-11T21:25:00+01:00', '2027-01-12T06:50:00+01:00');
    expect(plannedText(skipped, 'skipped', EN)).toBe('');
  });

  it('says all day for all-day events', () => {
    const e = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-13' } });
    expect(eventTimeText(e, EN)).toBe('All day');
    expect(eventTimeText(e, DE)).toBe('Ganztägig');
    expect(plannedText(e, 'done', EN)).toBe('');
  });
});

describe('types and fields', () => {
  it('shows names of persons and areas, and other values as they are', () => {
    const e = event({
      fields: { quality: 'good', room: 'front_lawn', person: 'person.alex', extra: 'x' },
    });
    expect(fieldEntries(e, TYPES.sleep, HASS)).toEqual([
      { key: 'person', label: 'Person', value: 'Alex' },
      { key: 'room', label: 'Room', value: 'Front lawn' },
      { key: 'quality', label: 'Quality', value: 'good' },
      { key: 'extra', label: 'extra', value: 'x' },
    ]);
  });

  it('falls back to the id of an unknown person or area and skips empty values', () => {
    const e = event({ fields: { person: 'person.sam', room: 'attic', quality: null } });
    expect(fieldEntries(e, TYPES.sleep, HASS)).toEqual([
      { key: 'person', label: 'Person', value: 'person.sam' },
      { key: 'room', label: 'Room', value: 'attic' },
    ]);
  });

  it('shows the key of an unknown type', () => {
    const e = event({ event_type: 'mowing', fields: { lawn: 'front' } });
    expect(typeInfo(e, TYPES)).toMatchObject({ name: 'mowing', icon: 'mdi:calendar-question', color: null });
    expect(fieldEntries(e, typeInfo(e, TYPES).def, HASS)).toEqual([
      { key: 'lawn', label: 'lawn', value: 'front' },
    ]);
  });

  it('uses icon and color of a known type', () => {
    expect(typeInfo(event({}), TYPES)).toMatchObject({ name: 'Sleep', icon: 'mdi:sleep', color: '#3f51b5' });
  });
});

describe('texts', () => {
  it('has every English text in German', () => {
    expect(Object.keys(TEXTS.de).sort()).toEqual(Object.keys(TEXTS.en).sort());
  });

  it('follows the Home Assistant language', () => {
    expect(textLanguage({ locale: { language: 'de-CH' } })).toBe('de');
    expect(textLanguage({ language: 'de' })).toBe('de');
    expect(textLanguage({ locale: { language: 'fr' } })).toBe('en');
    expect(textLanguage(undefined)).toBe('en');
    expect(t('de', 'load_error', { entity: ALEX })).toBe('calendar.alex konnte nicht geladen werden.');
    expect(t('en', 'nothing')).toBe('Nothing planned');
  });

  it('reads time zone and 12/24 h from the profile', () => {
    const hass = { locale: { language: 'de', time_zone: 'server', time_format: '24' }, config: { time_zone: TZ } };
    expect(displayContext(hass)).toEqual({ lang: 'de', locale: 'de', timeZone: TZ, hour12: false });
    expect(displayContext({ locale: { language: 'en', time_zone: 'local', time_format: '12' } })).toMatchObject({
      timeZone: undefined,
      hour12: true,
    });
  });

  it('marks today in the day title', () => {
    expect(dayTitle('2027-01-12', true, EN)).toBe('Today · Tuesday 12 January');
    expect(dayTitle('2027-01-12', false, DE)).toBe('Dienstag, 12. Januar');
  });
});

// A document that records what is written and refuses innerHTML.
function fakeDocument() {
  const createElement = (tag) => {
    const node = {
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
    };
    Object.defineProperty(node, 'innerHTML', {
      get() {
        throw new Error('innerHTML read');
      },
      set() {
        throw new Error('innerHTML written');
      },
    });
    return node;
  };
  return { createElement };
}

function walk(node) {
  return [node, ...node.children.flatMap(walk)];
}

describe('rendering', () => {
  const now = at('2027-01-12T08:30:00Z');
  const ctx = { ...EN, now, types: TYPES, hass: HASS };

  it('writes untrusted text with textContent only', () => {
    const html = '<img src=x onerror="alert(1)">';
    const e = event({
      summary: html,
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
      fields: { quality: '<b>bold</b>' },
      progress: 'skipped',
      reason: '<script>x</script>',
    });
    const row = renderEvent(fakeDocument(), eventView(e, ctx));
    const nodes = walk(row);
    expect(nodes.some((n) => n.className === 'title' && n.text === html)).toBe(true);
    expect(nodes.some((n) => n.className === 'detail' && n.text === 'Quality: <b>bold</b>')).toBe(true);
    expect(nodes.some((n) => n.text === 'Skipped: <script>x</script>')).toBe(true);
    expect(nodes.every((n) => ['div', 'span', 'ha-icon'].includes(n.tagName))).toBe(true);
    expect(row.attributes['data-progress']).toBe('skipped');
  });

  it('puts the type icon on a round badge in the type color and names the calendar', () => {
    const e = event({
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
    });
    const hass = { ...HASS, states: { ...HASS.states, [ALEX]: { attributes: { friendly_name: 'Alex' } } } };
    const view = { ...eventView({ ...e, index: 0 }, { ...ctx, hass, showCalendar: true }), filled: true };
    expect(view.who).toBe('Alex');
    const row = renderEvent(fakeDocument(), view);
    const badge = row.children[0];
    expect(badge.className).toBe('type-badge');
    expect(badge.style.backgroundColor).toBe('#3f51b5');
    expect(badge.style.color).toBe('#ffffff');
    expect(badge.children[0].attributes.icon).toBe('mdi:sleep');
    expect(row.attributes['aria-label']).toBe('09:00 – 10:00 · Sleep · Planned · Alex');
  });

  it('marks the first event of today that is not over as now', () => {
    const past = event({
      summary: 'Past',
      start: { dateTime: '2027-01-12T07:00:00+01:00' },
      end: { dateTime: '2027-01-12T08:00:00+01:00' },
    });
    const next = event({
      summary: 'Next',
      start: { dateTime: '2027-01-12T09:00:00+01:00' },
      end: { dateTime: '2027-01-12T10:00:00+01:00' },
    });
    const groups = groupByDay([past, next], { firstDay: '2027-01-11', lastDay: '2027-01-13', today: '2027-01-12' });
    const [today] = renderDays(fakeDocument(), groups, ctx);
    const marked = walk(today).filter((n) => 'data-now' in n.attributes);
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toContain('Next');
    expect(today.className).toBe('day today');
  });

  it('marks the day title when today is empty', () => {
    const [today] = renderDays(fakeDocument(), [{ day: '2027-01-12', isToday: true, events: [] }], ctx);
    expect(today.children[0].attributes).toHaveProperty('data-now');
    expect(today.children[1].textContent).toBe('Nothing planned');
  });
});

describe('config', () => {
  it('fills in the defaults', () => {
    expect(normalizeConfig({ entities: [ALEX] })).toEqual({
      entities: [ALEX],
      title: '',
      days_back: 1,
      days_ahead: 7,
      days_count: 3,
      types: [],
      views: ['month', 'week', 'days', 'day', 'list'],
      default_view: 'list',
      color_by: 'type',
      panel: 'off',
      look: 'home-assistant',
    });
    expect(normalizeConfig({ entity: ALEX }).entities).toEqual([ALEX]);
    expect(normalizeConfig({ entities: ALEX, days_back: 0, types: ['sleep'] })).toMatchObject({
      entities: [ALEX],
      days_back: 0,
      types: ['sleep'],
    });
  });

  it('rejects wrong values', () => {
    expect(() => normalizeConfig(null)).toThrow(/mapping/);
    expect(() => normalizeConfig({ entities: [1] })).toThrow(/entities/);
    expect(() => normalizeConfig({ entities: [ALEX], days_ahead: -1 })).toThrow(/days_ahead/);
    expect(() => normalizeConfig({ entities: [ALEX], days_back: 'x' })).toThrow(/days_back/);
    expect(() => normalizeConfig({ entities: [ALEX], types: 'sleep' })).toThrow(/types/);
  });

  it('checks the look, with an editor field, and styles both looks from theme colors only', () => {
    expect(normalizeConfig({ entities: [ALEX], look: 'bubble' }).look).toBe('bubble');
    expect(() => normalizeConfig({ entities: [ALEX], look: 'glass' })).toThrow(/look/);
    expect(schemaNames(editorSchema())).toContain('look');
    const options = editorSchema([], { lang: 'de' }).find((item) => item.name === 'look').selector.select.options;
    expect(options.map((o) => o.value)).toEqual(LOOK);
    expect(options.every((o) => o.label && !o.label.startsWith('look_'))).toBe(true);
    // Every rule of the bubble look is scoped to the class and has no literal color.
    const bubble = STYLES.slice(STYLES.indexOf('Look "bubble"')).replace(/^[^]*?\*\//, '');
    expect(bubble).toContain(':host(.look-bubble) ha-card');
    for (const selector of bubble.match(/[^{}]+(?=\{)/g).filter((s) => !s.includes('/*'))) {
      expect(selector.trim()).toMatch(/^:host\(\.look-bubble\)/);
    }
    expect(bubble).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    // Every place that draws a view, the panel, the opened event, the new event and the sheet is restyled.
    for (const part of ['.toolbar button', '.event', '.block', '.month-event', '.next', '.details-action', '.quick .quick-chip', '.sheet']) {
      expect(bubble).toContain(`:host(.look-bubble) ${part}`);
    }
  });

  it('takes editor and runtime defaults from one place', () => {
    const runtime = normalizeConfig({ entities: [] });
    const editor = editorData({ entities: [] });
    for (const [key, value] of Object.entries(CARD_DEFAULTS)) {
      expect(runtime[key]).toBe(value);
      expect(editor[key]).toBe(value);
    }
    expect(editorData({ days_back: 3 }).days_back).toBe(3);
  });

  it('has an editor field for every key of the stub config and every default', () => {
    const hass = {
      entities: {
        'calendar.sam': { platform: 'cunning_plan' },
        [ALEX]: { platform: 'cunning_plan' },
        'calendar.other': { platform: 'local_calendar' },
      },
    };
    const stub = stubConfig(hass);
    expect(stub.entities).toEqual([ALEX]);
    expect(CunningPlanCard.getStubConfig(hass)).toEqual(stub);
    expect(normalizeConfig(stub)).toBeTruthy();
    const names = schemaNames(editorSchema());
    for (const key of [...Object.keys(stub), ...Object.keys(CARD_DEFAULTS), 'title', 'types']) {
      expect(names).toContain(key);
    }
    expect(stubConfig(undefined).entities).toEqual([]);
  });

  it('offers known types and keeps chosen unknown ones', () => {
    expect(typeOptions(TYPES, ['mowing'])).toEqual([
      { value: 'sleep', label: 'Sleep' },
      { value: 'school', label: 'School' },
      { value: 'mowing', label: 'mowing' },
    ]);
  });
});

describe('shouldReload', () => {
  const hass = (revision, other = 'on') => ({
    states: { [ALEX]: { state: 'off', attributes: { revision } }, 'light.x': { state: other } },
  });

  it('reloads when a revision changes, not on other state changes', () => {
    expect(shouldReload(undefined, hass(1), [ALEX])).toBe(true);
    expect(shouldReload(hass(1), hass(1, 'off'), [ALEX])).toBe(false);
    expect(shouldReload(hass(1), hass(2), [ALEX])).toBe(true);
    expect(shouldReload(hass(1), { states: {} }, [ALEX])).toBe(true);
  });

  it('reloads a foreign calendar, which has no revision, when its state is updated', () => {
    const google = (updated) => ({ states: { 'calendar.google': { state: 'off', attributes: {}, last_updated: updated } } });
    expect(shouldReload(google('t1'), google('t1'), ['calendar.google'])).toBe(false);
    expect(shouldReload(google('t1'), google('t2'), ['calendar.google'])).toBe(true);
  });
});

// --- Views ---------------------------------------------------------------

const MONDAY = 1;
const SUNDAY = 7;

/** A timed event from local wall-clock times in Zurich, e.g. "2027-01-12T09:00". */
function timed(start, end, raw = {}) {
  const zurich = (local) => startOfDay(local.slice(0, 10), TZ).getTime() + minutesOf(local) * 60 * 1000;
  return event({
    start: { dateTime: new Date(zurich(start)).toISOString() },
    end: { dateTime: new Date(zurich(end)).toISOString() },
    ...raw,
  });
}

// Minutes after local midnight; only for days without a clock change.
function minutesOf(local) {
  const [h, m] = local.slice(11).split(':').map(Number);
  return h * 60 + m;
}

describe('first weekday', () => {
  it('follows the profile, or the language with "language"', () => {
    expect(firstWeekday({ locale: { language: 'en', first_weekday: 'monday' } })).toBe(MONDAY);
    expect(firstWeekday({ locale: { language: 'de', first_weekday: 'sunday' } })).toBe(SUNDAY);
    expect(firstWeekday({ locale: { language: 'en', first_weekday: 'saturday' } })).toBe(6);
    expect(firstWeekday({ locale: { language: 'de-CH', first_weekday: 'language' } })).toBe(MONDAY);
    expect(firstWeekday({ locale: { language: 'de' } })).toBe(MONDAY);
    expect(firstWeekday({ locale: { language: 'not a tag!' } })).toBe(MONDAY);
  });

  it('takes the locale first day where the browser knows it', () => {
    const locale = new Intl.Locale('en-US');
    const known = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay;
    expect(firstWeekday({ locale: { language: 'en-US', first_weekday: 'language' } })).toBe(known ?? MONDAY);
  });

  it('finds the start of a week for Monday and Sunday', () => {
    // 2027-01-12 is a Tuesday, 2027-01-10 a Sunday.
    expect(startOfWeek('2027-01-12', MONDAY)).toBe('2027-01-11');
    expect(startOfWeek('2027-01-12', SUNDAY)).toBe('2027-01-10');
    expect(startOfWeek('2027-01-10', MONDAY)).toBe('2027-01-04');
    expect(startOfWeek('2027-01-10', SUNDAY)).toBe('2027-01-10');
    expect(startOfWeek('2027-01-01', MONDAY)).toBe('2026-12-28');
  });
});

describe('periods', () => {
  it('shows a week from the first weekday, seven days', () => {
    const monday = viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY });
    expect(monday).toMatchObject({ firstDay: '2027-01-11', lastDay: '2027-01-17' });
    expect(monday.days).toHaveLength(7);
    const sunday = viewPeriod('week', '2027-01-13', { firstWeekday: SUNDAY });
    expect(sunday).toMatchObject({ firstDay: '2027-01-10', lastDay: '2027-01-16' });
  });

  it('shows a month as whole weeks, across the change of year', () => {
    const january = viewPeriod('month', '2027-01-31', { firstWeekday: MONDAY });
    expect(january).toMatchObject({ month: '2027-01', firstDay: '2026-12-28', lastDay: '2027-01-31' });
    expect(january.days).toHaveLength(35);
    const sunday = viewPeriod('month', '2027-01-31', { firstWeekday: SUNDAY });
    expect(sunday).toMatchObject({ firstDay: '2026-12-27', lastDay: '2027-02-06' });
    expect(sunday.days.length % 7).toBe(0);
    // February 2027 starts on a Monday and has four whole weeks.
    expect(viewPeriod('month', '2027-02-10', { firstWeekday: MONDAY }).days).toHaveLength(28);
  });

  it('shows one day, and the list around its day', () => {
    expect(viewPeriod('day', '2027-01-12')).toMatchObject({ firstDay: '2027-01-12', lastDay: '2027-01-12' });
    expect(viewPeriod('list', '2027-01-12', { daysBack: 1, daysAhead: 7 })).toMatchObject({
      firstDay: '2027-01-11',
      lastDay: '2027-01-19',
    });
  });

  it('moves by one month, week, day or list length', () => {
    expect(stepAnchor('month', '2027-01-31', 1)).toBe('2027-02-28');
    expect(stepAnchor('month', '2028-03-31', -1)).toBe('2028-02-29');
    expect(stepAnchor('month', '2027-01-15', -1)).toBe('2026-12-15');
    expect(stepAnchor('month', '2026-12-15', 1)).toBe('2027-01-15');
    expect(stepAnchor('week', '2026-12-30', 1)).toBe('2027-01-06');
    expect(stepAnchor('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(stepAnchor('day', '2027-01-01', -1)).toBe('2026-12-31');
    expect(stepAnchor('list', '2027-01-12', 1, { daysBack: 1, daysAhead: 7 })).toBe('2027-01-21');
    expect(stepAnchor('list', '2027-01-12', -1, { daysBack: 0, daysAhead: 0 })).toBe('2027-01-11');
    expect(addMonths('2027-12-31', 2)).toBe('2028-02-29');
  });

  it('asks the calendar for exactly the shown days', () => {
    const span = periodSpan(viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }), TZ);
    expect(span.start.toISOString()).toBe('2027-01-10T23:00:00.000Z');
    expect(span.end.toISOString()).toBe('2027-01-17T23:00:00.000Z');
  });

  it('names the period in the user’s locale', () => {
    const week = periodTitle(viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }), EN);
    expect(week).toMatch(/^11\s*[–-]\s*17 Jan 2027$/);
    expect(periodTitle(viewPeriod('month', '2027-01-13'), EN)).toBe('January 2027');
    expect(periodTitle(viewPeriod('month', '2027-01-13'), DE)).toBe('Januar 2027');
    expect(periodTitle(viewPeriod('day', '2027-01-11'), EN)).toMatch(/^Mon,? 11 January$/);
    expect(periodTitle(viewPeriod('day', '2027-01-11'), DE)).toMatch(/^Mo\.?,? 11\. Januar$/);
    const turn = periodTitle(viewPeriod('week', '2026-12-30', { firstWeekday: MONDAY }), EN);
    expect(turn).toContain('2026');
    expect(turn).toContain('2027');
  });

  it('leaves out the year when asked, for a very narrow card (#97)', () => {
    const noYear = { year: false };
    expect(periodTitle(viewPeriod('month', '2027-01-13'), EN, noYear)).toBe('January');
    expect(periodTitle(viewPeriod('month', '2027-01-13'), DE, noYear)).toBe('Januar');
    const week = periodTitle(viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }), EN, noYear);
    expect(week).toMatch(/^11\s*[–-]\s*17 Jan$/);
    expect(periodTitle(viewPeriod('day', '2027-01-11'), EN, noYear)).toMatch(/^Mon,? 11 January$/);
    const turn = viewPeriod('week', '2026-12-30', { firstWeekday: MONDAY });
    expect(periodTitle(turn, EN, noYear)).toBe('28 Dec – 3 Jan');
    expect(periodTitle(turn, DE, noYear)).toBe('28. Dez. – 3. Jan.');
    expect(crossesYear(turn)).toBe(true);
    expect(crossesYear(viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }))).toBe(false);
    // The grid of January 2027 begins on 28 December; its title keeps the year.
    expect(crossesYear(viewPeriod('month', '2027-01-13', { firstWeekday: MONDAY }))).toBe(false);
  });
});

describe('week a clock change', () => {
  const spring = viewPeriod('week', '2027-03-28', { firstWeekday: MONDAY });
  const autumn = viewPeriod('week', '2027-10-31', { firstWeekday: MONDAY });

  it('still has seven days, with 23 and 25 hours on the Sunday', () => {
    expect(spring.days).toEqual([
      '2027-03-22',
      '2027-03-23',
      '2027-03-24',
      '2027-03-25',
      '2027-03-26',
      '2027-03-27',
      '2027-03-28',
    ]);
    const springSpan = periodSpan(spring, TZ);
    expect(springSpan.end - springSpan.start).toBe((7 * 24 - 1) * 3600 * 1000);
    expect(autumn.days).toHaveLength(7);
    const autumnSpan = periodSpan(autumn, TZ);
    expect(autumnSpan.end - autumnSpan.start).toBe((7 * 24 + 1) * 3600 * 1000);
  });

  it('puts blocks at their wall-clock time', () => {
    // 09:00 local on the spring Sunday is 07:00 UTC (summer time).
    const morning = event({
      start: { dateTime: '2027-03-28T07:00:00Z' },
      end: { dateTime: '2027-03-28T08:00:00Z' },
    });
    // 01:00 to 04:00 local: two real hours, drawn from 01:00 to 04:00.
    const night = event({
      start: { dateTime: '2027-03-28T00:00:00Z' },
      end: { dateTime: '2027-03-28T02:00:00Z' },
    });
    const [n, m] = layoutDay([morning, night], '2027-03-28', TZ);
    expect([n.top, n.bottom]).toEqual([60, 240]);
    expect([m.top, m.bottom]).toEqual([540, 600]);
    // 09:00 local on the autumn Sunday is 08:00 UTC (winter time again).
    const autumnMorning = event({
      start: { dateTime: '2027-10-31T08:00:00Z' },
      end: { dateTime: '2027-10-31T09:00:00Z' },
    });
    expect(daySegment(autumnMorning, '2027-10-31', TZ)).toMatchObject({ from: 540, to: 600 });
    // The repeated hour: 02:30 summer time to 02:10 winter time still has a block.
    const repeated = event({
      start: { dateTime: '2027-10-31T00:30:00Z' },
      end: { dateTime: '2027-10-31T01:10:00Z' },
    });
    const [r] = layoutDay([repeated], '2027-10-31', TZ);
    expect(r.top).toBe(150);
    expect(r.bottom - r.top).toBe(BLOCK_MIN_MINUTES);
  });
});

describe('time grid', () => {
  it('places a block by its minutes, at least BLOCK_MIN_MINUTES high', () => {
    const [block] = layoutDay([timed('2027-01-12T09:30', '2027-01-12T12:00')], '2027-01-12', TZ);
    expect(block).toMatchObject({ top: 570, bottom: 720, column: 0, columns: 1 });
    const [short] = layoutDay([timed('2027-01-12T09:00', '2027-01-12T09:10')], '2027-01-12', TZ);
    expect(short.bottom - short.top).toBe(BLOCK_MIN_MINUTES);
    const [late] = layoutDay([timed('2027-01-12T23:50', '2027-01-12T23:55')], '2027-01-12', TZ);
    expect(late).toMatchObject({ top: 24 * 60 - BLOCK_MIN_MINUTES, bottom: 24 * 60 });
  });

  const byTitle = (blocks) => Object.fromEntries(blocks.map((x) => [x.event.summary, x]));

  it('keeps a short event directly before a long one at full width', () => {
    // 07:50 - 08:20 followed by 08:20 - 11:50 (issue #36).
    const short = timed('2027-01-12T07:50', '2027-01-12T08:20', { summary: 'Short' });
    const long = timed('2027-01-12T08:20', '2027-01-12T11:50', { summary: 'Long' });
    const blocks = byTitle(layoutDay([long, short], '2027-01-12', TZ));
    expect(blocks.Short).toMatchObject({ top: 470, bottom: 500, column: 0, columns: 1 });
    expect(blocks.Long).toMatchObject({ top: 500, bottom: 710, column: 0, columns: 1 });
    const brief = timed('2027-01-12T08:00', '2027-01-12T08:20', { summary: 'Brief' });
    const both = byTitle(layoutDay([long, brief], '2027-01-12', TZ));
    expect(both.Brief).toMatchObject({ top: 480, bottom: 500, column: 0, columns: 1 });
    expect(both.Long).toMatchObject({ column: 0, columns: 1 });
  });

  it('grows a short event into free space, up to the next one', () => {
    const free = layoutDay([timed('2027-01-12T09:00', '2027-01-12T09:20')], '2027-01-12', TZ);
    expect(free[0]).toMatchObject({ top: 540, bottom: 540 + BLOCK_MIN_MINUTES });
    const short = timed('2027-01-12T09:00', '2027-01-12T09:20', { summary: 'Short' });
    // A gap of 15 minutes to the next event: the block fills it and stops.
    const next = timed('2027-01-12T09:35', '2027-01-12T10:45', { summary: 'Next' });
    const blocks = byTitle(layoutDay([short, next], '2027-01-12', TZ));
    expect(blocks.Short).toMatchObject({ top: 540, bottom: 575, columns: 1 });
    expect(blocks.Next).toMatchObject({ top: 575, bottom: 645, columns: 1 });
  });

  it('still puts events that really overlap side by side', () => {
    const a = timed('2027-01-12T09:00', '2027-01-12T09:20', { summary: 'A' });
    const b = timed('2027-01-12T09:10', '2027-01-12T11:00', { summary: 'B' });
    const blocks = byTitle(layoutDay([a, b], '2027-01-12', TZ));
    expect(blocks.A).toMatchObject({ column: 0, columns: 2, top: 540, bottom: 600 });
    expect(blocks.B).toMatchObject({ column: 1, columns: 2, top: 550, bottom: 660 });
  });

  it('keeps a short event that ends at midnight inside the day', () => {
    const late = timed('2027-01-12T23:40', '2027-01-13T00:00', { summary: 'Late' });
    expect(layoutDay([late], '2027-01-12', TZ)[0]).toMatchObject({ top: 23 * 60, bottom: 24 * 60 });
    // It grows upwards only as far as the event before it.
    const before = timed('2027-01-12T22:00', '2027-01-12T23:10', { summary: 'Before' });
    const blocks = byTitle(layoutDay([before, late], '2027-01-12', TZ));
    expect(blocks.Before).toMatchObject({ top: 22 * 60, bottom: 23 * 60 + 10, columns: 1 });
    expect(blocks.Late).toMatchObject({ top: 23 * 60 + 10, bottom: 24 * 60, columns: 1 });
  });

  it('puts two events without length at the same time side by side', () => {
    const a = timed('2027-01-12T09:00', '2027-01-12T09:00', { summary: 'A' });
    const b = timed('2027-01-12T09:00', '2027-01-12T09:00', { summary: 'B' });
    const blocks = byTitle(layoutDay([b, a], '2027-01-12', TZ));
    expect(blocks.A).toMatchObject({ column: 0, columns: 2, top: 540, bottom: 540 + BLOCK_MIN_MINUTES });
    expect(blocks.B).toMatchObject({ column: 1, columns: 2, top: 540, bottom: 540 + BLOCK_MIN_MINUTES });
  });

  it('splits an event at midnight into evening and morning', () => {
    const night = timed('2027-01-11T21:00', '2027-01-12T07:00');
    expect(daySegment(night, '2027-01-11', TZ)).toEqual({
      from: 21 * 60,
      to: 24 * 60,
      continuesBefore: false,
      continuesAfter: true,
    });
    expect(daySegment(night, '2027-01-12', TZ)).toEqual({
      from: 0,
      to: 7 * 60,
      continuesBefore: true,
      continuesAfter: false,
    });
    expect(daySegment(night, '2027-01-13', TZ)).toBeNull();
    expect(daySegment(night, '2027-01-10', TZ)).toBeNull();
  });

  it('draws nothing in the next day for an end at exactly 00:00', () => {
    const evening = timed('2027-01-11T22:00', '2027-01-12T00:00');
    expect(daySegment(evening, '2027-01-11', TZ)).toMatchObject({ from: 22 * 60, to: 24 * 60, continuesAfter: false });
    expect(daySegment(evening, '2027-01-12', TZ)).toBeNull();
    expect(layoutDay([evening], '2027-01-12', TZ)).toEqual([]);
  });

  it('draws an event over three days in each of them', () => {
    const long = timed('2027-01-11T18:00', '2027-01-13T06:00');
    expect(daySegment(long, '2027-01-11', TZ)).toMatchObject({ from: 18 * 60, to: 24 * 60 });
    expect(daySegment(long, '2027-01-12', TZ)).toMatchObject({
      from: 0,
      to: 24 * 60,
      continuesBefore: true,
      continuesAfter: true,
    });
    expect(daySegment(long, '2027-01-13', TZ)).toMatchObject({ from: 0, to: 6 * 60 });
  });

  it('keeps an event without duration on its day', () => {
    const point = timed('2027-01-12T09:00', '2027-01-12T09:00');
    expect(daySegment(point, '2027-01-12', TZ)).toMatchObject({ from: 540, to: 540 });
    expect(daySegment(point, '2027-01-11', TZ)).toBeNull();
  });

  it('shares the column between two overlapping events', () => {
    const a = timed('2027-01-12T09:00', '2027-01-12T11:00', { summary: 'A' });
    const b = timed('2027-01-12T10:00', '2027-01-12T12:00', { summary: 'B' });
    const c = timed('2027-01-12T14:00', '2027-01-12T15:00', { summary: 'C' });
    const blocks = Object.fromEntries(layoutDay([b, c, a], '2027-01-12', TZ).map((x) => [x.event.summary, x]));
    expect(blocks.A).toMatchObject({ column: 0, columns: 2 });
    expect(blocks.B).toMatchObject({ column: 1, columns: 2 });
    expect(blocks.C).toMatchObject({ column: 0, columns: 1 });
  });

  it('shares the column between three overlapping events and reuses a free one', () => {
    const a = timed('2027-01-12T09:00', '2027-01-12T12:00', { summary: 'A' });
    const b = timed('2027-01-12T09:30', '2027-01-12T10:30', { summary: 'B' });
    const c = timed('2027-01-12T10:00', '2027-01-12T11:30', { summary: 'C' });
    const d = timed('2027-01-12T10:45', '2027-01-12T11:45', { summary: 'D' });
    const blocks = Object.fromEntries(layoutDay([a, b, c, d], '2027-01-12', TZ).map((x) => [x.event.summary, x]));
    expect(blocks.A).toMatchObject({ column: 0, columns: 3 });
    expect(blocks.B).toMatchObject({ column: 1, columns: 3 });
    expect(blocks.C).toMatchObject({ column: 2, columns: 3 });
    // B is over at 10:30 and leaves its column to D.
    expect(blocks.D).toMatchObject({ column: 1, columns: 3 });
  });

  it('lists all-day events on every day they cover, not in the grid', () => {
    const trip = event({ start: { date: '2027-01-11' }, end: { date: '2027-01-14' }, summary: 'Trip' });
    const days = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY }).days;
    expect(days.map((day) => allDayOn([trip], day).length)).toEqual([1, 1, 1, 0, 0, 0, 0]);
    expect(layoutDay([trip], '2027-01-12', TZ)).toEqual([]);
  });

  it('marks the current time in today only', () => {
    const now = at('2027-01-12T08:30:00Z');
    expect(nowMinutes(now, '2027-01-12', TZ)).toBe(9 * 60 + 30);
    expect(nowMinutes(now, '2027-01-13', TZ)).toBeNull();
  });
});

describe('month', () => {
  it('has whole weeks, marks other months and today', () => {
    const period = viewPeriod('month', '2027-01-12', { firstWeekday: MONDAY });
    const weeks = monthWeeks(period, '2027-01-12');
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0][0]).toEqual({ day: '2026-12-28', inMonth: false, isToday: false });
    expect(weeks[0][4]).toEqual({ day: '2027-01-01', inMonth: true, isToday: false });
    expect(weeks[2][1]).toEqual({ day: '2027-01-12', inMonth: true, isToday: true });
  });

  it('lists a night on the day it starts and all-day events on each day', () => {
    const night = timed('2027-01-11T21:00', '2027-01-12T07:00', { summary: 'Night' });
    const trip = event({ start: { date: '2027-01-11' }, end: { date: '2027-01-13' }, summary: 'Trip' });
    expect(monthDayEvents([night, trip], '2027-01-11').map((e) => e.summary)).toEqual(['Trip', 'Night']);
    expect(monthDayEvents([night, trip], '2027-01-12').map((e) => e.summary)).toEqual(['Trip']);
    expect(monthDayEvents([night, trip], '2027-01-13')).toEqual([]);
  });

  it('turns what does not fit into "+n"', () => {
    expect(fitLines([1, 2, 3], 3)).toEqual({ shown: [1, 2, 3], more: 0 });
    expect(fitLines([1, 2, 3, 4], 3)).toEqual({ shown: [1, 2], more: 2 });
    expect(fitLines([1, 2, 3, 4, 5, 6], 3)).toEqual({ shown: [1, 2], more: 4 });
    expect(fitLines([]).more).toBe(0);
    expect(MONTH_MAX_LINES).toBe(3);
  });
});

describe('view rendering', () => {
  const now = at('2027-01-12T08:30:00Z');
  const ctx = {
    ...EN,
    now,
    today: '2027-01-12',
    types: TYPES,
    hass: HASS,
    calendars: { [ALEX]: { control: true } },
    views: [...VIEWS],
  };
  const indexed = (events) => events.map((e, index) => Object.assign(e, { index, uid: `uid-${index}` }));

  it('picks black or white text for the type color', () => {
    expect(textColorOn('#3f51b5')).toBe('#ffffff');
    expect(textColorOn('#ffeb3b')).toBe('#000000');
    expect(textColorOn('#000000')).toBe('#ffffff');
    expect(textColorOn('#FFFFFF')).toBe('#000000');
    expect(textColorOn(null)).toBeNull();
    expect(textColorOn('red')).toBeNull();
  });

  it('gives a block its full text, color and progress, through textContent only', () => {
    const html = '<img src=x onerror="alert(1)">';
    const [e] = indexed([timed('2027-01-12T09:00', '2027-01-12T10:00', { summary: html, progress: 'skipped' })]);
    const view = { ...eventView(e, ctx), filled: true };
    const block = renderBlock(fakeDocument(), view);
    expect(block.attributes.title).toBe(eventLabel(view));
    expect(block.attributes['aria-label']).toBe(`09:00 – 10:00 · ${html} · Sleep · Skipped`);
    expect(block.attributes['data-progress']).toBe('skipped');
    expect(block.attributes['data-index']).toBe('0');
    expect(block.attributes.tabindex).toBe('0');
    expect(block.style.backgroundColor).toBe('#3f51b5');
    expect(block.style.color).toBe('#ffffff');
    const nodes = walk(block);
    expect(nodes.some((n) => n.className === 'block-title' && n.text === html)).toBe(true);
    // Skipped is marked by an icon too, not by color alone.
    expect(nodes.some((n) => n.className === 'block-state' && n.attributes.icon === 'mdi:cancel')).toBe(true);
    expect(nodes.every((n) => ['div', 'span', 'ha-icon'].includes(n.tagName))).toBe(true);
  });

  it('uses theme colors for a type without color and no tab stop when read-only', () => {
    const e = timed('2027-01-12T09:00', '2027-01-12T10:00', { event_type: 'school', summary: 'School' });
    const block = renderBlock(fakeDocument(), { ...eventView(e, { ...ctx, calendars: {} }), filled: true });
    expect(block.style.backgroundColor).toBe('var(--primary-color)');
    expect(block.style.color).toContain('--text-primary-color');
    expect(block.attributes).not.toHaveProperty('tabindex');
    expect(block.attributes['aria-label']).toBe('09:00 – 10:00 · School · Planned');
  });

  it('draws a week: seven columns, the night in two, all-day above, the time line today', () => {
    const period = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const events = indexed([
      timed('2027-01-11T21:00', '2027-01-12T07:00', { summary: 'Night' }),
      event({ start: { date: '2027-01-13' }, end: { date: '2027-01-14' }, summary: 'Trip' }),
    ]);
    const grid = renderTimeGrid(fakeDocument(), period, events, ctx);
    const nodes = walk(grid);
    const columns = nodes.filter((n) => n.className.split(' ')[0] === 'col');
    expect(columns).toHaveLength(7);
    expect(columns.map((c) => c.className.includes('today'))).toEqual([false, true, false, false, false, false, false]);
    const blocks = nodes.filter((n) => n.className === 'block');
    expect(blocks.map((b) => b.attributes.title)).toEqual([
      expect.stringContaining('Night'),
      expect.stringContaining('Night'),
    ]);
    expect(blocks[0].style.top).toBe(`${(21 / 24) * 100}%`);
    expect(blocks[0].attributes).toHaveProperty('data-continues-after');
    expect(blocks[1].style.top).toBe('0%');
    expect(blocks[1].attributes).toHaveProperty('data-continues-before');
    const chips = nodes.filter((n) => n.className === 'chip');
    expect(chips.map((c) => c.textContent)).toEqual(['Trip']);
    const lines = columns.map((c) => c.children.filter((n) => n.className === 'now-line').length);
    expect(lines).toEqual([0, 1, 0, 0, 0, 0, 0]);
    // The week's day heads open the day view.
    expect(nodes.filter((n) => n.attributes['data-day'] && n.attributes.role === 'button')).toHaveLength(7);
    expect(nodes.filter((n) => n.className === 'hour').map((n) => n.text)[0]).toBe('03');
  });

  it('draws a short block before a long one at full width, only in color', () => {
    const period = viewPeriod('day', '2027-01-12');
    const events = indexed([
      timed('2027-01-12T07:50', '2027-01-12T08:20', { summary: 'Short' }),
      timed('2027-01-12T08:20', '2027-01-12T11:50', { summary: 'Long' }),
    ]);
    const blocks = walk(renderTimeGrid(fakeDocument(), period, events, ctx)).filter((n) => n.className === 'block');
    expect(blocks.map((b) => b.style.width)).toEqual(['calc(100% - 2px)', 'calc(100% - 2px)']);
    expect(blocks[0].style.height).toBe(`${(30 / 1440) * 100}%`);
    expect(blocks[0].attributes).toHaveProperty('data-compact');
    expect(blocks[0].attributes.title).toContain('Short');
    expect(blocks[0].attributes['aria-label']).toContain('Short');
    expect(blocks[0].attributes).toHaveProperty('data-index');
    expect(blocks[1].attributes).not.toHaveProperty('data-compact');
  });

  it('draws a day as one column without an all-day row when there is none', () => {
    const period = viewPeriod('day', '2027-01-13');
    const grid = renderTimeGrid(fakeDocument(), period, [], ctx);
    const nodes = walk(grid);
    expect(nodes.filter((n) => n.className.split(' ')[0] === 'col')).toHaveLength(1);
    expect(nodes.some((n) => n.className.includes('grid-allday'))).toBe(false);
    expect(nodes.some((n) => n.className === 'now-line')).toBe(false);
  });

  it('draws a month with "+n more", faded neighbours and days that are chosen', () => {
    const period = viewPeriod('month', '2027-01-12', { firstWeekday: MONDAY });
    const busy = indexed(
      ['07:00', '09:00', '11:00', '13:00', '15:00'].map((time) =>
        timed(`2027-01-12T${time}`, `2027-01-12T${time.slice(0, 2)}:30`, { summary: time }),
      ),
    );
    const month = renderMonth(fakeDocument(), period, busy, { ...ctx, today: '2027-01-12', chosen: '2027-01-12' });
    const nodes = walk(month);
    const cells = nodes.filter((n) => n.className.startsWith('month-day'));
    expect(cells).toHaveLength(35);
    expect(cells[0].className).toBe('month-day other');
    const today = cells.find((c) => c.className.includes('today'));
    expect(today.className).toBe('month-day today chosen');
    expect(today.attributes['data-choose']).toBe('2027-01-12');
    const lines = walk(today).filter((n) => n.className === 'month-event');
    expect(lines).toHaveLength(MONTH_MAX_LINES - 1);
    expect(lines[0].textContent).toBe('07:0007:00');
    const more = walk(today).find((n) => n.className === 'more');
    expect(more.children.map((n) => n.text)).toEqual(['+3 more', '+3']);
    const number = walk(today).find((n) => n.className === 'day-number');
    expect(number.attributes).toMatchObject({
      role: 'button',
      tabindex: '0',
      'data-choose': '2027-01-12',
      'aria-pressed': 'true',
      'aria-current': 'date',
    });
    expect(number.attributes['aria-label']).toBe('Today · Tuesday 12 January');
    expect(nodes.filter((n) => n.attributes?.['aria-pressed'] === 'true')).toHaveLength(1);
  });

  it('does not offer the day view in the month when it is not configured', () => {
    const period = viewPeriod('month', '2027-01-12', { firstWeekday: MONDAY });
    const nodes = walk(renderMonth(fakeDocument(), period, [], { ...ctx, views: ['month', 'list'] }));
    expect(nodes.some((n) => 'data-day' in n.attributes)).toBe(false);
  });
});

describe('days view', () => {
  // 2027-01-15 is a Friday: a week from Monday would mostly show the past.
  const FRIDAY = '2027-01-15';
  const gridCtx = (today, now) => ({
    ...EN,
    now: at(now),
    today,
    types: TYPES,
    hass: HASS,
    calendars: {},
    views: [...VIEWS],
  });
  const columnsOf = (nodes) => nodes.filter((n) => n.className.split(' ')[0] === 'col');

  it('shows days_count days from today, 2, 3 and 7', () => {
    expect(viewPeriod('days', FRIDAY, { daysCount: 2 }).days).toEqual(['2027-01-15', '2027-01-16']);
    expect(viewPeriod('days', FRIDAY).days).toEqual(['2027-01-15', '2027-01-16', '2027-01-17']);
    const seven = viewPeriod('days', FRIDAY, { daysCount: 7, firstWeekday: MONDAY });
    expect(seven).toMatchObject({ view: 'days', firstDay: '2027-01-15', lastDay: '2027-01-21' });
    expect(seven.days).toHaveLength(7);
  });

  it('moves by days_count across a month end and a change of year', () => {
    expect(stepAnchor('days', '2027-01-30', 1, { daysCount: 3 })).toBe('2027-02-02');
    expect(stepAnchor('days', '2027-02-02', -1, { daysCount: 3 })).toBe('2027-01-30');
    expect(stepAnchor('days', '2026-12-30', 1, { daysCount: 2 })).toBe('2027-01-01');
    expect(stepAnchor('days', '2027-01-01', -1, { daysCount: 7 })).toBe('2026-12-25');
    expect(stepAnchor('days', '2026-12-30', 1)).toBe('2027-01-02');
    const turn = viewPeriod('days', '2026-12-30', { daysCount: 3 });
    expect(turn.days).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    const title = periodTitle(turn, EN);
    expect(title).toContain('2026');
    expect(title).toContain('2027');
  });

  it('keeps its days and wall-clock times over a clock change', () => {
    const spring = viewPeriod('days', '2027-03-27', { daysCount: 3 });
    expect(spring.days).toEqual(['2027-03-27', '2027-03-28', '2027-03-29']);
    const span = periodSpan(spring, TZ);
    expect(span.start.toISOString()).toBe('2027-03-26T23:00:00.000Z');
    expect(span.end - span.start).toBe((3 * 24 - 1) * 3600 * 1000);
    const autumn = periodSpan(viewPeriod('days', '2027-10-30', { daysCount: 2 }), TZ);
    expect(autumn.end - autumn.start).toBe((2 * 24 + 1) * 3600 * 1000);
    // 09:00 local on the spring Sunday is 07:00 UTC: drawn at 09:00.
    const morning = event({
      start: { dateTime: '2027-03-28T07:00:00Z' },
      end: { dateTime: '2027-03-28T08:00:00Z' },
    });
    const grid = renderTimeGrid(fakeDocument(), spring, [morning], gridCtx('2027-03-27', '2027-03-27T08:00:00Z'));
    const columns = columnsOf(walk(grid));
    expect(columns.map((c) => c.attributes['data-date'])).toEqual(spring.days);
    const block = walk(columns[1]).find((n) => n.className === 'block');
    expect(block.style.top).toBe(`${(9 / 24) * 100}%`);
  });

  it('draws days_count columns, today first, heads that open the day', () => {
    const period = viewPeriod('days', '2027-01-12', { daysCount: 3 });
    const ctx = gridCtx('2027-01-12', '2027-01-12T08:30:00Z');
    const nodes = walk(renderTimeGrid(fakeDocument(), period, [], ctx));
    expect(columnsOf(nodes).map((c) => c.className.includes('today'))).toEqual([true, false, false]);
    expect(nodes.filter((n) => n.attributes['data-day'] && n.attributes.role === 'button')).toHaveLength(3);
    const noDay = walk(renderTimeGrid(fakeDocument(), period, [], { ...ctx, views: ['days', 'list'] }));
    expect(noDay.some((n) => 'data-day' in n.attributes)).toBe(false);
  });

  it('keeps the date the user looks at when switching views', () => {
    const today = '2027-01-15';
    const opts = { firstWeekday: MONDAY, daysBack: 1, daysAhead: 7, daysCount: 3 };
    const shown = (view, anchor) => viewPeriod(view, anchor ?? today, opts);
    // Around today: stays around today, so midnight moves it on.
    expect(switchAnchor(shown('week', null), 'days', today, null)).toBeNull();
    // A period the user navigated to that contains today: today first.
    expect(switchAnchor(shown('week', '2027-01-12'), 'days', today, '2027-01-12')).toBeNull();
    expect(switchAnchor(shown('month', '2027-01-03'), 'days', today, '2027-01-03')).toBeNull();
    expect(switchAnchor(shown('list', '2027-01-10'), 'days', today, '2027-01-10')).toBeNull();
    // Elsewhere: the first day shown before.
    expect(switchAnchor(shown('week', '2027-01-20'), 'days', today, '2027-01-20')).toBe('2027-01-18');
    expect(switchAnchor(shown('day', '2027-01-20'), 'days', today, '2027-01-20')).toBe('2027-01-20');
    expect(switchAnchor(shown('list', '2027-02-10'), 'days', today, '2027-02-10')).toBe('2027-02-09');
    // A month starts at its 1st, not at a day of the month before.
    expect(switchAnchor(shown('month', '2027-03-15'), 'days', today, '2027-03-15')).toBe('2027-03-01');
    // From the days view the first column stays the day looked at.
    const days = shown('days', '2027-01-20');
    expect(switchAnchor(days, 'week', today, '2027-01-20')).toBe('2027-01-20');
    expect(viewPeriod('week', '2027-01-20', opts).firstDay).toBe('2027-01-18');
    expect(switchAnchor(days, 'day', today, '2027-01-20')).toBe('2027-01-20');
    expect(switchAnchor(days, 'month', today, '2027-01-20')).toBe('2027-01-20');
    expect(switchAnchor(shown('days', null), 'week', today, null)).toBeNull();
    // Other switches are unchanged.
    expect(switchAnchor(shown('week', '2027-01-20'), 'month', today, '2027-01-20')).toBe('2027-01-20');
  });

  it('checks days_count', () => {
    expect(normalizeConfig({ entities: [ALEX] }).days_count).toBe(3);
    expect(normalizeConfig({ entities: [ALEX], days_count: 2 }).days_count).toBe(2);
    expect(normalizeConfig({ entities: [ALEX], days_count: 7 }).days_count).toBe(7);
    for (const bad of [1, 8, 0, -3, 2.5, '3', null]) {
      expect(() => normalizeConfig({ entities: [ALEX], days_count: bad })).toThrow(
        /"days_count" must be a whole number from 2 to 7/,
      );
    }
    expect([DAYS_COUNT_MIN, DAYS_COUNT_MAX]).toEqual([2, 7]);
    expect(normalizeConfig({ entities: [ALEX], views: ['days'] }).default_view).toBe('days');
    expect(normalizeConfig({ entities: [ALEX], default_view: 'days' }).default_view).toBe('days');
  });

  it('names the view by its number, in English and German', () => {
    expect(viewLabel('en', 'days', 3)).toBe('3 days');
    expect(viewLabel('de', 'days', 3)).toBe('3 Tage');
    expect(viewLabel('en', 'days', 7)).toBe('7 days');
    expect(viewLabel('de', 'week', 5)).toBe('Woche');
    expect(t('de', 'editor_days_count')).not.toBe(t('en', 'editor_days_count'));
  });

  it('has days_count in the editor, labels following it', () => {
    const schema = editorSchema([], { lang: 'en', daysCount: 4 });
    const field = schema.find((item) => item.name === 'days_count');
    expect(field.selector.number).toMatchObject({ min: 2, max: 7, mode: 'box' });
    const views = schema.find((item) => item.name === 'views').selector.select.options;
    expect(views.find((o) => o.value === 'days').label).toBe('4 days');
    expect(editorData({ entities: [] }).days_count).toBe(3);
  });

  it('fits every toolbar button into a 320 px card', () => {
    // 320 px less 16 px padding on each side; the toolbar wraps between the
    // view buttons and the navigation, never inside a group.
    const inner = 320 - 2 * 16;
    const viewButtons = VIEWS.length * TOOLBAR_BUTTON_PX + (VIEWS.length - 1) * TOOLBAR_GAP_PX;
    expect(viewButtons).toBeLessThanOrEqual(inner);
    expect(STYLES).toMatch(/\.toolbar \{ display: flex; flex-wrap: wrap;/);
    expect(STYLES).toContain(`min-width: ${TOOLBAR_BUTTON_PX}px`);
    // A view button is its 22 px icon, 2 x 4 px padding and 2 x 1 px border (#97).
    expect(STYLES).toContain('.toolbar button svg { width: 22px;');
    expect(STYLES).toContain('.view-buttons button { padding: 0 4px; }');
    expect(22 + 2 * 4 + 2).toBe(TOOLBAR_BUTTON_PX);
    expect(STYLES).toContain(`.view-buttons, .nav { display: flex; align-items: center; gap: ${TOOLBAR_GAP_PX}px; }`);
  });

  describe('with a panel (#97)', () => {
    const order = ['day', 'days', 'week', 'month', 'list'];

    it('draws every view as a calendar sheet with its own path', () => {
      expect(order.map((view) => viewButtonContent(view, 3))).toEqual([
        ['M10 10.3l2.6-1.8v9'],
        ['M9.2 8.5h5.4l-3 3.6a2.75 2.75 0 1 1-2.7 4.2'],
        ['M9 8.5h6l-3.6 9'],
        ['M6.6 9h4l-2.2 2.9a2.35 2.35 0 1 1-2 3.9', 'M14.6 10.5l2.3-1.5v8.5'],
        ['M7.5 9.5h9M7.5 13h9M7.5 16.5h9'],
      ]);
      const days = [2, 3, 4, 5, 6, 7].map((count) => viewButtonContent('days', count)[0]);
      expect(new Set(days).size).toBe(6);
      // 7 days and the week share one drawing.
      expect(viewButtonContent('days', 7)).toEqual(viewButtonContent('week', 3));
    });

    it('builds the inline SVG in the shared frame, without text', () => {
      const svg = viewIcon(fakeDocument(), 'days', 5);
      expect(svg.tagName).toBe('svg');
      expect(svg.attributes).toMatchObject({
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
      });
      expect(svg.children.map((node) => node.tagName)).toEqual(['path', 'rect', 'path']);
      expect(svg.children[0].attributes.d).toBe('M8 2v3M16 2v3');
      expect(svg.children[1].attributes).toMatchObject({ x: '3', y: '4.5', width: '18', height: '17', rx: '2.5' });
      expect(svg.children[2].attributes.d).toBe('M14.4 8.5h-4.3l-.6 3.9a2.85 2.85 0 1 1-.5 4');
      expect(svg.textContent).toBe('');
      expect(STYLES).toContain('.toolbar button svg { width: 22px; height: 22px;');
    });

    it('orders the toolbar: title, navigation, views at the side; only views when narrow', () => {
      expect(toolbarLayout('wide')).toEqual({ parts: ['period', 'nav', 'views'] });
      expect(toolbarLayout('narrow')).toEqual({ parts: ['views'] });
      // One calendar or `panel: off`: the toolbar from before.
      expect(toolbarLayout('off')).toEqual({ parts: ['period', 'views', 'nav'] });
    });

    it('offers the floating + only when narrow and allowed, hides it while something is open', () => {
      expect(fabState({ layout: 'narrow', canAdd: true, open: false })).toEqual({ available: true, visible: true });
      expect(fabState({ layout: 'narrow', canAdd: true, open: true })).toEqual({ available: true, visible: false });
      expect(fabState({ layout: 'narrow', canAdd: false, open: false })).toEqual({ available: false, visible: false });
      expect(fabState({ layout: 'wide', canAdd: true, open: false })).toEqual({ available: false, visible: false });
      expect(fabState({ layout: 'off', canAdd: true, open: false })).toEqual({ available: false, visible: false });
    });

    it('floats the + at the bottom right, sticky, outside the card', () => {
      expect(STYLES).toMatch(/\.fab-box \{ position: sticky; bottom: calc\(16px \+ env\(safe-area-inset-bottom, 0px\)\); height: 0;/);
      expect(STYLES).toMatch(/\.fab \{[^}]*pointer-events: auto;[^}]*right: 16px; bottom: 0; width: 56px; height: 56px;/);
      expect(STYLES).toMatch(/\.fab \{[^}]*border-radius: 16px;/);
      expect(STYLES).toMatch(/\.fab \{[^}]*--mdc-icon-size: 24px;/);
      expect(STYLES).toContain(':host(.has-fab) ha-card { margin-bottom: 80px; }');
      expect(STYLES).toMatch(/\.fab-box \{[^}]*pointer-events: none;/);
    });

    it('is tight below 350 px, never when the width is unknown', () => {
      expect(TOOLBAR_TIGHT_PX).toBe(350);
      expect(isTight(349)).toBe(true);
      expect(isTight(320)).toBe(true);
      expect(isTight(350)).toBe(false);
      expect(isTight(0)).toBe(false);
      expect(isTight(undefined)).toBe(false);
    });

    it('shares the row between the views in equal widths when narrow, the title larger at the side', () => {
      expect(STYLES).toContain('.layout.narrow .view-buttons { flex: 1 1 100%; min-width: 0; }');
      expect(STYLES).toContain('.layout.narrow .toolbar button { flex: 1 1 0; min-width: 0; padding: 0; }');
      expect(STYLES).not.toContain('overflow-x: auto;\n    scrollbar-width: none');
      expect(STYLES).toMatch(/\.layout\.wide \.period \{[^}]*font-size: 1\.5em/);
      expect(STYLES).toContain('.layout.wide .view-buttons { margin-left: auto; }');
      // The title gives way in the first row, the buttons keep their size.
      expect(STYLES).toMatch(/\.panel-head \.panel-toggle \{ flex: 1 1 auto; min-width: 0;[^}]*align-self: center;/);
      // The house icon of a calendar without a person is centered like the pictures.
      expect(STYLES).toMatch(/\.panel \.avatar\.calendar-icon \{[^}]*align-items: center;/);
    });
  });
});

describe('view config', () => {
  it('offers all five views, the list first shown', () => {
    expect(VIEWS).toEqual(['month', 'week', 'days', 'day', 'list']);
    expect(normalizeConfig({ entities: [ALEX] })).toMatchObject({ views: VIEWS, default_view: 'list' });
    expect(normalizeConfig({ entities: [ALEX], views: ['week', 'month'] })).toMatchObject({
      views: ['week', 'month'],
      default_view: 'week',
    });
    expect(normalizeConfig({ entities: [ALEX], views: ['day', 'list'], default_view: 'day' }).default_view).toBe('day');
    expect(firstView(['month', 'list'])).toBe('list');
  });

  it('rejects an unknown view, an empty list and a first view not offered', () => {
    expect(() => normalizeConfig({ entities: [ALEX], views: ['year'] })).toThrow(/unknown view "year"/);
    expect(() => normalizeConfig({ entities: [ALEX], views: [] })).toThrow(/"views" must be a list/);
    expect(() => normalizeConfig({ entities: [ALEX], views: 'week' })).toThrow(/"views" must be a list/);
    expect(() => normalizeConfig({ entities: [ALEX], views: ['week'], default_view: 'list' })).toThrow(
      /"default_view" must be one of the views: week/,
    );
    expect(() => normalizeConfig({ entities: [ALEX], default_view: 'year' })).toThrow(/default_view/);
  });

  it('has both options in the editor, the first view chosen from the views', () => {
    const schema = editorSchema([], { lang: 'de', views: ['week', 'day'] });
    expect(schemaNames(schema)).toEqual(expect.arrayContaining(['views', 'default_view']));
    const views = schema.find((item) => item.name === 'views').selector.select.options;
    expect(views.map((o) => o.label)).toEqual(['Monat', 'Woche', '3 Tage', 'Tag', 'Liste']);
    const first = schema.find((item) => item.name === 'default_view').selector.select.options;
    expect(first.map((o) => o.value)).toEqual(['week', 'day']);
    expect(editorData({ entities: [] })).toMatchObject({ views: VIEWS, default_view: 'list' });
    expect(editorData({ views: ['month', 'week'] }).default_view).toBe('month');
  });

  it('presets a new event to the shown day', () => {
    const ctx = { lang: 'en', locale: 'en-GB', timeZone: TZ, types: TYPES, calendars: {} };
    const now = at('2027-01-12T08:20:00Z');
    expect(newForm(ALEX, ctx, now, '2027-01-20')).toMatchObject({
      start: '2027-01-20 10:00:00',
      end: '2027-01-20 11:00:00',
      start_date: '2027-01-20',
    });
    expect(newForm(ALEX, ctx, now, null).start).toBe('2027-01-12 10:00:00');
    const late = at('2027-01-12T21:20:00Z');
    expect(newForm(ALEX, ctx, late, '2027-01-20')).toMatchObject({
      start: '2027-01-20 23:00:00',
      end: '2027-01-21 00:00:00',
    });
  });

  it('drops a first view the user takes out of the views', () => {
    expect(editorConfig({ views: ['week'], default_view: 'list' })).toEqual({ views: ['week'] });
    expect(editorConfig({ views: ['week', 'list'], default_view: 'list' }).default_view).toBe('list');
    expect(editorConfig({ views: [], default_view: 'list' })).toEqual({ views: [], default_view: 'list' });
  });
});

// --- Editing -------------------------------------------------------------

const EDIT_TYPES = {
  ...TYPES,
  nap: {
    key: 'nap',
    name: 'Nap',
    icon: 'mdi:sleep',
    color: null,
    auto_done: false,
    fields: [
      { key: 'person', name: 'Person', kind: 'person', options: [] },
      { key: 'mood', name: 'Mood', kind: 'text', options: [] },
    ],
  },
};
const CALENDARS = {
  [ALEX]: { name: 'Alex', types: ['sleep', 'nap'], default_type: 'sleep', control: true },
  'calendar.school': { name: 'School', types: ['school'], default_type: null, control: true },
  'calendar.sam': { name: 'Sam', types: [], default_type: null, control: false },
};
const EDIT = { lang: 'en', locale: 'en-GB', timeZone: TZ, types: EDIT_TYPES, calendars: CALENDARS };
const NOW = at('2027-01-12T08:20:00Z');

describe('repetition rules', () => {
  const rule = (parts) => ({ weekdays: [], interval: 1, monthly: 'date', ends: 'never', until: '', count: 10, ...parts });

  it('reads and builds the rules the form can show (round trip, timed and all-day)', () => {
    // 2027-01-18 is the third Monday of January, 2027-01-25 the last; 2027-01-28 the fourth and last Thursday.
    const rules = [
      ['FREQ=DAILY', false, null, rule({ repeat: 'daily' })],
      ['FREQ=DAILY;UNTIL=20270131T235959', false, null, rule({ repeat: 'daily', ends: 'until', until: '2027-01-31' })],
      ['FREQ=DAILY;INTERVAL=3;COUNT=5', false, null, rule({ repeat: 'daily', interval: 3, ends: 'count', count: 5 })],
      ['FREQ=WEEKLY;BYDAY=MO,WE,FR', false, null, rule({ repeat: 'weekly', weekdays: ['MO', 'WE', 'FR'] })],
      ['FREQ=WEEKLY;BYDAY=SA;UNTIL=20270630', true, null, rule({ repeat: 'weekly', weekdays: ['SA'], ends: 'until', until: '2027-06-30' })],
      ['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH', false, null, rule({ repeat: 'weekly', interval: 2, weekdays: ['MO', 'TH'] })],
      ['FREQ=MONTHLY', false, '2027-01-15', rule({ repeat: 'monthly' })],
      ['FREQ=MONTHLY;COUNT=10', true, '2027-01-15', rule({ repeat: 'monthly', ends: 'count' })],
      ['FREQ=MONTHLY;BYDAY=3MO', false, '2027-01-18', rule({ repeat: 'monthly', monthly: 'nth' })],
      ['FREQ=MONTHLY;BYDAY=3MO;UNTIL=20271231', true, '2027-01-18', rule({ repeat: 'monthly', monthly: 'nth', ends: 'until', until: '2027-12-31' })],
      ['FREQ=MONTHLY;BYDAY=-1MO', false, '2027-01-25', rule({ repeat: 'monthly', monthly: 'last' })],
      ['FREQ=MONTHLY;INTERVAL=2;BYDAY=4TH;COUNT=6', false, '2027-01-28', rule({ repeat: 'monthly', interval: 2, monthly: 'nth', ends: 'count', count: 6 })],
      ['FREQ=MONTHLY;BYDAY=-1TH', true, '2027-01-28', rule({ repeat: 'monthly', monthly: 'last' })],
      ['FREQ=YEARLY', false, '2027-03-15', rule({ repeat: 'yearly' })],
      ['FREQ=YEARLY;INTERVAL=2;UNTIL=20351231T235959', false, '2027-03-15', rule({ repeat: 'yearly', interval: 2, ends: 'until', until: '2035-12-31' })],
      ['FREQ=YEARLY;COUNT=3', true, '2028-02-29', rule({ repeat: 'yearly', ends: 'count', count: 3 })],
    ];
    for (const [text, allDay, day, form] of rules) {
      expect(parseRrule(text, { day })).toEqual(form);
      expect(buildRrule(form, allDay, day)).toBe(text);
      expect(parseRrule(buildRrule(form, allDay, day), { day })).toEqual(form);
    }
    expect(parseRrule(null)).toEqual(rule({ repeat: 'never' }));
    expect(buildRrule({ repeat: 'never' }, false)).toBe('');
  });

  it('reads any key order, INTERVAL=1, any weekday order, and BYMONTHDAY of the start day', () => {
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=1;UNTIL=20270131T235959;BYDAY=FR,MO')).toEqual(
      rule({ repeat: 'weekly', weekdays: ['MO', 'FR'], ends: 'until', until: '2027-01-31' }),
    );
    // Google writes the day of the month itself.
    expect(parseRrule('FREQ=MONTHLY;BYMONTHDAY=15', { day: '2027-01-15' })).toEqual(rule({ repeat: 'monthly' }));
    expect(parseRrule('FREQ=MONTHLY;COUNT=4;INTERVAL=3', { day: '2027-01-15' })).toEqual(
      rule({ repeat: 'monthly', interval: 3, ends: 'count', count: 4 }),
    );
  });

  it('keeps every other rule as custom', () => {
    const day = '2027-01-18'; // the third Monday
    for (const text of [
      'FREQ=WEEKLY',
      'FREQ=WEEKLY;BYDAY=1MO',
      'FREQ=MONTHLY;BYMONTHDAY=1',
      'FREQ=MONTHLY;BYMONTHDAY=-1',
      'FREQ=MONTHLY;BYMONTHDAY=18;BYDAY=3MO',
      'FREQ=MONTHLY;BYDAY=MO;BYSETPOS=3',
      'FREQ=MONTHLY;BYDAY=3MO,3TU',
      'FREQ=MONTHLY;BYDAY=2MO',
      'FREQ=MONTHLY;BYDAY=3TU',
      'FREQ=MONTHLY;BYDAY=-1MO',
      'FREQ=MONTHLY;BYDAY=5MO',
      'FREQ=YEARLY;BYMONTH=1',
      'FREQ=YEARLY;BYDAY=3MO',
      'FREQ=DAILY;UNTIL=20270131T235959Z',
      'FREQ=DAILY;UNTIL=20270131T210000',
      'FREQ=DAILY;COUNT=5;UNTIL=20270131',
      'FREQ=DAILY;INTERVAL=100',
      'FREQ=DAILY;INTERVAL=0',
      'FREQ=DAILY;COUNT=1000',
      'FREQ=WEEKLY;BYDAY=MO;WKST=SU',
      'FREQ=HOURLY',
      'FREQ=DAILY;FREQ=DAILY',
      'garbage',
    ]) {
      expect(parseRrule(text, { day }).repeat, text).toBe('custom');
    }
    // Without the start day a BYMONTHDAY cannot be judged.
    expect(parseRrule('FREQ=MONTHLY;BYMONTHDAY=15').repeat).toBe('custom');
  });

  it('keeps a monthly or yearly occurrence moved off the rule as custom', () => {
    // The 15th moved to the 16th; 15 March moved to 16 March.
    expect(parseRrule('FREQ=MONTHLY', { day: '2027-02-16', ruleDay: '2027-02-15' }).repeat).toBe('custom');
    expect(parseRrule('FREQ=YEARLY', { day: '2028-03-16', ruleDay: '2028-03-15' }).repeat).toBe('custom');
    expect(parseRrule('FREQ=MONTHLY;BYDAY=3MO', { day: '2027-02-16', ruleDay: '2027-02-15' }).repeat).toBe('custom');
    // Moved within its day it still matches.
    expect(parseRrule('FREQ=MONTHLY', { day: '2027-02-15', ruleDay: '2027-02-15' }).repeat).toBe('monthly');
    // A weekly one shows as before.
    expect(parseRrule('FREQ=WEEKLY;BYDAY=TU', { day: '2027-01-13', ruleDay: '2027-01-12' }).repeat).toBe('weekly');
  });

  it('offers the monthly choices of the start day', () => {
    const values = (day) => monthlyOptions(day, EDIT).map((o) => o.value);
    const labels = (day, ctx = EDIT) => monthlyOptions(day, ctx).map((o) => o.label);
    expect(values('2027-01-15')).toEqual(['date', 'nth']);
    expect(labels('2027-01-15')).toEqual(['On the 15th', 'On the third Friday']);
    expect(labels('2027-01-15', { ...EDIT, lang: 'de', locale: 'de-CH' })).toEqual(['Am 15.', 'Am dritten Freitag']);
    // 25 January 2027: the fourth and the last Monday.
    expect(labels('2027-01-25')).toEqual(['On the 25th', 'On the fourth Monday', 'On the last Monday']);
    expect(labels('2027-01-25', { ...EDIT, lang: 'de', locale: 'de-CH' })).toEqual([
      'Am 25.',
      'Am vierten Montag',
      'Am letzten Montag',
    ]);
    // 29 March 2027: the fifth Monday, so only "last".
    expect(labels('2027-03-29')).toEqual(['On the 29th', 'On the last Monday']);
    expect(labels('2027-01-31')).toEqual(['On the 31st', 'On the last Sunday']);
    expect(values('2027-01-22')).toEqual(['date', 'nth']);
    expect(values('2027-02-22')).toEqual(['date', 'nth', 'last']);
    expect(labels('2027-01-01')).toEqual(['On the 1st', 'On the first Friday']);
    expect(labels('2027-01-02')[0]).toBe('On the 2nd');
    expect(labels('2027-01-03')[0]).toBe('On the 3rd');
    expect(labels('2027-01-11')[0]).toBe('On the 11th');
    expect(labels('2027-01-22')[0]).toBe('On the 22nd');
    expect(monthlyChoices('2027-01-15')).toEqual(['date', 'nth']);
  });

  it('says which months and years a rule leaves out', () => {
    const form = (start, repeat, monthly = 'date') => ({ ...newForm(ALEX, EDIT, NOW), start: `${start} 09:00:00`, repeat, monthly });
    expect(repeatNote(form('2027-01-31', 'monthly'), EDIT)).toBe('Months without a 31st are left out.');
    expect(repeatNote(form('2027-01-29', 'monthly'), EDIT)).toBe('Months without a 29th are left out.');
    expect(repeatNote(form('2027-01-30', 'monthly'), { ...EDIT, lang: 'de' })).toBe('Monate ohne 30. werden ausgelassen.');
    expect(repeatNote(form('2027-01-31', 'monthly', 'last'), EDIT)).toBe('');
    expect(repeatNote(form('2027-01-28', 'monthly'), EDIT)).toBe('');
    expect(repeatNote(form('2028-02-29', 'yearly'), EDIT)).toBe('Years without 29 February are left out.');
    expect(repeatNote(form('2028-02-29', 'yearly'), { ...EDIT, lang: 'de' })).toBe('Jahre ohne 29. Februar werden ausgelassen.');
    expect(repeatNote(form('2028-02-29', 'monthly'), EDIT)).toBe('Months without a 29th are left out.');
    expect(repeatNote(form('2027-03-15', 'yearly'), EDIT)).toBe('');
    const allDay = { ...form('2027-01-01', 'monthly'), all_day: true, start_date: '2027-01-31', end_date: '2027-01-31' };
    expect(repeatNote(allDay, EDIT)).toBe('Months without a 31st are left out.');
  });

  it('says the repetition in one sentence, in English and German', () => {
    const de = { ...EDIT, lang: 'de', locale: 'de-CH' };
    const say = (text, day, ctx = EDIT) => repeatSentence(parseRrule(text, { day }), day, ctx);
    expect(say('FREQ=DAILY', '2027-01-12')).toBe('Every day');
    expect(say('FREQ=DAILY', '2027-01-12', de)).toBe('Jeden Tag');
    expect(say('FREQ=DAILY;INTERVAL=3;COUNT=5', '2027-01-12')).toBe('Every 3 days, 5 times');
    expect(say('FREQ=DAILY;INTERVAL=3;COUNT=5', '2027-01-12', de)).toBe('Alle 3 Tage, 5 Mal');
    expect(say('FREQ=WEEKLY;BYDAY=MO', '2027-01-11')).toBe('Every week on Mon');
    expect(say('FREQ=WEEKLY;BYDAY=MO', '2027-01-11', de)).toBe('Jede Woche am Mo');
    expect(say('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20271231T235959', '2027-01-11')).toBe(
      'Every 2 weeks on Mon, Thu, until 31 December 2027',
    );
    expect(say('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20271231T235959', '2027-01-11', de)).toBe(
      'Alle 2 Wochen am Mo, Do, bis 31. Dezember 2027',
    );
    expect(say('FREQ=MONTHLY;BYDAY=3MO;COUNT=10', '2027-01-18')).toBe('Every month on the third Monday, 10 times');
    expect(say('FREQ=MONTHLY;BYDAY=3MO;COUNT=10', '2027-01-18', de)).toBe('Jeden Monat am dritten Montag, 10 Mal');
    expect(say('FREQ=MONTHLY;INTERVAL=2;BYDAY=-1MO', '2027-01-25')).toBe('Every 2 months on the last Monday');
    expect(say('FREQ=MONTHLY;INTERVAL=2;BYDAY=-1MO', '2027-01-25', de)).toBe('Alle 2 Monate am letzten Montag');
    expect(say('FREQ=MONTHLY;UNTIL=20270630', '2027-01-15')).toBe('Every month on the 15th, until 30 June 2027');
    expect(say('FREQ=MONTHLY;UNTIL=20270630', '2027-01-15', de)).toBe('Jeden Monat am 15., bis 30. Juni 2027');
    expect(say('FREQ=YEARLY', '2027-03-15')).toBe('Every year on 15 March');
    expect(say('FREQ=YEARLY', '2027-03-15', de)).toBe('Jedes Jahr am 15. März');
    expect(say('FREQ=YEARLY;INTERVAL=2;COUNT=1', '2027-03-15')).toBe('Every 2 years on 15 March, once');
    expect(say('FREQ=YEARLY;INTERVAL=2;COUNT=3', '2027-03-15', de)).toBe('Alle 2 Jahre am 15. März, 3 Mal');
  });

  it('shows the sentence in an opened event, and a rule it cannot show as it is', () => {
    const monthly = monthlyEvent();
    expect(repeatText(monthly, EDIT)).toBe('Every month on the third Monday, 10 times');
    const custom = { ...monthly, rrule: 'FREQ=MONTHLY;BYDAY=MO;BYSETPOS=3' };
    expect(repeatText(custom, EDIT)).toBe('FREQ=MONTHLY;BYDAY=MO;BYSETPOS=3');
  });

  it('knows the weekday of a day', () => {
    expect(weekdayOf('2027-01-04')).toBe('MO');
    expect(weekdayOf('2027-01-10')).toBe('SU');
  });
});

describe('form', () => {
  it('has the matching input for each field kind', () => {
    const [person, room, quality] = EDIT_TYPES.sleep.fields;
    expect(fieldSchema(person)).toEqual({
      name: 'field_person',
      selector: { entity: { filter: { domain: 'person' } } },
    });
    expect(fieldSchema(room)).toEqual({ name: 'field_room', selector: { area: {} } });
    expect(fieldSchema(quality)).toEqual({
      name: 'field_quality',
      selector: {
        select: {
          mode: 'dropdown',
          options: [
            { value: 'good', label: 'good' },
            { value: 'bad', label: 'bad' },
          ],
        },
      },
    });
    expect(fieldSchema(EDIT_TYPES.nap.fields[1])).toEqual({ name: 'field_mood', selector: { text: {} } });
    const kept = fieldSchema(quality, 'awful').selector.select.options.map((o) => o.value);
    expect(kept).toEqual(['good', 'bad', 'awful']);
  });

  it('preselects the default type and starts at the next full hour', () => {
    expect(newForm(ALEX, EDIT, NOW)).toMatchObject({
      calendar: ALEX,
      type: 'sleep',
      all_day: false,
      start: '2027-01-12 10:00:00',
      end: '2027-01-12 11:00:00',
      repeat: 'never',
    });
    expect(newForm('calendar.school', EDIT, NOW).type).toBe('school');
    expect(newForm('calendar.sam', EDIT, NOW).type).toBeUndefined();
  });

  it('shows the type fields and hides the type when the calendar allows only one', () => {
    const names = (form, opts) => schemaNames(formSchema(form, EDIT, opts));
    const alex = newForm(ALEX, EDIT, NOW);
    expect(names(alex)).toEqual([
      'type',
      'summary',
      'field_person',
      'field_room',
      'field_quality',
      'all_day',
      'start',
      'end',
      'repeat',
      'description',
    ]);
    const school = newForm('calendar.school', EDIT, NOW);
    expect(names(school)).not.toContain('type');
    expect(names(school, { calendars: [ALEX, 'calendar.school'] })[0]).toBe('calendar');
    expect(names({ ...alex, all_day: true, repeat: 'weekly', ends: 'until' })).toEqual(
      expect.arrayContaining(['start_date', 'end_date', 'interval', 'weekdays', 'ends', 'until']),
    );
    expect(names({ ...alex, repeat: 'custom' })).not.toContain('repeat');
  });

  it('asks every n, the monthly kind and the end, each when it applies', () => {
    const alex = { ...newForm(ALEX, EDIT, NOW), start: '2027-01-18 09:00:00', end: '2027-01-18 10:00:00' };
    const repetition = (form) => {
      const names = schemaNames(formSchema(form, EDIT));
      return names.slice(names.indexOf('repeat'), names.indexOf('description'));
    };
    expect(repetition(alex)).toEqual(['repeat']);
    expect(repetition({ ...alex, repeat: 'daily' })).toEqual(['repeat', 'interval', 'ends']);
    expect(repetition({ ...alex, repeat: 'monthly' })).toEqual(['repeat', 'interval', 'monthly', 'ends']);
    expect(repetition({ ...alex, repeat: 'yearly', ends: 'until' })).toEqual(['repeat', 'interval', 'ends', 'until']);
    expect(repetition({ ...alex, repeat: 'yearly', ends: 'count' })).toEqual(['repeat', 'interval', 'ends', 'count']);
    const schema = formSchema({ ...alex, repeat: 'monthly', ends: 'count' }, EDIT);
    const item = (name) => schema.find((i) => i.name === name);
    expect(item('repeat').selector.select.options.map((o) => o.label)).toEqual(['Never', 'Daily', 'Weekly', 'Monthly', 'Yearly']);
    expect(item('interval').selector.number).toMatchObject({ min: 1, max: 99, unit_of_measurement: 'months' });
    expect(item('count').selector.number).toMatchObject({ min: 1, max: 999 });
    expect(item('monthly').selector.select.options.map((o) => o.label)).toEqual(['On the 18th', 'On the third Monday']);
    expect(item('ends').selector.select.options.map((o) => o.label)).toEqual(['Never', 'On a date', 'After n times']);
    const de = { ...EDIT, lang: 'de', locale: 'de-CH' };
    const deSchema = formSchema({ ...alex, repeat: 'weekly' }, de);
    expect(deSchema.find((i) => i.name === 'repeat').selector.select.options.map((o) => o.label)).toEqual([
      'Nie',
      'Täglich',
      'Wöchentlich',
      'Monatlich',
      'Jährlich',
    ]);
    expect(deSchema.find((i) => i.name === 'interval').selector.number.unit_of_measurement).toBe('Wochen');
    expect(deSchema.find((i) => i.name === 'ends').selector.select.options.map((o) => o.label)).toEqual([
      'Nie',
      'An einem Datum',
      'Nach n Mal',
    ]);
    for (const name of ['interval', 'monthly', 'ends', 'until', 'count']) {
      expect(formLabel({ name }, EDIT, alex)).not.toMatch(/^form_/);
      expect(formLabel({ name }, de, alex)).not.toMatch(/^form_/);
    }
    expect(formLabel({ name: 'interval' }, de, alex)).toBe('Alle');
    expect(formLabel({ name: 'monthly' }, de, alex)).toBe('Monatlich am');
    expect(formLabel({ name: 'ends' }, EDIT, alex)).toBe('Ends');
  });

  it('lets the monthly kind follow a new start day', () => {
    const at18 = { ...newForm(ALEX, EDIT, NOW), start: '2027-01-18 09:00:00', end: '2027-01-18 10:00:00', repeat: 'monthly' };
    const nth = applyFormChange(at18, { ...at18, monthly: 'nth' }, EDIT);
    expect(nth).toMatchObject({ monthly: 'nth', monthlySet: true });
    // To Tuesday 19th: still the third weekday, now a Tuesday.
    const moved = applyFormChange(nth, { ...nth, start: '2027-01-19 09:00:00', end: '2027-01-19 10:00:00' }, EDIT);
    expect(moved.monthly).toBe('nth');
    expect(buildRrule(moved, false)).toBe('FREQ=MONTHLY;BYDAY=3TU');
    // To the 29th, a fifth Friday: no n-th one, so the date.
    const late = applyFormChange(moved, { ...moved, start: '2027-01-29 09:00:00', end: '2027-01-29 10:00:00' }, EDIT);
    expect(late.monthly).toBe('date');
    // Last stays last while the day has one.
    const last = applyFormChange(at18, { ...at18, start: '2027-01-25 09:00:00', end: '2027-01-25 10:00:00', monthly: 'last' }, EDIT);
    const later = applyFormChange(last, { ...last, start: '2027-01-26 09:00:00', end: '2027-01-26 10:00:00' }, EDIT);
    expect(buildRrule(later, false)).toBe('FREQ=MONTHLY;BYDAY=-1TU');
  });

  it('checks every n, the end date and the number of times', () => {
    const form = { ...newForm(ALEX, EDIT, NOW), repeat: 'monthly' };
    expect(formError(form)).toBeNull();
    expect(formError({ ...form, interval: 0 })).toBe('error_interval');
    expect(formError({ ...form, interval: 100 })).toBe('error_interval');
    expect(formError({ ...form, interval: 1.5 })).toBe('error_interval');
    expect(formError({ ...form, ends: 'until', until: '' })).toBe('error_until_missing');
    expect(formError({ ...form, ends: 'until', until: '2027-01-01' })).toBe('error_until');
    expect(formError({ ...form, ends: 'count', count: 0 })).toBe('error_count');
    expect(formError({ ...form, ends: 'count', count: 1000 })).toBe('error_count');
    expect(formError({ ...form, ends: 'count', count: 999 })).toBeNull();
    // A date left over from before counts only when the end is a date.
    expect(formError({ ...form, ends: 'never', until: '2027-01-01' })).toBeNull();
    for (const key of ['error_interval', 'error_until_missing', 'error_count']) {
      expect(TEXTS.en[key]).toBeTruthy();
      expect(TEXTS.de[key]).toBeTruthy();
    }
  });

  it('labels fields by their own name and the rest in the user language', () => {
    const form = { type: 'sleep' };
    expect(formLabel({ name: 'field_room' }, EDIT, form)).toBe('Room');
    expect(formLabel({ name: 'start_date' }, { ...EDIT, lang: 'de' }, form)).toBe('Beginn');
    expect(formLabel({ name: 'repeat' }, EDIT, form)).toBe('Repeat');
  });

  describe('presence (#85)', () => {
    // sleep says home, nap says away, school says nothing.
    const says = { sleep: 'home', nap: 'away', school: null };
    const PTYPES = Object.fromEntries(
      Object.entries(EDIT_TYPES).map(([key, def]) => [key, { ...def, presence: says[key] ?? null }]),
    );
    const PEDIT = { ...EDIT, types: PTYPES };
    const item = (form, ctx = PEDIT) => formSchema(form, ctx).find((i) => i.name === 'presence');
    const labels = (form, ctx = PEDIT) => item(form, ctx).selector.select.options.map((o) => o.label);
    const pseries = event({ uid: 'u1', recurrence_id: '20270112T090000', rrule: 'FREQ=DAILY', presence: 'home' });

    it('stands below the fields of the type, with four values and a label', () => {
      const form = newForm(ALEX, PEDIT, NOW);
      const names = formSchema(form, PEDIT).map((i) => i.name);
      expect(names.indexOf('presence')).toBe(names.indexOf('field_quality') + 1);
      expect(item(form).selector.select.options.map((o) => o.value)).toEqual(['inherit', 'away', 'home', 'none']);
      expect(formLabel({ name: 'presence' }, PEDIT, form)).toBe('Presence');
      expect(formLabel({ name: 'presence' }, { ...PEDIT, lang: 'de' }, form)).toBe('Anwesenheit');
      expect(form.presence).toBe('inherit');
    });

    it('names what the type says in the first value', () => {
      expect(labels({ ...newForm(ALEX, PEDIT, NOW), type: 'sleep' })).toEqual([
        'As the type: At home',
        'Away',
        'At home',
        'Nothing',
      ]);
      expect(labels({ type: 'nap' })[0]).toBe('As the type: Away');
      expect(labels({ type: 'school' })[0]).toBe('As the type: nothing');
      expect(labels({ type: 'sleep' }, { ...PEDIT, lang: 'de' })[0]).toBe('Wie die Terminart: Zu Hause');
    });

    it('changes the first value with the type and leaves an own choice alone', () => {
      const before = newForm(ALEX, PEDIT, NOW);
      const inherit = applyFormChange(before, { ...before, type: 'nap' }, PEDIT);
      expect(inherit.presence).toBe('inherit');
      expect(labels(inherit)[0]).toBe('As the type: Away');
      const own = { ...before, presence: 'none' };
      expect(applyFormChange(own, { ...own, type: 'nap' }, PEDIT).presence).toBe('none');
    });

    it('is left out for an integration without presence and for an untyped event', () => {
      expect(formSchema(newForm(ALEX, EDIT, NOW), EDIT).map((i) => i.name)).not.toContain('presence');
      expect(formSchema(newForm('calendar.sam', PEDIT, NOW), PEDIT).map((i) => i.name)).not.toContain('presence');
      const form = { ...newForm(ALEX, EDIT, NOW), presence: 'away' };
      expect(createData(form, EDIT)).not.toHaveProperty('presence');
    });

    it('sends presence for a new event only when chosen', () => {
      const form = newForm(ALEX, PEDIT, NOW);
      expect(createData(form, PEDIT)).not.toHaveProperty('presence');
      expect(createData({ ...form, presence: 'away' }, PEDIT).presence).toBe('away');
      expect(createData({ ...form, presence: 'none' }, PEDIT).presence).toBe('none');
    });

    it('starts an edit from the own value and sends presence only when changed', () => {
      const plain = event({ uid: 'u1', presence: 'home' });
      expect(formFromEvent(plain, PEDIT).presence).toBe('inherit');
      const own = event({ uid: 'u1', presence: 'away', presence_override: 'away' });
      expect(formFromEvent(own, PEDIT).presence).toBe('away');

      const initial = formFromEvent(plain, PEDIT);
      expect(updateChanges(initial, { ...initial }, plain, PEDIT).data).toEqual({});
      expect(updateChanges(initial, { ...initial, presence: 'none' }, plain, PEDIT).data).toEqual({ presence: 'none' });

      const ownInitial = formFromEvent(own, PEDIT);
      expect(updateChanges(ownInitial, { ...ownInitial }, own, PEDIT).data).not.toHaveProperty('presence');
      expect(updateChanges(ownInitial, { ...ownInitial, presence: 'inherit' }, own, PEDIT).data).toEqual({
        presence: 'inherit',
      });
    });

    it('applies to one occurrence of a series', () => {
      const initial = formFromEvent(pseries, PEDIT);
      const { data } = updateChanges(initial, { ...initial, presence: 'away' }, pseries, PEDIT);
      expect(data).toEqual({ presence: 'away' });
      const [call] = actionCalls('update', [pseries], { data, scope: 'this' });
      expect(call.data).toEqual({ uid: 'u1', recurrence_id: '20270112T090000', presence: 'away' });
    });
  });

  it('keeps the values of fields both types have when the type changes', () => {
    const before = { ...newForm(ALEX, EDIT, NOW), field_person: 'person.alex', field_quality: 'good' };
    const after = applyFormChange(before, { ...before, type: 'nap' }, EDIT);
    expect(after.field_person).toBe('person.alex');
    expect('field_quality' in after).toBe(false);
  });

  it('brings the default type of another calendar and the weekday of the start', () => {
    const before = newForm(ALEX, EDIT, NOW);
    expect(applyFormChange(before, { ...before, calendar: 'calendar.school' }, EDIT).type).toBe('school');
    expect(applyFormChange(before, { ...before, repeat: 'weekly' }, EDIT).weekdays).toEqual(['TU']);
  });

  it('takes the days of the times when switching to all day', () => {
    const before = { ...newForm(ALEX, EDIT, NOW), start: '2027-01-12 22:00:00', end: '2027-01-14 00:00:00' };
    const after = applyFormChange(before, { ...before, all_day: true }, EDIT);
    expect(after).toMatchObject({ start_date: '2027-01-12', end_date: '2027-01-13' });
  });

  it('refuses an end before the start', () => {
    const form = newForm(ALEX, EDIT, NOW);
    expect(formError(form)).toBeNull();
    expect(formError({ ...form, end: '2027-01-12 09:00:00' })).toBe('error_end_before_start');
    expect(formError({ ...form, end: form.start })).toBe('error_end_before_start');
    expect(formError({ ...form, end: '' })).toBe('error_time_required');
    const allDay = { ...form, all_day: true, start_date: '2027-01-12', end_date: '2027-01-12' };
    expect(formError(allDay)).toBeNull();
    expect(formError({ ...allDay, end_date: '2027-01-11' })).toBe('error_end_before_start');
    expect(formError({ ...form, repeat: 'weekly', weekdays: [] })).toBe('error_weekdays');
    expect(formError({ ...form, repeat: 'daily', ends: 'until', until: '2027-01-11' })).toBe('error_until');
  });
});

describe('data sent', () => {
  const series = event({
    uid: 'u1',
    recurrence_id: '20270112T090000',
    rrule: 'FREQ=DAILY',
    fields: { person: 'person.alex', quality: 'good' },
    description: 'Front lawn',
  });

  it('creates an event with type, fields, times and repetition', () => {
    const form = {
      ...newForm(ALEX, EDIT, NOW),
      field_person: 'person.alex',
      field_quality: '',
      repeat: 'weekly',
      weekdays: ['TU', 'TH'],
      ends: 'until',
      until: '2027-02-28',
    };
    expect(createData(form, EDIT)).toEqual({
      start_date_time: '2027-01-12 10:00:00',
      end_date_time: '2027-01-12 11:00:00',
      rrule: 'FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20270228T235959',
      event_type: 'sleep',
      fields: { person: 'person.alex' },
    });
    const allDay = {
      ...form,
      all_day: true,
      start_date: '2027-01-12',
      end_date: '2027-01-13',
      repeat: 'never',
      summary: ' Holiday ',
    };
    expect(createData(allDay, EDIT)).toMatchObject({
      start_date: '2027-01-12',
      end_date: '2027-01-14',
      summary: 'Holiday',
    });
    expect(createData(allDay, EDIT)).not.toHaveProperty('rrule');
  });

  it('reads an event into the form in the server time zone', () => {
    expect(formFromEvent(series, EDIT)).toMatchObject({
      calendar: ALEX,
      type: 'sleep',
      start: '2027-01-12 09:00:00',
      end: '2027-01-12 10:00:00',
      repeat: 'daily',
      description: 'Front lawn',
      field_person: 'person.alex',
      field_quality: 'good',
    });
    const allDay = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-14' } });
    expect(formFromEvent(allDay, EDIT)).toMatchObject({
      all_day: true,
      start_date: '2027-01-12',
      end_date: '2027-01-13',
    });
  });

  it('sends only what changed, and nothing when nothing did', () => {
    const initial = formFromEvent(series, EDIT);
    expect(updateChanges(initial, { ...initial }, series, EDIT)).toEqual({
      data: {},
      timesChanged: false,
      repeatChanged: false,
    });
    const form = { ...initial, field_quality: undefined, summary: 'Night' };
    expect(updateChanges(initial, form, series, EDIT).data).toEqual({
      summary: 'Night',
      fields: { quality: null },
    });
  });

  it('removes the fields the new type does not have', () => {
    const initial = formFromEvent(series, EDIT);
    const form = applyFormChange(initial, { ...initial, type: 'nap', field_mood: 'calm' }, EDIT);
    expect(updateChanges(initial, form, series, EDIT).data).toEqual({
      event_type: 'nap',
      fields: { person: 'person.alex', mood: 'calm', quality: null },
    });
  });

  it('sends both times and a new rule when they change', () => {
    const initial = formFromEvent(series, EDIT);
    const form = { ...initial, end: '2027-01-12 11:00:00', repeat: 'weekly', weekdays: ['TU'] };
    expect(updateChanges(initial, form, series, EDIT)).toEqual({
      data: {
        start_date_time: '2027-01-12 09:00:00',
        end_date_time: '2027-01-12 11:00:00',
        rrule: 'FREQ=WEEKLY;BYDAY=TU',
      },
      timesChanged: true,
      repeatChanged: true,
    });
  });

  // Each stays custom on the 12th (a Tuesday, the second) and is kept on save.
  const CUSTOM_RULES = [
    'FREQ=MONTHLY;BYMONTHDAY=-1',
    'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2',
    'FREQ=WEEKLY;BYDAY=TU;WKST=SU',
    'FREQ=YEARLY;BYMONTH=1',
    'FREQ=DAILY;UNTIL=20270131T210000',
    'FREQ=DAILY;UNTIL=20270131T235959Z',
    'FREQ=DAILY;COUNT=5;UNTIL=20270131',
    'FREQ=MONTHLY;BYDAY=3TU',
  ];

  it('never sends a rule it could not read', () => {
    for (const rrule of CUSTOM_RULES) {
      const custom = event({ uid: 'u2', recurrence_id: '20270112T090000', rrule });
      const initial = formFromEvent(custom, EDIT);
      expect(initial.repeat, rrule).toBe('custom');
      expect(repeatChoices(custom, EDIT)).toEqual([]);
      const form = { ...initial, end: '2027-01-12 11:00:00', summary: 'Night' };
      expect(updateChanges(initial, form, custom, EDIT).data).not.toHaveProperty('rrule');
    }
  });

  it('keeps a moved monthly occurrence custom', () => {
    // The occurrence of 18 January moved to the 19th no longer matches BYDAY=3MO.
    const moved = monthlyEvent({
      start: { dateTime: '2027-01-19T09:00:00+01:00' },
      end: { dateTime: '2027-01-19T10:00:00+01:00' },
    });
    expect(eventRule(moved, EDIT).repeat).toBe('custom');
    expect(eventRule(monthlyEvent(), EDIT)).toMatchObject({ repeat: 'monthly', monthly: 'nth', ends: 'count', count: 10 });
  });

  it('asks which occurrences of a series, and offers only what fits', () => {
    expect(scopeChoices(event({ uid: 'single' }))).toEqual([]);
    expect(scopeChoices(series)).toEqual(['this', 'future', 'all']);
    expect(scopeChoices(series, { timesChanged: true })).toEqual(['this', 'future']);
    expect(scopeChoices(series, { repeatChanged: true })).toEqual(['future', 'all']);
    expect(scopeChoices(series, { repeatChanged: true, futureOnly: true })).toEqual(['future']);
    expect(repeatChoices(series, EDIT)).toEqual(['daily', 'weekly', 'monthly', 'yearly']);
    expect(repeatChoices(null)).toEqual(['never', 'daily', 'weekly', 'monthly', 'yearly']);
    // A foreign occurrence without a rule (Google) offers none.
    expect(repeatChoices(event({ uid: 'g', recurrence_id: '20270112T090000' }), EDIT)).toEqual([]);
  });

  it('creates monthly and yearly events', () => {
    const base = { ...newForm(ALEX, EDIT, NOW), start: '2027-01-18 09:00:00', end: '2027-01-18 10:00:00' };
    const rule = (form) => createData(form, EDIT).rrule;
    expect(rule({ ...base, repeat: 'monthly' })).toBe('FREQ=MONTHLY');
    expect(rule({ ...base, repeat: 'monthly', monthly: 'nth', interval: 2, ends: 'count', count: 6 })).toBe(
      'FREQ=MONTHLY;INTERVAL=2;BYDAY=3MO;COUNT=6',
    );
    expect(rule({ ...base, repeat: 'yearly', ends: 'until', until: '2030-12-31' })).toBe('FREQ=YEARLY;UNTIL=20301231T235959');
    const allDay = { ...base, all_day: true, start_date: '2027-01-25', end_date: '2027-01-25' };
    expect(rule({ ...allDay, repeat: 'monthly', monthly: 'last', ends: 'until', until: '2027-06-30' })).toBe(
      'FREQ=MONTHLY;BYDAY=-1MO;UNTIL=20270630',
    );
  });

  it('sends no rule when the repetition was not touched', () => {
    const monthly = monthlyEvent();
    const initial = formFromEvent(monthly, EDIT);
    const renamed = updateChanges(initial, { ...initial, summary: 'Night' }, monthly, EDIT);
    expect(renamed.data).toEqual({ summary: 'Night' });
    expect(scopeChoices(monthly, renamed)).toEqual(['this', 'future', 'all']);
  });

  it('moves one monthly occurrence without a rule, and lets the rule follow for the following ones (case 3)', () => {
    const monthly = monthlyEvent();
    const initial = formFromEvent(monthly, EDIT);
    const form = applyFormChange(initial, { ...initial, start: '2027-01-19 09:00:00', end: '2027-01-19 10:00:00' }, EDIT);
    const change = updateChanges(initial, form, monthly, EDIT);
    expect(change.repeatChanged).toBe(false);
    expect(change.data).not.toHaveProperty('rrule');
    expect(change.follow).toBe('FREQ=MONTHLY;BYDAY=3TU;COUNT=10');
    expect(scopeChoices(monthly, change)).toEqual(['this', 'future']);
    const pending = { data: change.data, follow: change.follow };
    expect(scopedData(pending, 'this')).not.toHaveProperty('rrule');
    expect(scopedData(pending, 'future').rrule).toBe('FREQ=MONTHLY;BYDAY=3TU;COUNT=10');
    // Monthly on the date follows by itself.
    const onDate = monthlyEvent({ rrule: 'FREQ=MONTHLY' });
    const dateForm = formFromEvent(onDate, EDIT);
    const moved = updateChanges(dateForm, { ...dateForm, start: '2027-01-19 09:00:00', end: '2027-01-19 10:00:00' }, onDate, EDIT);
    expect(moved.follow).toBeUndefined();
  });

  it('offers only this and the following for a rule taken from this day (case 4)', () => {
    const initial = formFromEvent(series, EDIT);
    for (const repeat of ['monthly', 'yearly']) {
      const change = updateChanges(initial, { ...initial, repeat }, series, EDIT);
      expect(change.repeatChanged).toBe(true);
      expect(scopeChoices(series, change)).toEqual(['future']);
    }
    // Every 2 days instead of every day can stand for all of them.
    const daily = updateChanges(initial, { ...initial, interval: 2 }, series, EDIT);
    expect(daily.data.rrule).toBe('FREQ=DAILY;INTERVAL=2');
    expect(scopeChoices(series, daily)).toEqual(['future', 'all']);
    // Another monthly kind is taken from this day too.
    const monthly = monthlyEvent();
    const mInitial = formFromEvent(monthly, EDIT);
    const picked = applyFormChange(mInitial, { ...mInitial, monthly: 'date' }, EDIT);
    const kind = updateChanges(mInitial, picked, monthly, EDIT);
    expect(kind.data.rrule).toBe('FREQ=MONTHLY;COUNT=10');
    expect(scopeChoices(monthly, kind)).toEqual(['future']);
  });

  it('says how a count is read at the scope question (case 5)', () => {
    const monthly = monthlyEvent();
    const initial = formFromEvent(monthly, EDIT);
    const de = { ...EDIT, lang: 'de' };
    const kept = updateChanges(initial, { ...initial, interval: 2 }, monthly, EDIT);
    expect(kept.data.rrule).toBe('FREQ=MONTHLY;INTERVAL=2;BYDAY=3MO;COUNT=10');
    expect(countNote(kept, { ...initial, interval: 2 }, EDIT)).toBe('The total stays 10 times, earlier ones included.');
    expect(countNote(kept, { ...initial, interval: 2 }, de)).toBe('Es bleiben insgesamt 10 Mal, die früheren mitgezählt.');
    expect(scopeChoices(monthly, kept)).toEqual(['future', 'all']);
    const fewer = { ...initial, count: 4 };
    const other = updateChanges(initial, fewer, monthly, EDIT);
    expect(countNote(other, fewer, EDIT)).toBe('The 4 times count from this event on.');
    expect(countNote(other, fewer, de)).toBe('Die 4 Mal zählen ab diesem Termin.');
    expect(scopeChoices(monthly, other)).toEqual(['future']);
    // No count, no line.
    const endless = { ...initial, ends: 'never' };
    expect(countNote(updateChanges(initial, endless, monthly, EDIT), endless, EDIT)).toBe('');
  });

  it('names the occurrences for each scope', () => {
    const data = { summary: 'Night' };
    expect(withScope(data, series, 'this')).toEqual({
      uid: 'u1',
      recurrence_id: '20270112T090000',
      summary: 'Night',
    });
    expect(withScope(data, series, 'future')).toEqual({
      uid: 'u1',
      recurrence_id: '20270112T090000',
      recurrence_range: 'THISANDFUTURE',
      summary: 'Night',
    });
    expect(withScope(data, series, 'all')).toEqual({ uid: 'u1', summary: 'Night' });
    expect(withScope({}, event({ uid: 'single' }), null)).toEqual({ uid: 'single' });
  });

  it('calls the integration action on the calendar', () => {
    expect(serviceMessage('delete_event', ALEX, { uid: 'u1' })).toEqual({
      type: 'call_service',
      domain: 'cunning_plan',
      service: 'delete_event',
      service_data: { uid: 'u1' },
      target: { entity_id: ALEX },
    });
  });

  it('shows the error Home Assistant gave', () => {
    const err = { code: 'service_validation_error', message: 'Quality must be good or bad' };
    expect(errorText(err, 'en')).toBe('Quality must be good or bad');
    expect(errorText({}, 'de')).toBe(TEXTS.de.error_unknown);
  });
});

describe('progress buttons', () => {
  it('offers start and skip for planned, finish for running, nothing else', () => {
    const actions = (progress) => lifecycleActions(event({ uid: 'u1', progress }));
    expect(actions('planned')).toEqual(['start', 'skip']);
    expect(actions('running')).toEqual(['finish']);
    expect(actions('done')).toEqual([]);
    expect(actions('skipped')).toEqual([]);
    expect(actions(null)).toEqual([]);
    expect(lifecycleActions(event({ progress: 'planned' }))).toEqual([]);
    expect(lifecycleActions(null)).toEqual([]);
  });

  it('uses the effective progress: auto_done events that are over have no buttons', () => {
    const planned = event({ uid: 'u1' });
    const before = at('2027-01-12T08:00:00+01:00');
    const after = at('2027-01-12T11:00:00+01:00');
    const auto = { auto_done: true };
    expect(lifecycleActions(planned, before, auto)).toEqual(['start', 'skip']);
    expect(lifecycleActions(planned, after, auto)).toEqual([]);
    expect(lifecycleActions(planned, after, { auto_done: false })).toEqual(['start', 'skip']);
    expect(lifecycleActions(planned, after, null)).toEqual(['start', 'skip']);
    const running = event({ uid: 'u1', progress: 'running' });
    expect(lifecycleActions(running, after, auto)).toEqual(['finish']);
  });

  it('reports exactly this occurrence, with the reason for skipping', () => {
    const occurrence = event({ uid: 'u1', recurrence_id: '20270112T090000' });
    expect(lifecycleCall(occurrence, 'start')).toEqual({
      service: 'start_event',
      data: { uid: 'u1', recurrence_id: '20270112T090000' },
    });
    expect(lifecycleCall(event({ uid: 'u1' }), 'finish', 'ignored')).toEqual({
      service: 'finish_event',
      data: { uid: 'u1' },
    });
    expect(lifecycleCall(event({ uid: 'u1' }), 'skip', ' Rain ')).toEqual({
      service: 'skip_event',
      data: { uid: 'u1', reason: 'Rain' },
    });
    expect(lifecycleCall(event({ uid: 'u1' }), 'skip', '').data).toEqual({ uid: 'u1' });
  });
});

describe('permissions', () => {
  it('lets only users who may control a calendar edit its events', () => {
    expect(canControl(CALENDARS, ALEX)).toBe(true);
    expect(canControl(CALENDARS, 'calendar.sam')).toBe(false);
    expect(canControl(CALENDARS, 'calendar.unknown')).toBe(false);
    const ctx = { ...EN, now: NOW, types: TYPES };
    const editable = (entity, calendars) =>
      eventView({ ...event({ uid: 'u1' }), entity, index: 0 }, { ...ctx, calendars }).editable;
    expect(editable(ALEX, CALENDARS)).toBe(true);
    expect(editable('calendar.sam', CALENDARS)).toBe(false);
    expect(editable(ALEX, undefined)).toBe(false);
  });
});

describe('dialog title and buttons', () => {
  it('says what the dialog does, also when deleting an event of ours', () => {
    const one = { targets: [{}] };
    expect(editHeading(one, 'en')).toBe('New event');
    expect(editHeading({ ...one, event: {} }, 'en')).toBe('Edit event');
    expect(editHeading({ ...one, event: {}, start: 'delete' }, 'en')).toBe('Delete');
    expect(editHeading({ targets: [{}, {}], event: {}, start: 'delete' }, 'de')).toBe('Löschen für alle');
    // The deletion failed: the form of the event is there.
    expect(editHeading({ ...one, event: {}, start: 'delete', mode: 'edit' }, 'en')).toBe('Edit event');
  });

  it('sets the title for the new and the old ha-dialog', () => {
    expect(dialogTitle('New event')).toEqual({ headerTitle: 'New event', heading: 'New event' });
    expect(dialogTitleAttributes('New event')).toEqual({ 'header-title': 'New event', heading: 'New event' });
  });

  it('keeps the primary button strong (no appearance)', () => {
    const attrs = buttonAttributes({ primary: true });
    expect(attrs).not.toHaveProperty('appearance');
    expect(attrs).toHaveProperty('raised');
  });

  it('makes Cancel and Back plain', () => {
    expect(buttonAttributes({ plain: true })).toEqual({ appearance: 'plain' });
  });

  it('makes other actions weaker than the primary button', () => {
    expect(buttonAttributes()).toEqual({ appearance: 'filled' });
  });

  it('keeps Delete red but weaker than Save', () => {
    expect(buttonAttributes({ danger: true })).toEqual({ variant: 'danger', appearance: 'filled' });
  });
});

// --- Several calendars (ADR-0009, issue #62) ------------------------------

const SAM = 'calendar.sam';
const KIM = 'calendar.kim';
const GOOGLE = 'calendar.family_google';

/** An event of another calendar, from local Zurich times. */
function on(entity, start, end, raw = {}) {
  const e = timed(start, end, raw);
  e.entity = entity;
  return e;
}

/** Done at other times than planned: `[actualStart, actualEnd]`, plan as given. */
function done(entity, planned, actual, raw = {}) {
  return on(entity, actual[0], actual[1], {
    progress: 'done',
    planned_start: { dateTime: zurichIso(planned[0]) },
    planned_end: { dateTime: zurichIso(planned[1]) },
    ...raw,
  });
}

function zurichIso(local) {
  return new Date(startOfDay(local.slice(0, 10), TZ).getTime() + minutesOf(local) * 60 * 1000).toISOString();
}

const indexAll = (events) => events.map((e, index) => Object.assign(e, { index, uid: e.uid ?? `uid-${index}` }));

const SEVERAL = [ALEX, SAM, KIM, GOOGLE];
const OURS = {
  [ALEX]: { name: 'Alex calendar', person: 'person.alex', control: true },
  [SAM]: { name: 'Sam calendar', person: 'person.sam', control: true },
  [KIM]: { name: 'Kim calendar', control: true },
};
const PEOPLE_HASS = {
  ...HASS,
  states: {
    'person.alex': { state: 'home', attributes: { friendly_name: 'Alex', entity_picture: '/api/image/alex.png' } },
    'person.sam': { state: 'home', attributes: { friendly_name: 'Sam' } },
    [GOOGLE]: { state: 'off', attributes: { friendly_name: 'Family' } },
  },
};
const LOOKS = calendarLooks(
  SEVERAL.map((entity) => ({ entity })),
  OURS,
  PEOPLE_HASS,
);

/** The entities of each merged block, as compact strings. */
const blocksOf = (events, looks = LOOKS) =>
  mergeEvents(indexAll(events), looks)
    .map((block) => block.members.map((m) => m.entity.slice(9)).join('+'))
    .sort();

describe('several calendars: config', () => {
  it('takes entity ids and objects, in their order', () => {
    const config = {
      entities: [ALEX, { entity: GOOGLE, person: 'person.kim', color: '#00ff00', icon: 'mdi:google', name: 'Family' }],
    };
    expect(calendarEntries(config)).toEqual([
      { entity: ALEX },
      { entity: GOOGLE, person: 'person.kim', color: '#00ff00', icon: 'mdi:google', name: 'Family' },
    ]);
    expect(normalizeConfig(config).entities).toEqual([ALEX, GOOGLE]);
    expect(calendarEntries({ entities: { entity: SAM } })).toEqual([{ entity: SAM }]);
    expect(calendarEntries({ entities: [SAM, { entity: SAM, color: '#ff0000' }] })).toEqual([{ entity: SAM }]);
    expect(calendarEntries({ entities: [{ entity: SAM, person: '' }] })).toEqual([{ entity: SAM }]);
  });

  it('rejects an object without entity and values that are not text', () => {
    expect(() => normalizeConfig({ entities: [{ person: 'person.alex' }] })).toThrow(/entities/);
    expect(() => normalizeConfig({ entities: [{ entity: ALEX, color: 3 }] })).toThrow(/entities/);
    expect(() => normalizeConfig({ entities: [null] })).toThrow(/entities/);
  });

  it('colors by type with one calendar and by calendar with several', () => {
    expect(COLOR_BY).toEqual(['type', 'calendar']);
    expect(normalizeConfig({ entities: [ALEX] }).color_by).toBe('type');
    expect(normalizeConfig({ entities: [] }).color_by).toBe('type');
    expect(normalizeConfig({ entities: [ALEX, { entity: SAM }] }).color_by).toBe('calendar');
    expect(normalizeConfig({ entities: [ALEX, SAM], color_by: 'type' }).color_by).toBe('type');
    expect(normalizeConfig({ entities: [ALEX], color_by: 'calendar' }).color_by).toBe('calendar');
    expect(() => normalizeConfig({ entities: [ALEX], color_by: 'person' })).toThrow(/color_by/);
  });

  it('offers every calendar in the editor and keeps objects written in YAML', () => {
    const schema = editorSchema();
    expect(schema[0].selector.entity.filter).toEqual({ domain: 'calendar' });
    expect(schemaNames(schema)).toContain('color_by');
    const yaml = { entities: [ALEX, { entity: GOOGLE, person: 'person.kim' }], color_by: 'type' };
    expect(editorData(yaml).entities).toEqual([ALEX, GOOGLE]);
    // The picker sends ids only; the object of a calendar that stays is kept.
    expect(editorConfig({ ...editorData(yaml), entities: [GOOGLE, ALEX, SAM] }, yaml).entities).toEqual([
      { entity: GOOGLE, person: 'person.kim' },
      ALEX,
      SAM,
    ]);
    expect(editorConfig({ entities: [ALEX] }, yaml).entities).toEqual([ALEX]);
    expect(editorConfig({ entities: [ALEX] }).entities).toEqual([ALEX]);
  });

  it('names the color choices in English and German', () => {
    expect(t('en', 'color_by_calendar')).toBe('Calendar');
    expect(t('de', 'color_by_type')).toBe('Terminart');
  });
});

describe('several calendars: people and colors', () => {
  it('takes name and picture from the person, else the first letter, else the icon', () => {
    expect(LOOKS[ALEX]).toMatchObject({
      typed: true,
      person: 'person.alex',
      name: 'Alex',
      picture: '/api/image/alex.png',
      initial: '',
      icon: 'mdi:home',
      order: 0,
    });
    expect(LOOKS[SAM]).toMatchObject({ name: 'Sam', picture: null, initial: 'S' });
    expect(LOOKS[KIM]).toMatchObject({ person: null, name: 'Kim calendar', initial: '', icon: 'mdi:home' });
    expect(LOOKS[GOOGLE]).toMatchObject({ typed: false, person: null, name: 'Family', icon: 'mdi:home' });
  });

  it('gives each calendar without a color one of the palette by its place', () => {
    expect(SEVERAL.map((entity) => LOOKS[entity].color)).toEqual(CALENDAR_PALETTE.slice(0, 4));
    const many = Array.from({ length: CALENDAR_PALETTE.length + 1 }, (_, i) => ({ entity: `calendar.c${i}` }));
    const looks = calendarLooks(many, {}, {});
    expect(looks['calendar.c0'].color).toBe(looks[`calendar.c${CALENDAR_PALETTE.length}`].color);
    expect(new Set(CALENDAR_PALETTE).size).toBe(CALENDAR_PALETTE.length);
    for (const color of CALENDAR_PALETTE) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('lets the card win over the calendar, and the calendar over the palette', () => {
    const calendars = { [ALEX]: { name: 'Alex calendar', person: 'person.alex', color: '#123456', icon: 'mdi:sleep' } };
    const looks = calendarLooks(
      [{ entity: ALEX, person: 'person.sam', color: '#abcdef', icon: 'mdi:star', name: 'Big Alex' }, { entity: SAM }],
      calendars,
      PEOPLE_HASS,
    );
    expect(looks[ALEX]).toMatchObject({ person: 'person.sam', color: '#abcdef', icon: 'mdi:star', name: 'Big Alex' });
    expect(calendarLooks([{ entity: ALEX }], calendars, PEOPLE_HASS)[ALEX]).toMatchObject({
      color: '#123456',
      icon: 'mdi:sleep',
    });
  });

  it('takes a foreign calendar from the server: the card first, then foreign, then the defaults (#116)', () => {
    const foreign = {
      [GOOGLE]: { name: 'Family (server)', person: 'person.sam', color: '#111111', icon: 'mdi:home-heart' },
    };
    const [own] = [{ entity: GOOGLE, color: '#abcdef', icon: 'mdi:star' }];
    // The card's own values win; what it leaves out comes from the server.
    expect(calendarLooks([own], {}, PEOPLE_HASS, foreign)[GOOGLE]).toMatchObject({
      color: '#abcdef',
      icon: 'mdi:star',
      person: 'person.sam',
      typed: false,
    });
    expect(calendarLooks([{ entity: GOOGLE, person: 'person.alex', name: 'Mine' }], {}, PEOPLE_HASS, foreign)[GOOGLE]).toMatchObject({
      person: 'person.alex',
      name: 'Mine',
      color: '#111111',
      icon: 'mdi:home-heart',
    });
    expect(calendarLooks([{ entity: GOOGLE }], {}, {}, { [GOOGLE]: { name: 'Family (server)' } })[GOOGLE]).toMatchObject({
      name: 'Family (server)',
      color: CALENDAR_PALETTE[0],
      icon: DEFAULT_CALENDAR_ICON,
    });
    // Without foreign (an older server) it looks as before.
    expect(calendarLooks([{ entity: GOOGLE }], {}, PEOPLE_HASS)[GOOGLE]).toMatchObject({
      name: 'Family',
      color: CALENDAR_PALETTE[0],
      icon: DEFAULT_CALENDAR_ICON,
    });
    // One of ours is not overridden by foreign.
    const ours = { [ALEX]: { name: 'Alex calendar', color: '#123456' } };
    expect(calendarLooks([{ entity: ALEX }], ours, PEOPLE_HASS, { [ALEX]: { color: '#999999' } })[ALEX]).toMatchObject({
      color: '#123456',
      typed: true,
    });
  });

  it('handles a person Home Assistant does not know', () => {
    const looks = calendarLooks([{ entity: GOOGLE, person: 'person.nobody' }], {}, PEOPLE_HASS);
    expect(looks[GOOGLE]).toMatchObject({ person: 'person.nobody', name: 'Family', picture: null, initial: 'F' });
    const bare = calendarLooks([{ entity: 'calendar.x', person: 'person.nobody' }], {}, undefined);
    expect(bare['calendar.x']).toMatchObject({ name: 'calendar.x', initial: 'C' });
  });
});

describe('several calendars: merging', () => {
  it('merges the same title at the same time, ignoring case and outer spaces', () => {
    expect(
      blocksOf([
        on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
        on(SAM, '2027-01-12T15:00', '2027-01-12T16:00', { summary: '  swimming ' }),
      ]),
    ).toEqual(['alex+sam']);
  });

  it('keeps the same time with another title apart', () => {
    expect(
      blocksOf([
        on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
        on(SAM, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Football' }),
      ]),
    ).toEqual(['alex', 'sam']);
  });

  it('merges only when start and end are equal to the minute', () => {
    const swim = { summary: 'Swimming' };
    expect(
      blocksOf([on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', swim), on(SAM, '2027-01-12T15:00', '2027-01-12T16:01', swim)]),
    ).toEqual(['alex', 'sam']);
    // Seconds do not count.
    const later = on(SAM, '2027-01-12T15:00', '2027-01-12T16:00', swim);
    later.start = new Date(later.start.getTime() + 30 * 1000);
    expect(blocksOf([on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', swim), later])).toEqual(['alex+sam']);
  });

  it('merges all-day events only with all-day ones', () => {
    const trip = (entity, raw = {}) =>
      event({ start: { date: '2027-01-13' }, end: { date: '2027-01-14' }, summary: 'Trip', ...raw });
    const a = trip(ALEX);
    const b = trip(SAM);
    b.entity = SAM;
    const timedTrip = on(KIM, '2027-01-13T00:00', '2027-01-13T23:59', { summary: 'Trip' });
    expect(blocksOf([a, b, timedTrip])).toEqual(['alex+sam', 'kim']);
  });

  it('keeps three people with one time together and a fourth with another apart', () => {
    const school = { summary: 'School', event_type: 'school' };
    expect(
      blocksOf([
        on(ALEX, '2027-01-12T08:00', '2027-01-12T12:00', school),
        on(SAM, '2027-01-12T08:00', '2027-01-12T12:00', school),
        on(KIM, '2027-01-12T08:00', '2027-01-12T12:00', school),
        on(GOOGLE, '2027-01-12T08:00', '2027-01-12T11:00', school),
      ]),
    ).toEqual(['alex+sam+kim', 'family_google']);
  });

  it('does not separate a block for different fields, description or place', () => {
    expect(
      blocksOf([
        on(ALEX, '2027-01-12T21:00', '2027-01-13T07:00', { fields: { quality: 'good' }, description: 'a' }),
        on(SAM, '2027-01-12T21:00', '2027-01-13T07:00', { fields: { quality: 'bad' }, location: 'Attic' }),
      ]),
    ).toEqual(['alex+sam']);
  });

  it('merges two linked series day by day, and a moved member stands apart', () => {
    const link = { summary: 'Breakfast', group: 'g1' };
    const sam = { summary: 'Morning meal', group: 'g1' };
    const days = ['2027-01-12', '2027-01-13', '2027-01-14'];
    const events = [];
    for (const day of days) {
      events.push(on(ALEX, `${day}T07:00`, `${day}T07:30`, { ...link, uid: 'a', recurrence_id: day }));
      // Sam's Thursday was moved by a quarter of an hour.
      const start = day === '2027-01-14' ? '07:15' : '07:00';
      const end = day === '2027-01-14' ? '07:45' : '07:30';
      events.push(on(SAM, `${day}T${start}`, `${day}T${end}`, { ...sam, uid: 's', recurrence_id: day }));
    }
    const blocks = mergeEvents(indexAll(events), LOOKS);
    const merged = blocks.filter((b) => b.members.length === 2);
    expect(merged.map((b) => b.startDay)).toEqual(['2027-01-12', '2027-01-13']);
    expect(blocks).toHaveLength(4);
    // A merged block shows its first typed member.
    expect(merged[0].entity).toBe(ALEX);
    expect(merged[0].summary).toBe('Breakfast');
  });

  it('keeps linked events with other actual times apart, and merges the same actual times', () => {
    const plan = ['2027-01-12T15:00', '2027-01-12T16:00'];
    const swim = { summary: 'Swimming', group: 'g2' };
    expect(
      blocksOf([
        done(ALEX, plan, ['2027-01-12T15:10', '2027-01-12T16:00'], swim),
        done(SAM, plan, ['2027-01-12T15:00', '2027-01-12T16:00'], swim),
      ]),
    ).toEqual(['alex', 'sam']);
    expect(
      blocksOf([
        done(ALEX, plan, ['2027-01-12T15:10', '2027-01-12T16:05'], swim),
        done(SAM, plan, ['2027-01-12T15:10', '2027-01-12T16:05'], swim),
      ]),
    ).toEqual(['alex+sam']);
    // A planned member and one done at other times stand apart.
    expect(
      blocksOf([
        on(ALEX, ...plan, swim),
        done(SAM, plan, ['2027-01-12T15:10', '2027-01-12T16:05'], swim),
      ]),
    ).toEqual(['alex', 'sam']);
  });

  it('keeps a skipped member with the others done at another time than planned', () => {
    const plan = ['2027-01-12T15:00', '2027-01-12T16:00'];
    const actual = ['2027-01-12T15:20', '2027-01-12T16:20'];
    const swim = { summary: 'Swimming' };
    expect(
      blocksOf([
        done(ALEX, plan, actual, swim),
        on(SAM, ...plan, { ...swim, progress: 'skipped', reason: 'Ill' }),
        done(KIM, plan, actual, swim),
      ]),
    ).toEqual(['alex+sam+kim']);
    // Skipped alone with a planned one: the same plan, one block.
    expect(blocksOf([on(ALEX, ...plan, { ...swim, progress: 'skipped' }), on(SAM, ...plan, swim)])).toEqual([
      'alex+sam',
    ]);
  });

  it('lets a typed event with a source always absorb its foreign copy', () => {
    const copy = on(GOOGLE, '2027-01-12T10:00', '2027-01-12T11:00', {
      summary: 'Dentist appointment',
      uid: 'google-1',
      event_type: undefined,
      progress: undefined,
    });
    const ours = done(KIM, ['2027-01-12T10:00', '2027-01-12T11:00'], ['2027-01-12T10:20', '2027-01-12T11:30'], {
      summary: 'Dentist',
      source: { calendar: GOOGLE, uid: 'google-1', recurrence_id: null, missing: false },
    });
    // Another title and other actual times: still one block.
    const blocks = mergeEvents(indexAll([copy, ours]), LOOKS);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].members.map((m) => m.entity)).toEqual([KIM, GOOGLE]);
    expect(blocks[0].entity).toBe(KIM);
    expect(blocks[0].index).toBe(ours.index);
  });

  it('absorbs the foreign occurrence of the same day for a linked series, also when skipped', () => {
    const copies = ['2027-01-12', '2027-01-13'].map((day) =>
      on(GOOGLE, `${day}T18:00`, `${day}T19:00`, { summary: 'Choir', uid: 'g-series', recurrence_id: `${day}x` }),
    );
    const source = { calendar: GOOGLE, uid: 'g-series', recurrence_id: null, missing: false };
    const ours = [
      on(SAM, '2027-01-12T18:00', '2027-01-12T19:00', { summary: 'Singing', source, uid: 's', recurrence_id: 'a' }),
      on(SAM, '2027-01-13T18:00', '2027-01-13T19:00', {
        summary: 'Singing',
        source,
        uid: 's',
        recurrence_id: 'b',
        progress: 'skipped',
      }),
    ];
    const blocks = mergeEvents(indexAll([...copies, ...ours]), LOOKS);
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.members.map((m) => m.entity)).toEqual([SAM, GOOGLE]);
      expect(block.members[0].startDay).toBe(block.members[1].startDay);
    }
  });

  it('merges a foreign copy without a person by title and plan', () => {
    const plan = ['2027-01-12T15:00', '2027-01-12T16:00'];
    const actual = ['2027-01-12T15:30', '2027-01-12T16:30'];
    expect(
      blocksOf([on(GOOGLE, ...plan, { summary: 'Swimming', event_type: undefined }), done(ALEX, plan, actual, { summary: 'Swimming' })]),
    ).toEqual(['alex+family_google']);
  });

  it('never puts two events of one calendar into one block', () => {
    const swim = { summary: 'Swimming' };
    expect(
      blocksOf([on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', swim), on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', swim)]),
    ).toEqual(['alex', 'alex']);
  });

  it('leaves calendars that are not loaded out, and one calendar alone', () => {
    // Sam's calendar failed to load: Alex and Kim still merge.
    const swim = { summary: 'Swimming' };
    expect(
      blocksOf([on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', swim), on(KIM, '2027-01-12T15:00', '2027-01-12T16:00', swim)]),
    ).toEqual(['alex+kim']);
    expect(mergeEvents([], LOOKS)).toEqual([]);
    const single = indexAll([event({}), event({ summary: 'Other' })]);
    const blocks = mergeEvents(single, calendarLooks([{ entity: ALEX }], { [ALEX]: {} }, HASS));
    expect(blocks.map((b) => b.members)).toEqual([[single[0]], [single[1]]]);
    expect(membersOf(single[0])).toEqual([single[0]]);
  });
});

describe('several calendars: look of a merged event', () => {
  const now = at('2027-01-12T08:30:00Z');
  const ctx = {
    ...EN,
    now,
    today: '2027-01-12',
    types: TYPES,
    hass: PEOPLE_HASS,
    calendars: OURS,
    views: [...VIEWS],
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
  };
  const swimmers = () =>
    mergeEvents(
      indexAll([
        on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
        on(SAM, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
        on(GOOGLE, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming', event_type: undefined }),
      ]),
      LOOKS,
    );

  it('has a band per person in the order of entities, and every picture', () => {
    const [block] = swimmers();
    const view = eventView(block, ctx);
    // The foreign calendar without a person adds only its icon.
    expect(view.bands).toEqual([LOOKS[ALEX].color, LOOKS[SAM].color]);
    expect(view.people.map((p) => p.name)).toEqual(['Alex', 'Sam', 'Family']);
    expect(view.icon).toBe('mdi:sleep');
    expect(view.who).toBe('Alex, Sam, Family');
    expect(eventLabel(view)).toBe('15:00 – 16:00 · Swimming · Sleep · Planned · Alex, Sam, Family');
  });

  it('draws diagonal bands, the pictures and names the people', () => {
    const [block] = swimmers();
    const node = renderBlock(fakeDocument(), { ...eventView(block, ctx), filled: true });
    expect(node.style.backgroundImage).toBe(bandBackground([LOOKS[ALEX].color, LOOKS[SAM].color]));
    expect(node.style.backgroundImage).toMatch(/^linear-gradient\(135deg, #2196f3 0\.00% 50\.00%, #ff9800 50\.00% 100\.00%\)$/);
    expect(node.attributes['aria-label']).toContain('Alex, Sam, Family');
    expect(node.attributes['data-index']).toBe(String(block.index));
    const nodes = walk(node);
    const people = nodes.find((n) => n.className === 'people');
    expect(people.children.map((n) => [n.tagName, n.className, n.attributes.title])).toEqual([
      ['img', 'avatar', 'Alex'],
      ['span', 'avatar initial', 'Sam'],
      ['ha-icon', 'avatar calendar-icon', 'Family'],
    ]);
    expect(people.children[0].attributes.src).toBe('/api/image/alex.png');
    expect(people.children[1].text).toBe('S');
    expect(people.children[2].attributes.icon).toBe('mdi:home');
  });

  it('keeps text readable on every band', () => {
    expect(bandText(['#000000', '#3f51b5'])).toEqual({ color: '#ffffff', halo: false });
    expect(bandText(['#ffeb3b', '#ffffff'])).toEqual({ color: '#000000', halo: false });
    expect(bandText(['#ffeb3b', '#000000'])).toEqual({ color: '#ffffff', halo: true });
    expect(bandBackground(['#123456'])).toBe('#123456');
    expect(bandBackground([])).toBeNull();
    const node = renderBlock(fakeDocument(), { ...eventView(swimmers()[0], ctx), filled: true, bands: ['#ffeb3b', '#000000'] });
    expect(node.attributes).toHaveProperty('data-halo');
    expect(STYLES).toMatch(/\[data-halo\][^}]*text-shadow/);
  });

  it('keeps icon, title and pictures in a very short block', () => {
    const blocks = mergeEvents(
      indexAll([
        on(ALEX, '2027-01-12T07:00', '2027-01-12T07:20', { summary: 'Teeth' }),
        on(SAM, '2027-01-12T07:00', '2027-01-12T07:20', { summary: 'Teeth' }),
        on(ALEX, '2027-01-12T07:20', '2027-01-12T09:00', { summary: 'Walk' }),
      ]),
      LOOKS,
    );
    const grid = renderTimeGrid(fakeDocument(), viewPeriod('day', '2027-01-12'), blocks, ctx);
    const short = walk(grid).find((n) => n.className === 'block' && n.attributes.title.includes('Teeth'));
    expect(short.attributes).toHaveProperty('data-compact');
    expect(short.attributes).toHaveProperty('data-people');
    expect(walk(short).map((n) => n.className)).toEqual(
      expect.arrayContaining(['block-icon', 'block-title', 'people']),
    );
    expect(STYLES).toContain('.block[data-compact]:not([data-people]) > * { display: none; }');
  });

  it('draws the day as one common area with merged and side-by-side events', () => {
    const events = mergeEvents(
      indexAll([
        on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
        on(SAM, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
        on(KIM, '2027-01-12T15:30', '2027-01-12T17:00', { summary: 'Piano' }),
      ]),
      LOOKS,
    );
    const nodes = walk(renderTimeGrid(fakeDocument(), viewPeriod('day', '2027-01-12'), events, ctx));
    expect(nodes.filter((n) => n.className.split(' ')[0] === 'col')).toHaveLength(1);
    const blocks = nodes.filter((n) => n.className === 'block');
    expect(blocks).toHaveLength(2);
    expect(blocks.map((b) => b.style.width)).toEqual(['calc(50% - 2px)', 'calc(50% - 2px)']);
  });

  it('puts the bands into the month line and the pictures at the end of a list row', () => {
    const events = swimmers();
    const month = walk(renderMonth(fakeDocument(), viewPeriod('month', '2027-01-12', { firstWeekday: MONDAY }), events, ctx));
    const lines = month.filter((n) => n.className === 'month-event');
    expect(lines).toHaveLength(1);
    expect(lines[0].style.backgroundImage).toContain('linear-gradient');
    const row = renderEvent(fakeDocument(), eventView(events[0], ctx));
    expect(row.children.at(-1).className).toBe('people');
    expect(renderPeople(fakeDocument(), []).children).toEqual([]);
  });

  it('colors by type when asked, with the pictures still shown', () => {
    const view = eventView(swimmers()[0], { ...ctx, colorBy: 'type' });
    expect(view.color).toBe('#3f51b5');
    expect(view.bands).toBeNull();
    expect(view.people).toHaveLength(3);
  });

  it('opens an event only of a foreign calendar to show it, not to edit it', () => {
    const [block] = mergeEvents(indexAll([on(GOOGLE, '2027-01-12T10:00', '2027-01-12T11:00', { summary: 'Dentist' })]), LOOKS);
    const view = eventView(block, ctx);
    expect(view.editable).toBe(false);
    expect(view.openable).toBe(true);
    expect(view.bands).toEqual([LOOKS[GOOGLE].color]);
    expect(renderBlock(fakeDocument(), view).attributes.role).toBe('button');
    const details = eventDetails(block, { ...ctx, all: [block] });
    expect(details.actions).toEqual({ buttons: [], menu: [] });
    expect(details.offers).toEqual([]);
  });

  it('looks exactly as before with one calendar', () => {
    const single = { ...ctx, hass: HASS, calendars: { [ALEX]: { control: true } }, showCalendar: false, colorBy: 'type' };
    const looks = calendarLooks([{ entity: ALEX }], single.calendars, HASS);
    const events = indexAll([timed('2027-01-12T09:00', '2027-01-12T10:00'), timed('2027-01-12T09:00', '2027-01-12T10:00')]);
    const plain = renderTimeGrid(fakeDocument(), viewPeriod('day', '2027-01-12'), events, { ...single, looks: undefined });
    const merged = renderTimeGrid(fakeDocument(), viewPeriod('day', '2027-01-12'), mergeEvents(events, looks), {
      ...single,
      looks,
    });
    const strip = (node) => JSON.stringify(walk(node).map((n) => [n.tagName, n.className, n.attributes, n.style, n.text]));
    expect(strip(merged)).toBe(strip(plain));
  });
});

// --- Readable grid with a panel (issue #95, ADR-0007 amendment) --------------

describe('grid with a panel: height and scrolling', () => {
  it('has 48 px an hour beside the panel, 34 px below it, the 480 px day without', () => {
    expect(gridScale('wide')).toMatchObject({ hourPx: 48, visiblePx: 720, scroll: true });
    expect(gridScale('narrow')).toMatchObject({ hourPx: 34, visiblePx: 480, scroll: true });
    expect(gridScale('off')).toMatchObject({ hourPx: 20, visiblePx: 480, scroll: false });
    expect(gridScale(undefined).scroll).toBe(false);
    expect(gridScale('wide', 900).width).toBe(900);
    expect(gridScale('wide', 0).width).toBeNull();
  });

  it('makes the smallest block one line of text with a panel, an hour without', () => {
    expect(BLOCK_MIN_PX).toBe(18);
    expect(blockMinMinutes(gridScale('wide'))).toBe(22.5);
    expect((blockMinMinutes(gridScale('narrow')) / 60) * 34).toBeCloseTo(18);
    expect(blockMinMinutes(gridScale('off'))).toBe(60);
    expect(blockMinMinutes(null)).toBe(60);
    const short = [timed('2027-01-12T09:00', '2027-01-12T09:05')];
    expect(layoutDay(short, '2027-01-12', TZ, blockMinMinutes(gridScale('wide')))[0]).toMatchObject({
      top: 540,
      bottom: 562.5,
    });
    expect(layoutDay(short, '2027-01-12', TZ)[0]).toMatchObject({ top: 540, bottom: 600 });
    // It still grows only into free space.
    const next = timed('2027-01-12T09:15', '2027-01-12T10:00', { summary: 'Next' });
    const [first] = layoutDay([...short, next], '2027-01-12', TZ, blockMinMinutes(gridScale('narrow')));
    expect(first.bottom).toBe(555);
  });

  it('opens at 06:00 and converts the scroll position in minutes', () => {
    expect(GRID_START_MINUTES).toBe(360);
    expect(gridScrollTop(360, gridScale('wide'))).toBe(288);
    expect(gridScrollTop(360, gridScale('narrow'))).toBe(204);
    expect(gridScrollMinutes(288, gridScale('wide'))).toBe(360);
    expect(gridScrollMinutes(-5, gridScale('wide'))).toBe(0);
  });

  it('opens a little above 06:00, so that its label is whole', () => {
    expect(gridStartTop(gridScale('wide'))).toBe(278);
    expect(gridStartTop(gridScale('narrow'))).toBe(194);
  });

  it('gives the tapped time in a scrolled grid', () => {
    // Beside the panel, scrolled to 06:00: the column starts 288 px above the view.
    const height = 24 * 48;
    expect(tapMinutes(288, height)).toBe(360);
    expect(tapMinutes(288 + 2.5 * 48, height)).toBe(8 * 60 + 30);
    expect(tapMinutes(height - 1, height)).toBe(23 * 60 + 30);
    expect(tapMinutes(204 + 34, 24 * 34)).toBe(7 * 60);
  });

  it('estimates the width of a column without the axis and the scroll bar', () => {
    expect(columnWidth(gridScale('wide', 744), 7)).toBe(100);
    expect(columnWidth(gridScale('off', 732), 7)).toBe(100);
    expect(columnWidth(gridScale('wide'), 7)).toBeNull();
  });

  describe('the card keeps the scroll position', () => {
    const scrollerAt = () => {
      const listeners = [];
      return {
        scrollTop: 0,
        isConnected: true,
        addEventListener: (type, fn) => listeners.push([type, fn]),
        scroll(top) {
          this.scrollTop = top;
          for (const [type, fn] of listeners) if (type === 'scroll') fn();
        },
      };
    };
    const gridWith = (scroller) => ({ querySelector: (selector) => (selector === '.grid-scroll' ? scroller : null) });
    const keep = CunningPlanCard.prototype._keepGridScroll;

    it('opens at 06:00, then keeps what the user scrolled to on every redraw', () => {
      const card = {};
      const first = scrollerAt();
      keep.call(card, gridWith(first), gridScale('wide'));
      expect(first.scrollTop).toBe(278);
      first.scroll(480);
      // A minute tick, new data or an opened event draw the grid anew.
      for (let redraw = 0; redraw < 3; redraw += 1) {
        const again = scrollerAt();
        keep.call(card, gridWith(again), gridScale('wide'));
        expect(again.scrollTop).toBe(480);
      }
      // Below the panel the same time stands at the top.
      const narrow = scrollerAt();
      keep.call(card, gridWith(narrow), gridScale('narrow'));
      expect(narrow.scrollTop).toBe(340);
    });

    it('keeps it when the view or the period changes', () => {
      const card = { _gridMinutes: 600, _load: () => {} };
      CunningPlanCard.prototype._navigate.call(card, 'day', '2027-01-20');
      expect(card._gridMinutes).toBe(600);
      const scroller = scrollerAt();
      keep.call(card, gridWith(scroller), gridScale('wide'));
      expect(scroller.scrollTop).toBe(480);
    });

    it('draws again on the page once it is seen, so it can go to its time', () => {
      const resized = CunningPlanCard.prototype._resized;
      const hidden = (page) => ({ _page: page, _config: { panel: 'auto' }, _layout: 'narrow', _view: 'days', _scrolled: true, _render: vi.fn() });
      const card = { ...hidden({ narrow: true }), _tight: isTight(390) };
      resized.call(card, 390);
      expect(card._render).toHaveBeenCalledTimes(1);
      expect(card._scrolled).toBe(false);
      resized.call(card, 390);
      expect(card._render).toHaveBeenCalledTimes(1);
      // A card on a dashboard does as before.
      const other = { ...hidden(null), _tight: isTight(390) };
      resized.call(other, 390);
      expect(other._render).not.toHaveBeenCalled();
      expect(other._scrolled).toBe(true);
    });

    it('leaves a grid without a panel alone', () => {
      const card = {};
      keep.call(card, { querySelector: () => { throw new Error('looked for a scroller'); } }, gridScale('off'));
      expect(card._gridMinutes).toBeUndefined();
    });
  });
});

describe('grid with a panel: what a block shows', () => {
  const times = { start: '08:20', end: '11:50' };

  it('shows the range below the title, only the start when it is too narrow, nothing on one line', () => {
    expect(blockContent({ height: 32, width: 100, title: 'School', ...times })).toMatchObject({
      lines: 2,
      time: 'range',
      inline: false,
    });
    expect(blockContent({ height: 32, width: 80, title: 'School', ...times }).time).toBe('start');
    const one = blockContent({ height: 18, width: 80, title: 'School', ...times });
    expect(one).toMatchObject({ lines: 1, time: null });
    expect(blockContent({ height: 17, width: 80, title: 'School', ...times }).lines).toBe(0);
  });

  it('shows the start only if it fits whole, else no time at all', () => {
    const block = { height: 46, title: 'School', ...times };
    // 5 characters of 5.8 px and the 11 px of the sides: 40 px.
    expect(blockContent({ ...block, width: 40 }).time).toBe('start');
    expect(blockContent({ ...block, width: 39 }).time).toBeNull();
    expect(blockContent({ ...block, height: 18, width: 39 }).time).toBeNull();
    // "8:20 AM" has letters, which are wider.
    expect(blockContent({ ...block, width: 55, start: '8:20 AM', end: '11:50 AM' }).time).toBeNull();
    // Without a time the title still has its line and no picture takes it.
    expect(blockContent({ ...block, width: 22, people: 2 })).toMatchObject({ time: null, titleLines: 1 });
  });

  it('shows the symbol instead of a few letters in a block too narrow for four letters (#136)', () => {
    const block = { height: 46, title: 'Swimming', ...times, people: 1 };
    // 14 px icon and 4 characters of 6.5 px beside it, and the 11 px of the sides: 51 px.
    expect(blockContent({ ...block, width: 51, symbol: true }).symbol).toBeUndefined();
    const narrow = blockContent({ ...block, width: 50, symbol: true });
    expect(narrow).toMatchObject({ symbol: true, time: null, pictures: 1, more: 0 });
    // Not high enough for the picture below the symbol, or no room for its width.
    expect(blockContent({ ...block, height: 32, width: 50, symbol: true }).pictures).toBe(0);
    expect(blockContent({ ...block, width: 21, symbol: true }).pictures).toBe(0);
    // Without a symbol the first letters stay; so does the old answer for wide blocks.
    expect(blockContent({ ...block, width: 50 }).symbol).toBeUndefined();
    expect(blockContent({ ...block, height: 10, width: 30, symbol: true }).lines).toBe(0);
    expect(blockContent({ ...block, height: 10, width: 30, symbol: true }).symbol).toBeUndefined();
  });

  it('wraps a title only between words', () => {
    for (const title of ['Kindergarten', 'School ', 'Sleep']) {
      expect(blockContent({ height: 60, width: 45, title, ...times }).titleLines).toBe(1);
    }
    expect(blockContent({ height: 60, width: 45, title: 'Way to school', ...times }).titleLines).toBe(2);
    const rule = STYLES.match(/\.block-title\[data-two-lines\] \{[^}]*\}/)[0];
    expect(rule).toContain('overflow-wrap: normal');
    expect(rule).toContain('word-break: normal');
    expect(rule).not.toMatch(/anywhere|break-all|break-word|hyphens/);
    // The ellipsis of the one-line rule also ends a word too long in two lines.
    expect(STYLES).toMatch(/\.block-title \{[^}]*overflow: hidden; text-overflow: ellipsis/);
    // A time behind the title never shrinks to a rest of itself.
    expect(STYLES.match(/\.block-head \.block-time \{[^}]*\}/)[0]).not.toContain('flex');
  });

  it('puts the time behind the title of a one-line block if there is room (day view)', () => {
    const wide = blockContent({ height: 18, width: 600, title: 'Wake up', start: '06:45', end: '07:15', people: 3 });
    expect(wide).toMatchObject({ lines: 1, time: 'range', inline: true, pictures: 3, sharePictures: true });
    const phone = blockContent({ height: 18, width: 120, title: 'Wake up', start: '06:45', end: '07:15', people: 3 });
    expect(phone).toMatchObject({ time: 'start', inline: true, pictures: 0 });
  });

  it('lets the title take two lines when the block has room for them and the time', () => {
    const narrow = { width: 100, title: 'Lunch at grandma', ...times, people: 3 };
    expect(blockContent({ height: 46, ...narrow })).toMatchObject({ lines: 3, titleLines: 2, time: 'range' });
    expect(blockContent({ height: 32, ...narrow }).titleLines).toBe(1);
    expect(blockContent({ height: 46, ...narrow, width: 200 }).titleLines).toBe(1);
  });

  it('gives the pictures a row of their own when there is one, else the end of the last line', () => {
    const own = blockContent({ height: 60, width: 130, title: 'School', ...times, people: 3 });
    expect(own).toMatchObject({ lines: 4, sharePictures: false, pictures: 3 });
    const shared = blockContent({ height: 32, width: 145, title: 'School', ...times, people: 3 });
    expect(shared).toMatchObject({ lines: 2, sharePictures: true, pictures: 3 });
    expect(blockContent({ height: 32, width: 120, title: 'School', ...times, people: 3 })).toMatchObject({
      pictures: 0,
      more: 3,
    });
  });

  it('lets the title win: pictures are left out from the end', () => {
    const long = blockContent({ height: 18, width: 80, title: 'Swimming lessons', ...times, people: 3 });
    // One circle for everybody stays, the title keeps a few letters.
    expect(long).toMatchObject({ time: null, pictures: 0, more: 3 });
    expect(blockContent({ height: 18, width: 60, title: 'Swimming lessons', ...times, people: 3 }).more).toBe(0);
    expect(blockContent({ height: 18, width: null, title: 'School', ...times, people: 3 }).pictures).toBe(3);
  });

  it('counts how many stacked pictures fit', () => {
    // Each further picture overlaps by a quarter.
    expect([picturesWidth(0), picturesWidth(1), picturesWidth(3), picturesWidth(3, 12)]).toEqual([0, 16, 40, 30]);
    expect([15, 16, 28, 40, 100].map((free) => picturesThatFit(free, 3))).toEqual([0, 1, 2, 3, 3]);
    expect(picturesThatFit(-10, 3)).toBe(0);
  });

  it('shows as many pictures as fit and "+n" for the rest', () => {
    // A narrow block (45 px), a block of a phone in 3 days (33 px), a large one.
    const shown = (free) => [1, 2, 3, 5].map((count) => Object.values(fitPictures(free, count)).join('+'));
    expect(shown(15)).toEqual(['0+0', '0+0', '0+0', '0+0']);
    expect(shown(22)).toEqual(['1+0', '0+2', '0+3', '0+5']);
    expect(shown(34)).toEqual(['1+0', '2+0', '1+2', '1+4']);
    expect(shown(200)).toEqual(['1+0', '2+0', '3+0', '5+0']);
    for (const [width, people, expected] of [
      [45, 5, { pictures: 1, more: 4 }],
      [200, 5, { pictures: 5, more: 0 }],
    ]) {
      expect(blockContent({ height: 80, width, title: 'School', ...times, people })).toMatchObject(expected);
    }
  });

  it('gives the title priority in a low block', () => {
    const low = (people, width) => blockContent({ height: 18, width, title: 'Climbing', people });
    const shown = [1, 2, 3, 5].map((n) => [low(n, 110).pictures, low(n, 110).more]);
    expect(shown).toEqual([[1, 0], [2, 0], [1, 2], [1, 4]]);
    // Nothing beside the whole title: one circle, the title keeps a few letters.
    expect(low(1, 70)).toMatchObject({ pictures: 1, more: 0 });
    expect(low(5, 70)).toMatchObject({ pictures: 0, more: 5 });
    expect(low(3, 45)).toMatchObject({ pictures: 0, more: 0 });
    expect(picturesBesideTitle(100, 'Climbing', 3)).toEqual({ pictures: 3, more: 0 });
  });

  it('draws "+n", keeps everybody in the label and overlaps by a quarter in the style', () => {
    const period = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const ctx = {
      ...EN,
      now: at('2027-01-12T08:30:00Z'),
      today: '2027-01-12',
      types: TYPES,
      hass: PEOPLE_HASS,
      calendars: OURS,
      looks: LOOKS,
      showCalendar: true,
      colorBy: 'calendar',
    };
    const events = mergeEvents(
      indexAll([ALEX, SAM, KIM].map((who) => on(who, '2027-01-12T08:20', '2027-01-12T11:50', { summary: 'Up' }))),
      LOOKS,
    );
    for (const layout of ['narrow', 'off']) {
      const nodes = walk(renderTimeGrid(fakeDocument(), period, events, { ...ctx, grid: gridScale(layout, 360) }));
      const block = nodes.find((n) => n.className === 'block');
      expect(walk(block).find((n) => n.className === 'avatar avatar-more').text).toMatch(/^\+[23]$/);
      for (const name of ['Alex', 'Sam', 'Kim']) expect(block.attributes['aria-label']).toContain(name);
    }
    expect(STYLES).toContain('.block .avatar + .avatar, .chip .avatar + .avatar { margin-left: -4px; }');
    expect(STYLES).toContain('.block[data-compact][data-people] .avatar + .avatar { margin-left: -3px; }');
  });
});

describe('grid with a panel: drawing', () => {
  const now = at('2027-01-12T08:30:00Z');
  const ctx = {
    ...EN,
    now,
    today: '2027-01-12',
    types: TYPES,
    hass: PEOPLE_HASS,
    calendars: OURS,
    views: [...VIEWS],
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
  };
  const school = () =>
    mergeEvents(
      indexAll([
        on(ALEX, '2027-01-12T08:20', '2027-01-12T11:50', { summary: 'School' }),
        on(SAM, '2027-01-12T08:20', '2027-01-12T11:50', { summary: 'School' }),
        on(KIM, '2027-01-12T08:20', '2027-01-12T11:50', { summary: 'School' }),
        on(ALEX, '2027-01-12T06:45', '2027-01-12T07:00', { summary: 'Wake up' }),
      ]),
      LOOKS,
    );

  it('scrolls a higher grid below the heads, with a label every 2 hours', () => {
    const week = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const grid = renderTimeGrid(fakeDocument(), week, school(), { ...ctx, grid: gridScale('wide', 744) });
    expect(grid.className).toBe('grid scroll');
    expect(grid.children.map((n) => n.className)).toEqual(['grid-row grid-head', 'grid-scroll']);
    const [, scroller] = grid.children;
    expect(scroller.style.maxHeight).toBe('720px');
    const body = scroller.children[0];
    expect(body.className).toBe('grid-row grid-body');
    expect(body.style.height).toBe('1152px');
    const hours = walk(grid).filter((n) => n.className === 'hour');
    expect(hours.map((n) => n.text)).toEqual(['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22']);
    expect(STYLES).toContain('scrollbar-gutter: stable');
    expect(STYLES).toContain('calc(100% / 12)');
  });

  it('writes the time in the block and names everybody, also without a picture', () => {
    const day = viewPeriod('day', '2027-01-12');
    const nodes = walk(renderTimeGrid(fakeDocument(), day, school(), { ...ctx, grid: gridScale('wide', 744) }));
    const block = nodes.find((n) => n.className === 'block' && n.attributes.title.includes('School'));
    expect(walk(block).find((n) => n.className === 'block-time').text).toBe('08:20 – 11:50');
    expect(walk(block).filter((n) => n.className.startsWith('avatar'))).toHaveLength(3);
    // A week in a narrow card: seven columns of about 40 px, too narrow for
    // four letters, so the symbol stands for the title (#136).
    const week = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const narrow = walk(renderTimeGrid(fakeDocument(), week, school(), { ...ctx, grid: gridScale('narrow', 330) }));
    const small = narrow.find((n) => n.className === 'block' && n.attributes.title.includes('School'));
    expect(small.attributes).toHaveProperty('data-symbol');
    expect(walk(small).some((n) => n.className === 'block-time')).toBe(false);
    // The pictures stand below each other where the height allows (#238).
    expect(walk(small).filter((n) => n.className.startsWith('avatar')).length).toBeLessThanOrEqual(3);
    for (const name of ['Alex', 'Sam', 'Kim']) expect(small.attributes['aria-label']).toContain(name);
    // A one-line block in the day view has its time behind the title.
    const wake = nodes.find((n) => n.className === 'block' && n.attributes.title.includes('Wake up'));
    expect(wake.attributes['data-lines']).toBe('1');
    const head = wake.children.find((n) => n.className === 'block-head');
    expect(head.children.map((n) => n.className).slice(-3)).toEqual(['block-icon', 'block-title', 'block-time']);
    expect(head.children.at(-1).text).toBe('06:45 – 07:00');
  });

  it('sizes the symbol to the column, at least 12 px, and leaves it out below (#238)', () => {
    const times = { start: '08:20', end: '11:50' };
    expect(symbolSize(39)).toBe(18);
    expect(symbolSize(15.9)).toBe(15);
    expect(symbolSize(12)).toBe(12);
    expect(symbolSize(11.9)).toBe(0);
    const block = { height: 46, title: 'Swimming', ...times, people: 1, symbol: true };
    expect(blockContent({ ...block, width: 6 + 14 })).toMatchObject({ symbol: true, symbolPx: 14, pictures: 0 });
    expect(blockContent({ ...block, width: 6 + 11 })).toMatchObject({ symbol: true, symbolPx: 0 });
    // Two events side by side in a week on a phone, 390 px wide: a column of about 46 px.
    expect(blockContent({ ...block, height: 200, width: 23 })).toMatchObject({ symbolPx: 17, pictures: 1 });
  });

  it('stacks the pictures of several people below the symbol, else the first and "+n" (#238)', () => {
    const times = { start: '08:20', end: '11:50' };
    const block = { title: 'Swimming', ...times, symbol: true, width: 50 };
    // Symbol 18 px and the edge, then 16 px for the first picture, 12 px for each further one.
    const room = (pictures) => BLOCK_EDGE_PX + BLOCK_SYMBOL_PX + picturesWidth(pictures);
    expect(blockContent({ ...block, height: room(3), people: 3 })).toMatchObject({ pictures: 3, more: 0 });
    expect(blockContent({ ...block, height: room(2), people: 3 })).toMatchObject({ pictures: 1, more: 2 });
    expect(blockContent({ ...block, height: room(1), people: 3 })).toMatchObject({ pictures: 0, more: 3 });
    expect(blockContent({ ...block, height: room(1) - 1, people: 3 })).toMatchObject({ pictures: 0, more: 0 });
    expect(blockContent({ ...block, width: 6 + 15, height: room(3), people: 3 })).toMatchObject({ pictures: 0, more: 0 });
  });

  it('draws three events at the same time as symbols that keep the whole label (#136)', () => {
    const week = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const titles = ['Swimming', 'Piano', 'Football'];
    const events = indexAll(titles.map((summary) => on(ALEX, '2027-01-12T15:00', '2027-01-12T16:30', { summary })));
    const nodes = walk(renderTimeGrid(fakeDocument(), week, events, { ...ctx, grid: gridScale('narrow', 600) }));
    const blocks = nodes.filter((n) => n.className === 'block');
    expect(blocks).toHaveLength(3);
    for (const title of titles) {
      expect(blocks.filter((b) => b.attributes['aria-label'].includes(title))).toHaveLength(1);
    }
    for (const block of blocks) {
      expect(block.attributes).toHaveProperty('data-symbol');
      expect(block.attributes.role).toBe('button');
      expect(walk(block).some((n) => n.className === 'block-title' || n.className === 'block-time')).toBe(false);
      expect(walk(block).some((n) => n.className === 'block-icon block-symbol')).toBe(true);
    }
    expect(STYLES).toContain('--mdc-icon-size: 18px');
  });

  it('keeps the pictures off the text line they share', () => {
    const day = viewPeriod('day', '2027-01-12');
    const nodes = walk(renderTimeGrid(fakeDocument(), day, school(), { ...ctx, grid: gridScale('wide', 744) }));
    const wake = nodes.find((n) => n.className === 'block' && n.attributes.title.includes('Wake up'));
    const head = wake.children.find((n) => n.className === 'block-head');
    expect(head.style.paddingRight).toBe(`${picturesWidth(1) + 2}px`);
  });

  it('draws a card with one calendar exactly as before', () => {
    const single = { ...EN, now, today: '2027-01-12', types: TYPES, hass: HASS, views: [...VIEWS] };
    const week = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const events = indexAll([
      timed('2027-01-12T07:50', '2027-01-12T08:20', { summary: 'Short' }),
      timed('2027-01-12T08:20', '2027-01-12T11:50', { summary: 'Long' }),
    ]);
    const strip = (node) => JSON.stringify(walk(node).map((n) => [n.tagName, n.className, n.attributes, n.style, n.text]));
    const before = renderTimeGrid(fakeDocument(), week, events, single);
    const off = renderTimeGrid(fakeDocument(), week, events, { ...single, grid: gridScale('off', 700) });
    expect(strip(off)).toBe(strip(before));
    expect(off.className).toBe('grid');
    expect(walk(off).some((n) => n.className === 'grid-scroll' || n.className === 'block-time')).toBe(false);
    expect(walk(off).filter((n) => n.className === 'hour').map((n) => n.text)[0]).toBe('03');
    expect(STYLES).toContain('.grid-body { height: 480px;');
  });

  it('lets the list beside the panel be as high as the grid', () => {
    expect(STYLES).toContain('.layout.wide .timeline { max-height: 720px; }');
    expect(STYLES).toContain('.timeline { max-height: 480px;');
  });
});

// --- Panel (ADR-0009, issue #64) -------------------------------------------

describe('panel: config', () => {
  it('is on by itself with several calendars and off with one', () => {
    expect(PANEL).toEqual(['auto', 'off']);
    expect(normalizeConfig({ entities: [ALEX] }).panel).toBe('off');
    expect(normalizeConfig({ entities: [] }).panel).toBe('off');
    expect(normalizeConfig({ entities: [ALEX, SAM] }).panel).toBe('auto');
    expect(normalizeConfig({ entities: [ALEX, SAM], panel: 'off' }).panel).toBe('off');
    expect(normalizeConfig({ entities: [ALEX], panel: 'auto' }).panel).toBe('auto');
    expect(() => normalizeConfig({ entities: [ALEX], panel: 'left' })).toThrow(/panel/);
    expect(() => normalizeConfig({ entities: [ALEX], panel: true })).toThrow(/panel/);
  });

  it('has an editor field and texts in English and German', () => {
    const schema = editorSchema([], { lang: 'de' });
    const panel = schema.find((item) => item.name === 'panel');
    expect(panel.selector.select.options).toEqual([
      { value: 'auto', label: 'Automatisch' },
      { value: 'off', label: 'Aus' },
    ]);
    for (const key of Object.keys(TEXTS.en)) expect(TEXTS.de).toHaveProperty(key);
    expect(t('en', 'editor_panel')).toBe('Panel');
  });
});

describe('panel: layout from the width of the card', () => {
  it('stands beside the calendar from 900 px, above it below', () => {
    expect(PANEL_WIDE_PX).toBe(900);
    expect(panelLayout('auto', 899)).toBe('narrow');
    expect(panelLayout('auto', 900)).toBe('wide');
    expect(panelLayout('auto', 320)).toBe('narrow');
    expect(panelLayout('off', 1600)).toBe('off');
    expect(panelLayout('off', 320, 'wide')).toBe('off');
  });

  it('does not flicker around the limit', () => {
    const lower = PANEL_WIDE_PX - PANEL_HYSTERESIS_PX;
    expect(PANEL_HYSTERESIS_PX).toBeGreaterThan(0);
    // Going down, a wide card stays wide a little below the limit ...
    expect(panelLayout('auto', PANEL_WIDE_PX - 1, 'wide')).toBe('wide');
    expect(panelLayout('auto', lower, 'wide')).toBe('wide');
    expect(panelLayout('auto', lower - 1, 'wide')).toBe('narrow');
    // ... and going up, a narrow one becomes wide only at the limit.
    expect(panelLayout('auto', lower, 'narrow')).toBe('narrow');
    expect(panelLayout('auto', PANEL_WIDE_PX - 1, 'narrow')).toBe('narrow');
    expect(panelLayout('auto', PANEL_WIDE_PX, 'narrow')).toBe('wide');
    // From off (the option changed) the width alone decides.
    expect(panelLayout('auto', PANEL_WIDE_PX - 1, 'off')).toBe('narrow');
  });

  it('keeps its layout while the card has no width', () => {
    expect(panelLayout('auto', 0, 'wide')).toBe('wide');
    expect(panelLayout('auto', Number.NaN, 'narrow')).toBe('narrow');
    expect(panelLayout('auto', undefined)).toBe('narrow');
    expect(panelLayout('auto', 0, 'off')).toBe('narrow');
  });

  it('leaves no horizontal scrolling at 320 px', () => {
    // The wide column is fixed, the calendar beside it may shrink.
    expect(STYLES).toContain(`.layout.wide { display: grid; grid-template-columns: ${PANEL_WIDTH_PX}px minmax(0, 1fr);`);
    expect(PANEL_WIDTH_PX).toBe(270);
    // Narrow: the pictures wrap, the next event shrinks, the month's days share the width.
    expect(STYLES).toMatch(/\.person-switches \{[^}]*flex-wrap: wrap;[^}]*min-width: 0;/);
    expect(STYLES).toMatch(/\.next\.compact \{[^}]*flex: 1 1 0;/);
    expect(STYLES).toMatch(/\.next-when, \.next-name \{[^}]*text-overflow: ellipsis;/);
    expect(STYLES).toContain('.mini-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }');
    expect(STYLES).toMatch(/\.calendar-name \{[^}]*min-width: 0;/);
    expect(STYLES).toContain(':host { display: block; }');
  });
});

describe('panel: small month', () => {
  it('crosses the change of year with Sunday as first weekday', () => {
    const period = viewPeriod('week', '2027-01-01', { firstWeekday: SUNDAY });
    expect([period.firstDay, period.lastDay]).toEqual(['2026-12-27', '2027-01-02']);
    const weeks = miniMonth(period, '2026-12-31', SUNDAY);
    expect(weeks).toHaveLength(6);
    expect(weeks[0].map((cell) => cell.day)).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(weeks[0].map((cell) => cell.inMonth)).toEqual([false, false, false, false, false, true, true]);
    expect(weeks[0].every((cell) => cell.inPeriod)).toBe(true);
    expect(weeks[0].filter((cell) => cell.isToday).map((cell) => cell.day)).toEqual(['2026-12-31']);
    expect(weeks.flat().filter((cell) => cell.inPeriod)).toHaveLength(7);
    expect(weeks.at(-1)[0].day).toBe('2027-01-31');
  });

  it('shows the month of the shown day, with Monday first', () => {
    const period = viewPeriod('week', '2026-12-30', { firstWeekday: MONDAY });
    const weeks = miniMonth(period, '2027-01-13', MONDAY);
    expect(weeks[0][0].day).toBe('2026-11-30');
    const last = weeks.at(-1);
    expect(last.map((cell) => cell.day)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(last.every((cell) => cell.inPeriod)).toBe(true);
    expect(last.map((cell) => cell.inMonth)).toEqual([true, true, true, true, false, false, false]);
    expect(weeks.flat().some((cell) => cell.isToday)).toBe(false);
  });
});

describe('panel: next event', () => {
  // Wednesday 13 January 2027, 13:45 in Zurich.
  const now = at('2027-01-13T12:45:00Z');
  const ctx = { ...EN, now, today: '2027-01-13', types: TYPES, hass: HASS };
  const next = (events) => nextEvent(events, now);

  it('is the event running now', () => {
    const running = timed('2027-01-13T13:00', '2027-01-13T14:00', { summary: 'Lunch' });
    const later = timed('2027-01-13T15:00', '2027-01-13T16:30', { summary: 'Football' });
    const result = next([later, running]);
    expect(result).toEqual({ event: running, running: true });
    expect(nextText(result, ctx)).toBe('Now, until 14:00');
    expect(nextText(result, { ...ctx, ...DE })).toBe('Jetzt, bis 14:00');
  });

  it('says how long until it starts today', () => {
    const football = timed('2027-01-13T15:00', '2027-01-13T16:30', { summary: 'Football' });
    const result = next([football]);
    expect(result).toEqual({ event: football, running: false });
    expect(nextText(result, ctx)).toBe('Next, in 1 h 15 min');
    expect(nextText(result, { ...ctx, ...DE })).toBe('Als Nächstes, in 1 Std. 15 Min.');
  });

  it('names tomorrow and later days', () => {
    const tomorrow = timed('2027-01-14T08:00', '2027-01-14T12:00', { summary: 'School' });
    expect(nextText(next([tomorrow]), ctx)).toBe('Next, tomorrow 08:00');
    expect(nextText(next([tomorrow]), { ...ctx, ...DE })).toBe('Als Nächstes, morgen 08:00');
    const saturday = timed('2027-01-16T10:00', '2027-01-16T11:00', { summary: 'Swimming' });
    const text = nextText(next([saturday]), ctx);
    expect(text).toMatch(/^Next, .*16.* 10:00$/);
  });

  it('is none when nothing comes within the days ahead', () => {
    expect(next([])).toBeNull();
    expect(nextText(null, ctx)).toBe('Nothing in the next 7 days');
    expect(nextText(undefined, ctx)).toBe('Loading…');
    expect(NEXT_DAYS).toBe(7);
    const far = timed('2027-01-20T14:00', '2027-01-20T15:00');
    const past = timed('2027-01-13T08:00', '2027-01-13T12:00');
    const allDay = event({ start: { date: '2027-01-13' }, end: { date: '2027-01-14' } });
    const skipped = timed('2027-01-13T15:00', '2027-01-13T16:00', { progress: 'skipped' });
    const finished = timed('2027-01-13T13:00', '2027-01-13T14:00', { progress: 'done' });
    expect(next([far, past, allDay, skipped, finished])).toBeNull();
    const inside = timed('2027-01-20T13:00', '2027-01-20T14:00');
    expect(next([far, inside]).event).toBe(inside);
  });

  it('takes the earlier of two and counts whole minutes', () => {
    const a = timed('2027-01-13T16:00', '2027-01-13T17:00', { summary: 'B' });
    const b = timed('2027-01-13T14:00', '2027-01-13T15:00', { summary: 'A' });
    expect(next([a, b]).event).toBe(b);
    expect(nextText(next([b]), ctx)).toBe('Next, in 15 min');
    expect(durationText(30 * 1000, 'en')).toBe('1 min');
    expect(durationText(60 * 60 * 1000, 'en')).toBe('1 h');
    expect(durationText(61 * 60 * 1000 + 1, 'de')).toBe('1 Std. 2 Min.');
  });
});

describe('panel: calendars switched off', () => {
  const swim = () =>
    indexAll([
      on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
      on(SAM, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' }),
      on(GOOGLE, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming', event_type: undefined }),
      on(SAM, '2027-01-12T17:00', '2027-01-12T18:00', { summary: 'Piano' }),
    ]);
  const ctx = {
    ...EN,
    now: at('2027-01-12T08:30:00Z'),
    types: TYPES,
    hass: PEOPLE_HASS,
    calendars: OURS,
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
  };

  it('takes a person out of a merged event', () => {
    const blocks = mergeEvents(hideCalendars(swim(), new Set([SAM])), LOOKS);
    expect(blocks).toHaveLength(1);
    const [block] = blocks;
    expect(block.members.map((m) => m.entity)).toEqual([ALEX, GOOGLE]);
    const view = eventView(block, ctx);
    expect(view.bands).toEqual([LOOKS[ALEX].color]);
    expect(view.people.map((p) => p.name)).toEqual(['Alex', 'Family']);
  });

  it('leaves what only the others have, and nothing when all are off', () => {
    const [block] = mergeEvents(hideCalendars(swim(), new Set([ALEX, SAM])), LOOKS);
    expect(block.entity).toBe(GOOGLE);
    expect(block.members).toHaveLength(1);
    expect(mergeEvents(hideCalendars(swim(), new Set(SEVERAL)), LOOKS)).toEqual([]);
    const all = swim();
    expect(hideCalendars(all, new Set())).toBe(all);
    expect(hideCalendars(all, undefined)).toBe(all);
  });

  it('lists every calendar in the order of entities with its switch', () => {
    const calendars = panelCalendars(LOOKS, new Set([SAM]));
    expect(calendars.map((c) => [c.entity, c.name, c.shown])).toEqual([
      [ALEX, 'Alex', true],
      [SAM, 'Sam', false],
      [KIM, 'Kim calendar', true],
      [GOOGLE, 'Family', true],
    ]);
    expect(calendars[0]).toMatchObject({ picture: '/api/image/alex.png', color: LOOKS[ALEX].color });
    expect(panelCalendars(undefined)).toEqual([]);
  });
});

describe('panel: rendering', () => {
  const now = at('2027-01-13T12:45:00Z');
  const ctx = {
    ...EN,
    now,
    today: '2027-01-13',
    types: TYPES,
    hass: PEOPLE_HASS,
    calendars: OURS,
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
  };
  const football = mergeEvents(
    indexAll([
      on(KIM, '2027-01-13T16:00', '2027-01-13T17:30', { summary: 'Football' }),
      on(GOOGLE, '2027-01-13T16:00', '2027-01-13T17:30', { summary: 'Football', event_type: undefined }),
    ]),
    LOOKS,
  );
  const model = (extra = {}) => ({
    layout: 'wide',
    open: false,
    title: 'January 2027',
    period: viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }),
    view: 'week',
    next: nextEvent(football, now),
    calendars: panelCalendars(LOOKS, new Set([SAM])),
    canAdd: true,
    firstWeekday: MONDAY,
    ...extra,
  });
  const byClass = (node, name) => walk(node).filter((n) => n.className.split(' ').includes(name));

  it('shows today, the next event, the small month, the switches and "Add event" when wide', () => {
    const panel = renderPanel(fakeDocument(), model(), ctx);
    expect(panel.className).toBe('panel wide');
    expect(byClass(panel, 'panel-date')[0].text).toBe('Wednesday 13 January');
    const [next] = byClass(panel, 'next');
    expect(next.textContent).toContain('Next, in 2 h 15 min');
    expect(next.textContent).toContain('Football');
    expect(next.textContent).toContain('16:00 – 17:30');
    expect(byClass(next, 'avatar').map((n) => n.attributes.title)).toEqual(['Kim calendar', 'Family']);
    const days = byClass(panel, 'mini-day');
    expect(days).toHaveLength(35);
    expect(days.filter((n) => n.className.includes('in-period')).map((n) => n.attributes['data-goto'])).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ]);
    const today = days.find((n) => n.attributes['aria-current'] === 'date');
    expect(today.attributes['data-goto']).toBe('2027-01-13');
    expect(today.attributes['aria-label']).toBe('Today · Wednesday 13 January');
    const add = byClass(panel, 'panel-add');
    expect(add.map((n) => [n.tagName, n.text, n.attributes['data-action']])).toEqual([['ha-button', 'Add event', 'add']]);
    // No row with pictures and no opening part: everything is shown.
    expect(byClass(panel, 'panel-toggle')).toEqual([]);
    expect(byClass(panel, 'person-switch')).toEqual([]);
    expect(byClass(panel, 'panel-more')[0].hidden).toBeUndefined();
  });

  it('makes every switch a real button with aria-pressed', () => {
    const panel = renderPanel(fakeDocument(), model(), ctx);
    const switches = byClass(panel, 'calendar-switch');
    expect(switches.map((n) => [n.tagName, n.attributes.type, n.attributes['data-calendar'], n.attributes['aria-pressed']])).toEqual([
      ['button', 'button', ALEX, 'true'],
      ['button', 'button', SAM, 'false'],
      ['button', 'button', KIM, 'true'],
      ['button', 'button', GOOGLE, 'true'],
    ]);
    expect(switches[0].textContent).toBe('Alex');
    expect(byClass(switches[0], 'switch')[0].attributes['aria-hidden']).toBe('true');
    const focus = walk(panel)
      .filter((n) => n.attributes['data-focus'])
      .map((n) => n.attributes['data-focus']);
    expect(new Set(focus).size).toBe(focus.length);
    for (const node of walk(panel).filter((n) => n.attributes['data-focus'] && n.tagName !== 'ha-button')) {
      expect(node.tagName).toBe('button');
    }
  });

  it('leaves out the small month in the month view and "Add event" without permission', () => {
    const panel = renderPanel(fakeDocument(), model({ view: 'month', canAdd: false }), ctx);
    expect(byClass(panel, 'mini-month')).toEqual([]);
    expect(byClass(panel, 'panel-add')).toEqual([]);
    expect(byClass(panel, 'calendar-switch')).toHaveLength(4);
  });

  it('is a row with the pictures and the next event when narrow, that opens', () => {
    const closed = renderPanel(fakeDocument(), model({ layout: 'narrow' }), ctx);
    expect(closed.className).toBe('panel narrow');
    const [toggle] = byClass(closed, 'panel-toggle');
    expect(toggle.tagName).toBe('button');
    expect(toggle.attributes['aria-expanded']).toBe('false');
    expect(toggle.attributes['aria-controls']).toBe(PANEL_MORE_ID);
    expect(toggle.textContent).toBe('January 2027');
    const [more] = byClass(closed, 'panel-more');
    expect(more.attributes.id).toBe(PANEL_MORE_ID);
    expect(more.hidden).toBe(true);
    const people = byClass(closed, 'person-switch');
    expect(people.map((n) => [n.attributes['aria-label'], n.attributes['aria-pressed']])).toEqual([
      ['Alex', 'true'],
      ['Sam', 'false'],
      ['Kim calendar', 'true'],
      ['Family', 'true'],
    ]);
    const [next] = byClass(closed, 'next');
    expect(next.className).toBe('next compact');
    expect(next.textContent).toBe('Next, in 2 h 15 minFootball');
    // "Add event" is the floating + outside the card, not a button here.
    expect(byClass(closed, 'panel-add')).toEqual([]);
    expect(byClass(closed, 'panel-today')).toEqual([]);

    const open = renderPanel(fakeDocument(), model({ layout: 'narrow', open: true }), ctx);
    expect(byClass(open, 'panel-toggle')[0].attributes['aria-expanded']).toBe('true');
    expect(byClass(open, 'panel-more')[0].hidden).toBe(false);
    expect(byClass(open, 'mini-day')).toHaveLength(35);
    expect(byClass(open, 'calendar-switch')).toHaveLength(4);
  });

  it('has title, previous, Today and next in the narrow first row (#97)', () => {
    const panel = renderPanel(fakeDocument(), model({ layout: 'narrow' }), ctx);
    const [head] = byClass(panel, 'panel-head');
    // First child of the panel: the keyboard reaches it first, as it is seen.
    expect(panel.children[0]).toBe(head);
    expect(head.children[0].className).toBe('panel-toggle');
    const buttons = byClass(head, 'nav-button');
    expect(
      buttons.map((n) => [n.tagName, n.attributes.type, n.attributes['data-action'], n.attributes['aria-label'] ?? n.text]),
    ).toEqual([
      ['button', 'button', 'previous', 'Previous'],
      ['button', 'button', 'today', 'Today'],
      ['button', 'button', 'next', 'Next'],
    ]);
    // Every one has its own name for the focus after a redraw.
    expect(buttons.map((n) => n.attributes['data-focus'])).toEqual(['previous', 'today', 'next']);

    const de = renderPanel(fakeDocument(), model({ layout: 'narrow' }), { ...ctx, ...DE });
    expect(byClass(de, 'nav-button').map((n) => n.attributes['aria-label'] ?? n.text)).toEqual([
      'Zurück',
      'Heute',
      'Weiter',
    ]);
  });

  it('has no + in the panel: it floats outside the card, narrow or wide', () => {
    const narrow = renderPanel(fakeDocument(), model({ layout: 'narrow', canAdd: true }), ctx);
    expect(byClass(narrow, 'panel-plus')).toEqual([]);
    expect(byClass(narrow, 'nav-button')).toHaveLength(3);
    expect(byClass(narrow, 'panel-add')).toEqual([]);
    const wide = renderPanel(fakeDocument(), model(), ctx);
    expect(byClass(wide, 'panel-head')).toEqual([]);
    expect(byClass(wide, 'nav-button')).toEqual([]);
  });

  it('says it is loading before the events arrive and writes names as text only', () => {
    const looks = calendarLooks([{ entity: ALEX, name: '<img src=x onerror=alert(1)>' }], {}, {});
    const panel = renderPanel(
      fakeDocument(),
      model({ next: undefined, calendars: panelCalendars(looks), layout: 'narrow', open: true }),
      { ...ctx, looks },
    );
    expect(byClass(panel, 'next-when')[0].text).toBe('Loading…');
    expect(byClass(panel, 'calendar-name')[0].text).toBe('<img src=x onerror=alert(1)>');
  });
});

// --- Opened event (ADR-0009, issue #65) --------------------------------------

describe('opened event', () => {
  // 09:30 in Zurich.
  const now = at('2027-01-12T08:30:00Z');
  const ctxOf = (all, extra = {}) => ({
    ...EN,
    now,
    today: '2027-01-12',
    types: TYPES,
    hass: PEOPLE_HASS,
    calendars: OURS,
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
    views: [...VIEWS],
    all,
    ...extra,
  });
  /** The merged blocks of `events` and the details of the one holding the first. */
  const open = (events, extra = {}, state = {}) => {
    const all = indexAll(events);
    const blocks = mergeEvents(all, LOOKS);
    const block = blocks.find((b) => b.members.includes(all[0]));
    const ctx = ctxOf(all, extra);
    return { all, blocks, block, ctx, details: eventDetails(block, ctx, state) };
  };
  const texts = (entries) => entries.map((e) => (e.label ? `${e.label}: ${e.value}` : e.value));
  const foreign = { event_type: undefined, progress: undefined };
  const swim = (entity, raw = {}) => on(entity, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming', ...raw });
  const pool = (raw = {}) =>
    on(GOOGLE, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Pool', ...foreign, uid: 'g-1', ...raw });
  const night = (raw = {}) =>
    done(ALEX, ['2027-01-11T21:00', '2027-01-12T06:30'], ['2027-01-11T21:25', '2027-01-12T06:50'], raw);

  describe('date of a multi-day event (#135)', () => {
    it('names both ends of an all-day event, last day inclusive', () => {
      const e = on(ALEX, '2027-01-11T00:00', '2027-01-11T00:00', {
        summary: 'School holidays',
        start: { date: '2027-01-11' },
        end: { date: '2027-01-16' },
      });
      const { details } = open([e]);
      expect(details.date).toBe('Monday 11 January – Friday 15 January');
    });

    it('names both ends of a timed event that ends on another day', () => {
      const { details } = open([night()]);
      expect(details.date).toBe('Monday 11 January – Tuesday 12 January');
    });

    it('keeps a one-day event as it is', () => {
      expect(open([swim(ALEX)]).details.date).toBe('Tuesday 12 January');
    });
  });

  describe('presence (#85)', () => {
    const ptypes = {
      ...TYPES,
      sleep: { ...TYPES.sleep, presence: 'home' },
    };
    const line = (events) => {
      const { details } = open(events, { types: ptypes });
      return details;
    };
    const presenceOf = (entries) => entries.filter((e) => e.key === 'presence');

    it('says where the person should be, with an icon, as the type says', () => {
      const [entry] = presenceOf(line([swim(ALEX, { presence: 'home' })]).common);
      expect(entry).toMatchObject({ value: 'At home', icon: 'mdi:home' });
      const [away] = presenceOf(line([swim(ALEX, { presence: 'away' })]).common);
      expect(away).toMatchObject({ value: 'Away', icon: 'mdi:walk' });
    });

    it('adds "(only this event)" to an own value that differs from the type', () => {
      const text = (raw) => presenceOf(line([swim(ALEX, raw)]).common)[0]?.value;
      expect(text({ presence: 'away', presence_override: 'away' })).toBe('Away (only this event)');
      expect(text({ presence: 'home', presence_override: 'home' })).toBe('At home');
    });

    it('leaves the line out when nothing is said, also over a type that says something', () => {
      expect(presenceOf(line([swim(ALEX, { presence: null, presence_override: 'none' })]).common)).toEqual([]);
      expect(presenceOf(line([swim(ALEX, { presence: null })]).common)).toEqual([]);
    });

    it('shows nothing for an integration without the keys', () => {
      expect(presenceOf(line([swim(ALEX)]).common)).toEqual([]);
    });

    it('stands once on top for several people when it is the same', () => {
      const details = line([swim(ALEX, { presence: 'away' }), swim(SAM, { presence: 'away' })]);
      expect(details.common[0]).toMatchObject({ key: 'presence', value: 'Away' });
      expect(details.rows.map((r) => r.summary)).not.toContain('Away');
    });

    it('stands in the row of each person when it differs', () => {
      const details = line([swim(ALEX, { presence: 'away' }), swim(SAM, { presence: 'home' })]);
      expect(presenceOf(details.common)).toEqual([]);
      expect(details.rows.map((r) => r.summary)).toEqual(['Away', 'At home']);
    });

    it('draws the icon', () => {
      const { details } = open([swim(ALEX, { presence: 'home' })], { types: ptypes });
      const box = renderDetails(fakeDocument(), { ...details, menuOpen: false }, open([swim(ALEX)]).ctx);
      const walk = (n) => [n, ...(n.children ?? []).flatMap(walk)];
      const icons = walk(box).filter((n) => n.className === 'entry-icon');
      expect(icons.map((n) => n.attributes.icon)).toEqual(['mdi:home']);
    });
  });

  describe('what it shows', () => {
    it('shows a planned event with its date, time and state, and no plan', () => {
      const { details } = open([swim(ALEX, { location: 'Front lawn' })]);
      expect(details.title).toBe('Swimming');
      expect(details.icon).toBe('mdi:sleep');
      expect(details.color).toBe(LOOKS[ALEX].color);
      expect(details.date).toBe('Tuesday 12 January');
      expect(details.time).toBe('15:00 – 16:00');
      expect(details.skipped).toBeNull();
      expect(details.plan).toBeNull();
      expect(details.rows).toEqual([]);
      expect(texts(details.common)).toEqual(['Place: Front lawn', 'State: Planned']);
      expect(details.actions).toEqual({ buttons: ['edit', 'start'], menu: ['skip', 'delete'] });
    });

    it('shows a running event that started late with both lines', () => {
      const { details } = open([
        on(ALEX, '2027-01-12T09:20', '2027-01-12T10:00', {
          summary: 'Swimming',
          progress: 'running',
          planned_start: { dateTime: zurichIso('2027-01-12T09:00') },
          planned_end: { dateTime: zurichIso('2027-01-12T10:00') },
        }),
      ]);
      expect(details.plan).toMatchObject({
        planned: '09:00 – 10:00',
        actual: '09:20 – 10:00',
        difference: 'Started 20 min late',
      });
      expect(texts(details.common)).toEqual(['State: Running']);
      expect(details.actions).toEqual({ buttons: ['edit', 'finish'], menu: ['delete'] });
    });

    it('adds nothing for an event done as planned', () => {
      const { details } = open([
        done(ALEX, ['2027-01-12T07:00', '2027-01-12T08:00'], ['2027-01-12T07:02', '2027-01-12T08:03'], {
          summary: 'Walk',
        }),
      ]);
      expect(details.plan).toBeNull();
      expect(texts(details.common)).toEqual(['State: Done']);
      expect(details.actions).toEqual({ buttons: ['edit', 'delete'], menu: [] });
    });

    it('shows an event done at another time with the difference in words and two bars across midnight', () => {
      const { details } = open([night()]);
      expect(details.date).toBe('Monday 11 January – Tuesday 12 January');
      expect(details.time).toBe('21:25 – 06:50');
      expect(details.plan.planned).toBe('21:00 – 06:30');
      expect(details.plan.actual).toBe('21:25 – 06:50');
      expect(details.plan.difference).toBe('Started 25 min late, ended 20 min late');
      // One scale from 21:00 to 06:50: 590 minutes.
      const { planned, actual } = details.plan.bars;
      expect(planned.left).toBe(0);
      expect(planned.width).toBeCloseTo((570 / 590) * 100, 6);
      expect(actual.left).toBeCloseTo((25 / 590) * 100, 6);
      expect(actual.width).toBeCloseTo((565 / 590) * 100, 6);
      expect(planDifferenceText(night(), 'de')).toBe('25 Min. später begonnen, 20 Min. später beendet');
    });

    it('says early and leaves out a difference under 5 minutes', () => {
      const early = done(ALEX, ['2027-01-12T07:00', '2027-01-12T08:00'], ['2027-01-12T06:50', '2027-01-12T08:04']);
      expect(planDifferenceText(early, 'en')).toBe('Started 10 min early');
      expect(planBars(early).actual).toEqual({ left: 0, width: 100 });
    });

    it('puts a skipped event and its reason at the very top', () => {
      const { details } = open([swim(ALEX, { progress: 'skipped', reason: 'Rain' })]);
      expect(details.skipped).toEqual({ text: 'Skipped', reasons: ['Rain'] });
      expect(texts(details.common)).toEqual([]);
      expect(details.actions).toEqual({ buttons: ['undo', 'edit'], menu: ['delete'] });
    });

    it('reads the place of an event', () => {
      expect(event({ location: 'Front lawn' }).location).toBe('Front lawn');
      expect(event({}).location).toBe('');
    });
  });

  describe('what is common and what stands in a row', () => {
    it('has no row for one person', () => {
      expect(open([swim(ALEX)]).details.rows).toEqual([]);
    });

    it('states once what all share, and rows with nothing below the name', () => {
      const { details } = open([swim(ALEX, { fields: { quality: 'good' } }), swim(SAM, { fields: { quality: 'good' } })]);
      expect(texts(details.common)).toEqual(['Quality: good', 'State: Planned']);
      expect(details.rows.map((r) => [r.name, r.summary])).toEqual([
        ['Alex', ''],
        ['Sam', ''],
      ]);
      expect(details.rows[0]).toMatchObject({ picture: '/api/image/alex.png', skipped: false, expanded: false });
      expect(details.everyone).toBe(true);
    });

    it('moves a value that differs into the rows', () => {
      const { details } = open([swim(ALEX, { fields: { quality: 'good' } }), swim(SAM, { fields: { quality: 'bad' } })]);
      expect(texts(details.common)).toEqual(['State: Planned']);
      expect(details.rows.map((r) => r.summary)).toEqual(['Quality: good', 'Quality: bad']);
    });

    it('shows a value only one has in that row, and nothing in the other', () => {
      const { details } = open([
        swim(ALEX, { fields: { quality: 'good', room: 'front_lawn' } }),
        swim(SAM, { fields: { room: 'front_lawn' } }),
      ]);
      expect(texts(details.common)).toEqual(['Room: Front lawn', 'State: Planned']);
      expect(details.rows.map((r) => r.summary)).toEqual(['Quality: good', '']);
    });

    it('gives a skipped person a chip, the reason only in the open row, and own actions', () => {
      const { details } = open(
        [swim(ALEX), swim(SAM, { progress: 'skipped', reason: 'Sick' })],
        {},
        { expanded: new Set([SAM]) },
      );
      expect(details.skipped).toBeNull();
      const [alex, sam] = details.rows;
      // What the one who is not skipped has stands on top (#96).
      expect(texts(details.common)).toEqual(['State: Planned']);
      expect(alex.summary).toBe('');
      expect(sam).toMatchObject({ skipped: true, reason: 'Sick', expanded: true, actions: ['edit', 'undo'] });
      expect(alex.actions).toEqual(['edit']);
      // Not everyone is skipped: the common actions keep their order.
      expect(details.actions.buttons).toEqual(['edit', 'start']);
      expect(details.actions.menu).toEqual(['skip', 'undo', 'delete']);
    });

    it('says skipped at the top only when all are, with each reason once', () => {
      const { details } = open([
        swim(ALEX, { progress: 'skipped', reason: 'Rain' }),
        swim(SAM, { progress: 'skipped', reason: 'Rain' }),
      ]);
      expect(details.skipped).toEqual({ text: 'Skipped', reasons: ['Rain'] });
      expect(details.rows.map((r) => [r.skipped, r.reason])).toEqual([
        [true, ''],
        [true, ''],
      ]);
      expect(details.actions.buttons).toEqual(['undo', 'edit']);
    });

    it('shows an own title of a linked event in its row, and the links', () => {
      const { details } = open([swim(ALEX, { group: 'g1' }), swim(SAM, { summary: 'Swim class', group: 'g1' })]);
      expect(details.title).toBe('Swimming');
      expect(details.rows.map((r) => r.summary)).toEqual(['', 'Swim class']);
      expect(details.links.map((l) => l.text)).toEqual(['Alex: Linked with Sam', 'Sam: Linked with Alex']);
      expect(details.links[1].call).toEqual({ entity: SAM, service: 'unlink_event', data: { uid: 'uid-1' } });
    });

    it('names the foreign calendar a linked event follows', () => {
      const { details } = open([swim(ALEX, { source: { calendar: GOOGLE, uid: 'g-1' } }), swim(GOOGLE, { ...foreign, uid: 'g-1' })]);
      expect(details.rows.map((r) => r.name)).toEqual(['Alex', 'Family']);
      expect(details.rows[1]).toMatchObject({ summary: 'Linked with Alex', openable: false });
      expect(details.links.map((l) => l.text)).toEqual(['Alex: Linked with Family']);
      // The foreign event has no state: it does not make the state differ.
      expect(texts(details.common)).toContain('State: Planned');
      expect(details.offers).toEqual([]);
    });
  });

  describe('actions', () => {
    const pair = () => open([swim(ALEX), swim(SAM)]);

    it('acts on every typed person the user may change', () => {
      const { block, ctx } = pair();
      expect(eventTargets(block, ctx).map((m) => m.entity)).toEqual([ALEX, SAM]);
      expect(actionLabel('edit', 'en', true)).toBe('Edit for everyone');
      expect(actionLabel('undo', 'de')).toBe('Überspringen rückgängig');
    });

    it('starts everyone with the same time, one call per calendar', () => {
      const { block, ctx } = pair();
      const targets = eventTargets(block, ctx);
      const time = actionTime('start', targets, at('2027-01-12T08:30:42.500Z'));
      expect(time).toBe('2027-01-12T08:30:00.000Z');
      expect(actionCalls('start', targets, { time })).toEqual([
        { entity: ALEX, service: 'start_event', data: { uid: 'uid-0', time } },
        { entity: SAM, service: 'start_event', data: { uid: 'uid-1', time } },
      ]);
      // One event takes the server's own now.
      expect(actionTime('finish', targets.slice(0, 1), now)).toBeUndefined();
      expect(actionTime('skip', targets, now)).toBeUndefined();
    });

    it('acts on one person alone, and only where today’s rules allow it', () => {
      const { block, ctx } = open([swim(ALEX), swim(SAM, { progress: 'skipped' })]);
      const targets = eventTargets(block, ctx);
      expect(actionTargets('undo', targets, now, TYPES).map((m) => m.entity)).toEqual([SAM]);
      expect(actionTargets('start', targets, now, TYPES).map((m) => m.entity)).toEqual([ALEX]);
      const sam = targets.filter((m) => m.entity === SAM);
      expect(actionCalls('undo', sam)).toEqual([
        { entity: SAM, service: 'update_event', data: { uid: 'uid-1', progress: 'planned' } },
      ]);
      expect(actionCalls('skip', targets.slice(0, 1), { reason: '  Rain ' })).toEqual([
        { entity: ALEX, service: 'skip_event', data: { uid: 'uid-0', reason: 'Rain' } },
      ]);
    });

    it('edits and deletes each occurrence of a series in its own calendar', () => {
      const targets = [
        Object.assign(swim(ALEX), { uid: 'a', recurrenceId: '20270112T150000' }),
        Object.assign(swim(SAM), { uid: 's', recurrenceId: '20270112T150000' }),
      ];
      const data = (uid) => ({
        uid,
        recurrence_id: '20270112T150000',
        recurrence_range: 'THISANDFUTURE',
        summary: 'Pool',
      });
      expect(actionCalls('update', targets, { data: { summary: 'Pool' }, scope: 'future' })).toEqual([
        { entity: ALEX, service: 'update_event', data: data('a') },
        { entity: SAM, service: 'update_event', data: data('s') },
      ]);
      expect(actionCalls('delete', targets, { scope: 'all' }).map((c) => c.data)).toEqual([{ uid: 'a' }, { uid: 's' }]);
    });

    it('names the calendar of a call that failed; one call says only the error', () => {
      const { block, ctx } = pair();
      const calls = actionCalls('finish', eventTargets(block, ctx), { time: '2027-01-12T08:30:00.000Z' });
      const failed = [{ call: calls[1], error: { message: 'Sam is busy' } }];
      expect(failureText(failed, 2, ctx)).toBe('Not changed in Sam: Sam is busy');
      expect(failureText(failed, 1, ctx)).toBe('Sam is busy');
      expect(failureText([], 2, ctx)).toBe('');
      expect(failureText([{ call: calls[0], error: {} }], 2, { ...ctx, lang: 'de' })).toBe(
        'In Alex nicht geändert: Home Assistant konnte die Änderung nicht speichern.',
      );
    });

    it('shows read-only users no actions, no links to make and no unlink', () => {
      const readOnly = Object.fromEntries(Object.entries(OURS).map(([id, c]) => [id, { ...c, control: false }]));
      const { details } = open(
        [swim(ALEX, { group: 'g1' }), swim(SAM, { group: 'g1' }), pool()],
        { calendars: readOnly },
        { expanded: new Set([ALEX, SAM]) },
      );
      expect(details.actions).toEqual({ buttons: [], menu: [] });
      expect(details.rows.every((r) => r.actions.length === 0)).toBe(true);
      expect(details.links.every((l) => l.call === null)).toBe(true);
      expect(details.offers).toEqual([]);
      const nodes = walk(renderDetails(fakeDocument(), details, ctxOf([])));
      expect(nodes.filter((n) => n.attributes['data-act'] === 'action')).toEqual([]);
      expect(nodes.filter((n) => n.attributes['data-act'] === 'unlink')).toEqual([]);
    });
  });

  describe('linking', () => {
    it('offers to link the same time under another title of another calendar', () => {
      const { details } = open([swim(ALEX, { uid: 'a-1' }), pool()]);
      expect(details.offers.map(({ text, call, keep, apart }) => ({ text, call, keep, apart }))).toEqual([
        {
          text: 'Same time in Family: Pool. Same event?',
          call: { entity: ALEX, service: 'link_event', data: { uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' } },
          keep: { entity: ALEX, service: 'keep_apart', data: { uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' } },
          apart: false,
        },
      ]);
    });

    it('links two typed calendars too, if the user may change both', () => {
      const { ctx, block } = open([swim(ALEX, { uid: 'a-1' }), swim(KIM, { summary: 'Lessons', uid: 'k-1' })]);
      expect(linkOffers(block, ctx).map((o) => o.call.data.with_calendar)).toEqual([KIM]);
      const kimReadOnly = { ...OURS, [KIM]: { ...OURS[KIM], control: false } };
      expect(linkOffers(block, { ...ctx, calendars: kimReadOnly })).toEqual([]);
    });

    it('offers nothing for another time, the same calendar or what is linked already', () => {
      const later = on(GOOGLE, '2027-01-12T15:05', '2027-01-12T16:00', { summary: 'Pool', ...foreign });
      expect(open([swim(ALEX), later]).details.offers).toEqual([]);
      expect(open([swim(ALEX), swim(ALEX, { summary: 'Pool' })]).details.offers).toEqual([]);
      expect(open([swim(ALEX, { group: 'g1' }), pool()]).details.offers).toEqual([]);
      // The foreign event already leads another typed event.
      const led = on(SAM, '2027-01-12T09:00', '2027-01-12T10:00', { source: { calendar: GOOGLE, uid: 'g-1' } });
      expect(open([swim(ALEX), pool(), led]).details.offers).toEqual([]);
    });

    it('links a whole series, and a single event with one occurrence', () => {
      const series = open([swim(ALEX, { uid: 'a-1', recurrence_id: '20270112T150000' }), pool({ recurrence_id: 'g-r1' })]);
      expect(series.details.offers[0].call.data).toEqual({ uid: 'a-1', with_calendar: GOOGLE, with_uid: 'g-1' });
      const single = open([swim(ALEX, { uid: 'a-1' }), pool({ recurrence_id: 'g-r1' })]);
      expect(single.details.offers[0].call.data).toEqual({
        uid: 'a-1',
        with_calendar: GOOGLE,
        with_uid: 'g-1',
        with_recurrence_id: 'g-r1',
      });
    });

    it('shows the times of a linked event in the form as a note, not as inputs', () => {
      const linked = swim(ALEX, { source: { calendar: GOOGLE, uid: 'g-1' } });
      expect(fixedTimesNote(linked, ctxOf([]))).toBe('The times come from Family and cannot be changed here: 15:00 – 16:00');
      expect(fixedTimesNote(swim(ALEX), ctxOf([]))).toBeNull();
      const names = schemaNames(formSchema(formFromEvent(linked, EDIT), EDIT, { fixedTimes: true }));
      expect(names).toContain('summary');
      expect(names).toContain('description');
      for (const name of ['all_day', 'start', 'end', 'start_date', 'end_date', 'repeat', 'until']) {
        expect(names).not.toContain(name);
      }
    });
  });

  describe('found again after a reload', () => {
    it('finds the block that holds the opened member, and nothing once it is gone', () => {
      const { all } = open([swim(ALEX), swim(SAM)]);
      const key = openedKey(all[1]);
      // Reloaded: new objects, new indexes.
      const again = mergeEvents(
        indexAll([swim(KIM, { summary: 'Piano' }), swim(ALEX, { uid: 'uid-0' }), swim(SAM, { uid: 'uid-1' })]),
        LOOKS,
      );
      expect(findOpened(again, key).members.map((m) => m.entity)).toEqual([ALEX, SAM]);
      expect(findOpened(again.filter((b) => b.entity === KIM), key)).toBeNull();
      expect(findOpened(again, null)).toBeNull();
    });

    it('finds an event without uid by its start and title', () => {
      const plain = Object.assign(swim(GOOGLE, foreign), { uid: null, index: 0 });
      expect(findOpened([plain], openedKey(plain))).toBe(plain);
      expect(findOpened([{ ...plain, summary: 'Other' }], openedKey(plain))).toBeNull();
    });
  });

  describe('links in texts', () => {
    const hrefs = (text) => linkParts(text).filter((p) => p.href).map((p) => p.href);

    it('makes an address in the middle of a text a link', () => {
      expect(linkParts('Meet at https://example.com/room today')).toEqual([
        { text: 'Meet at ' },
        { text: 'https://example.com/room', href: 'https://example.com/room', title: 'https://example.com/room' },
        { text: ' today' },
      ]);
    });

    it('finds two addresses', () => {
      expect(hrefs('http://a.example and https://b.example/x?y=1#z')).toEqual(['http://a.example/', 'https://b.example/x?y=1#z']);
    });

    it('leaves punctuation and an unbalanced bracket behind an address to the text', () => {
      const text = 'See https://example.com/a. Or (https://example.com/b), and https://en.example.org/wiki/Foo_(bar)!';
      const parts = linkParts(text);
      expect(parts.filter((p) => p.href).map((p) => p.text)).toEqual([
        'https://example.com/a',
        'https://example.com/b',
        'https://en.example.org/wiki/Foo_(bar)',
      ]);
      expect(parts.map((p) => p.text).join('')).toBe(text);
    });

    it('keeps javascript: and data: as text', () => {
      const text = 'javascript:alert(1) data:text/html,<b>x</b> ftp://example.com';
      expect(linkParts(text)).toEqual([{ text }]);
      expect(hrefs('https://')).toEqual([]);
    });

    it('cuts a long address in the display, not in the link', () => {
      const url = `https://example.com/${'a'.repeat(60)}`;
      const [part] = linkParts(url);
      expect(part.text).toHaveLength(LINK_TEXT_MAX);
      expect(part.text.endsWith('…')).toBe(true);
      expect(part.href).toBe(url);
      expect(part.title).toBe(url);
    });

    it('builds links as elements, opening in a new tab, and shows HTML as text', () => {
      const html = '<img src=x onerror="alert(1)"> ';
      const node = renderLinkedText(fakeDocument(), `${html}https://example.com/x`);
      const [text, link] = node.children;
      expect(text).toMatchObject({ tagName: 'span', text: html });
      expect(link.tagName).toBe('a');
      expect(link.attributes).toEqual({
        href: 'https://example.com/x',
        target: '_blank',
        rel: 'noopener noreferrer',
        title: 'https://example.com/x',
      });
      expect(walk(node).every((n) => ['span', 'a'].includes(n.tagName))).toBe(true);
    });
  });

  describe('rendering', () => {
    it('makes each person row a real button with aria-expanded, open with its own actions', () => {
      const { details, ctx } = open(
        [swim(ALEX, { fields: { quality: 'good' } }), swim(SAM, { progress: 'skipped', reason: 'Sick' })],
        {},
        { expanded: new Set([SAM]) },
      );
      const nodes = walk(renderDetails(fakeDocument(), details, ctx));
      const toggles = nodes.filter((n) => n.attributes['data-act'] === 'row');
      expect(toggles.map((n) => [n.tagName, n.attributes['aria-expanded'], n.attributes['data-entity']])).toEqual([
        ['button', 'false', ALEX],
        ['button', 'true', SAM],
      ]);
      expect(toggles.every((n) => n.attributes.type === 'button')).toBe(true);
      const more = nodes.filter((n) => n.className === 'person-more');
      expect(more.map((n) => n.hidden)).toEqual([true, false]);
      expect(toggles[1].attributes['aria-controls']).toBe(more[1].attributes.id);
      const own = walk(more[1]).filter((n) => n.attributes['data-act'] === 'action');
      expect(own.map((n) => [n.text, n.attributes['data-target']])).toEqual([
        ['Edit', SAM],
        ['Undo skip', SAM],
      ]);
      expect(walk(more[1]).some((n) => n.textContent === 'Skipped: Sick')).toBe(true);
      expect(walk(toggles[1]).some((n) => n.className === 'chip-skipped')).toBe(true);
    });

    it('has a close button first, two buttons for everyone and the rest behind ⋯', () => {
      const { details, ctx } = open([swim(ALEX, { description: 'Bring https://example.com/list' }), swim(SAM)]);
      const nodes = walk(renderDetails(fakeDocument(), { ...details, sheet: true }, ctx));
      const buttons = nodes.filter((n) => n.tagName === 'button');
      expect(buttons[0].attributes).toMatchObject({
        'data-act': 'close',
        'data-focus': 'details-close',
        'aria-label': 'Close',
      });
      const actions = nodes.filter((n) => n.attributes['data-act'] === 'action');
      expect(actions.map((n) => n.text)).toEqual(['Edit for everyone', 'Start now for everyone']);
      const more = nodes.find((n) => n.attributes['data-act'] === 'menu');
      expect(more.attributes['aria-expanded']).toBe('false');
      expect(nodes.find((n) => n.className === 'details-menu').hidden).toBe(true);
      const opened = walk(renderDetails(fakeDocument(), { ...details, menuOpen: true }, ctx));
      expect(opened.find((n) => n.className === 'details-back').attributes['aria-label']).toBe('Back');
      expect(opened.filter((n) => n.attributes['data-act'] === 'action').map((n) => n.text)).toEqual([
        'Edit for everyone',
        'Start now for everyone',
        'Skip for everyone',
        'Delete for everyone',
      ]);
    });

    it('shows the description of one event with its link, and the plan bars', () => {
      const { details, ctx } = open([night({ description: 'Notes: https://example.com/sleep.' })]);
      const nodes = walk(renderDetails(fakeDocument(), details, ctx));
      expect(nodes.find((n) => n.tagName === 'a').attributes.href).toBe('https://example.com/sleep');
      const bars = nodes.filter((n) => n.className.startsWith('plan-bar'));
      expect(bars.map((n) => [n.className, n.style.left])).toEqual([
        ['plan-bar planned', '0.00%'],
        ['plan-bar actual', '4.24%'],
      ]);
      expect(nodes.find((n) => n.className === 'plan-difference').text).toBe('Started 25 min late, ended 20 min late');
      expect(nodes.every((n) => ['div', 'span', 'ha-icon', 'button', 'a'].includes(n.tagName))).toBe(true);
    });

    it('offers the link as a button and disables everything but closing while busy', () => {
      const { details, ctx } = open([swim(ALEX), pool()]);
      const nodes = walk(renderDetails(fakeDocument(), { ...details, busy: true, error: 'Not changed in Family: x' }, ctx));
      const link = nodes.find((n) => n.attributes['data-act'] === 'link');
      expect(link.text).toBe('Link them');
      expect(link.attributes).toHaveProperty('disabled');
      expect(nodes.find((n) => n.attributes['data-act'] === 'close').attributes).not.toHaveProperty('disabled');
      expect(nodes.find((n) => n.className === 'error').attributes.role).toBe('alert');
    });

    it('opens the same view for a card with one calendar', () => {
      const calendars = { [ALEX]: { control: true } };
      const single = calendarLooks([{ entity: ALEX }], calendars, HASS);
      const all = indexAll([timed('2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Swimming' })]);
      const [block] = mergeEvents(all, single);
      const ctx = { ...EN, now, types: TYPES, hass: HASS, calendars, looks: single, all };
      const details = eventDetails(block, ctx);
      expect(details.rows).toEqual([]);
      expect(details.color).toBe('#3f51b5');
      expect(details.actions.buttons).toEqual(['edit', 'start']);
      const nodes = walk(renderDetails(fakeDocument(), { ...details, sheet: true }, ctx));
      expect(nodes.find((n) => n.className === 'details-name').text).toBe('Swimming');
      expect(nodes.filter((n) => n.attributes['data-act'] === 'action').map((n) => n.text)).toEqual(['Edit', 'Start now']);
      expect(STYLES).toMatch(/\.sheet \{[^}]*position: fixed/);
      expect(STYLES).toMatch(/\[data-open\] \{[^}]*outline/);
    });

    it('keeps the phone’s insets free inside the sheet, once, 0px without them (#163)', () => {
      const rules = [...STYLES.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter((m) => /\.sheet$/.test(m[1].trim()))
        .map((m) => m[2]);
      expect(rules.length).toBe(2);
      const all = rules.join('\n');
      for (const side of ['bottom', 'left', 'right']) {
        const uses = all.match(new RegExp(`--safe-area-inset-${side}\\b[^)]*\\)`, 'g')) || [];
        expect(uses).toEqual([`--safe-area-inset-${side}, 0px)`]);
      }
      expect(all).not.toMatch(/env\(safe-area/);
      expect(all).not.toContain('--safe-area-inset-top');
      // The sheet stays fixed to the bottom edge; the inset is padding, so the background reaches the edge.
      const [base, bubble] = rules;
      expect(base).toMatch(/bottom: 0;/);
      expect(base).not.toMatch(/margin-bottom/);
      expect(base).toContain('calc(var(--cp-sheet-pad-bottom) + var(--safe-area-inset-bottom, 0px))');
      // Without an inset the padding is what it was: 8/16/16, 12/20/20 in the bubble look.
      expect(base).toMatch(/--cp-sheet-pad-top: 8px; --cp-sheet-pad-x: 16px; --cp-sheet-pad-bottom: 16px;/);
      expect(bubble).toMatch(/--cp-sheet-pad-top: 12px; --cp-sheet-pad-x: 20px; --cp-sheet-pad-bottom: 20px;/);
      expect(bubble).not.toMatch(/padding:/);
      // A side inset counts only where the centred sheet touches that edge.
      expect(base).toContain('--cp-sheet-gap: max(0px, (100vw - 560px) / 2);');
      expect(base).toContain('max-width: 560px;');
      expect(base).toContain('max(0px, var(--safe-area-inset-left, 0px) - var(--cp-sheet-gap))');
    });
  });

  describe('every detail, header in the event’s color (#96)', () => {
    const rowsOf = (box) => walk(box).filter((n) => n.className === 'person-row');
    const headOf = (box) => walk(box).find((n) => n.className === 'details-block');

    it('lists a differing text of several lines in full with its link once the row is open', () => {
      const description = 'Group: Red\nProgramme: Forest\nMap: https://example.com/hike';
      const events = [swim(ALEX, { description }), swim(SAM)];
      const closed = open(events);
      const [alex] = closed.details.rows;
      // Closed: the first line, without the word "Description".
      expect(alex.summary).toBe('Group: Red');
      expect(alex.more.map((e) => e.key)).toEqual(['description']);
      const closedBox = renderDetails(fakeDocument(), closed.details, closed.ctx);
      expect(walk(rowsOf(closedBox)[0]).find((n) => n.className === 'person-summary').text).toBe('Group: Red');

      const opened = open(events, {}, { expanded: new Set([ALEX]) });
      const box = renderDetails(fakeDocument(), opened.details, opened.ctx);
      const row = walk(rowsOf(box)[0]);
      expect(row.some((n) => n.className === 'person-summary')).toBe(false);
      const entry = row.find((n) => n.className === 'details-entry');
      expect(entry.children[0].text).toBe('Description');
      expect(entry.children[1].textContent).toBe(description);
      const link = row.find((n) => n.tagName === 'a');
      expect(link.attributes.href).toBe('https://example.com/hike');
      // Line breaks stay; only the open row shows them.
      expect(STYLES).toMatch(/\.details-entry \.value \{ white-space: pre-line; \}/);
      expect(STYLES).toMatch(/\.person-summary \{[^}]*white-space: nowrap/);
    });

    it('keeps label and value in one line for a text of one line', () => {
      expect(entryLine({ label: 'Place', value: 'Front lawn' })).toBe('Place: Front lawn');
      expect(entryLine({ label: 'Description', value: '\n  First  \nSecond' })).toBe('First');
      expect(entryLine({ value: 'Swim class' })).toBe('Swim class');
    });

    it('paints the header like the block in the calendar: outline, filled and bands', () => {
      const same = (events) => {
        const { block, ctx, details } = open(events);
        const head = headOf(renderDetails(fakeDocument(), details, ctx));
        const shape = renderBlock(fakeDocument(), eventView(block, ctx));
        expect(head.attributes['data-fill']).toBe(shape.attributes['data-fill']);
        expect(head.style.backgroundImage).toBe(shape.style.backgroundImage);
        expect(head.style.backgroundColor).toBe(shape.style.backgroundColor);
        expect(head.style.color).toBe(shape.style.color);
        return head;
      };
      const planned = same([swim(ALEX)]);
      expect(planned.attributes['data-fill']).toBe('outline');
      expect(planned.style.backgroundImage).toBe(outlineBackground([LOOKS[ALEX].color]));

      const happened = same([night()]);
      expect(happened.attributes['data-fill']).toBe('filled');
      expect(happened.style.backgroundColor).toBe(LOOKS[ALEX].color);

      const shared = same([swim(ALEX), swim(SAM)]);
      expect(shared.attributes['data-fill']).toBe('outline');
      expect(shared.style.backgroundImage).toBe(outlineBackground([LOOKS[ALEX].color, LOOKS[SAM].color]));

      const sharedDone = same([
        done(ALEX, ['2027-01-12T07:00', '2027-01-12T08:00'], ['2027-01-12T07:00', '2027-01-12T08:00'], { summary: 'Walk' }),
        done(SAM, ['2027-01-12T07:00', '2027-01-12T08:00'], ['2027-01-12T07:00', '2027-01-12T08:00'], { summary: 'Walk' }),
      ]);
      expect(sharedDone.attributes['data-fill']).toBe('filled');
      expect(sharedDone.style.backgroundImage).toBe(bandBackground([LOOKS[ALEX].color, LOOKS[SAM].color]));

      // Icon, title and time stand in the block; no text in the person's color.
      const classes = walk(planned).map((n) => n.className);
      expect(classes).toEqual(expect.arrayContaining(['details-icon', 'details-name', 'details-when']));
      expect(STYLES).toMatch(/\.details-block\[data-fill="outline"\] \{[^}]*color: var\(--primary-text-color\)/);
      expect(STYLES).not.toMatch(/\.details-title/);
    });

    it('puts what the people who are not skipped share on top', () => {
      const { details } = open([
        swim(ALEX, { fields: { room: 'front_lawn' } }),
        swim(SAM, { fields: { room: 'front_lawn' } }),
        swim(KIM, { progress: 'skipped', reason: 'Has a cold', fields: { room: 'front_lawn' } }),
      ]);
      expect(details.skipped).toBeNull();
      expect(texts(details.common)).toEqual(['Room: Front lawn', 'State: Planned']);
      expect(details.rows.map((r) => [r.summary, r.skipped, r.reason])).toEqual([
        ['', false, ''],
        ['', false, ''],
        ['', true, 'Has a cold'],
      ]);
    });

    it('does not compare a foreign series one person is linked with', () => {
      const lead = { source: { calendar: GOOGLE, uid: 'g-1' }, rrule: 'FREQ=WEEKLY;BYDAY=TU' };
      const copy = {
        ...foreign,
        uid: 'g-1',
        summary: 'Swim class',
        rrule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU;WKST=MO',
        recurrence_id: '20270112T150000',
        description: 'Lane 3',
      };
      const events = [swim(ALEX, lead), swim(SAM, { rrule: lead.rrule }), swim(GOOGLE, copy)];
      const { details, block } = open(events);
      expect(block.members.map((m) => m.entity)).toEqual([ALEX, SAM, GOOGLE]);
      // Repetition and description of the copy make no difference.
      expect(details.common.map((e) => e.key)).toEqual(['repeat', 'state']);
      const [alex, sam, family] = details.rows;
      expect([alex.summary, sam.summary]).toEqual(['', '']);
      expect(family).toMatchObject({ name: 'Family', summary: 'Swim class · Linked with Alex', openable: true });

      const opened = open(events, {}, { expanded: new Set([GOOGLE]) });
      const row = opened.details.rows[2];
      expect(texts(row.more)).toEqual(['Swim class · Linked with Alex', 'Description: Lane 3']);
      const box = renderDetails(fakeDocument(), opened.details, opened.ctx);
      const more = walk(rowsOf(box)[2]).find((n) => n.className === 'person-more');
      expect(more.hidden).toBe(false);
      expect(more.textContent).toContain('Lane 3');
    });

    it('opens the row of a linked foreign event only for a description of its own', () => {
      const { details, ctx } = open(
        [swim(ALEX, { source: { calendar: GOOGLE, uid: 'g-1' } }), swim(GOOGLE, { ...foreign, uid: 'g-1' })],
        {},
        { expanded: new Set([GOOGLE]) },
      );
      const family = details.rows[1];
      expect(family).toMatchObject({ summary: 'Linked with Alex', openable: false, expanded: false });
      const row = rowsOf(renderDetails(fakeDocument(), details, ctx))[1];
      const [toggle] = row.children;
      expect(toggle.tagName).toBe('div');
      expect(toggle.attributes).not.toHaveProperty('data-act');
      expect(walk(row).some((n) => n.className === 'chevron' || n.className === 'person-more')).toBe(false);
      expect(walk(row).find((n) => n.className === 'person-summary').text).toBe('Linked with Alex');
    });

    it('names the calendar of a foreign event alone below the time', () => {
      const { details, ctx } = open([on(GOOGLE, '2027-01-12T10:00', '2027-01-12T11:00', { summary: 'Dentist', ...foreign })]);
      expect(details.calendar).toBe('Family');
      const head = headOf(renderDetails(fakeDocument(), details, ctx));
      expect(head.children[1].children.map((n) => n.className)).toEqual([
        'details-name',
        'details-when',
        'details-calendar',
      ]);
      expect(walk(head).find((n) => n.className === 'details-calendar').text).toBe('Family');
      expect(open([swim(ALEX)]).details.calendar).toBe('');
      expect(open([swim(ALEX), swim(GOOGLE, foreign)]).details.calendar).toBe('');
    });
  });
});

// --- List with the daily routine summed up (issue #76) ---------------------

describe('list: daily routine', () => {
  const ROUTINE_TYPES = {
    ...TYPES,
    wake: { key: 'wake', name: 'Wake up', icon: 'mdi:alarm', color: '#795548', daily_routine: true, fields: [] },
    way: { key: 'way', name: 'Way to school', icon: 'mdi:walk', color: '#607d8b', daily_routine: true, fields: [] },
    school: { ...TYPES.school, icon: 'mdi:school', daily_routine: true },
    home: { key: 'home', name: 'Expected home', icon: 'mdi:home-clock', color: null, daily_routine: true, fields: [] },
    lunch: { key: 'lunch', name: 'Lunch', icon: 'mdi:food', color: null, daily_routine: true, fields: [] },
  };
  const now = at('2027-01-12T09:30:00Z');
  const ctx = { ...EN, now, today: '2027-01-12', types: ROUTINE_TYPES, hass: HASS };
  const wake = (raw = {}) => timed('2027-01-12T06:45', '2027-01-12T07:00', { summary: 'Wake up', event_type: 'wake', ...raw });
  const way = (raw = {}) => timed('2027-01-12T07:30', '2027-01-12T08:00', { summary: 'Way to school', event_type: 'way', ...raw });
  const school = (raw = {}) => timed('2027-01-12T08:00', '2027-01-12T12:00', { summary: 'School', event_type: 'school', ...raw });
  const dance = (raw = {}) => timed('2027-01-12T17:00', '2027-01-12T18:30', { summary: 'Dance', ...raw });
  const kinds = (rows) => rows.map((row) => (row.routine ? `routine:${row.routine.count}` : row.event.summary));

  it('sums up the types with the switch, not those without it, untyped or foreign events', () => {
    expect(isRoutine(wake(), ctx)).toBe(true);
    expect(isRoutine(dance(), ctx)).toBe(false);
    expect(isRoutine(dance({ event_type: undefined }), ctx)).toBe(false);
    expect(isRoutine(school({ event_type: 'unknown' }), ctx)).toBe(false);
    const severalCtx = { ...ctx, looks: LOOKS };
    expect(isRoutine(on(ALEX, '2027-01-12T08:00', '2027-01-12T12:00', { event_type: 'school' }), severalCtx)).toBe(true);
    // A foreign calendar is never summed up, whatever it says.
    expect(isRoutine(on(GOOGLE, '2027-01-12T08:00', '2027-01-12T12:00', { event_type: 'school' }), severalCtx)).toBe(false);
  });

  it('shows a single event of the daily routine as a normal row in its place', () => {
    expect(kinds(dayRows([school(), dance()], ctx))).toEqual(['School', 'Dance']);
    expect(kinds(dayRows([dance()], ctx))).toEqual(['Dance']);
    expect(kinds(dayRows([], ctx))).toEqual([]);
  });

  it('puts two or more at the top of their day as one row', () => {
    const early = timed('2027-01-12T05:00', '2027-01-12T06:00', { summary: 'Run', event_type: 'sleep' });
    const rows = dayRows([early, wake(), way(), school(), dance()], ctx);
    expect(kinds(rows)).toEqual(['routine:3', 'Run', 'Dance']);
    expect(rows[0].routine.events.map((e) => e.summary)).toEqual(['Wake up', 'Way to school', 'School']);
  });

  it('names each type once with its first start, in the order of the first starts', () => {
    const second = timed('2027-01-12T13:30', '2027-01-12T16:00', { summary: 'School', event_type: 'school' });
    const summary = routineSummary([second, school(), way(), wake()], ctx);
    expect(summary.count).toBe(4);
    expect(summary.firsts.map((f) => [f.name, f.start])).toEqual([
      ['Wake up', '06:45'],
      ['Way to school', '07:30'],
      ['School', '08:00'],
    ]);
    expect(summary.text).toBe('Wake up 06:45 · Way to school 07:30 · School 08:00');
    expect(summary.icons).toEqual(['mdi:alarm', 'mdi:walk', 'mdi:school']);
    const allDay = event({ start: { date: '2027-01-12' }, end: { date: '2027-01-13' }, event_type: 'home', summary: 'Home' });
    expect(routineSummary([wake(), allDay], ctx).text).toBe('Expected home All day · Wake up 06:45');
  });

  it('shows at most four icons', () => {
    const fifth = timed('2027-01-12T12:00', '2027-01-12T13:00', { summary: 'Lunch', event_type: 'lunch' });
    const home = timed('2027-01-12T16:15', '2027-01-12T16:15', { summary: 'Home', event_type: 'home' });
    const summary = routineSummary([wake(), way(), school(), fifth, home], ctx);
    expect(ROUTINE_ICONS_MAX).toBe(4);
    expect(summary.icons).toEqual(['mdi:alarm', 'mdi:walk', 'mdi:school', 'mdi:food']);
    expect(summary.firsts).toHaveLength(5);
  });

  it('counts a merged event once', () => {
    const severalCtx = { ...ctx, looks: LOOKS, showCalendar: true, colorBy: 'calendar', calendars: OURS, hass: PEOPLE_HASS };
    const events = mergeEvents(
      indexAll([
        on(ALEX, '2027-01-12T06:45', '2027-01-12T07:00', { summary: 'Wake up', event_type: 'wake' }),
        on(ALEX, '2027-01-12T08:00', '2027-01-12T12:00', { summary: 'School', event_type: 'school' }),
        on(SAM, '2027-01-12T08:00', '2027-01-12T12:00', { summary: 'School', event_type: 'school' }),
        on(GOOGLE, '2027-01-12T08:00', '2027-01-12T12:00', { summary: 'Assembly', event_type: undefined }),
      ]),
      LOOKS,
    );
    const [day] = groupByDay(events, { firstDay: '2027-01-12', lastDay: '2027-01-12', today: '2027-01-12' });
    const rows = dayRows(day.events, severalCtx);
    expect(kinds(rows)).toEqual(['routine:2', 'Assembly']);
    const merged = rows[0].routine.events.find((e) => e.summary === 'School');
    expect(membersOf(merged)).toHaveLength(2);
  });

  it('is a real button with aria-expanded that shows the same rows when open', () => {
    const events = [wake(), way(), school(), dance()].map((e, index) => ({ ...e, index }));
    const group = { day: '2027-01-12', isToday: false, events };
    const closed = renderDayRows(fakeDocument(), group, ctx).nodes;
    const button = closed[0];
    expect(button.tagName).toBe('button');
    expect(button.attributes).toMatchObject({ type: 'button', 'data-routine': '2027-01-12', 'aria-expanded': 'false' });
    expect(button.textContent).toContain('Daily routine');
    expect(button.textContent).toContain('3 events');
    expect(walk(button).filter((n) => n.className === 'routine-icon')).toHaveLength(3);
    expect(closed.map((n) => n.className)).toEqual(['event routine', 'event']);

    const open = renderDayRows(fakeDocument(), group, ctx, new Set(['2027-01-12'])).nodes;
    expect(open[0].attributes['aria-expanded']).toBe('true');
    expect(open.map((n) => n.className)).toEqual(['event routine', 'routine-items', 'event']);
    const inside = open[1].children;
    expect(inside.map((n) => n.className)).toEqual(['event', 'event', 'event']);
    expect(inside.map((n) => n.attributes['data-index'])).toEqual(['0', '1', '2']);
    // The same rows as for any other event.
    const shape = (node) => JSON.stringify(walk(node).map((n) => [n.tagName, n.className, n.text]));
    expect(shape(inside[0])).toBe(shape(renderEvent(fakeDocument(), eventView(events[0], ctx))));
    // Another day stays closed.
    expect(renderDayRows(fakeDocument(), group, ctx, new Set(['2027-01-13'])).nodes).toHaveLength(2);
  });

  it('sums up in German too', () => {
    const button = renderRoutine(fakeDocument(), '2027-01-12', routineSummary([wake(), way()], ctx), false, { ...ctx, ...DE });
    expect(button.textContent).toContain('Alltag');
    expect(button.textContent).toContain('2 Termine');
  });

  it('marks now on the routine row while it is closed and on the row inside when open', () => {
    const group = { day: '2027-01-12', isToday: true, events: [wake(), way(), school(), dance()] };
    const [section] = renderDays(fakeDocument(), [group], ctx);
    const marked = walk(section).filter((n) => 'data-now' in n.attributes);
    expect(marked.map((n) => n.className)).toEqual(['event routine']);
    expect(section.children[0].className).toBe('day-title');
    const [opened] = renderDays(fakeDocument(), [group], ctx, new Set(['2027-01-12']));
    const inside = walk(opened).filter((n) => 'data-now' in n.attributes);
    expect(inside).toHaveLength(1);
    expect(inside[0].textContent).toContain('School');
  });

  it('keeps the open days and the focus over a redraw', () => {
    let renders = 0;
    const card = { _routinesOpen: new Set(), _render: () => renders++ };
    CunningPlanCard.prototype._toggleRoutine.call(card, '2027-01-12');
    expect([...card._routinesOpen]).toEqual(['2027-01-12']);
    CunningPlanCard.prototype._toggleRoutine.call(card, '2027-01-13');
    CunningPlanCard.prototype._toggleRoutine.call(card, '2027-01-12');
    expect([...card._routinesOpen]).toEqual(['2027-01-13']);
    expect(renders).toBe(3);

    let focused = null;
    const fresh = { focus: () => (focused = 'fresh') };
    const old = { getAttribute: (name) => (name === 'data-routine' ? '2027-01-13' : null) };
    const timeline = {
      contains: () => true,
      replaceChildren: () => {},
      querySelectorAll: () => [],
      querySelector: (selector) => (selector === '[data-routine="2027-01-13"]' ? fresh : null),
    };
    CunningPlanCard.prototype._replaceView.call({ _root: { activeElement: old }, _timeline: timeline, _opened: null }, []);
    expect(focused).toBe('fresh');
  });
});

describe('list: rows', () => {
  const now = at('2027-01-12T18:00:00Z');
  const ctx = { ...EN, now, types: TYPES, hass: HASS };

  it('shows the actual time and the plan beside it in a second color, from 5 minutes on', () => {
    const moved = done(ALEX, ['2027-01-12T17:00', '2027-01-12T18:30'], ['2027-01-12T17:12', '2027-01-12T18:42'], {
      summary: 'Dance',
    });
    const row = renderEvent(fakeDocument(), eventView({ ...moved, index: 3 }, ctx));
    const nodes = walk(row);
    expect(nodes.find((n) => n.className === 'time').text).toBe('17:12 – 18:42');
    expect(nodes.find((n) => n.className === 'planned-time').text).toBe('planned 17:00 – 18:30');
    expect(row.attributes['aria-label']).toBe('17:12 – 18:42 · planned 17:00 – 18:30 · Dance · Sleep · Done');
    expect(STYLES).toMatch(/\.planned-time \{ color:/);

    const onTime = done(ALEX, ['2027-01-12T17:00', '2027-01-12T18:30'], ['2027-01-12T17:04', '2027-01-12T18:30']);
    expect(walk(renderEvent(fakeDocument(), eventView(onTime, ctx))).some((n) => n.className === 'planned-time')).toBe(false);
  });

  it('shows the place, else the first field with a value', () => {
    const withPlace = event({ location: ' Sports ground ', fields: { quality: 'good' } });
    expect(rowDetail(withPlace, [{ key: 'quality', label: 'Quality', value: 'good' }])).toBe('Sports ground');
    expect(eventView(event({ fields: { room: 'front_lawn', quality: 'good' } }), ctx).detail).toBe('Room: Front lawn');
    expect(eventView(event({}), ctx).detail).toBe('');
    expect(eventView(event({ location: 'Sports ground', fields: { quality: 'good' } }), ctx).detail).toBe('Sports ground');
  });

  it('has the state in words, the people at the end and bands on the icon', () => {
    const severalCtx = { ...ctx, looks: LOOKS, showCalendar: true, colorBy: 'calendar', calendars: OURS, hass: PEOPLE_HASS };
    const [block] = mergeEvents(
      indexAll([
        on(ALEX, '2027-01-12T12:00', '2027-01-12T13:30', { summary: 'Lunch at grandma', progress: 'done' }),
        on(SAM, '2027-01-12T12:00', '2027-01-12T13:30', { summary: 'Lunch at grandma', progress: 'done' }),
      ]),
      LOOKS,
    );
    const row = renderEvent(fakeDocument(), eventView(block, severalCtx));
    expect(row.children.map((n) => n.className)).toEqual(['type-badge', 'main', 'state', 'people']);
    expect(row.children[0].style.backgroundImage).toBe(bandBackground([LOOKS[ALEX].color, LOOKS[SAM].color]));
    expect(walk(row).find((n) => n.className === 'state-text').text).toBe('Done');
  });

  it('uses the type colors and no pictures with one calendar', () => {
    const row = renderEvent(fakeDocument(), eventView(event({ progress: 'done' }), { ...ctx, colorBy: 'type' }));
    expect(row.children[0].style.backgroundColor).toBe('#3f51b5');
    expect(walk(row).some((n) => n.className === 'people')).toBe(false);
    // An untyped event keeps the theme's color for its badge.
    const plain = renderEvent(fakeDocument(), eventView(event({ event_type: undefined, progress: undefined }), ctx));
    expect(plain.children[0].style.backgroundColor).toBeUndefined();
    expect(plain.children[0].attributes['data-fill']).toBe('filled');
    expect(STYLES).toMatch(/\.type-badge \{[^}]*border-radius: 50%/);
  });

  it('never scrolls sideways at 320 px: titles are cut, the narrow card drops the state words', () => {
    expect(STYLES).toMatch(/\.timeline \{[^}]*overflow-x: hidden;[^}]*container-type: inline-size;/);
    expect(STYLES).toMatch(/\.title \{[^}]*overflow: hidden; text-overflow: ellipsis; white-space: nowrap;/);
    expect(STYLES).toMatch(/\.main \{ flex: 1; min-width: 0;/);
    expect(STYLES).toMatch(/@container \(max-width: 420px\) \{[^}]*\.event \.sub \{ flex-wrap: wrap; \}[\s\S]*?\.state-text \{ display: none; \}/);
    expect(STYLES).toMatch(/\.people \{[^}]*flex: none;/);
  });
});

// --- Month with lines, bars and a chosen day (issue #77) -------------------

describe('month: lines, bars and a chosen day', () => {
  const ROUTINE_TYPES = {
    ...TYPES,
    wake: { key: 'wake', name: 'Wake up', icon: 'mdi:alarm', color: '#795548', daily_routine: true, fields: [] },
    way: { key: 'way', name: 'Way to school', icon: 'mdi:walk', color: '#607d8b', daily_routine: true, fields: [] },
    school: { ...TYPES.school, icon: 'mdi:school', daily_routine: true },
    lunch: { key: 'lunch', name: 'Lunch', icon: 'mdi:food', color: null, daily_routine: true, fields: [] },
    trip: { key: 'trip', name: 'Trip', icon: 'mdi:bag-suitcase', color: '#009688', fields: [] },
  };
  const ctx = {
    ...EN,
    now: at('2027-01-12T08:30:00Z'),
    today: '2027-01-12',
    types: ROUTINE_TYPES,
    hass: HASS,
    views: [...VIEWS],
  };
  // January 2027 from Monday: 28 Dec 2026 to 31 Jan 2027, five weeks.
  const JANUARY = viewPeriod('month', '2027-01-12', { firstWeekday: MONDAY });
  const weekOf = (first) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(first, i));
  const allDay = (from, until, summary, raw = {}) =>
    event({ start: { date: from }, end: { date: until }, summary, event_type: 'trip', ...raw });
  const wake = (day) => timed(`${day}T06:45`, `${day}T07:00`, { summary: 'Wake up', event_type: 'wake' });
  const way = (day) => timed(`${day}T07:30`, `${day}T08:00`, { summary: 'Way', event_type: 'way' });
  const school = (day) => timed(`${day}T08:00`, `${day}T12:00`, { summary: 'School', event_type: 'school' });
  const lunch = (day) => timed(`${day}T12:00`, `${day}T13:00`, { summary: 'Lunch', event_type: 'lunch' });
  const dance = (day) => timed(`${day}T17:00`, `${day}T18:00`, { summary: 'Dance', event_type: 'trip' });
  const indexed = (events) => events.map((e, index) => Object.assign(e, { index, uid: `uid-${index}` }));
  const shape = (bar) => [bar.event.summary, bar.from, bar.span, bar.lane, bar.continuesBefore, bar.continuesAfter];

  it('makes a bar only of all-day events of two days or more', () => {
    expect(isMultiDay(allDay('2027-01-12', '2027-01-13', 'One day'))).toBe(false);
    expect(isMultiDay(allDay('2027-01-12', '2027-01-14', 'Two days'))).toBe(true);
    expect(isMultiDay(timed('2027-01-12T20:00', '2027-01-14T08:00'))).toBe(false);
  });

  it('draws a bar inside a week', () => {
    const { bars, lanes } = monthBars(weekOf('2027-01-11'), [allDay('2027-01-12', '2027-01-15', 'Ski')]);
    expect(bars.map(shape)).toEqual([['Ski', 1, 3, 0, false, false]]);
    expect(lanes).toBe(1);
    expect(monthBars(weekOf('2027-01-04'), [allDay('2027-01-12', '2027-01-15', 'Ski')])).toEqual({ bars: [], lanes: 0 });
  });

  it('cuts a bar across two weeks into one per week', () => {
    const camp = allDay('2027-01-16', '2027-01-20', 'Camp');
    expect(monthBars(weekOf('2027-01-11'), [camp]).bars.map(shape)).toEqual([['Camp', 5, 2, 0, false, true]]);
    expect(monthBars(weekOf('2027-01-18'), [camp]).bars.map(shape)).toEqual([['Camp', 0, 2, 0, true, false]]);
  });

  it('cuts a bar at the edge of the month and of the shown weeks', () => {
    const weeks = monthWeeks(JANUARY, ctx.today).map((week) => week.map((cell) => cell.day));
    const over = allDay('2027-01-30', '2027-02-03', 'Over the edge');
    const before = allDay('2026-12-20', '2026-12-30', 'From before');
    expect(monthBars(weeks.at(-1), [over]).bars.map(shape)).toEqual([['Over the edge', 5, 2, 0, false, true]]);
    expect(monthBars(weeks[0], [before]).bars.map(shape)).toEqual([['From before', 0, 2, 0, true, false]]);
  });

  it('lays overlapping bars below each other and reuses a free row', () => {
    const { bars, lanes } = monthBars(weekOf('2027-01-11'), [
      allDay('2027-01-15', '2027-01-17', 'Later'),
      allDay('2027-01-12', '2027-01-15', 'Ski'),
      allDay('2027-01-13', '2027-01-17', 'Fair'),
    ]);
    expect(bars.map(shape)).toEqual([
      ['Ski', 1, 3, 0, false, false],
      ['Fair', 2, 4, 1, false, false],
      ['Later', 4, 2, 0, false, false],
    ]);
    expect(lanes).toBe(2);
  });

  it('draws the bars above the lines and keeps their room in every day of the week', () => {
    const events = indexed([
      allDay('2027-01-12', '2027-01-15', 'Ski'),
      allDay('2027-01-13', '2027-01-15', 'Fair'),
      ...['09:00', '11:00', '13:00', '15:00'].map((time) =>
        timed(`2027-01-12T${time}`, `2027-01-12T${time.slice(0, 2)}:30`, { summary: time, event_type: 'trip', progress: 'done' }),
      ),
    ]);
    const month = renderMonth(fakeDocument(), JANUARY, events, { ...ctx, chosen: '2027-01-12' });
    const weeks = month.children.filter((n) => n.className === 'month-week');
    expect(weeks).toHaveLength(5);
    const third = weeks[2];
    const spans = third.children.filter((n) => n.className === 'month-span');
    expect(spans.map((n) => n.textContent)).toEqual(['Ski', 'Fair']);
    expect(spans[0].style).toMatchObject({ left: `${(1 / 7) * 100}%`, width: `calc(${(3 / 7) * 100}% - 2px)` });
    expect(spans[1].style.top).toContain('1 * (var(--bar-height) + 1px)');
    expect(spans[0].attributes).toMatchObject({ role: 'button', 'data-index': '0' });
    const days = third.children[0].children;
    expect(days.every((day) => day.children[1].className === 'bar-space')).toBe(true);
    expect(days[0].children[1].style.height).toBe('calc(2 * (var(--bar-height) + 1px) - 1px)');
    // The other weeks have no bars and no room for them.
    expect(walk(weeks[1]).some((n) => n.className === 'bar-space')).toBe(false);
    // Bars are no lines: four timed events give two lines and "+2 more".
    const tuesday = days[1];
    expect(tuesday.children.filter((n) => n.className === 'month-event').map((n) => n.textContent)).toEqual([
      '09:0009:00',
      '11:0011:00',
    ]);
    expect(walk(tuesday).find((n) => n.className === 'more-long').text).toBe('+2 more');
    // The line stands on the event's color, with black or white text.
    const line = tuesday.children.find((n) => n.className === 'month-event');
    expect(line.style).toMatchObject({ backgroundColor: '#009688', color: textColorOn('#009688') });
  });

  it('sums up a day of only daily routine as icons and "Daily routine", without lines', () => {
    const day = '2027-01-13';
    const cell = monthCell([wake(day), way(day), school(day), lunch(day)], day, ctx);
    expect(cell.lines).toEqual([]);
    expect(cell.more).toBe(0);
    expect(cell.routine.count).toBe(4);
    const month = renderMonth(fakeDocument(), JANUARY, indexed([wake(day), way(day), school(day), lunch(day)]), ctx);
    const wednesday = walk(month).find((n) => n.attributes?.['data-choose'] === day && n.className.startsWith('month-day'));
    expect(walk(wednesday).some((n) => n.className === 'month-event')).toBe(false);
    const routine = walk(wednesday).find((n) => n.className === 'month-routine');
    expect(MONTH_ROUTINE_ICONS).toBe(3);
    expect(routine.children.filter((n) => n.className === 'routine-icon').map((n) => n.attributes.icon)).toEqual([
      'mdi:alarm',
      'mdi:walk',
      'mdi:school',
    ]);
    expect(routine.textContent).toBe('Daily routine');
    expect(routine.attributes.title).toContain('Wake up 06:45');
    // Once per day; a day without it has none.
    expect(walk(month).filter((n) => n.className === 'month-routine')).toHaveLength(1);
    // A single event of the daily routine is summed up too.
    expect(monthCell([school(day)], day, ctx).routine.count).toBe(1);
  });

  it('keeps the chosen day while the month shows it, else today, else the 1st', () => {
    expect(monthChoice(null, JANUARY, '2027-01-12')).toEqual({ day: '2027-01-12', chosen: false });
    expect(monthChoice('2027-01-20', JANUARY, '2027-01-12')).toEqual({ day: '2027-01-20', chosen: true });
    // A day of the neighbouring month that the weeks show can be chosen.
    expect(monthChoice('2026-12-30', JANUARY, '2027-01-12')).toEqual({ day: '2026-12-30', chosen: true });
    const february = viewPeriod('month', addMonths('2027-01-12', 1), { firstWeekday: MONDAY });
    expect(monthChoice('2027-01-20', february, '2027-01-12')).toEqual({ day: '2027-02-01', chosen: false });
    const december = viewPeriod('month', '2026-12-01', { firstWeekday: MONDAY });
    expect(monthChoice(null, december, '2026-12-24')).toEqual({ day: '2026-12-24', chosen: false });
  });

  it('forgets the chosen day when the month changes', () => {
    const card = { _chosen: '2027-01-20', _load: () => {} };
    CunningPlanCard.prototype._navigate.call(card, 'month', '2027-02-01');
    expect(card._chosen).toBeNull();
  });

  it('chooses a day, which closes an opened event', () => {
    let renders = 0;
    const card = { _chosen: null, _opened: { key: 'x' }, _render: () => renders++ };
    CunningPlanCard.prototype._choose.call(card, '2027-01-20');
    expect(card).toMatchObject({ _chosen: '2027-01-20', _opened: null });
    expect(renders).toBe(1);
  });

  it('lists every event of the chosen day in the panel, the daily routine too, with add', () => {
    const day = '2027-01-13';
    const events = indexed([wake(day), school(day), allDay('2027-01-12', '2027-01-15', 'Ski'), dance(day)]);
    const group = chosenDayGroup(events, day, ctx.today);
    expect(group.events.map((e) => e.summary)).toEqual(['Ski', 'Wake up', 'School', 'Dance']);
    const panel = renderDayPanel(fakeDocument(), { group, canAdd: true }, ctx);
    const nodes = walk(panel);
    const back = nodes.find((n) => n.attributes?.['data-panel'] === 'back');
    expect(back.tagName).toBe('button');
    expect(back.attributes['aria-label']).toBe('Back');
    const title = nodes.find((n) => n.className === 'day-panel-title');
    expect(title.tagName).toBe('button');
    expect(title.attributes).toMatchObject({ 'data-day': day, 'aria-label': 'Show Wednesday 13 January' });
    const rows = nodes.filter((n) => n.className === 'event');
    expect(rows.map((n) => walk(n).find((c) => c.className === 'title').text)).toEqual(['Ski', 'Wake up', 'School', 'Dance']);
    expect(rows.map((n) => n.attributes['data-focus'])).toEqual(['event:2', 'event:0', 'event:1', 'event:3']);
    expect(nodes.find((n) => n.attributes?.['data-action'] === 'add').text).toBe('Add event');
    // Without the day view the heading is plain text; nobody may add, no button.
    const plain = walk(renderDayPanel(fakeDocument(), { group, canAdd: false }, { ...ctx, views: ['month', 'list'] }));
    expect(plain.find((n) => n.className === 'day-panel-title').tagName).toBe('div');
    expect(plain.some((n) => n.attributes?.['data-action'] === 'add')).toBe(false);
    const empty = walk(renderDayPanel(fakeDocument(), { group: chosenDayGroup([], day, ctx.today), canAdd: true }, ctx));
    expect(empty.find((n) => n.className === 'empty').text).toBe('Nothing planned');
  });

  it('goes back from the event to the day and from the day to today', () => {
    let focused = null;
    const row = { focus: () => (focused = 'row') };
    const card = {
      _chosen: '2027-01-13',
      _opened: { key: 'uid-1', block: { index: 1 } },
      _shown: [],
      _render: () => {},
      _panelHost: { querySelector: (selector) => (selector === '[data-index="1"]' ? row : null) },
      _timeline: { querySelector: () => null },
    };
    CunningPlanCard.prototype._closeDetails.call(card);
    expect(card._opened).toBeNull();
    expect(card._chosen).toBe('2027-01-13');
    expect(focused).toBe('row');

    const dayButton = { focus: () => (focused = 'day') };
    card._timeline = { querySelector: (selector) => (selector.includes('.chosen') ? dayButton : null) };
    const back = { closest: (selector) => (selector === '[data-panel="back"]' ? back : null) };
    CunningPlanCard.prototype._panelClick.call(card, { target: back });
    expect(card._chosen).toBeNull();
    expect(focused).toBe('day');
  });

  it('opens an event of the panel and the day view from its heading', () => {
    const opened = [];
    const navigated = [];
    const card = {
      _config: { views: [...VIEWS] },
      _openDetails: (index) => opened.push(index),
      _navigate: (view, day) => navigated.push([view, day]),
    };
    const target = (attributes) => ({
      closest: (selector) => {
        const name = /^\[([a-z-]+)/.exec(selector)?.[1];
        return name && name in attributes ? { getAttribute: (n) => attributes[n] } : null;
      },
    });
    CunningPlanCard.prototype._panelClick.call(card, { target: target({ 'data-index': '4' }) });
    CunningPlanCard.prototype._panelClick.call(card, { target: target({ 'data-day': '2027-01-13' }) });
    expect(opened).toEqual([4]);
    expect(navigated).toEqual([['day', '2027-01-13']]);
  });

  it('steps and goes to today from the narrow first row, and adds from the wide panel (#97)', () => {
    const calls = [];
    const card = {
      _view: 'week',
      _config: { views: [...VIEWS] },
      _step: (direction) => calls.push(['step', direction]),
      _navigate: (view, day) => calls.push(['navigate', view, day]),
      _openQuick: () => calls.push(['quick']),
    };
    const button = (action) => {
      const node = {
        getAttribute: (name) => (name === 'data-action' ? action : null),
        closest: (selector) => (selector === '.nav-button' || selector === `[data-action="${action}"]` ? node : null),
      };
      return node;
    };
    // "add" is the wide panel's button, which has no `.nav-button`.
    const addButton = {
      getAttribute: () => null,
      closest: (selector) => (selector === '[data-action="add"]' ? addButton : null),
    };
    for (const action of ['previous', 'next', 'today']) {
      CunningPlanCard.prototype._panelClick.call(card, { target: button(action) });
    }
    CunningPlanCard.prototype._panelClick.call(card, { target: addButton });
    expect(calls).toEqual([['step', -1], ['step', 1], ['navigate', 'week', null], ['quick']]);
  });

  it('shows the chosen day below the month with the rows of the list', () => {
    const day = '2027-01-13';
    const events = indexed([wake(day), way(day), dance(day)]);
    const section = renderChosenDay(fakeDocument(), chosenDayGroup(events, day, ctx.today), ctx);
    expect(section.className).toBe('day chosen-day');
    expect(section.children.map((n) => n.className)).toEqual(['day-title', 'event routine', 'event']);
    expect(section.children[0].attributes).toMatchObject({ role: 'button', tabindex: '0', 'data-day': day });
    const opened = renderChosenDay(fakeDocument(), chosenDayGroup(events, day, ctx.today), ctx, new Set([day]));
    expect(opened.children.map((n) => n.className)).toEqual(['day-title', 'event routine', 'routine-items', 'event']);
    const without = renderChosenDay(fakeDocument(), chosenDayGroup([], day, ctx.today), { ...ctx, views: ['month'] });
    expect(without.children[0].attributes).not.toHaveProperty('data-day');
    expect(walk(without).find((n) => n.className === 'empty').text).toBe('Nothing planned');
  });

  it('reaches days and events with the keyboard and keeps the focus over a redraw', () => {
    const events = indexed([dance('2027-01-12')]);
    const nodes = walk(renderMonth(fakeDocument(), JANUARY, events, { ...ctx, chosen: '2027-01-20' }));
    const numbers = nodes.filter((n) => n.className === 'day-number');
    expect(numbers).toHaveLength(35);
    expect(numbers.every((n) => n.attributes.role === 'button' && n.attributes.tabindex === '0')).toBe(true);
    expect(numbers.filter((n) => n.attributes['aria-pressed'] === 'true').map((n) => n.attributes['data-choose'])).toEqual([
      '2027-01-20',
    ]);
    const line = nodes.find((n) => n.className === 'month-event');
    expect(line.attributes).toMatchObject({ role: 'button', tabindex: '0', 'data-index': '0' });

    let focused = null;
    const fresh = { focus: () => (focused = 'fresh') };
    const old = { getAttribute: (name) => (name === 'data-choose' ? '2027-01-20' : null) };
    const timeline = {
      contains: () => true,
      replaceChildren: () => {},
      querySelectorAll: () => [],
      querySelector: (selector) => (selector === '[role="button"][data-choose="2027-01-20"]' ? fresh : null),
    };
    CunningPlanCard.prototype._replaceView.call({ _root: { activeElement: old }, _timeline: timeline, _opened: null }, []);
    expect(focused).toBe('fresh');
  });

  it('works with one calendar in the colors of the types', () => {
    const events = indexed([timed('2027-01-12T09:00', '2027-01-12T10:00', { summary: 'Nap', progress: 'done' })]);
    const line = walk(renderMonth(fakeDocument(), JANUARY, events, { ...ctx, colorBy: 'type' })).find(
      (n) => n.className === 'month-event',
    );
    expect(line.style.backgroundColor).toBe('#3f51b5');
    expect(line.style.backgroundImage).toBeUndefined();
  });

  it('is usable at 320 px: thin bars, no daily routine, "+n" only, a tap chooses the day', () => {
    const narrow = /@container \(max-width: 420px\) \{\s*\.month-week \{ --bar-height: 4px; \}[\s\S]*?\n {2}\}/.exec(STYLES)?.[0];
    expect(narrow).toBeTruthy();
    expect(narrow).toContain('.month-event { height: 6px; padding: 0; }');
    expect(narrow).toContain('.line-time, .line-title, .month-span > *, .month-routine, .more-long { display: none; }');
    expect(narrow).toContain('.more-short { display: inline; }');
    expect(narrow).toContain('.month-event, .month-span { pointer-events: none; }');
    expect(STYLES).toContain('.month-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }');
    expect(STYLES).toMatch(/\.month-day \{[^}]*min-width: 0;[^}]*overflow: hidden;/);
    expect(STYLES).toMatch(/\.month-day\.chosen \{ box-shadow: inset 0 0 0 2px/);
    // The rows below the month use the narrow rules of the list.
    expect(STYLES).toContain('.calendar-view { container-type: inline-size; }');
  });
});

// --- Quick new event (issue #66) ------------------------------------------

describe('quick new event', () => {
  const CALS = {
    [ALEX]: { name: 'Alex calendar', person: 'person.alex', types: ['sleep', 'nap', 'school'], default_type: 'sleep', control: true },
    [SAM]: { name: 'Sam calendar', person: 'person.sam', types: ['sleep', 'school'], default_type: 'school', control: true },
    [KIM]: { name: 'Kim calendar', types: [], default_type: null, control: true },
  };
  const QLOOKS = calendarLooks(
    SEVERAL.map((entity) => ({ entity })),
    CALS,
    PEOPLE_HASS,
  );
  const Q = {
    lang: 'en',
    locale: 'en-GB',
    timeZone: TZ,
    hour12: false,
    types: EDIT_TYPES,
    calendars: CALS,
    looks: QLOOKS,
    hass: PEOPLE_HASS,
    events: [],
    offers: [],
  };
  const OURS3 = [ALEX, SAM, KIM];
  const start = '2027-01-12 10:30:00';
  const change = (quick, act, value, ctx = Q, key) => quickChange(quick, { act, value, key }, ctx);
  const foreign = { event_type: undefined, progress: undefined };

  describe('time from the tapped place', () => {
    it('rounds down to the half hour of the wall clock', () => {
      // 480 px for 24 h: 20 px per hour.
      expect(tapMinutes(215, 480)).toBe(630); // 10:45 → 10:30
      expect(tapMinutes(240, 480)).toBe(720);
      expect(tapMinutes(0, 480)).toBe(0);
      expect(tapMinutes(-3, 480)).toBe(0);
      expect(tapMinutes(Number.NaN, 480)).toBeNull();
      expect(tapMinutes(10, 0)).toBeNull();
      expect(dayTime('2027-01-12', 630)).toBe('2027-01-12 10:30:00');
    });

    it('starts at 23:30 at the end of the day, and the event runs into the next one', () => {
      expect(tapMinutes(479.9, 480)).toBe(1410);
      expect(tapMinutes(480, 480)).toBe(1410);
      expect(tapMinutes(900, 480)).toBe(1410);
      const quick = newQuick([ALEX], Q, dayTime('2027-01-12', 1410));
      const form = quickForm(quick, Q);
      expect(form).toMatchObject({ start: '2027-01-12 23:30:00', end: '2027-01-13 00:30:00' });
      expect(formError(form)).toBeNull();
    });

    it('matches the grid in a week with a clock change', () => {
      // 28 March 2027: the clocks in Zurich go from 02:00 to 03:00. The grid
      // is wall-clock time, so the middle of the column is 12:00 there too.
      const noon = dayTime('2027-03-28', tapMinutes(240, 480));
      expect(shiftZone(noon, TZ, TZ)).toBe('2027-03-28 12:00:00');
      const e = event({
        start: { dateTime: '2027-03-28T12:00:00+02:00' },
        end: { dateTime: '2027-03-28T13:00:00+02:00' },
      });
      expect(layoutDay([e], '2027-03-28', TZ)[0].top).toBe(720);
      // A user in another zone than the server taps their own wall clock.
      expect(shiftZone('2027-03-27 12:00:00', 'UTC', TZ)).toBe('2027-03-27 13:00:00');
      expect(shiftZone('2027-03-28 12:00:00', 'UTC', TZ)).toBe('2027-03-28 14:00:00');
      // Steps and lengths count the wall clock, across the change too.
      expect(addLocalMinutes('2027-03-28 01:30:00', 60)).toBe('2027-03-28 02:30:00');
      expect(addLocalMinutes('2027-03-28 00:00:00', -15)).toBe('2027-03-27 23:45:00');
    });

    it('is a tap only when the pointer did not move or get cancelled (a scroll)', () => {
      expect(isTap({ x: 10, y: 100 }, { x: 12, y: 104 })).toBe(true);
      expect(isTap({ x: 10, y: 100 }, { x: 10, y: 160 })).toBe(false);
      expect(isTap({ cancelled: true }, { x: 10, y: 100 })).toBe(false);
      expect(isTap(null, { x: 10, y: 100 })).toBe(true);
    });

    describe('in the card', () => {
      const column = {
        getAttribute: (name) => (name === 'data-date' ? '2027-01-12' : null),
        getBoundingClientRect: () => ({ top: 100, height: 480 }),
      };
      const tap = ({ onEvent = false, pointer = { x: 50, y: 315 }, at = { x: 50, y: 315 } } = {}) => {
        const card = {
          _pointer: pointer,
          _addTargets: () => [ALEX],
          _hass: { config: { time_zone: TZ }, locale: { language: 'en', time_zone: 'server' } },
          started: null,
          _openQuick(value) {
            this.started = value;
          },
        };
        const target = {
          closest: (selector) => {
            if (selector === '[data-index], [role="button"]') return onEvent ? {} : null;
            if (selector === '.grid-body .col[data-date]') return column;
            return null;
          },
        };
        const opened = CunningPlanCard.prototype._gridTap.call(card, { target, clientX: at.x, clientY: at.y });
        return { opened, started: card.started };
      };

      it('starts a new event at the tapped place', () => {
        expect(tap()).toEqual({ opened: true, started: '2027-01-12 10:30:00' });
      });

      it('draws a form opened over an untouched one anew, so it shows what it saves', () => {
        const card = {
          _addTargets: () => [ALEX],
          _quickContext: () => Q,
          _hidden: new Set(),
          _render: () => {},
        };
        const open = (start) => CunningPlanCard.prototype._openQuick.call(card, start);
        open('2027-01-12 07:00:00');
        const { rev } = card._quick;
        open('2027-01-14 16:30:00');
        expect(card._quick.start).toBe('2027-01-14 16:30:00');
        expect(card._quick.rev).not.toBe(rev);
      });

      it('never starts one on a tap on an event', () => {
        expect(tap({ onEvent: true })).toEqual({ opened: false, started: null });
      });

      it('creates nothing when the finger scrolled', () => {
        expect(tap({ at: { x: 50, y: 380 } })).toEqual({ opened: false, started: null });
        expect(tap({ pointer: { cancelled: true } })).toEqual({ opened: false, started: null });
      });
    });
  });

  describe('who and what', () => {
    it('offers only the types every chosen calendar allows', () => {
      expect(commonTypes([ALEX], Q)).toEqual(['sleep', 'nap', 'school']);
      expect(commonTypes([ALEX, SAM], Q)).toEqual(['sleep', 'school']);
      // Kim allows every type: the others decide.
      expect(commonTypes(OURS3, Q)).toEqual(['sleep', 'school']);
      expect(commonTypes([KIM], Q).sort()).toEqual(['nap', 'school', 'sleep']);
      expect(commonTypes([], Q)).toEqual([]);
      // The card's own type filter.
      expect(commonTypes([ALEX, SAM], { ...Q, only: ['school'] })).toEqual(['school']);
    });

    it('chooses the first calendar switched on, with its default type', () => {
      expect(newQuick(OURS3, Q, start)).toMatchObject({ chosen: [ALEX], type: 'sleep' });
      expect(newQuick(OURS3, Q, start, new Set([ALEX]))).toMatchObject({ chosen: [SAM], type: 'school' });
    });

    it('keeps the type while all chosen allow it, else takes what they share', () => {
      let quick = newQuick(OURS3, Q, start);
      quick = change(quick, 'who', SAM);
      expect(quick).toMatchObject({ chosen: [ALEX, SAM], type: 'sleep' });
      quick = change(newQuick(OURS3, Q, start), 'type', 'nap');
      expect(quick.type).toBe('nap');
      // Sam does not allow naps; Alex and Sam have different default types.
      quick = change(quick, 'who', SAM);
      expect(quick).toMatchObject({ chosen: [ALEX, SAM], type: undefined });
      expect(quickModel(quick, Q).types.map((type) => type.key)).toEqual(['sleep', 'school']);
      // Removing everyone is possible, but cannot be saved.
      quick = change(change(quick, 'who', ALEX), 'who', SAM);
      expect(quick.chosen).toEqual([]);
      expect(quickError(quick, Q)).toBe('error_who');
    });

    it('keeps the fields the new type has', () => {
      let quick = change(newQuick([ALEX], Q, start), 'field', 'person.alex', Q, 'person');
      quick = change(quick, 'field', 'good', Q, 'quality');
      quick = change(quick, 'type', 'nap');
      expect(quick.fields).toEqual({ person: 'person.alex' });
    });

    it('needs a type or a title', () => {
      const untyped = change(newQuick([ALEX], Q, start), 'type', 'sleep');
      expect(untyped.type).toBeUndefined();
      expect(quickError(untyped, Q)).toBe('error_what');
      expect(quickError(change(untyped, 'summary', 'Dentist'), Q)).toBeNull();
    });
  });

  describe('when', () => {
    it('presets the length from the last event of the type in the loaded events', () => {
      const events = [
        timed('2027-01-10T22:00', '2027-01-11T06:30'),
        done(ALEX, ['2027-01-11T21:00', '2027-01-12T07:00'], ['2027-01-11T21:30', '2027-01-12T06:40']),
        timed('2027-01-09T14:00', '2027-01-09T14:30', { event_type: 'nap' }),
      ];
      const ctx = { ...Q, events };
      // The last sleep was planned for ten hours.
      expect(presetLength(events, 'sleep')).toBe(600);
      expect(presetLength(events, 'school')).toBe(QUICK_DEFAULT_MINUTES);
      expect(presetLength([], undefined)).toBe(60);
      const quick = newQuick([ALEX], ctx, start);
      expect(quick.length).toBe(600);
      expect(change(quick, 'type', 'nap', ctx).length).toBe(30);
      // A length the user chose stays when the type changes.
      expect(change(change(quick, 'length', '120', ctx), 'type', 'nap', ctx).length).toBe(120);
    });

    it('moves the start in steps of 15 minutes, by day and time, and sets the length', () => {
      let quick = newQuick([ALEX], Q, start);
      quick = change(quick, 'step', '-1');
      expect(quick.start).toBe('2027-01-12 10:15:00');
      quick = change(change(quick, 'step', '1'), 'step', '1');
      expect(quick.start).toBe('2027-01-12 10:45:00');
      quick = change(change(quick, 'day', '2027-01-14'), 'time', '07:05');
      expect(quick.start).toBe('2027-01-14 07:05:00');
      quick = change(quick, 'length', '30');
      expect(quickForm(quick, Q).end).toBe('2027-01-14 07:35:00');
      // A free end; one before the start is on the next day.
      expect(change(quick, 'end', '09:00').length).toBe(115);
      expect(change(quick, 'end', '06:00').length).toBe(24 * 60 - 65);
      const model = quickModel(quick, Q);
      expect(model.range).toBe('07:05 – 07:35');
      expect(model.days.map((d) => d.day)).toEqual(['2027-01-12', '2027-01-13', '2027-01-14']);
      expect(model.days.find((d) => d.chosen).day).toBe('2027-01-14');
      expect(model.lengths.map((l) => l.label)).toEqual(['30 min', '1 h', '2 h']);
      expect(model.lengths.find((l) => l.chosen).minutes).toBe(30);
    });

    it('keeps all day and repeat as the form has them', () => {
      let quick = change(newQuick([ALEX], Q, start), 'all_day');
      quick = change(quick, 'end_date', '2027-01-13');
      quick = change(quick, 'repeat', 'weekly');
      expect(quick.weekdays).toEqual(['TU']);
      quick = change(quick, 'weekday', 'FR');
      quick = change(quick, 'until', '2027-02-26');
      const [call] = quickCalls(quick, Q);
      expect(call.data).toEqual({
        start_date: '2027-01-12',
        end_date: '2027-01-14',
        rrule: 'FREQ=WEEKLY;BYDAY=TU,FR;UNTIL=20270226',
        event_type: 'sleep',
      });
    });

    it('offers monthly and yearly with the defaults, the rest behind More', () => {
      // 12 January 2027 is the second Tuesday.
      const quick = newQuick([ALEX], Q, start);
      const model = quickModel(quick, Q);
      expect(model.repeatOptions.map((o) => o.value)).toEqual(['never', 'daily', 'weekly', 'monthly', 'yearly']);
      const monthly = change(quick, 'repeat', 'monthly');
      expect(quickCalls(monthly, Q)[0].data.rrule).toBe('FREQ=MONTHLY');
      expect(quickCalls(change(quick, 'repeat', 'yearly'), Q)[0].data.rrule).toBe('FREQ=YEARLY');
      expect(quickModel(monthly, Q).monthly).toEqual({
        value: 'date',
        options: [
          { value: 'date', label: 'On the 12th' },
          { value: 'nth', label: 'On the second Tuesday' },
        ],
      });
      let more = change(change(monthly, 'more'), 'monthly', 'nth');
      more = change(change(more, 'interval', '3'), 'ends', 'count');
      more = change(more, 'count', '4');
      expect(quickCalls(more, Q)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=3;BYDAY=2TU;COUNT=4');
      expect(quickError(change(more, 'count', '0'), Q)).toBe('error_count');
      expect(quickError(change(more, 'interval', '100'), Q)).toBe('error_interval');
      // The kind follows another day; the 29th has no n-th weekday.
      expect(quickCalls(change(more, 'day', '2027-01-13'), Q)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=3;BYDAY=2WE;COUNT=4');
      expect(quickCalls(change(more, 'day', '2027-01-29'), Q)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=3;COUNT=4');
      const untilLater = change(change(more, 'ends', 'until'), 'until', '2027-12-31');
      expect(quickCalls(untilLater, Q)[0].data.rrule).toBe('FREQ=MONTHLY;INTERVAL=3;BYDAY=2TU;UNTIL=20271231T235959');
    });
  });

  describe('calls', () => {
    it('creates one event for one calendar', () => {
      const quick = change(change(newQuick(OURS3, Q, start), 'more'), 'location', 'Front lawn');
      expect(quickCalls(quick, Q)).toEqual([
        {
          entity: ALEX,
          service: 'create_event',
          data: {
            start_date_time: '2027-01-12 10:30:00',
            end_date_time: '2027-01-12 11:30:00',
            location: 'Front lawn',
            event_type: 'sleep',
          },
        },
      ]);
    });

    it('creates one event per calendar with equal title and times, so they merge', () => {
      let quick = newQuick(OURS3, Q, start);
      quick = change(change(quick, 'who', SAM), 'who', KIM);
      quick = change(quick, 'summary', 'Early night');
      const calls = quickCalls(quick, Q);
      expect(calls.map((c) => c.entity)).toEqual(OURS3);
      expect(calls.every((c) => c.service === 'create_event' && !c.link)).toBe(true);
      expect(new Set(calls.map((c) => JSON.stringify(c.data))).size).toBe(1);
      expect(calls[0].data).toMatchObject({ summary: 'Early night', event_type: 'sleep' });
      expect(calls[0].data).not.toBe(calls[1].data);
    });
  });

  describe('take over', () => {
    const visible = indexAll([
      on(GOOGLE, '2027-01-12T17:30', '2027-01-12T19:00', { summary: 'Book club', ...foreign, uid: 'g-2' }),
      on(GOOGLE, '2027-01-11T14:30', '2027-01-11T15:30', {
        summary: 'Plumber',
        location: 'Front door',
        ...foreign,
        uid: 'g-1',
      }),
      // Already linked: Alex's event follows it.
      on(GOOGLE, '2027-01-13T16:00', '2027-01-13T17:30', { summary: 'Football', ...foreign, uid: 'g-3' }),
      on(ALEX, '2027-01-13T16:00', '2027-01-13T17:30', { summary: 'Football', source: { calendar: GOOGLE, uid: 'g-3' } }),
      on(GOOGLE, '2027-01-14T08:00', '2027-01-14T09:00', {
        summary: 'Swim',
        ...foreign,
        uid: 'g-4',
        recurrence_id: '20270114T080000',
      }),
    ]);
    const offers = takeOverOffers(visible, Q);
    const ctx = { ...Q, offers };

    it('offers the unlinked events of the foreign calendars, by time', () => {
      expect(offers.map((e) => e.summary)).toEqual(['Plumber', 'Book club', 'Swim']);
      const model = quickModel(newQuick(OURS3, ctx, start), ctx);
      // Without a person the calendar's icon stands for it (ADR-0009).
      expect(model.offers[0]).toMatchObject({
        title: 'Plumber',
        when: 'Mon 11, 14:30 – 15:30',
        name: 'Family',
        initial: '',
        icon: 'mdi:home',
      });
    });

    it('presets title, times and place, and links each new event with it', () => {
      let quick = change(newQuick(OURS3, ctx, start), 'source', offerKey(offers[0]), ctx);
      expect(quick).toMatchObject({ summary: 'Plumber', location: 'Front door', start: '2027-01-11 14:30:00', length: 60 });
      quick = change(quick, 'who', SAM, ctx);
      const calls = quickCalls(quick, ctx);
      expect(calls).toHaveLength(2);
      for (const call of calls) {
        expect(call.data).toEqual({
          start_date_time: '2027-01-11 14:30:00',
          end_date_time: '2027-01-11 15:30:00',
          summary: 'Plumber',
          location: 'Front door',
          event_type: 'sleep',
        });
        expect(call.link).toEqual({ with_calendar: GOOGLE, with_uid: 'g-1' });
      }
      // The times are the foreign calendar's: shown, not changed here.
      const model = quickModel(quick, ctx);
      expect(model.fixed).toContain('Family');
      expect(model.offers[0].chosen).toBe(true);
      // A second tap lets go; the typed title stays.
      quick = change(change(quick, 'summary', 'Plumber, kitchen'), 'source', offerKey(offers[0]), ctx);
      expect(quick.source).toBeNull();
      expect(quick.summary).toBe('Plumber, kitchen');
    });

    it('links one occurrence of a foreign series', () => {
      const quick = change(newQuick([ALEX], ctx, start), 'source', offerKey(offers[2]), ctx);
      expect(quickCalls(quick, ctx)[0].link).toEqual({
        with_calendar: GOOGLE,
        with_uid: 'g-4',
        with_recurrence_id: '20270114T080000',
      });
    });

    const fakeSend = (failing = null) => {
      const sent = [];
      const send = async (message) => {
        sent.push(message);
        if (message.service === failing) throw { message: 'boom' };
        if (message.service === 'create_event') return { context: {}, response: { uid: `new-${sent.length}` } };
        return { context: {} };
      };
      return { sent, send };
    };
    const saving = () => {
      let quick = change(newQuick(OURS3, ctx, start), 'source', offerKey(offers[0]), ctx);
      quick = change(quick, 'who', SAM, ctx);
      return quickCalls(quick, ctx);
    };

    it('creates each event, asks for its uid and links it', async () => {
      const { sent, send } = fakeSend();
      const result = await runQuickCalls(saving(), send);
      expect(result).toEqual({ created: [ALEX, SAM], failed: [], unlinked: [] });
      expect(sent.map((m) => [m.service, m.target.entity_id])).toEqual([
        ['create_event', ALEX],
        ['link_event', ALEX],
        ['create_event', SAM],
        ['link_event', SAM],
      ]);
      expect(sent[0].return_response).toBe(true);
      expect(sent[1].service_data).toEqual({ uid: 'new-1', with_calendar: GOOGLE, with_uid: 'g-1' });
      expect(sent[3].service_data.uid).toBe('new-3');
      expect(quickResultText(result, 2, ctx)).toBe('');
    });

    it('keeps the events when linking fails, and says so', async () => {
      const { send } = fakeSend('link_event');
      const result = await runQuickCalls(saving(), send);
      expect(result.created).toEqual([ALEX, SAM]);
      expect(result.failed).toEqual([]);
      expect(result.unlinked).toHaveLength(2);
      expect(quickResultText(result, 2, ctx)).toBe(
        'Created in Alex, but not linked with Family: boom\nCreated in Sam, but not linked with Family: boom',
      );
    });

    it('names the calendars an event could not be created in', async () => {
      const { sent, send } = fakeSend('create_event');
      const result = await runQuickCalls(saving(), send);
      expect(result.created).toEqual([]);
      expect(result.failed.map((f) => f.call.entity)).toEqual([ALEX, SAM]);
      // Nothing to link without an event.
      expect(sent.every((m) => m.service === 'create_event')).toBe(true);
      expect(quickResultText(result, 2, ctx)).toContain('Not changed in Alex: boom');
    });
  });

  describe('view', () => {
    const visible = indexAll([
      on(GOOGLE, '2027-01-11T14:30', '2027-01-11T15:30', { summary: '<b>Plumber</b>', ...foreign, uid: 'g-1' }),
    ]);
    const ctx = { ...Q, offers: takeOverOffers(visible, Q) };
    const nodesOf = (quick, extra = {}) =>
      walk(renderQuick(fakeDocument(), { ...quickModel(quick, ctx), sheet: true, ...extra }, ctx));

    it('can be used with the keyboard alone: every control is a real button or input', () => {
      const quick = change(change(change(newQuick(OURS3, ctx, start), 'more'), 'repeat', 'weekly'), 'ends', 'until');
      const nodes = nodesOf(quick);
      const controls = nodes.filter((n) => 'data-q' in n.attributes);
      expect(controls.length).toBeGreaterThan(20);
      for (const node of controls) {
        expect(['button', 'input', 'select', 'textarea']).toContain(node.tagName);
        if (node.tagName === 'button') expect(node.attributes.type).toBe('button');
        else expect(node.attributes['aria-label']).toBeTruthy();
        expect(node.attributes['data-focus']).toBeTruthy();
      }
      const acts = new Set(controls.map((n) => n.attributes['data-q']));
      for (const act of ['close', 'save', 'who', 'type', 'day', 'step', 'time', 'length', 'end', 'all_day', 'repeat']) {
        expect(acts).toContain(act);
      }
      for (const act of ['weekday', 'interval', 'ends', 'until', 'more', 'summary', 'location', 'description', 'source']) {
        expect(acts).toContain(act);
      }
      // Who and what say what is chosen.
      const who = controls.filter((n) => n.attributes['data-q'] === 'who');
      expect(who.map((n) => [n.attributes['data-value'], n.attributes['aria-pressed']])).toEqual([
        [ALEX, 'true'],
        [SAM, 'false'],
        [KIM, 'false'],
      ]);
      expect(nodes.find((n) => n.attributes['data-focus'] === 'quick-close')).toBeTruthy();
    });

    it('draws every n, the monthly kind and the end only behind More, and the gray line at once', () => {
      const acts = (quick) => new Set(nodesOf(quick).map((n) => n.attributes?.['data-q']).filter(Boolean));
      const monthly = change(change(newQuick(OURS3, ctx, start), 'repeat', 'monthly', ctx), 'day', '2027-01-31', ctx);
      expect(acts(monthly).has('interval')).toBe(false);
      expect(acts(monthly).has('monthly')).toBe(false);
      expect(nodesOf(monthly).some((n) => n.text === 'Months without a 31st are left out.')).toBe(true);
      const open = change(change(monthly, 'more', undefined, ctx), 'ends', 'count', ctx);
      for (const act of ['interval', 'monthly', 'ends', 'count']) expect(acts(open).has(act)).toBe(true);
      expect(acts(open).has('until')).toBe(false);
      expect(acts(change(newQuick(OURS3, ctx, start), 'more', undefined, ctx)).has('interval')).toBe(false);
      const leap = change(change(newQuick(OURS3, ctx, start), 'repeat', 'yearly', ctx), 'day', '2028-02-29', ctx);
      expect(quickModel(leap, ctx).repeatNote).toBe('Years without 29 February are left out.');
    });

    it('writes untrusted text as text, and hides More until it is opened', () => {
      const nodes = nodesOf(newQuick(OURS3, ctx, start));
      expect(nodes.some((n) => n.text === '<b>Plumber</b>')).toBe(true);
      expect(nodes.some((n) => n.attributes['data-q'] === 'summary')).toBe(false);
      const more = nodes.find((n) => n.attributes['data-q'] === 'more');
      expect(more.attributes['aria-expanded']).toBe('false');
      // The type's fields stand below it.
      expect(nodes.filter((n) => n.attributes['data-q'] === 'field').map((n) => n.attributes['data-key'])).toEqual([
        'person',
        'room',
        'quality',
      ]);
    });

    it('offers no Who with one calendar, and disables all but closing while saving', () => {
      const nodes = nodesOf(newQuick([ALEX], ctx, start), { busy: true });
      expect(nodes.some((n) => n.attributes['data-q'] === 'who')).toBe(false);
      const controls = nodes.filter((n) => 'data-q' in n.attributes);
      expect(controls.filter((n) => !('disabled' in n.attributes)).map((n) => n.attributes['data-q'])).toEqual(['close']);
    });
  });
});

// --- Planned is an outline, happened is filled (ADR-0009 amendment, #69) ------

describe('planned is an outline, happened is filled', () => {
  const before = at('2027-01-12T07:30:00Z'); // 08:30 in Zurich: before the events
  const during = at('2027-01-12T08:30:00Z'); // 09:30
  const after = at('2027-01-12T10:00:00Z'); // 11:00
  const ctxAt = (now, extra = {}) => ({ ...EN, now, types: TYPES, hass: HASS, ...extra });
  const mine = (raw = {}) => Object.assign(timed('2027-01-12T09:00', '2027-01-12T10:00', raw), { index: 0, uid: 'u' });
  const fill = (e, now, extra) => eventView(e, ctxAt(now, extra)).filled;

  it('follows the table for every state of a typed event', () => {
    expect(fill(mine({ progress: 'planned' }), before)).toBe(false);
    expect(fill(mine({ progress: 'planned' }), during)).toBe(false);
    expect(fill(mine({ progress: 'running' }), during)).toBe(true);
    expect(fill(mine({ progress: 'running' }), after)).toBe(true); // overrun
    expect(fill(mine({ progress: 'done' }), during)).toBe(true);
    // Over and unreported: an outline. A type that counts as done fills once over.
    expect(fill(mine({ progress: 'planned' }), after)).toBe(false);
    expect(fill(mine({ progress: 'planned', event_type: 'school' }), during)).toBe(false);
    expect(fill(mine({ progress: 'planned', event_type: 'school' }), after)).toBe(true);
    expect(fill(mine({ progress: 'skipped' }), after)).toBe(false);
  });

  it('draws foreign and untyped events as an outline until their end', () => {
    const foreign = mine({ event_type: undefined, progress: undefined });
    expect(fill(foreign, before)).toBe(false);
    expect(fill(foreign, during)).toBe(false);
    expect(fill(foreign, after)).toBe(true);
    expect(isFilled(foreign, after, null)).toBe(true);
  });

  it('draws an outline as a tint with a border and text in the theme color', () => {
    const node = renderBlock(fakeDocument(), eventView(mine(), ctxAt(before)));
    expect(node.attributes['data-fill']).toBe('outline');
    expect(node.style.backgroundImage).toBe(outlineBackground(['#3f51b5']));
    expect(node.style.backgroundImage).toContain('color-mix(in srgb, #3f51b5 14%, var(--card-background-color');
    expect(node.style.backgroundColor).toBeUndefined();
    expect(node.style.color).toBeUndefined();
    expect(STYLES).toMatch(/\[data-fill="outline"\][^}]*border: 2px solid transparent/);
    expect(STYLES).toMatch(/\[data-fill="outline"\][^}]*color: var\(--primary-text-color\)/);
  });

  it('draws a filled block as before, without border', () => {
    const node = renderBlock(fakeDocument(), eventView(mine({ progress: 'done' }), ctxAt(during)));
    expect(node.attributes['data-fill']).toBe('filled');
    expect(node.style.backgroundColor).toBe('#3f51b5');
    expect(node.style.backgroundImage).toBeUndefined();
  });

  it('keeps the bands of several people in an outline', () => {
    const [block] = mergeEvents(
      indexAll([on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00'), on(SAM, '2027-01-12T15:00', '2027-01-12T16:00')]),
      LOOKS,
    );
    const view = eventView(block, { ...ctxAt(before), looks: LOOKS, showCalendar: true, colorBy: 'calendar', calendars: OURS });
    expect(view.filled).toBe(false);
    const node = renderBlock(fakeDocument(), view);
    expect(node.style.backgroundImage).toBe(outlineBackground(view.bands));
    expect(node.style.backgroundImage.split('135deg').length).toBe(3);
    expect(node.attributes).not.toHaveProperty('data-halo');
  });

  it('names the state in aria-label and title, not by shape alone', () => {
    const planned = renderBlock(fakeDocument(), eventView(mine(), ctxAt(before)));
    expect(planned.attributes['aria-label']).toContain('Planned');
    expect(planned.attributes.title).toBe(planned.attributes['aria-label']);
    const foreign = mine({ event_type: undefined, progress: undefined });
    expect(eventView(foreign, ctxAt(before)).stateText).toBe('Planned');
    const over = renderBlock(fakeDocument(), eventView(foreign, ctxAt(after)));
    expect(over.attributes['aria-label']).toContain('Happened');
    expect(TEXTS.de.happened).toBeTruthy();
  });

  describe('merged events', () => {
    const merged = (a, b) => {
      const [block] = mergeEvents(
        indexAll([
          on(ALEX, '2027-01-12T09:00', '2027-01-12T10:00', a),
          on(SAM, '2027-01-12T09:00', '2027-01-12T10:00', b),
        ]),
        LOOKS,
      );
      return eventView(block, { ...ctxAt(during), looks: LOOKS, showCalendar: true, colorBy: 'calendar', calendars: OURS });
    };

    it('is filled when every member that is not skipped is filled', () => {
      expect(merged({ progress: 'done' }, { progress: 'done' }).filled).toBe(true);
      expect(merged({ progress: 'done' }, { progress: 'planned' }).filled).toBe(false);
      expect(merged({ progress: 'done' }, { progress: 'skipped' }).filled).toBe(true);
      expect(merged({ progress: 'planned' }, { progress: 'skipped' }).filled).toBe(false);
    });

    it('is struck through only when all are skipped, one skipped shows as a faded picture', () => {
      const one = merged({ progress: 'skipped' }, { progress: 'done' });
      expect(one.state).toBe('done');
      expect(one.people.map((p) => !!p.skipped)).toEqual([true, false]);
      const node = renderBlock(fakeDocument(), one);
      expect(node.attributes['data-progress']).toBe('done');
      expect(walk(node).filter((n) => 'data-skipped' in (n.attributes ?? {}))).toHaveLength(1);
      expect(STYLES).toMatch(/\.avatar\[data-skipped\]/);
      const all = merged({ progress: 'skipped' }, { progress: 'skipped' });
      expect(all.state).toBe('skipped');
      expect(all.filled).toBe(false);
      expect(all.people.some((p) => p.skipped)).toBe(false);
    });
  });

  it('turns from outline to filled as the clock moves, which the minute tick re-renders', () => {
    const planned = mine({ progress: 'planned', event_type: 'school' });
    expect(fill(planned, during)).toBe(false);
    expect(fill(planned, after)).toBe(true);
    const foreign = mine({ event_type: undefined, progress: undefined });
    expect(fill(foreign, new Date(foreign.end - 1))).toBe(false);
    expect(fill(foreign, foreign.end)).toBe(true);
  });

  it('works in every view and with one calendar', () => {
    const events = [mine({ progress: 'planned' })];
    const ctx = { ...ctxAt(before), today: '2027-01-12', colorBy: 'type', views: [...VIEWS], calendars: OURS };
    const period = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
    const grid = walk(renderTimeGrid(fakeDocument(), period, events, ctx)).find((n) => n.className === 'block');
    expect(grid.attributes['data-fill']).toBe('outline');
    const month = walk(
      renderMonth(fakeDocument(), viewPeriod('month', '2027-01-12', { firstWeekday: MONDAY }), events, ctx),
    ).find((n) => n.className === 'month-event');
    expect(month.attributes['data-fill']).toBe('outline');
    const row = renderEvent(fakeDocument(), eventView(events[0], ctx));
    expect(row.children[0].attributes['data-fill']).toBe('outline');
    const later = renderEvent(fakeDocument(), eventView(mine({ progress: 'done' }), ctx));
    expect(later.children[0].attributes['data-fill']).toBe('filled');
  });

  it('fills the next event once it runs', () => {
    expect(STYLES).toMatch(/\.next\[data-running\]:not\(\.compact\) \{ background:/);
  });
});

describe('painting faults of several calendars (issue #98)', () => {
  // Specificity of a selector as classes * 100 + elements; :host(x) counts as a pseudo-class plus its argument.
  const specificity = (selector) => {
    let classes = 0;
    let rest = selector.trim().replace(/:host\(([^)]*)\)/g, (_, inner) => {
      classes += 1;
      return inner;
    });
    const simple = /\.[\w-]+|\[[^\]]+\]|:[\w-]+/g;
    classes += (rest.match(simple) ?? []).length;
    rest = rest.replace(simple, ' ');
    return classes * 100 + (rest.match(/[a-z][\w-]*/gi) ?? []).length;
  };
  const rules = () =>
    [...STYLES.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m, order) => ({
      selectors: m[1].replace(/\/\*[^]*?\*\//g, '').split(','),
      body: m[2],
      order,
    }));
  // The rule that wins for a node matching `matches` and setting `property`: most specific, then last.
  const winner = (matches, property) =>
    rules()
      .flatMap((rule) =>
        rule.selectors
          .filter((s) => matches(s.trim()))
          .map((s) => ({ ...rule, selector: s.trim(), spec: specificity(s) })),
      )
      .filter((rule) => new RegExp(`(^|[;\\s])${property}:`).test(rule.body))
      .sort((a, b) => a.spec - b.spec || a.order - b.order)
      .at(-1);

  it('keeps today at the primary color inside the shown period in the bubble look (1)', () => {
    const today = winner((s) => /^:host\(\.look-bubble\) \.panel \.mini-day\.(in-period\.)?today$/.test(s), 'background');
    const period = winner((s) => /\.mini-day\.in-period$/.test(s) && s.includes('look-bubble'), 'background');
    expect(today.body).toContain('background: var(--primary-color)');
    expect(today.body).toMatch(/color: var\(--text-primary-color/);
    expect(today.spec).toBeGreaterThanOrEqual(period.spec);
    expect(today.order).toBeGreaterThan(period.order);
  });

  it('keeps a chosen tile and a chosen offer at the primary color in the bubble look (2)', () => {
    for (const name of ['quick-tile', 'quick-offer']) {
      const chosen = winner((s) => s.includes(`.${name}[aria-pressed="true"]`), 'background');
      const plain = winner((s) => s.endsWith(`.${name}`) && s.includes('look-bubble'), 'background');
      expect(chosen.body).toContain('background: var(--primary-color)');
      expect(chosen.spec).toBeGreaterThan(plain.spec);
    }
  });

  describe('3: the running event of the panel', () => {
    const now = at('2027-01-13T12:45:00Z');
    const ctx = { ...EN, now, today: '2027-01-13', types: TYPES, hass: HASS };
    const box = (events) => {
      const panel = renderPanel(
        fakeDocument(),
        {
          layout: 'wide',
          period: viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }),
          view: 'week',
          next: nextEvent(events, now),
          calendars: [],
          firstWeekday: MONDAY,
        },
        ctx,
      );
      return walk(panel).find((n) => n.className === 'next');
    };

    it('is an outline until it is reported, filled when it runs', () => {
      const unreported = timed('2027-01-13T13:00', '2027-01-13T14:00', { progress: 'planned' });
      expect(box([unreported]).attributes['data-running']).toBeUndefined();
      const reported = timed('2027-01-13T13:00', '2027-01-13T14:00', { progress: 'running' });
      expect(box([reported]).attributes['data-running']).toBe('');
    });

    it('puts a reported event first when several run at once', () => {
      const unreported = timed('2027-01-13T13:00', '2027-01-13T14:00', { progress: 'planned', summary: 'A' });
      const reported = timed('2027-01-13T13:30', '2027-01-13T14:30', { progress: 'running', summary: 'B' });
      expect(nextEvent([unreported, reported], now).event).toBe(reported);
      expect(nextEvent([reported, unreported], now).event).toBe(reported);
      const second = timed('2027-01-13T13:10', '2027-01-13T14:00', { progress: 'planned', summary: 'C' });
      expect(nextEvent([second, unreported], now).event).toBe(unreported);
    });
  });

  describe('4 and 5: pictures', () => {
    const ctx = {
      ...EN,
      now: at('2027-01-12T08:30:00Z'),
      types: TYPES,
      hass: PEOPLE_HASS,
      calendars: OURS,
      looks: LOOKS,
      showCalendar: true,
      colorBy: 'calendar',
    };

    it('paints a calendar without a person as a filled circle with a contrasting icon', () => {
      const e = on(KIM, '2027-01-12T09:00', '2027-01-12T10:00', { summary: 'Swimming' });
      const [icon] = renderPeople(fakeDocument(), eventView(e, ctx).people).children;
      expect(icon.className).toContain('calendar-icon');
      expect(icon.style.backgroundColor).toBe(LOOKS[KIM].color);
      expect(icon.style.color).toBe(textColorOn(LOOKS[KIM].color));
      const light = renderPeople(fakeDocument(), [{ name: 'X', icon: 'mdi:calendar', color: '#ffc107' }]);
      expect(light.children[0].style.color).toBe('#000000');
      const dark = renderPeople(fakeDocument(), [{ name: 'X', icon: 'mdi:calendar', color: '#3f51b5' }]);
      expect(dark.children[0].style.color).toBe('#ffffff');
    });

    it('rings every picture in the color of its calendar, 1.5 px', () => {
      const e = on(ALEX, '2027-01-12T09:00', '2027-01-12T10:00');
      expect(eventView(e, ctx).people[0].color).toBe(LOOKS[ALEX].color);
      expect(STYLES).toMatch(/\.avatar \{[^}]*border: 1\.5px solid var\(--calendar-color, transparent\)/);
    });
  });

  describe('6: the chosen day in the panel', () => {
    const ctx = {
      ...EN,
      now: at('2027-01-12T08:30:00Z'),
      today: '2027-01-12',
      types: TYPES,
      hass: HASS,
      calendars: OURS,
    };
    const rows = (events) =>
      walk(
        renderDayPanel(fakeDocument(), { group: { day: '2027-01-12', isToday: true, events: indexAll(events) } }, ctx),
      ).filter((n) => n.className === 'event');
    const icons = (row) => walk(row).filter((n) => n.className === 'state-icon');

    it('leaves out the icon for planned and happened, keeps the label', () => {
      const [planned, happened] = rows([
        timed('2027-01-12T13:00', '2027-01-12T14:00', { progress: 'planned' }),
        timed('2027-01-12T07:00', '2027-01-12T08:00', { progress: 'done' }),
      ]);
      for (const row of [planned, happened]) {
        expect(icons(row)).toHaveLength(0);
        expect(walk(row).some((n) => n.className === 'state-text' && n.text)).toBe(true);
      }
    });

    it('keeps the icon for skipped, and in other lists', () => {
      const [skipped] = rows([timed('2027-01-12T13:00', '2027-01-12T14:00', { progress: 'skipped' })]);
      expect(icons(skipped)).toHaveLength(1);
      const row = renderEvent(fakeDocument(), eventView(timed('2027-01-12T13:00', '2027-01-12T14:00'), ctx));
      expect(icons(row)).toHaveLength(1);
    });
  });

  it('7: writes two digits where a 24 hour format adds a word, and keeps 12 hour formats', () => {
    const label = (locale, hour12, hour = 3) => axisHourText({ locale, hour12, timeZone: TZ })(hour);
    expect(label('de-CH', false)).toBe('03');
    expect(label('de-CH', undefined, 15)).toBe('15');
    expect(label('en-GB', false)).toBe('03');
    expect(label('en-US', true)).toMatch(/^3\s?AM$/);
    expect(label('en-US', true, 15)).toMatch(/^3\s?PM$/);
  });

  it('8: the opened event keeps its rows inside and its time range whole', () => {
    expect(STYLES).toMatch(/\.details \.person-toggle \{ box-sizing: border-box;/);
    expect(STYLES).toMatch(/\.details-range \{ white-space: nowrap; \}/);
  });
});

describe('week: one bar for an all-day event over several days (issue #103)', () => {
  const week = viewPeriod('week', '2027-01-12', { firstWeekday: MONDAY });
  const ctx = {
    ...EN,
    now: at('2027-01-13T10:00:00Z'),
    today: '2027-01-13',
    types: TYPES,
    hass: PEOPLE_HASS,
    calendars: OURS,
    views: [...VIEWS],
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
  };
  const allDayOf = (who, from, to, summary) =>
    Object.assign(event({ start: { date: from }, end: { date: to }, summary }), { entity: who });
  const draw = (events, extra = {}, period = week) =>
    walk(renderTimeGrid(fakeDocument(), period, indexAll(events), { ...ctx, ...extra }));
  const bars = (nodes) => nodes.filter((n) => n.className === 'chip allday-bar');
  const place = (n) => [n.style.gridColumn, n.style.gridRow];

  it('draws one bar over the whole week or a part of it', () => {
    const whole = bars(draw([allDayOf(ALEX, '2027-01-11', '2027-01-18', 'Holidays')]));
    expect(whole).toHaveLength(1);
    expect(place(whole[0])).toEqual(['2 / span 7', '1']);
    expect(whole[0].attributes).not.toHaveProperty('data-continues-before');
    expect(whole[0].attributes).not.toHaveProperty('data-continues-after');
    const part = bars(draw([allDayOf(ALEX, '2027-01-13', '2027-01-16', 'Camp')]));
    expect(place(part[0])).toEqual(['4 / span 3', '1']);
  });

  it('has a straight edge and an arrow where it goes on, and names the whole range', () => {
    const [bar] = bars(draw([allDayOf(ALEX, '2027-01-09', '2027-01-20', 'Holidays')]));
    expect(place(bar)).toEqual(['2 / span 7', '1']);
    expect(bar.attributes).toHaveProperty('data-continues-before');
    expect(bar.attributes).toHaveProperty('data-continues-after');
    const arrows = walk(bar).filter((n) => n.className === 'bar-arrow').map((n) => n.attributes.icon);
    expect(arrows).toEqual(['mdi:chevron-left', 'mdi:chevron-right']);
    expect(bar.attributes['aria-label']).toMatch(/Sat 9 Jan.* – .*Tue 19 Jan.*Holidays.*Alex/);
    expect(bar.attributes.role).toBe('button');
    expect(STYLES).toMatch(/\.chip\[data-continues-before\] \{[^}]*border-left-width: 0/);
    expect(STYLES).toContain(':host(.look-bubble) .allday-bar[data-continues-after]');
  });

  it('shares lanes: the longest first, what does not touch in one', () => {
    const laid = allDayBars(week.days, indexAll([
      allDayOf(ALEX, '2027-01-11', '2027-01-13', 'Short'),
      allDayOf(ALEX, '2027-01-12', '2027-01-17', 'Long'),
      allDayOf(ALEX, '2027-01-17', '2027-01-18', 'One day'),
    ]));
    expect(laid.lanes).toBe(2);
    expect(laid.bars.map((b) => [b.event.summary, b.from, b.span, b.lane])).toEqual([
      ['Short', 0, 2, 1],
      ['Long', 1, 5, 0],
      ['One day', 6, 1, 0],
    ]);
    const apart = allDayBars(week.days, indexAll([
      allDayOf(ALEX, '2027-01-11', '2027-01-13', 'A'),
      allDayOf(ALEX, '2027-01-14', '2027-01-16', 'B'),
    ]));
    expect(apart.lanes).toBe(1);
  });

  it('is one bar with all pictures for a merged event, the bands on top of each other', () => {
    const merged = mergeEvents(
      indexAll([
        allDayOf(ALEX, '2027-01-11', '2027-01-16', 'Holidays'),
        allDayOf(SAM, '2027-01-11', '2027-01-16', 'Holidays'),
      ]),
      LOOKS,
    );
    const found = bars(walk(renderTimeGrid(fakeDocument(), week, merged, ctx)));
    expect(found).toHaveLength(1);
    const classes = found[0].children.map((n) => n.className);
    expect(classes.indexOf('people')).toBeLessThan(classes.indexOf('block-title'));
    expect(walk(found[0]).filter((n) => n.className.startsWith('avatar'))).toHaveLength(2);
    expect(found[0].style.backgroundImage).toContain('linear-gradient(180deg');
    expect(found[0].style.backgroundImage).not.toContain('135deg');
  });

  it('keeps one-day events and the day view as they were', () => {
    const single = draw([allDayOf(ALEX, '2027-01-12', '2027-01-13', 'Trip')]);
    expect(single.some((n) => n.className === 'grid-row grid-allday lanes')).toBe(false);
    const cell = single.filter((n) => n.className === 'allday-cell')[1];
    expect(cell.children.map((n) => n.className)).toEqual(['chip']);
    const day = viewPeriod('day', '2027-01-12');
    const inDay = draw([allDayOf(ALEX, '2027-01-11', '2027-01-18', 'Holidays')], {}, day);
    expect(bars(inDay)).toHaveLength(0);
    expect(inDay.filter((n) => n.className === 'chip')).toHaveLength(1);
    // Beside a bar a one-day event is the same chip, placed in its column.
    const both = draw([
      allDayOf(ALEX, '2027-01-11', '2027-01-18', 'Holidays'),
      allDayOf(ALEX, '2027-01-12', '2027-01-13', 'Trip'),
    ]);
    expect(place(both.find((n) => n.className === 'chip'))).toEqual(['3 / span 1', '2']);
  });

  it('is there with a panel too, and in the next days', () => {
    const events = [allDayOf(ALEX, '2027-01-11', '2027-01-18', 'Holidays')];
    expect(bars(draw(events, { grid: gridScale('wide', 744) }))).toHaveLength(1);
    const days = viewPeriod('days', '2027-01-13', { daysCount: 3 });
    expect(place(bars(draw(events, {}, days))[0])).toEqual(['2 / span 3', '1']);
  });
});

describe('page mode (issue #107)', () => {
  const WIDE = { narrow: false };
  const NARROW = { narrow: true };

  it('is switched on by the property only, narrow or wide', () => {
    expect(pageMode(undefined)).toBeNull();
    expect(pageMode(null)).toBeNull();
    expect(pageMode({ narrow: true, quips: true })).toEqual({ narrow: true, quips: true });
    expect(pageMode({ narrow: true, quips: false })).toEqual({ narrow: true });
    expect(pageMode(false)).toBeNull();
    expect(pageMode({})).toEqual({ narrow: false });
    expect(pageMode({ narrow: 1, other: 'x' })).toEqual({ narrow: true });
    // It is no option of the card: a dashboard config cannot switch it on.
    expect(normalizeConfig({ entities: [ALEX], page: { narrow: true } })).not.toHaveProperty('page');
  });

  describe('height', () => {
    const period = viewPeriod('day', '2027-01-12');
    const ctx = { ...EN, now: at('2027-01-12T08:30:00Z'), today: '2027-01-12', types: TYPES, hass: HASS };
    const scroller = (grid) => walk(renderTimeGrid(fakeDocument(), period, [], { ...ctx, grid })).find(
      (n) => n.className === 'grid-scroll',
    );

    it('has no fixed height on a page, wide or narrow; the hours stay as high', () => {
      for (const page of [WIDE, NARROW]) {
        expect(gridScale('wide', 900, page)).toMatchObject({ hourPx: 48, visiblePx: null, scroll: true, width: 900 });
        expect(gridScale('narrow', 360, page)).toMatchObject({ hourPx: 34, visiblePx: null, scroll: true });
        expect(scroller(gridScale('wide', 900, page)).style.maxHeight).toBeUndefined();
        expect(scroller(gridScale('narrow', 360, page)).style.maxHeight).toBeUndefined();
      }
    });

    it('keeps the fixed heights without a page', () => {
      expect(gridScale('wide', 900, null).visiblePx).toBe(720);
      expect(scroller(gridScale('wide', 900)).style.maxHeight).toBe('720px');
      expect(scroller(gridScale('narrow', 360)).style.maxHeight).toBe('480px');
    });

    it('fills the height it is given, and only the view scrolls', () => {
      expect(STYLES).toContain(':host(.page) { height: 100%; }');
      expect(STYLES).toContain(
        ':host(.page) ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }',
      );
      expect(STYLES).toMatch(
        /:host\(\.page\) \.calendar-main > \.timeline, :host\(\.page\) \.calendar-main > \.calendar-view \{\s+flex: 1 1 auto; min-height: 0; max-height: none;[^}]*overflow-y: auto; \}/,
      );
      expect(STYLES).toContain(':host(.page) .grid.scroll > .grid-scroll { flex: 1 1 auto; min-height: 0; }');
      // The list's fixed height stays for a dashboard.
      expect(STYLES).toContain('.timeline { max-height: 480px;');
      expect(STYLES).toContain('.layout.wide .timeline { max-height: 720px; }');
    });
  });

  describe('frame', () => {
    it('sets the classes of a wide and a narrow page, none on a dashboard', () => {
      expect(pageClasses(null)).toEqual({ page: false, 'page-narrow': false });
      expect(pageClasses(WIDE)).toEqual({ page: true, 'page-narrow': false });
      expect(pageClasses(NARROW)).toEqual({ page: true, 'page-narrow': true });
    });

    it('keeps a thin border and rounded corners when wide, none and no margin when narrow', () => {
      expect(STYLES).toContain(
        ':host(.page:not(.page-narrow)) ha-card { border: 1px solid var(--divider-color);\n    border-radius: var(--ha-card-border-radius, 12px); }',
      );
      expect(STYLES).toContain(
        ':host(.page.page-narrow) ha-card { border: none; border-radius: 0; box-shadow: none; margin: 0; }',
      );
      // Two classes in :host() outweigh the bubble look's one, so it does not round a narrow page.
      expect(STYLES).toContain(':host(.look-bubble) ha-card {');
    });

    it('has no title and no menu button of its own on a page', () => {
      expect(cardHeader({ title: 'Family' }, null)).toBe('Family');
      expect(cardHeader({ title: '' }, null)).toBeNull();
      expect(cardHeader({ title: 'Family' }, WIDE)).toBeNull();
      expect(cardHeader({ title: 'Family' }, NARROW)).toBeNull();
      const card = read('custom_components/cunning_plan/frontend/cunning-plan-card.js');
      expect(card).not.toContain("createElement('ha-menu-button')");
      expect(card).not.toMatch(/'ha-menu-button'/);
    });
  });

  describe('calendar symbols in one scrolling row (issue #156)', () => {
    const ctx = {
      ...EN,
      now: at('2027-01-13T12:45:00Z'),
      today: '2027-01-13',
      types: TYPES,
      hass: PEOPLE_HASS,
      calendars: OURS,
      looks: LOOKS,
      showCalendar: true,
      colorBy: 'calendar',
    };
    const model = (extra = {}) => ({
      layout: 'narrow',
      open: false,
      title: 'January 2027',
      period: viewPeriod('week', '2027-01-13', { firstWeekday: MONDAY }),
      view: 'week',
      next: null,
      calendars: panelCalendars(LOOKS, new Set([SAM])),
      canAdd: false,
      firstWeekday: MONDAY,
      ...extra,
    });
    const classesOf = (panel, name) =>
      walk(panel)
        .filter((n) => n.className.split(' ').includes(name))
        .map((n) => n.className);

    it('scrolls only on a narrow page', () => {
      expect(scrollingSwitches(NARROW, 'narrow')).toBe(true);
      expect(scrollingSwitches(WIDE, 'narrow')).toBe(false);
      expect(scrollingSwitches(WIDE, 'wide')).toBe(false);
      expect(scrollingSwitches(null, 'narrow')).toBe(false);
      expect(scrollingSwitches(undefined, 'wide')).toBe(false);
      expect(scrollingSwitches(NARROW, 'off')).toBe(false);
    });

    it('draws one scrolling row on a narrow page, the wrapping row on a dashboard', () => {
      const page = renderPanel(fakeDocument(), model({ scroll: scrollingSwitches(NARROW, 'narrow') }), ctx);
      expect(classesOf(page, 'person-switches')).toEqual(['person-switches scroll']);
      expect(classesOf(page, 'panel-row')).toEqual(['panel-row scroll']);
      const card = renderPanel(fakeDocument(), model({ scroll: scrollingSwitches(null, 'narrow') }), ctx);
      expect(classesOf(card, 'person-switches')).toEqual(['person-switches']);
      expect(classesOf(card, 'panel-row')).toEqual(['panel-row']);
      // A wide page has no row of symbols, only the list of switches.
      const wide = renderPanel(fakeDocument(), model({ layout: 'wide', scroll: scrollingSwitches(WIDE, 'wide') }), ctx);
      expect(classesOf(wide, 'person-switches')).toEqual([]);
      // Switching a calendar off moves nothing: the order stays.
      const order = (hidden) => panelCalendars(LOOKS, hidden).map((c) => c.entity);
      expect(order(new Set([ALEX]))).toEqual(order(new Set()));
    });

    it('has no bar, fades the edges with more, keeps 44 px to tap, and only on the scrolling row', () => {
      expect(STYLES).toMatch(/\.person-switches\.scroll \{[^}]*flex-wrap: nowrap; overflow-x: auto;[^}]*scrollbar-width: none;/);
      expect(STYLES).toContain('.person-switches.scroll::-webkit-scrollbar { display: none; }');
      expect(STYLES).toContain('.person-switches.scroll .person-switch { min-height: 44px; }');
      expect(STYLES).toMatch(/\.person-switches\.scroll\[data-more-after\] \{[^}]*mask-image: linear-gradient/);
      expect(STYLES).toMatch(/\.person-switches\.scroll\[data-more-before\] \{[^}]*mask-image: linear-gradient/);
      // The wrapping row of a dashboard card stays as it was.
      expect(STYLES).toContain('.person-switches { display: flex; flex-wrap: wrap; gap: 4px; flex: 0 1 auto; min-width: 0; }');
    });

    it('knows which edges have more behind them', () => {
      expect(switchEdges(0, 300, 300)).toEqual({ before: false, after: false });
      expect(switchEdges(0, 900, 300)).toEqual({ before: false, after: true });
      expect(switchEdges(250, 900, 300)).toEqual({ before: true, after: true });
      expect(switchEdges(600, 900, 300)).toEqual({ before: true, after: false });
      // Rounding of a fractional width is no "more".
      expect(switchEdges(599.5, 900, 300)).toEqual({ before: true, after: false });
    });

    // A row with what the browser would tell; the card's listeners are recorded.
    const fakeRow = () => {
      const listeners = {};
      return {
        scrollLeft: 0,
        scrollWidth: 900,
        clientWidth: 300,
        flags: {},
        listeners,
        addEventListener(type, fn) {
          listeners[type] = fn;
        },
        toggleAttribute(name, on) {
          this.flags[name] = on;
        },
      };
    };
    const newCard = () => {
      const card = new CunningPlanCard();
      card._render = vi.fn();
      card._step = vi.fn();
      card._navigate = vi.fn();
      card._hidden = new Set();
      return card;
    };

    it('keeps its position when the card draws anew, and fades the right edges', () => {
      const card = newCard();
      const first = fakeRow();
      card._keepSwitches(first);
      expect(first.scrollLeft).toBe(0);
      expect(first.flags).toEqual({ 'data-more-before': false, 'data-more-after': true });
      first.scrollLeft = 240;
      first.listeners.scroll();
      expect(first.flags).toEqual({ 'data-more-before': true, 'data-more-after': true });
      // The next drawing makes a new row: it starts where the old one was.
      const second = fakeRow();
      card._keepSwitches(second);
      expect(second.scrollLeft).toBe(240);
      expect(second.flags).toEqual({ 'data-more-before': true, 'data-more-after': true });
      card._keepSwitches(null);
    });

    it('brings a symbol that gets the keyboard focus into view', () => {
      const card = newCard();
      const row = fakeRow();
      card._keepSwitches(row);
      const button = { scrollIntoView: vi.fn() };
      row.listeners.focusin({ target: { closest: (s) => (s === '.person-switch' ? button : null) } });
      expect(button.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    });

    describe('a swipe on the row', () => {
      const tapOn = (card) => {
        const found = {
          '.person-switches': {},
          '[data-calendar]': { getAttribute: () => ALEX },
        };
        card._panelClick({ target: { closest: (s) => found[s] ?? null } });
      };

      it('switches no calendar and changes neither the period nor the view', () => {
        const card = newCard();
        const row = fakeRow();
        card._keepSwitches(row);
        row.listeners.pointerdown({ clientX: 200, clientY: 20 });
        row.listeners.pointermove({ clientX: 200 - SWIPE_SLOP_PX - 30, clientY: 22 });
        tapOn(card);
        expect(card._hidden.has(ALEX)).toBe(false);
        expect(card._step).not.toHaveBeenCalled();
        expect(card._navigate).not.toHaveBeenCalled();
        expect(card._render).not.toHaveBeenCalled();
        // The browser took a touch over to scroll it.
        row.listeners.pointerdown({ clientX: 200, clientY: 20 });
        row.listeners.pointercancel();
        tapOn(card);
        expect(card._hidden.has(ALEX)).toBe(false);
        expect(card._step).not.toHaveBeenCalled();
      });

      it('but a tap still switches the calendar', () => {
        const card = newCard();
        const row = fakeRow();
        card._keepSwitches(row);
        row.listeners.pointerdown({ clientX: 200, clientY: 20 });
        row.listeners.pointermove({ clientX: 203, clientY: 21 });
        tapOn(card);
        expect(card._hidden.has(ALEX)).toBe(true);
        // The keyboard has no pointer at all.
        tapOn(card);
        expect(card._hidden.has(ALEX)).toBe(false);
        expect(card._step).not.toHaveBeenCalled();
      });
    });
  });

  describe('add buttons', () => {
    it('are where they were on a dashboard', () => {
      expect(addButtons({ layout: 'off', canAdd: true })).toEqual({ actions: true, panel: true, fab: false });
      expect(addButtons({ layout: 'wide', canAdd: true })).toEqual({ actions: false, panel: true, fab: false });
      expect(addButtons({ layout: 'narrow', canAdd: true })).toEqual({ actions: false, panel: true, fab: true });
      expect(addButtons({ layout: 'narrow', canAdd: false })).toEqual({ actions: false, panel: false, fab: false });
    });

    it('are all gone on a page, which has its own', () => {
      for (const page of [WIDE, NARROW]) {
        for (const layout of ['off', 'wide', 'narrow']) {
          expect(addButtons({ layout, canAdd: true, page })).toEqual({ actions: false, panel: false, fab: false });
        }
      }
    });

    it('leaves "Add event" out of the panel and the chosen day', () => {
      const ctx = { ...EN, now: at('2027-01-12T08:30:00Z'), today: '2027-01-12', types: TYPES, hass: HASS, views: VIEWS };
      const model = {
        layout: 'wide',
        period: viewPeriod('week', '2027-01-12', { firstWeekday: 1 }),
        view: 'week',
        next: null,
        calendars: [],
        canAdd: addButtons({ layout: 'wide', canAdd: true, page: WIDE }).panel,
        firstWeekday: 1,
      };
      const adds = (node) => walk(node).filter((n) => n.attributes['data-action'] === 'add');
      expect(adds(renderPanel(fakeDocument(), model, ctx))).toHaveLength(0);
      expect(adds(renderPanel(fakeDocument(), { ...model, canAdd: true }, ctx))).toHaveLength(1);
      const group = chosenDayGroup([], '2027-01-12', '2027-01-12');
      expect(adds(renderDayPanel(fakeDocument(), { group, canAdd: model.canAdd }, ctx))).toHaveLength(0);
    });
  });

  describe('openNew and openEvent', () => {
    const flush = async () => {
      for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    };
    // A card without a DOM: drawing, the quick view and the opened view are recorded.
    const pageCard = ({ control = true, events = () => [] } = {}) => {
      let open;
      const gate = new Promise((resolve) => {
        open = resolve;
      });
      const card = new CunningPlanCard();
      card._render = vi.fn();
      card._openQuick = vi.fn();
      card._openDetails = vi.fn();
      card.setConfig({ entities: [ALEX] });
      card.page = { narrow: false };
      card.hass = {
        config: { time_zone: TZ },
        locale: { language: 'en', time_zone: 'server' },
        states: {},
        callWS: () => gate.then(() => ({ types: TYPES, calendars: { [ALEX]: { control } } })),
        callApi: () => gate.then(() => events(card)),
      };
      return {
        card,
        release: async () => {
          open();
          await flush();
        },
      };
    };
    const raw = (day, extra = {}) => ({
      summary: 'Sleep',
      start: { dateTime: `${day}T10:00:00Z` },
      end: { dateTime: `${day}T11:00:00Z` },
      event_type: 'sleep',
      progress: 'planned',
      fields: {},
      uid: 'sleep-1',
      ...extra,
    });

    it('keeps the page as set, and says whether the user may add events', async () => {
      const { card, release } = pageCard();
      expect(card.page).toEqual({ narrow: false });
      expect(card.canAdd).toBe(false);
      await release();
      expect(card.canAdd).toBe(true);
      card.page = null;
      expect(card.page).toBeNull();
      const readOnly = pageCard({ control: false });
      await readOnly.release();
      expect(readOnly.card.canAdd).toBe(false);
    });

    it('tells the page when it is covered or may add, and a dashboard never (#111)', async () => {
      const { card, release } = pageCard();
      await release();
      const sent = [];
      card.dispatchEvent = (ev) => sent.push(ev.type);
      card._tellPage();
      expect(sent).toEqual([PAGE_CHANGED_EVENT]);
      expect(PAGE_CHANGED_EVENT).toBe('cunning-plan-page-changed');
      // Nothing changed: nothing sent.
      card._tellPage();
      expect(sent).toHaveLength(1);
      card._opened = { index: 0 };
      expect(card.covering).toBe(true);
      card._tellPage();
      expect(sent).toHaveLength(2);
      card._opened = null;
      card._quick = {};
      card._tellPage();
      expect(sent).toHaveLength(2);
      card._quick = null;
      card.page = null;
      card._tellPage();
      expect(sent).toHaveLength(2);
    });

    it('openNew waits until the events are loaded', async () => {
      const { card, release } = pageCard();
      const done = card.openNew();
      await flush();
      expect(card._openQuick).not.toHaveBeenCalled();
      await release();
      await done;
      expect(card._openQuick).toHaveBeenCalledTimes(1);
      // Once loaded it opens at once.
      await card.openNew();
      expect(card._openQuick).toHaveBeenCalledTimes(2);
    });

    it('openEvent shows the day and opens the event once it is loaded', async () => {
      const { card, release } = pageCard({ events: (c) => [raw(addDays(c._today(), 3))] });
      const day = addDays(card._today(), 3);
      const done = card.openEvent({ entity: ALEX, uid: 'sleep-1', recurrenceId: null, day });
      expect(card._anchor).toBe(day);
      await flush();
      expect(card._openDetails).not.toHaveBeenCalled();
      await release();
      await done;
      expect(card._openDetails).toHaveBeenCalledWith(0);
      expect(card._events[0].uid).toBe('sleep-1');
    });

    it('openEvent after loading opens the right occurrence of a series', async () => {
      const { card, release } = pageCard({
        events: (c) => {
          const today = c._today();
          return [
            raw(today, { recurrence_id: `${today.replaceAll('-', '')}T100000`, rrule: 'FREQ=DAILY' }),
            raw(addDays(today, 1), { recurrence_id: `${addDays(today, 1).replaceAll('-', '')}T100000`, rrule: 'FREQ=DAILY' }),
          ];
        },
      });
      await release();
      const tomorrow = addDays(card._today(), 1);
      await card.openEvent({
        entity: ALEX,
        uid: 'sleep-1',
        recurrenceId: `${tomorrow.replaceAll('-', '')}T100000`,
        day: tomorrow,
      });
      expect(card._anchor).toBe(tomorrow);
      expect(card._openDetails).toHaveBeenCalledWith(1);
    });

    it('openEvent shows only the day for an event that is gone', async () => {
      const { card, release } = pageCard({ events: () => [] });
      const day = addDays(card._today(), 2);
      const done = card.openEvent({ entity: ALEX, uid: 'gone', day });
      await release();
      await done;
      expect(card._anchor).toBe(day);
      expect(card._openDetails).not.toHaveBeenCalled();
    });

    it('openEvent chooses the day in the month', async () => {
      const { card, release } = pageCard({ events: () => [] });
      card._view = 'month';
      await release();
      const day = addDays(card._today(), 1);
      await card.openEvent({ entity: ALEX, uid: 'gone', day });
      expect(card._view).toBe('month');
      expect(card._chosen).toBe(day);
    });
  });
});

describe('calendars a page cannot load (issue #111)', () => {
  const SAM = 'calendar.sam';
  const MINUTE = 60000;
  const ctx = { lang: 'en', locale: 'en', timeZone: TZ, hour12: false, now: new Date('2027-01-12T10:00:00Z') };
  const names = { [ALEX]: { name: 'Alex' }, [SAM]: { name: 'Sam' } };
  const flush = async () => {
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const texts = (node) => node.children.map((child) => child.textContent);

  it('says nothing about a short outage while the events are still shown', () => {
    const failed = new Map([[ALEX, 1000]]);
    const loaded = new Map([[ALEX, 500]]);
    expect(pageLoadErrors(failed, loaded, 1000 + MINUTE - 1)).toBeNull();
    expect(pageLoadErrors(failed, loaded, 1000 + MINUTE)).toEqual({ entities: [ALEX], asOf: 500 });
    // Nothing to show: said at once.
    expect(pageLoadErrors(failed, new Map(), 1000)).toEqual({ entities: [ALEX], asOf: null });
  });

  it('is one line however many there are, in English and German', () => {
    const at = { ...ctx, calendars: names };
    const line = renderLoadErrors(fakeDocument(), { entities: [ALEX, SAM], asOf: null }, at);
    expect(texts(line)).toEqual(['Could not load 2 calendars: Alex, Sam']);
    expect(line.attributes.title).toBe('Could not load 2 calendars: Alex, Sam');
    const asOf = +new Date('2027-01-12T09:30:00Z');
    const one = renderLoadErrors(fakeDocument(), { entities: [ALEX], asOf }, { ...at, lang: 'de', locale: 'de' });
    expect(texts(one)[0]).toBe('Alex konnte nicht geladen werden.');
    expect(texts(one)[1]).toMatch(/^Stand \d\d:30$/);
    const yesterday = renderLoadErrors(fakeDocument(), { entities: [ALEX], asOf: asOf - 24 * 60 * MINUTE }, at);
    expect(texts(yesterday)[1]).toMatch(/^As of Mon/);
    expect(STYLES).toMatch(/\.load-errors \{[^}]*white-space: nowrap;/);
    expect(STYLES).toMatch(/\.load-errors-text \{[^}]*text-overflow: ellipsis;/);
  });

  describe('in the card', () => {
    const event = (entity) => ({
      summary: `Event of ${entity}`,
      uid: entity,
      start: { dateTime: '2027-01-12T10:00:00Z' },
      end: { dateTime: '2027-01-12T11:00:00Z' },
    });
    const setup = async ({ page = { narrow: false } } = {}) => {
      const server = { down: new Set(), early: false };
      const card = new CunningPlanCard();
      card._render = vi.fn();
      card.page = page;
      card.setConfig({ entities: [ALEX, SAM], default_view: 'week' });
      card.hass = {
        config: { time_zone: TZ },
        locale: { language: 'en', time_zone: 'server' },
        states: {},
        callWS: async () =>
          server.early
            ? { types: {}, calendars: {} }
            : { types: TYPES, calendars: { [ALEX]: { control: true } }, entry_id: 'one', settings: { can_edit: true } },
        callApi: async (method, path) => {
          const entity = [ALEX, SAM].find((id) => path.includes(id));
          if (server.down.has(entity)) throw new Error('down');
          return [event(entity)];
        },
      };
      await flush();
      return { card, server };
    };
    const shown = (card) => card._events.map((e) => e.entity);

    it('keeps the events of a calendar that fails, also several times', async () => {
      const { card, server } = await setup();
      server.down.add(ALEX);
      await card._load();
      await card._load();
      expect(shown(card)).toEqual([ALEX, SAM]);
      expect(card._events.map((e) => e.index)).toEqual([0, 1]);
      expect(pageLoadErrors(card._failed, card._loadedAt)).toBeNull();
      // Another period has nothing to keep.
      card._navigate('week', '2026-06-01');
      await flush();
      expect(shown(card)).toEqual([SAM]);
      expect(pageLoadErrors(card._failed, card._loadedAt)).toEqual({ entities: [ALEX], asOf: null });
      server.down.clear();
      await card._load();
      expect(card._failed.size).toBe(0);
    });

    it('asks again with each tick as long as one fails', async () => {
      const { card, server } = await setup();
      card._load = vi.fn();
      card._tick();
      expect(card._load).not.toHaveBeenCalled();
      card._failed.set(ALEX, Date.now());
      card._tick();
      expect(card._load).toHaveBeenCalledTimes(1);
      expect(server.down.size).toBe(0);
    });

    it('keeps types, calendars and the rights to add and to create a type while the integration reloads', async () => {
      const { card, server } = await setup();
      server.early = true;
      await card._load();
      expect(card._types).toBe(TYPES);
      expect(card.canAdd).toBe(true);
      expect(card._quickContext().canEdit).toBe(true);
      expect(card._notReady).toBe(true);
      server.early = false;
      await card._load();
      expect(card._notReady).toBe(false);
    });

    it('keeps the other events when a calendar leaves or comes back', async () => {
      const { card } = await setup();
      card._load = vi.fn();
      card._scrolled = true;
      card.setConfig({ entities: [SAM], default_view: 'week' });
      expect(shown(card)).toEqual([SAM]);
      expect(card._events[0].index).toBe(0);
      expect(card._scrolled).toBe(true);
      expect(card._loadedAt.has(ALEX)).toBe(false);
      expect(card._load).toHaveBeenCalledTimes(1);
    });

    it('leaves a card on a dashboard as it was', async () => {
      const { card, server } = await setup({ page: null });
      server.down.add(ALEX);
      server.early = true;
      await card._load();
      expect(shown(card)).toEqual([SAM]);
      expect(card._errors).toEqual([ALEX]);
      expect(card.canAdd).toBe(false);
      card.setConfig({ entities: [SAM] });
      expect(card._events).toBeNull();
    });
  });
});

describe('what a page remembers on the device (issue #108)', () => {
  const memory = (initial = null) => {
    const data = new Map(initial === null ? [] : [[PAGE_STORAGE_KEY, initial]]);
    return {
      getItem: vi.fn((key) => data.get(key) ?? null),
      setItem: vi.fn((key, value) => data.set(key, value)),
    };
  };
  const BOB = 'calendar.bob';
  const stored = (storage) => JSON.parse(storage.setItem.mock.calls.at(-1)[1]);
  const click = (id) => ({
    target: { closest: (sel) => (sel === '[data-calendar]' ? { getAttribute: () => id } : null) },
  });

  it('writes and reads back the view and the switched-off calendars', () => {
    const storage = memory();
    expect(writePageState({ view: 'week', hidden: new Set([ALEX]) }, [ALEX, BOB], storage)).toBe(true);
    expect(stored(storage)).toEqual({ v: 1, view: 'week', hidden: [ALEX] });
    expect(readPageState(storage)).toEqual({ view: 'week', hidden: [ALEX] });
    expect(pageHiddenCalendars(storage)).toEqual(new Set([ALEX]));
  });

  it('ignores broken JSON, another version and an unknown view', () => {
    const empty = { view: null, hidden: [] };
    expect(readPageState(memory())).toEqual(empty);
    expect(readPageState(memory('{oops'))).toEqual(empty);
    expect(readPageState(memory('"week"'))).toEqual(empty);
    expect(readPageState(memory(JSON.stringify({ v: 2, view: 'week', hidden: [ALEX] })))).toEqual(empty);
    expect(readPageState(memory(JSON.stringify({ v: 1, view: 'year', hidden: [ALEX, 7] })))).toEqual({
      view: null,
      hidden: [ALEX],
    });
    expect(readPageState(memory(JSON.stringify({ v: 1, view: 'list', hidden: 'x' })))).toEqual({
      view: 'list',
      hidden: [],
    });
  });

  it('ignores a storage that throws, or none', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readPageState(broken)).toEqual({ view: null, hidden: [] });
    expect(writePageState({ view: 'day', hidden: new Set() }, [ALEX], broken)).toBe(false);
    expect(readPageState(null)).toEqual({ view: null, hidden: [] });
    expect(writePageState({ view: 'day', hidden: new Set() }, [ALEX], null)).toBe(false);
    expect(pageHiddenCalendars(broken)).toEqual(new Set());
  });

  it('remembers a switched-off calendar the page leaves out only for now', () => {
    const hass = { states: { [BOB]: { state: 'unavailable' } }, entities: { 'calendar.archive': {} } };
    const hidden = new Set([BOB, 'calendar.archive', 'calendar.deleted']);
    expect(rememberedCalendars([ALEX], hidden, hass)).toEqual([ALEX, BOB, 'calendar.archive']);
  });

  it('drops a calendar that no longer exists the next time it stores', () => {
    const storage = memory();
    writePageState({ view: 'month', hidden: new Set([ALEX, BOB]) }, [ALEX], storage);
    expect(stored(storage).hidden).toEqual([ALEX]);
  });

  describe('in the card', () => {
    const setup = (storage) => {
      vi.stubGlobal('localStorage', storage);
      const card = new CunningPlanCard();
      card._render = vi.fn();
      card._load = vi.fn();
      return card;
    };

    it('a page takes the stored view and calendars, set before or after the config', () => {
      const json = JSON.stringify({ v: 1, view: 'week', hidden: [BOB] });
      try {
        const late = setup(memory(json));
        late.setConfig({ entities: [ALEX, BOB] });
        late.page = { narrow: false };
        expect(late._view).toBe('week');
        expect(late._hidden).toEqual(new Set([BOB]));
        const early = setup(memory(json));
        early.page = { narrow: false };
        early.setConfig({ entities: [ALEX, BOB] });
        expect(early._view).toBe('week');
        expect(early._hidden).toEqual(new Set([BOB]));
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('a page stores a change of view and of switched-off calendars', () => {
      const storage = memory();
      try {
        const card = setup(storage);
        card.setConfig({ entities: [ALEX, BOB] });
        card.page = { narrow: false };
        card._navigate('month', null);
        expect(stored(storage)).toEqual({ v: 1, view: 'month', hidden: [] });
        card._panelClick(click(ALEX));
        expect(stored(storage)).toEqual({ v: 1, view: 'month', hidden: [ALEX] });
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('a card in a dashboard neither reads nor writes the storage', () => {
      const storage = memory(JSON.stringify({ v: 1, view: 'week', hidden: [BOB] }));
      try {
        const card = setup(storage);
        card.setConfig({ entities: [ALEX, BOB] });
        card._navigate('month', null);
        card._panelClick(click(ALEX));
        expect(storage.getItem).not.toHaveBeenCalled();
        expect(storage.setItem).not.toHaveBeenCalled();
        expect(card._view).toBe('month');
        expect(card._hidden).toEqual(new Set([ALEX]));
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });
});

// --- Foreign calendars: calendar/event/subscribe (issue #126) ---------------

/** A connection of home-assistant-js-websocket as far as the card uses it. */
function fakeConnection({ refuse = () => false } = {}) {
  const listeners = {};
  const subs = [];
  return {
    subs,
    live: () => subs.filter((sub) => !sub.ended && !sub.refused),
    addEventListener(type, fn) {
      (listeners[type] ??= new Set()).add(fn);
    },
    removeEventListener(type, fn) {
      listeners[type]?.delete(fn);
    },
    fire(type) {
      for (const fn of [...(listeners[type] ?? [])]) fn();
    },
    subscribeMessage(callback, message, options) {
      const sub = { callback, message, options, ended: false, refused: refuse(message) };
      subs.push(sub);
      if (sub.refused) return Promise.reject(new Error('unknown_command'));
      return Promise.resolve(() => {
        sub.ended = true;
        return Promise.resolve();
      });
    },
  };
}

describe('CalendarWatch', () => {
  const GOOGLE = 'calendar.google';
  const WEEK = { start: new Date('2027-01-10T23:00:00Z'), end: new Date('2027-01-17T23:00:00Z') };
  const list = (...titles) => ({ events: titles.map((summary) => ({ summary, start: '2027-01-12', end: '2027-01-13' })) });
  const flush = async () => {
    for (let i = 0; i < 3; i += 1) await Promise.resolve();
  };

  it('subscribes to foreign calendars only, never to ours or to one that is gone', () => {
    const hass = {
      states: {
        [ALEX]: { state: 'off', attributes: { revision: 4 } },
        [SAM]: { state: 'off', attributes: {} },
        [GOOGLE]: { state: 'on', attributes: { message: 'Dentist' } },
      },
    };
    // SAM is ours by the server's list, also while its state has no revision.
    expect(watchedCalendars([ALEX, SAM, GOOGLE, 'calendar.gone'], hass, { [SAM]: {} })).toEqual([GOOGLE]);
    expect(watchWanted([GOOGLE], [WEEK, null])).toEqual([
      { entity: GOOGLE, start: '2027-01-10T23:00:00.000Z', end: '2027-01-17T23:00:00.000Z' },
    ]);
  });

  it('reloads once for several changed lists, and not for the same list, null or the first one', async () => {
    vi.useFakeTimers();
    try {
      const connection = fakeConnection();
      const onChange = vi.fn();
      const watch = new CalendarWatch(onChange);
      watch.sync(connection, watchWanted([GOOGLE, SAM], [WEEK]));
      await flush();
      const [google, sam] = connection.subs;
      expect(google.message).toEqual({
        type: WATCH_MESSAGE,
        entity_id: GOOGLE,
        start: '2027-01-10T23:00:00.000Z',
        end: '2027-01-17T23:00:00.000Z',
      });
      // The connection must not make it again by itself after a lost connection.
      expect(google.options).toEqual({ resubscribe: false });
      google.callback(list('Dentist'));
      sam.callback(list());
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS * 2);
      expect(onChange).not.toHaveBeenCalled();
      // Once a minute the same list, and a calendar that could not be read.
      google.callback(list('Dentist'));
      google.callback({ events: null });
      google.callback(list('Dentist'));
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS * 2);
      expect(onChange).not.toHaveBeenCalled();
      // Several changes at once: one reload, not before WATCH_RELOAD_MS.
      google.callback(list('Dentist', 'Haircut'));
      sam.callback(list('Piano'));
      google.callback(list('Haircut'));
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS - 1);
      expect(onChange).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(onChange).toHaveBeenCalledTimes(1);
      // The list it changed to is now the one to compare with.
      google.callback(list('Haircut'));
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS * 2);
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends what is no longer wanted and never subscribes twice', async () => {
    const connection = fakeConnection();
    const watch = new CalendarWatch(vi.fn());
    const wanted = watchWanted([GOOGLE, SAM], [WEEK]);
    watch.sync(connection, wanted);
    watch.sync(connection, wanted);
    await flush();
    watch.sync(connection, wanted);
    expect(connection.subs).toHaveLength(2);
    watch.sync(connection, watchWanted([GOOGLE], [WEEK]));
    await flush();
    expect(connection.live().map((sub) => sub.message.entity_id)).toEqual([GOOGLE]);
    // Ended before the answer came: ended as soon as it comes.
    const next = { start: WEEK.end, end: new Date('2027-01-24T23:00:00Z') };
    watch.sync(connection, watchWanted([GOOGLE], [next]));
    watch.drop();
    await flush();
    expect(connection.live()).toEqual([]);
    expect(watch.keys).toEqual([]);
  });

  it('does not try a failed subscription again for the same period, and stays quiet', async () => {
    const connection = fakeConnection({ refuse: () => true });
    const onChange = vi.fn();
    const watch = new CalendarWatch(onChange);
    watch.sync(connection, watchWanted([GOOGLE], [WEEK]));
    await flush();
    watch.sync(connection, watchWanted([GOOGLE], [WEEK]));
    expect(connection.subs).toHaveLength(1);
    // Without subscribeMessage (older frontend) there is nothing to do.
    const plain = new CalendarWatch(onChange);
    plain.sync({}, watchWanted([GOOGLE], [WEEK]));
    plain.sync(undefined, watchWanted([GOOGLE], [WEEK]));
    expect(plain.keys).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  describe('in the card', () => {
    const NOW = new Date('2027-01-12T10:00:00Z');
    const setup = async ({ refuse } = {}) => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      const connection = fakeConnection({ refuse });
      const callApi = vi.fn(async () => []);
      const card = new CunningPlanCard();
      card._render = vi.fn();
      card.isConnected = true;
      card.setConfig({ entities: [ALEX, GOOGLE, 'calendar.gone'], default_view: 'week' });
      card.hass = {
        config: { time_zone: TZ },
        locale: { language: 'en', time_zone: 'server' },
        connection,
        states: {
          [ALEX]: { state: 'off', attributes: { revision: 1 } },
          [GOOGLE]: { state: 'off', last_updated: 't1', attributes: {} },
        },
        callWS: async () => ({ types: TYPES, calendars: { [ALEX]: { control: true } } }),
        callApi,
      };
      await vi.advanceTimersByTimeAsync(0);
      return { card, connection, callApi };
    };
    const periods = (connection) =>
      connection.live().map(({ message }) => `${message.entity_id} ${message.start} ${message.end}`);

    afterEach(() => {
      vi.useRealTimers();
    });

    it('subscribes to the shown period and the next event’s days of a foreign calendar', async () => {
      const { card, connection } = await setup();
      expect(periods(connection)).toEqual([
        `${GOOGLE} ${card._window.start.toISOString()} ${card._window.end.toISOString()}`,
        // Whole days from today, for the next event; the same all day long.
        `${GOOGLE} 2027-01-11T23:00:00.000Z 2027-01-19T23:00:00.000Z`,
      ]);
      card.disconnectedCallback();
    });

    it('reloads on a changed list, follows the period and the switched-off calendars', async () => {
      const { card, connection, callApi } = await setup();
      const [week, ahead] = connection.live();
      week.callback({ events: [] });
      const load = vi.spyOn(card, '_load');
      week.callback({ events: [] });
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS);
      expect(load).not.toHaveBeenCalled();
      week.callback({ events: [{ summary: 'Dentist' }] });
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS);
      expect(load).toHaveBeenCalledTimes(1);
      // The reload reads the events with GET, and keeps the subscriptions.
      expect(callApi.mock.calls.some(([, path]) => path.startsWith(`calendars/${GOOGLE}?`))).toBe(true);
      expect(connection.subs).toHaveLength(2);
      // Another period: the old one ends, the next event's days stay.
      card._navigate('week', '2027-02-01');
      await vi.advanceTimersByTimeAsync(0);
      expect(week.ended).toBe(true);
      expect(ahead.ended).toBe(false);
      expect(connection.live()).toHaveLength(2);
      // Switched off: none; on again: subscribed again.
      card._hidden.add(GOOGLE);
      card._syncWatch();
      await vi.advanceTimersByTimeAsync(0);
      expect(connection.live()).toEqual([]);
      card._hidden.delete(GOOGLE);
      card._syncWatch();
      await vi.advanceTimersByTimeAsync(0);
      expect(connection.live()).toHaveLength(2);
      // A removed card ends them all.
      card.disconnectedCallback();
      await vi.advanceTimersByTimeAsync(0);
      expect(connection.live()).toEqual([]);
    });

    it('makes them again after a lost connection, once', async () => {
      const { card, connection } = await setup();
      const before = connection.subs.length;
      const [old] = connection.live();
      connection.fire('disconnected');
      expect(card._watch.keys).toEqual([]);
      // What the old one still says is ignored.
      const load = vi.spyOn(card, '_load');
      old.callback({ events: [] });
      old.callback({ events: [{ summary: 'Dentist' }] });
      await vi.advanceTimersByTimeAsync(WATCH_RELOAD_MS);
      expect(load).not.toHaveBeenCalled();
      connection.fire('ready');
      await vi.advanceTimersByTimeAsync(0);
      expect(connection.subs.length - before).toBe(2);
      expect(card._watch.keys).toHaveLength(2);
      card.disconnectedCallback();
    });

    it('works as before when subscribing fails', async () => {
      const { card, connection } = await setup({ refuse: () => true });
      expect(connection.subs).toHaveLength(2);
      expect(card._events).toEqual([]);
      expect(card._errors).toEqual([]);
      await card._load();
      expect(connection.subs).toHaveLength(2);
      card.disconnectedCallback();
    });
  });
});

describe('foreign calendars: delete (#128)', () => {
  const FOREIGN = { [GOOGLE]: { name: 'Family', control: true } };
  const hassWith = (features) => ({
    ...PEOPLE_HASS,
    states: {
      ...PEOPLE_HASS.states,
      [GOOGLE]: { state: 'off', attributes: { friendly_name: 'Family', supported_features: features } },
    },
  });
  const ctxOf = (extra = {}) => ({
    ...EN,
    now: at('2027-01-12T08:30:00Z'),
    today: '2027-01-12',
    types: TYPES,
    hass: hassWith(3),
    calendars: OURS,
    foreign: FOREIGN,
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
    views: [...VIEWS],
    ...extra,
  });
  const plain = { event_type: undefined, progress: undefined };
  const dance = (raw = {}) =>
    on(GOOGLE, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Dance class', ...plain, ...raw });
  const alexDance = () => on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Dance class' });
  const opened = (events, extra = {}) => {
    const all = indexAll(events);
    const block = mergeEvents(all, LOOKS).find((b) => b.members.includes(all[0]));
    const ctx = ctxOf({ all, ...extra });
    return { all, block, ctx, details: eventDetails(block, ctx) };
  };

  it('offers Delete by the right and the support of the entity', () => {
    const [event] = indexAll([dance()]);
    expect(foreignDeletable(event, ctxOf())).toBe(true);
    expect(foreignDeletable(event, ctxOf({ hass: hassWith(1) }))).toBe(false);
    expect(foreignDeletable(event, ctxOf({ hass: hassWith(undefined) }))).toBe(false);
    expect(foreignDeletable(event, ctxOf({ foreign: { [GOOGLE]: { control: false } } }))).toBe(false);
    expect(foreignDeletable({ ...event, uid: undefined }, ctxOf())).toBe(false);
    expect(opened([dance()]).details.actions).toEqual({ buttons: ['delete'], menu: [] });
    expect(opened([dance()], { hass: hassWith(1) }).details.actions).toEqual({ buttons: [], menu: [] });
    expect(opened([dance()], { foreign: {} }).details.actions.buttons).toEqual([]);
  });

  it('asks first and names the calendar, for one event and for a series', () => {
    const { block, ctx } = opened([dance()]);
    const targets = deleteTargets(block, ctx);
    const picked = new Set([GOOGLE]);
    expect(deletePrompt(block, targets, picked, false, ctx).text).toBe('Delete "Dance class" from calendar "Family"?');
    expect(deletePrompt(block, targets, picked, true, ctx).text).toBe(
      'Delete "Dance class" from calendar "Family"? This event repeats. Delete which ones?',
    );
  });

  it('sends calendar/event/delete with uid, recurrence_id as it came, and the range', () => {
    const [event] = indexAll([dance({ uid: 'g-9' })]);
    Object.assign(event, { uid: 'g-9', recurrenceId: '20270112T140000Z' });
    const foreign = new Set([GOOGLE]);
    const sent = (scope) => actionCalls('delete', [event], { scope, foreign }).map(callMessage);
    const base = { type: FOREIGN_DELETE, entity_id: GOOGLE, uid: 'g-9' };
    expect(FOREIGN_DELETE).toBe('calendar/event/delete');
    expect(sent('this')).toEqual([{ ...base, recurrence_id: '20270112T140000Z' }]);
    expect(sent('future')).toEqual([{ ...base, recurrence_id: '20270112T140000Z', recurrence_range: 'THISANDFUTURE' }]);
    expect(sent('all')).toEqual([base]);
    // Ours still goes through the integration's action.
    expect(actionCalls('delete', [event], { scope: 'all' })[0].service).toBe('delete_event');
  });

  it('lists the calendars of a merged event; a foreign row deletes only its own', () => {
    const { block, ctx, details } = opened([alexDance(), dance()]);
    const targets = deleteTargets(block, ctx);
    expect(targets.map((m) => m.entity)).toEqual([ALEX, GOOGLE]);
    expect(details.everyoneDelete).toBe(true);
    const prompt = deletePrompt(block, targets, new Set([ALEX]), false, ctx);
    expect(prompt.text).toBe('Delete "Dance class" from:');
    expect(prompt.choices).toEqual([
      { entity: ALEX, name: 'Alex', on: true },
      { entity: GOOGLE, name: 'Family', on: false },
    ]);
    const both = deletePrompt(block, targets, new Set([ALEX, GOOGLE]), false, ctx);
    expect(both.choices.map((c) => c.on)).toEqual([true, true]);
    expect(details.rows.find((r) => r.entity === GOOGLE).actions).toEqual(['delete']);
  });

  it('says that the linked event of ours stays and is marked as skipped', () => {
    const { all, block, ctx } = opened([dance({ uid: 'g-1' }), alexDance()]);
    Object.assign(all[0], { uid: 'g-1' });
    Object.assign(all[1], { source: { calendar: GOOGLE, uid: 'g-1', recurrence_id: null } });
    const targets = deleteTargets(block, ctx).filter((m) => m.entity === GOOGLE);
    expect(deletePrompt(block, targets, new Set([GOOGLE]), false, ctx).note).toBe(
      'The linked event of Alex stays and is marked as skipped.',
    );
    // Deleting ours with it says nothing.
    const both = deleteTargets(block, ctx);
    expect(deletePrompt(block, both, new Set([ALEX, GOOGLE]), false, ctx).note).toBe('');
  });

  it('shows the message of a refusal, and its own text for unknown_error', () => {
    const call = { entity: GOOGLE, service: FOREIGN_DELETE, data: { uid: 'g-1' } };
    const ctx = ctxOf();
    expect(failureText([{ call, error: { code: 'failed', message: 'Event not found' } }], 1, ctx)).toBe('Event not found');
    expect(failureText([{ call, error: { code: 'unknown_error', message: 'Unknown error' } }], 1, ctx)).toBe(
      'The calendar did not delete the event',
    );
    expect(callErrorText({ service: 'delete_event' }, { code: 'unknown_error', message: 'Unknown error' }, 'en')).toBe(
      'Unknown error',
    );
    expect(failureText([{ call, error: { code: 'unknown_error' } }], 2, ctx)).toBe(
      'Not changed in Family: The calendar did not delete the event',
    );
  });
});

describe('foreign calendars: change (#129)', () => {
  const FOREIGN = { [GOOGLE]: { name: 'Family', control: true } };
  const hassWith = (features, platform = 'google') => ({
    ...PEOPLE_HASS,
    entities: { [GOOGLE]: { platform } },
    states: {
      ...PEOPLE_HASS.states,
      [GOOGLE]: { state: 'off', attributes: { friendly_name: 'Family', supported_features: features } },
    },
  });
  const ctxOf = (extra = {}) => ({
    ...EN,
    now: at('2027-01-12T08:30:00Z'),
    today: '2027-01-12',
    types: TYPES,
    hass: hassWith(7, 'local_calendar'),
    calendars: OURS,
    foreign: FOREIGN,
    looks: LOOKS,
    showCalendar: true,
    colorBy: 'calendar',
    views: [...VIEWS],
    ...extra,
  });
  const plain = { event_type: undefined, progress: undefined };
  const dance = (raw = {}) =>
    on(GOOGLE, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Dance class', location: 'Hall', ...plain, ...raw });
  const alexDance = () => on(ALEX, '2027-01-12T15:00', '2027-01-12T16:00', { summary: 'Dance class' });
  const opened = (events, extra = {}) => {
    const all = indexAll(events);
    const block = mergeEvents(all, LOOKS).find((b) => b.members.includes(all[0]));
    const ctx = ctxOf({ all, ...extra });
    return { all, block, ctx, details: eventDetails(block, ctx) };
  };

  it('offers Edit by the right and the support of the entity', () => {
    const [event] = indexAll([dance()]);
    expect(foreignChangeable(event, ctxOf())).toBe(true);
    // Google: create and delete, no change.
    expect(foreignChangeable(event, ctxOf({ hass: hassWith(3) }))).toBe(false);
    // CalDAV: create only.
    expect(foreignChangeable(event, ctxOf({ hass: hassWith(1, 'caldav') }))).toBe(false);
    expect(foreignChangeable(event, ctxOf({ hass: hassWith(undefined) }))).toBe(false);
    expect(foreignChangeable(event, ctxOf({ foreign: { [GOOGLE]: { control: false } } }))).toBe(false);
    expect(foreignChangeable({ ...event, uid: undefined }, ctxOf())).toBe(false);
    expect(opened([dance()]).details.actions).toEqual({ buttons: ['edit', 'delete'], menu: [] });
    expect(opened([dance()], { hass: hassWith(6) }).details.actions).toEqual({ buttons: ['edit', 'delete'], menu: [] });
    expect(opened([dance()], { hass: hassWith(4) }).details.actions).toEqual({ buttons: ['edit'], menu: [] });
    expect(detailActions([], ctxOf().now, TYPES, true, false)).toEqual({ buttons: ['delete'], menu: [] });
  });

  it('says what the calendar can do instead, with the name of the platform', () => {
    const [event] = indexAll([dance()]);
    expect(foreignLimit(event, ctxOf({ hass: hassWith(3) }))).toBe('Google events can only be created and deleted here');
    expect(foreignLimit(event, ctxOf({ hass: hassWith(1, 'caldav') }))).toBe('Caldav events can only be created here');
    expect(foreignLimit(event, ctxOf({ hass: hassWith(2, 'local_calendar') }))).toBe(
      'Local calendar events can only be deleted here',
    );
    expect(foreignLimit(event, ctxOf({ hass: { ...hassWith(3), entities: {} } }))).toBe(
      'Calendar events can only be created and deleted here',
    );
    // Nothing to say: it can be changed, nothing is allowed, or the user has no right.
    expect(foreignLimit(event, ctxOf())).toBe('');
    expect(foreignLimit(event, ctxOf({ hass: hassWith(0) }))).toBe('');
    expect(foreignLimit(event, ctxOf({ hass: hassWith(3), foreign: { [GOOGLE]: { control: false } } }))).toBe('');
    const { details } = opened([dance()], { hass: hassWith(3) });
    expect(details.foreignNote).toBe('Google events can only be created and deleted here');
    expect(details.actions.buttons).toEqual(['delete']);
    const box = renderDetails(fakeDocument(), { ...details, menuOpen: false }, ctxOf());
    expect(walk(box).some((n) => n.className === 'details-foreign-note' && n.textContent === details.foreignNote)).toBe(true);
    expect(opened([dance()]).details.foreignNote).toBe('');
  });

  it('in a merged event Edit for everyone is ours; the foreign row edits its own', () => {
    const { block, ctx, details } = opened([alexDance(), dance()]);
    expect(details.actions.buttons[0]).toBe('edit');
    expect(eventTargets(block, ctx).map((m) => m.entity)).toEqual([ALEX]);
    expect(foreignEditTarget(block, ctx)).toBe(null);
    expect(details.rows.find((r) => r.entity === GOOGLE).actions).toEqual(['edit', 'delete']);
    const google = opened([alexDance(), dance()], { hass: hassWith(3) });
    expect(google.details.rows.find((r) => r.entity === GOOGLE).actions).toEqual(['delete']);
    expect(google.details.rows.find((r) => r.entity === GOOGLE).note).toBe(
      'Google events can only be created and deleted here',
    );
    expect(google.details.rows.find((r) => r.entity === ALEX).note).toBe('');
  });

  it('has only what the calendar knows in the form', () => {
    const [event] = indexAll([dance()]);
    const ctx = { ...ctxOf(), timeZone: TZ };
    const form = foreignFormFromEvent(event, ctx);
    expect(form).toMatchObject({ summary: 'Dance class', location: 'Hall', all_day: false, repeat: 'never', type: undefined });
    const names = (f) => formSchema(f, ctx, { foreign: true }).map((item) => item.name);
    expect(names(form)).toEqual(['summary', 'all_day', 'start', 'end', 'repeat', 'location', 'description']);
    expect(names({ ...form, all_day: true })).toEqual([
      'summary',
      'all_day',
      'start_date',
      'end_date',
      'repeat',
      'location',
      'description',
    ]);
    expect(formLabel({ name: 'location' }, ctx, form)).toBe('Place');
    // Ours has no place in its form.
    expect(formSchema({ ...form, calendar: ALEX, type: 'swim' }, ctx, {}).map((i) => i.name)).not.toContain('location');
  });

  it('sends the whole event with calendar/event/update for a single event', () => {
    const [event] = indexAll([dance({ uid: 'g-1' })]);
    Object.assign(event, { uid: 'g-1' });
    const ctx = { ...ctxOf(), timeZone: TZ };
    const form = { ...foreignFormFromEvent(event, ctx), summary: 'Dance', start: '2027-01-12 15:30:00' };
    expect(FOREIGN_UPDATE).toBe('calendar/event/update');
    const [call] = foreignUpdateCalls([event], form, ctx);
    expect(callMessage(call)).toEqual({
      type: 'calendar/event/update',
      entity_id: GOOGLE,
      uid: 'g-1',
      event: {
        dtstart: '2027-01-12T15:30:00+01:00',
        dtend: '2027-01-12T16:00:00+01:00',
        summary: 'Dance',
        location: 'Hall',
      },
    });
  });

  it('saves only when something changed, place included', () => {
    const [event] = indexAll([dance()]);
    const ctx = { ...ctxOf(), timeZone: TZ };
    const initial = foreignFormFromEvent(event, ctx);
    expect(foreignChanges(initial, { ...initial }, event, ctx).changed).toBe(false);
    expect(foreignChanges(initial, { ...initial, location: 'Gym' }, event, ctx).changed).toBe(true);
    expect(foreignChanges(initial, { ...initial, summary: 'x' }, event, ctx).changed).toBe(true);
    const later = foreignChanges(initial, { ...initial, end: '2027-01-12 17:00:00' }, event, ctx);
    expect(later).toMatchObject({ changed: true, timesChanged: true });
  });

  describe('a series', () => {
    const series = () => {
      const [event] = indexAll([dance({ rrule: 'FREQ=WEEKLY;BYDAY=TU' })]);
      return Object.assign(event, { uid: 'g-2', recurrenceId: '20270112T140000Z' });
    };
    const ctx = { ...ctxOf(), timeZone: TZ };

    it('offers this one and the following, never all (that would move the series start)', () => {
      const event = series();
      const initial = foreignFormFromEvent(event, ctx);
      expect(initial.repeat).toBe('weekly');
      const plainChange = foreignChanges(initial, { ...initial, summary: 'x' }, event, ctx);
      expect(foreignScopeChoices(event, plainChange)).toEqual(['this', 'future']);
      const moved = foreignChanges(initial, { ...initial, end: '2027-01-12 17:00:00' }, event, ctx);
      expect(foreignScopeChoices(event, moved)).toEqual(['this', 'future']);
    });

    it('sends recurrence_id and the range; one occurrence carries no repetition', () => {
      const event = series();
      const form = { ...foreignFormFromEvent(event, ctx), summary: 'Dance' };
      const sent = (scope) => foreignUpdateCalls([event], form, ctx, scope).map(callMessage)[0];
      const base = { type: 'calendar/event/update', entity_id: GOOGLE, uid: 'g-2', recurrence_id: '20270112T140000Z' };
      expect(sent('this')).toMatchObject(base);
      expect(sent('this').recurrence_range).toBeUndefined();
      expect(sent('this').event.rrule).toBeUndefined();
      expect(sent('future')).toMatchObject({ ...base, recurrence_range: 'THISANDFUTURE' });
      expect(sent('future').event.rrule).toBe('FREQ=WEEKLY;BYDAY=TU');
      const all = sent('all');
      expect(all.recurrence_id).toBeUndefined();
      expect(all.uid).toBe('g-2');
      expect(all.event.rrule).toBe('FREQ=WEEKLY;BYDAY=TU');
    });

    const foreignSeries = (rrule) => {
      const [event] = indexAll([dance({ rrule })]);
      return Object.assign(event, { uid: 'g-3', recurrenceId: '20270112T140000Z' });
    };

    it('keeps a repetition the form cannot show as it is', () => {
      // 12 January 2027 is the second Tuesday.
      for (const rrule of [
        'FREQ=MONTHLY;BYMONTHDAY=-1',
        'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2',
        'FREQ=YEARLY;BYMONTH=1',
        'FREQ=WEEKLY;BYDAY=TU;WKST=SU',
        // In UTC, but not the end of a day in Zurich.
        'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270226T230000Z',
        'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270226T215959Z',
        'FREQ=MONTHLY;BYDAY=3TU',
      ]) {
        const event = foreignSeries(rrule);
        const form = foreignFormFromEvent(event, ctx);
        expect(form.repeat, rrule).toBe('custom');
        expect(formSchema(form, ctx, { foreign: true }).map((i) => i.name)).not.toContain('repeat');
        const renamed = { ...form, summary: 'Dance' };
        expect(foreignUpdateEvent(renamed, event, ctx, 'future').rrule).toBe(rrule);
        expect(foreignUpdateEvent(renamed, event, ctx, 'this').rrule).toBeUndefined();
      }
    });

    it('sends the stored rule when the repetition was not touched, and a new one when it was', () => {
      // Google writes BYMONTHDAY; the form shows it as monthly on the date.
      const stored = 'FREQ=MONTHLY;COUNT=5;BYMONTHDAY=12';
      const event = foreignSeries(stored);
      const form = foreignFormFromEvent(event, ctx);
      expect(form).toMatchObject({ repeat: 'monthly', monthly: 'date', ends: 'count', count: 5 });
      expect(foreignUpdateEvent({ ...form, summary: 'Dance' }, event, ctx, 'future').rrule).toBe(stored);
      const later = { ...form, end: '2027-01-12 17:00:00' };
      expect(foreignUpdateEvent(later, event, ctx, 'future').rrule).toBe(stored);
      const every2 = { ...form, interval: 2 };
      // A new repetition ends on the day of the 5th from here (issue #237): 12 September.
      expect(foreignUpdateEvent(every2, event, ctx, 'future').rrule).toBe('FREQ=MONTHLY;INTERVAL=2;UNTIL=20270912T215959Z');
      const change = foreignChanges(form, every2, event, ctx);
      expect(foreignScopeChoices(event, change)).toEqual(['future']);
      expect(countNote(change, every2, ctx)).toBe('The 5 times count from this event on.');
      // A new start day takes the rule along: the second Wednesday.
      const nth = foreignSeries('FREQ=MONTHLY;BYDAY=2TU');
      const nthForm = foreignFormFromEvent(nth, ctx);
      const moved = applyFormChange(nthForm, { ...nthForm, start: '2027-01-13 15:00:00', end: '2027-01-13 16:00:00' }, ctx);
      expect(foreignUpdateEvent(moved, nth, ctx, 'future').rrule).toBe('FREQ=MONTHLY;BYDAY=2WE');
      expect(foreignUpdateEvent(moved, nth, ctx, 'this').rrule).toBeUndefined();
      expect(foreignScopeChoices(nth, foreignChanges(nthForm, moved, nth, ctx))).toEqual(['this', 'future']);
    });

    it('reads a last day in UTC as the card writes it, in Zurich, Los Angeles and Auckland', () => {
      const form = { all_day: false, start: '2027-01-12 15:00:00', end: '2027-01-12 16:00:00', summary: 'Dance', repeat: 'weekly', weekdays: ['TU'], ends: 'until' };
      // Days around each zone's clock changes of 2027, and an ordinary one.
      const days = ['2027-03-13', '2027-03-14', '2027-03-27', '2027-03-28', '2027-04-03', '2027-04-04', '2027-09-25', '2027-09-26', '2027-10-30', '2027-10-31', '2027-11-06', '2027-11-07', '2027-06-15'];
      for (const timeZone of ['Europe/Zurich', 'America/Los_Angeles', 'Pacific/Auckland']) {
        for (const until of days) {
          const rrule = foreignEvent({ ...form, until }, { timeZone }).rrule;
          expect(rrule, `${timeZone} ${until}`).toMatch(/;UNTIL=\d{8}T\d{6}Z$/);
          expect(parseRrule(rrule, { day: '2027-01-12', timeZone }), `${timeZone} ${until}`).toMatchObject({
            repeat: 'weekly',
            ends: 'until',
            until,
          });
        }
      }
      // Zurich on 28 March 2027 ends at 23:59:59+02:00, on 27 March at +01:00.
      expect(parseRrule('FREQ=DAILY;UNTIL=20270328T215959Z', { timeZone: TZ }).until).toBe('2027-03-28');
      expect(parseRrule('FREQ=DAILY;UNTIL=20270327T225959Z', { timeZone: TZ }).until).toBe('2027-03-27');
      expect(parseRrule('FREQ=DAILY;UNTIL=20270328T225959Z', { timeZone: TZ }).repeat).toBe('custom');
      // Another time of day stays custom; without a zone (all day) too.
      expect(parseRrule('FREQ=DAILY;UNTIL=20270131T120000Z', { timeZone: TZ }).repeat).toBe('custom');
      expect(parseRrule('FREQ=DAILY;UNTIL=20270226T225959Z').repeat).toBe('custom');
    });

    it('shows and edits the last day of a foreign series; saving something else sends the stored rule', () => {
      const stored = 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270226T225959Z';
      const event = foreignSeries(stored);
      const form = foreignFormFromEvent(event, ctx);
      expect(form).toMatchObject({ repeat: 'weekly', ends: 'until', until: '2027-02-26' });
      expect(repeatText(event, ctx)).not.toBe(stored);
      expect(repeatText(event, ctx)).toContain('until');
      expect(foreignUpdateEvent({ ...form, summary: 'Dance' }, event, ctx, 'future').rrule).toBe(stored);
      const later = { ...form, until: '2027-03-30' };
      expect(foreignUpdateEvent(later, event, ctx, 'future').rrule).toBe('FREQ=WEEKLY;BYDAY=TU;UNTIL=20270330T215959Z');
      // An all-day series keeps a UTC last day as it is.
      expect(eventRule({ ...event, allDay: true, startDay: '2027-01-12' }, ctx).repeat).toBe('custom');
    });

    it('offers no repetition for an occurrence that comes without a rule', () => {
      const event = foreignSeries(undefined);
      expect(repeatChoices(event, ctx)).toEqual([]);
    });
  });

  it('puts a button in the note of a linked event when the leader can be changed', () => {
    const { all, ctx } = opened([dance(), alexDance()]);
    Object.assign(all[0], { uid: 'g-1' });
    const follower = Object.assign(all[1], { source: { calendar: GOOGLE, uid: 'g-1', recurrence_id: null } });
    const leader = sourceLeader(follower, ctx);
    expect(leader.entity).toBe(GOOGLE);
    expect(fixedTimesNote(follower, ctx)).toContain('The times come from');
    // Google cannot be changed: no button, the note stays.
    expect(sourceLeader(follower, { ...ctx, hass: hassWith(3) })).toBe(null);
    expect(sourceLeader({ ...follower, source: null }, ctx)).toBe(null);
    expect(sourceLeader(follower, { ...ctx, all: [] })).toBe(null);
  });
});

// --- The expression of the daily routine (issue #178) ----------------------

describe('Groundhog Day', () => {
  const group = (day, isToday) => ({
    day,
    isToday,
    events: ['07:00', '08:00'].map((time) => ({
      summary: 'Wake',
      type: 'wake',
      start: new Date(`${day}T${time}:00+01:00`),
      end: new Date(`${day}T${time}:30+01:00`),
    })),
  });
  const quips = (day, isToday, extra) => {
    const ctx = {
      lang: 'en',
      locale: 'en',
      timeZone: 'Europe/Zurich',
      today: '2027-01-12',
      now: new Date('2027-01-12T06:00:00+01:00'),
      types: { wake: { name: 'Wake', daily_routine: true } },
      looks: {},
      ...extra,
    };
    const button = renderRoutine(
      fakeDocument(),
      group(day, isToday).day,
      routineSummary(group(day, isToday).events, ctx),
      false,
      ctx,
    );
    const found = [];
    const walk = (node) => {
      if (node.className === 'quip') found.push(node.textContent);
      (node.children ?? []).forEach(walk);
    };
    walk(button);
    return found;
  };

  it('stands only behind the line of today, and only where the page asks', () => {
    expect(quips('2027-01-12', true, { quips: true })).toEqual(['\u00b7 Groundhog Day']);
    expect(quips('2027-01-12', true, { quips: true, lang: 'de' })).toEqual(['\u00b7 Und täglich grüsst das Murmeltier']);
    expect(quips('2027-01-13', false, { quips: true })).toEqual([]);
    // A card on a dashboard never gets `quips`.
    expect(quips('2027-01-12', true, {})).toEqual([]);
  });
});

describe('saving a merged event with a series among its targets (#234)', () => {
  const RID = '20270112T090000';
  const single = (uid = 'a', entity = ALEX) => ({
    ...event({ uid, summary: 'Football', description: 'Front lawn' }),
    entity,
  });
  const occurrence = () => ({
    ...event({ uid: 's', recurrence_id: RID, rrule: 'FREQ=DAILY', summary: 'Football', description: 'Front lawn' }),
    entity: SAM,
  });
  // A card without a DOM, its dialog opened on `targets[0]` for everyone.
  const editing = (targets, change) => {
    const card = new CunningPlanCard();
    card._renderDialog = vi.fn();
    card._closeDialog = vi.fn();
    card._callTargets = vi.fn();
    card._editContext = () => EDIT;
    const initial = formFromEvent(targets[0], EDIT);
    card._edit = { event: targets[0], targets, initial, form: { ...initial, ...change }, picked: new Set() };
    return card;
  };
  const sent = (card) => card._callTargets.mock.calls.at(-1)[0];
  const moved = { start: '2027-01-12 09:30:00', end: '2027-01-12 10:30:00' };

  it('picks the occurrence of a series, else the opened event', () => {
    expect(scopeEvent(single(), [single(), occurrence()]).uid).toBe('s');
    expect(scopeEvent(single(), [single()]).uid).toBe('a');
    expect(scopeEvent(single()).uid).toBe('a');
  });

  it('asks the scope when only the second target repeats, and "only this one" names the occurrence', () => {
    const card = editing([single(), occurrence()], { description: 'Back lawn' });
    card._save();
    expect(card._edit.mode).toBe('scope');
    expect(card._edit.pending.scopes).toEqual(['this', 'future', 'all']);
    expect(card._callTargets).not.toHaveBeenCalled();
    card._applyScope('this');
    expect(sent(card)).toEqual([
      { entity: ALEX, service: 'update_event', data: { uid: 'a', description: 'Back lawn' } },
      { entity: SAM, service: 'update_event', data: { uid: 's', recurrence_id: RID, description: 'Back lawn' } },
    ]);
  });

  it('offers no "all" for new times, and no series call goes out without its occurrence', () => {
    for (const scope of ['this', 'future']) {
      const card = editing([single(), occurrence()], moved);
      card._save();
      expect(card._edit.pending.scopes).toEqual(['this', 'future']);
      card._applyScope(scope);
      const series = sent(card).find((call) => call.entity === SAM);
      expect(series.data).toMatchObject({ uid: 's', recurrence_id: RID, start_date_time: moved.start });
    }
  });

  it('still asks with the series first, and saves merged single events without a question', () => {
    const first = editing([occurrence(), single()], { description: 'Back lawn' });
    first._save();
    expect(first._edit.pending.scopes).toEqual(['this', 'future', 'all']);
    first._applyScope('future');
    expect(sent(first)[0].data).toEqual({
      uid: 's',
      recurrence_id: RID,
      recurrence_range: 'THISANDFUTURE',
      description: 'Back lawn',
    });
    const singles = editing([single(), single('b', SAM)], { description: 'Back lawn' });
    singles._save();
    expect(singles._edit.mode).toBeUndefined();
    expect(sent(singles)).toEqual([
      { entity: ALEX, service: 'update_event', data: { uid: 'a', description: 'Back lawn' } },
      { entity: SAM, service: 'update_event', data: { uid: 'b', description: 'Back lawn' } },
    ]);
  });
});
