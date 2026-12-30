// Typed Calendar card. Shipped inside the integration and loaded on every
// dashboard by __init__.py (frontend.add_extra_js_url), so there is nothing
// to add under Settings -> Dashboards -> Resources.
//
// Plain ES module, no build step: what is committed is what the browser
// runs. Pure helpers are exported so vitest can test them in Node, where
// HTMLElement and customElements do not exist.
//
// ADR-0006: events come from core's GET /api/calendars, types and calendars
// from the websocket command typed_calendar/config; changes go through the
// actions of ADR-0004.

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
    add_event: 'Add event',
    new_event: 'New event',
    edit_event: 'Edit event',
    form_calendar: 'Calendar',
    form_type: 'Type',
    form_summary: 'Title (optional)',
    form_all_day: 'All day',
    form_start: 'Start',
    form_end: 'End',
    form_repeat: 'Repeat',
    form_weekdays: 'On these days',
    form_until: 'Repeat until (optional)',
    form_description: 'Description',
    repeat_never: 'Never',
    repeat_daily: 'Daily',
    repeat_weekly: 'Weekly',
    custom_rule: 'Repeats: {rule}. This rule cannot be changed here and is kept.',
    save: 'Save',
    cancel: 'Cancel',
    back: 'Back',
    delete: 'Delete',
    start_now: 'Start now',
    finish_now: 'Finish now',
    skip: 'Skip',
    skip_reason: 'Reason (optional)',
    skip_confirm: 'Skip event',
    confirm_delete: 'Delete this event?',
    scope_save: 'This event repeats. Change which ones?',
    scope_delete: 'This event repeats. Delete which ones?',
    scope_this: 'Only this one',
    scope_future: 'This and future ones',
    scope_all: 'All of them',
    error_time_required: 'Start and end are required.',
    error_end_before_start: 'The end must be after the start.',
    error_weekdays: 'Choose at least one day.',
    error_until: 'The repetition cannot end before the start.',
    error_unknown: 'Home Assistant could not save the change.',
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
    add_event: 'Ereignis hinzufügen',
    new_event: 'Neues Ereignis',
    edit_event: 'Ereignis bearbeiten',
    form_calendar: 'Kalender',
    form_type: 'Typ',
    form_summary: 'Titel (optional)',
    form_all_day: 'Ganztägig',
    form_start: 'Beginn',
    form_end: 'Ende',
    form_repeat: 'Wiederholen',
    form_weekdays: 'An diesen Tagen',
    form_until: 'Wiederholen bis (optional)',
    form_description: 'Beschreibung',
    repeat_never: 'Nie',
    repeat_daily: 'Täglich',
    repeat_weekly: 'Wöchentlich',
    custom_rule: 'Wiederholung: {rule}. Diese Regel kann hier nicht geändert werden und bleibt erhalten.',
    save: 'Speichern',
    cancel: 'Abbrechen',
    back: 'Zurück',
    delete: 'Löschen',
    start_now: 'Jetzt starten',
    finish_now: 'Jetzt beenden',
    skip: 'Auslassen',
    skip_reason: 'Grund (optional)',
    skip_confirm: 'Ereignis auslassen',
    confirm_delete: 'Dieses Ereignis löschen?',
    scope_save: 'Dieses Ereignis wiederholt sich. Welche ändern?',
    scope_delete: 'Dieses Ereignis wiederholt sich. Welche löschen?',
    scope_this: 'Nur dieses',
    scope_future: 'Dieses und die folgenden',
    scope_all: 'Alle',
    error_time_required: 'Beginn und Ende sind nötig.',
    error_end_before_start: 'Das Ende muss nach dem Beginn liegen.',
    error_weekdays: 'Wähle mindestens einen Tag.',
    error_until: 'Die Wiederholung kann nicht vor dem Beginn enden.',
    error_unknown: 'Home Assistant konnte die Änderung nicht speichern.',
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
    description: raw.description ?? '',
    rrule: raw.rrule || null,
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
    editable: Boolean(event.uid) && canControl(ctx.calendars, event.entity),
    index: event.index ?? null,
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
  if (view.editable && view.index != null) {
    row.setAttribute('data-index', String(view.index));
    row.setAttribute('role', 'button');
    row.setAttribute('tabindex', '0');
  }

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

