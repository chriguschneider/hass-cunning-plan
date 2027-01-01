// The section "Event types" of the tab Setup (issue #121, ADR-0003, ADR-0010):
// the list of the types and the editor of one. Plain ES module, no build step
// (ADR-0006); the settings module loads it beside itself. Everything here is
// plain data or nodes: the element in cunning-plan-settings.js holds the state
// and talks to the server. Colors and boxes are those of design.css.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const symbols = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const { errorText, textColorOn } = lib;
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
export const PRESENCE_VALUES = Object.freeze(['', 'away', 'home']);

export const EDITOR_TEXTS = {
  en: {
    types_name: 'Event types',
    add_type: 'Add type',
    new_type: 'New type',
    edit_type: 'Edit {name}',
    types_none: 'No event types yet',
    types_summary: '{count} event types',
    daily_routine: 'Daily routine',
    no_fields: 'No fields',
    name: 'Name',
    fields: 'Fields',
    add_field: 'Add field',
    new_field: 'New field',
    field_name: 'Name of the field',
    field_kind: 'Kind',
    kind_text: 'Text',
    kind_choice: 'Choice',
    kind_person: 'Person',
    kind_area: 'Area',
    options: 'Options, one per line',
    move_left: 'Move to the left',
    move_right: 'Move to the right',
    remove_field: 'Remove',
    remove_note: 'Events keep their values.',
    key_note: 'Key: {key}',
    routine_name: 'Daily routine',
    routine_note: 'Summed up in month and list, never asked about in Needs you',
    done_name: 'Done when it is over',
    done_note: 'Nobody has to confirm it',
    presence: 'Presence',
    presence_none: 'Says nothing',
    presence_away: 'Away',
    presence_home: 'At home',
    allowed_in: 'Allowed in',
    allowed_note: 'These calendars allow only certain types',
    look: 'Symbol and color',
    cancel: 'Cancel',
    save: 'Save',
    back: 'Back',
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
    add_type: 'Art hinzufügen',
    new_type: 'Neue Art',
    edit_type: '{name} bearbeiten',
    types_none: 'Noch keine Typen',
    types_summary: '{count} Typen',
    daily_routine: 'Alltag',
    no_fields: 'Keine Felder',
    name: 'Name',
    fields: 'Felder',
    add_field: 'Feld hinzufügen',
    new_field: 'Neues Feld',
    field_name: 'Name des Feldes',
    field_kind: 'Art',
    kind_text: 'Text',
    kind_choice: 'Auswahl',
    kind_person: 'Person',
    kind_area: 'Bereich',
    options: 'Optionen, eine pro Zeile',
    move_left: 'Nach links',
    move_right: 'Nach rechts',
    remove_field: 'Entfernen',
    remove_note: 'Termine behalten ihre Werte.',
    key_note: 'Schlüssel: {key}',
    routine_name: 'Alltag',
    routine_note: 'In Monat und Liste zusammengefasst, nie in „Braucht dich“ nachgefragt',
    done_name: 'Erledigt, wenn es vorbei ist',
    done_note: 'Niemand muss es bestätigen',
    presence: 'Anwesenheit',
    presence_none: 'Sagt nichts',
    presence_away: 'Unterwegs',
    presence_home: 'Zuhause',
    allowed_in: 'Erlaubt in',
    allowed_note: 'Diese Kalender erlauben nur bestimmte Typen',
    look: 'Symbol und Farbe',
    cancel: 'Abbrechen',
    save: 'Speichern',
    back: 'Zurück',
    saving: 'Wird gespeichert, die Kalender werden neu geladen…',
    saved_late: 'Gespeichert. Lade die Seite neu, wenn die Änderung nicht erscheint.',
    leave_question: 'Änderungen verwerfen?',
    discard: 'Verwerfen',
    keep: 'Weiter bearbeiten',
    need_name: 'Gib dem Typ einen Namen.',
    field_needs_name: 'Gib dem Feld einen Namen.',
    choice_without_options: 'Eine Auswahl braucht mindestens eine Option.',
    duplicate_field_key: 'Zwei Felder haben denselben Schlüssel.',
    field_key_changed: 'Der Schlüssel eines Feldes bleibt. Ändere stattdessen den Namen.',
    last_type: 'Ein Kalender braucht mindestens einen erlaubten Typ.',
    default_type_not_allowed: 'Dieser Typ ist der Standard eines Kalenders. Wähle zuerst einen anderen Standard.',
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

/** The gray line of a type: "Daily routine · Subject, room", or "No fields". */
export function typeSummary(type, lang) {
  const names = (type?.fields ?? []).map((field) => field.name || field.key);
  const parts = [];
  if (type?.daily_routine) parts.push(editorText(lang, 'daily_routine'));
  parts.push(names.length ? names.join(', ') : editorText(lang, 'no_fields'));
  return parts.join(' · ');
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

/** The one gray line of the section in the narrow list of sections. */
export function typesSectionSummary(config, lang) {
  const count = Object.keys(config?.types ?? {}).length;
  return count ? editorText(lang, 'types_summary', { count }) : editorText(lang, 'types_none');
}

// --- The draft ----------------------------------------------------------------

/**
 * The calendars that limit their types, each with whether it allows `key`.
 * `control` false: the user may read it but not change it.
 */
export function limitedCalendars(config, key = null) {
  return Object.entries(config?.calendars ?? {})
    .filter(([, calendar]) => (calendar.types ?? []).length > 0)
    .map(([entity, calendar]) => ({
      entity,
      name: calendar.name || entity,
      icon: calendar.icon || 'mdi:calendar',
      control: calendar.control !== false,
      allowed: key != null && calendar.types.includes(key),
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

/** The draft of a stored type: what the editor starts from. */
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

/** Whether the draft differs from what `original` (a draft, or null for a new type) is. */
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
  // A limited calendar without any type would allow every type.
  for (const [entity, on] of Object.entries(draft.allow ?? {})) {
    const types = config?.calendars?.[entity]?.types ?? [];
    if (!on && draft.key && types.includes(draft.key) && types.length === 1) errors.allow = editorText(lang, 'last_type');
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
    return { allow: editorText(lang, 'refused', { message: errorText(error, lang) }), fields: {} };
  }
  if (code === 'invalid_format' && /name/i.test(message)) {
    return { name: editorText(lang, 'refused', { message: errorText(error, lang) }), fields: {} };
  }
  return { general: editorText(lang, 'refused', { message: errorText(error, lang) }), fields: {} };
}

// --- The model ----------------------------------------------------------------

/**
 * Everything the section shows, as plain data. `editor` is the element's state:
 * `{ key, draft, original, errors, open, query, ask, waiting, note }`, or null
 * while no type is chosen.
 */
export function typesModel({ config, lang, narrow, editor }) {
  const rows = typeRows(config, lang);
  const draft = editor?.draft ?? null;
  const limited = draft ? limitedCalendars(config, draft.key) : [];
  return {
    lang,
    narrow: Boolean(narrow),
    rows,
    chosen: editor?.key ?? null,
    editor: draft
      ? {
          isNew: draft.key == null,
          heading: draft.key == null ? editorText(lang, 'new_type') : editorText(lang, 'edit_type', { name: draft.name || draft.key }),
          draft,
          dirty: isDirty(draft, editor.original),
          errors: editor.errors ?? { fields: {} },
          open: editor.open ?? null,
          query: editor.query ?? '',
          ask: Boolean(editor.ask),
          waiting: Boolean(editor.waiting),
          note: editor.note ?? null,
          calendars: limited.map((cal) => ({ ...cal, on: Boolean(draft.allow?.[cal.entity]) })),
        }
      : null,
  };
}

/** What is drawn except the typed texts (which are written silently), as one comparable text. */
export function typesKey(model) {
  if (!model?.editor) return JSON.stringify(model);
  const { draft, ...editor } = model.editor;
  const { name, fields, ...rest } = draft;
  const shape = fields.map(({ name: fieldName, options, ...field }) => ({ ...field, options: options.length }));
  return JSON.stringify([{ ...model, editor: null }, editor, rest, shape]);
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

export function switchRow(doc, { label, note, on, disabled, focus, toggle, iconName = null }) {
  const line = el(doc, 'div', 'row');
  if (iconName) line.append(badge(doc, iconName, null));
  const words = el(doc, 'span', 'text');
  words.append(el(doc, 'strong', 'cut', label));
  if (note) words.append(el(doc, 'span', 'small', note));
  const button = el(doc, 'button', 'switch');
  button.type = 'button';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(on));
  button.setAttribute('aria-label', label);
  button.setAttribute('data-focus', focus);
  if (disabled) button.setAttribute('aria-disabled', 'true');
  button.addEventListener('click', () => {
    if (!disabled) toggle?.(!on);
  });
  line.append(words, button);
  return line;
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

function renderList(doc, model, h) {
  const { lang } = model;
  const part = el(doc, 'div', 'types-list');
  const top = el(doc, 'div', 'top');
  top.append(el(doc, 'h2', null, editorText(lang, 'types_name')));
  top.append(textButton(doc, editorText(lang, 'add_type'), 'button outlined', 'add-type', () => h.add?.(), { iconName: 'mdi:plus' }));
  part.append(top);
  if (!model.rows.length) part.append(el(doc, 'p', 'small', editorText(lang, 'types_none')));
  for (const row of model.rows) {
    const line = el(doc, 'button', row.key === model.chosen ? 'row chosen' : 'row');
    line.type = 'button';
    line.setAttribute('data-focus', `type-${row.key}`);
    if (row.key === model.chosen) line.setAttribute('aria-current', 'true');
    const words = el(doc, 'span', 'text');
    words.append(el(doc, 'strong', 'cut', row.name), el(doc, 'span', 'small cut', row.summary));
    line.append(badge(doc, row.icon, row.color), words, icon(doc, 'mdi:chevron-right'));
    line.addEventListener('click', () => h.choose?.(row.key));
    part.append(line);
  }
  return part;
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

function renderFieldRow(doc, editor, lang, index, h) {
  const { draft, errors } = editor;
  const field = draft.fields[index];
  const row = el(doc, 'div', 'field-row');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', field.name || editorText(lang, 'new_field'));
  row.append(
    textField(doc, editorText(lang, 'field_name'), field.name, 'field-name', (text) => h.fieldSet?.(index, 'name', text, true), null),
    choiceGroup(
      doc,
      editorText(lang, 'field_kind'),
      FIELD_KINDS.map((kind) => ({ value: kind, text: editorText(lang, `kind_${kind}`) })),
      field.kind,
      'kind',
      (kind) => h.fieldSet?.(index, 'kind', kind),
    ),
  );
  if (field.kind === 'choice') {
    const box = el(doc, 'label', errors.fields?.[index] ? 'field wrong' : 'field');
    const area = el(doc, 'textarea');
    area.value = field.options.join('\n');
    area.setAttribute('rows', '4');
    area.setAttribute('data-focus', 'field-options');
    area.addEventListener('input', () => h.fieldSet?.(index, 'options', String(area.value).split('\n'), true));
    box.append(el(doc, 'span', null, editorText(lang, 'options')), area);
    row.append(box);
  }
  if (field.key) row.append(el(doc, 'span', 'small key', editorText(lang, 'key_note', { key: field.key })));
  const actions = el(doc, 'div', 'actions');
  actions.append(
    iconButton(doc, editorText(lang, 'move_left'), 'mdi:arrow-left', 'field-left', () => h.fieldMove?.(index, -1), index === 0),
    iconButton(doc, editorText(lang, 'move_right'), 'mdi:arrow-right', 'field-right', () => h.fieldMove?.(index, 1), index === draft.fields.length - 1),
    textButton(doc, editorText(lang, 'remove_field'), 'button danger', 'field-remove', () => h.fieldRemove?.(index), { iconName: 'mdi:delete' }),
  );
  row.append(actions, el(doc, 'span', 'small', editorText(lang, 'remove_note')));
  return row;
}

export function group(doc, className, label) {
  const box = el(doc, 'section', className);
  if (label) {
    const title = el(doc, 'h3', null, label);
    box.append(title);
  }
  return box;
}

function renderEditor(doc, model, h) {
  const { lang } = model;
  const editor = model.editor;
  const { draft, errors } = editor;
  const narrow = model.narrow;
  const busy = editor.waiting;
  const groupClass = narrow ? 'box' : 'part';

  const root = el(doc, 'div', narrow ? 'types-editor narrow-editor' : 'types-editor');
  if (busy) root.setAttribute('aria-busy', 'true');

  const saveButton = () => textButton(doc, editorText(lang, 'save'), 'button main', 'save', () => h.save?.(), { disabled: busy });
  const preview = badge(doc, draft.icon, draft.color || null);
  const head = el(doc, 'div', 'top');
  if (narrow) {
    head.append(iconButton(doc, editorText(lang, 'back'), 'mdi:arrow-left', 'back', () => h.cancel?.()), el(doc, 'h2', null, editor.heading), saveButton());
  } else {
    head.append(preview, el(doc, 'h3', null, editor.heading));
  }
  root.append(head);

  // Symbol and color: at the left on a wide screen.
  const looks = group(doc, groupClass + ' looks', editorText(lang, 'look'));
  if (narrow) looks.prepend(preview);
  looks.append(
    renderSymbolPicker(doc, {
      value: draft.icon,
      color: draft.color,
      lang,
      query: editor.query,
      onChange: (name) => h.set?.('icon', name),
      onSearch: (text) => h.query?.(text),
    }),
    renderColorPicker(doc, { value: draft.color, lang, onChange: (hex) => h.set?.('color', hex) }),
  );

  const form = el(doc, 'div', 'form');
  const namePart = group(doc, groupClass);
  namePart.append(textField(doc, editorText(lang, 'name'), draft.name, 'name', (text) => h.set?.('name', text, true), errors.name));

  const fieldsPart = group(doc, groupClass, editorText(lang, 'fields'));
  const chips = el(doc, 'div', 'chips');
  draft.fields.forEach((field, index) => {
    const chip = el(doc, 'button', 'chip', field.name || editorText(lang, 'new_field'));
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(editor.open === index));
    chip.setAttribute('aria-expanded', String(editor.open === index));
    chip.setAttribute('data-focus', `chip-${index}`);
    chip.addEventListener('click', () => h.openField?.(editor.open === index ? null : index));
    chips.append(chip);
  });
  chips.append(textButton(doc, editorText(lang, 'add_field'), 'chip', 'add-field', () => h.addField?.(), { iconName: 'mdi:plus' }));
  fieldsPart.append(chips);
  if (editor.open != null && draft.fields[editor.open]) fieldsPart.append(renderFieldRow(doc, editor, lang, editor.open, h));
  const fieldError = errors.fieldsGeneral ?? Object.values(errors.fields ?? {})[0] ?? null;
  fieldsPart.append(problem(doc, fieldError));

  const routine = group(doc, groupClass);
  routine.append(
    switchRow(doc, {
      label: editorText(lang, 'routine_name'),
      note: editorText(lang, 'routine_note'),
      on: draft.daily_routine,
      focus: 'routine',
      toggle: (on) => h.set?.('daily_routine', on),
    }),
  );
  const done = group(doc, groupClass);
  done.append(
    switchRow(doc, {
      label: editorText(lang, 'done_name'),
      note: editorText(lang, 'done_note'),
      on: draft.auto_done,
      focus: 'auto-done',
      toggle: (on) => h.set?.('auto_done', on),
    }),
  );
  const presence = group(doc, groupClass, editorText(lang, 'presence'));
  presence.append(
    choiceGroup(
      doc,
      editorText(lang, 'presence'),
      PRESENCE_VALUES.map((value) => ({ value, text: editorText(lang, `presence_${value || 'none'}`) })),
      draft.presence,
      'presence',
      (value) => h.set?.('presence', value),
    ),
  );

  form.append(namePart, fieldsPart, routine, done, presence);
  if (editor.calendars.length) {
    const allowed = group(doc, groupClass, editorText(lang, 'allowed_in'));
    if (editor.isNew) allowed.append(el(doc, 'p', 'small', editorText(lang, 'allowed_note')));
    for (const cal of editor.calendars) {
      allowed.append(
        switchRow(doc, {
          label: cal.name,
          on: cal.on,
          disabled: !cal.control,
          focus: `allow-${cal.entity}`,
          iconName: cal.icon,
          toggle: (on) => h.allow?.(cal.entity, on),
        }),
      );
    }
    allowed.append(problem(doc, errors.allow));
    form.append(allowed);
  }

  const actions = el(doc, 'div', 'actions');
  if (editor.ask) {
    const question = el(doc, 'p', 'answer notice', editorText(lang, 'leave_question'));
    question.setAttribute('role', 'alert');
    actions.append(
      question,
      textButton(doc, editorText(lang, 'discard'), 'button danger', 'discard', () => h.discard?.()),
      textButton(doc, editorText(lang, 'keep'), 'button', 'keep', () => h.keep?.()),
    );
  } else {
    actions.append(textButton(doc, editorText(lang, 'cancel'), 'button', 'cancel', () => h.cancel?.()));
    if (!narrow) actions.append(saveButton());
  }
  form.append(actions);
  const note = editor.note;
  const status = el(doc, 'p', note?.problem ? 'answer problem' : 'answer', note?.text ?? errors.general ?? '');
  status.setAttribute('role', note?.problem || errors.general ? 'alert' : 'status');
  form.append(status);

  const body = el(doc, 'div', 'types-body');
  body.append(looks, form);
  root.append(body);
  return root;
}

/**
 * The section as nodes. `handlers`: `add()`, `choose(key)`, `set(prop, value,
 * silent)`, `query(text)`, `openField(i)`, `addField()`, `fieldSet(i, prop,
 * value, silent)`, `fieldMove(i, step)`, `fieldRemove(i)`, `allow(entity, on)`,
 * `save()`, `cancel()`, `discard()`, `keep()`. Every text is set with textContent.
 */
export function renderTypes(doc, model, handlers = {}) {
  const box = el(doc, 'section', 'box wide types');
  box.setAttribute('aria-label', editorText(model.lang, 'types_name'));
  if (model.narrow) {
    // The list, or the editor on a page of its own.
    box.className = model.editor ? 'types wide' : 'box wide types';
    box.append(model.editor ? renderEditor(doc, model, handlers) : renderList(doc, model, handlers));
    return box;
  }
  const layout = el(doc, 'div', 'types-layout');
  layout.append(renderList(doc, model, handlers));
  if (model.editor) layout.append(renderEditor(doc, model, handlers));
  box.append(layout);
  return box;
}

// Only what this section needs besides design.css and the pickers' styles.
export const TYPES_STYLE = `
  .types-layout { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: flex-start; }
  .types-list { flex: 1 1 280px; min-width: 0; }
  .types-editor { flex: 2 1 420px; min-width: 0; display: grid; gap: var(--s3); }
  .narrow-editor { gap: 12px; }
  .types-body { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: flex-start; }
  .types-body > .looks { flex: 1 1 260px; min-width: 0; }
  .types-body > .form { flex: 2 1 300px; min-width: 0; display: grid; gap: var(--s3); }
  .narrow .types-body { display: grid; }
  .form > .part { padding-bottom: var(--s3); border-bottom: 1px solid var(--divider-color); }
  .form > .box { display: grid; gap: var(--s2); }
  .part > h3, .box > h3 { margin-bottom: var(--s2); }
  .button.outlined { background: none; border: 1px solid var(--accent-text); color: var(--accent-text); font-weight: 600; }
  .row.chosen { background: var(--accent-soft, var(--soft)); border-radius: var(--part); padding-inline: var(--s2); }
  .types-list > .row { text-align: left; }
  .types .cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .types .text > .cut { display: block; }
  .types .text { min-width: 0; }
  .field-row { display: grid; gap: var(--s2); margin-top: var(--s2); padding: var(--s3); border: 1px solid var(--divider-color); border-radius: var(--part); }
  .field-row textarea { font: inherit; color: inherit; width: 100%; padding: 8px 12px; border: 1px solid var(--field-line); border-radius: var(--part); background: var(--card-background-color); }
  .field.wrong textarea { border: 2px solid var(--problem); }
  .types .actions { align-items: center; }
`;
