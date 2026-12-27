// Typed Calendar card. Shipped inside the integration and loaded on every
// dashboard by __init__.py (frontend.add_extra_js_url), so there is nothing
// to add under Settings -> Dashboards -> Resources.
//
// Plain ES module, no build step: what is committed is what the browser
// runs. Pure helpers are exported so vitest can test them in Node, where
// HTMLElement and customElements do not exist.
//
// Reading side of ADR-0006: events come from core's GET /api/calendars,
// types and calendars from the websocket command typed_calendar/config.

export const CARD_VERSION = '0.0.1';
export const CARD_TAG = 'typed-calendar-card';
export const EDITOR_TAG = 'typed-calendar-card-editor';
const DOMAIN = 'typed_calendar';

// The one place for defaults: the card and the editor both read them.
export const CARD_DEFAULTS = Object.freeze({ days_back: 1, days_ahead: 7 });

// The plan is shown next to a done event once it differs by this much
// (issue #10).
export const PLAN_DIFFERENCE_MS = 5 * 60 * 1000;

const MINUTE_MS = 60 * 1000;

export const TEXTS = {
  en: {
    planned: 'Planned',
    running: 'Running',
    overrun: 'Running past its end',
    done: 'Done',
    skipped: 'Skipped',
    skipped_reason: 'Skipped: {reason}',
    not_recorded: 'Not recorded',
    planned_range: 'planned {range}',
    all_day: 'All day',
    today: 'Today',
    nothing: 'Nothing planned',
    no_entities: 'Choose one or more typed calendars in the card editor.',
    load_error: 'Could not load {entity}.',
    loading: 'Loading…',
    editor_entities: 'Calendars',
    editor_title: 'Title',
    editor_days_back: 'Days back',
    editor_days_ahead: 'Days ahead',
    editor_types: 'Only these event types',
  },
  de: {
    planned: 'Geplant',
    running: 'Läuft',
    overrun: 'Läuft über das Ende hinaus',
    done: 'Erledigt',
    skipped: 'Ausgelassen',
    skipped_reason: 'Ausgelassen: {reason}',
    not_recorded: 'Nicht erfasst',
    planned_range: 'geplant {range}',
    all_day: 'Ganztägig',
    today: 'Heute',
    nothing: 'Nichts geplant',
    no_entities: 'Wähle im Karteneditor einen oder mehrere Typed Calendars.',
    load_error: '{entity} konnte nicht geladen werden.',
    loading: 'Lädt…',
    editor_entities: 'Kalender',
    editor_title: 'Titel',
    editor_days_back: 'Tage zurück',
    editor_days_ahead: 'Tage voraus',
    editor_types: 'Nur diese Ereignistypen',
  },
};

const PROGRESS_ICONS = {
  planned: 'mdi:calendar-clock',
  running: 'mdi:play-circle-outline',
  overrun: 'mdi:timer-alert-outline',
  done: 'mdi:check-circle-outline',
  skipped: 'mdi:cancel',
  not_recorded: 'mdi:help-circle-outline',
};

// --- Language and locale -------------------------------------------------

/** The user's Home Assistant language, e.g. "de-CH". */
export function hassLanguage(hass) {
  return hass?.locale?.language || hass?.language || 'en';
}

/** The language of the card's own texts: German or English. */
export function textLanguage(hass) {
  return hassLanguage(hass).toLowerCase().startsWith('de') ? 'de' : 'en';
}

export function t(lang, key, vars = {}) {
  const text = TEXTS[lang]?.[key] ?? TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/**
 * Locale, time zone and 12/24 h setting from the user's profile.
 * `time_zone: "server"` shows the times of the Home Assistant server, which
 * is where the calendar's floating local times live.
 */
export function displayContext(hass) {
  const locale = hass?.locale ?? {};
  let timeZone;
  if (locale.time_zone === 'server' && hass?.config?.time_zone) timeZone = hass.config.time_zone;
  let hour12;
  if (locale.time_format === '12') hour12 = true;
  else if (locale.time_format === '24') hour12 = false;
  return { lang: textLanguage(hass), locale: safeLocale(hassLanguage(hass)), timeZone, hour12 };
}

function safeLocale(language) {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([language]).length ? language : 'en';
  } catch {
    return 'en';
  }
}

