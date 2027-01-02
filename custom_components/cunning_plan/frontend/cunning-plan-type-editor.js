// The area "Event types" of the tab Setup (issues #121 and #197, ADR-0003,
// ADR-0010): a list that only leads on, one page per type whose settings work
// at once, and forms for the looks, a new type and a field. Every page has an
// address of its own below /setup/types. Plain ES module, no build step
// (ADR-0006); the settings module loads it beside itself. Everything here is
// plain data or nodes: the element in cunning-plan-settings.js holds the state
// and talks to the server. Colors and boxes are those of design.css.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const symbols = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const { calendarLooks, refusedText, textColorOn } = lib;
const { renderSymbolPicker, renderColorPicker } = symbols;

const DOMAIN = 'cunning_plan';

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

/** The kinds a field can have, as the server names them. */
export const FIELD_KINDS = Object.freeze(['text', 'choice', 'person', 'area']);
export const PRESENCE_VALUES = Object.freeze(['away', '', 'home']);

export const EDITOR_TEXTS = {
  en: {
    types_name: 'Event types',
    add_type: 'Add event type',
    new_type: 'New event type',
    types_none: 'No event types yet',
    types_summary: '{count} event types',
    daily_routine: 'Daily routine',
    away_short: 'away',
    home_short: 'at home',
    no_fields: 'No fields',
    looks_name: 'Name, symbol and color',
    name: 'Name',
    fields: 'Fields',
    fields_none: 'No fields yet. A field is something each event can carry, such as a teacher.',
    add_field: 'Add field',
    new_field: 'New field',
    field_name: 'Name of the field',
    field_kind: 'Kind',
    kind_text: 'Text',
    kind_choice: 'Choice',
    kind_person: 'Person',
    kind_area: 'Area',
    options: 'Options, one per line',
    key_note: 'Key for automations: {key}',
    order: 'Order',
    order_note: 'Place among the fields',
    move_up: 'Move up',
    move_down: 'Move down',
    remove_field: 'Remove field',
    remove_note: 'Events keep their values. It asks first.',
    remove_question: 'Remove the field {name}?',
    remove: 'Remove',
    routine_name: 'Daily routine',
    routine_note: 'Summed up in month and list, never asked about in Needs you',
    done_name: 'Done when it is over',
    done_note: 'Nobody has to confirm it',
    presence: 'Presence',
    presence_note: 'What it says about being at home',
    presence_none: 'Says nothing',
    presence_away: 'Away',
    presence_home: 'At home',
    allowed_in: 'Allowed in',
    allowed_note: 'Only calendars that allow certain event types are listed.',
    after_save: 'Fields and the rest you set after saving.',
    delete_type: 'Delete event type',
    delete_question: 'Delete the event type "{name}"?',
    delete_events_0: 'No event has this type. This cannot be undone.',
    delete_events_1: '1 event has this type. It stays, but loses the type’s name, symbol, color and rules. This cannot be undone.',
    delete_events_many: '{count} events have this type. They stay, but lose the type’s name, symbol, color and rules. This cannot be undone.',
    delete_events_unknown: 'Events of this type stay, but lose the type’s name, symbol, color and rules. This cannot be undone.',
    delete_only_in: 'Only this type is allowed in: {calendars}. No event type can be chosen there until you allow another.',
    delete_keep: 'Keep',
    deleted: 'Deleted',
    deleted_late: 'Deleted. Reload the page if the change does not show.',
    deleted_gone: 'It was already deleted.',
    delete_failed: 'Not deleted: {message}',
    symbol_label: 'Symbol',
    color_label: 'Color',
    cancel: 'Cancel',
    save: 'Save',
    back: 'Back',
    saved: 'Saved',
    saving: 'Saving and reloading the calendars…',
    saved_late: 'Saved. Reload the page if the change does not show.',
    leave_question: 'Discard the changes?',
    discard: 'Discard',
    keep: 'Keep editing',
    need_name: 'Give the type a name.',
    field_needs_name: 'Give the field a name.',
    choice_without_options: 'A choice needs at least one option.',
    duplicate_field_key: 'Two fields have the same key.',
    field_key_changed: 'The key of a field stays as it is. Change the name instead.',
    last_type: 'A calendar needs at least one allowed type.',
    default_type_not_allowed: 'This type is the default of a calendar. Choose another default first.',
    unknown_calendar: 'A calendar is gone. Reload the page.',
    denied: 'You may no longer change the settings.',
    refused: 'Not saved: {message}',
  },
  de: {
    types_name: 'Terminarten',
    add_type: 'Terminart hinzufügen',
    new_type: 'Neue Terminart',
    types_none: 'Noch keine Arten',
    types_summary: '{count} Arten',
    daily_routine: 'Alltag',
    away_short: 'unterwegs',
    home_short: 'zuhause',
    no_fields: 'Keine Felder',
    looks_name: 'Name, Symbol und Farbe',
    name: 'Name',
    fields: 'Felder',
    fields_none: 'Noch keine Felder. Ein Feld ist etwas, das jeder Termin tragen kann, etwa eine Lehrperson.',
    add_field: 'Feld hinzufügen',
    new_field: 'Neues Feld',
    field_name: 'Name des Feldes',
    field_kind: 'Art',
    kind_text: 'Text',
    kind_choice: 'Auswahl',
    kind_person: 'Person',
    kind_area: 'Bereich',
    options: 'Optionen, eine pro Zeile',
    key_note: 'Schlüssel für Automationen: {key}',
    order: 'Reihenfolge',
    order_note: 'Platz unter den Feldern',
    move_up: 'Nach oben',
    move_down: 'Nach unten',
    remove_field: 'Feld entfernen',
    remove_note: 'Termine behalten ihre Werte. Vorher wird nachgefragt.',
    remove_question: 'Feld {name} entfernen?',
    remove: 'Entfernen',
    routine_name: 'Alltag',
    routine_note: 'In Monat und Liste zusammengefasst, nie in „Braucht dich“ nachgefragt',
    done_name: 'Erledigt, wenn es vorbei ist',
    done_note: 'Niemand muss es bestätigen',
    presence: 'Anwesenheit',
    presence_note: 'Was der Termin über das Zuhausesein sagt',
    presence_none: 'Sagt nichts',
    presence_away: 'Unterwegs',
    presence_home: 'Zuhause',
    allowed_in: 'Erlaubt in',
    allowed_note: 'Nur Kalender, die bestimmte Terminarten erlauben.',
    after_save: 'Felder und den Rest stellst du nach dem Speichern ein.',
    delete_type: 'Terminart löschen',
    delete_question: 'Die Terminart „{name}“ löschen?',
    delete_events_0: 'Kein Termin hat diese Art. Das lässt sich nicht rückgängig machen.',
    delete_events_1: '1 Termin hat diese Art. Er bleibt, verliert aber Name, Symbol, Farbe und Regeln der Art. Das lässt sich nicht rückgängig machen.',
    delete_events_many: '{count} Termine haben diese Art. Sie bleiben, verlieren aber Name, Symbol, Farbe und Regeln der Art. Das lässt sich nicht rückgängig machen.',
    delete_events_unknown: 'Termine dieser Art bleiben, verlieren aber Name, Symbol, Farbe und Regeln der Art. Das lässt sich nicht rückgängig machen.',
    delete_only_in: 'Nur diese Art ist erlaubt in: {calendars}. Dort lässt sich keine Terminart wählen, bis du eine andere erlaubst.',
    delete_keep: 'Behalten',
    deleted: 'Gelöscht',
    deleted_late: 'Gelöscht. Lade die Seite neu, wenn die Änderung nicht erscheint.',
    deleted_gone: 'Das war schon gelöscht.',
    delete_failed: 'Nicht gelöscht: {message}',
    symbol_label: 'Symbol',
    color_label: 'Farbe',
    cancel: 'Abbrechen',
    save: 'Speichern',
    back: 'Zurück',
    saved: 'Gespeichert',
    saving: 'Wird gespeichert, die Kalender werden neu geladen…',
    saved_late: 'Gespeichert. Lade die Seite neu, wenn die Änderung nicht erscheint.',
    leave_question: 'Änderungen verwerfen?',
    discard: 'Verwerfen',
    keep: 'Weiter bearbeiten',
    need_name: 'Gib der Art einen Namen.',
    field_needs_name: 'Gib dem Feld einen Namen.',
    choice_without_options: 'Eine Auswahl braucht mindestens eine Option.',
    duplicate_field_key: 'Zwei Felder haben denselben Schlüssel.',
    field_key_changed: 'Der Schlüssel eines Feldes bleibt. Ändere stattdessen den Namen.',
    last_type: 'Ein Kalender braucht mindestens eine erlaubte Art.',
    default_type_not_allowed: 'Diese Art ist der Standard eines Kalenders. Wähle zuerst einen anderen Standard.',
    unknown_calendar: 'Ein Kalender ist weg. Lade die Seite neu.',
    denied: 'Du darfst die Einstellungen nicht mehr ändern.',
    refused: 'Nicht gespeichert: {message}',
  },
};

