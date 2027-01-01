// The tab Setup of the calendar page (issue #119, ADR-0010): the frame for the
// sections of the settings, with "Daily routine" and "Page". Plain ES module,
// no build step (ADR-0006); the page loads it only when the tab opens. Colors,
// sizes and building blocks are those of design.css (issue #159). The server
// decides who may change what; this tab only hides and reports.

// The card's helpers come from the card's own module, imported at the same
// address as the page loads it (`?v=`), so the browser runs the module it has.
const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const { DESIGN } = await import(besideUrl(import.meta.url, 'cunning-plan-design.js'));
const { displayContext, errorText, serviceMessage, textColorOn } = lib;
const editorLib = await import(besideUrl(import.meta.url, 'cunning-plan-type-editor.js'));
const { SYMBOL_STYLES } = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const {
  TYPES_STYLE,
  draftFromType,
  editorText,
  hasErrors,
  isDirty,
  newDraft,
  removalMessages,
  renderTypes,
  serverErrors,
  typeMatches,
  typeSaveMessage,
  typesKey,
  typesModel,
  typesSectionSummary,
  validateDraft,
} = editorLib;
const calendarLib = await import(besideUrl(import.meta.url, 'cunning-plan-calendar-editor.js'));
const {
  CALENDARS_STYLE,
  allCalendars,
  applyCalendarsResult,
  calendarMatches,
  calendarSaveMessage,
  calendarServerErrors,
  calendarText,
  calendarsKey,
  calendarsMessage,
  calendarsModel,
  calendarsSectionSummary,
  draftFromCalendar,
  isCalendarDirty,
  newCalendarDraft,
  renderCalendars,
  validateCalendarDraft,
} = calendarLib;

const linksLib = await import(besideUrl(import.meta.url, 'cunning-plan-links.js'));
const { LINKS_STYLE, linkCalendars, linkFailure, linkText, linksKey, linksModel, loadLinkEvents, renderLinks } = linksLib;

export const SETTINGS_TAG = 'cunning-plan-settings';
const DOMAIN = 'cunning_plan';

// How long the page waits for the calendars after a change, and how often it asks.
export const SETTINGS_WAIT_MS = 15000;
export const SETTINGS_POLL_MS = 1000;

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

export const SETTINGS_TEXTS = {
  en: {
    types_name: 'Event types',
    calendars_name: 'Calendars and people',
    links_name: 'Linked with other calendars',
    routine_name: 'Daily routine',
    routine_text: 'These repeat nearly every day. Month and list sum them up in one line.',
    routine_none: 'No event types yet',
    routine_summary: '{count} of {total} event types',
    page_name: 'Page',
    opens_with: 'Opens with',
    calendar: 'Calendar',
    today: 'Today',
    who_changes: 'Who may change the settings',
    only_admins: 'Only administrators',
    everyone: 'Everyone',
    everyone_note: 'Everyone who may change events',
    admin_only_note: 'Only an administrator can change this',
    sidebar_name: 'Name in the sidebar',
    integration_link: 'More on the integration page: sidebar, deleting, import',
    sections: 'Setup',
    back: 'Back',
    saving: 'Saving and reloading the calendars…',
    saved_late: 'Saved. Reload the page if the change does not show.',
    denied: 'You may no longer change the settings.',
    refused: 'Not saved: {message}',
  },
  de: {
    types_name: 'Terminarten',
    calendars_name: 'Kalender und Personen',
    links_name: 'Mit anderen Kalendern verknüpft',
    routine_name: 'Alltag',
    routine_text: 'Das wiederholt sich fast jeden Tag. Monat und Liste fassen es in einer Zeile zusammen.',
    routine_none: 'Noch keine Typen',
    routine_summary: '{count} von {total} Typen',
    page_name: 'Seite',
    opens_with: 'Öffnet mit',
    calendar: 'Kalender',
    today: 'Heute',
    who_changes: 'Wer die Einstellungen ändern darf',
    only_admins: 'Nur Administratoren',
    everyone: 'Alle',
    everyone_note: 'Alle, die Termine ändern dürfen',
    admin_only_note: 'Das kann nur ein Administrator ändern',
    sidebar_name: 'Name in der Seitenleiste',
    integration_link: 'Mehr auf der Seite der Integration: Seitenleiste, Löschen, Import',
    sections: 'Einrichten',
    back: 'Zurück',
    saving: 'Wird gespeichert, die Kalender werden neu geladen…',
    saved_late: 'Gespeichert. Lade die Seite neu, wenn die Änderung nicht erscheint.',
    denied: 'Du darfst die Einstellungen nicht mehr ändern.',
    refused: 'Nicht gespeichert: {message}',
  },
};

