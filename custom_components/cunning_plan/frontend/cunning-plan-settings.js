// The tab Setup of the calendar page (issue #119, ADR-0010): the frame for the
// sections of the settings, with "Daily routine" and "Page". Plain ES module,
// no build step (ADR-0006); the page loads it only when the tab opens. Colors,
// sizes and building blocks are those of design.css (issue #159). The server
// decides who may change what; this tab only hides and reports.

// The card's helpers come from the card's own module, imported at the same
// address as the page loads it (`?v=`), so the browser runs the module it has.
const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const { DESIGN } = await import(besideUrl(import.meta.url, 'cunning-plan-design.js'));
const { displayContext, refusedText, sendRetrying, serviceMessage, textColorOn } = lib;

// A page command that is sent once more when the integration was reloading.
const command = (hass, message) => sendRetrying((msg) => hass.callWS(msg), message);
const editorLib = await import(besideUrl(import.meta.url, 'cunning-plan-type-editor.js'));
const { SYMBOL_STYLES } = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const {
  FORM_VIEWS,
  TYPES_STYLE,
  draftFromType,
  textButton,
  editorText,
  firstError,
  formErrors,
  formTypeDraft,
  hasErrors,
  isDirty,
  isFormOf,
  newForm,
  removalMessages,
  renderTypes,
  resolveTypePage,
  serverErrors,
  typeMatches,
  typePageFromRoute,
  typePath,
  typeSaveMessage,
  typesKey,
  typesModel,
  validateDraft,
} = editorLib;
const calendarLib = await import(besideUrl(import.meta.url, 'cunning-plan-calendar-editor.js'));
const {
  CALENDARS_STYLE,
  CALENDAR_FORM_VIEWS,
  allCalendars,
  applyCalendarsResult,
  calendarMatches,
  calendarPageFromRoute,
  calendarPath,
  calendarSaveMessage,
  calendarServerErrors,
  calendarText,
  calendarsKey,
  calendarsMessage,
  calendarsModel,
  draftFromCalendar,
  isCalendarDirty,
  isCalendarFormOf,
  newCalendarForm,
  orderedIds,
  renderCalendars,
  resolveCalendarPage,
  validateCalendarDraft,
} = calendarLib;

const linksLib = await import(besideUrl(import.meta.url, 'cunning-plan-links.js'));
const { LINKS_STYLE, linkCalendars, linkFailure, linkText, linksKey, linksModel, loadLinkEvents, renderLinks } = linksLib;

const stepsLib = await import(besideUrl(import.meta.url, 'cunning-plan-steps.js'));
const {
  STEPS_STYLE,
  afterStepPath,
  createCalendarsMessage,
  createTypesMessage,
  doneMessage,
  foreignMessage,
  foreignRows,
  isBareSetup,
  leaveOutMessage,
  newStepsState,
  pageChanges,
  peopleRows,
  presetRows,
  refusalText,
  renderSteps,
  renderWays,
  setupState,
  stepFromRoute,
  stepPath,
  stepsModel,
  stepTarget,
  stepsText,
  renderViewers,
  viewerRows,
  viewerSummary,
  viewersMessage,
} = stepsLib;

export const SETTINGS_TAG = 'cunning-plan-settings';
const DOMAIN = 'cunning_plan';

// Where the scroll position waits while Home Assistant builds the page anew.
const SCROLL_KEY = 'cunning-plan-setup-scroll';
// The same for the answer of a panel change: the new element shows it once.
const NOTE_KEY = 'cunning-plan-setup-note';
const SCROLL_KEEP_MS = 15000;
// The answers that stand on a page of Setup; the form of the name has none of its own.
const NOTES_OF = { overview: ['page', 'humour'], routine: ['routine'], who: ['who'] };

