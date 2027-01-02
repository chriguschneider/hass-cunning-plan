// The area "Calendars and people" of the tab Setup (issues #123 and #198,
// ADR-0009, ADR-0010, ADR-0011): a list that only leads on, one page per
// calendar whose settings work at once, and forms for the looks and a new
// calendar. Every page has an address of its own below /setup/calendars. Plain
// ES module, no build step (ADR-0006); the settings module loads it beside
// itself. Everything here is plain data or nodes: the element in
// cunning-plan-settings.js holds the state and talks to the server. Colors and
// boxes are those of design.css. The calendar itself is never changed for a
// foreign calendar; only how the page shows it.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const symbols = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const editorLib = await import(besideUrl(import.meta.url, 'cunning-plan-type-editor.js'));
const { refusedText } = lib;
const { renderSymbolPicker, renderColorPicker } = symbols;
const { el, icon, iconButton, textButton, problem, choiceGroup, textField, ring, calendarPictures, box, leadRow, settingRow, switchButton } = editorLib;
export { ring };

const DOMAIN = 'cunning_plan';

// Home Assistant's CalendarEntityFeature (homeassistant/components/calendar/const.py).
export const FEATURE_CREATE = 1;
export const FEATURE_DELETE = 2;
export const FEATURE_UPDATE = 4;

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