export function settingsText(lang, key, vars = {}) {
  const text = SETTINGS_TEXTS[lang]?.[key] ?? SETTINGS_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/** The sections of Setup, in order; `key` is also the last part of their address. */
export const SECTIONS = Object.freeze([
  { key: 'types', icon: 'mdi:shape' },
  { key: 'calendars', icon: 'mdi:calendar-account' },
  { key: 'links', icon: 'mdi:link-variant' },
  { key: 'routine', icon: 'mdi:repeat' },
  { key: 'page', icon: 'mdi:page-layout-header' },
]);

/** The key of the section the address names (`/cunning_plan/setup/page`), or null. */
export function sectionFromRoute(route) {
  const parts = String(route?.path ?? '')
    .split('/')
    .filter(Boolean);
  const key = parts[0] === 'setup' ? parts[1] : null;
  return SECTIONS.some((section) => section.key === key) ? key : null;
}

/** Whether a failed call was refused because the user may no longer change the settings. */
export function isDenied(error) {
  return error?.code === 'unauthorized';
}

/** The rows of "Daily routine": every event type, with what is shown while it saves. */
export function routineRows(config, pending = {}) {
  return Object.values(config?.types ?? {}).map((type) => ({
    key: type.key,
    name: type.name || type.key,
    icon: type.icon || 'mdi:calendar',
    color: type.color || null,
    on: type.key in pending ? Boolean(pending[type.key]) : Boolean(type.daily_routine),
  }));
}

/** The one gray line of a section in the narrow list. */
export function sectionSummary(key, config, lang) {
  if (key === 'types') return typesSectionSummary(config, lang);
  if (key === 'calendars') return calendarsSectionSummary(config, lang);
  // The links are read only when the section opens, so the list cannot count them.
  if (key === 'links') return linkText(lang, 'summary');
  if (key === 'routine') {
    const rows = routineRows(config);
    if (!rows.length) return settingsText(lang, 'routine_none');
    return settingsText(lang, 'routine_summary', { count: rows.filter((row) => row.on).length, total: rows.length });
  }
  const first = config?.settings?.first_tab === 'today' ? 'today' : 'calendar';
  return `${settingsText(lang, 'opens_with')}: ${settingsText(lang, first)}`;
}

/** The cunning_plan/settings/save message for one changed setting. */
export function settingsMessage(patch) {
  return { type: `${DOMAIN}/settings/save`, ...patch };
}

/** The cunning_plan/type/save message for the switch of a type. */
export function routineMessage(key, on) {
  return { type: `${DOMAIN}/type/save`, key, daily_routine: Boolean(on) };
}

/**
 * Ask cunning_plan/config (`send`) until `done(config)` holds, which includes
 * that the calendars are back: the reload takes them away for a moment, and
 * an answer before it started shows the old state. Returns the config, or
 * null after `timeout` ms.
 */
export async function waitForConfig(
  send,
  done,
  {
    timeout = SETTINGS_WAIT_MS,
    interval = SETTINGS_POLL_MS,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = () => Date.now(),
  } = {},
) {
  const until = now() + timeout;
  for (;;) {
    try {
      const config = await send({ type: `${DOMAIN}/config` });
      if (config?.settings && done(config)) return config;
    } catch {
      // The reload may cut the command off; ask again.
    }
    if (now() + interval >= until) return null;
    await sleep(interval);
  }
}

/**
 * Everything the tab shows, as plain data. `config` is the answer of
 * cunning_plan/config; `draft` the text typed in the name field; `section`
 * the open section of the narrow list; `notes` what came of the last save.
 */
export function settingsModel({ config, hass, narrow = false, section = null, pending = {}, draft = null, notes = {}, waiting = false, editor = null, calendarEditor = null, calendarNote = null, links = null, now = new Date() }) {
  const lang = displayContext(hass).lang;
  const settings = config?.settings ?? {};
  return {
    types: typesModel({ config, lang, narrow, editor }),
    calendars: calendarsModel({ config, hass, lang, narrow, editor: calendarEditor, note: calendarNote }),
    links: linksModel({ config, hass, state: links, now, narrow }),
    lang,
    narrow: Boolean(narrow),
    section: narrow ? section : null,
    waiting: Boolean(waiting),
    notes,
    sections: SECTIONS.map((item) => ({ ...item, name: settingsText(lang, `${item.key}_name`), summary: sectionSummary(item.key, config, lang) })),
    routine: routineRows(config, pending),
    page: {
      firstTab: settings.first_tab === 'today' ? 'today' : 'calendar',
      access: settings.settings_access === 'everyone' ? 'everyone' : 'admin',
      canEditAccess: settings.can_edit_access === true,
      title: draft ?? settings.sidebar_title ?? '',
      admin: Boolean(hass?.user?.is_admin),
    },
  };
}

/** Everything of a model that is drawn except the typed text, as one comparable text. */
export function drawnKey(model) {
  const { page, types, calendars, links, ...rest } = model;
  const { title, ...shown } = page;
  return JSON.stringify([rest, shown, typesKey(types), calendarsKey(calendars), linksKey(links)]);
}

// --- Drawing ---------------------------------------------------------------

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function icon(doc, name) {
  const node = el(doc, 'ha-icon', 'symbol');
  node.setAttribute('icon', name);
  return node;
}

function note(doc, model, key) {
  const text = model.notes?.[key];
  const node = el(doc, 'p', text?.problem ? 'answer problem' : 'answer', text?.text ?? '');
  // Present before its text comes, so a screen reader announces the change.
  node.setAttribute('role', text?.problem ? 'alert' : 'status');
  return node;
}

function renderRoutine(doc, model, { toggle }) {
  const box = el(doc, 'section', 'box third');
  box.setAttribute('aria-labelledby', 'routine-title');
  const title = el(doc, 'h2', null, settingsText(model.lang, 'routine_name'));
  title.id = 'routine-title';
  box.append(title, el(doc, 'p', 'small', settingsText(model.lang, 'routine_text')));
  if (model.waiting) box.setAttribute('aria-busy', 'true');
  for (const row of model.routine) {
    const line = el(doc, 'div', 'row');
    const badge = el(doc, 'span', 'round');
    badge.append(icon(doc, row.icon));
    if (row.color) {
      badge.style?.setProperty?.('background', row.color);
      badge.style?.setProperty?.('color', textColorOn(row.color) || '#ffffff');
    }
    const name = el(doc, 'span', 'text cut', row.name);
    const switcher = el(doc, 'button', 'switch');
    switcher.type = 'button';
    switcher.setAttribute('role', 'switch');
    switcher.setAttribute('aria-checked', String(row.on));
    switcher.setAttribute('aria-label', row.name);
    switcher.setAttribute('data-focus', `type-${row.key}`);
    if (model.waiting) switcher.setAttribute('aria-disabled', 'true');
    switcher.addEventListener('click', () => toggle?.(row.key, !row.on));
    line.append(badge, name, switcher);
    box.append(line);
  }
  box.append(note(doc, model, 'routine'));
  return box;
}

function choice(doc, label, options, value, disabled, pick) {
  const group = el(doc, 'div', 'choice');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons = options.map((option) => {
    const button = el(doc, 'button', null, option.text);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(option.value === value));
    button.setAttribute('tabindex', option.value === value ? '0' : '-1');
    button.setAttribute('data-focus', `${option.group}-${option.value}`);
    if (disabled) button.setAttribute('aria-disabled', 'true');
    button.addEventListener('click', () => {
      if (!disabled) pick?.(option.value);
    });
    return button;
  });
  // Arrows move between the choices as in a radio group.
  group.addEventListener('keydown', (ev) => {
    if (disabled) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    ev.preventDefault?.();
    const at = options.findIndex((option) => option.value === value);
    const next = options[(Math.max(at, 0) + step + options.length) % options.length];
    pick?.(next.value);
  });
  group.append(...buttons);
  return group;
}

