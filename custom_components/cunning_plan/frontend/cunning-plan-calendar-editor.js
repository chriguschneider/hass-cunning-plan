// The section "Calendars and people" of the tab Setup (issue #123, ADR-0009,
// ADR-0010, ADR-0011): the list of all calendars and the editor of one. Plain
// ES module, no build step (ADR-0006); the settings module loads it beside
// itself. Everything here is plain data or nodes: the element in
// cunning-plan-settings.js holds the state and talks to the server. Colors and
// boxes are those of design.css. The calendar itself is never changed for a
// foreign calendar; only how the page shows it.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const symbols = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const editorLib = await import(besideUrl(import.meta.url, 'cunning-plan-type-editor.js'));
const { errorText } = lib;
const { renderSymbolPicker, renderColorPicker } = symbols;
const { el, icon, iconButton, textButton, problem, switchRow, choiceGroup, textField, group } = editorLib;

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
    name: 'Calendars and people',
    add: 'Add',
    new_calendar: 'New calendar',
    edit_calendar: 'Edit {name}',
    none: 'No calendars yet',
    summary: '{count} calendars',
    summary_one: '1 calendar',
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
    show: 'Show on the page',
    person: 'Person',
    person_none: 'No person',
    color: 'Color',
    color_clear: 'No color',
    symbol: 'Symbol',
    symbol_note: 'Only used without a person',
    name: 'Name',
    name_on_page: 'Name on the page',
    name_note: 'Empty means the name of the calendar entity.',
    foreign_note: 'The calendar itself is not changed, only how this page shows it.',
    types: 'Event types',
    types_all: 'All',
    types_some: 'Only certain ones',
    default_type: 'Type for events from Home Assistant’s own dialog',
    default_none: 'None',
    move_up: 'Move up',
    move_down: 'Move down',
    locked: 'You may not change this calendar.',
    import_note: 'A Local Calendar can be imported on the integration page.',
    import_link: 'Open the integration page',
    need_name: 'Give the calendar a name.',
    cancel: 'Cancel',
    save: 'Save',
    create: 'Create',
    back: 'Back',
    saving: 'Saving and reloading the calendars…',
    saved_late: 'Saved. Reload the page if the change does not show.',
    unknown_person: 'This person does not exist.',
    unknown_type: 'An event type is gone. Reload the page.',
    default_type_not_allowed: 'The type for events from Home Assistant’s dialog must be one of the allowed types.',
    denied: 'You may no longer change the settings.',
    refused: 'Not saved: {message}',
  },
  de: {
    name: 'Kalender und Personen',
    add: 'Hinzufügen',
    new_calendar: 'Neuer Kalender',
    edit_calendar: '{name} bearbeiten',
    none: 'Noch keine Kalender',
    summary: '{count} Kalender',
    summary_one: '1 Kalender',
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
    show: 'Auf der Seite zeigen',
    person: 'Person',
    person_none: 'Keine Person',
    color: 'Farbe',
    color_clear: 'Keine Farbe',
    symbol: 'Symbol',
    symbol_note: 'Nur ohne Person verwendet',
    name: 'Name',
    name_on_page: 'Name auf der Seite',
    name_note: 'Leer heißt: der Name der Kalender-Entität.',
    foreign_note: 'Der Kalender selbst wird nicht geändert, nur wie diese Seite ihn zeigt.',
    types: 'Terminarten',
    types_all: 'Alle',
    types_some: 'Nur bestimmte',
    default_type: 'Art für Termine aus dem Dialog von Home Assistant',
    default_none: 'Keine',
    move_up: 'Nach oben',
    move_down: 'Nach unten',
    locked: 'Du darfst diesen Kalender nicht ändern.',
    import_note: 'Ein Local Calendar lässt sich auf der Seite der Integration importieren.',
    import_link: 'Seite der Integration öffnen',
    need_name: 'Gib dem Kalender einen Namen.',
    cancel: 'Abbrechen',
    save: 'Speichern',
    create: 'Anlegen',
    back: 'Zurück',
    saving: 'Wird gespeichert, die Kalender werden neu geladen…',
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
  const row = (entity, on) => {
    const data = all[entity];
    return {
      entity,
      own: data.own,
      name: data.name || entity,
      shown: on,
      summary: calendarSummary(entity, data, hass, lang),
      color: data.color || null,
      icon: data.icon || 'mdi:calendar',
      picture: data.person ? hass?.states?.[data.person]?.attributes?.entity_picture || null : null,
      control: data.control !== false,
    };
  };
  return [...shown.map((id) => row(id, true)), ...hidden.map((id) => row(id, false))];
}