export function editorText(lang, key, vars = {}) {
  const text = EDITOR_TEXTS[lang]?.[key] ?? EDITOR_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

// --- The list -----------------------------------------------------------------

/** The gray line of a type: "Daily routine · Subject · Room · away", or "No fields". */
export function typeSummary(type, lang) {
  const parts = [];
  if (type?.daily_routine) parts.push(editorText(lang, 'daily_routine'));
  for (const field of type?.fields ?? []) parts.push(field.name || field.key);
  if (type?.presence === 'away') parts.push(editorText(lang, 'away_short'));
  if (type?.presence === 'home') parts.push(editorText(lang, 'home_short'));
  return parts.length ? parts.join(' · ') : editorText(lang, 'no_fields');
}

export function typeRows(config, lang) {
  return Object.values(config?.types ?? {}).map((type) => ({
    key: type.key,
    name: type.name || type.key,
    icon: type.icon || 'mdi:calendar',
    color: type.color || null,
    summary: typeSummary(type, lang),
  }));
}

/** The one gray line of the area. */
export function typesSectionSummary(config, lang) {
  const count = Object.keys(config?.types ?? {}).length;
  return count ? editorText(lang, 'types_summary', { count }) : editorText(lang, 'types_none');
}

// --- The draft ----------------------------------------------------------------

/** How the card shows each calendar of the config: picture or initial, symbol and color. */
export function calendarPictures(config, hass) {
  const ids = [...new Set([...(config?.order ?? []), ...Object.keys(config?.calendars ?? {}), ...Object.keys(config?.foreign ?? {})])];
  return calendarLooks(
    ids.map((entity) => ({ entity })),
    config?.calendars ?? {},
    hass,
    config?.foreign ?? {},
  );
}

/**
 * The calendars that limit their types, each with whether it allows `key`.
 * `control` false: the user may read it but not change it.
 */
export function limitedCalendars(config, key = null) {
  return Object.entries(config?.calendars ?? {})
    .filter(([, calendar]) => calendar.limited ?? (calendar.types ?? []).length > 0)
    .map(([entity, calendar]) => ({
      entity,
      name: calendar.name || entity,
      icon: calendar.icon || 'mdi:calendar',
      control: calendar.control !== false,
      allowed: key != null && (calendar.types ?? []).includes(key),
    }));
}

function cleanField(field) {
  const kind = FIELD_KINDS.includes(field.kind) ? field.kind : 'text';
  return {
    key: field.key || null,
    name: String(field.name ?? ''),
    kind,
    options: kind === 'choice' ? (field.options ?? []).map(String) : [],
  };
}

/** An empty draft of a new type: every limited calendar the user may change is on. */
export function newDraft(config) {
  return {
    key: null,
    name: '',
    icon: '',
    color: '',
    auto_done: false,
    daily_routine: false,
    presence: '',
    fields: [],
    allow: Object.fromEntries(limitedCalendars(config).map((cal) => [cal.entity, cal.control])),
  };
}

/** The draft of a stored type: what every change starts from. */
export function draftFromType(type, config) {
  return {
    key: type.key,
    name: type.name ?? '',
    icon: type.icon ?? '',
    color: type.color ?? '',
    auto_done: Boolean(type.auto_done),
    daily_routine: Boolean(type.daily_routine),
    presence: type.presence === 'away' || type.presence === 'home' ? type.presence : '',
    fields: (type.fields ?? []).map(cleanField),
    allow: Object.fromEntries(limitedCalendars(config, type.key).map((cal) => [cal.entity, cal.allowed])),
  };
}

function savedFields(draft) {
  return draft.fields.map((field) => {
    const row = cleanField(field);
    return {
      ...row,
      name: row.name.trim(),
      options: row.kind === 'choice' ? row.options.map((text) => text.trim()).filter(Boolean) : [],
    };
  });
}

/** Whether the draft differs from what `original` is. */
export function isDirty(draft, original) {
  if (!draft) return false;
  return JSON.stringify(draft) !== JSON.stringify(original ?? null);
}

function sentField(row) {
  return { ...(row.key ? { key: row.key } : {}), name: row.name, kind: row.kind, options: row.options };
}

/**
 * The cunning_plan/type/save message of a draft, with only what changed, or
 * null if nothing but the calendars' switches moved. `original` is null for a
 * new type, which sends everything that is set and always `allow_in`.
 */
export function typeSaveMessage(draft, original) {
  const message = { type: `${DOMAIN}/type/save` };
  const fresh = !original || draft.key == null;
  if (!fresh) message.key = draft.key;
  const name = draft.name.trim();
  if (fresh || name !== original.name) message.name = name;
  for (const prop of ['icon', 'color']) {
    const value = String(draft[prop] ?? '');
    if (fresh ? value : value !== String(original[prop] ?? '')) message[prop] = value || null;
  }
  for (const prop of ['auto_done', 'daily_routine']) {
    if (fresh ? draft[prop] : draft[prop] !== original[prop]) message[prop] = draft[prop];
  }
  if (fresh ? draft.presence : draft.presence !== original.presence) message.presence = draft.presence || null;
  const fields = savedFields(draft);
  if (fresh ? fields.length : JSON.stringify(fields) !== JSON.stringify(savedFields(original))) {
    message.fields = fields.map(sentField);
  }
  const allow = Object.entries(draft.allow ?? {})
    .filter(([entity, on]) => on && (fresh || !original?.allow?.[entity]))
    .map(([entity]) => entity);
  if (fresh || allow.length) message.allow_in = allow;
  if (!fresh && Object.keys(message).length === 2 && !allow.length) return null;
  return message;
}

/** Whether the stored `type` (as cunning_plan/config has it) already shows what `message` saved. */
export function typeMatches(type, message) {
  if (!type) return false;
  for (const prop of ['name', 'icon', 'color', 'presence']) {
    if (prop in message && (type[prop] || null) !== (message[prop] || null)) return false;
  }
  for (const prop of ['auto_done', 'daily_routine']) {
    if (prop in message && Boolean(type[prop]) !== message[prop]) return false;
  }
  if ('fields' in message) {
    const shape = (rows) => JSON.stringify(rows.map((row) => [row.name, row.kind, row.kind === 'choice' ? (row.options ?? []) : []]));
    if (shape(type.fields ?? []) !== shape(message.fields)) return false;
  }
  return true;
}

/** The calendars a stored type is taken out of, as cunning_plan/calendar/save messages. */
export function removalMessages(draft, original, config) {
  if (!original || draft.key == null) return [];
  return Object.entries(draft.allow ?? {})
    .filter(([entity, on]) => !on && original.allow?.[entity])
    .map(([entity]) => ({
      type: `${DOMAIN}/calendar/save`,
      entity_id: entity,
      types: (config?.calendars?.[entity]?.types ?? []).filter((key) => key !== draft.key),
    }));
}

/** Errors found before asking the server: `{name, fields: {index: text}, allow}` with texts. */
export function validateDraft(draft, config, lang) {
  const errors = { fields: {} };
  if (!draft.name.trim()) errors.name = editorText(lang, 'need_name');
  savedFields(draft).forEach((field, index) => {
    if (!field.name) errors.fields[index] = editorText(lang, 'field_needs_name');
    else if (field.kind === 'choice' && !field.options.length) errors.fields[index] = editorText(lang, 'choice_without_options');
  });
  for (const [entity, on] of Object.entries(draft.allow ?? {})) {
    const calendar = config?.calendars?.[entity];
    const types = calendar?.types ?? [];
    if (on || !draft.key || !types.includes(draft.key)) continue;
    // A limited calendar without any type would allow every type.
    if (types.length === 1) errors.allow = editorText(lang, 'last_type');
    else if (calendar.default_type === draft.key) errors.allow = editorText(lang, 'default_type_not_allowed');
  }
  return errors;
}

export function hasErrors(errors) {
  return Boolean(errors?.name || errors?.allow || errors?.general || errors?.fieldsGeneral || Object.keys(errors?.fields ?? {}).length);
}

/** Put the server's refusal at the place it belongs to: `{name|fields|allow|general}`. */
export function serverErrors(error, draft, lang) {
  const code = error?.code;
  const message = String(error?.message ?? '');
  if (code === 'choice_without_options') {
    const at = savedFields(draft).findIndex((field) => field.kind === 'choice' && !field.options.length);
    const text = editorText(lang, 'choice_without_options');
    return at >= 0 ? { fields: { [at]: text } } : { fieldsGeneral: text, fields: {} };
  }
  if (code === 'duplicate_field_key' || code === 'field_key_changed') {
    return { fieldsGeneral: editorText(lang, code), fields: {} };
  }
  if (code === 'default_type_not_allowed' || code === 'unknown_calendar') return { allow: editorText(lang, code), fields: {} };
  if (/Not allowed to change [a-z_]+\./.test(message)) {
    return { allow: refusedText(error, lang, (message) => editorText(lang, 'refused', { message })), fields: {} };
  }
  if (code === 'invalid_format' && /name/i.test(message)) {
    return { name: refusedText(error, lang, (message) => editorText(lang, 'refused', { message })), fields: {} };
  }
  return { general: refusedText(error, lang, (message) => editorText(lang, 'refused', { message })), fields: {} };
}

/** Any one text of `errors` (the first that is set), for a place that shows only one. */
export function firstError(errors) {
  return errors?.general ?? errors?.allow ?? errors?.name ?? errors?.fieldsGeneral ?? Object.values(errors?.fields ?? {})[0] ?? null;
}

// --- The pages ----------------------------------------------------------------

const LIST = Object.freeze({ view: 'list' });
/** The pages that are forms: nothing is saved before Save. */
export const FORM_VIEWS = Object.freeze(['new', 'looks', 'field']);

function decoded(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/**
 * The page of the area the address names: `/setup/types` the list,
 * `/setup/types/new`, `/setup/types/<key>`, `/setup/types/<key>/looks`,
 * `/setup/types/<key>/field/new` and `/setup/types/<key>/field/<field key>`.
 * Anything else is the list.
 */
export function typePageFromRoute(route) {
  const parts = String(route?.path ?? '')
    .split('/')
    .filter(Boolean)
    .map(decoded);
  if (parts[0] !== 'setup' || parts[1] !== 'types') return LIST;
  const [key, sub, field, ...more] = parts.slice(2);
  if (key == null) return LIST;
  if (sub == null) return key === 'new' ? { view: 'new' } : { view: 'type', key };
  if (sub === 'looks' && field == null) return { view: 'looks', key };
  if (sub === 'field' && field != null && !more.length) return { view: 'field', key, field: field === 'new' ? null : field };
  return LIST;
}

/** The page as it can be shown with `config`: one that names a missing type or field is the list. */
export function resolveTypePage(page, config) {
  if (!page || page.view === 'list' || page.view === 'new') return page ?? LIST;
  const type = config?.types?.[page.key];
  if (!type) return LIST;
  if (page.view === 'field' && page.field != null && !(type.fields ?? []).some((field) => field.key === page.field)) return LIST;
  return page;
}

/** The address of a page below /setup, as the element's onNavigate takes it. */
export function typePath(page) {
  const key = encodeURIComponent(page?.key ?? '');
  if (page?.view === 'new') return 'types/new';
  if (page?.view === 'type') return `types/${key}`;
  if (page?.view === 'looks') return `types/${key}/looks`;
  if (page?.view === 'field') return `types/${key}/field/${page.field == null ? 'new' : encodeURIComponent(page.field)}`;
  return 'types';
}

/** Where the way back of a page leads: null is the overview. */
export function parentPath(page) {
  if (!page || page.view === 'list') return null;
  if (page.view === 'new' || page.view === 'type') return 'types';
  return `types/${encodeURIComponent(page.key)}`;
}

/** Whether the open form `editor` is the one of `page`. */
export function isFormOf(editor, page) {
  return Boolean(editor && page && editor.view === page.view && editor.key === (page.key ?? null) && editor.field === (page.field ?? null));
}

/** What a form starts from: a whole new type, the looks of a type, or one field. */
export function formDraft(page, config) {
  if (page.view === 'new') return newDraft(config);
  const type = config?.types?.[page.key];
  if (page.view === 'looks') return { name: type?.name ?? '', icon: type?.icon ?? '', color: type?.color ?? '' };
  const field = page.field == null ? null : (type?.fields ?? []).find((row) => row.key === page.field);
  return field ? cleanField(field) : { key: null, name: '', kind: 'text', options: [] };
}

/** The state of a fresh form of `page`. */
export function newForm(page, config) {
  const draft = formDraft(page, config);
  return {
    view: page.view,
    key: page.key ?? null,
    field: page.field ?? null,
    draft,
    original: JSON.parse(JSON.stringify(draft)),
    errors: { fields: {} },
    query: '',
    waiting: false,
    note: null,
  };
}

/**
 * The whole type a form saves: `full` is what is sent, `stored` what the
 * server has (null for a new type), `index` the place of the field.
 */
export function formTypeDraft(form, config) {
  if (form.view === 'new') return { full: form.draft, stored: null, index: -1 };
  const type = config?.types?.[form.key];
  if (!type) return null;
  const stored = draftFromType(type, config);
  const full = draftFromType(type, config);
  let index = -1;
  if (form.view === 'looks') {
    Object.assign(full, { name: form.draft.name, icon: form.draft.icon, color: form.draft.color });
  } else {
    const row = { ...cleanField(form.draft), key: form.field ?? null };
    index = form.field == null ? -1 : full.fields.findIndex((field) => field.key === form.field);
    if (index < 0) {
      full.fields.push(row);
      index = full.fields.length - 1;
    } else full.fields[index] = row;
  }
  return { full, stored, index };
}

/**
 * The errors of a whole type as a form shows them: `{name, field, allow,
 * general}`, each where the form has a place for it, the rest in general.
 */
export function formErrors(errors, view, index = -1) {
  const out = {};
  const rest = [];
  if (errors?.general) rest.push(errors.general);
  if (errors?.name) {
    if (view === 'field') rest.push(errors.name);
    else out.name = errors.name;
  }
  if (view === 'field' && (errors?.fields?.[index] ?? errors?.fieldsGeneral)) out.field = errors.fields?.[index] ?? errors.fieldsGeneral;
  else if (errors?.fieldsGeneral) rest.push(errors.fieldsGeneral);
  for (const [at, text] of Object.entries(errors?.fields ?? {})) {
    if (Number(at) !== index) rest.push(text);
  }
  if (errors?.allow) {
    if (view === 'new') out.allow = errors.allow;
    else rest.push(errors.allow);
  }
  if (rest.length) out.general = rest[0];
  return out;
}

function calendarRows(config, hass, key, allow) {
  const limited = limitedCalendars(config, key);
  const looks = limited.length ? calendarPictures(config, hass) : {};
  return limited.map((cal) => {
    const look = looks[cal.entity];
    return {
      ...cal,
      on: Boolean(allow?.[cal.entity]),
      picture: look?.picture ?? null,
      initial: look?.initial ?? '',
      color: look?.color ?? null,
    };
  });
}

/**
 * Everything the area shows, as plain data. `page` is the page the address
 * names; `form` the state of the open form (see newForm); `busy` a change
 * of the type page being saved (`{ key, draft }`: what the controls show
 * meanwhile); `note` what came of the last change (`{ at, text, problem, done }`).
 */
export function typesModel({ config, hass, lang, page = LIST, form = null, busy = null, note = null, admin = false }) {
  const shown = resolveTypePage(page, config);
  const type = shown.key != null ? config?.types?.[shown.key] : null;
  const model = {
    lang,
    view: shown.view,
    key: shown.key ?? null,
    field: shown.field ?? null,
    parent: parentPath(shown),
    busy: Boolean(busy),
    note: note ?? null,
    admin: Boolean(admin),
    title: editorText(lang, 'types_name'),
  };
  if (shown.view === 'list') {
    model.rows = typeRows(config, lang);
    return model;
  }
  // The settings show what is being saved, so a control moves at once.
  const draft = type ? (busy?.key === type.key ? busy.draft : draftFromType(type, config)) : null;
  if (shown.view === 'type') {
    model.title = type.name || type.key;
    model.type = {
      name: type.name || type.key,
      icon: type.icon || 'mdi:calendar',
      color: type.color || null,
      daily_routine: draft.daily_routine,
      auto_done: draft.auto_done,
      presence: draft.presence,
      fields: draft.fields.map((field) => ({ key: field.key, name: field.name || field.key, kind: editorText(lang, `kind_${field.kind}`) })),
      calendars: calendarRows(config, hass, type.key, draft.allow),
    };
    return model;
  }
  const state = isFormOf(form, shown) ? form : newForm(shown, config);
  model.form = {
    draft: state.draft,
    errors: state.errors ?? {},
    query: state.query ?? '',
    waiting: Boolean(state.waiting),
    note: state.note ?? null,
  };
  if (shown.view === 'new') {
    model.title = editorText(lang, 'new_type');
    model.form.calendars = calendarRows(config, hass, null, state.draft.allow);
  } else if (shown.view === 'looks') {
    model.title = editorText(lang, 'looks_name');
  } else {
    const stored = shown.field == null ? null : (type.fields ?? []).find((field) => field.key === shown.field);
    model.title = stored ? stored.name || stored.key : editorText(lang, 'new_field');
    if (stored) {
      const index = draft.fields.findIndex((field) => field.key === shown.field);
      model.position = { first: index <= 0, last: index === draft.fields.length - 1 };
    }
  }
  return model;
}

/** What is drawn except the typed texts (which are written silently), as one comparable text. */
export function typesKey(model) {
  if (!model?.form) return JSON.stringify(model);
  const { draft, ...form } = model.form;
  const { name, options, ...rest } = draft;
  return JSON.stringify([{ ...model, form: null }, form, rest]);
}

// --- Drawing ------------------------------------------------------------------

export function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function icon(doc, name) {
  const node = el(doc, 'ha-icon', 'symbol');
  node.setAttribute('icon', name);
  return node;
}

export function badge(doc, iconName, color) {
  const node = el(doc, 'span', 'round');
  node.append(icon(doc, iconName || 'mdi:calendar'));
  if (color) {
    node.style?.setProperty?.('background', color);
    node.style?.setProperty?.('color', textColorOn(color) || '#ffffff');
  }
  return node;
}

/** A calendar as everywhere: the person's picture (the initial if it does not load) in a ring of its color, else its symbol. */
export function ring(doc, row) {
  const node = el(doc, 'span', 'round ring');
  if (row.color) node.style?.setProperty?.('border-color', row.color);
  if (row.picture) {
    const img = el(doc, 'img');
    img.setAttribute('src', row.picture);
    img.setAttribute('alt', '');
    // A picture that does not load leaves the letter, when there is one.
    if (row.initial) img.addEventListener('error', () => node.replaceChildren(el(doc, 'span', 'initial', row.initial)));
    node.append(img);
  } else if (row.initial) {
    node.append(el(doc, 'span', 'initial', row.initial));
  } else {
    node.append(icon(doc, row.icon));
    if (row.color) node.style?.setProperty?.('color', row.color);
  }
  return node;
}

export function iconButton(doc, label, iconName, focus, onClick, disabled = false) {
  const button = el(doc, 'button', 'button round-only');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.setAttribute('data-focus', focus);
  if (disabled) button.setAttribute('aria-disabled', 'true');
  button.append(icon(doc, iconName));
  button.addEventListener('click', () => {
    if (!disabled) onClick?.();
  });
  return button;
}

export function textButton(doc, text, className, focus, onClick, { iconName = null, disabled = false } = {}) {
  const button = el(doc, 'button', className);
  button.type = 'button';
  button.setAttribute('data-focus', focus);
  if (iconName) button.append(icon(doc, iconName));
  button.append(text);
  if (disabled) button.setAttribute('aria-disabled', 'true');
  button.addEventListener('click', () => {
    if (!disabled) onClick?.();
  });
  return button;
}

export function problem(doc, text, role = 'alert') {
  const node = el(doc, 'p', text ? 'answer problem' : 'answer', text ?? '');
  // Present before its text comes, so a screen reader announces the change.
  node.setAttribute('role', text ? role : 'status');
  return node;
}

export function switchRow(doc, { label, note, on, disabled, focus, toggle, mark = null }) {
  const line = el(doc, 'div', 'row');
  if (mark) line.append(mark);
  const words = el(doc, 'span', 'text');
  words.append(el(doc, 'strong', 'cut', label));
  if (note) words.append(el(doc, 'span', 'small', note));
  line.append(words, switchButton(doc, { label, on, disabled, focus, toggle }));
  return line;
}

export function switchButton(doc, { label, on, disabled, focus, toggle }) {
  const button = el(doc, 'button', 'switch');
  button.type = 'button';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(Boolean(on)));
  button.setAttribute('aria-label', label);
  button.setAttribute('data-focus', focus);
  if (disabled) button.setAttribute('aria-disabled', 'true');
  button.addEventListener('click', () => {
    if (!disabled) toggle?.(!on);
  });
  return button;
}

export function choiceGroup(doc, label, options, value, group, pick) {
  const node = el(doc, 'div', 'choice');
  node.setAttribute('role', 'radiogroup');
  node.setAttribute('aria-label', label);
  for (const option of options) {
    const button = el(doc, 'button', null, option.text);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(option.value === value));
    button.setAttribute('tabindex', option.value === value ? '0' : '-1');
    button.setAttribute('data-focus', `${group}-${option.value || 'none'}`);
    button.addEventListener('click', () => pick?.(option.value));
    node.append(button);
  }
  node.addEventListener('keydown', (ev) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    ev.preventDefault?.();
    const at = options.findIndex((option) => option.value === value);
    pick?.(options[(Math.max(at, 0) + step + options.length) % options.length].value);
  });
  return node;
}