function renderPage(doc, model, { pick, title, integration }) {
  const { lang, page } = model;
  const box = el(doc, 'section', 'box wide');
  box.setAttribute('aria-labelledby', 'page-title');
  const heading = el(doc, 'h2', null, settingsText(lang, 'page_name'));
  heading.id = 'page-title';
  box.append(heading);

  const opens = el(doc, 'div', 'field');
  opens.append(
    el(doc, 'span', null, settingsText(lang, 'opens_with')),
    choice(
      doc,
      settingsText(lang, 'opens_with'),
      ['calendar', 'today'].map((value) => ({ value, group: 'first', text: settingsText(lang, value) })),
      page.firstTab,
      false,
      (value) => pick?.('first_tab', value),
    ),
  );

  const who = el(doc, 'div', 'field');
  who.append(
    el(doc, 'span', null, settingsText(lang, 'who_changes')),
    choice(
      doc,
      settingsText(lang, 'who_changes'),
      [
        { value: 'admin', group: 'access', text: settingsText(lang, 'only_admins') },
        { value: 'everyone', group: 'access', text: settingsText(lang, 'everyone') },
      ],
      page.access,
      !page.canEditAccess,
      (value) => pick?.('settings_access', value),
    ),
    el(doc, 'span', 'small', settingsText(lang, page.canEditAccess ? 'everyone_note' : 'admin_only_note')),
  );

  const name = el(doc, 'label', 'field');
  const input = el(doc, 'input');
  input.type = 'text';
  input.value = page.title;
  input.setAttribute('placeholder', settingsText(lang, 'calendar'));
  input.setAttribute('data-focus', 'sidebar-title');
  input.setAttribute('enterkeyhint', 'done');
  input.addEventListener('input', () => title?.input(input.value));
  input.addEventListener('change', () => title?.save(input.value));
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') title?.save(input.value);
  });
  name.append(el(doc, 'span', null, settingsText(lang, 'sidebar_name')), input);

  const fields = el(doc, 'div', 'fields');
  fields.append(opens, who, name, note(doc, model, 'page'));
  box.append(fields);
  if (page.admin) {
    const link = el(doc, 'a', 'button plain', settingsText(lang, 'integration_link'));
    link.setAttribute('href', `/config/integrations/integration/${DOMAIN}`);
    link.addEventListener('click', (ev) => {
      ev.preventDefault?.();
      integration?.();
    });
    box.append(link);
  }
  return box;
}

function renderSection(doc, model, key, handlers) {
  if (key === 'types') return renderTypes(doc, model.types, handlers.types ?? {});
  if (key === 'calendars') return renderCalendars(doc, model.calendars, handlers.calendars ?? {});
  if (key === 'links') return renderLinks(doc, model.links, handlers.links ?? {});
  return key === 'routine' ? renderRoutine(doc, model, handlers) : renderPage(doc, model, handlers);
}