export const CALENDAR_TEXTS = {
  en: {
    heading: 'Calendars and people',
    add: 'Add calendar',
    new_calendar: 'New calendar',
    none: 'No calendars yet',
    person_line: 'Person: {name}',
    no_person: 'No person, symbol only',
    not_shown: 'Not shown',
    platform_google: 'Google calendar',
    platform_caldav: 'CalDAV calendar',
    platform_other: 'Calendar ({platform})',
    platform_unknown: 'Calendar',
    read_only: 'read only',
    can_create: 'create',
    can_change: 'change',
    can_delete: 'delete',
    and: 'and',
    looks: 'Name, symbol and color',
    looks_foreign: 'Name on the page, symbol and color',
    show: 'Show on the page',
    person: 'Person',
    person_none: 'No person',
    color: 'Color',
    color_clear: 'No color',
    symbol: 'Symbol',
    symbol_note: 'Only used without a person',
    name: 'Name',
    name_on_page: 'Name on the page',
    name_note: 'Empty means the name of the calendar.',
    foreign_note: 'The calendar itself is not changed, only how this page shows it.',
    types: 'Event types',
    types_allowed: 'Which ones are allowed',
    types_all: 'All',
    types_some: 'Only certain ones',
    types_none: 'No type is allowed here. Switch one on to add events.',
    default_type: 'For events from Home Assistant’s own dialog',
    default_note: 'Which type they get',
    default_none: 'None',
    order: 'Order',
    order_note: 'Place among the calendars',
    move_up: 'Move up',
    move_down: 'Move down',
    locked: 'You may not change this calendar.',
    import_calendar: 'Import a local calendar in Home Assistant',
    delete_calendar: 'Delete calendar',
    delete_question: 'Delete the calendar "{name}"?',
    delete_events_0: 'It has no events. Automations and cards that use this calendar stop working with it. This cannot be undone.',
    delete_events_1: 'Its 1 event disappears with it. Automations and cards that use this calendar stop working with it. This cannot be undone here.',
    delete_events_many: 'Its {count} events disappear with it. Automations and cards that use this calendar stop working with it. This cannot be undone here.',
    delete_events_unknown: 'Its events cannot be counted, the file cannot be read. They disappear with the calendar. This cannot be undone here.',
    delete_keep: 'Keep',
    deleted: 'Deleted',
    deleted_late: 'Deleted. Reload the page if the change does not show.',
    deleted_gone: 'It was already deleted.',
    delete_failed: 'Not deleted: {message}',
    need_name: 'Give the calendar a name.',
    cancel: 'Cancel',
    save: 'Save',
    back: 'Back',
    saving: 'Saving and reloading the calendars…',
    saved: 'Saved',
    saved_late: 'Saved. Reload the page if the change does not show.',
    unknown_person: 'This person does not exist.',
    unknown_type: 'An event type is gone. Reload the page.',
    default_type_not_allowed: 'The type for events from Home Assistant’s dialog must be one of the allowed types.',
    denied: 'You may no longer change the settings.',
    refused: 'Not saved: {message}',
  },
  de: {
    heading: 'Kalender und Personen',
    add: 'Kalender hinzufügen',
    new_calendar: 'Neuer Kalender',
    none: 'Noch keine Kalender',
    person_line: 'Person: {name}',
    no_person: 'Keine Person, nur Symbol',
    not_shown: 'Nicht angezeigt',
    platform_google: 'Google-Kalender',
    platform_caldav: 'CalDAV-Kalender',
    platform_other: 'Kalender ({platform})',
    platform_unknown: 'Kalender',
    read_only: 'nur lesen',
    can_create: 'anlegen',
    can_change: 'ändern',
    can_delete: 'löschen',
    and: 'und',
    looks: 'Name, Symbol und Farbe',
    looks_foreign: 'Name auf der Seite, Symbol und Farbe',
    show: 'Auf der Seite zeigen',
    person: 'Person',
    person_none: 'Keine Person',
    color: 'Farbe',
    color_clear: 'Keine Farbe',
    symbol: 'Symbol',
    symbol_note: 'Nur ohne Person verwendet',
    name: 'Name',
    name_on_page: 'Name auf der Seite',
    name_note: 'Leer heisst: der Name des Kalenders.',
    foreign_note: 'Der Kalender selbst wird nicht geändert, nur wie diese Seite ihn zeigt.',
    types: 'Terminarten',
    types_allowed: 'Welche erlaubt sind',
    types_all: 'Alle',
    types_some: 'Nur bestimmte',
    types_none: 'Hier ist kein Typ erlaubt. Schalte einen ein, um Termine anzulegen.',
    default_type: 'Für Termine aus dem Dialog von Home Assistant',
    default_note: 'Welche Art sie bekommen',
    default_none: 'Keine',
    order: 'Reihenfolge',
    order_note: 'Platz unter den Kalendern',
    move_up: 'Nach oben',
    move_down: 'Nach unten',
    locked: 'Du darfst diesen Kalender nicht ändern.',
    import_calendar: 'Lokalen Kalender in Home Assistant importieren',
    delete_calendar: 'Kalender löschen',
    delete_question: 'Den Kalender „{name}“ löschen?',
    delete_events_0: 'Er hat keine Termine. Automationen und Karten, die diesen Kalender nutzen, funktionieren damit nicht mehr. Das lässt sich nicht rückgängig machen.',
    delete_events_1: 'Sein 1 Termin verschwindet mit ihm. Automationen und Karten, die diesen Kalender nutzen, funktionieren damit nicht mehr. Hier lässt sich das nicht rückgängig machen.',
    delete_events_many: 'Seine {count} Termine verschwinden mit ihm. Automationen und Karten, die diesen Kalender nutzen, funktionieren damit nicht mehr. Hier lässt sich das nicht rückgängig machen.',
    delete_events_unknown: 'Seine Termine lassen sich nicht zählen, die Datei ist nicht lesbar. Sie verschwinden mit dem Kalender. Hier lässt sich das nicht rückgängig machen.',
    delete_keep: 'Behalten',
    deleted: 'Gelöscht',
    deleted_late: 'Gelöscht. Lade die Seite neu, wenn die Änderung nicht erscheint.',
    deleted_gone: 'Das war schon gelöscht.',
    delete_failed: 'Nicht gelöscht: {message}',
    need_name: 'Gib dem Kalender einen Namen.',
    cancel: 'Abbrechen',
    save: 'Speichern',
    back: 'Zurück',
    saving: 'Wird gespeichert, die Kalender werden neu geladen…',
    saved: 'Gespeichert',
    saved_late: 'Gespeichert. Lade die Seite neu, wenn die Änderung nicht erscheint.',
    unknown_person: 'Diese Person gibt es nicht.',
    unknown_type: 'Eine Terminart ist weg. Lade die Seite neu.',
    default_type_not_allowed: 'Die Art für Termine aus dem Dialog von Home Assistant muss eine der erlaubten Arten sein.',
    denied: 'Du darfst die Einstellungen nicht mehr ändern.',
    refused: 'Nicht gespeichert: {message}',
  },
};

