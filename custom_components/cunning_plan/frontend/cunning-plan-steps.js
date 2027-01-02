// Setup step by step and the first page of the calendar page (issue #199,
// ADR-0010): four steps with a summary, and the page that stands in for
// Calendar and Today while there is no calendar at all. Plain ES module, no
// build step (ADR-0006); loaded beside the others with `besideUrl`. This module
// holds the pure parts (texts, models, messages) and the drawing; what is
// sent and when is the business of the Setup element.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const { displayContext, sendRetrying } = lib;

/** A page command that is sent once more when the integration was reloading (#222); never after a lost connection. */
export const sendCommand = (hass, message) => sendRetrying((msg) => hass.callWS(msg), message);
const editorLib = await import(besideUrl(import.meta.url, 'cunning-plan-type-editor.js'));
const { el, icon, ring, textButton, choiceGroup, switchButton, settingRow, calendarPictures, badge } = editorLib;
const calendarLib = await import(besideUrl(import.meta.url, 'cunning-plan-calendar-editor.js'));
const { allCalendars, calendarsMessage, foreignLine, orderedIds, personList } = calendarLib;
const symbols = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
const { renderColorPicker } = symbols;

const DOMAIN = 'cunning_plan';

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

/** The steps in order; `key` names the step in the texts. */
export const STEP_KEYS = Object.freeze(['people', 'calendars', 'types', 'page']);
export const STEP_COUNT = STEP_KEYS.length;

// Default colors of the people in turn (task 7 of #193).
export const PERSON_COLORS = Object.freeze(['#c2185b', '#00796b', '#5e4bb5', '#b26a00', '#1565c0']);
export const FAMILY_COLOR = '#546e7a';

/** The event types offered in step 3; `on` says whether the preset starts ticked. */
export const PRESETS = Object.freeze([
  { key: 'school', icon: 'mdi:school', color: '#1565c0', on: true, daily: true, presence: 'away', fields: [] },
  { key: 'sleep', icon: 'mdi:weather-night', color: '#5e4bb5', on: true, daily: true, presence: 'home', fields: [] },
  { key: 'piano', icon: 'mdi:piano', color: '#c2185b', on: true, daily: false, presence: 'away', fields: ['teacher'] },
  { key: 'football', icon: 'mdi:soccer', color: '#2e7d32', on: true, daily: false, presence: 'away', fields: [] },
  { key: 'swimming', icon: 'mdi:swim', color: '#00796b', on: false, daily: false, presence: 'away', fields: [] },
  { key: 'library', icon: 'mdi:bookshelf', color: '#a15f00', on: false, daily: false, presence: null, fields: [] },
  { key: 'meal', icon: 'mdi:silverware-fork-knife', color: '#cb3d10', on: false, daily: false, presence: null, fields: [] },
]);