/**
 * The tab as nodes. `handlers`: `toggle(typeKey, on)`, `pick(setting, value)`,
 * `title` (`input(text)` and `save(text)`), `integration()`, `open(section)`
 * and `back()`. Every text is set with textContent.
 */
export function renderSettings(doc, model, handlers = {}) {
  const root = el(doc, 'div', 'content settings');
  if (!model.narrow) {
    for (const section of SECTIONS) {
      const node = renderSection(doc, model, section.key, handlers);
      if (section.key === 'page') node.className = 'box wide';
      root.append(node);
    }
    return root;
  }
  if (!model.section) {
    const list = el(doc, 'section', 'box rows wide');
    list.setAttribute('aria-label', settingsText(model.lang, 'sections'));
    for (const section of model.sections) {
      const row = el(doc, 'button', 'row');
      row.type = 'button';
      row.setAttribute('data-focus', `section-${section.key}`);
      const badge = el(doc, 'span', 'round');
      badge.append(icon(doc, section.icon));
      const words = el(doc, 'span', 'text');
      words.append(el(doc, 'strong', 'cut', section.name), el(doc, 'span', 'small cut', section.summary));
      row.append(badge, words, icon(doc, 'mdi:chevron-right'));
      row.addEventListener('click', () => handlers.open?.(section.key));
      list.append(row);
    }
    root.append(list);
    return root;
  }
  // The editor of a type is a page of its own, with its own head.
  if (model.section === 'types' && model.types.editor) {
    root.append(renderSection(doc, model, 'types', handlers));
    return root;
  }
  if (model.section === 'calendars' && model.calendars.editor) {
    root.append(renderSection(doc, model, 'calendars', handlers));
    return root;
  }
  const current = model.sections.find((item) => item.key === model.section);
  const head = el(doc, 'div', 'back wide');
  const back = el(doc, 'button', 'button round-only');
  back.type = 'button';
  back.setAttribute('aria-label', settingsText(model.lang, 'back'));
  back.setAttribute('data-focus', 'back');
  back.append(icon(doc, 'mdi:arrow-left'));
  back.addEventListener('click', () => handlers.back?.());
  head.append(back, el(doc, 'h2', null, current?.name ?? ''));
  root.append(head);
  const node = renderSection(doc, model, model.section, handlers);
  if (!['types', 'calendars', 'links'].includes(model.section)) node.className = 'box wide';
  root.append(node);
  return root;
}

// Only what this tab needs besides design.css.
export const SETTINGS_STYLE = `
  .content.settings { padding: 0; overflow: visible; }
  .cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .text > .cut { display: block; }
  .text { min-width: 0; }
  .box.rows { padding-block: var(--s2); }
  .box.rows > .row { text-align: left; }
  .box > .small { margin-bottom: var(--s2); }
  .fields { display: grid; gap: var(--s3); max-width: 560px; }
  .choice { justify-self: start; }
  .back { display: flex; align-items: center; gap: var(--s2); }
  .box > a.button { margin-top: var(--s3); white-space: normal; text-align: left; }
  .box > .answer { margin-top: var(--s2); }
  [aria-busy="true"] { cursor: progress; }
`;

// --- The element -----------------------------------------------------------

const Base = globalThis.HTMLElement ?? class {};

export class CunningPlanSettings extends Base {
  constructor() {
    super();
    this._hass = null;
    this._narrow = false;
    this._config = null;
    this._section = null;
    this._pending = {};
    this._notes = {};
    this._draft = null;
    this._waiting = false;
    // The open type editor: { key, draft, original, errors, open, query, ask, waiting, note }.
    this._editor = null;
    // The open calendar editor: { draft, original, errors, query, waiting, note }.
    this._calEditor = null;
    this._leaving = null;
    // The links section: { events, failed, answered, busy, asking, problems }, or null until it is shown.
    this._links = null;
    // Set by the page: told of a change (with the fresh config if there is one),
    // of a refusal because the right is gone, and asked to move or follow a link.
    this.onChanged = null;
    this.onDenied = null;
    this.onNavigate = null;
    this.onIntegration = null;
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    if (Boolean(value) === this._narrow) return;
    this._narrow = Boolean(value);
    this._render();
  }

  get narrow() {
    return this._narrow;
  }

  /** The answer of cunning_plan/config the page has. */
  set config(value) {
    this._config = value;
    this._syncEditor();
    this._syncCalendarEditor();
    this._render();
  }

  get config() {
    return this._config;
  }

  /** The page's address: its second part names the open section. */
  set route(value) {
    this.section = sectionFromRoute(value);
  }

  /** The open section of the narrow list (from the address), or null. */
  set section(value) {
    const key = value ?? null;
    if (key === this._section) return;
    this._section = key;
    // Leaving the section with the browser's Back cannot ask; an open editor goes with it.
    if (key !== 'types' && this._narrow && !this._editor?.waiting) this._editor = null;
    if (key !== 'calendars' && this._narrow && !this._calEditor?.waiting) this._calEditor = null;
    this._render();
  }

  get section() {
    return this._section;
  }