export function textField(doc, label, value, focus, onInput, error) {
  const field = el(doc, 'label', error ? 'field wrong' : 'field');
  const input = el(doc, 'input');
  input.type = 'text';
  input.value = value;
  input.setAttribute('data-focus', focus);
  input.addEventListener('input', () => onInput?.(input.value));
  field.append(el(doc, 'span', null, label), input);
  if (error) field.append(problem(doc, error));
  return field;
}

export function group(doc, className, label) {
  const box = el(doc, 'section', className);
  if (label) {
    const title = el(doc, 'h3', null, label);
    box.append(title);
  }
  return box;
}

/** One line of a setting: its name, a gray note, and the control at the right. */
export function settingRow(doc, name, small, control, mark = null) {
  const line = el(doc, 'div', 'row setting');
  if (mark) line.append(mark);
  const words = el(doc, 'span', 'text');
  words.append(name, ...(small ? [el(doc, 'span', 'small', small)] : []));
  const end = el(doc, 'span', 'control');
  end.append(...(Array.isArray(control) ? control : [control]));
  line.append(words, end);
  return line;
}

/** A button row that leads on: an optional mark, the name, a gray line (cut, or `wrap`) and a chevron. */
export function leadRow(doc, { mark = null, name, small, focus, open, wrap = false }) {
  const row = el(doc, 'button', 'row');
  row.type = 'button';
  row.setAttribute('data-focus', focus);
  const words = el(doc, 'span', 'text');
  words.append(el(doc, 'span', 'cut', name), el(doc, 'span', wrap ? 'small' : 'small cut', small));
  if (mark) row.append(mark);
  row.append(words, icon(doc, 'mdi:chevron-right'));
  row.addEventListener('click', () => open?.());
  return row;
}