export const STEPS_TEXTS = {
  en: {
    ways_label: 'Setup',
    way_overview: 'Overview',
    way_steps: 'Step by step',
    step_of: 'Step {step} of {count}',
    steps_label: 'Steps',
    name_people: 'People',
    name_calendars: 'Calendars',
    name_types: 'Event types',
    name_page: 'This page',
    back: 'Back',
    leave_out: 'Leave out',
    next: 'Next',
    finish: 'Finish',
    saved_note: 'Every step is saved at once. You can stop at any time and go on later.',
    people_title: 'Who are the calendars for?',
    people_why: 'These are the people Home Assistant knows. Each one gets a calendar of their own. Switch off who needs none. For the color tap the picture.',
    color_of: 'Color of {name}',
    gets_calendar: 'gets the calendar “{name}”',
    has_calendar: 'has the calendar “{name}”',
    no_calendar: 'no calendar',
    everybody: 'One for everybody',
    everybody_note: 'without a person, such as “{name}”',
    family: 'Family',
    create_calendars_one: 'Create 1 calendar',
    create_calendars_many: 'Create {count} calendars',
    foreign_title: 'Which calendars you already have should show?',
    foreign_why: 'Home Assistant already has these. Switched off only hides them on this page. Say whose one is, then it stands with that person.',
    foreign_none: 'Home Assistant has no other calendar yet.',
    no_person: 'No person',
    person_of: 'Person of {name}',
    show_of: 'Show {name}',
    show_calendars_one: 'Show 1 calendar',
    show_calendars_many: 'Show {count} calendars',
    types_title: 'What happens in your week?',
    types_why: 'An event type gives events a symbol and a color. Tick what fits. You can change everything later and add your own.',
    create_types_one: 'Create 1 event type',
    create_types_many: 'Create {count} event types',
    page_title: 'How should the page show up?',
    page_why: 'It is in the sidebar already. The standard calendar is only replaced when you finish.',
    page_why_hidden: 'It is not in the sidebar; you change that in the overview.',
    sidebar_name: 'Name in the sidebar',
    calendar: 'Calendar',
    replace: 'Replace the standard calendar',
    replace_note: 'This page opens under /calendar. The standard one stays under /cunning-plan-standard.',
    replace_needs_sidebar: 'Only with “Show in the sidebar”.',
    refused: 'Not saved: {message}',
    denied: 'You may no longer change the settings.',
    saving: 'Saving and reloading the calendars…',
    done_title: 'Cunning Plan is set up',
    left_none: 'Nothing was left out',
    left_one: 'One step was left out',
    left_many: '{count} steps were left out',
    set_title: 'What is set',
    other_calendars: 'Other calendars',
    calendars_line_one: '1 calendar: {names}',
    calendars_line_many: '{count} calendars: {names}',
    calendars_line_none: 'No calendars yet',
    shown_line: '{count} shown: {names}',
    shown_none: 'None shown',
    types_line_one: '1 type: {names}',
    types_line_many: '{count} types: {names}',
    types_line_none: 'No event types yet',
    page_beside: '{name}, beside the standard calendar',
    page_replaces: '{name}, replaces the standard calendar',
    left_out: 'left out',
    change: 'Change',
    catch_up: 'Catch up',
    enter_first: 'Enter the first event',
    go_today: 'Go to Today',
    first_title: 'No calendar yet',
    first_text: 'Four steps. You can stop at any time and go on later.',
    first_steps: 'Step by step',
    first_myself: 'Do it myself',
    first_admin: 'An administrator sets this up.',
    who_name: 'Who sees the page',
    who_title: 'Who sees the page?',
    who_everyone: 'Everyone',
    who_but: 'All but {names}',
    who_but_lower: 'all but {names}',
    who_admins: 'Administrators only',
    who_admins_lower: 'administrators only',
    and: 'and',
    administrator: 'Administrator',
    always: 'always',
    who_pending: 'Not in their sidebar yet: that happens when they next open Home Assistant.',
    who_note:
      'Who is switched off does not get this page: not in the sidebar and not by its address. Cards on dashboards stay as they are, and so does what Home Assistant lets this person see and change in the calendars themselves.',
    who_replace: 'Their calendar entry in the sidebar stays and opens the standard calendar.',
  },
  de: {
    ways_label: 'Einrichten',
    way_overview: 'Übersicht',
    way_steps: 'Schritt für Schritt',
    step_of: 'Schritt {step} von {count}',
    steps_label: 'Schritte',
    name_people: 'Personen',
    name_calendars: 'Kalender',
    name_types: 'Terminarten',
    name_page: 'Diese Seite',
    back: 'Zurück',
    leave_out: 'Auslassen',
    next: 'Weiter',
    finish: 'Fertig',
    saved_note: 'Jeder Schritt wird gleich gespeichert. Du kannst jederzeit aufhören und später weitermachen.',
    people_title: 'Für wen sind die Kalender?',
    people_why: 'Das sind die Personen, die Home Assistant kennt. Jede bekommt einen eigenen Kalender. Schalte aus, wer keinen braucht. Für die Farbe tippe auf das Bild.',
    color_of: 'Farbe von {name}',
    gets_calendar: 'bekommt den Kalender «{name}»',
    has_calendar: 'hat den Kalender «{name}»',
    no_calendar: 'kein Kalender',
    everybody: 'Einer für alle',
    everybody_note: 'ohne Person, etwa «{name}»',
    family: 'Familie',
    create_calendars_one: '1 Kalender anlegen',
    create_calendars_many: '{count} Kalender anlegen',
    foreign_title: 'Welche vorhandenen Kalender sollen erscheinen?',
    foreign_why: 'Diese gibt es in Home Assistant schon. Ausgeschaltet heisst nur: nicht auf dieser Seite. Gehört einer zu jemandem, wähle die Person.',
    foreign_none: 'In Home Assistant gibt es noch keinen anderen Kalender.',
    no_person: 'Keine Person',
    person_of: 'Person von {name}',
    show_of: '{name} zeigen',
    show_calendars_one: '1 Kalender zeigen',
    show_calendars_many: '{count} Kalender zeigen',
    types_title: 'Was steht bei euch an?',
    types_why: 'Eine Terminart gibt Terminen Symbol und Farbe. Wähle, was passt. Ändern und eigene anlegen kannst du später.',
    create_types_one: '1 Terminart anlegen',
    create_types_many: '{count} Terminarten anlegen',
    page_title: 'Wie soll die Seite erscheinen?',
    page_why: 'In der Seitenleiste steht sie schon. Der Standardkalender wird erst am Schluss ersetzt.',
    page_why_hidden: 'In der Seitenleiste steht sie nicht; das änderst du in der Übersicht.',
    sidebar_name: 'Name in der Seitenleiste',
    calendar: 'Kalender',
    replace: 'Den Standardkalender ersetzen',
    replace_note: 'Diese Seite öffnet sich unter /calendar. Der bisherige bleibt unter /cunning-plan-standard.',
    replace_needs_sidebar: 'Nur zusammen mit „In der Seitenleiste zeigen“.',
    refused: 'Nicht gespeichert: {message}',
    denied: 'Du darfst die Einstellungen nicht mehr ändern.',
    saving: 'Wird gespeichert, die Kalender werden neu geladen…',
    done_title: 'Cunning Plan ist eingerichtet',
    left_none: 'Nichts wurde ausgelassen',
    left_one: 'Ein Schritt wurde ausgelassen',
    left_many: '{count} Schritte wurden ausgelassen',
    set_title: 'Was eingestellt ist',
    other_calendars: 'Andere Kalender',
    calendars_line_one: '1 Kalender: {names}',
    calendars_line_many: '{count} Kalender: {names}',
    calendars_line_none: 'Noch keine Kalender',
    shown_line: '{count} gezeigt: {names}',
    shown_none: 'Keine gezeigt',
    types_line_one: '1 Art: {names}',
    types_line_many: '{count} Arten: {names}',
    types_line_none: 'Noch keine Arten',
    page_beside: '{name}, neben dem Standardkalender',
    page_replaces: '{name}, ersetzt den Standardkalender',
    left_out: 'ausgelassen',
    change: 'Ändern',
    catch_up: 'Nachholen',
    enter_first: 'Ersten Termin eintragen',
    go_today: 'Zu Heute',
    first_title: 'Noch kein Kalender',
    first_text: 'Vier Schritte. Du kannst jederzeit aufhören und später weitermachen.',
    first_steps: 'Schritt für Schritt',
    first_myself: 'Selber einrichten',
    first_admin: 'Das richtet ein Administrator ein.',
    who_name: 'Wer die Seite sieht',
    who_title: 'Wer sieht die Seite?',
    who_everyone: 'Alle',
    who_but: 'Alle ausser {names}',
    who_but_lower: 'alle ausser {names}',
    who_admins: 'Nur Admins',
    who_admins_lower: 'nur Admins',
    and: 'und',
    administrator: 'Administrator',
    always: 'immer',
    who_pending: 'Noch in der Seitenleiste: Das ändert sich, wenn diese Person Home Assistant das nächste Mal öffnet.',
    who_note:
      'Wer ausgeschaltet ist, bekommt diese Seite nicht: nicht in der Seitenleiste und nicht über die Adresse. Karten auf Dashboards bleiben, wie sie sind, ebenso das, was Home Assistant dieser Person in den Kalendern selbst zu sehen und zu ändern erlaubt.',
    who_replace: 'Ihr Kalender-Eintrag in der Seitenleiste bleibt und öffnet den bisherigen Kalender.',
  },
};