// --- Editing -------------------------------------------------------------
// Writing side of ADR-0006: the dialog's form as plain data, and what each
// button sends to the actions of ADR-0004. Form times are the floating local
// times the calendar stores, i.e. in the Home Assistant server's time zone.

export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
export const SCOPE_THIS = 'this';
export const SCOPE_FUTURE = 'future';
export const SCOPE_ALL = 'all';
const FIELD_PREFIX = 'field_';
const RANGE_THIS_AND_FUTURE = 'THISANDFUTURE';
const HOUR_MS = 60 * MINUTE_MS;
const REPEATING = new Set(['daily', 'weekly']);

/** "YYYY-MM-DD HH:MM:SS" of an instant in a time zone. */
export function localDateTime(date, timeZone) {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/** "YYYY-MM-DD HH:MM:SS" from what a date-time picker gives; null if unreadable. */
export function normalizeDateTime(value) {
  if (typeof value !== 'string') return null;
  const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  return m ? `${m[1]} ${m[2]}:${m[3]}:${m[4] ?? '00'}` : null;
}

function normalizeDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** The weekday code ("MO" … "SU") of a day "YYYY-MM-DD". */
export function weekdayOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
}

/** Weekday choices with the user's short day names, Monday first. */
export function weekdayOptions(locale) {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  // 2027-01-04 is a Monday.
  return WEEKDAYS.map((value, i) => ({ value, label: format.format(new Date(Date.UTC(2027, 0, 4 + i))) }));
}

/**
 * Read a rule the form can show: never, daily, or weekly on some days, each
 * optionally until a day. Anything else is `custom`; it is shown as text and
 * never rewritten. UNTIL is accepted as a date or as the end of a day in
 * floating time, which is what buildRrule writes; another time of day would
 * change which occurrences fall on the last day if it were rewritten.
 */
export function parseRrule(rrule) {
  const custom = { repeat: 'custom', weekdays: [], until: '' };
  if (!rrule) return { repeat: 'never', weekdays: [], until: '' };
  const parts = {};
  for (const part of String(rrule).split(';')) {
    const [key, value, ...rest] = part.split('=');
    if (!key || value === undefined || rest.length || key in parts) return custom;
    parts[key] = value;
  }
  const { FREQ, INTERVAL, BYDAY, UNTIL, ...others } = parts;
  if (Object.keys(others).length || (INTERVAL !== undefined && INTERVAL !== '1')) return custom;
  let until = '';
  if (UNTIL !== undefined) {
    const m = UNTIL.match(/^(\d{4})(\d{2})(\d{2})(T235959)?$/);
    if (!m) return custom;
    until = `${m[1]}-${m[2]}-${m[3]}`;
  }
  if (FREQ === 'DAILY' && BYDAY === undefined) return { repeat: 'daily', weekdays: [], until };
  if (FREQ !== 'WEEKLY' || BYDAY === undefined) return custom;
  const days = BYDAY.split(',');
  if (days.some((day) => !WEEKDAYS.includes(day)) || new Set(days).size !== days.length) return custom;
  return { repeat: 'weekly', weekdays: WEEKDAYS.filter((day) => days.includes(day)), until };
}

/** The rule for the form's repetition; '' for never. UNTIL matches DTSTART's kind. */
export function buildRrule({ repeat, weekdays = [], until = '' }, allDay) {
  if (!REPEATING.has(repeat)) return '';
  let rule = 'FREQ=DAILY';
  if (repeat === 'weekly') rule = `FREQ=WEEKLY;BYDAY=${WEEKDAYS.filter((d) => weekdays.includes(d)).join(',')}`;
  if (until) rule += `;UNTIL=${until.replaceAll('-', '')}${allDay ? '' : 'T235959'}`;
  return rule;
}

/** Keys of the known types a calendar allows; no list means all of them. */
export function calendarTypes(calendarId, ctx) {
  const types = ctx.types ?? {};
  const allowed = ctx.calendars?.[calendarId]?.types;
  return (allowed?.length ? allowed : Object.keys(types)).filter((key) => key in types);
}

function presetType(calendarId, ctx) {
  const allowed = calendarTypes(calendarId, ctx);
  const preset = ctx.calendars?.[calendarId]?.default_type;
  if (allowed.includes(preset)) return preset;
  return allowed.length === 1 ? allowed[0] : undefined;
}

function typeFieldKeys(type, ctx) {
  return (ctx.types?.[type]?.fields ?? []).map((field) => field.key);
}