/** The answer of the last change, at the place `at` it belongs to. */
export function answer(doc, note, at) {
  const mine = note?.at === at ? note : null;
  const node = el(doc, 'p', mine?.problem ? 'answer problem' : 'answer', mine?.text ?? '');
  node.setAttribute('role', mine?.problem ? 'alert' : 'status');
  if (mine?.done) node.prepend(icon(doc, 'mdi:check'));
  return node;
}

function wayBack(doc, model, h) {
  const head = el(doc, 'div', 'way-back wide');
  head.append(iconButton(doc, editorText(model.lang, 'back'), 'mdi:arrow-left', 'back', () => h.back?.(model.parent ?? null)), el(doc, 'h2', 'cut', model.title));
  return head;
}

export function box(doc, label) {
  const node = el(doc, 'section', 'box wide types');
  if (label) node.setAttribute('aria-label', label);
  return node;
}

function renderList(doc, model, h) {
  const { lang } = model;
  const part = box(doc, editorText(lang, 'types_name'));
  if (!model.rows.length) part.append(el(doc, 'p', 'small', editorText(lang, 'types_none')));
  for (const row of model.rows) {
    part.append(leadRow(doc, { mark: badge(doc, row.icon, row.color), name: row.name, small: row.summary, focus: `type-${row.key}`, open: () => h.open?.({ view: 'type', key: row.key }) }));
  }
  const actions = el(doc, 'div', 'actions');
  actions.append(textButton(doc, editorText(lang, 'add_type'), 'button', 'add-type', () => h.open?.({ view: 'new' }), { iconName: 'mdi:plus' }));
  // A type saved late is not listed yet: its answer stands here.
  part.append(actions, answer(doc, model.note && { ...model.note, at: 'list' }, 'list'));
  return [part];
}