/** The names, notes and fields of the presets of step 3, per language. */
export const PRESET_TEXTS = {
  en: {
    school: { name: 'School', note: 'Daily routine · away' },
    sleep: { name: 'Sleep', note: 'Daily routine · at home' },
    piano: { name: 'Piano', note: 'Teacher · away' },
    football: { name: 'Football', note: 'away' },
    swimming: { name: 'Swimming', note: 'away' },
    library: { name: 'Library', note: 'No fields' },
    meal: { name: 'Meal', note: 'No fields' },
    teacher: 'Teacher',
  },
  de: {
    school: { name: 'Schule', note: 'Alltag · unterwegs' },
    sleep: { name: 'Schlafen', note: 'Alltag · zuhause' },
    piano: { name: 'Klavier', note: 'Lehrperson · unterwegs' },
    football: { name: 'Fussball', note: 'unterwegs' },
    swimming: { name: 'Schwimmen', note: 'unterwegs' },
    library: { name: 'Bibliothek', note: 'Keine Felder' },
    meal: { name: 'Essen', note: 'Keine Felder' },
    teacher: 'Lehrperson',
  },
};

export function stepsText(lang, key, vars = {}) {
  const text = STEPS_TEXTS[lang]?.[key] ?? STEPS_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

function counted(lang, base, count, vars = {}) {
  return stepsText(lang, `${base}_${count === 1 ? 'one' : 'many'}`, { count, ...vars });
}

// --- Addresses and the saved state ------------------------------------------

/**
 * The step the address names: 1 to 4, `'done'` for the summary, or null for
 * anything else (`/setup/steps/1`).
 */
export function stepFromRoute(route) {
  const parts = String(route?.path ?? '')
    .split('/')
    .filter(Boolean);
  if (parts[0] !== 'setup' || parts[1] !== 'steps') return null;
  if (parts[2] === 'done') return 'done';
  const number = Number(parts[2]);
  return Number.isInteger(number) && number >= 1 && number <= STEP_COUNT ? number : null;
}

/** Whether the address is exactly the tab: `/setup`. */
export function isBareSetup(route) {
  const parts = String(route?.path ?? '')
    .split('/')
    .filter(Boolean);
  return parts.length === 1 && parts[0] === 'setup';
}

/** The setup state the server keeps; a server without it says done. */
export function setupState(config) {
  const setup = config?.settings?.setup;
  return {
    done: setup?.done !== false,
    step: Number.isInteger(setup?.step) ? setup.step : 1,
    leftOut: Array.isArray(setup?.left_out) ? setup.left_out : [],
  };
}

/** The last part of the address "Step by step" leads to: the saved step, or the first one when done. */
export function stepTarget(config) {
  const setup = setupState(config);
  if (setup.done) return '1';
  return setup.step > STEP_COUNT ? 'done' : String(setup.step);
}

/** The path below the tab of a step: `steps/2`. */
export function stepPath(step) {
  return `steps/${step}`;
}

/** The step after `step`: 2 to 4, and 5 after the last. */
export function nextStep(step) {
  return step + 1;
}

const withStep = (list, step) => [...new Set([...list, step])].sort();
const withoutStep = (list, step) => list.filter((item) => item !== step);

/** The cunning_plan/setup/save message of the main button: on to `next`, this step no longer left out. */
export function doneMessage(config, step) {
  const message = { type: `${DOMAIN}/setup/save`, step: nextStep(step), left_out: withoutStep(setupState(config).leftOut, step) };
  return step === STEP_COUNT ? { ...message, done: true } : message;
}

/** The message of "Leave out": on to `next`, this step left out. The last step also finishes. */
export function leaveOutMessage(config, step) {
  const message = { type: `${DOMAIN}/setup/save`, step: nextStep(step), left_out: withStep(setupState(config).leftOut, step) };
  return step === STEP_COUNT ? { ...message, done: true } : message;
}

/** The address (below the tab) that follows `step`. */
export function afterStepPath(step) {
  return step === STEP_COUNT ? 'steps/done' : stepPath(nextStep(step));
}

// --- The state of the forms and the models ---------------------------------

/** What the user changed in the steps; nothing is sent before a main button. */
export function newStepsState() {
  return { people: {}, colors: {}, picker: null, family: null, foreign: {}, types: {}, title: null, replace: null, viewers: {}, busy: false, note: null };
}

// --- Who sees the page (issue #205) -----------------------------------------

/**
 * The line below "Who sees the page", from the users of cunning_plan/viewers:
 * "Everyone", "All but Alex and Sam", "All but 3", "Administrators only".
 * `lower` is the form after a comma in the summary, and null while nobody is
 * switched off. Null too until the users are known.
 */
export function viewerSummary(users, lang, { lower = false } = {}) {
  if (!Array.isArray(users)) return null;
  const others = users.filter((user) => !user.admin);
  const off = others.filter((user) => user.sees === false);
  if (!off.length) return lower ? null : stepsText(lang, 'who_everyone');
  if (off.length === others.length) return stepsText(lang, lower ? 'who_admins_lower' : 'who_admins');
  const names = off.length <= 2 ? off.map((user) => user.name || user.id).join(` ${stepsText(lang, 'and')} `) : String(off.length);
  return stepsText(lang, lower ? 'who_but_lower' : 'who_but', { names });
}

/** The `person.*` entity whose `user_id` is the user's, or null. */
function personOf(userId, hass) {
  return Object.entries(hass?.states ?? {}).find(([id, state]) => id.startsWith('person.') && state?.attributes?.user_id === userId)?.[0] ?? null;
}

/**
 * The color of a user's letter: that of the own calendar of their person (the
 * `person.*` state whose `user_id` is theirs), else the gray of "Family".
 */
export function viewerColor(userId, config, hass) {
  const person = personOf(userId, hass);
  if (!person) return FAMILY_COLOR;
  const of = (calendars) => Object.values(calendars ?? {}).find((calendar) => calendar?.person === person && calendar.color)?.color;
  return of(config?.calendars) || of(config?.foreign) || FAMILY_COLOR;
}

/**
 * One row per user in the order of the server. `changes` are switches moved
 * but not sent yet (`{ user_id: sees }`); an administrator always sees it.
 */
export function viewerRows(users, config, hass, changes = {}) {
  return (users ?? []).map((user) => {
    const admin = Boolean(user.admin);
    const sees = admin || (user.id in changes ? Boolean(changes[user.id]) : user.sees !== false);
    const name = user.name || user.id;
    return {
      id: user.id,
      name,
      initial: firstLetter(name),
      picture: hass?.states?.[personOf(user.id, hass)]?.attributes?.entity_picture || null,
      color: viewerColor(user.id, config, hass),
      admin,
      sees,
      pending: !admin && !sees && user.pending === true,
    };
  });
}

/** The cunning_plan/viewers/save message of the switches that differ from the server, or null. */
export function viewersMessage(users, changes = {}) {
  const list = (users ?? [])
    .filter((user) => !user.admin && user.id in changes && Boolean(changes[user.id]) !== (user.sees !== false))
    .map((user) => ({ user_id: user.id, sees: Boolean(changes[user.id]) }));
  return list.length ? { type: `${DOMAIN}/viewers/save`, changes: list } : null;
}

/** Whether a switch is to be offered at all: there is a user who is not an administrator. */
export function hasViewerSwitch(users) {
  return Array.isArray(users) && users.some((user) => !user.admin);
}

/** The sentence below the rows; with the standard calendar replaced it says where their entry leads. */
export function viewersNote(lang, { replace = false } = {}) {
  const text = stepsText(lang, 'who_note');
  return replace ? `${text} ${stepsText(lang, 'who_replace')}` : text;
}

/**
 * The rows of the users and the sentence, as nodes: the letter, an
 * administrator with "always", everyone else with a switch.
 * `toggle(userId, sees)`.
 */
export function renderViewers(doc, { lang, rows, replace = false, busy = false }, toggle) {
  const nodes = rows.map((row) => {
    const mark = ring(doc, { color: row.color, picture: row.picture, initial: row.initial });
    if (row.admin) {
      const line = el(doc, 'div', 'row');
      const words = el(doc, 'span', 'text');
      words.append(el(doc, 'span', null, row.name), el(doc, 'span', 'small', stepsText(lang, 'administrator')));
      line.append(mark, words, el(doc, 'span', 'value', stepsText(lang, 'always')));
      return line;
    }
    const control = switchButton(doc, { label: row.name, on: row.sees, disabled: busy, focus: `viewer-${row.id}`, toggle: (on) => toggle?.(row.id, on) });
    return settingRow(doc, row.name, row.pending ? stepsText(lang, 'who_pending') : '', control, mark);
  });
  nodes.push(el(doc, 'p', 'small', viewersNote(lang, { replace })));
  return nodes;
}

function firstLetter(text) {
  const [letter = ''] = String(text).trim();
  return letter.toLocaleUpperCase();
}

/** The rows of step 1: one per person, and "One for everybody". */
export function peopleRows(config, hass, state, lang) {
  const own = Object.values(config?.calendars ?? {});
  const rows = personList(hass).map((person, at) => {
    const existing = own.find((calendar) => calendar.person === person.entity);
    const on = Boolean(existing) || (state.people[person.entity] ?? true);
    return {
      kind: 'person',
      key: person.entity,
      name: person.name,
      picture: person.picture,
      initial: firstLetter(person.name),
      color: state.colors[person.entity] ?? existing?.color ?? PERSON_COLORS[at % PERSON_COLORS.length],
      locked: Boolean(existing),
      on,
      note: existing
        ? stepsText(lang, 'has_calendar', { name: existing.name || person.name })
        : on
          ? stepsText(lang, 'gets_calendar', { name: person.name })
          : stepsText(lang, 'no_calendar'),
    };
  });
  const familyName = stepsText(lang, 'family');
  const family = own.some((calendar) => !calendar.person && String(calendar.name ?? '').trim().toLowerCase() === familyName.toLowerCase());
  rows.push({
    kind: 'family',
    key: 'family',
    name: stepsText(lang, 'everybody'),
    color: FAMILY_COLOR,
    icon: 'mdi:home',
    locked: family,
    on: family || state.family === true,
    note: stepsText(lang, 'everybody_note', { name: familyName }),
  });
  return rows;
}

/** The cunning_plan/setup/create message of step 1, or null if there is nothing to create. */
export function createCalendarsMessage(rows, lang) {
  const calendars = rows
    .filter((row) => row.on && !row.locked)
    .map((row) => (row.kind === 'family' ? { name: stepsText(lang, 'family'), color: row.color } : { name: row.name, person: row.key, color: row.color }));
  return calendars.length ? { type: `${DOMAIN}/setup/create`, calendars } : null;
}

/** The rows of step 2: the calendars that are not ours, with what is set now or changed here. */
export function foreignRows(config, hass, state, lang) {
  const all = allCalendars(config);
  const looks = calendarPictures(config, hass);
  const { shown, hidden } = orderedIds(config);
  return [...shown, ...hidden]
    .filter((entity) => all[entity] && !all[entity].own)
    .map((entity) => {
      const data = all[entity];
      const edit = state.foreign[entity] ?? {};
      const look = looks[entity] ?? {};
      return {
        entity,
        name: data.name || entity,
        line: foreignLine(entity, hass, lang),
        color: look.color ?? data.color ?? null,
        icon: data.icon || 'mdi:calendar',
        picture: look.picture ?? null,
        initial: look.initial ?? '',
        shown: 'shown' in edit ? edit.shown : shown.includes(entity),
        person: 'person' in edit ? edit.person : data.person ?? '',
        changed: ('shown' in edit && edit.shown !== shown.includes(entity)) || ('person' in edit && edit.person !== (data.person ?? '')),
      };
    });
}

/**
 * The cunning_plan/settings/calendars message of step 2: every calendar as it
 * is, with the person and whether it shows changed for the rows that differ.
 * Null if nothing changed.
 */
export function foreignMessage(config, hass, rows) {
  const changed = rows.filter((row) => row.changed);
  if (!changed.length) return null;
  const message = calendarsMessage(config, hass, {});
  const list = message.calendars.map((row) => {
    const edit = changed.find((item) => item.entity === row.entity_id);
    if (!edit) return row;
    const { person, ...rest } = row;
    return { ...rest, shown: edit.shown, ...(edit.person ? { person: edit.person } : {}) };
  });
  // Shown ones first, in their order; a newly shown one goes after them.
  return { ...message, calendars: [...list.filter((row) => row.shown), ...list.filter((row) => !row.shown)] };
}

/** The rows of step 3: the presets, and whether each is ticked or already there. */
export function presetRows(config, lang, state) {
  const existing = new Set(Object.values(config?.types ?? {}).map((type) => String(type.name ?? '').trim().toLowerCase()));
  const anyType = existing.size > 0;
  return PRESETS.map((preset) => {
    const text = PRESET_TEXTS[lang]?.[preset.key] ?? PRESET_TEXTS.en[preset.key];
    const locked = existing.has(text.name.toLowerCase());
    return {
      key: preset.key,
      name: text.name,
      note: text.note,
      icon: preset.icon,
      color: preset.color,
      locked,
      on: locked || (state.types[preset.key] ?? (anyType ? false : preset.on)),
    };
  });
}

/** The cunning_plan/setup/create message of step 3, or null. */
export function createTypesMessage(rows, lang) {
  const types = rows
    .filter((row) => row.on && !row.locked)
    .map((row) => {
      const preset = PRESETS.find((item) => item.key === row.key);
      const type = { name: row.name, icon: preset.icon, color: preset.color };
      if (preset.daily) type.daily_routine = true;
      if (preset.presence) type.presence = preset.presence;
      if (preset.fields.length) type.fields = preset.fields.map((field) => ({ name: (PRESET_TEXTS[lang] ?? PRESET_TEXTS.en)[field], kind: 'text' }));
      return type;
    });
  return types.length ? { type: `${DOMAIN}/setup/create`, types } : null;
}

/** The settings/save patch of step 4: only what differs from the saved settings. */
export function pageChanges(settings, state) {
  const patch = {};
  const title = state.title == null ? null : state.title.trim();
  if (title != null && title !== (settings?.sidebar_title ?? '')) patch.sidebar_title = title;
  const sidebar = settings?.sidebar !== false;
  if (sidebar && state.replace != null && state.replace !== (settings?.replace_calendar === true)) patch.replace_calendar = state.replace;
  return patch;
}

function namesOf(items) {
  return items.join(', ');
}

/** The summary: one row per step with what is set. */
export function summaryRows(config, hass, lang, users = null) {
  const who = viewerSummary(users, lang, { lower: true });
  const setup = setupState(config);
  const settings = config?.settings ?? {};
  const own = Object.values(config?.calendars ?? {}).map((calendar) => calendar.name);
  const all = allCalendars(config);
  const shown = orderedIds(config).shown.filter((entity) => all[entity] && !all[entity].own).map((entity) => all[entity].name || entity);
  const types = Object.values(config?.types ?? {}).map((type) => type.name || type.key);
  const title = settings.sidebar_title || stepsText(lang, 'calendar');
  const lines = [
    { icon: 'mdi:account', name: stepsText(lang, 'name_people'), text: own.length ? counted(lang, 'calendars_line', own.length, { names: namesOf(own) }) : stepsText(lang, 'calendars_line_none') },
    {
      icon: 'mdi:calendar-account',
      name: stepsText(lang, 'other_calendars'),
      text: shown.length ? stepsText(lang, 'shown_line', { count: shown.length, names: namesOf(shown) }) : stepsText(lang, 'shown_none'),
    },
    { icon: 'mdi:shape', name: stepsText(lang, 'name_types'), text: types.length ? counted(lang, 'types_line', types.length, { names: namesOf(types) }) : stepsText(lang, 'types_line_none') },
    {
      icon: 'mdi:page-layout-header',
      name: stepsText(lang, 'name_page'),
      text: stepsText(lang, settings.replace_calendar === true ? 'page_replaces' : 'page_beside', { name: title }) + (who ? `, ${who}` : ''),
    },
  ];
  return lines.map((line, at) => ({ ...line, step: at + 1, leftOut: setup.leftOut.includes(at + 1) }));
}

/**
 * Everything the steps page shows, as plain data. `step` is 1 to 4 or
 * `'done'`; `state` is newStepsState(); `users` the answer of
 * cunning_plan/viewers (null until it came).
 */
export function stepsModel({ config, hass, step, state, prefix = null, users = null }) {
  const lang = displayContext(hass).lang;
  const setup = setupState(config);
  const settings = config?.settings ?? {};
  const model = {
    lang,
    step,
    busy: state.busy,
    note: state.note,
    target: stepTarget(config),
    leftOut: setup.leftOut,
    indicator: STEP_KEYS.map((key, at) => ({
      number: at + 1,
      name: stepsText(lang, `name_${key}`),
      state: setup.leftOut.includes(at + 1) ? 'left-out' : step === 'done' || at + 1 < step ? 'done' : at + 1 === step ? 'current' : 'next',
    })),
  };
  if (step === 'done') {
    const rows = summaryRows(config, hass, lang, users);
    return { ...model, summary: { rows, left: rows.filter((row) => row.leftOut).length } };
  }
  if (step === 1) {
    const rows = peopleRows(config, hass, state, lang);
    return { ...model, rows, picker: state.picker, count: createCalendarsMessage(rows, lang)?.calendars.length ?? 0 };
  }
  if (step === 2) {
    const rows = foreignRows(config, hass, state, lang);
    return { ...model, rows, count: rows.filter((row) => row.shown).length, people: personList(hass).map((person) => ({ entity: person.entity, name: person.name })) };
  }
  if (step === 3) {
    const rows = presetRows(config, lang, state);
    return { ...model, rows, count: createTypesMessage(rows, lang)?.types.length ?? 0 };
  }
  const sidebar = settings.sidebar !== false;
  const replace = sidebar && (state.replace ?? settings.replace_calendar === true);
  return {
    ...model,
    page: {
      sidebar,
      title: state.title ?? settings.sidebar_title ?? '',
      replace,
      replaced: prefix === '/calendar',
    },
    // Without a user who is not an administrator there is nothing to switch.
    viewers: hasViewerSwitch(users) ? { rows: viewerRows(users, config, hass, state.viewers), replace } : null,
  };
}

// --- The first page --------------------------------------------------------

/** The first page for this user: what it says and offers. */
export function firstModel({ config, hass }) {
  const lang = displayContext(hass).lang;
  const admin = Boolean(hass?.user?.is_admin);
  const editor = admin || config?.settings?.can_edit === true;
  return {
    lang,
    admin,
    editor,
    target: stepTarget(config),
    title: stepsText(lang, 'first_title'),
    text: admin ? stepsText(lang, 'first_text') : editor ? null : stepsText(lang, 'first_admin'),
    steps: stepsText(lang, 'first_steps'),
    myself: stepsText(lang, 'first_myself'),
  };
}

/** The first page as nodes. `h`: `steps()` and `myself()`. Every text is set with textContent. */
export function renderFirst(doc, model, h = {}, iconUrl = null) {
  const box = el(doc, 'section', 'box wide empty');
  if (iconUrl) {
    const logo = el(doc, 'img');
    logo.setAttribute('src', iconUrl);
    logo.setAttribute('alt', '');
    box.append(logo);
  }
  box.append(el(doc, 'h2', null, model.title));
  if (model.text) box.append(el(doc, 'p', null, model.text));
  if (model.editor) {
    const actions = el(doc, 'div', 'actions');
    if (model.admin) actions.append(textButton(doc, model.steps, 'button main', 'first-steps', () => h.steps?.()));
    actions.append(textButton(doc, model.myself, 'button', 'first-myself', () => h.myself?.()));
    box.append(actions);
  }
  return box;
}

// --- Drawing the steps -----------------------------------------------------

/**
 * The line at the top of overview and steps: the choice, and where the
 * steps stand. `mode` is `'overview'` or `'steps'`.
 */
export function renderWays(doc, { lang, mode, step }, h = {}) {
  const ways = el(doc, 'div', 'ways wide');
  ways.append(
    choiceGroup(
      doc,
      stepsText(lang, 'ways_label'),
      [
        { value: 'overview', text: stepsText(lang, 'way_overview') },
        { value: 'steps', text: stepsText(lang, 'way_steps') },
      ],
      mode,
      'way',
      (value) => {
        if (value !== mode) h.way?.(value);
      },
    ),
  );
  if (mode === 'steps' && typeof step === 'number') ways.append(el(doc, 'span', 'small', stepsText(lang, 'step_of', { step, count: STEP_COUNT })));
  return ways;
}

function renderIndicator(doc, model, h) {
  const list = el(doc, 'ol', 'steps wide');
  list.setAttribute('aria-label', stepsText(model.lang, 'steps_label'));
  for (const item of model.indicator) {
    const li = el(doc, 'li');
    const mark = el(doc, 'i');
    if (item.state === 'done') {
      li.className = 'done';
      mark.append(icon(doc, 'mdi:check'));
      const button = el(doc, 'button');
      button.type = 'button';
      button.setAttribute('data-focus', `indicator-${item.number}`);
      button.append(mark, el(doc, 'b', null, item.name));
      button.addEventListener('click', () => h.go?.(item.number));
      li.append(button);
    } else {
      if (item.state === 'left-out') li.className = 'left-out';
      if (item.state === 'current') li.setAttribute('aria-current', 'step');
      mark.append(String(item.number));
      const span = el(doc, 'span');
      span.append(mark, el(doc, 'b', null, item.name));
      li.append(span);
    }
    list.append(li);
  }
  return list;
}

function busyButton(button, busy) {
  if (busy) button.setAttribute('data-busy', 'true');
  return button;
}

function renderActions(doc, model, { main, h, back = true, leave = true }) {
  const actions = el(doc, 'div', 'actions');
  const busy = model.busy;
  const go = (fn) => () => {
    if (!busy) fn?.();
  };
  actions.append(busyButton(textButton(doc, main, 'button main', 'main', go(() => h.main?.()), { disabled: busy }), busy));
  if (back && model.step > 1) actions.append(textButton(doc, stepsText(model.lang, 'back'), 'button', 'back', go(() => h.back?.()), { disabled: busy }));
  if (leave) actions.append(textButton(doc, stepsText(model.lang, 'leave_out'), 'button plain', 'leave-out', go(() => h.leaveOut?.()), { disabled: busy }));
  return actions;
}

function frame(doc, model, title, why, h) {
  const box = el(doc, 'section', 'box wide');
  const top = el(doc, 'div', 'top');
  const heading = el(doc, 'h2', null, title);
  heading.setAttribute('tabindex', '-1');
  heading.setAttribute('data-focus', 'title');
  top.append(heading);
  box.append(top, el(doc, 'p', 'small why', why));
  if (model.busy) box.setAttribute('aria-busy', 'true');
  return box;
}

function noteNode(doc, model) {
  const mine = model.note;
  const node = el(doc, 'p', mine?.problem ? 'answer problem' : 'answer', mine?.text ?? '');
  node.setAttribute('role', mine?.problem ? 'alert' : 'status');
  return node;
}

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

function mainLabel(lang, count, base) {
  return count ? counted(lang, base, count) : stepsText(lang, 'next');
}

function renderPeople(doc, model, h) {
  const { lang } = model;
  const box = frame(doc, model, stepsText(lang, 'people_title'), stepsText(lang, 'people_why'), h);
  for (const row of model.rows) {
    const line = el(doc, 'div', 'row setting');
    let mark;
    if (row.kind === 'family') {
      mark = ring(doc, { color: row.color, icon: row.icon });
    } else {
      mark = ring(doc, { color: row.color, picture: row.picture, initial: row.initial });
    }
    if (row.kind === 'person' && !row.locked) {
      // The ring is the color button: a tap opens the picker below the row.
      const tap = el(doc, 'button', 'tap');
      tap.type = 'button';
      tap.setAttribute('aria-label', stepsText(lang, 'color_of', { name: row.name }));
      tap.setAttribute('aria-expanded', String(model.picker === row.key));
      tap.setAttribute('data-focus', `color-${row.key}`);
      tap.append(mark);
      tap.addEventListener('click', () => h.picker?.(row.key));
      line.append(tap);
    } else {
      line.append(mark);
    }
    const words = el(doc, 'span', 'text');
    words.append(el(doc, 'span', null, row.name), el(doc, 'span', 'small', row.note));
    const end = el(doc, 'span', 'control');
    end.append(switchButton(doc, { label: row.name, on: row.on, disabled: row.locked || model.busy, focus: `person-${row.key}`, toggle: (on) => h.toggle?.(row.key, on) }));
    line.append(words, end);
    box.append(line);
    if (model.picker === row.key && !row.locked) {
      box.append(renderColorPicker(doc, { lang, value: row.color, onChange: (hex) => h.color?.(row.key, hex) }));
    }
  }
  box.append(noteNode(doc, model), renderActions(doc, model, { main: mainLabel(lang, model.count, 'create_calendars'), h, back: false }));
  return box;
}

function renderForeign(doc, model, h) {
  const { lang } = model;
  const box = frame(doc, model, stepsText(lang, 'foreign_title'), stepsText(lang, 'foreign_why'), h);
  if (!model.rows.length) box.append(el(doc, 'p', null, stepsText(lang, 'foreign_none')));
  const options = [{ value: '', text: stepsText(lang, 'no_person') }, ...model.people.map((person) => ({ value: person.entity, text: person.name }))];
  for (const row of model.rows) {
    const line = el(doc, 'div', 'row setting');
    const words = el(doc, 'span', 'text');
    words.append(el(doc, 'span', null, row.name), el(doc, 'span', 'small', row.line));
    const end = el(doc, 'span', 'control');
    end.append(
      selectSpan(doc, { label: stepsText(lang, 'person_of', { name: row.name }), options, value: row.person, focus: `person-${row.entity}`, disabled: model.busy, pick: (value) => h.person?.(row.entity, value) }),
      switchButton(doc, { label: stepsText(lang, 'show_of', { name: row.name }), on: row.shown, disabled: model.busy, focus: `show-${row.entity}`, toggle: (on) => h.show?.(row.entity, on) }),
    );
    line.append(ring(doc, row), words, end);
    box.append(line);
  }
  box.append(noteNode(doc, model), renderActions(doc, model, { main: mainLabel(lang, model.rows.length ? model.count : 0, 'show_calendars'), h }));
  return box;
}

function renderPresets(doc, model, h) {
  const { lang } = model;
  const box = frame(doc, model, stepsText(lang, 'types_title'), stepsText(lang, 'types_why'), h);
  for (const row of model.rows) {
    const line = el(doc, 'div', 'row setting');
    const words = el(doc, 'span', 'text');
    words.append(el(doc, 'span', null, row.name), el(doc, 'span', 'small', row.note));
    const end = el(doc, 'span', 'control');
    end.append(switchButton(doc, { label: row.name, on: row.on, disabled: row.locked || model.busy, focus: `preset-${row.key}`, toggle: (on) => h.toggle?.(row.key, on) }));
    line.append(badge(doc, row.icon, row.color), words, end);
    box.append(line);
  }
  box.append(noteNode(doc, model), renderActions(doc, model, { main: mainLabel(lang, model.count, 'create_types'), h }));
  return box;
}

function renderPage(doc, model, h) {
  const { lang, page } = model;
  const box = frame(doc, model, stepsText(lang, 'page_title'), stepsText(lang, page.sidebar ? 'page_why' : 'page_why_hidden'), h);
  const field = el(doc, 'label', 'field');
  const input = el(doc, 'input');
  input.type = 'text';
  input.value = page.title;
  input.setAttribute('placeholder', stepsText(lang, 'calendar'));
  input.setAttribute('data-focus', 'sidebar-title');
  if (model.busy) input.setAttribute('disabled', 'disabled');
  input.addEventListener('input', () => h.title?.(input.value));
  field.append(el(doc, 'span', null, stepsText(lang, 'sidebar_name')), input);
  box.append(
    field,
    settingRow(
      doc,
      stepsText(lang, 'replace'),
      stepsText(lang, page.sidebar ? 'replace_note' : 'replace_needs_sidebar'),
      switchButton(doc, { label: stepsText(lang, 'replace'), on: page.replace, disabled: !page.sidebar || model.busy, focus: 'replace', toggle: (on) => h.replace?.(on) }),
    ),
  );
  if (model.viewers) {
    box.append(
      el(doc, 'h3', 'who', stepsText(lang, 'who_title')),
      ...renderViewers(doc, { lang, rows: model.viewers.rows, replace: model.viewers.replace, busy: model.busy }, (id, on) => h.viewer?.(id, on)),
    );
  }
  box.append(
    noteNode(doc, model),
    renderActions(doc, model, { main: stepsText(lang, 'finish'), h }),
  );
  return box;
}

function renderSummary(doc, model, h) {
  const { lang, summary } = model;
  const status = el(doc, 'div', 'status wide ok');
  const mark = el(doc, 'span', 'mark ok');
  mark.append(icon(doc, 'mdi:check'));
  const words = el(doc, 'span');
  const left = summary.left;
  words.append(el(doc, 'strong', null, stepsText(lang, 'done_title')), stepsText(lang, left === 0 ? 'left_none' : left === 1 ? 'left_one' : 'left_many', { count: left }));
  status.append(mark, words);
  const box = el(doc, 'section', 'box wide');
  box.append(el(doc, 'h2', null, stepsText(lang, 'set_title')));
  for (const row of summary.rows) {
    const line = el(doc, 'div', 'row');
    if (row.leftOut) {
      const unknown = el(doc, 'span', 'mark unknown');
      unknown.append(icon(doc, 'mdi:help'));
      line.append(unknown);
    } else {
      const round = el(doc, 'span', 'round');
      round.append(icon(doc, row.icon));
      line.append(round);
    }
    const text = el(doc, 'span', 'text');
    text.append(el(doc, 'span', null, row.name), el(doc, 'span', 'small', row.leftOut ? stepsText(lang, 'left_out') : row.text));
    line.append(text, textButton(doc, stepsText(lang, row.leftOut ? 'catch_up' : 'change'), 'button', `change-${row.step}`, () => h.go?.(row.step)));
    box.append(line);
  }
  const actions = el(doc, 'div', 'actions');
  actions.append(
    textButton(doc, stepsText(lang, 'enter_first'), 'button main', 'enter-first', () => h.newEvent?.()),
    textButton(doc, stepsText(lang, 'go_today'), 'button', 'go-today', () => h.today?.()),
  );
  box.append(actions);
  return [status, box];
}

/**
 * The steps page: the indicator, then the box of the step (or the summary).
 * `h`: `go(step)`, `back()`, `main()`, `leaveOut()`, and what each step needs.
 */
export function renderSteps(doc, model, h = {}) {
  const nodes = [renderIndicator(doc, model, h)];
  if (model.step === 'done') {
    nodes.push(...renderSummary(doc, model, h));
    return nodes;
  }
  const render = { 1: renderPeople, 2: renderForeign, 3: renderPresets, 4: renderPage }[model.step];
  nodes.push(render(doc, model, h));
  if (model.step === 1) nodes.push(el(doc, 'p', 'small wide', stepsText(model.lang, 'saved_note')));
  return nodes;
}

/** A failed step: the server's words, or that the right is gone. */
export function refusalText(error, lang, refusedText) {
  if (error?.code === 'unauthorized') return stepsText(lang, 'denied');
  return refusedText(error, lang, (message) => stepsText(lang, 'refused', { message }));
}

// Only what the steps need besides design.css (issue #199).
export const STEPS_STYLE = `
  .why { margin-bottom: 8px; }
  h2[data-focus="title"]:focus { outline: none; }
  button.tap { flex: none; display: grid; place-items: center; width: var(--tap); height: var(--tap); margin: 0 -6px; border-radius: 50%; }
  .actions + .small { margin-top: var(--s2); }
  .empty { align-content: center; }
  .empty .actions { justify-content: center; }
  .ways { margin-bottom: var(--s3); }
  .steps { margin-bottom: var(--s3); }
  h3.who { margin: var(--s3) 0 var(--s1); }
`;