  connectedCallback() {
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = DESIGN + SYMBOL_STYLES + SETTINGS_STYLE + TYPES_STYLE + CALENDARS_STYLE + LINKS_STYLE;
      this._content = document.createElement('div');
      this._root.append(style, this._content);
      this.classList?.toggle('page', true);
    }
    this._render();
  }

  _lang() {
    return displayContext(this._hass).lang;
  }

  _note(key, text, problem = false) {
    if (text) this._notes = { ...this._notes, [key]: { text, problem } };
    else {
      const { [key]: dropped, ...rest } = this._notes;
      this._notes = rest;
    }
  }

  /** A failed save: the user's right is gone, or the server's own words. */
  _fail(key, error) {
    const lang = this._lang();
    if (isDenied(error)) {
      this._note(key, settingsText(lang, 'denied'), true);
      this.onDenied?.();
    } else {
      this._note(key, settingsText(lang, 'refused', { message: errorText(error, lang) }), true);
    }
  }

  /** A tap on a switch: it moves at once and goes back if the server refuses. */
  async _toggle(typeKey, on) {
    const hass = this._hass;
    if (!hass?.callWS || this._waiting) return;
    this._pending = { ...this._pending, [typeKey]: on };
    this._note('routine', '');
    this._render();
    try {
      await hass.callWS(routineMessage(typeKey, on));
    } catch (error) {
      const { [typeKey]: dropped, ...rest } = this._pending;
      this._pending = rest;
      this._fail('routine', error);
      this._render();
      return;
    }
    // The integration reloads: keep what is shown until the calendars are back.
    this._waiting = true;
    this._note('routine', settingsText(this._lang(), 'saving'));
    this._render();
    const calendars = Object.keys(this._config?.calendars ?? {});
    const fresh = await waitForConfig(
      (msg) => this._hass.callWS(msg),
      (config) => config.types?.[typeKey]?.daily_routine === on && calendars.every((id) => id in (config.calendars ?? {})),
      this._waitOptions,
    );
    this._waiting = false;
    this._note('routine', fresh ? '' : settingsText(this._lang(), 'saved_late'));
    if (fresh) this._config = fresh;
    const { [typeKey]: dropped, ...rest } = this._pending;
    this._pending = rest;
    this.onChanged?.(fresh);
    this._render();
  }

  /** Save one choice of "Page"; the server answers with the settings. */
  async _pick(setting, value) {
    const hass = this._hass;
    if (!hass?.callWS) return;
    this._note('page', '');
    try {
      const settings = await hass.callWS(settingsMessage({ [setting]: value }));
      this._config = { ...this._config, settings };
      this.onChanged?.(this._config);
    } catch (error) {
      this._fail('page', error);
    }
    this._render();
  }

  /** Save the name in the sidebar (on leaving the field or Enter); empty means "Calendar". */
  async _saveTitle(text) {
    const hass = this._hass;
    if (!hass?.callWS) return;
    const title = String(text ?? '').trim();
    this._draft = title;
    const saved = this._config?.settings?.sidebar_title ?? '';
    if (title === saved) {
      this._draft = null;
      this._render();
      return;
    }
    this._note('page', '');
    try {
      const settings = await hass.callWS(settingsMessage({ sidebar_title: title }));
      this._config = { ...this._config, settings };
      this.onChanged?.(this._config);
    } catch (error) {
      this._fail('page', error);
    }
    // Saved or refused, the field shows what the server has.
    this._draft = null;
    this._render(true);
  }

  /** The links read the next 30 days when the section is shown, not before. */
  _syncLinks() {
    const shown = Boolean(this._config) && (!this._narrow || this._section === 'links');
    if (!shown) {
      // Shown again later, it reads again.
      if (this._links && !this._links.loading) this._links = null;
      return;
    }
    if (!this._links) this._loadLinks();
  }

  async _loadLinks(keep = false) {
    const hass = this._hass;
    if (!hass?.callApi || !this._config) return;
    const seq = (this._linksSeq = (this._linksSeq ?? 0) + 1);
    const before = keep ? this._links : null;
    this._links = {
      events: before?.events ?? null,
      failed: before?.failed ?? [],
      answered: before?.answered ?? 0,
      busy: before?.busy ?? [],
      asking: before?.asking ?? null,
      problems: before?.problems ?? {},
      loading: true,
    };
    const { events, failed } = await loadLinkEvents(hass, linkCalendars(this._config));
    if (seq !== this._linksSeq || !this._links) return;
    this._links = { ...this._links, events, failed, loading: false };
    this._render();
  }

  /** Run the calls of one question or row; a failure keeps it and says why. */
  async _runLink(key, calls, { answers = false } = {}) {
    const hass = this._hass;
    const state = this._links;
    if (!hass?.callWS || !state?.events || state.busy.includes(key)) return;
    const { [key]: dropped, ...problems } = state.problems;
    state.problems = problems;
    state.busy = [...state.busy, key];
    this._render();
    try {
      for (const call of calls) await hass.callWS(serviceMessage(call.service, call.entity, call.data));
    } catch (error) {
      state.busy = state.busy.filter((item) => item !== key);
      state.problems = { ...state.problems, [key]: linkFailure(error, this._lang()) };
      if (isDenied(error)) this.onDenied?.();
      this._render();
      return;
    }
    state.busy = state.busy.filter((item) => item !== key);
    state.asking = null;
    if (answers) state.answered += 1;
    if (this._links !== state) return;
    await this._loadLinks(true);
  }

  _linkHandlers() {
    return {
      ask: (key) => {
        if (!this._links) return;
        this._links.asking = key;
        this._render();
      },
      separate: (row) => this._runLink(row.key, [row.call]),
      link: (question) => this._runLink(question.key, [question.link], { answers: true }),
      keep: (question) => this._runLink(question.key, [question.keep], { answers: true }),
    };
  }

  _render(force = false) {
    if (!this._content || !this._hass) return;
    this._syncLinks();
    this.classList?.toggle('dark', Boolean(this._hass.themes?.darkMode));
    this._content.className = this._narrow ? 'narrow' : '';
    const model = settingsModel({
      config: this._config,
      hass: this._hass,
      narrow: this._narrow,
      section: this._section,
      pending: this._pending,
      draft: this._draft,
      notes: this._notes,
      waiting: this._waiting,
      editor: this._editor,
      calendarEditor: this._calEditor,
      calendarNote: this._notes.calendars ?? null,
      links: this._links,
    });
    // A config is drawn once it is there; until then the tab is a quiet shape.
    const key = `${this._config ? 1 : 0}|${drawnKey(model)}|${this._config?.settings?.sidebar_title ?? ''}`;
    if (!force && key === this._drawn) return;
    this._drawn = key;
    const focused = this._root?.activeElement?.getAttribute?.('data-focus');
    if (!this._config) {
      const shape = document.createElement('div');
      shape.className = 'content settings';
      const box = document.createElement('div');
      box.className = 'loading wide';
      box.style?.setProperty?.('min-height', '76px');
      shape.append(box);
      this._content.replaceChildren(shape);
      return;
    }
    this._content.replaceChildren(
      renderSettings(document, model, {
        toggle: (typeKey, on) => this._toggle(typeKey, on),
        pick: (setting, value) => this._pick(setting, value),
        title: {
          input: (text) => {
            this._draft = text;
          },
          save: (text) => this._saveTitle(text),
        },
        types: this._typeHandlers(),
        calendars: this._calendarHandlers(),
        links: this._linkHandlers(),
        integration: () => this.onIntegration?.(),
        open: (section) => this.onNavigate?.(section),
        back: () => this.onNavigate?.(null),
      }),
    );
    const focusKey = this._focusNext ?? focused;
    this._focusNext = null;
    if (focusKey) {
      for (const node of this._content.querySelectorAll?.('[data-focus]') ?? []) {
        if (node.getAttribute('data-focus') === focusKey) node.focus?.();
      }
    }
  }

  // --- The editor of an event type ---

  /** Keep the open editor in step with a new config: gone type closes it, a clean draft follows. */
  _syncEditor() {
    const editor = this._editor;
    if (!editor || editor.waiting || editor.key == null) return;
    const type = this._config?.types?.[editor.key];
    if (!type) {
      this._editor = null;
      return;
    }
    const clean = !isDirty(editor.draft, editor.original);
    editor.original = draftFromType(type, this._config);
    if (clean) editor.draft = draftFromType(type, this._config);
  }

  _open(key) {
    const type = this._config?.types?.[key];
    if (!type) return;
    const draft = draftFromType(type, this._config);
    this._editor = { key, draft, original: JSON.parse(JSON.stringify(draft)), errors: { fields: {} }, open: null, query: '', ask: false, waiting: false, note: null };
    this._render();
  }

  _openNew() {
    const draft = newDraft(this._config);
    this._editor = { key: null, draft, original: JSON.parse(JSON.stringify(draft)), errors: { fields: {} }, open: null, query: '', ask: false, waiting: false, note: null };
    this._focusNext = 'name';
    this._render();
  }

  _close() {
    this._editor = null;
    this._render();
  }

  /** Run `action`; with unsaved changes ask first, once: a second way out goes through. */
  _leave(action) {
    const editor = this._editor;
    if (!editor || editor.waiting) {
      if (!editor) action();
      return;
    }
    if (isDirty(editor.draft, editor.original) && !editor.ask) {
      editor.ask = true;
      this._leaving = action;
      this._render();
      return;
    }
    this._leaving = null;
    action();
  }

  _typeHandlers() {
    const edit = (change, silent = false) => {
      const editor = this._editor;
      if (!editor || editor.waiting) return;
      change(editor);
      if (!silent) this._render();
    };
    const setField = (index, prop, value, silent) =>
      edit((editor) => {
        const row = editor.draft.fields[index];
        if (!row) return;
        const next = { ...row, [prop]: value };
        if (prop === 'kind' && value !== 'choice') next.options = [];
        editor.draft.fields[index] = next;
        delete editor.errors.fields?.[index];
        delete editor.errors.fieldsGeneral;
      }, silent);
    return {
      add: () => this._leave(() => this._openNew()),
      choose: (key) => {
        if (this._editor?.key === key) return;
        this._leave(() => this._open(key));
      },
      cancel: () => this._leave(() => this._close()),
      discard: () => {
        const action = this._leaving;
        this._leaving = null;
        if (this._editor) this._editor.ask = false;
        (action ?? (() => this._close()))();
      },
      keep: () => {
        this._leaving = null;
        edit((editor) => {
          editor.ask = false;
        });
      },
      set: (prop, value, silent) =>
        edit((editor) => {
          editor.draft[prop] = value;
          if (prop === 'name') delete editor.errors.name;
        }, silent),
      query: (text) =>
        edit((editor) => {
          editor.query = String(text ?? '');
        }),
      openField: (index) =>
        edit((editor) => {
          editor.open = index;
        }),
      addField: () =>
        edit((editor) => {
          editor.draft.fields.push({ key: null, name: '', kind: 'text', options: [] });
          editor.open = editor.draft.fields.length - 1;
          this._focusNext = 'field-name';
        }),
      fieldSet: setField,
      fieldMove: (index, step) =>
        edit((editor) => {
          const to = index + step;
          const rows = editor.draft.fields;
          if (to < 0 || to >= rows.length) return;
          [rows[index], rows[to]] = [rows[to], rows[index]];
          editor.open = to;
          editor.errors = { fields: {} };
        }),
      fieldRemove: (index) =>
        edit((editor) => {
          editor.draft.fields.splice(index, 1);
          editor.open = null;
          editor.errors = { fields: {} };
        }),
      allow: (entity, on) =>
        edit((editor) => {
          editor.draft.allow[entity] = on;
          delete editor.errors.allow;
        }),
      save: () => this._saveType(),
    };
  }

  /** Wait for the reload after a step of saving; null if the calendars do not come back. */
  _waitFor(done) {
    const calendars = Object.keys(this._config?.calendars ?? {});
    return waitForConfig(
      (msg) => this._hass.callWS(msg),
      (config) => done(config) && calendars.every((id) => id in (config.calendars ?? {})),
      this._waitOptions,
    );
  }

  /**
   * Save the draft: one type/save with what changed, then, after the reload,
   * one calendar/save for each calendar the type is taken out of.
   */
  async _saveType() {
    const editor = this._editor;
    const hass = this._hass;
    if (!editor || editor.waiting || !hass?.callWS) return;
    const lang = this._lang();
    const found = validateDraft(editor.draft, this._config, lang);
    if (hasErrors(found)) {
      editor.errors = found;
      const first = Object.keys(found.fields)[0];
      if (first != null) editor.open = Number(first);
      this._render();
      return;
    }
    const message = typeSaveMessage(editor.draft, editor.original);
    const removals = removalMessages(editor.draft, editor.original, this._config);
    editor.errors = { fields: {} };
    editor.note = { text: editorText(lang, 'saving'), problem: false };
    editor.ask = false;
    editor.waiting = true;
    this._render();
    let key = editor.key;
    let late = false;
    let typeSaved = false;
    try {
      if (message) {
        const result = await hass.callWS(message);
        key = result?.key ?? key;
        editor.key = key;
        this._render();
        const fresh = await this._waitFor((config) => typeMatches(config.types?.[key], message));
        if (!fresh) late = true;
        else {
          this._config = fresh;
          typeSaved = true;
        }
      }
      for (const removal of removals) {
        if (late) break;
        await hass.callWS(removal);
        const entity = removal.entity_id;
        const fresh = await this._waitFor((config) => !(config.calendars?.[entity]?.types ?? []).includes(key));
        if (!fresh) late = true;
        else this._config = fresh;
      }
    } catch (error) {
      editor.waiting = false;
      editor.note = null;
      // The type itself may be saved already: what is left to do is measured from the server's answer.
      const type = typeSaved ? this._config?.types?.[key] : null;
      if (type) {
        editor.draft.key = key;
        editor.original = draftFromType(type, this._config);
      }
      editor.errors = serverErrors(error, editor.draft, lang);
      if (isDenied(error)) this.onDenied?.();
      const first = Object.keys(editor.errors.fields)[0];
      if (first != null) editor.open = Number(first);
      this._render();
      return;
    }
    editor.waiting = false;
    editor.note = null;
    if (late) {
      // The server has the new type already: a second Save must change it, not create another.
      if (editor.draft.key == null && key != null) {
        editor.draft.key = key;
        editor.original = JSON.parse(JSON.stringify(editor.draft));
      }
      editor.note = { text: editorText(lang, 'saved_late'), problem: false };
      this.onChanged?.(null);
      this._render();
      return;
    }
    const type = this._config?.types?.[key];
    if (type) {
      editor.key = key;
      editor.draft = draftFromType(type, this._config);
      editor.original = draftFromType(type, this._config);
    }
    this.onChanged?.(this._config);
    this._render();
  }

  // --- The editor of a calendar ---

  /** Keep the open editor in step with a new config: a gone calendar closes it, a clean draft follows. */
  _syncCalendarEditor() {
    const editor = this._calEditor;
    if (!editor || editor.waiting || editor.draft.entity == null) return;
    if (!(editor.draft.entity in allCalendars(this._config))) {
      this._calEditor = null;
      return;
    }
    const clean = !isCalendarDirty(editor.draft, editor.original);
    editor.original = draftFromCalendar(editor.draft.entity, this._config, this._hass);
    if (clean) editor.draft = draftFromCalendar(editor.draft.entity, this._config, this._hass);
  }

  _startCalendarEditor(draft) {
    this._calEditor = { draft, original: JSON.parse(JSON.stringify(draft)), errors: {}, query: '', waiting: false, note: null };
    this._note('calendars', '');
    this._render();
  }

  _calendarHandlers() {
    const edit = (change, silent = false) => {
      const editor = this._calEditor;
      if (!editor || editor.waiting) return;
      change(editor);
      if (!silent) this._render();
    };
    return {
      add: () => {
        this._focusNext = 'name';
        this._startCalendarEditor(newCalendarDraft());
      },
      choose: (entity) => {
        if (this._calEditor?.draft.entity === entity) return;
        if (entity in allCalendars(this._config)) this._startCalendarEditor(draftFromCalendar(entity, this._config, this._hass));
      },
      cancel: () => {
        this._calEditor = null;
        this._render();
      },
      set: (prop, value, silent) =>
        edit((editor) => {
          editor.draft[prop] = value;
          delete editor.errors[prop];
          delete editor.errors.general;
        }, silent),
      type: (key, on) =>
        edit((editor) => {
          const types = editor.draft.types.filter((item) => item !== key);
          editor.draft.types = on ? [...types, key] : types;
          if (!on && editor.draft.default_type === key) editor.draft.default_type = '';
          delete editor.errors.types;
        }),
      query: (text) =>
        edit((editor) => {
          editor.query = String(text ?? '');
        }),
      move: (step) => this._moveCalendar(step),
      save: () => this._saveCalendar(),
      integration: () => this.onIntegration?.(),
    };
  }

  /** Move the open calendar up or down the page's order; the server answers without a reload. */
  async _moveCalendar(step) {
    const editor = this._calEditor;
    const hass = this._hass;
    if (!editor || editor.waiting || editor.draft.entity == null || !hass?.callWS) return;
    editor.errors = {};
    try {
      const result = await hass.callWS(calendarsMessage(this._config, hass, { entity: editor.draft.entity, move: step }));
      this._config = applyCalendarsResult(this._config, result);
      this.onChanged?.(this._config);
    } catch (error) {
      editor.errors = calendarServerErrors(error, this._lang());
      if (isDenied(error)) this.onDenied?.();
    }
    this._render();
  }

  /** Create the calendar, or save what changed: one calendar/save for an own one, one settings/calendars for the rest. */
  async _saveCalendar() {
    const editor = this._calEditor;
    const hass = this._hass;
    if (!editor || editor.waiting || !hass?.callWS) return;
    const lang = this._lang();
    const { draft, original } = editor;
    const found = validateCalendarDraft(draft, lang);
    if (Object.keys(found).length) {
      editor.errors = found;
      this._render();
      return;
    }
    editor.errors = {};
    editor.note = { text: calendarText(lang, 'saving'), problem: false };
    editor.waiting = true;
    this._render();
    let late = false;
    try {
      if (draft.entity == null) {
        const before = new Set(Object.keys(this._config?.calendars ?? {}));
        await hass.callWS(calendarSaveMessage(draft, null));
        const fresh = await this._waitFor((config) => Object.keys(config.calendars ?? {}).some((id) => !before.has(id)));
        if (fresh) this._config = fresh;
        else late = true;
      } else if (draft.own) {
        const message = calendarSaveMessage(draft, original);
        if (message) {
          await hass.callWS(message);
          const fresh = await this._waitFor((config) => calendarMatches(config.calendars?.[draft.entity], message));
          if (fresh) this._config = fresh;
          else late = true;
        }
        if (!late && draft.shown !== original.shown) {
          const result = await hass.callWS(calendarsMessage(this._config, hass, { entity: draft.entity, patch: { shown: draft.shown } }));
          this._config = applyCalendarsResult(this._config, result);
        }
      } else if (isCalendarDirty(draft, original)) {
        const patch = { shown: draft.shown, person: draft.person, color: draft.color, icon: draft.icon, name: draft.name };
        const result = await hass.callWS(calendarsMessage(this._config, hass, { entity: draft.entity, patch }));
        this._config = applyCalendarsResult(this._config, result);
      }
    } catch (error) {
      editor.waiting = false;
      editor.note = null;
      editor.errors = calendarServerErrors(error, lang);
      if (isDenied(error)) this.onDenied?.();
      this._render();
      return;
    }
    editor.waiting = false;
    editor.note = null;
    if (late) {
      // Saved, but the reload has not shown it yet: leave the editor so a second Save cannot repeat it.
      this._calEditor = null;
      this._note('calendars', calendarText(lang, 'saved_late'));
      this.onChanged?.(null);
      this._render();
      return;
    }
    if (draft.entity == null) this._calEditor = null;
    else {
      editor.draft = draftFromCalendar(draft.entity, this._config, hass);
      editor.original = draftFromCalendar(draft.entity, this._config, hass);
    }
    this.onChanged?.(this._config);
    this._render();
  }
}

if (globalThis.customElements && !globalThis.customElements.get(SETTINGS_TAG)) {
  globalThis.customElements.define(SETTINGS_TAG, CunningPlanSettings);
}