// --- Days and time zones -------------------------------------------------

const partsFormatters = new Map();

function zonedParts(date, timeZone) {
  const id = timeZone ?? '';
  let format = partsFormatters.get(id);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsFormatters.set(id, format);
  }
  const parts = {};
  for (const { type, value } of format.formatToParts(date)) parts[type] = value;
  return parts;
}

/** The calendar day of an instant in a time zone, as "YYYY-MM-DD". */
export function dayKey(date, timeZone) {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDays(day, days) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function offsetMs(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant a calendar day starts in a time zone (DST-safe). */
export function startOfDay(day, timeZone) {
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let instant = guess - offsetMs(new Date(guess), timeZone);
  instant = guess - offsetMs(new Date(instant), timeZone);
  return new Date(instant);
}

/** The days the card shows and the instants it asks the calendar for. */
export function timeWindow(now, timeZone, daysBack, daysAhead) {
  const today = dayKey(now, timeZone);
  const firstDay = addDays(today, -daysBack);
  const lastDay = addDays(today, daysAhead);
  return {
    today,
    firstDay,
    lastDay,
    start: startOfDay(firstDay, timeZone),
    end: startOfDay(addDays(lastDay, 1), timeZone),
  };
}

// --- Events --------------------------------------------------------------

/** Read `{dateTime}`, `{date}` or an ISO string. All-day values keep their day. */
export function parseTime(value, timeZone) {
  if (value == null) return null;
  let text = value;
  if (typeof value === 'object') text = value.dateTime ?? value.date;
  if (typeof text !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return { date: startOfDay(text, timeZone), allDay: true, day: text };
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : { date, allDay: false };
}

/** An event of GET /api/calendars in the shape the card works with. */
export function normalizeEvent(raw, entity, timeZone) {
  const start = parseTime(raw.start, timeZone);
  const end = parseTime(raw.end, timeZone) ?? start;
  if (!start) return null;
  const allDay = start.allDay;
  const startDay = allDay ? start.day : dayKey(start.date, timeZone);
  // An all-day end is exclusive; an end on or before the start means one day.
  let endDay = allDay ? (end.day ?? addDays(startDay, 1)) : dayKey(end.date, timeZone);
  if (allDay && endDay <= startDay) endDay = addDays(startDay, 1);
  return {
    entity,
    uid: raw.uid ?? null,
    recurrenceId: raw.recurrence_id ?? null,
    summary: raw.summary ?? '',
    allDay,
    start: start.date,
    end: end.date,
    startDay,
    endDay,
    type: raw.event_type ?? null,
    fields: raw.fields && typeof raw.fields === 'object' ? raw.fields : {},
    progress: raw.progress ?? null,
    reason: raw.reason ?? null,
    plannedStart: parseTime(raw.planned_start, timeZone)?.date ?? null,
    plannedEnd: parseTime(raw.planned_end, timeZone)?.date ?? null,
  };
}

/**
 * What the card says about an event's progress, or null for an untyped one.
 * `not_recorded`: planned, over, and its type does not count it as done.
 * `overrun`: still running after its end.
 */
export function progressState(event, now, typeDef) {
  const over = event.end <= now;
  switch (event.progress) {
    case 'skipped':
      return 'skipped';
    case 'done':
      return 'done';
    case 'running':
      return over ? 'overrun' : 'running';
    case 'planned':
      if (!over) return 'planned';
      return typeDef?.auto_done ? 'done' : 'not_recorded';
    default:
      return null;
  }
}

/** True when the stored plan is 5 minutes or more away from what happened. */
export function planDiffers(event) {
  const pairs = [
    [event.start, event.plannedStart],
    [event.end, event.plannedEnd],
  ];
  return pairs.some(
    ([actual, planned]) => planned && Math.abs(actual - planned) >= PLAN_DIFFERENCE_MS,
  );
}

/**
 * Events grouped by the day they start, clamped to the first shown day.
 * An all-day event appears on every day it covers. Today is always there.
 */
export function groupByDay(events, { firstDay, lastDay, today }) {
  const days = new Map();
  const add = (day, event) => {
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(event);
  };
  for (const event of events) {
    if (event.allDay) {
      let day = event.startDay < firstDay ? firstDay : event.startDay;
      for (; day < event.endDay && day <= lastDay; day = addDays(day, 1)) add(day, event);
    } else {
      const day = event.startDay < firstDay ? firstDay : event.startDay;
      if (day <= lastDay) add(day, event);
    }
  }
  if (today >= firstDay && today <= lastDay && !days.has(today)) days.set(today, []);
  return [...days.keys()].sort().map((day) => ({
    day,
    isToday: day === today,
    events: days.get(day).sort(compareEvents),
  }));
}

function compareEvents(a, b) {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return a.start - b.start || a.end - b.end || a.summary.localeCompare(b.summary);
}

/** Name, icon and color of an event's type; an unknown type shows its key. */
export function typeInfo(event, types) {
  if (!event.type) return { name: '', icon: 'mdi:calendar', color: null, def: null };
  const def = types?.[event.type];
  if (!def) return { name: event.type, icon: 'mdi:calendar-question', color: null, def: null };
  return { name: def.name || event.type, icon: def.icon || 'mdi:calendar', color: def.color || null, def };
}

/** The event's fields as label and text, persons and areas by their names. */
export function fieldEntries(event, typeDef, hass) {
  const defs = typeDef?.fields ?? [];
  const keys = [
    ...defs.map((f) => f.key).filter((key) => key in event.fields),
    ...Object.keys(event.fields).filter((key) => !defs.some((f) => f.key === key)),
  ];
  const entries = [];
  for (const key of keys) {
    const def = defs.find((f) => f.key === key);
    const value = fieldText(event.fields[key], def?.kind, hass);
    if (value === '') continue;
    entries.push({ key, label: def?.name || key, value });
  }
  return entries;
}

function fieldText(value, kind, hass) {
  if (value == null) return '';
  if (Array.isArray(value)) {
    return value.map((item) => fieldText(item, kind, hass)).filter(Boolean).join(', ');
  }
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  if (kind === 'person') return hass?.states?.[text]?.attributes?.friendly_name || text;
  if (kind === 'area') return hass?.areas?.[text]?.name || text;
  return text;
}

function timeFormat(ctx, options) {
  // hour12: false can print midnight as "24:00" in some locales; h23 cannot.
  let cycle = {};
  if (ctx.hour12 === true) cycle = { hour12: true };
  else if (ctx.hour12 === false) cycle = { hourCycle: 'h23' };
  return new Intl.DateTimeFormat(ctx.locale, { timeZone: ctx.timeZone, ...cycle, ...options });
}

/** "21:25 – 06:50", with the date at the end for events of a day or more. */
export function formatRange(start, end, ctx) {
  const time = timeFormat(ctx, { hour: '2-digit', minute: '2-digit' });
  let endText = time.format(end);
  if (end - start >= 24 * 60 * MINUTE_MS) {
    endText = timeFormat(ctx, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(end);
  }
  return `${time.format(start)} – ${endText}`;
}

/** The time line of an event: all day, or its range with the plan if it moved. */
export function eventTimeText(event, state, ctx) {
  if (event.allDay) return t(ctx.lang, 'all_day');
  const range = formatRange(event.start, event.end, ctx);
  if (state !== 'done' || !planDiffers(event)) return range;
  const planned = formatRange(event.plannedStart ?? event.start, event.plannedEnd ?? event.end, ctx);
  return `${range} (${t(ctx.lang, 'planned_range', { range: planned })})`;
}

export function dayTitle(day, isToday, ctx) {
  const [y, m, d] = day.split('-').map(Number);
  const text = new Intl.DateTimeFormat(ctx.locale, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return isToday ? `${t(ctx.lang, 'today')} · ${text}` : text;
}

/** Everything one row shows, as plain data. */
export function eventView(event, ctx) {
  const type = typeInfo(event, ctx.types);
  const state = progressState(event, ctx.now, type.def);
  let stateText = state ? t(ctx.lang, state) : '';
  if (state === 'skipped' && event.reason) {
    stateText = t(ctx.lang, 'skipped_reason', { reason: event.reason });
  }
  const fields = fieldEntries(event, type.def, ctx.hass);
  if (ctx.showCalendar) {
    const name = ctx.hass?.states?.[event.entity]?.attributes?.friendly_name || event.entity;
    fields.unshift({ key: '', label: '', value: name });
  }
  return {
    time: eventTimeText(event, state, ctx),
    title: event.summary || type.name,
    typeName: type.name,
    icon: type.icon,
    color: type.color,
    state,
    stateText,
    stateIcon: state ? PROGRESS_ICONS[state] : null,
    fields,
    ended: event.end <= ctx.now,
  };
}

// --- DOM -----------------------------------------------------------------
// The builders take the document as an argument so tests can pass a fake.
// Every piece of user text goes through textContent, never innerHTML.

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function renderEvent(doc, view) {
  const row = el(doc, 'div', 'event');
  if (view.state) row.setAttribute('data-progress', view.state);

  const icon = el(doc, 'ha-icon', 'type-icon');
  icon.setAttribute('icon', view.icon);
  if (view.color) icon.style.color = view.color;
  if (view.typeName) icon.setAttribute('title', view.typeName);
  row.appendChild(icon);

  const main = el(doc, 'div', 'main');
  const head = el(doc, 'div', 'head');
  head.appendChild(el(doc, 'span', 'time', view.time));
  if (view.state) {
    const state = el(doc, 'span', 'state');
    const stateIcon = el(doc, 'ha-icon', 'state-icon');
    stateIcon.setAttribute('icon', view.stateIcon);
    state.appendChild(stateIcon);
    state.appendChild(el(doc, 'span', '', view.stateText));
    head.appendChild(state);
  }
  main.appendChild(head);
  main.appendChild(el(doc, 'div', 'title', view.title));
  if (view.fields.length) {
    const fields = el(doc, 'div', 'fields');
    for (const field of view.fields) {
      const item = el(doc, 'span', 'field');
      if (field.label) item.appendChild(el(doc, 'span', 'label', `${field.label}: `));
      item.appendChild(el(doc, 'span', 'value', field.value));
      fields.appendChild(item);
    }
    main.appendChild(fields);
  }
  row.appendChild(main);
  return row;
}

/** The day sections. The row closest to now carries `data-now`. */
export function renderDays(doc, groups, ctx) {
  const sections = [];
  for (const group of groups) {
    const section = el(doc, 'section', group.isToday ? 'day today' : 'day');
    const header = el(doc, 'div', 'day-title', dayTitle(group.day, group.isToday, ctx));
    section.appendChild(header);
    let nowMarked = false;
    for (const event of group.events) {
      const row = renderEvent(doc, eventView(event, ctx));
      if (group.isToday && !nowMarked && event.end > ctx.now) {
        row.setAttribute('data-now', '');
        nowMarked = true;
      }
      section.appendChild(row);
    }
    if (!group.events.length) section.appendChild(el(doc, 'div', 'empty', t(ctx.lang, 'nothing')));
    if (group.isToday && !nowMarked) header.setAttribute('data-now', '');
    sections.push(section);
  }
  return sections;
}

// --- Config --------------------------------------------------------------

function isDayCount(value) {
  return Number.isInteger(value) && value >= 0;
}

/** Check a card config and fill in the defaults. */
export function normalizeConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('typed-calendar-card: the config must be a mapping');
  }
  let entities = config.entities ?? (config.entity ? [config.entity] : []);
  if (typeof entities === 'string') entities = [entities];
  if (!Array.isArray(entities) || entities.some((e) => typeof e !== 'string' || !e)) {
    throw new Error('typed-calendar-card: "entities" must be a list of calendar entity ids');
  }
  const merged = { ...CARD_DEFAULTS, ...config };
  for (const key of Object.keys(CARD_DEFAULTS)) {
    if (!isDayCount(merged[key])) {
      throw new Error(`typed-calendar-card: "${key}" must be a whole number of days, 0 or more`);
    }
  }
  const types = config.types ?? [];
  if (!Array.isArray(types) || types.some((key) => typeof key !== 'string')) {
    throw new Error('typed-calendar-card: "types" must be a list of event type keys');
  }
  return {
    entities,
    title: typeof config.title === 'string' ? config.title : '',
    days_back: merged.days_back,
    days_ahead: merged.days_ahead,
    types,
  };
}

/** The card picker's config: the first typed calendar, if there is one. */
export function stubConfig(hass) {
  const entities = Object.keys(hass?.entities ?? {})
    .filter((id) => id.startsWith('calendar.') && hass.entities[id]?.platform === DOMAIN)
    .sort()
    .slice(0, 1);
  return { entities, ...CARD_DEFAULTS };
}

/** What the editor's form shows: the config with the defaults filled in. */
export function editorData(config) {
  return { ...CARD_DEFAULTS, ...config };
}

export function editorSchema(typeOptions = []) {
  return [
    {
      name: 'entities',
      required: true,
      selector: { entity: { multiple: true, filter: { domain: 'calendar', integration: DOMAIN } } },
    },
    { name: 'title', selector: { text: {} } },
    {
      type: 'grid',
      name: '',
      schema: [
        { name: 'days_back', selector: { number: { min: 0, mode: 'box' } } },
        { name: 'days_ahead', selector: { number: { min: 0, mode: 'box' } } },
      ],
    },
    { name: 'types', selector: { select: { multiple: true, mode: 'dropdown', options: typeOptions } } },
  ];
}

/** Every field name of an ha-form schema, grids included. */
export function schemaNames(schema) {
  return schema.flatMap((item) => (item.schema ? schemaNames(item.schema) : [item.name]));
}

/** The editor's type choices; keys already chosen stay even if unknown. */
export function typeOptions(types, chosen = []) {
  const options = Object.values(types ?? {}).map((type) => ({ value: type.key, label: type.name }));
  for (const key of chosen) {
    if (!options.some((o) => o.value === key)) options.push({ value: key, label: key });
  }
  return options;
}

/** Reload only when a shown calendar changed, not on every state change. */
export function shouldReload(previous, next, entities) {
  if (!previous) return true;
  return entities.some((entity) => {
    const before = previous.states?.[entity];
    const after = next.states?.[entity];
    if (!before || !after) return before !== after;
    return before.attributes?.revision !== after.attributes?.revision;
  });
}

// --- Elements ------------------------------------------------------------

const STYLES = `
  ha-card { overflow: hidden; }
  .card-content { padding: 0 16px 8px; }
  ha-card:not([header]) .card-content { padding-top: 8px; }
  .timeline { max-height: 480px; overflow-y: auto; position: relative; }
  .day-title {
    position: sticky; top: 0; z-index: 1;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    color: var(--secondary-text-color); font-weight: 500;
    padding: 8px 0 4px; border-bottom: 1px solid var(--divider-color);
  }
  .today .day-title { color: var(--primary-color); font-weight: 700; }
  .event { display: flex; gap: 12px; padding: 8px 0; align-items: flex-start; }
  .event + .event { border-top: 1px solid var(--divider-color); }
  .type-icon { flex: none; color: var(--state-icon-color, var(--secondary-text-color)); }
  .main { flex: 1; min-width: 0; }
  .head { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center;
    color: var(--secondary-text-color); font-size: 0.875em; }
  .state { display: inline-flex; align-items: center; gap: 4px; }
  .state-icon { --mdc-icon-size: 16px; }
  .title { color: var(--primary-text-color); overflow-wrap: anywhere; }
  .fields { display: flex; flex-wrap: wrap; gap: 0 12px; font-size: 0.875em;
    color: var(--secondary-text-color); overflow-wrap: anywhere; }
  .label { opacity: 0.8; }
  .empty, .message { color: var(--secondary-text-color); padding: 8px 0; }
  .error { color: var(--error-color); padding: 4px 0; }
  [data-progress="running"] .state { color: var(--primary-color); }
  [data-progress="overrun"] .state { color: var(--warning-color); font-weight: 500; }
  [data-progress="done"] .state { color: var(--success-color); }
  [data-progress="not_recorded"] .state { color: var(--warning-color); }
  [data-progress="skipped"] .title { text-decoration: line-through; color: var(--secondary-text-color); }
`;

const Base = globalThis.HTMLElement ?? class {};

export class TypedCalendarCard extends Base {
  static getStubConfig(hass) {
    return stubConfig(hass);
  }

  static getConfigElement() {
    return document.createElement(EDITOR_TAG);
  }

  setConfig(config) {
    this._config = normalizeConfig(config);
    this._events = null;
    this._errors = [];
    this._scrolled = false;
    this._load();
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    this._watchConnection();
    if (!this._config) return;
    if (shouldReload(previous, hass, this._config.entities)) this._load();
    else if (textLanguage(previous) !== textLanguage(hass)) this._render();
  }

  connectedCallback() {
    this._watchConnection();
    // Once a minute: running events can pass their end, and at midnight
    // today moves, which needs new events.
    this._timer = setInterval(() => this._tick(), MINUTE_MS);
    if (this._stale) this._load();
    this._stale = false;
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._unwatchConnection();
    this._stale = true;
  }

  getCardSize() {
    return 6;
  }

  _tick() {
    if (!this._hass || !this._config) return;
    const { timeZone } = displayContext(this._hass);
    if (this._window && dayKey(new Date(), timeZone) !== this._window.today) {
      this._scrolled = false;
      this._load();
    } else {
      this._render();
    }
  }

  _watchConnection() {
    const connection = this._hass?.connection;
    if (!this.isConnected || connection === this._connection) return;
    this._unwatchConnection();
    if (!connection?.addEventListener) return;
    this._connection = connection;
    this._onReady = () => this._load();
    connection.addEventListener('ready', this._onReady);
  }

  _unwatchConnection() {
    this._connection?.removeEventListener?.('ready', this._onReady);
    this._connection = null;
  }

  async _load() {
    const hass = this._hass;
    const config = this._config;
    if (!hass || !config) return;
    this._render();
    if (!config.entities.length) return;
    const seq = (this._seq = (this._seq ?? 0) + 1);
    const { timeZone } = displayContext(hass);
    const span = timeWindow(new Date(), timeZone, config.days_back, config.days_ahead);
    const query = `start=${encodeURIComponent(span.start.toISOString())}&end=${encodeURIComponent(span.end.toISOString())}`;
    const [types, results] = await Promise.all([
      hass.callWS({ type: `${DOMAIN}/config` }).then(
        (result) => result.types,
        () => this._types ?? {},
      ),
      Promise.all(
        config.entities.map((entity) =>
          hass.callApi('GET', `calendars/${entity}?${query}`).then(
            (events) => ({ entity, events }),
            () => ({ entity, error: true }),
          ),
        ),
      ),
    ]);
    if (seq !== this._seq) return;
    this._types = types;
    this._window = span;
    this._errors = results.filter((r) => r.error).map((r) => r.entity);
    const wanted = new Set(config.types);
    this._events = results
      .flatMap((r) => (r.events ?? []).map((raw) => normalizeEvent(raw, r.entity, timeZone)))
      .filter((event) => event && (!wanted.size || wanted.has(event.type)));
    this._render();
  }

  _render() {
    if (!this._config || !this._hass) return;
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = STYLES;
      this._card = document.createElement('ha-card');
      const content = el(document, 'div', 'card-content');
      this._messages = el(document, 'div', 'messages');
      this._timeline = el(document, 'div', 'timeline');
      content.append(this._messages, this._timeline);
      this._card.appendChild(content);
      this._root.append(style, this._card);
    }
    if (this._config.title) this._card.setAttribute('header', this._config.title);
    else this._card.removeAttribute('header');

    const ctx = {
      ...displayContext(this._hass),
      now: new Date(),
      hass: this._hass,
      types: this._types ?? {},
      showCalendar: this._config.entities.length > 1,
    };
    const messages = [];
    if (!this._config.entities.length) {
      messages.push(el(document, 'div', 'message', t(ctx.lang, 'no_entities')));
    } else if (!this._events) {
      messages.push(el(document, 'div', 'message', t(ctx.lang, 'loading')));
    }
    for (const entity of this._errors ?? []) {
      messages.push(el(document, 'div', 'error', t(ctx.lang, 'load_error', { entity })));
    }
    this._messages.replaceChildren(...messages);
    if (!this._events || !this._window) {
      this._timeline.replaceChildren();
      return;
    }

    const scrollTop = this._timeline.scrollTop;
    this._timeline.replaceChildren(...renderDays(document, groupByDay(this._events, this._window), ctx));
    if (this._scrolled) {
      this._timeline.scrollTop = scrollTop;
      return;
    }
    this._scrolled = true;
    const target = this._timeline.querySelector('[data-now]');
    if (target) {
      requestAnimationFrame(() => {
        const header = target.closest('.day')?.querySelector('.day-title');
        const offset = target === header || !header ? 0 : header.offsetHeight;
        this._timeline.scrollTop = target.offsetTop - this._timeline.offsetTop - offset;
      });
    }
  }
}

export class TypedCalendarCardEditor extends Base {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._types && !this._loadingTypes) {
      this._loadingTypes = true;
      hass
        .callWS({ type: `${DOMAIN}/config` })
        .then((result) => {
          this._types = result.types;
          this._render();
        })
        .catch(() => {});
    }
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        this._config = { ...ev.detail.value };
        this.dispatchEvent(
          new CustomEvent('config-changed', {
            detail: { config: this._config },
            bubbles: true,
            composed: true,
          }),
        );
      });
      this.replaceChildren(this._form);
    }
    const lang = textLanguage(this._hass);
    this._form.hass = this._hass;
    this._form.data = editorData(this._config);
    this._form.schema = editorSchema(typeOptions(this._types, this._config.types));
    this._form.computeLabel = (item) => t(lang, `editor_${item.name}`);
  }
}

// Guarded: the module can be loaded twice (an old Lovelace resource next to
// the bundled URL), and defining a custom element twice throws.
if (globalThis.customElements && !globalThis.customElements.get(CARD_TAG)) {
  globalThis.customElements.define(CARD_TAG, TypedCalendarCard);
  if (!globalThis.customElements.get(EDITOR_TAG)) {
    globalThis.customElements.define(EDITOR_TAG, TypedCalendarCardEditor);
  }
  globalThis.customCards = globalThis.customCards || [];
  globalThis.customCards.push({
    type: CARD_TAG,
    name: 'Typed Calendar',
    description: 'Timeline of typed calendars: plan and actual times, type, icon and fields.',
    preview: true,
  });
  console.info(`%c${CARD_TAG} ${CARD_VERSION}`, 'font-weight: bold');
}