export function calendarText(lang, key, vars = {}) {
  const text = CALENDAR_TEXTS[lang]?.[key] ?? CALENDAR_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

// --- The list ---------------------------------------------------------------

/** Every calendar the server lists, own ones first: `{entity: {own, ...data}}`. */
export function allCalendars(config) {
  const all = {};
  for (const [entity, data] of Object.entries(config?.foreign ?? {})) all[entity] = { ...data, own: false };
  for (const [entity, data] of Object.entries(config?.calendars ?? {})) all[entity] = { ...data, own: true };
  return all;
}

/** The entity ids shown on the page in order, then the others by name. */
export function orderedIds(config) {
  const all = allCalendars(config);
  const shown = (config?.order ?? Object.keys(all)).filter((id, at, list) => id in all && list.indexOf(id) === at);
  const hidden = Object.keys(all)
    .filter((id) => !shown.includes(id))
    .sort((a, b) => String(all[a].name || a).localeCompare(String(all[b].name || b)) || a.localeCompare(b));
  return { shown, hidden };
}

/** The person entities of Home Assistant: `{entity, name, picture}`, by name. */
export function personList(hass) {
  return Object.entries(hass?.states ?? {})
    .filter(([id]) => id.startsWith('person.'))
    .map(([entity, state]) => ({
      entity,
      name: state?.attributes?.friendly_name || entity,
      picture: state?.attributes?.entity_picture || null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.entity.localeCompare(b.entity));
}

function personName(hass, person) {
  return hass?.states?.[person]?.attributes?.friendly_name || person;
}

/** "Google calendar, create and delete", or "…, read only", of a calendar that is not ours. */
export function foreignLine(entity, hass, lang) {
  const platform = hass?.entities?.[entity]?.platform;
  let kind = calendarText(lang, 'platform_unknown');
  if (platform === 'google') kind = calendarText(lang, 'platform_google');
  else if (platform === 'caldav') kind = calendarText(lang, 'platform_caldav');
  else if (platform) kind = calendarText(lang, 'platform_other', { platform });
  const features = Number(hass?.states?.[entity]?.attributes?.supported_features ?? 0) || 0;
  const can = [
    [FEATURE_CREATE, 'can_create'],
    [FEATURE_UPDATE, 'can_change'],
    [FEATURE_DELETE, 'can_delete'],
  ]
    .filter(([bit]) => features & bit)
    .map(([, key]) => calendarText(lang, key));
  if (!can.length) return `${kind}, ${calendarText(lang, 'read_only')}`;
  const words = can.length > 1 ? `${can.slice(0, -1).join(', ')} ${calendarText(lang, 'and')} ${can.at(-1)}` : can[0];
  return `${kind}, ${words}`;
}

/** The gray line of a calendar. */
export function calendarSummary(entity, data, hass, lang) {
  const person = data.person ? calendarText(lang, 'person_line', { name: personName(hass, data.person) }) : null;
  if (data.own) return person ?? calendarText(lang, 'no_person');
  const line = foreignLine(entity, hass, lang);
  return person ? `${line} · ${person}` : line;
}

export function calendarRows(config, hass, lang) {
  const all = allCalendars(config);
  const { shown, hidden } = orderedIds(config);
  const looks = calendarPictures(config, hass);
  const row = (entity, on) => {
    const data = all[entity];
    const look = looks[entity];
    return {
      entity,
      own: data.own,
      name: data.name || entity,
      shown: on,
      summary: calendarSummary(entity, data, hass, lang),
      color: look?.color ?? data.color ?? null,
      icon: data.icon || 'mdi:calendar',
      picture: look?.picture ?? null,
      initial: look?.initial ?? '',
      control: data.control !== false,
    };
  };
  return [...shown.map((id) => row(id, true)), ...hidden.map((id) => row(id, false))];
}

// --- The draft ---------------------------------------------------------------

function stateName(hass, entity) {
  return hass?.states?.[entity]?.attributes?.friendly_name || entity;
}

/** The name stored for a foreign calendar: what differs from the entity's own name, else ''. */
function storedName(entity, data, hass) {
  return data.name && data.name !== stateName(hass, entity) ? data.name : '';
}

/** An empty draft of a new calendar of our own. */
export function newCalendarDraft() {
  return { entity: null, own: true, shown: true, name: '', person: '', color: '', icon: '', limit: false, types: [], default_type: '' };
}

/** The draft of a listed calendar: what the editor starts from. */
export function draftFromCalendar(entity, config, hass) {
  const data = allCalendars(config)[entity];
  const types = data.own ? [...(data.types ?? [])] : [];
  return {
    entity,
    own: data.own,
    shown: orderedIds(config).shown.includes(entity),
    name: data.own ? data.name ?? '' : storedName(entity, data, hass),
    person: data.person ?? '',
    color: data.color ?? '',
    icon: data.icon ?? '',
    // `limited` with no type left: only deleted types were allowed, nothing is.
    limit: data.limited ?? types.length > 0,
    types,
    default_type: data.own ? data.default_type ?? '' : '',
  };
}

/** Whether the draft differs from `original`. */
export function isCalendarDirty(draft, original) {
  return Boolean(draft) && JSON.stringify(draft) !== JSON.stringify(original ?? null);
}

function sameSet(a, b) {
  return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
}

/**
 * The cunning_plan/calendar/save message of an own calendar: with only what
 * changed, or null if nothing but "Show" moved. A new calendar (no `entity`)
 * sends its name and what is set. Clearing sends null; lifting the limit on
 * types sends an empty list.
 */
export function calendarSaveMessage(draft, original) {
  const message = { type: `${DOMAIN}/calendar/save` };
  const fresh = draft.entity == null || !original;
  if (!fresh) message.entity_id = draft.entity;
  const name = draft.name.trim();
  if (fresh || name !== original.name) message.name = name;
  for (const prop of ['person', 'color', 'icon']) {
    const value = String(draft[prop] ?? '');
    if (fresh ? value : value !== String(original[prop] ?? '')) message[prop] = value || null;
  }
  if (!fresh) {
    const types = draft.limit ? draft.types : [];
    const before = original.limit ? original.types : [];
    // Lifting a limit that no type is left in changes nothing in the lists.
    const lifted = original.limit && !draft.limit && !before.length;
    if (lifted || !sameSet(types, before)) message.types = [...types];
    // A default that the new list does not allow would be refused: it goes with the type.
    const gone = types.length > 0 && !types.includes(draft.default_type);
    const def = gone ? '' : draft.default_type || '';
    if (def !== (original.default_type || '')) message.default_type = def || null;
  }
  if (!fresh && Object.keys(message).length === 2) return null;
  return message;
}

/** Whether the stored calendar (as cunning_plan/config has it) already shows what `message` saved. */
export function calendarMatches(calendar, message) {
  if (!calendar) return false;
  if ('name' in message && calendar.name !== message.name) return false;
  for (const prop of ['person', 'color', 'icon', 'default_type']) {
    if (prop in message && (calendar[prop] || null) !== (message[prop] || null)) return false;
  }
  if ('types' in message && !sameSet(calendar.types ?? [], message.types)) return false;
  if ('types' in message && (calendar.limited ?? (calendar.types ?? []).length > 0) !== message.types.length > 0) return false;
  return true;
}

/**
 * The cunning_plan/settings/calendars message: every listed calendar, shown
 * ones in order, then the others. The server replaces the whole list, so what
 * is not changed is sent as it is. `change`: `{entity, patch}` sets `shown`,
 * `person`, `color`, `icon` or `name` of a foreign calendar ('' clears),
 * `{entity, move: -1|1}` moves a shown calendar.
 */
export function calendarsMessage(config, hass, change = {}) {
  const all = allCalendars(config);
  const { shown, hidden } = orderedIds(config);
  const patch = change.patch ?? {};
  let on = [...shown];
  let off = [...hidden];
  // A calendar that keeps its state keeps its place; a newly shown one is sent
  // last, and the server puts it back where it was.
  if ('shown' in patch && change.entity in all && Boolean(patch.shown) !== on.includes(change.entity)) {
    on = on.filter((id) => id !== change.entity);
    off = off.filter((id) => id !== change.entity);
    if (patch.shown) on.push(change.entity);
    else off.push(change.entity);
  }
  if (change.move) {
    const at = on.indexOf(change.entity);
    const to = at + change.move;
    if (at >= 0 && to >= 0 && to < on.length) [on[at], on[to]] = [on[to], on[at]];
  }
  const row = (entity, shownNow) => {
    const data = all[entity];
    const out = { entity_id: entity, shown: shownNow };
    // Looks of our own calendars are set with calendar/save; the server refuses them here.
    if (data.own) return out;
    const edit = entity === change.entity ? patch : {};
    const look = {
      person: data.person ?? '',
      color: data.color ?? '',
      icon: data.icon ?? '',
      name: storedName(entity, data, hass),
      ...Object.fromEntries(['person', 'color', 'icon', 'name'].filter((key) => key in edit).map((key) => [key, edit[key]])),
    };
    for (const [key, value] of Object.entries(look)) {
      const text = String(value ?? '').trim();
      if (text) out[key] = text;
    }
    return out;
  };
  return {
    type: `${DOMAIN}/settings/calendars`,
    calendars: [...on.map((id) => row(id, true)), ...off.map((id) => row(id, false))],
  };
}

/** The config after cunning_plan/settings/calendars answered with `{foreign, order}`. */
export function applyCalendarsResult(config, result) {
  return { ...config, foreign: result?.foreign ?? config.foreign, order: result?.order ?? config.order };
}

/** Errors found before asking the server: `{name}`. */
export function validateCalendarDraft(draft, lang) {
  const errors = {};
  if (draft.own && !draft.name.trim()) errors.name = calendarText(lang, 'need_name');
  return errors;
}

/** Put the server's refusal at the place it belongs to: `{person|types|name|general}`. */
export function calendarServerErrors(error, lang) {
  const code = error?.code;
  if (code === 'unknown_person') return { person: calendarText(lang, 'unknown_person') };
  if (code === 'unknown_type') return { types: calendarText(lang, 'unknown_type') };
  if (code === 'default_type_not_allowed') return { types: calendarText(lang, 'default_type_not_allowed') };
  return { general: refusedText(error, lang, (message) => calendarText(lang, 'refused', { message })) };
}


// --- The pages ----------------------------------------------------------------

const LIST = Object.freeze({ view: 'list' });
/** The pages that are forms: nothing is saved before Save. */
export const CALENDAR_FORM_VIEWS = Object.freeze(['new', 'looks']);

function decoded(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/**
 * The page of the area the address names: `/setup/calendars` the list,
 * `/setup/calendars/new`, `/setup/calendars/<entity_id>` and
 * `/setup/calendars/<entity_id>/looks`. Anything else is the list.
 */
export function calendarPageFromRoute(route) {
  const parts = String(route?.path ?? '')
    .split('/')
    .filter(Boolean)
    .map(decoded);
  if (parts[0] !== 'setup' || parts[1] !== 'calendars') return LIST;
  const [entity, sub, ...more] = parts.slice(2);
  if (entity == null) return LIST;
  if (sub == null) return entity === 'new' ? { view: 'new' } : { view: 'calendar', entity };
  if (sub === 'looks' && !more.length && entity !== 'new') return { view: 'looks', entity };
  return LIST;
}

/** The page as it can be shown with `config`: one that names a missing calendar is the list. */
export function resolveCalendarPage(page, config) {
  if (!page || page.view === 'list' || page.view === 'new') return page ?? LIST;
  return page.entity in allCalendars(config) ? page : LIST;
}

/** The address of a page below /setup, as the element's onNavigate takes it. */
export function calendarPath(page) {
  const entity = encodeURIComponent(page?.entity ?? '');
  if (page?.view === 'new') return 'calendars/new';
  if (page?.view === 'calendar') return `calendars/${entity}`;
  if (page?.view === 'looks') return `calendars/${entity}/looks`;
  return 'calendars';
}

/** Where the way back of a page leads: null is the overview. */
export function calendarParentPath(page) {
  if (!page || page.view === 'list') return null;
  if (page.view === 'new' || page.view === 'calendar') return 'calendars';
  return `calendars/${encodeURIComponent(page.entity)}`;
}

/** Whether the open form is the one of `page`. */
export function isCalendarFormOf(form, page) {
  return Boolean(form && page && form.view === page.view && form.entity === (page.entity ?? null));
}

/** The state of a fresh form of `page`: a new calendar, or the looks of one. */
export function newCalendarForm(page, config, hass) {
  const draft = page.view === 'new' ? newCalendarDraft() : draftFromCalendar(page.entity, config, hass);
  return {
    view: page.view,
    entity: page.entity ?? null,
    draft,
    original: JSON.parse(JSON.stringify(draft)),
    errors: {},
    query: '',
    waiting: false,
    note: null,
  };
}

// --- The model ----------------------------------------------------------------

/**
 * Everything the area shows, as plain data. `page` is the page the address
 * names; `form` the state of the open form (see newCalendarForm); `busy` a
 * change of the calendar page being saved (`{ entity, draft }`: what the
 * controls show meanwhile); `note` what came of the last change
 * (`{ at, path, text, problem, done }`).
 */
export function calendarsModel({ config, hass, lang, page = LIST, form = null, busy = null, note = null, admin = false }) {
  const shown = resolveCalendarPage(page, config);
  const rows = calendarRows(config, hass, lang);
  const model = {
    lang,
    view: shown.view,
    entity: shown.entity ?? null,
    parent: calendarParentPath(shown),
    busy: Boolean(busy),
    note: note ?? null,
    admin: Boolean(admin),
    persons: personList(hass),
    title: calendarText(lang, 'heading'),
  };
  if (shown.view === 'list') {
    model.rows = rows;
    return model;
  }
  if (shown.view === 'new') {
    model.title = calendarText(lang, 'new_calendar');
    model.form = formModel(form && isCalendarFormOf(form, shown) ? form : newCalendarForm(shown, config, hass), { own: true, editable: true, placeholder: '' });
    return model;
  }
  const row = rows.find((item) => item.entity === shown.entity);
  const { shown: shownIds } = orderedIds(config);
  const stored = draftFromCalendar(shown.entity, config, hass);
  const draft = busy?.entity === shown.entity ? busy.draft : stored;
  if (shown.view === 'calendar') {
    model.title = row.name;
    model.calendar = {
      ...row,
      editable: row.control,
      draft,
      types: Object.values(config?.types ?? {}).map((type) => ({ key: type.key, name: type.name || type.key })),
      position: { shown: shownIds.includes(shown.entity), first: shownIds[0] === shown.entity, last: shownIds.at(-1) === shown.entity },
    };
    return model;
  }
  model.title = calendarText(lang, row.own ? 'looks' : 'looks_foreign');
  model.form = formModel(form && isCalendarFormOf(form, shown) ? form : newCalendarForm(shown, config, hass), {
    own: row.own,
    editable: row.control,
    placeholder: row.own ? '' : stateName(hass, shown.entity),
  });
  return model;
}

function formModel(state, extra) {
  return {
    draft: state.draft,
    errors: state.errors ?? {},
    query: state.query ?? '',
    waiting: Boolean(state.waiting),
    note: state.note ?? null,
    ...extra,
  };
}

/** What is drawn except the typed name (which is written silently), as one comparable text. */
export function calendarsKey(model) {
  if (!model?.form) return JSON.stringify(model);
  const { draft, ...form } = model.form;
  const { name, ...rest } = draft;
  return JSON.stringify([{ ...model, form: null }, form, rest]);
}

// --- Drawing ------------------------------------------------------------------

/** The answer of the last change, at the place `at` it belongs to. */
function answer(doc, note, at) {
  const mine = note?.at === at ? note : null;
  const node = el(doc, 'p', mine?.problem ? 'answer problem' : 'answer', mine?.text ?? '');
  node.setAttribute('role', mine?.problem ? 'alert' : 'status');
  if (mine?.done) node.prepend(icon(doc, 'mdi:check'));
  return node;
}

function wayBack(doc, model, h) {
  const head = el(doc, 'div', 'way-back wide');
  head.append(iconButton(doc, calendarText(model.lang, 'back'), 'mdi:arrow-left', 'back', () => h.back?.(model.parent ?? null)), el(doc, 'h2', 'cut', model.title));
  return head;
}

/** A select in the look of the page, for a row of settings. */
function selectSpan(doc, { label, options, value, focus, disabled, pick }) {
  const wrap = el(doc, 'span', 'select');
  const select = el(doc, 'select');
  select.setAttribute('aria-label', label);
  select.setAttribute('data-focus', focus);
  if (disabled) select.setAttribute('disabled', 'disabled');
  for (const option of options) {
    const node = el(doc, 'option', null, option.text);
    node.value = option.value;
    if (option.value === value) node.setAttribute('selected', 'selected');
    select.append(node);
  }
  select.value = value;
  select.addEventListener('change', () => {
    if (!disabled) pick?.(select.value);
  });
  wrap.append(select, icon(doc, 'mdi:chevron-down'));
  return wrap;
}

/** A select with its name above it, for a form. */
function selectField(doc, label, options, value, focus, disabled, onChange, error) {
  const field = el(doc, 'label', error ? 'field wrong' : 'field');
  const select = el(doc, 'select');
  select.setAttribute('data-focus', focus);
  if (disabled) select.setAttribute('disabled', 'disabled');
  for (const option of options) {
    const node = el(doc, 'option', null, option.text);
    node.value = option.value;
    if (option.value === value) node.setAttribute('selected', 'selected');
    select.append(node);
  }
  select.value = value;
  select.addEventListener('change', () => {
    if (!disabled) onChange?.(select.value);
  });
  field.append(el(doc, 'span', null, label), select);
  if (error) field.append(problem(doc, error));
  return field;
}

function renderList(doc, model, h) {
  const { lang } = model;
  const part = box(doc, calendarText(lang, 'heading'));
  const shown = model.rows.filter((row) => row.shown);
  const hidden = model.rows.filter((row) => !row.shown);
  if (!model.rows.length) part.append(el(doc, 'p', 'small', calendarText(lang, 'none')));
  const lead = (row) =>
    leadRow(doc, { mark: ring(doc, row), name: row.name, small: row.summary, wrap: true, focus: `calendar-${row.entity}`, open: () => h.open?.({ view: 'calendar', entity: row.entity }) });
  for (const row of shown) part.append(lead(row));
  if (hidden.length) {
    part.append(el(doc, 'h3', 'sub', calendarText(lang, 'not_shown')));
    for (const row of hidden) {
      const line = lead(row);
      line.className = 'row pale';
      part.append(line);
    }
  }
  const actions = el(doc, 'div', 'actions');
  actions.append(textButton(doc, calendarText(lang, 'add'), 'button', 'add-calendar', () => h.open?.({ view: 'new' }), { iconName: 'mdi:plus' }));
  // A calendar saved late is not listed yet: its answer stands here.
  part.append(actions, answer(doc, model.note && { ...model.note, at: 'list' }, 'list'));
  const nodes = [part];
  if (model.admin) {
    const more = el(doc, 'div', 'actions wide');
    more.append(textButton(doc, calendarText(lang, 'import_calendar'), 'button plain', 'import-calendar', () => h.integration?.()));
    nodes.push(more);
  }
  return nodes;
}

function renderCalendar(doc, model, h) {
  const { lang, entity, busy } = model;
  const cal = model.calendar;
  const { draft } = cal;
  const text = (key) => calendarText(lang, key);
  const off = busy || !cal.editable;
  const change = (mutate, at) => h.change?.(entity, mutate, at);

  const settings = box(doc, cal.name);
  if (busy) settings.setAttribute('aria-busy', 'true');
  if (!cal.editable) {
    const locked = el(doc, 'p', 'answer notice', text('locked'));
    locked.setAttribute('role', 'status');
    settings.append(locked);
  }
  settings.append(
    leadRow(doc, { mark: ring(doc, cal), name: text(cal.own ? 'looks' : 'looks_foreign'), small: cal.name, focus: 'looks', open: () => h.open?.({ view: 'looks', entity }) }),
    settingRow(
      doc,
      text('person'),
      null,
      selectSpan(doc, {
        label: text('person'),
        options: [{ value: '', text: text('person_none') }, ...model.persons.map((person) => ({ value: person.entity, text: person.name }))],
        value: draft.person,
        focus: 'person',
        disabled: off,
        pick: (value) => change((d) => (d.person = value), 'settings'),
      }),
    ),
    settingRow(doc, text('show'), null, switchButton(doc, { label: text('show'), on: draft.shown, disabled: off, focus: 'show', toggle: (on) => change((d) => (d.shown = on), 'settings') })),
    settingRow(doc, text('order'), text('order_note'), [
      iconButton(doc, text('move_up'), 'mdi:chevron-up', 'move-up', () => h.move?.(-1), off || !cal.position.shown || cal.position.first),
      iconButton(doc, text('move_down'), 'mdi:chevron-down', 'move-down', () => h.move?.(1), off || !cal.position.shown || cal.position.last),
    ]),
    answer(doc, model.note, 'settings'),
  );
  const nodes = [settings];

  if (cal.own) {
    const types = box(doc, text('types'));
    if (busy) types.setAttribute('aria-busy', 'true');
    types.append(el(doc, 'h3', 'sub', text('types')));
    types.append(
      settingRow(
        doc,
        text('types_allowed'),
        null,
        choiceGroup(
          doc,
          text('types_allowed'),
          [
            { value: 'all', text: text('types_all') },
            { value: 'some', text: text('types_some') },
          ],
          draft.limit ? 'some' : 'all',
          'limit',
          (value) => {
            if (off || (value === 'some') === draft.limit) return;
            if (value === 'some' && !cal.types.length) return;
            change((d) => {
              d.limit = value === 'some';
              d.types = d.limit ? cal.types.map((type) => type.key) : [];
              if (d.limit && !d.types.includes(d.default_type)) d.default_type = '';
            }, 'types');
          },
        ),
      ),
    );
    if (draft.limit) {
      const chips = el(doc, 'div', 'chips');
      for (const type of cal.types) {
        const on = draft.types.includes(type.key);
        // Somewhere an event has to fit: the last type stays.
        const last = on && draft.types.length === 1;
        const chip = el(doc, 'button', 'chip', type.name);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(on));
        chip.setAttribute('data-focus', `type-${type.key}`);
        if (off || last) chip.setAttribute('aria-disabled', 'true');
        chip.addEventListener('click', () => {
          if (off || last) return;
          change((d) => {
            d.types = on ? d.types.filter((key) => key !== type.key) : [...d.types, type.key];
            if (!d.types.includes(d.default_type)) d.default_type = '';
          }, 'types');
        });
        chips.append(chip);
      }
      types.append(chips);
      // Only deleted types were left: the calendar stays limited until one is chosen.
      if (!draft.types.length) types.append(el(doc, 'p', 'note', text('types_none')));
    }
    const allowed = draft.limit ? cal.types.filter((type) => draft.types.includes(type.key)) : cal.types;
    types.append(
      settingRow(
        doc,
        text('default_type'),
        text('default_note'),
        selectSpan(doc, {
          label: text('default_type'),
          options: [{ value: '', text: text('default_none') }, ...allowed.map((type) => ({ value: type.key, text: type.name }))],
          value: draft.default_type,
          focus: 'default-type',
          disabled: off,
          pick: (value) => change((d) => (d.default_type = value), 'types'),
        }),
      ),
      answer(doc, model.note, 'types'),
    );
    nodes.push(types);
  } else {
    nodes.push(el(doc, 'p', 'small wide', text('foreign_note')));
  }
  if (cal.own && model.admin) {
    const more = el(doc, 'div', 'actions wide');
    more.append(textButton(doc, text('delete_calendar'), 'button plain', 'delete-calendar', () => h.removeCalendar?.(), { disabled: model.busy }));
    nodes.push(more, answer(doc, model.note, 'delete'));
  }
  return nodes;
}

function renderForm(doc, model, h) {
  const { lang, form } = model;
  const { draft, errors } = form;
  const text = (key) => calendarText(lang, key);
  const isNew = model.view === 'new';
  const off = form.waiting || !form.editable;
  const part = box(doc, model.title);
  if (form.waiting) part.setAttribute('aria-busy', 'true');
  const body = el(doc, 'div', 'form');
  if (!form.editable) {
    const locked = el(doc, 'p', 'answer notice', text('locked'));
    locked.setAttribute('role', 'status');
    body.append(locked);
  }

  const nameField = textField(doc, text(form.own ? 'name' : 'name_on_page'), draft.name, 'name', (value) => h.set?.('name', value, true), errors.name);
  const input = Array.from(nameField.children ?? []).find((node) => String(node.tagName).toLowerCase() === 'input');
  if (input) {
    if (form.placeholder) input.setAttribute('placeholder', form.placeholder);
    if (off) input.setAttribute('disabled', 'disabled');
  }
  if (!form.own) nameField.append(el(doc, 'span', 'small', text('name_note')));
  body.append(nameField);

  if (isNew) {
    body.append(
      selectField(
        doc,
        text('person'),
        [{ value: '', text: text('person_none') }, ...model.persons.map((person) => ({ value: person.entity, text: person.name }))],
        draft.person,
        'person',
        off,
        (value) => h.set?.('person', value),
        errors.person,
      ),
    );
  }

  const symbol = el(doc, 'div', 'field');
  symbol.append(el(doc, 'span', null, text('symbol')), el(doc, 'p', 'small', text('symbol_note')));
  if (form.editable) {
    symbol.append(
      renderSymbolPicker(doc, {
        value: draft.icon,
        color: draft.color,
        lang,
        query: form.query,
        headings: false,
        onChange: (name) => h.set?.('icon', name),
        onSearch: (value) => h.query?.(value),
      }),
    );
  }
  const color = el(doc, 'div', 'field');
  color.append(el(doc, 'span', null, text('color')));
  if (form.editable) {
    color.append(
      renderColorPicker(doc, { value: draft.color, lang, onChange: (hex) => h.set?.('color', hex) }),
      textButton(doc, text('color_clear'), 'button', 'color-clear', () => h.set?.('color', ''), { disabled: !draft.color || off }),
    );
  }
  body.append(symbol, color);

  const actions = el(doc, 'div', 'actions');
  actions.append(textButton(doc, text('cancel'), 'button', 'cancel', () => h.cancel?.()));
  if (form.editable) actions.append(textButton(doc, text('save'), 'button main', 'save', () => h.save?.(), { disabled: off }));
  const note = form.note;
  const status = el(doc, 'p', note?.problem || errors.general ? 'answer problem' : 'answer', note?.text ?? errors.general ?? '');
  status.setAttribute('role', note?.problem || errors.general ? 'alert' : 'status');
  body.append(actions, status);
  part.append(body);
  return [part];
}

/**
 * The page of the area as a list of nodes for the content, the way back
 * first. `handlers`: `back(path)`, `open(page)`, `change(entity, mutate, at)`
 * (`mutate` changes a draft), `move(step)`, `set(prop, value, silent)`,
 * `query(text)`, `save()`, `cancel()`, `integration()`. Every text is set with
 * textContent.
 */
export function renderCalendars(doc, model, handlers = {}) {
  const page = { list: renderList, calendar: renderCalendar, new: renderForm, looks: renderForm }[model.view] ?? renderList;
  return [wayBack(doc, model, handlers), ...page(doc, model, handlers)];
}

export const CALENDARS_STYLE = `
  .row.pale { opacity: .6; }
  .field > [data-focus="color-clear"] { justify-self: start; }
`;