// joke.svg of repo-standard, docs/home-assistant-design/joke.svg at commit a73b3e5.
export const JOKE_PATHS = [
  [null, 'M4 2.5h11l5 5v14H4zM15 2.5v5h5'],
  ['grin', 'M8.5 11.2l1.3-1.4 1.3 1.4M13 11.2l1.3-1.4 1.3 1.4M8 14.2h8c-.4 2.8-2 4.3-4 4.3s-3.6-1.5-4-4.3z'],
  ['censored', 'M6.5 10.4h11M6.5 14.4h11'],
  ['straight', 'M9 18.7h6'],
];
// How long the joke laughs before it is blacked out.
export const LAUGH_MS = 800;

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
    links_name: 'Linked events',
    routine_name: 'Daily routine',
    routine_text: 'These repeat nearly every day. Month and list sum them up in one line, and Needs you does not ask about them.',
    types_none: 'No event types yet',
    types_one: '1 type',
    types_many: '{count} types',
    types_routine: ', {daily} of them daily routine',
    calendars_one: '1 calendar',
    calendars_many: '{count} calendars',
    people_one: ' for 1 person',
    people_many: ' for {count} people',
    hidden: ', {count} not shown',
    links_none: 'No linked events',
    links_linked: '{count} linked',
    links_question_one: '1 question open',
    links_question_many: '{count} questions open',
    routine_none: 'None',
    and: 'and',
    areas: 'Areas',
    page_name: 'This page',
    sidebar: 'Show in the sidebar',
    sidebar_off: 'The page stays at /cunning_plan. This switch is also in Home Assistant: Settings > Devices & services > Cunning Plan > Configure.',
    name_name: 'Name in the sidebar',
    name_note: 'Empty means “Calendar” in the language of each user.',
    replace: 'Replace the standard calendar',
    replace_note: 'This page opens under /calendar. The standard one stays under /cunning-plan-standard.',
    replace_needs_sidebar: 'Only with “Show in the sidebar”.',
    opens_with: 'Opens with',
    calendar: 'Calendar',
    today: 'Today',
    who_changes: 'Who may change the settings',
    only_admins: 'Admins',
    everyone: 'Everyone',
    who_note: 'Only an administrator can change this. Everyone means all who may change events.',
    more: 'More in Home Assistant',
    more_note: 'Import',
    cancel: 'Cancel',
    save: 'Save',
    humour_name: 'I have no sense of humour',
    humour_text: 'Plain words only.',
    humour_on: 'Saved. The funniest joke in the world is locked away. Nobody was hurt.',
    humour_off: 'Saved. Careful, a deadly joke: read one word at a time.',
    back: 'Back',
    saved: 'Saved',
    saving: 'Saving and reloading the calendars…',
    saved_late: 'Saved. Reload the page if the change does not show.',
    denied: 'You may no longer change the settings.',
    refused: 'Not saved: {message}',
  },
  de: {
    types_name: 'Terminarten',
    calendars_name: 'Kalender und Personen',
    links_name: 'Verknüpfte Termine',
    routine_name: 'Alltag',
    routine_text: 'Das wiederholt sich fast jeden Tag. Monat und Liste fassen es in einer Zeile zusammen, und „Braucht dich“ fragt nicht danach.',
    types_none: 'Noch keine Arten',
    types_one: '1 Art',
    types_many: '{count} Arten',
    types_routine: ', davon {daily} Alltag',
    calendars_one: '1 Kalender',
    calendars_many: '{count} Kalender',
    people_one: ' für 1 Person',
    people_many: ' für {count} Personen',
    hidden: ', {count} nicht angezeigt',
    links_none: 'Keine verknüpften Termine',
    links_linked: '{count} verknüpft',
    links_question_one: '1 Frage offen',
    links_question_many: '{count} Fragen offen',
    routine_none: 'Keine',
    and: 'und',
    areas: 'Bereiche',
    page_name: 'Diese Seite',
    sidebar: 'In der Seitenleiste zeigen',
    sidebar_off: 'Die Seite bleibt unter /cunning_plan. Diesen Schalter gibt es auch in Home Assistant: Einstellungen > Geräte & Dienste > Cunning Plan > Konfigurieren.',
    name_name: 'Name in der Seitenleiste',
    name_note: 'Leer heisst „Kalender“, in der Sprache jedes Benutzers.',
    replace: 'Den Standardkalender ersetzen',
    replace_note: 'Diese Seite öffnet sich unter /calendar. Der bisherige bleibt unter /cunning-plan-standard.',
    replace_needs_sidebar: 'Nur zusammen mit „In der Seitenleiste zeigen“.',
    opens_with: 'Öffnet mit',
    calendar: 'Kalender',
    today: 'Heute',
    who_changes: 'Wer die Einstellungen ändern darf',
    only_admins: 'Admins',
    everyone: 'Alle',
    who_note: 'Das kann nur ein Administrator ändern. Alle heisst: wer Termine ändern darf.',
    more: 'Mehr in Home Assistant',
    more_note: 'Import',
    cancel: 'Abbrechen',
    save: 'Speichern',
    humour_name: 'Ich verstehe keinen Humor',
    humour_text: 'Nur klare Worte.',
    humour_on: 'Gespeichert. Der tödlichste Witz der Welt ist weggesperrt. Es gab keine Verletzten.',
    humour_off: 'Gespeichert. Vorsicht, tödlicher Witz: nur Wort für Wort lesen.',
    back: 'Zurück',
    saved: 'Gespeichert',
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

/** The areas of the overview, in order; `key` is also the last part of their address. */
export const SECTIONS = Object.freeze([
  { key: 'types', icon: 'mdi:shape' },
  { key: 'calendars', icon: 'mdi:calendar-account' },
  { key: 'links', icon: 'mdi:link-variant' },
  { key: 'routine', icon: 'mdi:repeat' },
]);

/** The pages below the overview: the areas, the form for the name and who sees the page. */
const PAGES = Object.freeze([...SECTIONS.map((item) => item.key), 'name', 'who']);

/**
 * The key of the page the address names (`/cunning_plan/setup/types`), or null
 * for the overview: `/setup`, `/setup/overview`, the old `/setup/page` and
 * anything unknown.
 */
export function sectionFromRoute(route) {
  const parts = String(route?.path ?? '')
    .split('/')
    .filter(Boolean);
  const key = parts[0] === 'setup' ? parts[1] : null;
  return PAGES.includes(key) ? key : null;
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

function counted(lang, one, many, count, vars = {}) {
  return settingsText(lang, count === 1 ? one : many, { count, ...vars });
}

/** "School", "School and Sleep", "A, B and C". */
function joinNames(names, lang) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${settingsText(lang, 'and')} ${names.at(-1)}`;
}

/**
 * The gray line of an area in the overview. `links` is the model of the links
 * (its counts are known once the events are read).
 */
export function sectionSummary(key, config, lang, links = null) {
  if (key === 'types') {
    const types = Object.values(config?.types ?? {});
    if (!types.length) return settingsText(lang, 'types_none');
    const daily = types.filter((type) => type.daily_routine).length;
    const head = counted(lang, 'types_one', 'types_many', types.length);
    return daily ? head + settingsText(lang, 'types_routine', { daily }) : head;
  }
  if (key === 'calendars') {
    const all = allCalendars(config);
    const count = Object.keys(all).length;
    if (!count) return calendarText(lang, 'none');
    const people = new Set(Object.values(all).map((data) => data.person).filter(Boolean)).size;
    const hidden = count - orderedIds(config).shown.length;
    return (
      counted(lang, 'calendars_one', 'calendars_many', count) +
      (people ? counted(lang, 'people_one', 'people_many', people) : '') +
      (hidden ? settingsText(lang, 'hidden', { count: hidden }) : '')
    );
  }
  if (key === 'links') {
    // The links are read when the overview or the page is shown; until then the line says what the page is for.
    if (!links || links.loading) return linkText(lang, 'summary');
    const parts = [];
    if (links.linked) parts.push(settingsText(lang, 'links_linked', { count: links.linked }));
    if (links.open) parts.push(counted(lang, 'links_question_one', 'links_question_many', links.open));
    return parts.length ? parts.join(', ') : settingsText(lang, 'links_none');
  }
  const names = routineRows(config)
    .filter((row) => row.on)
    .map((row) => row.name);
  return names.length ? joinNames(names, lang) : settingsText(lang, 'routine_none');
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
 * cunning_plan/config; `nameEdit` the text typed on the page of the name;
 * `section` the open page (null: the overview); `prefix` the address the
 * page lives at; `notes` what came of the last save; `typePage` the page of
 * the event types the address names, `editor` its open form, `typeBusy` and
 * `typeNote` a change on the page of one type; `calendarPage`, `calendarForm`,
 * `calendarBusy` and `calendarNote` the same for the calendars. `ask` is the
 * open question (`{ question, confirm }` texts, or true for unsaved changes).
 * `viewers` are the users of cunning_plan/viewers (null until they came) and
 * `viewerBusy` the switches of the page "Who sees the page" being saved.
 */
export function settingsModel({ config, hass, narrow = false, ask = false, section = null, pending = {}, nameEdit = null, notes = {}, waiting = false, humour = null, typePage = null, editor = null, typeBusy = null, typeNote = null, calendarPage = null, calendarForm = null, calendarBusy = null, calendarNote = null, links = null, prefix = null, step = null, stepsState = null, viewers = null, viewerBusy = {}, now = new Date() }) {
  const lang = displayContext(hass).lang;
  const settings = config?.settings ?? {};
  const linksView = linksModel({ config, hass, state: links, now, narrow });
  const admin = Boolean(hass?.user?.is_admin);
  // The choice and the steps are for administrators only.
  const stepNow = admin && config?.settings ? step : null;
  return {
    steps: stepNow == null ? null : stepsModel({ config, hass, step: stepNow, state: stepsState ?? newStepsState(), prefix, users: viewers }),
    // Who sees the page: only administrators see the row and its page.
    who: admin
      ? {
          summary: viewerSummary(viewers, lang) ?? '',
          rows: viewerRows(viewers, config, hass, viewerBusy),
          replace: settings.sidebar !== false && settings.replace_calendar === true,
          busy: Object.keys(viewerBusy).length > 0,
        }
      : null,
    ways: admin && config?.settings ? { lang, mode: stepNow == null ? 'overview' : 'steps', step: stepNow } : null,
    ask: ask
      ? {
          question: ask.question ?? editorText(lang, 'leave_question'),
          keep: ask.keep ?? editorText(lang, 'keep'),
          confirm: ask.confirm ?? editorText(lang, 'discard'),
          detail: ask.detail ?? null,
        }
      : null,
    types: typesModel({ config, hass, lang, page: typePage ?? undefined, form: editor, busy: typeBusy, note: typeNote, admin }),
    calendars: calendarsModel({ config, hass, lang, page: calendarPage ?? undefined, form: calendarForm, busy: calendarBusy, note: calendarNote, admin }),
    links: linksView,
    lang,
    narrow: Boolean(narrow),
    section,
    waiting: Boolean(waiting),
    notes,
    sections: SECTIONS.map((item) => ({ ...item, name: settingsText(lang, `${item.key}_name`), summary: sectionSummary(item.key, config, lang, linksView) })),
    routine: routineRows(config, pending),
    name: { text: nameEdit?.text ?? settings.sidebar_title ?? '' },
    page: {
      firstTab: settings.first_tab === 'today' ? 'today' : 'calendar',
      access: settings.settings_access === 'everyone' ? 'everyone' : 'admin',
      canEditAccess: settings.can_edit_access === true,
      sidebar: settings.sidebar !== false,
      replace: settings.replace_calendar === true,
      // The page itself is the replaced calendar: switching it off moves the page first.
      replaced: prefix === '/calendar',
      title: settings.sidebar_title ?? '',
      admin,
      // What the switch shows while it saves.
      noHumor: humour ?? settings.no_humor === true,
    },
  };
}

/** Everything of a model that is drawn except the typed text, as one comparable text. */
export function drawnKey(model) {
  const { page, types, calendars, links, name, steps, ...rest } = model;
  // The name typed on the step "This page" is kept in the field itself.
  const stepsKey = steps?.page ? { ...steps, page: { ...steps.page, title: null } } : steps;
  return JSON.stringify([rest, page, typesKey(types), calendarsKey(calendars), linksKey(links), stepsKey]);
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
  if (text?.done) node.prepend(icon(doc, 'mdi:check'));
  return node;
}

/** One line of a setting: its name, a gray note, and the control at the right. */
function settingRow(doc, name, small, control) {
  const line = el(doc, 'div', 'row setting');
  const words = el(doc, 'span', 'text');
  words.append(name, ...(small ? [el(doc, 'span', 'small', small)] : []));
  const end = el(doc, 'span', 'control');
  end.append(control);
  line.append(words, end);
  return line;
}

function switchNode(doc, { label, on, disabled, focus, toggle }) {
  const node = el(doc, 'button', 'switch');
  node.type = 'button';
  node.setAttribute('role', 'switch');
  node.setAttribute('aria-checked', String(on));
  node.setAttribute('aria-label', label);
  node.setAttribute('data-focus', focus);
  if (disabled) node.setAttribute('aria-disabled', 'true');
  node.addEventListener('click', () => {
    if (!disabled) toggle?.(!on);
  });
  return node;
}

function renderRoutine(doc, model, { toggle }) {
  const box = el(doc, 'section', 'box wide');
  box.setAttribute('aria-labelledby', 'routine-title');
  const title = el(doc, 'h2', null, settingsText(model.lang, 'routine_name'));
  title.id = 'routine-title';
  box.append(title, el(doc, 'p', 'small', settingsText(model.lang, 'routine_text')));
  if (model.waiting) box.setAttribute('aria-busy', 'true');
  for (const row of model.routine) {
    const badge = el(doc, 'span', 'round');
    badge.append(icon(doc, row.icon));
    if (row.color) {
      badge.style?.setProperty?.('background', row.color);
      badge.style?.setProperty?.('color', textColorOn(row.color) || '#ffffff');
    }
    const line = settingRow(
      doc,
      row.name,
      null,
      switchNode(doc, { label: row.name, on: row.on, disabled: model.waiting, focus: `type-${row.key}`, toggle: (on) => toggle?.(row.key, on) }),
    );
    line.prepend(badge);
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

/** The sheet beside the switch; design.css draws and moves it by `data-state`. */
export function jokeNode(doc, state) {
  const make = (tag) => doc.createElementNS('http://www.w3.org/2000/svg', tag);
  const svg = make('svg');
  svg.setAttribute('class', 'joke');
  svg.setAttribute('data-state', state);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, d] of JOKE_PATHS) {
    const path = make('path');
    if (name) path.setAttribute('class', name);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function renderHumour(doc, model, { humour, joke }) {
  const { lang, page } = model;
  const line = el(doc, 'div', 'row humour');
  const words = el(doc, 'span', 'text');
  words.append(el(doc, 'span', null, settingsText(lang, 'humour_name')), el(doc, 'span', 'small', settingsText(lang, 'humour_text')));
  const switcher = el(doc, 'button', 'switch');
  switcher.type = 'button';
  switcher.setAttribute('role', 'switch');
  switcher.setAttribute('aria-checked', String(page.noHumor));
  switcher.setAttribute('aria-label', settingsText(lang, 'humour_name'));
  switcher.setAttribute('data-focus', 'humour');
  switcher.addEventListener('click', () => humour?.(!page.noHumor));
  line.append(joke ?? jokeNode(doc, page.noHumor ? 'locked' : 'open'), words, switcher);
  const answer = note(doc, model, 'humour');
  if (model.notes?.humour && !model.notes.humour.problem) answer.prepend(icon(doc, 'mdi:check'));
  return [line, answer];
}

function chevronRow(doc, name, small, focus, click) {
  const row = el(doc, 'button', 'row');
  row.type = 'button';
  row.setAttribute('data-focus', focus);
  const words = el(doc, 'span', 'text');
  words.append(name, ...(small ? [el(doc, 'span', 'small', small)] : []));
  row.append(words, icon(doc, 'mdi:chevron-right'));
  row.addEventListener('click', click);
  return row;
}

/** The box "This page": one row per setting, the joke switch last. */
function renderPage(doc, model, handlers) {
  const { pick, integration, open } = handlers;
  const { lang, page } = model;
  const box = el(doc, 'section', 'box wide');
  box.setAttribute('aria-labelledby', 'page-title');
  const heading = el(doc, 'h2', null, settingsText(lang, 'page_name'));
  heading.id = 'page-title';
  box.append(heading);
  const text = (key) => settingsText(lang, key);

  box.append(
    settingRow(doc, text('sidebar'), page.sidebar ? '' : text('sidebar_off'), switchNode(doc, { label: text('sidebar'), on: page.sidebar, disabled: !page.admin, focus: 'sidebar', toggle: (on) => pick?.('sidebar', on) })),
  );
  if (model.who) box.append(chevronRow(doc, stepsText(lang, 'who_name'), model.who.summary, 'who', () => open?.('who')));
  box.append(
    chevronRow(doc, text('name_name'), page.title || text('calendar'), 'name', () => open?.('name')),
    settingRow(
      doc,
      text('replace'),
      page.sidebar ? text('replace_note') : text('replace_needs_sidebar'),
      switchNode(doc, { label: text('replace'), on: page.replace, disabled: !page.admin || !page.sidebar, focus: 'replace', toggle: (on) => pick?.('replace_calendar', on) }),
    ),
    settingRow(
      doc,
      text('opens_with'),
      '',
      choice(doc, text('opens_with'), ['calendar', 'today'].map((value) => ({ value, group: 'first', text: text(value) })), page.firstTab, false, (value) => pick?.('first_tab', value)),
    ),
    settingRow(
      doc,
      text('who_changes'),
      text('who_note'),
      choice(
        doc,
        text('who_changes'),
        [
          { value: 'admin', group: 'access', text: text('only_admins') },
          { value: 'everyone', group: 'access', text: text('everyone') },
        ],
        page.access,
        !page.canEditAccess,
        (value) => pick?.('settings_access', value),
      ),
    ),
  );
  if (page.admin) box.append(chevronRow(doc, text('more'), text('more_note'), 'more', () => integration?.()));
  // Always the last setting, the same in every extension of the owner.
  box.append(...renderHumour(doc, model, handlers));
  return box;
}

/** The box "Areas": one row per area with what is set. */
function renderAreas(doc, model, handlers) {
  const box = el(doc, 'section', 'box wide');
  box.setAttribute('aria-labelledby', 'areas-title');
  const heading = el(doc, 'h2', null, settingsText(model.lang, 'areas'));
  heading.id = 'areas-title';
  box.append(heading);
  for (const section of model.sections) {
    const row = el(doc, 'button', 'row');
    row.type = 'button';
    row.setAttribute('data-focus', `section-${section.key}`);
    const badge = el(doc, 'span', 'round');
    badge.append(icon(doc, section.icon));
    const words = el(doc, 'span', 'text');
    words.append(section.name, el(doc, 'span', 'small', section.summary));
    row.append(badge, words, icon(doc, 'mdi:chevron-right'));
    row.addEventListener('click', () => handlers.open?.(section.key));
    box.append(row);
  }
  return box;
}

/** The form "Name in the sidebar": nothing is saved before Save. */
function renderName(doc, model, handlers) {
  const { lang } = model;
  const { name } = handlers;
  const box = el(doc, 'section', 'box wide');
  const form = el(doc, 'div', 'form');
  const field = el(doc, 'label', 'field');
  const input = el(doc, 'input');
  input.type = 'text';
  input.value = model.name.text;
  input.setAttribute('placeholder', settingsText(lang, 'calendar'));
  input.setAttribute('data-focus', 'sidebar-title');
  input.setAttribute('enterkeyhint', 'done');
  input.addEventListener('input', () => name?.input(input.value));
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') name?.save(input.value);
  });
  field.append(el(doc, 'span', null, settingsText(lang, 'name_name')), input, el(doc, 'span', 'small', settingsText(lang, 'name_note')));
  const actions = el(doc, 'div', 'actions');
  actions.append(
    textButton(doc, settingsText(lang, 'cancel'), 'button', 'cancel', () => name?.cancel()),
    textButton(doc, settingsText(lang, 'save'), 'button main', 'save', () => name?.save(input.value)),
  );
  form.append(field, actions);
  box.append(form, note(doc, model, 'name'));
  return box;
}

function renderSection(doc, model, key, handlers) {
  if (key === 'links') return renderLinks(doc, model.links, handlers.links ?? {});
  return key === 'routine' ? renderRoutine(doc, model, handlers) : renderName(doc, model, handlers);
}

/**
 * The tab as nodes. `handlers`: `toggle(typeKey, on)`, `pick(setting, value)`,
 * `title` (`input(text)` and `save(text)`), `integration()`, `open(section)`
 * and `back()`. Every text is set with textContent.
 */
export function renderSettings(doc, model, handlers = {}) {
  const root = renderContent(doc, model, handlers);
  if (model.ask) {
    // Nothing else can be operated while the question is open.
    for (const node of root.children) node.setAttribute('inert', '');
    root.append(renderQuestion(doc, model, handlers));
  }
  return root;
}

/**
 * The question before unsaved changes go, or before a field is removed: over
 * the page, so it is always in sight.
 */
function renderQuestion(doc, model, handlers) {
  const layer = el(doc, 'div', 'ask-layer');
  const dialog = el(doc, 'div', 'dialog');
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-modal', 'true');
  const question = el(doc, 'h2', null, model.ask.question);
  question.id = 'leave-question';
  dialog.setAttribute('aria-labelledby', question.id);
  const actions = el(doc, 'div', 'actions');
  actions.append(
    textButton(doc, model.ask.keep, 'button', 'keep', () => handlers.keep?.()),
    textButton(doc, model.ask.confirm, 'button danger', 'discard', () => handlers.discard?.()),
  );
  dialog.append(question);
  if (model.ask.detail) {
    const detail = el(doc, 'p', 'small', model.ask.detail);
    detail.id = 'leave-detail';
    dialog.setAttribute('aria-describedby', detail.id);
    dialog.append(detail);
  }
  dialog.append(actions);
  dialog.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') handlers.keep?.();
  });
  layer.append(dialog);
  return layer;
}

function wayBack(doc, model, handlers, title) {
  const head = el(doc, 'div', 'way-back wide');
  const back = el(doc, 'button', 'button round-only');
  back.type = 'button';
  back.setAttribute('aria-label', settingsText(model.lang, 'back'));
  back.setAttribute('data-focus', 'back');
  back.append(icon(doc, 'mdi:arrow-left'));
  back.addEventListener('click', () => handlers.back?.());
  head.append(back, el(doc, 'h2', null, title));
  return head;
}

function renderContent(doc, model, handlers) {
  const root = el(doc, 'div', 'content settings');
  if (model.steps) {
    root.append(renderWays(doc, model.ways, handlers.steps ?? {}), ...renderSteps(doc, model.steps, handlers.steps ?? {}));
    return root;
  }
  if (!model.section) {
    if (model.ways) root.append(renderWays(doc, model.ways, handlers.steps ?? {}));
    // The areas, then the settings of the page itself; side by side where there is room.
    const areas = renderAreas(doc, model, handlers);
    const settings = renderPage(doc, model, handlers);
    const answer = note(doc, model, 'page');
    if (model.narrow) {
      const col = el(doc, 'div', 'col');
      col.append(areas, settings, answer);
      root.append(col);
    } else {
      const left = el(doc, 'div', 'col two-thirds');
      left.append(areas);
      const right = el(doc, 'div', 'col third');
      right.append(settings, answer);
      root.append(left, right);
    }
    return root;
  }
  // Every page of the event types and of the calendars has its own way back, at every width.
  if (model.section === 'types') {
    root.append(...renderTypes(doc, model.types, handlers.types ?? {}));
    return root;
  }
  if (model.section === 'calendars') {
    root.append(...renderCalendars(doc, model.calendars, handlers.calendars ?? {}));
    return root;
  }
  if (model.section === 'who') {
    root.append(wayBack(doc, model, handlers, stepsText(model.lang, 'who_name')));
    // Only administrators get here; anyone else sees the way back alone.
    if (!model.who) return root;
    const box = el(doc, 'section', 'box wide');
    if (model.who.busy) box.setAttribute('aria-busy', 'true');
    box.append(...renderViewers(doc, { lang: model.lang, rows: model.who.rows, replace: model.who.replace, busy: model.who.busy }, (id, on) => handlers.viewer?.(id, on)));
    root.append(box, note(doc, model, 'who'));
    return root;
  }
  const title = model.section === 'name' ? settingsText(model.lang, 'name_name') : model.sections.find((item) => item.key === model.section)?.name;
  root.append(wayBack(doc, model, handlers, title ?? ''));
  // The area's name stands beside the arrow, not again in its box.
  const node = renderSection(doc, model, model.section, handlers);
  node.className = `${node.className.replace(/\bthird\b/, 'wide')} in-section`;
  root.append(node);
  return root;
}

// Only what this tab needs besides design.css.
export const SETTINGS_STYLE = `
  .content.settings { padding: 0; overflow: visible; }
  .cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .text > .cut { display: block; }
  .text { min-width: 0; }
  .col { display: grid; gap: 16px; align-content: start; min-width: 0; }
  button.row { text-align: left; }
  .form { display: grid; gap: 16px; max-width: 640px; }
  .form .actions { justify-content: flex-end; }
  .box > .small { margin-bottom: var(--s2); }
  .in-section > h2 { display: none; }
  .ask-layer { position: fixed; inset: 0; z-index: 10; display: flex; align-items: flex-end; justify-content: center; padding: var(--s3); background: rgba(0, 0, 0, 0.4); }
  .narrow .ask-layer { padding: 0; }
  .choice { justify-self: start; }
  .row.setting > .text { flex: 1 1 0; }
  .row.setting:has(.select, .choice) > .text { flex: 1 1 16em; }
  .row.humour { border-top: 1px solid var(--divider-color); }
  .answer > .symbol { flex: none; --mdc-icon-size: 18px; }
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
    // The open form of the name: { text }, or null.
    this._nameEdit = null;
    this._prefix = null;
    // The switch "no sense of humour": the value being saved, and its sheet.
    this._humour = null;
    this._joke = null;
    this._waiting = false;
    // The page of the event types the address names, and its open form:
    // { view, key, field, draft, original, errors, query, waiting, note } (newForm).
    this._typePage = null;
    this._editor = null;
    // A change on the page of one type being saved: { key, draft }; and what came of the last one.
    this._typeBusy = null;
    this._typeNote = null;
    // The page of the calendars the address names, its open form (newCalendarForm),
    // a change on the page of one calendar being saved ({ entity, draft }) and what came of the last one.
    this._calPage = null;
    this._calForm = null;
    this._calBusy = null;
    this._calNote = null;
    // The question about unsaved changes: { drop, action }, or null.
    this._ask = null;
    this._onPopState = (ev) => this._popState(ev);
    // The links section: { events, failed, answered, busy, asking, problems }, or null until it is shown.
    this._links = null;
    // Set by the page: told of a change (with the fresh config if there is one),
    // of a refusal because the right is gone, and asked to move or follow a link.
    this.onChanged = null;
    this.onDenied = null;
    this.onNavigate = null;
    this.onIntegration = null;
    this.onPath = null;
    // Set by the page: "Enter the first event" and "Go to Today" of the summary.
    this.onNewEvent = null;
    this.onSelectTab = null;
    // The step the address names (1 to 4, 'done', or null), whether it is the bare tab,
    // and what the user changed on the open step.
    this._routeStep = null;
    this._bare = false;
    this._redirected = false;
    this._stepSeen = null;
    this._stepsState = newStepsState();
    // The users of cunning_plan/viewers (administrators only; null until they
    // came), whether they are asked for, and the switch being saved ({ id: sees }).
    this._viewers = null;
    this._viewersAsked = false;
    this._viewerBusy = {};
  }

  set hass(hass) {
    this._hass = hass;
    this._syncCalendarForm();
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

  /** The editors with changes nobody saved. */
  _dirtySlots() {
    const slots = [];
    const type = this._editor;
    if (type && !type.waiting && isDirty(type.draft, type.original)) slots.push('_editor');
    const calendar = this._calForm;
    if (calendar && !calendar.waiting && isCalendarDirty(calendar.draft, calendar.original)) slots.push('_calForm');
    const name = this._nameEdit;
    if (name && name.text.trim() !== (this._config?.settings?.sidebar_title ?? '')) slots.push('_nameEdit');
    return slots;
  }

  /**
   * Run `action` later if `slots` hold unsaved changes: ask, and only the
   * button "Discard" drops them. Returns whether it asks.
   */
  _hold(action, slots = this._dirtySlots()) {
    const dirty = this._dirtySlots().filter((slot) => slots.includes(slot));
    if (!dirty.length) return false;
    this._ask = { drop: dirty, action };
    this._focusNext = 'keep';
    this._render();
    return true;
  }

  /** For the page, before it changes the tab: true if Setup asks first. */
  guard(action) {
    return this._hold(action);
  }

  /**
   * Back of the browser with unsaved changes: put the address back and ask.
   * Home Assistant may have followed Back already, so it is told again.
   */
  _popState(ev) {
    if (!this._dirtySlots().length) return;
    ev.stopImmediatePropagation?.();
    const location = globalThis.location;
    const target = `${location.pathname}${location.search}`;
    globalThis.history.pushState(globalThis.history.state ?? null, '', this._address ?? target);
    globalThis.dispatchEvent?.(new CustomEvent('location-changed', { detail: { replace: false } }));
    this._hold(() => this.onPath?.(target));
  }

  /** The scrolling element around the tab (the page's content), or null. */
  _scroller() {
    let node = this.parentElement;
    while (node && !(node.scrollHeight > node.clientHeight && /auto|scroll/.test(globalThis.getComputedStyle?.(node).overflowY))) node = node.parentElement;
    return node ?? null;
  }

  /** Home Assistant builds the page anew when its title changes: keep the place. */
  _keepScroll() {
    const scroller = this._scroller();
    if (!scroller) return;
    // This element is the one that goes; only the new one scrolls back.
    this._keptScroll = true;
    globalThis.sessionStorage?.setItem(SCROLL_KEY, JSON.stringify({ top: scroller.scrollTop, at: Date.now() }));
  }

  /** Leave the answer for the element that Home Assistant may build in place of this one. */
  _keepNote() {
    const kept = this._notes.page;
    if (kept) globalThis.sessionStorage?.setItem(NOTE_KEY, JSON.stringify({ ...kept, at: Date.now() }));
  }

  /** Take the answer the element before this one left: once, and only if it is fresh. */
  _restoreNote() {
    const storage = globalThis.sessionStorage;
    const kept = storage?.getItem(NOTE_KEY);
    if (!kept) return;
    storage.removeItem(NOTE_KEY);
    try {
      const { text, problem, done, at } = JSON.parse(kept);
      if (typeof text === 'string' && text && Date.now() - at <= SCROLL_KEEP_MS) this._note('page', text, problem === true, done === true);
    } catch {
      // Not ours: forget it.
    }
  }

  _restoreScroll() {
    const storage = globalThis.sessionStorage;
    const kept = storage?.getItem(SCROLL_KEY);
    if (!kept || !this._config || this._keptScroll) return;
    let place = null;
    try {
      place = JSON.parse(kept);
    } catch {
      // Not ours: forget it.
    }
    if (!place || Date.now() - place.at > SCROLL_KEEP_MS) {
      storage.removeItem(SCROLL_KEY);
      return;
    }
    globalThis.requestAnimationFrame?.(() => {
      const scroller = this._scroller();
      if (!scroller) return;
      scroller.scrollTop = place.top;
      // The links arrive later and make the tab longer: try again then.
      if (Math.abs(scroller.scrollTop - place.top) < 2 && !this._links?.loading) storage.removeItem(SCROLL_KEY);
    });
  }

  /** The answer of cunning_plan/config the page has. */
  set config(value) {
    this._config = value;
    this._syncTypeForm(true);
    this._syncCalendarForm(true);
    this._render();
  }

  get config() {
    return this._config;
  }

  /** The page's address: its second part names the open section. */
  set route(value) {
    // Where the page lives: `/cunning_plan`, or `/calendar` when it replaces the standard calendar.
    this._prefix = value?.prefix ?? null;
    this._routed = true;
    // So does leaving Setup for another tab (the element stays) or for the steps.
    if (value?.path && (!value.path.startsWith('/setup') || this._routeStep != null)) this._forgetNotes();
    this._routeStep = stepFromRoute(value);
    this._bare = isBareSetup(value);
    if (!this._bare) this._redirected = false;
    const page = typePageFromRoute(value);
    const moved = JSON.stringify(page) !== JSON.stringify(this._typePage);
    this._typePage = page;
    // What came of a change belongs to the page it was made for.
    if (moved && this._typeNote && this._typeNote.path !== typePath(page)) this._typeNote = null;
    const calPage = calendarPageFromRoute(value);
    const calMoved = JSON.stringify(calPage) !== JSON.stringify(this._calPage);
    this._calPage = calPage;
    if (calMoved && this._calNote && this._calNote.path !== calendarPath(calPage)) this._calNote = null;
    const section = sectionFromRoute(value);
    if (section === this._section && (moved || calMoved)) {
      // Another page of the same area: it opens at its top.
      if (section === 'types' || section === 'calendars') this._scrollTo = 0;
      this._syncTypeForm();
      this._syncCalendarForm();
      this._render();
    }
    this.section = section;
  }

  /** The open section of the narrow list (from the address), or null. */
  set section(value) {
    const key = value ?? null;
    if (key === this._section) return;
    // What came of a change belongs to the page one leaves.
    this._forgetNotes(NOTES_OF[this._section ?? 'overview'] ?? []);
    this._section = key;
    // Another page asks for the users again; the old answer stays until then.
    this._viewersAsked = false;
    // Another address ends a form; with unsaved changes Back asked before it got here.
    this._syncTypeForm();
    if (key !== 'calendars') this._calNote = null;
    this._syncCalendarForm();
    // The form of the name starts from what is saved; leaving it unchanged forgets it.
    if (key === 'name') this._nameEdit ??= { text: this._config?.settings?.sidebar_title ?? '' };
    else if (!this._dirtySlots().includes('_nameEdit')) this._nameEdit = null;
    this._render();
  }

  get section() {
    return this._section;
  }

  connectedCallback() {
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      this._root.addEventListener?.('keydown', lib.keepListKey);
      const style = document.createElement('style');
      style.textContent = DESIGN + SYMBOL_STYLES + SETTINGS_STYLE + TYPES_STYLE + CALENDARS_STYLE + LINKS_STYLE + STEPS_STYLE;
      this._content = document.createElement('div');
      this._root.append(style, this._content);
      this.classList?.toggle('page', true);
    }
    globalThis.addEventListener?.('popstate', this._onPopState, true);
    this._restoreNote();
    this._render();
  }

  disconnectedCallback() {
    globalThis.removeEventListener?.('popstate', this._onPopState, true);
  }

  /** Drop these answers (all by default), and the one left for an element built anew. */
  _forgetNotes(keys = Object.keys(this._notes)) {
    for (const key of keys) this._note(key, '');
    if (keys.includes('page')) globalThis.sessionStorage?.removeItem(NOTE_KEY);
  }

  _lang() {
    return displayContext(this._hass).lang;
  }

  _note(key, text, problem = false, done = false) {
    if (text) this._notes = { ...this._notes, [key]: { text, problem, done } };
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
      this._note(key, refusedText(error, lang, (message) => settingsText(lang, 'refused', { message })), true);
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
      await command(hass, routineMessage(typeKey, on));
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
    this._note('routine', settingsText(this._lang(), fresh ? 'saved' : 'saved_late'), false, Boolean(fresh));
    if (fresh) this._config = fresh;
    const { [typeKey]: dropped, ...rest } = this._pending;
    this._pending = rest;
    this.onChanged?.(fresh);
    this._render();
  }

  /** Save one setting of "This page"; the server answers with the settings. */
  async _pick(setting, value) {
    const hass = this._hass;
    if (!hass?.callWS) return;
    this._note('page', '');
    // Home Assistant may build the page anew when the sidebar changes: keep the place.
    const panel = setting === 'sidebar' || setting === 'replace_calendar';
    if (panel) {
      // The page open at /calendar would turn into the standard calendar: leave it first.
      if (value === false && this._prefix === '/calendar') this.onPath?.('/cunning_plan/setup', { replace: true });
      this._keepScroll();
    }
    try {
      const settings = await command(hass, settingsMessage({ [setting]: value }));
      this._config = { ...this._config, settings };
      this._note('page', settingsText(this._lang(), 'saved'), false, true);
      if (panel) this._keepNote();
      this.onChanged?.(this._config);
    } catch (error) {
      if (panel) globalThis.sessionStorage?.removeItem(SCROLL_KEY);
      this._fail('page', error);
      if (panel) this._keepNote();
    }
    this._render(true);
  }

  /**
   * The switch moves and is saved at once; switched on, the sheet laughs
   * before it is blacked out, unless less motion is wanted. Refused, both go back.
   */
  async _setHumour(off) {
    const hass = this._hass;
    if (!hass?.callWS || this._humour !== null) return;
    this._humour = off;
    this._note('humour', '');
    this._render();
    const laugh = off && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (laugh) this._jokeState('laughing');
    const laughed = laugh ? new Promise((resolve) => setTimeout(resolve, LAUGH_MS)) : null;
    let settings;
    try {
      settings = await command(hass, settingsMessage({ no_humor: off }));
    } catch (error) {
      this._humour = null;
      this._fail('humour', error);
      this._render();
      this._jokeState(off ? 'open' : 'locked');
      return;
    }
    // The expressions go at once; the sheet finishes its laugh first.
    this._config = { ...this._config, settings };
    this.onChanged?.(this._config);
    if (laughed) await laughed;
    this._humour = null;
    this._note('humour', settingsText(this._lang(), off ? 'humour_on' : 'humour_off'));
    this._render();
    this._jokeState(off ? 'locked' : 'open');
  }

  /** Set on the drawn sheet itself, so that the black bars slide over it. */
  _jokeState(state) {
    // Styles of a sheet just put back are worked out first, else nothing moves.
    this._joke?.getBoundingClientRect?.();
    this._joke?.setAttribute('data-state', state);
  }

  /** Save the name in the sidebar; empty means "Calendar". */
  async _saveTitle(text) {
    const hass = this._hass;
    if (!hass?.callWS) return;
    const title = String(text ?? '').trim();
    if (title === (this._config?.settings?.sidebar_title ?? '')) return;
    this._note('page', '');
    this._keepScroll();
    try {
      const settings = await command(hass, settingsMessage({ sidebar_title: title }));
      this._config = { ...this._config, settings };
      this._note('page', settingsText(this._lang(), 'saved'), false, true);
      this._keepNote();
      this.onChanged?.(this._config);
    } catch (error) {
      globalThis.sessionStorage?.removeItem(SCROLL_KEY);
      this._fail('page', error);
      this._keepNote();
    }
    this._render(true);
  }

  /** Save on the form of the name: back to the overview first, then the server. */
  _saveName(text) {
    this._nameEdit = null;
    this.onNavigate?.('overview');
    return this._saveTitle(text);
  }

  /** The handlers of the form of the name; Cancel and the way back ask before they drop a change. */
  _nameHandlers() {
    const leave = () => this._leaveTo(null);
    return {
      input: (text) => {
        if (this._nameEdit) this._nameEdit.text = text;
      },
      save: (text) => this._saveName(text),
      cancel: leave,
    };
  }

  /** Go to the overview (or the area), asking first about unsaved changes. */
  _leaveTo(section) {
    const go = () => this.onNavigate?.(section ?? 'overview');
    if (!this._hold(go)) go();
  }

  /** The users and their switch: read with the overview, the page and the steps, for administrators. */
  _syncViewers(step) {
    // Not before the address is known: the page sets it first, and another page needs no users.
    if (this._viewersAsked || !this._routed || !this._config?.settings || !this._hass?.user?.is_admin || !this._hass.callWS) return;
    const shown = step == null ? this._section == null || this._section === 'who' : step === 4 || step === 'done';
    if (!shown) return;
    this._viewersAsked = true;
    this._loadViewers();
  }

  async _loadViewers() {
    const seq = (this._viewersSeq = (this._viewersSeq ?? 0) + 1);
    let result;
    try {
      result = await this._hass.callWS({ type: `${DOMAIN}/viewers` });
    } catch (error) {
      console.error('cunning-plan-settings: who sees the page could not be read', error);
      return;
    }
    if (seq !== this._viewersSeq || !Array.isArray(result?.users)) return;
    this._viewers = result.users;
    this._render();
  }

  /** A switch on "Who sees the page": saved at once, and back if the server refuses. */
  async _saveViewer(id, sees) {
    const hass = this._hass;
    if (!hass?.callWS || Object.keys(this._viewerBusy).length) return;
    this._viewerBusy = { [id]: sees };
    this._note('who', '');
    this._render();
    try {
      const result = await command(hass, { type: `${DOMAIN}/viewers/save`, changes: [{ user_id: id, sees }] });
      // A later read must not put back what was there before the save.
      this._viewersSeq = (this._viewersSeq ?? 0) + 1;
      if (Array.isArray(result?.users)) this._viewers = result.users;
      this._note('who', settingsText(this._lang(), 'saved'), false, true);
    } catch (error) {
      this._fail('who', error);
    }
    this._viewerBusy = {};
    this._render();
  }

  /** The links read the next 30 days when the section is shown, not before. */
  _syncLinks() {
    // The overview counts them, the area lists them: one read serves both.
    const shown = Boolean(this._config) && (!this._section || this._section === 'links');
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

  /**
   * The step shown: the one the address names, or for the bare tab of an
   * administrator who has not finished the saved one. Null for the overview
   * and for everyone else.
   */
  _currentStep() {
    if (!this._hass?.user?.is_admin || !this._config?.settings) return null;
    if (this._routeStep != null) return this._routeStep;
    if (this._bare && !setupState(this._config).done) return Number(stepTarget(this._config)) || 'done';
    return null;
  }

  /** The bare tab of a setup that is not done goes to its step (once per visit). */
  _redirectToStep() {
    if (!this._bare || this._redirected || this._currentStep() == null) return;
    this._redirected = true;
    this.onPath?.(`${this._prefix || `/${DOMAIN}`}/setup/${stepPath(stepTarget(this._config))}`, { replace: true });
  }

  _render(force = false) {
    if (!this._content || !this._hass) return;
    this._syncLinks();
    this._redirectToStep();
    const step = this._currentStep();
    if (step !== this._stepSeen) {
      // Another step starts from what is saved, and its title takes the focus.
      this._stepSeen = step;
      this._stepsState = newStepsState();
      this._viewersAsked = false;
      if (typeof step === 'number') this._focusNext = 'title';
    }
    this._syncViewers(step);
    this.classList?.toggle('dark', Boolean(this._hass.themes?.darkMode));
    this._content.className = this._narrow ? 'narrow' : '';
    // Where the page is, to stay there when Back meets unsaved changes. Not
    // taken while there are some: Home Assistant may draw the address Back went to.
    if (globalThis.location && !this._dirtySlots().length) this._address = `${globalThis.location.pathname}${globalThis.location.search}`;
    const model = settingsModel({
      config: this._config,
      hass: this._hass,
      narrow: this._narrow,
      ask: this._ask ? { question: this._ask.question, confirm: this._ask.confirm, keep: this._ask.keep, detail: this._ask.detail } : null,
      section: this._section,
      pending: this._pending,
      nameEdit: this._nameEdit,
      prefix: this._prefix,
      notes: this._notes,
      waiting: this._waiting,
      humour: this._humour,
      typePage: this._typePage,
      editor: this._editor,
      typeBusy: this._typeBusy,
      typeNote: this._typeNote,
      calendarPage: this._calPage,
      calendarForm: this._calForm,
      calendarBusy: this._calBusy,
      calendarNote: this._calNote,
      links: this._links,
      step,
      stepsState: this._stepsState,
      viewers: this._viewers,
      viewerBusy: this._viewerBusy,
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
    // One sheet for all drawings: a new one would not move.
    this._joke ??= jokeNode(document, model.page.noHumor ? 'locked' : 'open');
    if (this._humour === null) this._joke.setAttribute('data-state', model.page.noHumor ? 'locked' : 'open');
    this._content.replaceChildren(
      renderSettings(document, model, {
        joke: this._joke,
        humour: (off) => this._setHumour(off),
        toggle: (typeKey, on) => this._toggle(typeKey, on),
        pick: (setting, value) => this._pick(setting, value),
        name: this._nameHandlers(),
        discard: () => this._discard(),
        keep: () => {
          this._ask = null;
          this._render();
        },
        types: this._typeHandlers(),
        calendars: this._calendarHandlers(),
        links: this._linkHandlers(),
        steps: this._stepsHandlers(),
        viewer: (id, sees) => this._saveViewer(id, sees),
        integration: () => this.onIntegration?.(),
        open: (section) => this._leaveTo(section),
        back: () => this._leaveTo(null),
      }),
    );
    if (this._scrollTo != null) {
      const scroller = this._scroller();
      if (scroller) scroller.scrollTop = this._scrollTo;
      this._scrollTo = null;
    }
    this._restoreScroll();
    const focusKey = this._focusNext ?? focused;
    this._focusNext = null;
    if (focusKey) {
      for (const node of this._content.querySelectorAll?.('[data-focus]') ?? []) {
        if (node.getAttribute('data-focus') === focusKey) node.focus?.();
      }
    }
  }

  // --- The steps ---

  _stepsRows(step) {
    const lang = this._lang();
    const state = this._stepsState;
    if (step === 1) return peopleRows(this._config, this._hass, state, lang);
    if (step === 2) return foreignRows(this._config, this._hass, state, lang);
    return presetRows(this._config, lang, state);
  }

  _stepsHandlers() {
    const change = (edit) => {
      if (this._stepsState.busy) return;
      edit(this._stepsState);
      this._render();
    };
    return {
      go: (step) => this._leaveTo(stepPath(step)),
      back: () => this._leaveTo(stepPath((this._currentStep() ?? 2) - 1)),
      way: (value) => this._leaveTo(value === 'overview' ? null : stepPath(stepTarget(this._config))),
      toggle: (key, on) =>
        change((state) => {
          if (this._currentStep() === 3) state.types[key] = on;
          else if (key === 'family') state.family = on;
          else state.people[key] = on;
        }),
      picker: (key) => change((state) => (state.picker = state.picker === key ? null : key)),
      color: (key, hex) =>
        change((state) => {
          state.colors[key] = hex;
          state.picker = null;
        }),
      person: (entity, person) => change((state) => (state.foreign[entity] = { ...state.foreign[entity], person })),
      show: (entity, shown) => change((state) => (state.foreign[entity] = { ...state.foreign[entity], shown })),
      // Typed text stays in its field: the page is not drawn anew.
      title: (text) => {
        if (!this._stepsState.busy) this._stepsState.title = text;
      },
      replace: (on) => change((state) => (state.replace = on)),
      // Sent only with Finish, as everything of this step.
      viewer: (id, sees) => change((state) => (state.viewers[id] = sees)),
      main: () => this._stepMain(),
      leaveOut: () => this._stepLeaveOut(),
      newEvent: () => this.onNewEvent?.(),
      today: () => this.onSelectTab?.('today'),
    };
  }

  /** Store where the setup stands; the server answers with the settings. */
  async _saveSetup(message) {
    const settings = await command(this._hass, message);
    this._config = { ...this._config, settings };
    this.onChanged?.(this._config);
  }

  /** Create what `message` says (setup/create) and wait for the reload that brings it. */
  async _createStep(message, kind) {
    if (!message) return;
    const before = Object.keys(this._config?.[kind] ?? {}).length;
    const result = await command(this._hass, message);
    const created = result?.[kind]?.length ?? 0;
    if (!created) return;
    const fresh = await this._waitFor((config) => Object.keys(config[kind] ?? {}).length >= before + created);
    if (fresh) this._config = fresh;
    this.onChanged?.(fresh);
  }

  /** The words at the step for a refusal, and the right gone. */
  _stepFailed(error) {
    const state = this._stepsState;
    state.busy = false;
    state.note = { text: refusalText(error, this._lang(), refusedText), problem: true };
    if (isDenied(error)) this.onDenied?.();
    this._render();
  }

  /** The main button: do the step, store that it is done, go on. */
  async _stepMain() {
    const step = this._currentStep();
    const state = this._stepsState;
    if (typeof step !== 'number' || state.busy || !this._hass?.callWS) return;
    const lang = this._lang();
    state.busy = true;
    state.note = null;
    this._render();
    let path = afterStepPath(step);
    try {
      if (step === 1) await this._createStep(createCalendarsMessage(this._stepsRows(1), lang), 'calendars');
      else if (step === 2) {
        const message = foreignMessage(this._config, this._hass, this._stepsRows(2));
        if (message) {
          const result = await command(this._hass, message);
          this._config = applyCalendarsResult(this._config, result);
          this.onChanged?.(this._config);
        }
      } else if (step === 3) await this._createStep(createTypesMessage(this._stepsRows(3), lang), 'types');
      const patch = step === 4 ? pageChanges(this._config.settings, state) : {};
      if (step === 4) {
        // One message with every switch that changed, before the step is stored as done.
        const message = viewersMessage(this._viewers, state.viewers);
        if (message) {
          const result = await command(this._hass, message);
          if (Array.isArray(result?.users)) this._viewers = result.users;
        }
      }
      await this._saveSetup(doneMessage(this._config, step));
      if (Object.keys(patch).length) {
        // The page at /calendar would turn into the standard calendar: leave it first.
        if (patch.replace_calendar === false && this._prefix === '/calendar') {
          this.onPath?.(`/${DOMAIN}/setup/${path}`, { replace: true });
          path = null;
        }
        const settings = await command(this._hass, settingsMessage(patch));
        this._config = { ...this._config, settings };
        this.onChanged?.(this._config);
      }
    } catch (error) {
      this._stepFailed(error);
      return;
    }
    state.busy = false;
    if (path) this.onNavigate?.(path);
    this._render();
  }

  /** "Leave out": nothing is done, only stored, and the step is marked. */
  async _stepLeaveOut() {
    const step = this._currentStep();
    const state = this._stepsState;
    if (typeof step !== 'number' || state.busy || !this._hass?.callWS) return;
    state.busy = true;
    state.note = null;
    this._render();
    try {
      await this._saveSetup(leaveOutMessage(this._config, step));
    } catch (error) {
      this._stepFailed(error);
      return;
    }
    state.busy = false;
    this.onNavigate?.(afterStepPath(step));
    this._render();
  }

  // --- The event types ---

  /** The page of the event types that is shown, or null outside the area. */
  _shownTypePage() {
    if (this._section !== 'types' || !this._config) return null;
    return resolveTypePage(this._typePage ?? { view: 'list' }, this._config);
  }

  /**
   * Keep the form in step with the page: a form opens where the address names
   * one and goes when the address leaves it, unless it has changes nobody
   * saved (Back asked before it got here). `fresh`: a new config, which a
   * form without changes follows.
   */
  _syncTypeForm(fresh = false) {
    const editor = this._editor;
    if (editor?.waiting) return;
    const page = this._shownTypePage();
    const form = page && FORM_VIEWS.includes(page.view) ? page : null;
    const dirty = editor && isDirty(editor.draft, editor.original);
    if (editor && !dirty && (fresh || !isFormOf(editor, form))) this._editor = null;
    if (form && !this._editor) {
      this._editor = newForm(form, this._config);
      // The search text of the symbols stays when the config comes anew.
      if (editor && isFormOf(editor, form)) this._editor.query = editor.query;
      else if (form.view === 'new') this._focusNext = 'name';
      else if (form.view === 'field' && form.field == null) this._focusNext = 'field-name';
    }
  }

  /** The button of the question: drop the changes, then go where the tap wanted to go. */
  _discard() {
    const ask = this._ask;
    if (!ask) return;
    this._ask = null;
    for (const slot of ask.drop) this[slot] = null;
    ask.action();
    this._render();
  }

  _typeHandlers() {
    const edit = (change, silent = false) => {
      const editor = this._editor;
      if (!editor || editor.waiting) return;
      change(editor);
      if (!silent) this._render();
    };
    const page = () => this._shownTypePage();
    return {
      back: (path) => this._leaveTo(path),
      cancel: () => {
        const shown = page();
        this._leaveTo(shown?.view === 'new' ? 'types' : `types/${encodeURIComponent(shown?.key ?? '')}`);
      },
      open: (target) => this._leaveTo(typePath(target)),
      integration: () => this.onIntegration?.(),
      change: (key, patch, at) =>
        this._changeType(key, (draft) => {
          const { allow, ...rest } = patch;
          Object.assign(draft, rest);
          if (allow) Object.assign(draft.allow, allow);
        }, at),
      move: (step) => this._moveField(step),
      remove: () => this._askRemoveField(),
      removeType: () => this._askDelete('type'),
      set: (prop, value, silent) =>
        edit((editor) => {
          editor.draft[prop] = value;
          if (prop === 'name') delete editor.errors.name;
        }, silent),
      query: (text) =>
        edit((editor) => {
          editor.query = String(text ?? '');
        }),
      fieldSet: (prop, value, silent) =>
        edit((editor) => {
          editor.draft[prop] = value;
          if (prop === 'kind' && value !== 'choice') editor.draft.options = [];
          delete editor.errors.field;
        }, silent),
      allow: (entity, on) =>
        edit((editor) => {
          if (editor.draft.allow) editor.draft.allow[entity] = on;
          delete editor.errors.allow;
        }),
      save: () => this._saveForm(),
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
   * Send what a whole type draft changed: one type/save, then, after the
   * reload, one calendar/save for each calendar the type is taken out of.
   * Returns `{ key, late }`; a refusal is thrown with `saved` set once the
   * type itself went through.
   */
  async _sendType(draft, stored) {
    const hass = this._hass;
    const message = typeSaveMessage(draft, stored);
    const removals = removalMessages(draft, stored, this._config);
    let key = draft.key;
    let saved = false;
    try {
      if (message) {
        const result = await command(hass, message);
        key = result?.key ?? key;
        saved = true;
        const fresh = await this._waitFor((config) => typeMatches(config.types?.[key], message));
        if (!fresh) return { key, late: true };
        this._config = fresh;
      }
      for (const removal of removals) {
        await command(hass, removal);
        saved = true;
        const entity = removal.entity_id;
        const fresh = await this._waitFor((config) => !(config.calendars?.[entity]?.types ?? []).includes(key));
        if (!fresh) return { key, late: true };
        this._config = fresh;
      }
    } catch (error) {
      throw { error, saved, key };
    }
    return { key, late: false };
  }

  /**
   * A setting on the page of one type: the control moves at once, the change
   * is sent with only what changed, and goes back if the server refuses.
   * `at` is the box whose answer tells what came of it, on the page `path`.
   */
  async _changeType(key, change, at, path = typePath(this._typePage ?? { view: 'list' })) {
    const hass = this._hass;
    const type = this._config?.types?.[key];
    if (!hass?.callWS || !type || this._typeBusy) return;
    const lang = this._lang();
    const stored = draftFromType(type, this._config);
    const draft = draftFromType(type, this._config);
    change(draft);
    // The last type of a calendar, or its default, cannot be taken out.
    const refused = validateDraft(draft, this._config, lang).allow;
    if (refused) {
      this._typeNote = { at, path, text: refused, problem: true };
      this._render();
      return;
    }
    if (!typeSaveMessage(draft, stored) && !removalMessages(draft, stored, this._config).length) return;
    this._typeBusy = { key, draft };
    this._typeNote = { at, path, text: editorText(lang, 'saving') };
    this._render();
    let result;
    try {
      result = await this._sendType(draft, stored);
    } catch ({ error, saved }) {
      this._typeBusy = null;
      this._typeNote = { at, path, text: isDenied(error) ? editorText(lang, 'denied') : firstError(serverErrors(error, draft, lang)), problem: true };
      if (isDenied(error)) this.onDenied?.();
      if (saved) this.onChanged?.(this._config);
      this._render();
      return;
    }
    this._typeBusy = null;
    this._typeNote = { at, path, ...(result.late ? { text: editorText(lang, 'saved_late') } : { text: editorText(lang, 'saved'), done: true }) };
    this.onChanged?.(result.late ? null : this._config);
    this._render();
  }

  /** Move the field of the open page up or down; it is saved at once, and the keys stay. */
  _moveField(step) {
    const page = this._shownTypePage();
    if (page?.view !== 'field' || page.field == null) return;
    this._changeType(
      page.key,
      (draft) => {
        const rows = draft.fields;
        const at = rows.findIndex((field) => field.key === page.field);
        const to = at + step;
        if (at < 0 || to < 0 || to >= rows.length) return;
        [rows[at], rows[to]] = [rows[to], rows[at]];
      },
      'order',
    );
  }

  /** Remove the field of the open page, after asking; then back to its type. */
  _askRemoveField() {
    const page = this._shownTypePage();
    const field = page?.view === 'field' && page.field != null ? this._config?.types?.[page.key]?.fields?.find((row) => row.key === page.field) : null;
    if (!field || this._typeBusy) return;
    const lang = this._lang();
    this._ask = {
      drop: ['_editor'],
      question: editorText(lang, 'remove_question', { name: field.name || field.key }),
      confirm: editorText(lang, 'remove'),
      keep: editorText(lang, 'cancel'),
      action: () => {
        const path = typePath({ view: 'type', key: page.key });
        this.onNavigate?.(path);
        this._changeType(page.key, (draft) => (draft.fields = draft.fields.filter((row) => row.key !== field.key)), 'fields', path);
      },
    };
    this._focusNext = 'keep';
    this._render();
  }

  /**
   * Delete the event type or own calendar of the open page (#219). The first
   * call sends no `confirm` and only counts; the question shows the count and
   * only its danger button sends `confirm: true` (_runDelete).
   */
  async _askDelete(kind) {
    const hass = this._hass;
    const isType = kind === 'type';
    const page = isType ? this._shownTypePage() : this._shownCalendarPage();
    const id = isType ? page?.key : page?.entity;
    const data = isType ? this._config?.types?.[id] : this._config?.calendars?.[id];
    if (page?.view !== kind || !data || !hass?.callWS || !hass.user?.is_admin || this._typeBusy || this._calBusy) return;
    const lang = this._lang();
    const text = (key, vars) => (isType ? editorText(lang, key, vars) : calendarText(lang, key, vars));
    const path = isType ? typePath(page) : calendarPath(page);
    const message = isType ? { type: `${DOMAIN}/type/delete`, key: id } : { type: `${DOMAIN}/calendar/delete`, entity_id: id };
    this._deleteBusy(kind, id, true);
    this._deleteNote(kind, null);
    this._render();
    let counted;
    try {
      counted = await command(hass, message);
    } catch (error) {
      this._deleteBusy(kind, id, false);
      this._deleteFailed(kind, error, path);
      return;
    }
    this._deleteBusy(kind, id, false);
    const events = Number.isInteger(counted?.events) ? counted.events : null;
    let detail = text(events == null ? 'delete_events_unknown' : events === 0 ? 'delete_events_0' : events === 1 ? 'delete_events_1' : 'delete_events_many', { count: events });
    const only = isType ? (counted?.only_type_in ?? []) : [];
    if (only.length) {
      const names = only.map((entity) => allCalendars(this._config)[entity]?.name || entity).join(', ');
      detail += ` ${text('delete_only_in', { calendars: names })}`;
    }
    this._ask = {
      drop: [],
      question: text('delete_question', { name: data.name || id }),
      detail,
      confirm: text(isType ? 'delete_type' : 'delete_calendar'),
      keep: text('delete_keep'),
      action: () => this._runDelete(kind, id, message),
    };
    this._focusNext = 'keep';
    this._render();
  }

  _deleteBusy(kind, id, on) {
    // The draft is what the controls show meanwhile; a page already gone needs none.
    if (kind === 'type') this._typeBusy = on ? { key: id, draft: this._config?.types?.[id] ? draftFromType(this._config.types[id], this._config) : null } : null;
    else this._calBusy = on ? { entity: id, draft: this._config?.calendars?.[id] ? draftFromCalendar(id, this._config, this._hass) : null } : null;
  }

  _deleteNote(kind, note) {
    if (kind === 'type') this._typeNote = note;
    else this._calNote = note;
  }

  /** A refused or failed delete: the list if it is gone already, else the message where the button is. */
  _deleteFailed(kind, error, path) {
    const lang = this._lang();
    const text = (key, vars) => (kind === 'type' ? editorText(lang, key, vars) : calendarText(lang, key, vars));
    if (error?.code === (kind === 'type' ? 'unknown_type' : 'unknown_calendar')) {
      this._showList(kind);
      this._finishDelete(kind, { text: text('deleted_gone') }, null);
      return;
    }
    const denied = isDenied(error);
    this._deleteNote(kind, { at: 'delete', path, problem: true, text: denied ? text('denied') : refusedText(error, lang, (message) => text('delete_failed', { message })) });
    if (denied) this.onDenied?.();
    this._render();
  }

  /** Replace the address of the page that is gone with the list's. */
  _showList(kind) {
    this.onPath?.(`${this._prefix || `/${DOMAIN}`}/setup/${kind === 'type' ? 'types' : 'calendars'}`, { replace: true });
  }

  /** Say what came of the delete at the list. */
  _finishDelete(kind, note, config) {
    if (config) this._config = config;
    this._deleteNote(kind, { at: 'list', path: kind === 'type' ? 'types' : 'calendars', ...note });
    this.onChanged?.(config);
    this._render();
  }

  /** The question was answered with the danger button: delete, then wait for the reload. */
  async _runDelete(kind, id, message) {
    const hass = this._hass;
    const isType = kind === 'type';
    const lang = this._lang();
    const text = (key) => (isType ? editorText(lang, key) : calendarText(lang, key));
    const path = isType ? typePath({ view: 'type', key: id }) : calendarPath({ view: 'calendar', entity: id });
    this._deleteBusy(kind, id, true);
    this._render();
    try {
      await command(hass, { ...message, confirm: true });
    } catch (error) {
      this._deleteBusy(kind, id, false);
      this._deleteFailed(kind, error, path);
      return;
    }
    // The page of what is gone is no place to wait on.
    this._showList(kind);
    const others = Object.keys(this._config?.calendars ?? {}).filter((entity) => entity !== id);
    const fresh = await waitForConfig(
      (msg) => hass.callWS(msg),
      (config) => !(id in (isType ? (config.types ?? {}) : (config.calendars ?? {}))) && others.every((entity) => entity in (config.calendars ?? {})),
      this._waitOptions,
    );
    this._deleteBusy(kind, id, false);
    this._finishDelete(kind, fresh ? { text: text('deleted'), done: true } : { text: text('deleted_late') }, fresh);
  }

  /** Save the open form: nothing before this. Then go to the page of its type. */
  async _saveForm() {
    const editor = this._editor;
    const hass = this._hass;
    if (!editor || editor.waiting || !hass?.callWS) return;
    const lang = this._lang();
    const whole = formTypeDraft(editor, this._config);
    if (!whole) return;
    const { full, stored, index } = whole;
    const found = validateDraft(full, this._config, lang);
    if (hasErrors(found)) {
      editor.errors = formErrors(found, editor.view, index);
      this._render();
      return;
    }
    const done = (key, note = null) => {
      const path = typePath({ view: 'type', key });
      this._editor = null;
      this._typeNote = note && { at: 'settings', path, ...note };
      this.onNavigate?.(path);
    };
    if (!typeSaveMessage(full, stored) && !removalMessages(full, stored, this._config).length) {
      done(editor.key);
      this._render();
      return;
    }
    editor.errors = {};
    editor.note = { text: editorText(lang, 'saving'), problem: false };
    editor.waiting = true;
    this._render();
    let result;
    try {
      result = await this._sendType(full, stored);
    } catch ({ error, saved, key }) {
      editor.waiting = false;
      editor.note = null;
      if (saved && editor.view === 'new') {
        // The type is there already: a second Save must not create another.
        done(key);
        this.onChanged?.(this._config);
        this._render();
        return;
      }
      editor.errors = isDenied(error) ? { general: editorText(lang, 'denied') } : formErrors(serverErrors(error, full, lang), editor.view, index);
      if (isDenied(error)) this.onDenied?.();
      this._render();
      return;
    }
    editor.waiting = false;
    editor.note = null;
    done(result.key, result.late ? { text: editorText(lang, 'saved_late') } : { text: editorText(lang, 'saved'), done: true });
    this.onChanged?.(result.late ? null : this._config);
    this._render();
  }

  // --- The calendars ---

  /** The page of the calendars that is shown, or null outside the area. */
  _shownCalendarPage() {
    if (this._section !== 'calendars' || !this._config) return null;
    return resolveCalendarPage(this._calPage ?? { view: 'list' }, this._config);
  }

  /**
   * Keep the form in step with the page: a form opens where the address names
   * one and goes when the address leaves it, unless it has changes nobody
   * saved (Back asked before it got here). `fresh`: a new config, which a
   * form without changes follows.
   */
  _syncCalendarForm(fresh = false) {
    const form = this._calForm;
    if (form?.waiting) return;
    const page = this._shownCalendarPage();
    const target = page && CALENDAR_FORM_VIEWS.includes(page.view) ? page : null;
    const dirty = form && isCalendarDirty(form.draft, form.original);
    if (form && !dirty && (fresh || !isCalendarFormOf(form, target))) this._calForm = null;
    // The names of the calendars come from hass: a form is not made before it is there.
    if (target && !this._calForm && this._hass) {
      this._calForm = newCalendarForm(target, this._config, this._hass);
      if (form && isCalendarFormOf(form, target)) this._calForm.query = form.query;
      else if (target.view === 'new') this._focusNext = 'name';
    }
  }

  _calendarHandlers() {
    const edit = (change, silent = false) => {
      const form = this._calForm;
      if (!form || form.waiting) return;
      change(form);
      if (!silent) this._render();
    };
    return {
      back: (path) => this._leaveTo(path),
      open: (target) => this._leaveTo(calendarPath(target)),
      cancel: () => {
        const shown = this._shownCalendarPage();
        this._leaveTo(shown?.view === 'looks' ? calendarPath({ view: 'calendar', entity: shown.entity }) : 'calendars');
      },
      integration: () => this.onIntegration?.(),
      removeCalendar: () => this._askDelete('calendar'),
      change: (entity, mutate, at) => this._changeCalendar(entity, mutate, at),
      move: (step) => this._moveCalendar(step),
      set: (prop, value, silent) =>
        edit((form) => {
          form.draft[prop] = value;
          delete form.errors[prop];
          delete form.errors.general;
        }, silent),
      query: (text) =>
        edit((form) => {
          form.query = String(text ?? '');
        }),
      save: () => this._saveCalendarForm(),
    };
  }

  /** The words of what the server refused. */
  _calendarRefusal(error) {
    const lang = this._lang();
    if (isDenied(error)) {
      this.onDenied?.();
      return calendarText(lang, 'denied');
    }
    return Object.values(calendarServerErrors(error, lang))[0];
  }

  /**
   * A setting on the page of one calendar: the control moves at once, the
   * change is sent with only what changed, and goes back if the server
   * refuses. An own calendar's person and types go through calendar/save (the
   * integration reloads, so the page waits for it); showing, and the person of
   * a foreign calendar, go through settings/calendars. `mutate` changes a
   * draft; `at` is the box whose answer tells what came of it.
   */
  async _changeCalendar(entity, mutate, at) {
    const hass = this._hass;
    const data = allCalendars(this._config)[entity];
    if (!hass?.callWS || !data || data.control === false || this._calBusy) return;
    const lang = this._lang();
    const stored = draftFromCalendar(entity, this._config, hass);
    const draft = draftFromCalendar(entity, this._config, hass);
    mutate(draft);
    const message = data.own ? calendarSaveMessage(draft, stored) : null;
    const patch = {};
    for (const prop of data.own ? ['shown'] : ['shown', 'person', 'color', 'icon', 'name']) {
      if (draft[prop] !== stored[prop]) patch[prop] = draft[prop];
    }
    const path = calendarPath({ view: 'calendar', entity });
    if (!message && !Object.keys(patch).length) return;
    this._calBusy = { entity, draft };
    this._calNote = message ? { at, path, text: calendarText(lang, 'saving') } : null;
    this._render();
    let late = false;
    let saved = false;
    try {
      if (message) {
        await command(hass, message);
        saved = true;
        const fresh = await this._waitFor((config) => calendarMatches(config.calendars?.[entity], message));
        if (fresh) this._config = fresh;
        else late = true;
      }
      if (!late && Object.keys(patch).length) {
        const result = await command(hass, calendarsMessage(this._config, hass, { entity, patch }));
        this._config = applyCalendarsResult(this._config, result);
      }
    } catch (error) {
      this._calBusy = null;
      this._calNote = { at, path, text: this._calendarRefusal(error), problem: true };
      if (saved) this.onChanged?.(this._config);
      this._render();
      return;
    }
    this._calBusy = null;
    this._calNote = { at, path, ...(late ? { text: calendarText(lang, 'saved_late') } : { text: calendarText(lang, 'saved'), done: true }) };
    this.onChanged?.(late ? null : this._config);
    this._render();
  }

  /** Move the calendar of the open page up or down the page's order; the server answers without a reload. */
  async _moveCalendar(step) {
    const hass = this._hass;
    const page = this._shownCalendarPage();
    if (page?.view !== 'calendar' || !hass?.callWS || this._calBusy) return;
    const entity = page.entity;
    const path = calendarPath(page);
    this._calBusy = { entity, draft: draftFromCalendar(entity, this._config, hass) };
    this._calNote = null;
    this._render();
    try {
      const result = await command(hass, calendarsMessage(this._config, hass, { entity, move: step }));
      this._config = applyCalendarsResult(this._config, result);
    } catch (error) {
      this._calBusy = null;
      this._calNote = { at: 'settings', path, text: this._calendarRefusal(error), problem: true };
      this._render();
      return;
    }
    this._calBusy = null;
    this._calNote = { at: 'settings', path, text: calendarText(this._lang(), 'saved'), done: true };
    this.onChanged?.(this._config);
    this._render();
  }

  /**
   * Save the open form: nothing before this. A new calendar is created and the
   * list follows; the looks of an own calendar are one calendar/save, those of
   * a foreign one one settings/calendars. Then back to where the form came from.
   */
  async _saveCalendarForm() {
    const form = this._calForm;
    const hass = this._hass;
    if (!form || form.waiting || !hass?.callWS) return;
    const lang = this._lang();
    const { draft, original } = form;
    const found = validateCalendarDraft(draft, lang);
    if (Object.keys(found).length) {
      form.errors = found;
      this._render();
      return;
    }
    const isNew = form.view === 'new';
    const path = isNew ? 'calendars' : calendarPath({ view: 'calendar', entity: draft.entity });
    const done = (note = null) => {
      this._calForm = null;
      this._calNote = note && { at: isNew ? 'list' : 'settings', path, ...note };
      this.onNavigate?.(path);
    };
    let message = null;
    let patch = null;
    if (isNew) message = calendarSaveMessage(draft, null);
    else if (draft.own) message = calendarSaveMessage(draft, original);
    else {
      const changed = Object.fromEntries(['color', 'icon', 'name'].filter((prop) => draft[prop] !== original[prop]).map((prop) => [prop, draft[prop]]));
      if (Object.keys(changed).length) patch = changed;
    }
    if (!message && !patch) {
      done();
      this._render();
      return;
    }
    form.errors = {};
    form.note = { text: calendarText(lang, 'saving'), problem: false };
    form.waiting = true;
    this._render();
    let late = false;
    try {
      if (message) {
        const before = new Set(Object.keys(this._config?.calendars ?? {}));
        await command(hass, message);
        const fresh = await this._waitFor((config) =>
          isNew ? Object.keys(config.calendars ?? {}).some((id) => !before.has(id)) : calendarMatches(config.calendars?.[draft.entity], message),
        );
        if (fresh) this._config = fresh;
        else late = true;
      } else {
        const result = await command(hass, calendarsMessage(this._config, hass, { entity: draft.entity, patch }));
        this._config = applyCalendarsResult(this._config, result);
      }
    } catch (error) {
      form.waiting = false;
      form.note = null;
      form.errors = isDenied(error) ? { general: calendarText(lang, 'denied') } : calendarServerErrors(error, lang);
      if (isDenied(error)) this.onDenied?.();
      this._render();
      return;
    }
    form.waiting = false;
    form.note = null;
    done(late ? { text: calendarText(lang, 'saved_late') } : { text: calendarText(lang, 'saved'), done: true });
    this.onChanged?.(late ? null : this._config);
    this._render();
  }
}

if (globalThis.customElements && !globalThis.customElements.get(SETTINGS_TAG)) {
  globalThis.customElements.define(SETTINGS_TAG, CunningPlanSettings);
}