/** The one gray line of the section in the narrow list of sections. */
export function calendarsSectionSummary(config, lang) {
  const count = Object.keys(allCalendars(config)).length;
  if (!count) return calendarText(lang, 'none');
  return calendarText(lang, count === 1 ? 'summary_one' : 'summary', { count });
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
    limit: types.length > 0,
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
    if (!sameSet(types, before)) message.types = [...types];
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
  // A calendar that keeps its state keeps its place; a newly shown one goes last.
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
  return { general: calendarText(lang, 'refused', { message: errorText(error, lang) }) };
}

// --- The model ----------------------------------------------------------------

/**
 * Everything the section shows, as plain data. `editor` is the element's state:
 * `{ draft, original, errors, query, waiting, note }`, or null while no calendar is chosen.
 */
export function calendarsModel({ config, hass, lang, narrow, editor, note = null, types = null }) {
  const rows = calendarRows(config, hass, lang);
  const draft = editor?.draft ?? null;
  const known = Object.values(types ?? config?.types ?? {});
  const chosen = draft?.entity ?? null;
  const current = chosen ? rows.find((row) => row.entity === chosen) : null;
  const isNew = Boolean(draft) && draft.entity == null;
  return {
    lang,
    narrow: Boolean(narrow),
    rows,
    note,
    admin: Boolean(hass?.user?.is_admin),
    chosen,
    persons: personList(hass),
    editor: draft
      ? {
          isNew,
          heading: isNew ? calendarText(lang, 'new_calendar') : calendarText(lang, 'edit_calendar', { name: current?.name ?? draft.name }),
          draft,
          dirty: isCalendarDirty(draft, editor.original),
          editable: isNew || current?.control !== false,
          errors: editor.errors ?? {},
          query: editor.query ?? '',
          waiting: Boolean(editor.waiting),
          note: editor.note ?? null,
          placeholder: draft.own ? '' : stateName(hass, draft.entity),
          types: known.map((type) => ({ key: type.key, name: type.name || type.key })),
          position: isNew ? null : { first: orderedIds(config).shown[0] === draft.entity, last: orderedIds(config).shown.at(-1) === draft.entity, shown: orderedIds(config).shown.includes(draft.entity) },
        }
      : null,
  };
}

/** What is drawn except the typed name (which is written silently), as one comparable text. */
export function calendarsKey(model) {
  if (!model?.editor) return JSON.stringify(model);
  const { draft, ...editor } = model.editor;
  const { name, ...rest } = draft;
  return JSON.stringify([{ ...model, editor: null }, editor, rest]);
}

// --- Drawing ------------------------------------------------------------------

export function ring(doc, row) {
  const node = el(doc, 'span', 'round ring');
  if (row.color) node.style?.setProperty?.('border-color', row.color);
  if (row.picture) {
    const img = el(doc, 'img');
    img.setAttribute('src', row.picture);
    img.setAttribute('alt', '');
    node.append(img);
  } else {
    node.append(icon(doc, row.icon));
    if (row.color) node.style?.setProperty?.('color', row.color);
  }
  return node;
}

function renderRow(doc, row, model, h) {
  const line = el(doc, 'button', [row.entity === model.chosen ? 'row chosen' : 'row', row.shown ? '' : 'pale'].join(' ').trim());
  line.type = 'button';
  line.setAttribute('data-focus', `calendar-${row.entity}`);
  if (row.entity === model.chosen) line.setAttribute('aria-current', 'true');
  const words = el(doc, 'span', 'text');
  words.append(el(doc, 'strong', 'cut', row.name), el(doc, 'span', 'small cut', row.summary));
  const dot = el(doc, 'span', 'dot');
  if (row.color) dot.style?.setProperty?.('background', row.color);
  line.append(ring(doc, row), words, dot, icon(doc, 'mdi:chevron-right'));
  line.addEventListener('click', () => h.choose?.(row.entity));
  return line;
}

function renderList(doc, model, h) {
  const { lang } = model;
  const part = el(doc, 'div', 'types-list');
  const top = el(doc, 'div', 'top');
  top.append(el(doc, 'h2', null, calendarText(lang, 'name')));
  top.append(textButton(doc, calendarText(lang, 'add'), 'button outlined', 'add-calendar', () => h.add?.(), { iconName: 'mdi:plus' }));
  part.append(top);
  if (!model.rows.length) part.append(el(doc, 'p', 'small', calendarText(lang, 'none')));
  if (model.note) {
    const status = el(doc, 'p', model.note.problem ? 'answer problem' : 'answer', model.note.text);
    status.setAttribute('role', model.note.problem ? 'alert' : 'status');
    part.append(status);
  }
  const shown = model.rows.filter((row) => row.shown);
  const hidden = model.rows.filter((row) => !row.shown);
  for (const row of shown) part.append(renderRow(doc, row, model, h));
  if (hidden.length) {
    part.append(el(doc, 'h3', 'not-shown', calendarText(lang, 'not_shown')));
    for (const row of hidden) part.append(renderRow(doc, row, model, h));
  }
  const help = el(doc, 'p', 'small import-note', calendarText(lang, 'import_note'));
  part.append(help);
  if (model.admin) {
    const link = el(doc, 'a', 'button plain', calendarText(lang, 'import_link'));
    link.setAttribute('href', `/config/integrations/integration/${DOMAIN}`);
    link.addEventListener('click', (ev) => {
      ev.preventDefault?.();
      h.integration?.();
    });
    part.append(link);
  }
  return part;
}