function presenceSelect(doc, lang, value, disabled, pick) {
  const wrap = el(doc, 'span', 'select');
  const select = el(doc, 'select');
  select.setAttribute('aria-label', editorText(lang, 'presence'));
  select.setAttribute('data-focus', 'presence');
  if (disabled) select.setAttribute('disabled', 'disabled');
  for (const option of PRESENCE_VALUES) {
    const node = el(doc, 'option', null, editorText(lang, `presence_${option || 'none'}`));
    node.value = option;
    if (option === value) node.setAttribute('selected', 'selected');
    select.append(node);
  }
  select.value = value;
  select.addEventListener('change', () => {
    if (!disabled) pick?.(select.value);
  });
  wrap.append(select, icon(doc, 'mdi:chevron-down'));
  return wrap;
}

function renderType(doc, model, h) {
  const { lang, type, key, busy } = model;
  const text = (name) => editorText(lang, name);
  const change = (patch, at) => h.change?.(key, patch, at);

  const settings = box(doc, type.name);
  if (busy) settings.setAttribute('aria-busy', 'true');
  settings.append(
    leadRow(doc, { mark: badge(doc, type.icon, type.color), name: text('looks_name'), small: type.name, focus: 'looks', open: () => h.open?.({ view: 'looks', key }) }),
    settingRow(doc, text('routine_name'), text('routine_note'), switchButton(doc, { label: text('routine_name'), on: type.daily_routine, disabled: busy, focus: 'routine', toggle: (on) => change({ daily_routine: on }, 'settings') })),
    settingRow(doc, text('done_name'), text('done_note'), switchButton(doc, { label: text('done_name'), on: type.auto_done, disabled: busy, focus: 'auto-done', toggle: (on) => change({ auto_done: on }, 'settings') })),
    settingRow(doc, text('presence'), text('presence_note'), presenceSelect(doc, lang, type.presence, busy, (value) => change({ presence: value }, 'settings'))),
    answer(doc, model.note, 'settings'),
  );

  const fields = box(doc, text('fields'));
  fields.append(el(doc, 'h3', 'sub', text('fields')));
  if (!type.fields.length) fields.append(el(doc, 'p', 'small', text('fields_none')));
  for (const field of type.fields) {
    fields.append(leadRow(doc, { name: field.name, small: field.kind, focus: `field-${field.key}`, open: () => h.open?.({ view: 'field', key, field: field.key }) }));
  }
  const add = el(doc, 'div', 'actions');
  add.append(textButton(doc, text('add_field'), 'button', 'add-field', () => h.open?.({ view: 'field', key, field: null }), { iconName: 'mdi:plus' }));
  fields.append(add, answer(doc, model.note, 'fields'));

  const nodes = [settings, fields];
  if (type.calendars.length) {
    const allowed = box(doc, text('allowed_in'));
    allowed.append(el(doc, 'h3', 'sub', text('allowed_in')), el(doc, 'p', 'small', text('allowed_note')));
    for (const cal of type.calendars) {
      allowed.append(
        settingRow(
          doc,
          cal.name,
          null,
          switchButton(doc, { label: cal.name, on: cal.on, disabled: busy || !cal.control, focus: `allow-${cal.entity}`, toggle: (on) => change({ allow: { [cal.entity]: on } }, 'allow') }),
          ring(doc, cal),
        ),
      );
    }
    allowed.append(answer(doc, model.note, 'allow'));
    // Side by side, each half the width; design.css puts them in one column where there is no room.
    fields.className = allowed.className = 'box types';
    nodes.push(allowed);
  }
  if (model.admin) {
    const more = el(doc, 'div', 'actions wide');
    more.append(textButton(doc, text('delete_type'), 'button plain', 'delete-type', () => h.removeType?.(), { disabled: busy }));
    nodes.push(more, answer(doc, model.note, 'delete'));
  }
  return nodes;
}