/** Whether the user may change events of a calendar (typed_calendar/config). */
export function canControl(calendars, entity) {
  return calendars?.[entity]?.control === true;
}

/** The form for a new event: the next full hour, one hour long, default type. */
export function newForm(calendarId, ctx, now) {
  const hour = new Date(Math.ceil(now.getTime() / HOUR_MS) * HOUR_MS);
  const start = localDateTime(hour, ctx.timeZone);
  const end = localDateTime(new Date(hour.getTime() + HOUR_MS), ctx.timeZone);
  return {
    calendar: calendarId,
    type: presetType(calendarId, ctx),
    summary: '',
    description: '',
    all_day: false,
    start,
    end,
    start_date: start.slice(0, 10),
    end_date: start.slice(0, 10),
    repeat: 'never',
    weekdays: [],
    until: '',
  };
}

// The last day a timed event touches: one ending at midnight does not touch
// the day that midnight starts.
function lastDay(start, end) {
  const endDate = end.slice(0, 10);
  if (end.endsWith(' 00:00:00') && endDate > start.slice(0, 10)) return addDays(endDate, -1);
  return endDate;
}

/** The form for an existing event. All-day end dates are shown inclusive. */
export function formFromEvent(event, ctx) {
  let times;
  if (event.allDay) {
    const startDate = event.startDay;
    times = {
      start: `${startDate} 09:00:00`,
      end: `${startDate} 10:00:00`,
      start_date: startDate,
      end_date: addDays(event.endDay, -1),
    };
  } else {
    const start = localDateTime(event.start, ctx.timeZone);
    const end = localDateTime(event.end, ctx.timeZone);
    times = { start, end, start_date: start.slice(0, 10), end_date: lastDay(start, end) };
  }
  const form = {
    calendar: event.entity,
    type: event.type ?? undefined,
    summary: event.summary ?? '',
    description: event.description ?? '',
    all_day: event.allDay,
    ...times,
    ...parseRrule(event.rrule),
  };
  for (const [key, value] of Object.entries(event.fields ?? {})) {
    if (value != null) form[FIELD_PREFIX + key] = value;
  }
  return form;
}

/**
 * The repetitions the form offers for an event. One occurrence of a series
 * cannot stop repeating (that would be a different series), and an
 * occurrence without a readable rule offers none.
 */
export function repeatChoices(event) {
  if (!event?.recurrenceId) return ['never', 'daily', 'weekly'];
  return REPEATING.has(parseRrule(event.rrule).repeat) ? ['daily', 'weekly'] : [];
}

/** The ha-form item for one field of a type, by its kind. */
export function fieldSchema(field, value) {
  const name = FIELD_PREFIX + field.key;
  switch (field.kind) {
    case 'choice': {
      const options = [...(field.options ?? [])];
      // A stored value the type no longer offers stays visible instead of vanishing.
      if (typeof value === 'string' && value && !options.includes(value)) options.push(value);
      return { name, selector: { select: { mode: 'dropdown', options: options.map((o) => ({ value: o, label: o })) } } };
    }
    case 'person':
      return { name, selector: { entity: { filter: { domain: 'person' } } } };
    case 'area':
      return { name, selector: { area: {} } };
    default:
      return { name, selector: { text: {} } };
  }
}

/**
 * The dialog's ha-form schema. `calendars`: the calendars a new event may go
 * to (a choice only with more than one). The type choice is hidden when the
 * calendar allows only the type the event already has.
 */