function selectField(doc, label, options, value, focus, disabled, onChange, error) {
  const field = el(doc, 'label', error ? 'field wrong' : 'field');
  const select = el(doc, 'select');
  select.setAttribute('data-focus', focus);
  if (disabled) select.setAttribute('aria-disabled', 'true');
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

function renderEditor(doc, model, h) {
  const { lang } = model;
  const editor = model.editor;
  const { draft, errors } = editor;
  const busy = editor.waiting;
  const off = busy || !editor.editable;
  const narrow = model.narrow;
  const groupClass = narrow ? 'box' : 'part';

  const root = el(doc, 'div', narrow ? 'types-editor narrow-editor' : 'types-editor');
  if (busy) root.setAttribute('aria-busy', 'true');
  const saveButton = () =>
    textButton(doc, calendarText(lang, editor.isNew ? 'create' : 'save'), 'button main', 'save', () => h.save?.(), { disabled: off });
  const head = el(doc, 'div', 'top');
  if (narrow) {
    head.append(iconButton(doc, calendarText(lang, 'back'), 'mdi:arrow-left', 'back', () => h.cancel?.()), el(doc, 'h2', null, editor.heading));
    if (editor.editable) head.append(saveButton());
  } else {
    head.append(el(doc, 'h3', null, editor.heading));
  }
  root.append(head);
  if (!editor.editable) {
    const locked = el(doc, 'p', 'answer notice', calendarText(lang, 'locked'));
    locked.setAttribute('role', 'status');
    root.append(locked);
  }

  // Symbol and color at the left on a wide screen; the symbol only counts without a person.
  const looks = group(doc, `${groupClass} looks`, calendarText(lang, 'symbol'));
  looks.append(el(doc, 'p', 'small', calendarText(lang, 'symbol_note')));
  if (editor.editable) {
    looks.append(
      renderSymbolPicker(doc, {
        value: draft.icon,
        color: draft.color,
        lang,
        query: editor.query,
        onChange: (name) => h.set?.('icon', name),
        onSearch: (text) => h.query?.(text),
      }),
    );
  }
  const colors = group(doc, groupClass, calendarText(lang, 'color'));
  if (editor.editable) {
    colors.append(renderColorPicker(doc, { value: draft.color, lang, onChange: (hex) => h.set?.('color', hex) }));
    colors.append(textButton(doc, calendarText(lang, 'color_clear'), 'button', 'color-clear', () => h.set?.('color', ''), { disabled: !draft.color }));
  }

  const form = el(doc, 'div', 'form');
  if (!editor.isNew) {
    const showPart = group(doc, groupClass);
    showPart.append(
      switchRow(doc, { label: calendarText(lang, 'show'), on: draft.shown, disabled: off, focus: 'show', toggle: (on) => h.set?.('shown', on) }),
    );
    const move = el(doc, 'div', 'actions');
    const canMove = editor.position.shown && !off;
    move.append(
      textButton(doc, calendarText(lang, 'move_up'), 'button', 'move-up', () => h.move?.(-1), { iconName: 'mdi:arrow-up', disabled: !canMove || editor.position.first }),
      textButton(doc, calendarText(lang, 'move_down'), 'button', 'move-down', () => h.move?.(1), { iconName: 'mdi:arrow-down', disabled: !canMove || editor.position.last }),
    );
    showPart.append(move);
    form.append(showPart);
  }

  const namePart = group(doc, groupClass);
  const nameField = textField(doc, calendarText(lang, draft.own ? 'name' : 'name_on_page'), draft.name, 'name', (text) => h.set?.('name', text, true), errors.name);
  const input = Array.from(nameField.children ?? []).find((node) => String(node.tagName).toLowerCase() === 'input');
  if (input) {
    if (editor.placeholder) input.setAttribute('placeholder', editor.placeholder);
    if (off) input.setAttribute('disabled', 'disabled');
  }
  namePart.append(nameField);
  if (!draft.own) {
    namePart.append(el(doc, 'p', 'small', calendarText(lang, 'name_note')), el(doc, 'p', 'small', calendarText(lang, 'foreign_note')));
  }
  form.append(namePart);

  const personPart = group(doc, groupClass);
  personPart.append(
    selectField(
      doc,
      calendarText(lang, 'person'),
      [{ value: '', text: calendarText(lang, 'person_none') }, ...model.persons.map((p) => ({ value: p.entity, text: p.name }))],
      draft.person,
      'person',
      off,
      (value) => h.set?.('person', value),
      errors.person,
    ),
  );
  form.append(personPart, colors);

  if (draft.own && !editor.isNew) {
    const typesPart = group(doc, groupClass, calendarText(lang, 'types'));
    typesPart.append(
      choiceGroup(
        doc,
        calendarText(lang, 'types'),
        [
          { value: 'all', text: calendarText(lang, 'types_all') },
          { value: 'some', text: calendarText(lang, 'types_some') },
        ],
        draft.limit ? 'some' : 'all',
        'limit',
        (value) => {
          if (!off) h.set?.('limit', value === 'some');
        },
      ),
    );
    if (draft.limit) {
      const chips = el(doc, 'div', 'chips');
      for (const type of editor.types) {
        const chip = el(doc, 'button', 'chip', type.name);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(draft.types.includes(type.key)));
        chip.setAttribute('data-focus', `type-${type.key}`);
        if (off) chip.setAttribute('aria-disabled', 'true');
        chip.addEventListener('click', () => {
          if (!off) h.type?.(type.key, !draft.types.includes(type.key));
        });
        chips.append(chip);
      }
      typesPart.append(chips);
    }
    const allowed = draft.limit ? editor.types.filter((type) => draft.types.includes(type.key)) : editor.types;
    typesPart.append(
      selectField(
        doc,
        calendarText(lang, 'default_type'),
        [{ value: '', text: calendarText(lang, 'default_none') }, ...allowed.map((type) => ({ value: type.key, text: type.name }))],
        draft.default_type,
        'default-type',
        off,
        (value) => h.set?.('default_type', value),
      ),
    );
    typesPart.append(problem(doc, errors.types));
    form.append(typesPart);
  }

  const actions = el(doc, 'div', 'actions');
  actions.append(textButton(doc, calendarText(lang, 'cancel'), 'button', 'cancel', () => h.cancel?.()));
  if (!narrow && editor.editable) actions.append(saveButton());
  form.append(actions);
  const note = editor.note;
  const status = el(doc, 'p', note?.problem || errors.general ? 'answer problem' : 'answer', note?.text ?? errors.general ?? '');
  status.setAttribute('role', note?.problem || errors.general ? 'alert' : 'status');
  form.append(status);

  const body = el(doc, 'div', 'types-body');
  body.append(looks, form);
  root.append(body);
  return root;
}