function formActions(doc, lang, form, h) {
  const actions = el(doc, 'div', 'actions');
  actions.append(
    textButton(doc, editorText(lang, 'cancel'), 'button', 'cancel', () => h.cancel?.()),
    textButton(doc, editorText(lang, 'save'), 'button main', 'save', () => h.save?.(), { disabled: form.waiting }),
  );
  const note = form.note;
  const status = el(doc, 'p', note?.problem || form.errors.general ? 'answer problem' : 'answer', note?.text ?? form.errors.general ?? '');
  status.setAttribute('role', note?.problem || form.errors.general ? 'alert' : 'status');
  return [actions, status];
}

function renderTypeForm(doc, model, h) {
  const { lang, form } = model;
  const { draft, errors } = form;
  const text = (name) => editorText(lang, name);
  const part = box(doc, model.title);
  if (form.waiting) part.setAttribute('aria-busy', 'true');
  const body = el(doc, 'div', 'form');
  const symbol = el(doc, 'div', 'field');
  symbol.append(
    el(doc, 'span', null, text('symbol_label')),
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
  const color = el(doc, 'div', 'field');
  color.append(el(doc, 'span', null, text('color_label')), renderColorPicker(doc, { value: draft.color, lang, onChange: (hex) => h.set?.('color', hex) }));
  body.append(textField(doc, text('name'), draft.name, 'name', (value) => h.set?.('name', value, true), errors.name), symbol, color);
  if (model.view === 'new') {
    if (form.calendars.length) {
      const allowed = el(doc, 'div', 'allowed');
      allowed.append(el(doc, 'h3', 'sub', text('allowed_in')));
      for (const cal of form.calendars) {
        allowed.append(
          settingRow(
            doc,
            cal.name,
            null,
            switchButton(doc, { label: cal.name, on: cal.on, disabled: !cal.control || form.waiting, focus: `allow-${cal.entity}`, toggle: (on) => h.allow?.(cal.entity, on) }),
            ring(doc, cal),
          ),
        );
      }
      allowed.append(problem(doc, errors.allow));
      body.append(allowed);
    }
    body.append(el(doc, 'p', 'small', text('after_save')));
  }
  body.append(...formActions(doc, lang, form, h));
  part.append(body);
  return [part];
}

function renderFieldForm(doc, model, h) {
  const { lang, form } = model;
  const { draft, errors } = form;
  const text = (name) => editorText(lang, name);
  const part = box(doc, model.title);
  if (form.waiting) part.setAttribute('aria-busy', 'true');
  const body = el(doc, 'div', 'form');
  // A missing name is marked at the name, every other refusal at the options.
  const unnamed = errors.field && !draft.name.trim() ? errors.field : null;
  const name = textField(doc, text('field_name'), draft.name, 'field-name', (value) => h.fieldSet?.('name', value, true), unnamed);
  if (draft.key) name.append(el(doc, 'span', 'small', editorText(lang, 'key_note', { key: draft.key })));
  const kind = el(doc, 'label', 'field');
  const select = el(doc, 'select');
  select.setAttribute('data-focus', 'field-kind');
  for (const value of FIELD_KINDS) {
    const option = el(doc, 'option', null, text(`kind_${value}`));
    option.value = value;
    if (value === draft.kind) option.setAttribute('selected', 'selected');
    select.append(option);
  }
  select.value = draft.kind;
  select.addEventListener('change', () => h.fieldSet?.('kind', select.value));
  kind.append(el(doc, 'span', null, text('field_kind')), select);
  body.append(name, kind);
  const other = errors.field && !unnamed ? errors.field : null;
  if (draft.kind === 'choice') {
    const options = el(doc, 'label', other ? 'field wrong' : 'field');
    const area = el(doc, 'textarea');
    area.value = draft.options.join('\n');
    area.setAttribute('rows', '4');
    area.setAttribute('data-focus', 'field-options');
    area.addEventListener('input', () => h.fieldSet?.('options', String(area.value).split('\n'), true));
    options.append(el(doc, 'span', null, text('options')), area);
    if (other) options.append(problem(doc, other));
    body.append(options);
  } else if (other) body.append(problem(doc, other));
  body.append(...formActions(doc, lang, form, h));
  part.append(body);
  const nodes = [part];
  if (model.position) {
    const order = box(doc, text('order'));
    if (model.busy) order.setAttribute('aria-busy', 'true');
    order.append(
      settingRow(doc, text('order'), text('order_note'), [
        iconButton(doc, text('move_up'), 'mdi:chevron-up', 'field-up', () => h.move?.(-1), model.busy || model.position.first),
        iconButton(doc, text('move_down'), 'mdi:chevron-down', 'field-down', () => h.move?.(1), model.busy || model.position.last),
      ]),
    );
    const actions = el(doc, 'div', 'actions');
    actions.append(textButton(doc, text('remove_field'), 'button danger', 'field-remove', () => h.remove?.(), { disabled: model.busy }));
    order.append(actions, el(doc, 'p', 'small', text('remove_note')), answer(doc, model.note, 'order'));
    nodes.push(order);
  }
  return nodes;
}

/**
 * The page of the area as a list of nodes for the content, the way back
 * first. `handlers`: `back(path)`, `open(page)`, `change(key, patch, at)`,
 * `move(step)`, `remove()`, `set(prop, value, silent)`, `query(text)`,
 * `fieldSet(prop, value, silent)`, `allow(entity, on)`, `save()`, `cancel()`,
 * `integration()`. Every text is set with textContent.
 */
export function renderTypes(doc, model, handlers = {}) {
  const page = { list: renderList, type: renderType, new: renderTypeForm, looks: renderTypeForm, field: renderFieldForm }[model.view] ?? renderList;
  return [wayBack(doc, model, handlers), ...page(doc, model, handlers)];
}

// Only what the areas need besides design.css and the pickers' styles.
export const TYPES_STYLE = `
  h3.sub { font-size: 16px; }
  .field { margin-bottom: 4px; }
  .actions + .small { margin-top: var(--s2); }
  .field .input.lines { white-space: pre-line; padding-block: var(--s2); }
  .box.types > h3.sub { margin-bottom: var(--s2); }
  .box.types > .actions { margin-top: var(--s2); }
  .types .cp-symbols input[type=search] { width: 100%; border: 0; border-radius: 99px; color: inherit; padding-left: 44px;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23888'%3E%3Cpath d='M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z'/%3E%3C/svg%3E") 14px center / 20px no-repeat var(--soft); }
  /* Three rows of 44 px: the box ends with a whole one. */
  .types .cp-symbol-box { max-height: 140px; }
  .types .cp-symbol { height: 44px; }
  .form .row { border-top: 0; padding-block: 2px; }
  .form .chips .chip:not(.add) { background: var(--soft); border-color: transparent; }
  .form .chips .chip[aria-pressed="true"] { background: var(--accent); color: var(--on-accent); }
  .box > h3 { margin-bottom: var(--s2); }
  .types .cut, .way-back .cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .types .text > .cut { display: block; }
  .types .text { min-width: 0; }
  .round.ring { width: 32px; height: 32px; background: var(--card-background-color); border: 2px solid var(--divider-color); box-sizing: border-box; overflow: hidden; }
  .round.ring img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
  .round.ring .initial { font-size: 14px; font-weight: 600; }
  .types .field textarea { font: inherit; color: inherit; width: 100%; padding: 8px 12px; border: 1px solid var(--field-line); border-radius: var(--part); background: var(--card-background-color); }
  .field.wrong textarea { border: 2px solid var(--problem); }
  .types .actions { align-items: center; }
`;