export function formSchema(form, ctx, { calendars = [], repeat = ['never', 'daily', 'weekly'] } = {}) {
  const schema = [];
  if (calendars.length > 1) {
    const options = calendars.map((id) => ({ value: id, label: ctx.calendars?.[id]?.name || id }));
    schema.push({ name: 'calendar', required: true, selector: { select: { mode: 'dropdown', options } } });
  }
  const typeKeys = calendarTypes(form.calendar, ctx);
  if (form.type && !typeKeys.includes(form.type)) typeKeys.push(form.type);
  if (typeKeys.length > 1 || (typeKeys.length === 1 && form.type !== typeKeys[0])) {
    const options = typeKeys.map((key) => ({ value: key, label: ctx.types?.[key]?.name || key }));
    schema.push({ name: 'type', selector: { select: { mode: 'dropdown', options } } });
  }
  schema.push({ name: 'summary', selector: { text: {} } });
  for (const field of ctx.types?.[form.type]?.fields ?? []) {
    schema.push(fieldSchema(field, form[FIELD_PREFIX + field.key]));
  }
  schema.push({ name: 'all_day', selector: { boolean: {} } });
  if (form.all_day) {
    schema.push({ name: 'start_date', required: true, selector: { date: {} } });
    schema.push({ name: 'end_date', required: true, selector: { date: {} } });
  } else {
    schema.push({ name: 'start', required: true, selector: { datetime: {} } });
    schema.push({ name: 'end', required: true, selector: { datetime: {} } });
  }
  if (form.repeat !== 'custom' && repeat.length) {
    const options = repeat.map((value) => ({ value, label: t(ctx.lang, `repeat_${value}`) }));
    schema.push({ name: 'repeat', required: true, selector: { select: { mode: 'dropdown', options } } });
    if (form.repeat === 'weekly') {
      const days = weekdayOptions(ctx.locale);
      schema.push({ name: 'weekdays', selector: { select: { multiple: true, mode: 'list', options: days } } });
    }
    if (REPEATING.has(form.repeat)) schema.push({ name: 'until', selector: { date: {} } });
  }
  schema.push({ name: 'description', selector: { text: { multiline: true } } });
  return schema;
}

/** The label of a form item: a field's own name, or the card's text. */
export function formLabel(item, ctx, form) {
  if (item.name.startsWith(FIELD_PREFIX)) {
    const key = item.name.slice(FIELD_PREFIX.length);
    return ctx.types?.[form.type]?.fields?.find((f) => f.key === key)?.name || key;
  }
  const name = { start_date: 'start', end_date: 'end' }[item.name] ?? item.name;
  return t(ctx.lang, `form_${name}`);
}

/**
 * The form after an edit. Another calendar brings its default type if the
 * current one is not allowed there; another type keeps the values of the
 * fields both types have; weekly starts on the start's weekday.
 */
export function applyFormChange(previous, next, ctx) {
  const form = { ...next };
  if (form.calendar !== previous.calendar && !calendarTypes(form.calendar, ctx).includes(form.type)) {
    form.type = presetType(form.calendar, ctx);
  }
  if (form.type !== previous.type) {
    const keep = new Set(typeFieldKeys(form.type, ctx));
    for (const name of Object.keys(form)) {
      if (name.startsWith(FIELD_PREFIX) && !keep.has(name.slice(FIELD_PREFIX.length))) delete form[name];
    }
  }
  const start = normalizeDateTime(form.start);
  const end = normalizeDateTime(form.end);
  if (form.all_day && !previous.all_day && start && end) {
    form.start_date = start.slice(0, 10);
    form.end_date = end > start ? lastDay(start, end) : form.start_date;
  }
  if (form.repeat === 'weekly' && previous.repeat !== 'weekly' && !form.weekdays?.length) {
    const day = form.all_day ? normalizeDate(form.start_date) : normalizeDateTime(form.start)?.slice(0, 10);
    if (day) form.weekdays = [weekdayOf(day)];
  }
  return form;
}

/** The text key of what is wrong with the form, or null. */
export function formError(form) {
  let startDay;
  if (form.all_day) {
    const start = normalizeDate(form.start_date);
    const end = normalizeDate(form.end_date);
    if (!start || !end) return 'error_time_required';
    if (end < start) return 'error_end_before_start';
    startDay = start;
  } else {
    const start = normalizeDateTime(form.start);
    const end = normalizeDateTime(form.end);
    if (!start || !end) return 'error_time_required';
    if (end <= start) return 'error_end_before_start';
    startDay = start.slice(0, 10);
  }
  if (form.repeat === 'weekly' && !form.weekdays?.length) return 'error_weekdays';
  if (REPEATING.has(form.repeat) && form.until && form.until < startDay) return 'error_until';
  return null;
}

/** The time keys of the actions; an all-day end is sent exclusive. */
export function formTimes(form) {
  if (form.all_day) return { start_date: form.start_date, end_date: addDays(form.end_date, 1) };
  return { start_date_time: normalizeDateTime(form.start), end_date_time: normalizeDateTime(form.end) };
}

function clean(value) {
  if (value == null) return null;
  if (typeof value !== 'string') return value;
  return value.trim() || null;
}