/**
 * The section as nodes. `handlers`: `add()`, `choose(entity)`, `set(prop,
 * value, silent)`, `type(key, on)`, `move(step)`, `query(text)`, `save()`,
 * `cancel()`, `integration()`. Every text is set with textContent.
 */
export function renderCalendars(doc, model, handlers = {}) {
  const box = el(doc, 'section', 'box wide types calendars');
  box.setAttribute('aria-label', calendarText(model.lang, 'name'));
  if (model.narrow) {
    box.className = model.editor ? 'types wide calendars' : 'box wide types calendars';
    box.append(model.editor ? renderEditor(doc, model, handlers) : renderList(doc, model, handlers));
    return box;
  }
  const layout = el(doc, 'div', 'types-layout');
  layout.append(renderList(doc, model, handlers));
  if (model.editor) layout.append(renderEditor(doc, model, handlers));
  box.append(layout);
  return box;
}

export const CALENDARS_STYLE = `
  .calendars .round.ring { background: var(--card-background-color); border: 3px solid var(--divider-color); box-sizing: border-box; overflow: hidden; }
  .calendars .round.ring img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
  .calendars .dot { flex: none; width: 12px; height: 12px; border-radius: 50%; background: var(--divider-color); }
  .calendars .row.pale { opacity: 0.6; }
  .calendars .not-shown { margin-top: var(--s3); }
  .calendars .import-note { margin-top: var(--s3); }
  .calendars select { font: inherit; color: inherit; min-height: 44px; padding: 0 12px; border: 1px solid var(--field-line); border-radius: var(--part); background: var(--card-background-color); }
  .calendars .chip[aria-pressed="true"] { background: var(--accent-soft, var(--soft)); border-color: var(--accent-text); }
`;