/** The data of `create_event` for the form. */
export function createData(form, ctx) {
  const data = { ...formTimes(form) };
  const summary = clean(form.summary);
  if (summary) data.summary = summary;
  const description = clean(form.description);
  if (description) data.description = description;
  if (REPEATING.has(form.repeat)) data.rrule = buildRrule(form, form.all_day);
  if (form.type) data.event_type = form.type;
  const fields = {};
  for (const key of typeFieldKeys(form.type, ctx)) {
    const value = clean(form[FIELD_PREFIX + key]);
    if (value != null) fields[key] = value;
  }
  if (Object.keys(fields).length) data.fields = fields;
  return data;
}

/**
 * What changed between the form as opened and as saved, as `update_event`
 * data: only changed keys are sent, so an edit leaves the rest alone. A
 * cleared field is sent as null, which removes it; a new type removes the
 * fields it does not have.
 */
export function updateChanges(initial, form, event, ctx) {
  const data = {};
  const typeChanged = Boolean(form.type) && form.type !== initial.type;
  const summary = clean(form.summary) ?? '';
  if (summary !== (clean(initial.summary) ?? '')) {
    data.summary = summary || ctx.types?.[form.type]?.name || form.type || '';
  }
  const description = clean(form.description) ?? '';
  if (description !== (clean(initial.description) ?? '')) data.description = description;
  const times = formTimes(form);
  const timesChanged = JSON.stringify(times) !== JSON.stringify(formTimes(initial));
  if (timesChanged) Object.assign(data, times);
  const repeatChanged =
    REPEATING.has(form.repeat) &&
    buildRrule(form, form.all_day) !== (REPEATING.has(initial.repeat) ? buildRrule(initial, initial.all_day) : '');
  if (repeatChanged) data.rrule = buildRrule(form, form.all_day);
  if (typeChanged) data.event_type = form.type;
  const fields = {};
  const keys = typeFieldKeys(form.type, ctx);
  for (const key of keys) {
    const value = clean(form[FIELD_PREFIX + key]);
    const before = clean(initial[FIELD_PREFIX + key]);
    if (value === before && !typeChanged) continue;
    if (value != null) fields[key] = value;
    else if (before != null || key in (event.fields ?? {})) fields[key] = null;
  }
  if (typeChanged) {
    for (const key of Object.keys(event.fields ?? {})) if (!keys.includes(key)) fields[key] = null;
  }
  if (Object.keys(fields).length) data.fields = fields;
  return { data, timesChanged, repeatChanged };
}

/**
 * Which events of a series a save or delete may apply to. "All" cannot take
 * new times: the card only knows this occurrence's times, not the series'
 * start. "Only this one" cannot take a new repetition.
 */
export function scopeChoices(event, { timesChanged = false, repeatChanged = false } = {}) {
  if (!event?.recurrenceId) return [];
  const scopes = [];
  if (!repeatChanged) scopes.push(SCOPE_THIS);
  scopes.push(SCOPE_FUTURE);
  if (!timesChanged) scopes.push(SCOPE_ALL);
  return scopes;
}

/** `uid`, and for one or the following occurrences `recurrence_id` and range. */
export function withScope(data, event, scope) {
  const result = { uid: event.uid };
  if (event.recurrenceId && scope && scope !== SCOPE_ALL) {
    result.recurrence_id = event.recurrenceId;
    if (scope === SCOPE_FUTURE) result.recurrence_range = RANGE_THIS_AND_FUTURE;
  }
  return { ...result, ...data };
}

/**
 * The progress buttons ADR-0004 allows: a planned event can be started or
 * skipped, a running one finished. Done and skipped ones have none; untyped
 * and new events neither.
 */
export function lifecycleActions(event) {
  if (!event?.uid) return [];
  if (event.progress === 'planned') return ['start', 'skip'];
  if (event.progress === 'running') return ['finish'];
  return [];
}

/** The action and data for a progress button; exactly this occurrence. */
export function lifecycleCall(event, action, reason) {
  const service = { start: 'start_event', finish: 'finish_event', skip: 'skip_event' }[action];
  const data = { uid: event.uid };
  if (event.recurrenceId) data.recurrence_id = event.recurrenceId;
  const text = clean(reason);
  if (action === 'skip' && text) data.reason = text;
  return { service, data };
}

/** The websocket message that calls one of the integration's actions. */
export function serviceMessage(service, entity, data) {
  return { type: 'call_service', domain: DOMAIN, service, service_data: data, target: { entity_id: entity } };
}

// ha-dialog of 2026.12 titles itself from `headerTitle`; older versions read
// `heading`. Each ignores the other's name.
export function dialogTitle(title) {
  return { headerTitle: title, heading: title };
}

export function dialogTitleAttributes(title) {
  return { 'header-title': title, heading: title };
}

// ha-button: an unset `appearance` is the strong style (accent), `filled` is
// weaker. Save stays strong, Cancel/Back are plain, other actions are filled.
// `raised` is the older ha-button's strong style.
export function buttonAttributes({ primary = false, danger = false, plain = false } = {}) {
  const attrs = {};
  if (danger) {
    attrs.variant = 'danger';
    attrs.appearance = primary ? 'accent' : 'filled';
  } else if (primary) {
    attrs.raised = '';
  } else {
    attrs.appearance = plain ? 'plain' : 'filled';
  }
  return attrs;
}

/** The message of a failed call, as Home Assistant phrased it. */
export function errorText(err, lang) {
  const message = typeof err === 'string' ? err : (err?.message ?? err?.error?.message);
  return message || t(lang, 'error_unknown');
}

// ha-form and its selectors are loaded lazily by the frontend; a dashboard
// without an editor open may not have them yet. Opening a core card's editor
// loads them.
async function ensureFormElements() {
  if (globalThis.customElements?.get('ha-form')) return;
  try {
    const helpers = await globalThis.loadCardHelpers?.();
    const card = await helpers?.createCardElement({ type: 'entities', entities: [] });
    await card?.constructor?.getConfigElement?.();
  } catch {
    // The form then appears once the elements are defined.
  }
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
  .event[data-index] { cursor: pointer; }
  .event[data-index]:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .card-actions { display: flex; justify-content: flex-end; padding: 4px 8px;
    border-top: 1px solid var(--divider-color); }
  [hidden] { display: none !important; }
  .dialog-body { display: flex; flex-direction: column; gap: 8px; max-width: 100%; }
  .dialog-buttons { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding-top: 8px; }
  .dialog-buttons .left, .dialog-buttons .right, .scopes { display: flex; flex-wrap: wrap; gap: 8px; }
  .dialog-buttons .right { margin-left: auto; }
  .scopes { flex-direction: column; align-items: stretch; }
  ha-button.danger { --mdc-theme-primary: var(--error-color); }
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
    if (this._dialogForm) this._dialogForm.hass = hass;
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
    const [setup, results] = await Promise.all([
      hass.callWS({ type: `${DOMAIN}/config` }).then(
        (result) => result,
        () => ({ types: this._types ?? {}, calendars: this._calendars ?? {} }),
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
    this._types = setup.types ?? {};
    this._calendars = setup.calendars ?? {};
    this._window = span;
    this._errors = results.filter((r) => r.error).map((r) => r.entity);
    const wanted = new Set(config.types);
    this._events = results
      .flatMap((r) => (r.events ?? []).map((raw) => normalizeEvent(raw, r.entity, timeZone)))
      .filter((event) => event && (!wanted.size || wanted.has(event.type)));
    this._events.forEach((event, index) => {
      event.index = index;
    });
    this._render();
  }

  /** The shown calendars the user may change. */
  _controllable() {
    return (this._config?.entities ?? []).filter((entity) => canControl(this._calendars, entity));
  }

  _editContext() {
    const display = displayContext(this._hass);
    return {
      lang: display.lang,
      locale: display.locale,
      // Form times are the floating local times the calendar stores.
      timeZone: this._hass.config?.time_zone,
      types: this._types ?? {},
      calendars: this._calendars ?? {},
    };
  }

  async _openDialog(event) {
    const calendars = this._controllable();
    if (!calendars.length || this._edit) return;
    if (event && !canControl(this._calendars, event.entity)) return;
    const ctx = this._editContext();
    const form = event ? formFromEvent(event, ctx) : newForm(calendars[0], ctx, new Date());
    this._edit = {
      event,
      initial: form,
      form,
      calendars: event ? [] : calendars,
      mode: 'edit',
      error: '',
      busy: false,
      reason: '',
    };
    await ensureFormElements();
    this._renderDialog();
  }

  _closeDialog() {
    this._dialog?.remove();
    this._dialog = null;
    this._edit = null;
  }

  _button(label, onClick, { primary = false, danger = false, plain = false } = {}) {
    const button = el(document, 'ha-button', danger ? 'danger' : '', label);
    for (const [name, value] of Object.entries(buttonAttributes({ primary, danger, plain }))) {
      button.setAttribute(name, value);
    }
    if (this._edit?.busy) button.setAttribute('disabled', '');
    button.addEventListener('click', () => {
      if (!this._edit?.busy) onClick();
    });
    return button;
  }

  _renderDialog() {
    const edit = this._edit;
    if (!edit || !this._root) return;
    const ctx = this._editContext();
    const lang = ctx.lang;
    if (!this._dialog) {
      const dialog = document.createElement('ha-dialog');
      dialog.addEventListener('closed', (ev) => {
        // Menus inside the form send their own bubbling "closed".
        if (ev.target === dialog) this._closeDialog();
      });
      const body = el(document, 'div', 'dialog-body');
      this._dialogError = el(document, 'div', 'error');
      this._dialogError.setAttribute('role', 'alert');
      this._dialogForm = document.createElement('ha-form');
      this._dialogForm.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        if (!this._edit) return;
        this._edit.form = applyFormChange(this._edit.form, ev.detail.value, this._editContext());
        this._renderDialog();
      });
      this._dialogNote = el(document, 'div', 'message');
      this._dialogExtra = el(document, 'div', 'dialog-extra');
      this._dialogButtons = el(document, 'div', 'dialog-buttons');
      body.append(this._dialogError, this._dialogForm, this._dialogNote, this._dialogExtra, this._dialogButtons);
      dialog.appendChild(body);
      this._root.appendChild(dialog);
      this._dialog = dialog;
      dialog.open = true;
    }
    const heading = t(lang, edit.event ? 'edit_event' : 'new_event');
    for (const [name, value] of Object.entries(dialogTitle(heading))) this._dialog[name] = value;
    for (const [name, value] of Object.entries(dialogTitleAttributes(heading))) {
      this._dialog.setAttribute(name, value);
    }

    this._dialogError.textContent = edit.error;
    this._dialogError.hidden = !edit.error;

    const editing = edit.mode === 'edit';
    this._dialogForm.hidden = !editing;
    this._dialogForm.hass = this._hass;
    this._dialogForm.data = edit.form;
    this._dialogForm.schema = formSchema(edit.form, ctx, {
      calendars: edit.calendars,
      repeat: edit.event ? repeatChoices(edit.event) : undefined,
    });
    this._dialogForm.computeLabel = (item) => formLabel(item, ctx, this._edit?.form ?? edit.form);
    this._dialogForm.disabled = edit.busy;

    const custom = editing && edit.form.repeat === 'custom' && edit.event?.rrule;
    this._dialogNote.textContent = custom ? t(lang, 'custom_rule', { rule: edit.event.rrule }) : '';
    this._dialogNote.hidden = !custom;

    const extra = [];
    const buttons = [];
    const left = el(document, 'div', 'left');
    const right = el(document, 'div', 'right');
    if (editing) {
      if (edit.event) {
        left.appendChild(this._button(t(lang, 'delete'), () => this._delete(), { danger: true }));
        for (const action of lifecycleActions(edit.event)) {
          const key = { start: 'start_now', finish: 'finish_now', skip: 'skip' }[action];
          left.appendChild(this._button(t(lang, key), () => this._lifecycle(action)));
        }
      }
      right.append(
        this._button(t(lang, 'cancel'), () => this._closeDialog(), { plain: true }),
        this._button(t(lang, 'save'), () => this._save(), { primary: true }),
      );
    } else if (edit.mode === 'skip') {
      const reason = document.createElement('ha-form');
      reason.hass = this._hass;
      reason.data = { reason: edit.reason };
      reason.schema = [{ name: 'reason', selector: { text: {} } }];
      reason.computeLabel = () => t(lang, 'skip_reason');
      reason.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        if (this._edit) this._edit.reason = ev.detail.value?.reason ?? '';
        reason.data = { reason: this._edit?.reason ?? '' };
      });
      extra.push(reason);
      right.append(
        this._button(t(lang, 'back'), () => this._setMode('edit'), { plain: true }),
        this._button(t(lang, 'skip_confirm'), () => this._lifecycle('skip', true), { primary: true }),
      );
    } else if (edit.mode === 'scope') {
      const pending = edit.pending;
      extra.push(el(document, 'div', 'message', t(lang, pending.kind === 'delete' ? 'scope_delete' : 'scope_save')));
      const choices = el(document, 'div', 'scopes');
      for (const scope of pending.scopes) {
        choices.appendChild(
          this._button(t(lang, `scope_${scope}`), () => this._applyScope(scope), {
            danger: pending.kind === 'delete',
          }),
        );
      }
      extra.push(choices);
      right.appendChild(this._button(t(lang, 'back'), () => this._setMode('edit'), { plain: true }));
    } else if (edit.mode === 'confirm') {
      extra.push(el(document, 'div', 'message', t(lang, 'confirm_delete')));
      right.append(
        this._button(t(lang, 'back'), () => this._setMode('edit'), { plain: true }),
        this._button(t(lang, 'delete'), () => this._call('delete_event', withScope({}, edit.event, null)), {
          danger: true,
        }),
      );
    }
    buttons.push(left, right);
    this._dialogExtra.replaceChildren(...extra);
    this._dialogButtons.replaceChildren(...buttons);
  }

  _setMode(mode) {
    this._edit.mode = mode;
    this._edit.error = '';
    this._renderDialog();
  }

  _save() {
    const edit = this._edit;
    const ctx = this._editContext();
    const problem = formError(edit.form);
    if (problem) {
      edit.error = t(ctx.lang, problem);
      this._renderDialog();
      return;
    }
    if (!edit.event) {
      this._call('create_event', createData(edit.form, ctx), edit.form.calendar);
      return;
    }
    const change = updateChanges(edit.initial, edit.form, edit.event, ctx);
    if (!Object.keys(change.data).length) {
      this._closeDialog();
      return;
    }
    const scopes = scopeChoices(edit.event, change);
    if (scopes.length) {
      edit.pending = { kind: 'save', data: change.data, scopes };
      this._setMode('scope');
      return;
    }
    this._call('update_event', withScope(change.data, edit.event, null));
  }

  _delete() {
    const edit = this._edit;
    const scopes = scopeChoices(edit.event);
    if (scopes.length) {
      edit.pending = { kind: 'delete', data: {}, scopes };
      this._setMode('scope');
    } else {
      this._setMode('confirm');
    }
  }

  _applyScope(scope) {
    const { pending, event } = this._edit;
    const service = pending.kind === 'delete' ? 'delete_event' : 'update_event';
    this._call(service, withScope(pending.data, event, scope));
  }

  _lifecycle(action, confirmed = false) {
    if (action === 'skip' && !confirmed) {
      this._setMode('skip');
      return;
    }
    const { service, data } = lifecycleCall(this._edit.event, action, this._edit.reason);
    this._call(service, data);
  }

  async _call(service, data, entity = this._edit.event.entity) {
    const edit = this._edit;
    edit.busy = true;
    edit.error = '';
    this._renderDialog();
    try {
      await this._hass.callWS(serviceMessage(service, entity, data));
    } catch (err) {
      if (this._edit !== edit) return;
      // The input stays; only the question for a series or a deletion goes.
      edit.busy = false;
      if (edit.mode !== 'skip') edit.mode = 'edit';
      edit.error = errorText(err, displayContext(this._hass).lang);
      this._renderDialog();
      return;
    }
    if (this._edit === edit) this._closeDialog();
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
      const open = (ev) => {
        const row = ev.target.closest?.('.event[data-index]');
        if (row) this._openDialog(this._events?.[Number(row.getAttribute('data-index'))]);
      };
      this._timeline.addEventListener('click', open);
      this._timeline.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          open(ev);
        }
      });
      content.append(this._messages, this._timeline);
      this._actions = el(document, 'div', 'card-actions');
      this._addButton = document.createElement('ha-button');
      this._addButton.addEventListener('click', () => this._openDialog(null));
      this._actions.appendChild(this._addButton);
      this._card.append(content, this._actions);
      this._root.append(style, this._card);
    }
    if (this._config.title) this._card.setAttribute('header', this._config.title);
    else this._card.removeAttribute('header');

    const ctx = {
      ...displayContext(this._hass),
      now: new Date(),
      hass: this._hass,
      types: this._types ?? {},
      calendars: this._calendars ?? {},
      showCalendar: this._config.entities.length > 1,
    };
    this._addButton.textContent = t(ctx.lang, 'add_event');
    this._actions.hidden = !this._controllable().length;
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
