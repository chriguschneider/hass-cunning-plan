// Cunning Plan card. Shipped inside the integration and loaded on every
// dashboard by __init__.py (frontend.add_extra_js_url), so there is nothing
// to add under Settings -> Dashboards -> Resources.
//
// Plain ES module, no build step: what is committed is what the browser
// runs. Pure helpers are exported so vitest can test them in Node, where
// HTMLElement and customElements do not exist.
//
// ADR-0006: events come from core's GET /api/calendars, types and calendars
// from the websocket command cunning_plan/config; changes go through the
// actions of ADR-0004.

export const CARD_VERSION = '0.1.0-beta.2';
export const CARD_TAG = 'cunning-plan-card';
export const EDITOR_TAG = 'cunning-plan-card-editor';
const DOMAIN = 'cunning_plan';

// The one place for defaults: the card and the editor both read them.
export const CARD_DEFAULTS = Object.freeze({ days_back: 1, days_ahead: 7, days_count: 3 });

// How many days the `days` view may show (issue #33).
export const DAYS_COUNT_MIN = 2;
export const DAYS_COUNT_MAX = 7;

// The plan is shown next to a done event once it differs by this much
// (issue #10).
export const PLAN_DIFFERENCE_MS = 5 * 60 * 1000;

const MINUTE_MS = 60 * 1000;

// The views the card offers, in their default order (issues #32 and #33,
// ADR-0007).
export const VIEWS = Object.freeze(['month', 'week', 'days', 'day', 'list']);
// The view buttons' own icons (issue #97): a calendar sheet with the number
// of days. Each is the shared frame plus these paths.
const SVG_NS = 'http://www.w3.org/2000/svg';
const DAYS_ICON_PATHS = {
  1: 'M10 10.3l2.6-1.8v9',
  2: 'M9.3 10.9a2.7 2.7 0 1 1 4.9 1.7L9.2 17.5h5.6',
  3: 'M9.2 8.5h5.4l-3 3.6a2.75 2.75 0 1 1-2.7 4.2',
  4: 'M13.6 17.5v-9l-4.9 6.2h6.6',
  5: 'M14.4 8.5h-4.3l-.6 3.9a2.85 2.85 0 1 1-.5 4',
  6: 'M13.6 8.5c-2.5 1.2-4.3 3.5-4.3 6.2a2.75 2.75 0 1 0 2.75-2.75c-1.2 0-2.2.7-2.6 1.8',
  7: 'M9 8.5h6l-3.6 9',
};
const VIEW_ICON_PATHS = {
  day: [DAYS_ICON_PATHS[1]],
  week: [DAYS_ICON_PATHS[7]],
  month: ['M6.6 9h4l-2.2 2.9a2.35 2.35 0 1 1-2 3.9', 'M14.6 10.5l2.3-1.5v8.5'],
  list: ['M7.5 9.5h9M7.5 13h9M7.5 16.5h9'],
};
// Toolbar buttons are at least this wide, this far apart. A card in a
// 320 px pop-up has 288 px inside its padding (tests/card.test.js).
export const TOOLBAR_BUTTON_PX = 32;
export const TOOLBAR_GAP_PX = 2;
const DAY_MINUTES = 24 * 60;
// The time grid is 480 px for 24 h, so 20 px an hour: a block is at least
// one hour high, enough to tap.
export const BLOCK_MIN_MINUTES = 60;
// Event lines in a month cell before the rest becomes "+n".
export const MONTH_MAX_LINES = 3;

export const TEXTS = {
  en: {
    planned: 'Planned',
    happened: 'Happened',
    running: 'Running',
    overrun: 'Running past its end',
    done: 'Done',
    skipped: 'Skipped',
    provisional: 'Provisional',
    skipped_reason: 'Skipped: {reason}',
    not_recorded: 'Not recorded',
    planned_range: 'planned {range}',
    all_day: 'All day',
    today: 'Today',
    nothing: 'Nothing planned',
    no_entities: 'Choose one or more Cunning Plan calendars in the card editor.',
    load_error: 'Could not load {entity}.',
    load_errors: 'Could not load {count} calendars: {names}',
    as_of: 'As of {time}',
    loading: 'Loading…',
    form_unavailable: 'The form could not be loaded. Reload the page or try again.',
    try_again: 'Try again',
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
    form_interval: 'Every',
    form_monthly: 'Monthly on',
    form_ends: 'Ends',
    form_until: 'Last day',
    form_count: 'Number of times',
    form_description: 'Description',
    form_presence: 'Presence',
    presence_away: 'Away',
    presence_home: 'At home',
    presence_none: 'Nothing',
    presence_as_type: 'As the type: {value}',
    presence_only_this: '(only this event)',
    repeat_never: 'Never',
    repeat_daily: 'Daily',
    repeat_weekly: 'Weekly',
    repeat_monthly: 'Monthly',
    repeat_yearly: 'Yearly',
    unit_daily: 'days',
    unit_weekly: 'weeks',
    unit_monthly: 'months',
    unit_yearly: 'years',
    monthly_on: 'On {what}',
    nth_1: 'first',
    nth_2: 'second',
    nth_3: 'third',
    nth_4: 'fourth',
    nth_last: 'last',
    ends_never: 'Never',
    ends_until: 'On a date',
    ends_count: 'After n times',
    every_day: 'Every day',
    every_week: 'Every week',
    every_month: 'Every month',
    every_year: 'Every year',
    every_n_days: 'Every {n} days',
    every_n_weeks: 'Every {n} weeks',
    every_n_months: 'Every {n} months',
    every_n_years: 'Every {n} years',
    rule_on: '{every} on {what}',
    rule_month_date: 'the {day}',
    rule_month_weekday: 'the {nth} {weekday}',
    rule_count: ', {count} times',
    rule_once: ', once',
    rule_until: ', until {date}',
    note_months_left_out: 'Months without a {day} are left out.',
    note_years_left_out: 'Years without 29 February are left out.',
    count_total: 'The total stays {count} times, earlier ones included.',
    count_from_here: 'The {count} times count from this event on.',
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
    delete_foreign: 'Delete "{title}" from calendar "{calendar}"?',
    delete_from: 'Delete "{title}" from:',
    delete_linked_note: 'The linked event of {people} stays and is marked as skipped.',
    foreign_delete_failed: 'The calendar did not delete the event',
    foreign_only_cd: '{platform} events can only be created and deleted here',
    foreign_only_c: '{platform} events can only be created here',
    foreign_only_d: '{platform} events can only be deleted here',
    platform_generic: 'Calendar',
    edit_source: 'Edit in {calendar}',
    scope_save: 'This event repeats. Change which ones?',
    scope_delete: 'This event repeats. Delete which ones?',
    scope_this: 'Only this one',
    scope_future: 'This and future ones',
    scope_all: 'All of them',
    error_time_required: 'Start and end are required.',
    error_end_before_start: 'The end must be after the start.',
    error_weekdays: 'Choose at least one day.',
    error_until: 'The repetition cannot end before the start.',
    error_until_missing: 'Choose the last day of the repetition.',
    error_interval: 'Every: a whole number from 1 to 99.',
    error_count: 'Number of times: a whole number from 1 to 999.',
    error_unknown: 'Home Assistant could not save the change.',
    error_not_loaded: 'Cunning Plan is still loading. Try again in a moment.',
    error_connection_lost: 'No connection to Home Assistant. Check whether it was saved.',
    view_month: 'Month',
    view_week: 'Week',
    view_days: '{count} days',
    view_day: 'Day',
    view_list: 'List',
    search: 'Search',
    previous: 'Previous',
    next: 'Next',
    more_events: '{count} more',
    show_day: 'Show {day}',
    editor_views: 'Views',
    editor_default_view: 'View shown first',
    editor_days_count: 'Days in the days view',
    editor_color_by: 'Color by',
    color_by_type: 'Event type',
    color_by_calendar: 'Calendar',
    editor_panel: 'Panel',
    panel_auto: 'Automatic',
    panel_off: 'Off',
    editor_look: 'Look',
    look_home_assistant: 'Home Assistant',
    look_bubble: 'Bubble',
    panel_calendars: 'Calendars',
    panel_month: 'Choose a day',
    next_now: 'Now, until {time}',
    next_in: 'Next, in {duration}',
    next_tomorrow: 'Next, tomorrow {time}',
    next_on: 'Next, {day} {time}',
    next_none: 'Nothing in the next 7 days',
    duration_minutes: '{minutes} min',
    duration_hours: '{hours} h',
    duration_hours_minutes: '{hours} h {minutes} min',
    close: 'Close',
    edit: 'Edit',
    undo_skip: 'Undo skip',
    for_everyone: '{action} for everyone',
    more_actions: 'More actions',
    details_repeat: 'Repeats',
    details_location: 'Place',
    details_state: 'State',
    plan_planned: 'Planned',
    plan_actual: 'Actual',
    started_late: 'started {duration} late',
    started_early: 'started {duration} early',
    ended_late: 'ended {duration} late',
    ended_early: 'ended {duration} early',
    linked_with: 'Linked with {calendar}',
    linked: 'Linked',
    unlink: 'Unlink',
    same_time: 'Same time in {calendar}: {title}. Same event?',
    link_them: 'Link them',
    times_from: 'The times come from {calendar} and cannot be changed here: {range}',
    failed_in: 'Not changed in {calendar}: {error}',
    daily_routine: 'Daily routine',
    routine_quip: 'Groundhog Day',
    routine_count: '{count} events',
    quick_who: 'Who',
    quick_what: 'What',
    quick_when: 'When',
    quick_day: 'Another day',
    quick_earlier: '15 minutes earlier',
    quick_later: '15 minutes later',
    quick_length: 'Length',
    quick_more: 'More',
    quick_take_over: 'Or take over',
    error_who: 'Choose who the event is for.',
    error_what: 'Choose a type or enter a title.',
    error_title: 'Enter a title.',
    quick_foreign_note: 'Type and fields are only kept in {calendars}.',
    not_linked: 'Created in {calendar}, but not linked with {source}: {error}',
    newtype_tile: 'New type',
    newtype_name: 'Name',
    newtype_icon: 'Icon (for example mdi:flower)',
    newtype_color: 'Color',
    newtype_symbol: 'Symbol',
    newtype_allow: 'Also allow it for {name}',
    newtype_create: 'Create type',
    newtype_hint: 'Fields and "counts as done when it is over" are set in Setup on the calendar page.',
    newtype_waiting: 'Creating the type and reloading the calendars…',
    error_type_name: 'Enter a name for the type.',
    newtype_failed: 'The type could not be created: {error}',
    newtype_timeout: 'The type "{name}" was created. Choose it after reloading the page.',
    newtype_not_allowed: 'The type "{name}" was created, but {calendars} does not allow it. The limit of the calendar is unchanged.',
  },
  de: {
    planned: 'Geplant',
    happened: 'Stattgefunden',
    running: 'Läuft',
    overrun: 'Läuft über das Ende hinaus',
    done: 'Erledigt',
    skipped: 'Übersprungen',
    provisional: 'Provisorisch',
    skipped_reason: 'Übersprungen: {reason}',
    not_recorded: 'Nicht erfasst',
    planned_range: 'geplant {range}',
    all_day: 'Ganztägig',
    today: 'Heute',
    nothing: 'Nichts geplant',
    no_entities: 'Wähle im Karteneditor einen oder mehrere Cunning-Plan-Kalender.',
    load_error: '{entity} konnte nicht geladen werden.',
    load_errors: '{count} Kalender konnten nicht geladen werden: {names}',
    as_of: 'Stand {time}',
    loading: 'Lädt…',
    form_unavailable: 'Das Formular konnte nicht geladen werden. Lade die Seite neu oder versuche es noch einmal.',
    try_again: 'Erneut versuchen',
    editor_entities: 'Kalender',
    editor_title: 'Titel',
    editor_days_back: 'Tage zurück',
    editor_days_ahead: 'Tage voraus',
    editor_types: 'Nur diese Terminarten',
    add_event: 'Termin hinzufügen',
    new_event: 'Neuer Termin',
    edit_event: 'Termin bearbeiten',
    form_calendar: 'Kalender',
    form_type: 'Terminart',
    form_summary: 'Titel (optional)',
    form_all_day: 'Ganztägig',
    form_start: 'Beginn',
    form_end: 'Ende',
    form_repeat: 'Wiederholen',
    form_weekdays: 'An diesen Tagen',
    form_interval: 'Alle',
    form_monthly: 'Monatlich am',
    form_ends: 'Ende',
    form_until: 'Letzter Tag',
    form_count: 'Anzahl Mal',
    form_description: 'Beschreibung',
    form_presence: 'Anwesenheit',
    presence_away: 'Abwesend',
    presence_home: 'Zu Hause',
    presence_none: 'Nichts',
    presence_as_type: 'Wie die Terminart: {value}',
    presence_only_this: '(nur dieser Termin)',
    repeat_never: 'Nie',
    repeat_daily: 'Täglich',
    repeat_weekly: 'Wöchentlich',
    repeat_monthly: 'Monatlich',
    repeat_yearly: 'Jährlich',
    unit_daily: 'Tage',
    unit_weekly: 'Wochen',
    unit_monthly: 'Monate',
    unit_yearly: 'Jahre',
    monthly_on: 'Am {what}',
    nth_1: 'ersten',
    nth_2: 'zweiten',
    nth_3: 'dritten',
    nth_4: 'vierten',
    nth_last: 'letzten',
    ends_never: 'Nie',
    ends_until: 'An einem Datum',
    ends_count: 'Nach n Mal',
    every_day: 'Jeden Tag',
    every_week: 'Jede Woche',
    every_month: 'Jeden Monat',
    every_year: 'Jedes Jahr',
    every_n_days: 'Alle {n} Tage',
    every_n_weeks: 'Alle {n} Wochen',
    every_n_months: 'Alle {n} Monate',
    every_n_years: 'Alle {n} Jahre',
    rule_on: '{every} am {what}',
    rule_month_date: '{day}',
    rule_month_weekday: '{nth} {weekday}',
    rule_count: ', {count} Mal',
    rule_once: ', 1 Mal',
    rule_until: ', bis {date}',
    note_months_left_out: 'Monate ohne {day} werden ausgelassen.',
    note_years_left_out: 'Jahre ohne 29. Februar werden ausgelassen.',
    count_total: 'Es bleiben insgesamt {count} Mal, die früheren mitgezählt.',
    count_from_here: 'Die {count} Mal zählen ab diesem Termin.',
    custom_rule: 'Wiederholung: {rule}. Diese Regel kann hier nicht geändert werden und bleibt erhalten.',
    save: 'Speichern',
    cancel: 'Abbrechen',
    back: 'Zurück',
    delete: 'Löschen',
    start_now: 'Jetzt starten',
    finish_now: 'Jetzt beenden',
    skip: 'Überspringen',
    skip_reason: 'Grund (optional)',
    skip_confirm: 'Termin überspringen',
    confirm_delete: 'Diesen Termin löschen?',
    delete_foreign: '„{title}“ aus dem Kalender „{calendar}“ löschen?',
    delete_from: '„{title}“ löschen aus:',
    delete_linked_note: 'Der verknüpfte Termin von {people} bleibt und wird als übersprungen markiert.',
    foreign_delete_failed: 'Der Kalender hat den Termin nicht gelöscht',
    foreign_only_cd: '{platform}-Termine können hier nur angelegt und gelöscht werden',
    foreign_only_c: '{platform}-Termine können hier nur angelegt werden',
    foreign_only_d: '{platform}-Termine können hier nur gelöscht werden',
    platform_generic: 'Kalender',
    edit_source: 'In {calendar} bearbeiten',
    scope_save: 'Dieser Termin wiederholt sich. Welche ändern?',
    scope_delete: 'Dieser Termin wiederholt sich. Welche löschen?',
    scope_this: 'Nur diesen',
    scope_future: 'Diesen und die folgenden',
    scope_all: 'Alle',
    error_time_required: 'Beginn und Ende sind nötig.',
    error_end_before_start: 'Das Ende muss nach dem Beginn liegen.',
    error_weekdays: 'Wähle mindestens einen Tag.',
    error_until: 'Die Wiederholung kann nicht vor dem Beginn enden.',
    error_until_missing: 'Wähle den letzten Tag der Wiederholung.',
    error_interval: 'Alle: eine ganze Zahl von 1 bis 99.',
    error_count: 'Anzahl Mal: eine ganze Zahl von 1 bis 999.',
    error_unknown: 'Home Assistant konnte die Änderung nicht speichern.',
    error_not_loaded: 'Cunning Plan lädt noch. Versuch es gleich noch einmal.',
    error_connection_lost: 'Keine Verbindung zu Home Assistant. Schau nach, ob es gespeichert ist.',
    view_month: 'Monat',
    view_week: 'Woche',
    view_days: '{count} Tage',
    view_day: 'Tag',
    view_list: 'Liste',
    search: 'Suchen',
    previous: 'Zurück',
    next: 'Weiter',
    more_events: '{count} weitere',
    show_day: '{day} anzeigen',
    editor_views: 'Ansichten',
    editor_default_view: 'Zuerst gezeigte Ansicht',
    editor_days_count: 'Tage in der Mehrtagesansicht',
    editor_color_by: 'Farbe nach',
    color_by_type: 'Terminart',
    color_by_calendar: 'Kalender',
    editor_panel: 'Leiste',
    panel_auto: 'Automatisch',
    panel_off: 'Aus',
    editor_look: 'Aussehen',
    look_home_assistant: 'Home Assistant',
    look_bubble: 'Bubble',
    panel_calendars: 'Kalender',
    panel_month: 'Tag wählen',
    next_now: 'Jetzt, bis {time}',
    next_in: 'Als Nächstes, in {duration}',
    next_tomorrow: 'Als Nächstes, morgen {time}',
    next_on: 'Als Nächstes, {day} {time}',
    next_none: 'Nichts in den nächsten 7 Tagen',
    duration_minutes: '{minutes} Min.',
    duration_hours: '{hours} Std.',
    duration_hours_minutes: '{hours} Std. {minutes} Min.',
    close: 'Schliessen',
    edit: 'Bearbeiten',
    undo_skip: 'Überspringen rückgängig',
    for_everyone: '{action} für alle',
    more_actions: 'Weitere Aktionen',
    details_repeat: 'Wiederholung',
    details_location: 'Ort',
    details_state: 'Stand',
    plan_planned: 'Geplant',
    plan_actual: 'Tatsächlich',
    started_late: '{duration} später begonnen',
    started_early: '{duration} früher begonnen',
    ended_late: '{duration} später beendet',
    ended_early: '{duration} früher beendet',
    linked_with: 'Verknüpft mit {calendar}',
    linked: 'Verknüpft',
    unlink: 'Verknüpfung lösen',
    same_time: 'Gleiche Zeit in {calendar}: {title}. Derselbe Termin?',
    link_them: 'Verknüpfen',
    times_from: 'Die Zeiten kommen aus {calendar} und können hier nicht geändert werden: {range}',
    failed_in: 'In {calendar} nicht geändert: {error}',
    daily_routine: 'Alltag',
    routine_quip: 'Und täglich grüsst das Murmeltier',
    routine_count: '{count} Termine',
    quick_who: 'Wer',
    quick_what: 'Was',
    quick_when: 'Wann',
    quick_day: 'Anderer Tag',
    quick_earlier: '15 Minuten früher',
    quick_later: '15 Minuten später',
    quick_length: 'Dauer',
    quick_more: 'Mehr',
    quick_take_over: 'Oder übernehmen',
    error_who: 'Wähle, für wen der Termin ist.',
    error_what: 'Wähle eine Terminart oder gib einen Titel ein.',
    error_title: 'Gib einen Titel ein.',
    quick_foreign_note: 'Terminart und Felder werden nur in {calendars} gespeichert.',
    not_linked: 'In {calendar} erstellt, aber nicht mit {source} verknüpft: {error}',
    newtype_tile: 'Neue Terminart',
    newtype_name: 'Name',
    newtype_icon: 'Symbol (zum Beispiel mdi:flower)',
    newtype_color: 'Farbe',
    newtype_symbol: 'Symbol',
    newtype_allow: 'Auch für {name} erlauben',
    newtype_create: 'Terminart erstellen',
    newtype_hint: 'Felder und «gilt als erledigt, wenn er vorbei ist» stellst du auf der Kalenderseite unter «Einrichten» ein.',
    newtype_waiting: 'Die Terminart wird erstellt und die Kalender werden neu geladen…',
    error_type_name: 'Gib einen Namen für die Terminart ein.',
    newtype_failed: 'Die Terminart konnte nicht erstellt werden: {error}',
    newtype_timeout: 'Die Terminart "{name}" wurde erstellt. Wähle sie nach dem Neuladen der Seite.',
    newtype_not_allowed: 'Die Terminart "{name}" wurde erstellt, aber {calendars} erlaubt sie nicht. Die Einschränkung des Kalenders bleibt unverändert.',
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

// hass.locale.first_weekday is "language" or a weekday name: the frontend's
// FirstWeekday enum (home-assistant/frontend, src/data/translation.ts).
const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/**
 * The first day of the week from the user's profile, 1 = Monday … 7 = Sunday
 * like Intl's weekInfo. "language" takes the locale's own first day; a
 * browser that cannot tell starts on Monday.
 */
export function firstWeekday(hass) {
  const index = WEEKDAY_NAMES.indexOf(hass?.locale?.first_weekday);
  if (index >= 0) return index + 1;
  try {
    const locale = new Intl.Locale(hassLanguage(hass));
    const info = locale.getWeekInfo?.() ?? locale.weekInfo;
    if (Number.isInteger(info?.firstDay) && info.firstDay >= 1 && info.firstDay <= 7) return info.firstDay;
  } catch {
    // An unknown language tag: fall through to Monday.
  }
  return 1;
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

function utcDate(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** 1 = Monday … 7 = Sunday. */
function isoWeekday(day) {
  return ((utcDate(day).getUTCDay() + 6) % 7) + 1;
}

/** The first day of the week a day is in, for a first weekday 1 … 7. */
export function startOfWeek(day, first = 1) {
  return addDays(day, -((isoWeekday(day) - first + 7) % 7));
}

/** The same day some months later; the 31st becomes the month's last day. */
export function addMonths(day, months) {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const length = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, length));
  return target.toISOString().slice(0, 10);
}

function dayRange(firstDay, lastDay) {
  const days = [];
  for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * The days a view shows around the day the user looks at (`anchor`). A
 * month is whole weeks, so it starts and ends with days of the neighbouring
 * months; `days` is `daysCount` days from the anchor on; the list is
 * `daysBack` before and `daysAhead` after the anchor.
 */
export function viewPeriod(
  view,
  anchor,
  { firstWeekday: first = 1, daysBack = 1, daysAhead = 7, daysCount = CARD_DEFAULTS.days_count } = {},
) {
  let firstDay;
  let lastDay;
  let month = null;
  switch (view) {
    case 'month': {
      month = anchor.slice(0, 7);
      const monthStart = `${month}-01`;
      firstDay = startOfWeek(monthStart, first);
      lastDay = addDays(startOfWeek(addDays(addMonths(monthStart, 1), -1), first), 6);
      break;
    }
    case 'week':
      firstDay = startOfWeek(anchor, first);
      lastDay = addDays(firstDay, 6);
      break;
    case 'days':
      firstDay = anchor;
      lastDay = addDays(anchor, daysCount - 1);
      break;
    case 'day':
      firstDay = anchor;
      lastDay = anchor;
      break;
    default:
      firstDay = addDays(anchor, -daysBack);
      lastDay = addDays(anchor, daysAhead);
  }
  return { view, anchor, month, firstDay, lastDay, days: dayRange(firstDay, lastDay) };
}

/** The anchor one step back (-1) or ahead (+1): a month, week, `daysCount` days, a day or a list length. */
export function stepAnchor(
  view,
  anchor,
  direction,
  { daysBack = 1, daysAhead = 7, daysCount = CARD_DEFAULTS.days_count } = {},
) {
  switch (view) {
    case 'month':
      return addMonths(anchor, direction);
    case 'week':
      return addDays(anchor, 7 * direction);
    case 'days':
      return addDays(anchor, daysCount * direction);
    case 'day':
      return addDays(anchor, direction);
    default:
      return addDays(anchor, direction * (daysBack + daysAhead + 1));
  }
}

/**
 * The anchor after switching from the shown `period` to `view`; null means
 * "around today", which moves on at midnight. Switching to `days` from a
 * period that contains today starts at today, otherwise at the first day the
 * user looked at (the 1st for a month, not a day of the month before). Every
 * other switch keeps the anchor.
 */
export function switchAnchor(period, view, today, anchor) {
  if (view !== 'days' || period.view === 'days' || anchor == null) return anchor;
  if (period.firstDay <= today && today <= period.lastDay) return null;
  return period.month ? `${period.month}-01` : period.firstDay;
}

/** The instants a period starts and ends in a time zone, for the calendar query. */
export function periodSpan(period, timeZone) {
  return { start: startOfDay(period.firstDay, timeZone), end: startOfDay(addDays(period.lastDay, 1), timeZone) };
}

function dayFormat(ctx, options) {
  return new Intl.DateTimeFormat(ctx.locale, { timeZone: 'UTC', ...options });
}

/** Whether a title names two years. A month's does not, its grid may begin in December. */
export function crossesYear({ view, firstDay, lastDay }) {
  return view !== 'month' && firstDay.slice(0, 4) !== lastDay.slice(0, 4);
}

/**
 * "11–17 Jan 2027", "January 2027" or "Mon 11 January", in the user's locale.
 * `year: false` leaves out the year (a narrow card, issue #97).
 */
export function periodTitle(period, ctx, { year = true } = {}) {
  const withYear = year ? { year: 'numeric' } : {};
  switch (period.view) {
    case 'month':
      return dayFormat(ctx, { month: 'long', ...withYear }).format(utcDate(period.anchor));
    case 'day':
      return dayFormat(ctx, { weekday: 'short', day: 'numeric', month: 'long' }).format(utcDate(period.anchor));
    default: {
      const format = dayFormat(ctx, { day: 'numeric', month: 'short', ...withYear });
      const days = [utcDate(period.firstDay), utcDate(period.lastDay)];
      // formatRange adds both years by itself when they differ.
      if (!year && crossesYear(period)) return days.map((day) => format.format(day)).join(' – ');
      return format.formatRange(...days);
    }
  }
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
    // The event's own status of a foreign calendar; anything but `tentative`
    // (confirmed, missing, unknown) changes nothing.
    tentative: raw.status === 'tentative',
    location: typeof raw.location === 'string' ? raw.location : '',
    rrule: raw.rrule || null,
    // ADR-0008: the foreign event that leads, or the id shared by linked
    // events of typed calendars.
    source: raw.source && typeof raw.source === 'object' && raw.source.uid ? raw.source : null,
    group: typeof raw.group === 'string' && raw.group ? raw.group : null,
    // Events somebody said are not this one (ADR-0008, amendment 2027-01-01).
    notSame: Array.isArray(raw.not_same)
      ? raw.not_same.filter((item) => item && typeof item.calendar === 'string' && typeof item.uid === 'string')
      : [],
    // Where the person should be (#83); absent keys mean an older integration.
    presence: raw.presence === 'away' || raw.presence === 'home' ? raw.presence : null,
    presenceOverride: typeof raw.presence_override === 'string' ? raw.presence_override : null,
    presenceKnown: 'presence' in raw,
    // When the integration added the event; null where it cannot say (#179).
    // /api/calendars sends it as {dateTime}, get_events as a string. A date
    // without a time says nothing about when.
    created: (() => {
      const created = parseTime(raw.created, timeZone);
      return created && !created.allDay ? created.date : null;
    })(),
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
 * An all-day event appears on every day it covers. Today is there, even
 * without events, when it lies in the shown range.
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

// --- Several calendars ---------------------------------------------------
// ADR-0009 with its amendment of 2026-12-31: who a calendar belongs to, and
// the same event of several calendars as one block.

export const COLOR_BY = Object.freeze(['type', 'calendar']);

// A calendar without a color of its own gets one by its place in `entities`.
// The 500 shades of Material Design's 2014 palette
// (https://m2.material.io/design/color/the-color-system.html#tools-for-picking-colors):
// blue, orange, green, purple, teal, pink, indigo, amber.
export const CALENDAR_PALETTE = Object.freeze([
  '#2196f3',
  '#ff9800',
  '#4caf50',
  '#9c27b0',
  '#009688',
  '#e91e63',
  '#3f51b5',
  '#ffc107',
]);

export const DEFAULT_CALENDAR_ICON = 'mdi:home';

/**
 * Who and what each shown calendar stands for, by entity id: the card's
 * values first, then those of cunning_plan/config, then the person's state.
 * `typed` is false for a calendar that is not ours (read-only). Without a
 * person the icon stands for the calendar; with a person without a picture
 * the first letter of the name does. A calendar that is not ours takes what
 * the card's `entities` do not say from `foreign` (the server's answer for
 * it), then from today's defaults (ADR-0010, #116).
 */
export function calendarLooks(entries, calendars = {}, hass = undefined, foreign = {}) {
  const looks = {};
  entries.forEach((entry, order) => {
    const ours = calendars?.[entry.entity];
    const own = ours ?? foreign?.[entry.entity];
    const person = entry.person ?? own?.person ?? null;
    const personState = person ? hass?.states?.[person] : undefined;
    const name =
      entry.name ||
      personState?.attributes?.friendly_name ||
      own?.name ||
      hass?.states?.[entry.entity]?.attributes?.friendly_name ||
      entry.entity;
    const picture = personState?.attributes?.entity_picture || null;
    looks[entry.entity] = {
      entity: entry.entity,
      order,
      typed: Boolean(ours),
      person,
      name,
      picture,
      initial: person && !picture ? firstLetter(name) : '',
      icon: entry.icon || own?.icon || DEFAULT_CALENDAR_ICON,
      color: entry.color || own?.color || CALENDAR_PALETTE[order % CALENDAR_PALETTE.length],
    };
  });
  return looks;
}

function firstLetter(text) {
  const [letter = ''] = String(text).trim();
  return letter.toLocaleUpperCase();
}

/** Title as compared for merging: case and outer spaces do not count. */
export function mergeTitle(event) {
  return (event.summary ?? '').trim().toLocaleLowerCase();
}

const minuteKey = (start, end) => `${Math.floor(start / MINUTE_MS)}/${Math.floor(end / MINUTE_MS)}`;

/**
 * The start and end shown for an event, to the minute: the actual times
 * where there are any, else the planned ones. The card gets the actual
 * times as start and end once an event is under way, the plan beside them.
 */
export function shownKey(event) {
  return minuteKey(event.start, event.end);
}

/**
 * The planned start and end, to the minute. A skipped and a foreign event
 * have no actual times, so for them this is also what is shown.
 */
export function plannedKey(event) {
  return minuteKey(event.plannedStart ?? event.start, event.plannedEnd ?? event.end);
}

/** The foreign events a typed event with a `source` leads to, best first. */
function sourceCopy(event, foreign) {
  const { source } = event;
  if (!source) return null;
  const found = foreign.filter(
    (other) =>
      other.entity === source.calendar &&
      other.uid === source.uid &&
      (source.recurrence_id == null || other.recurrenceId === source.recurrence_id),
  );
  if (found.length < 2) return found[0] ?? null;
  // A whole linked series: the occurrence of the same day, else the nearest.
  return found.reduce((best, other) =>
    Math.abs(other.start - event.start) < Math.abs(best.start - event.start) ? other : best,
  );
}

/**
 * The events of all shown calendars with the same event only once (ADR-0009,
 * amendment of 2026-12-31). Candidates are linked events (`source`, `group`)
 * and events with the same title, both all-day or both timed. They become
 * one block only when the start and end shown for them are equal to the
 * minute; a skipped and a foreign event are compared by their plan, so
 * neither separates a block. A typed event with a `source` always absorbs
 * its foreign copy. One calendar has at most one member in a block.
 *
 * Each result is the first typed member (by the order of `entities`) with
 * `members`, all events of the block in that order. An event alone is
 * returned with `members: [event]`.
 */
export function mergeEvents(events, looks = {}) {
  const order = (event) => looks[event.entity]?.order ?? Infinity;
  const typed = (event) => looks[event.entity]?.typed ?? true;
  const sorted = [...events].sort((a, b) => order(a) - order(b) || (a.index ?? 0) - (b.index ?? 0));

  // Candidate sets: union-find over the links and over equal titles.
  const parent = new Map(sorted.map((event) => [event, event]));
  const find = (event) => {
    let root = event;
    while (parent.get(root) !== root) root = parent.get(root);
    parent.set(event, root);
    return root;
  };
  const join = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const byKey = new Map();
  const joinBy = (key, event) => {
    if (byKey.has(key)) join(byKey.get(key), event);
    else byKey.set(key, event);
  };
  const foreign = sorted.filter((event) => !typed(event));
  const absorbed = new Map();
  for (const event of sorted) {
    const title = mergeTitle(event);
    if (title) joinBy(`title:${event.allDay ? 'day' : 'time'}:${title}`, event);
    if (event.group && typed(event)) joinBy(`group:${event.group}`, event);
    if (typed(event)) {
      const copy = sourceCopy(event, foreign);
      if (copy && !absorbed.has(copy)) {
        absorbed.set(copy, event);
        join(event, copy);
      }
    }
  }

  const sets = new Map();
  for (const event of sorted) {
    const root = find(event);
    if (!sets.has(root)) sets.set(root, []);
    sets.get(root).push(event);
  }

  const blocks = [];
  for (const members of sets.values()) {
    const own = [];
    const fits = (block, event) => !block.some((other) => other.entity === event.entity);
    // Typed events that are not skipped place the blocks: their shown times.
    for (const event of members) {
      if (absorbed.has(event) || !typed(event) || event.progress === 'skipped') continue;
      const key = shownKey(event);
      const block = own.find((b) => b.key === key && fits(b.members, event));
      if (block) block.members.push(event);
      else own.push({ key, members: [event] });
    }
    // The rest joins a block with the same plan, or stands apart. Foreign
    // copies come last, so that a skipped event that absorbs one already
    // has its block.
    const rest = members.filter((event) => !own.some((b) => b.members.includes(event)));
    rest.sort((a, b) => absorbed.has(a) - absorbed.has(b));
    for (const event of rest) {
      const leader = absorbed.get(event);
      let block = leader ? own.find((b) => b.members.includes(leader)) : null;
      if (!block) {
        const key = plannedKey(event);
        block = own.find(
          (b) => fits(b.members, event) && b.members.some((other) => plannedKey(other) === key || b.key === key),
        );
      }
      if (block && fits(block.members, event)) block.members.push(event);
      else own.push({ key: shownKey(event), members: [event] });
    }
    blocks.push(...own);
  }

  return blocks.map(({ members }) => {
    members.sort((a, b) => order(a) - order(b) || (a.index ?? 0) - (b.index ?? 0));
    const lead = members.find(typed) ?? members[0];
    return { ...lead, members };
  });
}

/** The members of a shown event: itself when it was not merged. */
export function membersOf(event) {
  return event.members?.length ? event.members : [event];
}

// --- Time grid and month -------------------------------------------------
// Positions are wall-clock minutes of the day, 0 … 1440: on a day with a
// clock change an event still sits at the time printed on it.

function wallMinutes(date, timeZone) {
  const p = zonedParts(date, timeZone);
  return (Number(p.hour) % 24) * 60 + Number(p.minute);
}

/**
 * The part of a timed event inside one day, or null if it has none. An
 * event across midnight has a part in each day it touches; one that ends at
 * exactly 00:00 has none in the day that midnight starts.
 */
export function daySegment(event, day, timeZone) {
  const dayStart = startOfDay(day, timeZone);
  const dayEnd = startOfDay(addDays(day, 1), timeZone);
  const instant = +event.start === +event.end;
  if (instant ? event.start < dayStart || event.start >= dayEnd : event.end <= dayStart || event.start >= dayEnd) {
    return null;
  }
  const continuesBefore = event.start < dayStart;
  const continuesAfter = event.end > dayEnd;
  const from = continuesBefore ? 0 : wallMinutes(event.start, timeZone);
  const to = event.end >= dayEnd ? DAY_MINUTES : wallMinutes(event.end, timeZone);
  // The repeated hour of an autumn night can end "before" it starts.
  return { from, to: Math.max(from, to), continuesBefore, continuesAfter };
}

/**
 * Below this height (in minutes of a 480 px day, so about 16 px) a block has
 * no room for icon and title and shows only its color.
 */
export const BLOCK_LABEL_MINUTES = 48;

// With a panel the grid is higher and scrolls inside the card (issue #95,
// ADR-0007 amendment): an hour is this many px beside the panel (`wide`) or
// below it (`narrow`), and this much of the 24 h is visible. Without a panel
// (`off`) it stays the 480 px day that fits in a pop-up.
export const GRID_HOUR_PX = Object.freeze({ wide: 48, narrow: 34, off: 480 / 24 });
export const GRID_VISIBLE_PX = Object.freeze({ wide: 720, narrow: 480, off: 480 });
// A scrolling grid opens at 06:00 and keeps its place after that. It opens
// this much above it, so that the label of 06:00 is whole.
export const GRID_START_MINUTES = 6 * 60;
export const GRID_START_LEAD_PX = 10;
// Hours between two labels of the axis (and the grid lines).
export const GRID_LABEL_HOURS = Object.freeze({ scroll: 2, fixed: 3 });
// One line of block text, and what a block needs around it (2 px border top
// and bottom); the smallest block of a scrolling grid holds one line.
export const BLOCK_LINE_PX = 14;
export const BLOCK_EDGE_PX = 4;
export const BLOCK_MIN_PX = BLOCK_LINE_PX + BLOCK_EDGE_PX;
// Left and right: border and padding, the 2 px gap between blocks and the
// 1 px margin (STYLES).
export const BLOCK_SIDES_PX = 11;
// An estimate of one character at the grid's 0.75em, and of the icon with
// its gap; the card has no text metrics outside a browser.
export const BLOCK_CHAR_PX = 6.5;
// A character of a time of digits only ("08:20"), which is narrower than text.
export const BLOCK_DIGIT_PX = 5.8;
export const BLOCK_ICON_PX = 14;
// Pictures in a block overlap like a stack, by a quarter of their width at
// most (issue #104): each further one adds this much.
export const PICTURE_PX = 16;
export const PICTURE_STEP_PX = 12;
// The pictures of a compact block, which is lower than a line of text.
export const COMPACT_PICTURE_PX = 12;
// Where pictures have to be left out for a title, it keeps this many characters.
export const TITLE_MIN_CHARS = 4;
// A block too narrow for TITLE_MIN_CHARS beside its icon shows the type's
// symbol instead (issue #136): this big, with the first picture below it.
export const BLOCK_SYMBOL_PX = 18;
export const BLOCK_SYMBOL_MIN_PX = 12;
// Left and right of it: the border of an outline and the 2 px between blocks;
// a block with the symbol alone has no padding (STYLES).
export const BLOCK_SYMBOL_SIDES_PX = 6;
const AXIS_PX = 32;
// Room a classic scroll bar may take; an overlay scroll bar takes none.
const SCROLLBAR_PX = 12;

/**
 * The grid's scale for a panel layout (`wide`, `narrow`, `off`): px per
 * hour, visible px, and whether it scrolls. `width` (px of the grid incl.
 * axis, null if unknown) lets blocks estimate what fits. On a page (#107)
 * the grid fills the height it is given: `visiblePx` is null.
 */
export function gridScale(layout, width = null, page = null) {
  const key = layout === 'wide' || layout === 'narrow' ? layout : 'off';
  return {
    layout: key,
    hourPx: GRID_HOUR_PX[key],
    visiblePx: page ? null : GRID_VISIBLE_PX[key],
    scroll: key !== 'off',
    width: Number.isFinite(width) && width > 0 ? width : null,
  };
}

/** The smallest block in minutes: one line of text when the grid scrolls, else an hour. */
export function blockMinMinutes(scale) {
  return scale?.scroll ? (BLOCK_MIN_PX / scale.hourPx) * 60 : BLOCK_MIN_MINUTES;
}

/** The width of one day's column in px, or null if the grid's width is unknown. */
export function columnWidth(scale, days) {
  if (!scale?.width || !(days > 0)) return null;
  return Math.max(0, (scale.width - AXIS_PX - (scale.scroll ? SCROLLBAR_PX : 0)) / days);
}

const textPx = (text) => String(text ?? '').length * BLOCK_CHAR_PX;
const timePx = (text) => (/^[\d:.]+$/.test(text) ? text.length * BLOCK_DIGIT_PX : textPx(text));

/** How wide `count` stacked pictures of `size` px are. */
export function picturesWidth(count, size = PICTURE_PX) {
  return count > 0 ? size + (count - 1) * size * (PICTURE_STEP_PX / PICTURE_PX) : 0;
}

/** How many of `count` stacked pictures fit into `free` px, counted from the first. */
export function picturesThatFit(free, count, size = PICTURE_PX) {
  let n = 0;
  while (n < count && picturesWidth(n + 1, size) <= free) n += 1;
  return n;
}

/**
 * What of `count` people stands in `free` px: `pictures`, and `more` for the
 * rest, which one further circle shows as "+n". Both 0 if not even one fits.
 */
export function fitPictures(free, count, size = PICTURE_PX) {
  const slots = picturesThatFit(free, count, size);
  if (slots === count) return { pictures: count, more: 0 };
  if (!slots) return { pictures: 0, more: 0 };
  return { pictures: slots - 1, more: count - slots + 1 };
}

/**
 * The symbol of a block too narrow for a title, as big as the column asks
 * for (`room` px) up to BLOCK_SYMBOL_PX; below BLOCK_SYMBOL_MIN_PX it is left
 * out (0), never cut off at the sides.
 */
export function symbolSize(room) {
  const size = Math.min(BLOCK_SYMBOL_PX, Math.floor(room));
  return size >= BLOCK_SYMBOL_MIN_PX ? size : 0;
}

const titleMinPx = (title) => Math.min(textPx(title), TITLE_MIN_CHARS * BLOCK_CHAR_PX);

/**
 * The pictures beside a title on its line, `free` px wide without the icons:
 * what fits beside the whole title. Where nothing does, one circle stays if
 * the title still keeps a few letters.
 */
export function picturesBesideTitle(free, title, count, size = PICTURE_PX) {
  const beside = fitPictures(free - textPx(title), count, size);
  if (beside.pictures || beside.more || !count) return beside;
  return free - titleMinPx(title) >= size ? fitPictures(size, count, size) : beside;
}

/**
 * What a block of a scrolling grid shows, `height` × `width` px (width null:
 * unknown, everything fits): `lines` of text; `titleLines` (1 or 2, 2 only
 * for a title of several words, as a word is never broken); `time` ('range',
 * 'start' or null: a time is shown whole or not at all) and whether it stands `inline` behind the
 * title; how many `pictures` and how many people are `more` (the "+n" circle),
 * and whether they share the last text line (`sharePictures`, they stand at its
 * right end) or have a row of their own. The title wins: pictures are left out
 * from the end when it needs the room.
 */
export function blockContent({ height, width = null, title = '', start = '', end = '', people = 0, symbol = false }) {
  const lines = Math.max(0, Math.floor((height - BLOCK_EDGE_PX) / BLOCK_LINE_PX));
  const inner = width == null ? Infinity : Math.max(0, width - BLOCK_SIDES_PX);
  // Too narrow for a few letters of the title: the type's symbol alone, and
  // one picture below it as far as the height and width allow.
  if (symbol && lines >= 1 && inner < BLOCK_ICON_PX + titleMinPx(title)) {
    const room = Math.max(0, width - BLOCK_SYMBOL_SIDES_PX);
    const symbolPx = symbolSize(room);
    // The pictures stand below each other (they overlap like the stack of a
    // row); when they do not all fit in the height, the first and "+n".
    const fit = room >= PICTURE_PX ? fitPictures(height - BLOCK_EDGE_PX - symbolPx, people) : { pictures: 0, more: 0 };
    return {
      lines,
      titleLines: 1,
      time: null,
      inline: false,
      pictures: fit.pictures,
      more: fit.more,
      sharePictures: false,
      symbol: true,
      symbolPx,
    };
  }
  const range = `${start} – ${end}`;
  const fits = (text, free) => textPx(text) <= free;
  const result = { lines, titleLines: 1, time: null, inline: false, pictures: 0, more: 0, sharePictures: true };
  if (lines < 1) {
    result.pictures = people;
    return result;
  }
  const titlePx = BLOCK_ICON_PX + textPx(title);
  if (lines === 1) {
    let free = inner - titlePx;
    const gap = BLOCK_CHAR_PX;
    if (start && fits(range, free - gap)) result.time = 'range';
    else if (start && fits(start, free - gap)) result.time = 'start';
    if (result.time) {
      result.inline = true;
      free -= gap + textPx(result.time === 'range' ? range : start);
      return Object.assign(result, fitPictures(free, people));
    }
    return Object.assign(result, picturesBesideTitle(inner - BLOCK_ICON_PX, title, people));
  }
  if (start && fits(range, inner)) result.time = 'range';
  else if (start && timePx(start) <= inner) result.time = 'start';
  if (lines >= 3 && titlePx > inner && /\s/.test(title.trim())) result.titleLines = 2;
  const used = result.titleLines + (result.time ? 1 : 0);
  if (lines > used) {
    result.sharePictures = false;
    return Object.assign(result, fitPictures(inner, people));
  }
  if (result.time) {
    const last = textPx(result.time === 'range' ? range : start);
    return Object.assign(result, fitPictures(inner - last - BLOCK_CHAR_PX, people));
  }
  return Object.assign(result, picturesBesideTitle(inner - BLOCK_ICON_PX - BLOCK_CHAR_PX, title, people));
}

// An event without length still takes a moment, so that two of them at the
// same time sit side by side. Positions are whole minutes, so any value
// below one minute keeps it apart from an event that starts a minute later.
const POINT_MINUTES = 0.5;

/**
 * The blocks of one day's column: `top` and `bottom` in minutes, and
 * `column` of `columns` for events that overlap and share the width side by
 * side. Overlap follows the real times: an event that ends when the next one
 * starts does not share the width with it. A short block grows to
 * `minMinutes` only into free space: it ends where the next block it
 * would cover starts, but never before its real end, and it stays inside
 * the day.
 */
export function layoutDay(events, day, timeZone, minMinutes = BLOCK_MIN_MINUTES) {
  const items = [];
  for (const event of events) {
    if (event.allDay) continue;
    const segment = daySegment(event, day, timeZone);
    if (!segment) continue;
    const end = segment.to > segment.from ? segment.to : segment.from + POINT_MINUTES;
    items.push({ event, ...segment, end, top: segment.from, bottom: segment.to, column: 0, columns: 1 });
  }
  items.sort((a, b) => a.from - b.from || b.end - a.end || compareEvents(a.event, b.event));
  // Greedy columns per cluster of overlapping events; a cluster ends where
  // no event reaches over.
  let cluster = [];
  let columnEnds = [];
  let clusterEnd = -Infinity;
  const close = () => {
    for (const item of cluster) item.columns = columnEnds.length;
    cluster = [];
    columnEnds = [];
  };
  for (const item of items) {
    if (item.from >= clusterEnd) close();
    let column = columnEnds.findIndex((end) => end <= item.from);
    if (column < 0) column = columnEnds.length;
    columnEnds[column] = item.end;
    item.column = column;
    cluster.push(item);
    clusterEnd = cluster.length === 1 ? item.end : Math.max(clusterEnd, item.end);
  }
  close();

  // Two blocks can only collide if they share part of the width.
  const sideBySide = (a, b) =>
    a.column * b.columns < (b.column + 1) * a.columns && b.column * a.columns < (a.column + 1) * b.columns;
  for (const item of items) {
    let limit = DAY_MINUTES;
    for (const other of items) {
      if (other !== item && other.from >= item.end && sideBySide(item, other)) limit = Math.min(limit, other.from);
    }
    item.bottom = Math.max(item.to, Math.min(item.from + minMinutes, limit));
  }
  // At the end of the day a short block grows upwards instead, again only
  // into free space.
  for (const item of items) {
    const short = minMinutes - (item.bottom - item.from);
    if (short <= 0 || item.bottom < DAY_MINUTES) continue;
    let limit = 0;
    for (const other of items) {
      if (other !== item && other.end <= item.from && sideBySide(item, other)) limit = Math.max(limit, other.bottom);
    }
    item.top = Math.max(limit, item.from - short);
  }
  for (const item of items) delete item.end;
  return items;
}

/** The all-day events that cover a day. */
export function allDayOn(events, day) {
  return events.filter((e) => e.allDay && e.startDay <= day && day < e.endDay).sort(compareEvents);
}

/** Where the current-time line goes in a day's column, or null on another day. */
export function nowMinutes(now, day, timeZone) {
  return dayKey(now, timeZone) === day ? wallMinutes(now, timeZone) : null;
}

/** The month as weeks of seven days, each knowing whether it is in the month and today. */
export function monthWeeks(period, today) {
  const weeks = [];
  for (let i = 0; i < period.days.length; i += 7) {
    weeks.push(
      period.days.slice(i, i + 7).map((day) => ({
        day,
        inMonth: day.startsWith(period.month),
        isToday: day === today,
      })),
    );
  }
  return weeks;
}

/** A month cell's events: all-day ones it covers, timed ones starting on it. */
export function monthDayEvents(events, day) {
  return events.filter((e) => (e.allDay ? e.startDay <= day && day < e.endDay : e.startDay === day)).sort(compareEvents);
}

/** The lines a month cell shows and how many become "+n". */
export function fitLines(items, max = MONTH_MAX_LINES) {
  if (items.length <= max) return { shown: items, more: 0 };
  return { shown: items.slice(0, max - 1), more: items.length - max + 1 };
}

// --- Month: bars, lines and a chosen day (issue #77) ------------------------
// ADR-0007 and ADR-0009 with their amendments of 2026-12-31.

/** At most this many type icons stand in a month day's daily routine. */
export const MONTH_ROUTINE_ICONS = 3;

/** An all-day event of two days or more: one bar across its days in the month. */
export function isMultiDay(event) {
  return Boolean(event.allDay) && event.endDay > addDays(event.startDay, 1);
}

const dayIndex = (first, day) => Math.round((utcDate(day) - utcDate(first)) / (24 * 60 * MINUTE_MS));

/**
 * `events` (all-day ones that touch `days`) laid into lanes above the days, in
 * the order of `compare`: each is cut to the days (`from` its first column,
 * `span` the number of columns) and takes the first lane (`lane`) that is free
 * in all of its columns. `lanes` is how many rows that needs.
 */
function layBars(days, events, compare) {
  const first = days[0];
  const after = addDays(days[days.length - 1], 1);
  const items = events
    .filter((e) => e.startDay < after && e.endDay > first)
    .map((event) => {
      const from = event.startDay < first ? 0 : dayIndex(first, event.startDay);
      const to = event.endDay > after ? days.length : dayIndex(first, event.endDay);
      return {
        event,
        from,
        span: to - from,
        continuesBefore: event.startDay < first,
        continuesAfter: event.endDay > after,
      };
    })
    .sort(compare);
  const taken = [];
  const bars = items.map(({ event, from, span, continuesBefore, continuesAfter }) => {
    const free = (lane) => lane.every((other) => other.from >= from + span || other.from + other.span <= from);
    let lane = taken.findIndex(free);
    if (lane < 0) lane = taken.push([]) - 1;
    taken[lane].push({ from, span });
    return { event, from, span, lane, continuesBefore, continuesAfter };
  });
  return { bars, lanes: taken.length };
}

const byStart = (a, b) =>
  a.event.startDay.localeCompare(b.event.startDay) ||
  b.event.endDay.localeCompare(a.event.endDay) ||
  compareEvents(a.event, b.event);

const longestFirst = (a, b) => b.span - a.span || a.from - b.from || compareEvents(a.event, b.event);

/**
 * The bars of one week (seven day keys): every event over several days that
 * touches it, bars at once below each other. All days of the week keep the
 * room of `lanes` rows.
 */
export function monthBars(week, events) {
  return layBars(week, events.filter(isMultiDay), byStart);
}

/**
 * The all-day row of a grid of several days (issue #103): one bar for every
 * event over several days, and the events of one day in the same lanes, the
 * longest placed first. Listed day by day, from the top. Null without a bar,
 * and for one day: the row then stacks the events in its columns.
 */
export function allDayBars(days, events) {
  if (days.length < 2) return null;
  const first = days[0];
  const after = addDays(days[days.length - 1], 1);
  const shown = events.filter((e) => e.allDay && e.startDay < after && e.endDay > first);
  if (!shown.some(isMultiDay)) return null;
  const { bars, lanes } = layBars(days, shown, longestFirst);
  return { bars: bars.sort((a, b) => a.from - b.from || a.lane - b.lane), lanes };
}

/**
 * What a month day shows below its bars: lines of the events that start on
 * it (all-day ones of one day too), "+n" for the rest, and the daily
 * routine summed up once (null without one). Events over several days are
 * bars; events of the daily routine get no line.
 */
export function monthCell(events, day, ctx, max = MONTH_MAX_LINES) {
  const own = monthDayEvents(events, day).filter((e) => !isMultiDay(e));
  const routine = own.filter((e) => isRoutine(e, ctx));
  const { shown, more } = fitLines(
    own.filter((e) => !routine.includes(e)),
    max,
  );
  return { lines: shown, more, routine: routine.length ? routineSummary(routine, ctx) : null };
}

/**
 * The chosen day of a month: the one the user chose if the shown weeks have
 * it, else today if they have it, else the month's 1st. `chosen` tells
 * whether the user chose it; only then the panel shows that day.
 */
export function monthChoice(chosen, period, today) {
  const shown = (day) => Boolean(day) && period.firstDay <= day && day <= period.lastDay;
  if (shown(chosen)) return { day: chosen, chosen: true };
  if (shown(today)) return { day: today, chosen: false };
  return { day: period.month ? `${period.month}-01` : period.firstDay, chosen: false };
}

/** The events of a chosen day: all-day ones that cover it, timed ones that start on it. */
export function chosenDayGroup(events, day, today) {
  return { day, isToday: day === today, events: monthDayEvents(events, day) };
}

/**
 * Black or white, whichever contrasts more with a "#rrggbb" type color, by
 * the relative luminance of WCAG 2.1
 * (https://www.w3.org/TR/WCAG21/#dfn-relative-luminance). Null for anything
 * else; the card then uses the theme's colors.
 */
export function textColorOn(color) {
  const match = /^#([0-9a-f]{6})$/i.exec(color ?? '');
  if (!match) return null;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(match[1].slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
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

/**
 * The label of an hour on the axis, as a function of the hour 0 … 23. A 12
 * hour format stays as the locale writes it ("3 AM"); a 24 hour format gives
 * the two digits only, as some locales add a word ("03 Uhr" breaks in two
 * lines on the narrow axis).
 */
export function axisHourText(ctx) {
  const format = timeFormat({ ...ctx, timeZone: 'UTC' }, { hour: 'numeric' });
  const cycle = format.resolvedOptions().hourCycle;
  const twelve = cycle === 'h11' || cycle === 'h12';
  return (hour) => {
    const date = new Date(Date.UTC(2027, 0, 4, hour));
    if (twelve) return format.format(date);
    const part = format.formatToParts(date).find((p) => p.type === 'hour');
    return part ? part.value.padStart(2, '0') : format.format(date);
  };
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

/** The time shown for an event: all day, or its range (the actual one if any). */
export function eventTimeText(event, ctx) {
  return event.allDay ? t(ctx.lang, 'all_day') : formatRange(event.start, event.end, ctx);
}

/**
 * "planned 17:00 – 18:30" when the plan is 5 minutes or more away from the
 * times shown, else ''. A skipped event has no actual times to compare.
 */
export function plannedText(event, state, ctx) {
  if (event.allDay || state === 'skipped' || !planDiffers(event)) return '';
  const range = formatRange(event.plannedStart ?? event.start, event.plannedEnd ?? event.end, ctx);
  return t(ctx.lang, 'planned_range', { range });
}

/**
 * The one line of detail a list row has room for: the place, else the first
 * field with a value as "Label: value".
 */
export function rowDetail(event, fields) {
  const place = (event.location ?? '').trim();
  if (place) return place;
  const [first] = fields;
  if (!first) return '';
  return first.label ? `${first.label}: ${first.value}` : first.value;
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

// Planned is an outline, happened is filled (ADR-0009, amendment of
// 2026-12-31). Only these states have taken place.
const FILLED_STATES = new Set(['running', 'overrun', 'done']);

/**
 * Whether one event is drawn filled: it has started or been recorded, or
 * (foreign and untyped events, which nobody reports) it is over.
 */
export function isFilled(event, now, typeDef) {
  const state = progressState(event, now, typeDef);
  return state ? FILLED_STATES.has(state) : event.end <= now;
}

// States whose icon repeats what the round icon's outline or fill says.
const ROUND_ICON_STATES = new Set(['planned', 'running', 'done']);

/**
 * Whether a shown event is provisional: every member is a foreign event whose
 * calendar reports `tentative`. Of a merged event with one confirmed member
 * only that member's row says it. Our own calendars report no status.
 */
export function isProvisional(event, looks) {
  return membersOf(event).every((member) => member.tentative === true && looks?.[member.entity]?.typed !== true);
}

/** Everything one row shows, as plain data. */
export function eventView(event, ctx) {
  const members = membersOf(event);
  // Provisional is never drawn as happened, also once it is over.
  const provisional = isProvisional(event, ctx.looks);
  const memberInfo = members.map((member) => {
    const def = typeInfo(member, ctx.types).def;
    return { member, state: progressState(member, ctx.now, def), filled: isFilled(member, ctx.now, def) };
  });
  const active = memberInfo.filter((info) => info.state !== 'skipped');
  // Filled when every member that is not skipped is filled; struck through
  // only when all are skipped.
  const filled = !provisional && active.length > 0 && active.every((info) => info.filled);
  const type = typeInfo(event, ctx.types);
  let state = progressState(event, ctx.now, type.def);
  // A skipped lead does not make a block of others look skipped.
  if (state === 'skipped' && active.length) state = active[0].state;
  const reason = state === 'skipped' ? event.reason : null;
  let stateText = state ? t(ctx.lang, state) : '';
  if (state === 'skipped' && reason) {
    stateText = t(ctx.lang, 'skipped_reason', { reason });
  }
  // Not by shape alone: events without progress still say planned or happened.
  if (!stateText) stateText = provisional ? '' : t(ctx.lang, filled ? 'happened' : 'planned');
  const skippedAmong = active.length > 0 && active.length < memberInfo.length;
  const looks = members
    .map((member) => ctx.looks?.[member.entity])
    .filter((look, i, all) => look && all.indexOf(look) === i);
  const people = ctx.showCalendar
    ? looks.map((look) => {
        const person = {
          name: look.name,
          picture: look.picture,
          initial: look.initial,
          icon: look.icon,
          color: look.color,
        };
        // One skipped member of a merged event shows as a faded picture.
        if (skippedAmong && memberInfo.filter((i) => ctx.looks?.[i.member.entity] === look).every((i) => i.state === 'skipped')) {
          person.skipped = true;
        }
        return person;
      })
    : [];
  // Who it belongs to, for the label: the people, else the calendar's name.
  let who = '';
  if (ctx.showCalendar) {
    who = looks.length
      ? people.map((person) => person.name).join(', ')
      : ctx.hass?.states?.[event.entity]?.attributes?.friendly_name || event.entity;
  }
  let color = type.color;
  let bands = null;
  if (ctx.colorBy === 'calendar' && looks.length) {
    // A foreign calendar without a person adds its icon, but no band.
    const banded = looks.filter((look) => look.typed || look.person);
    bands = (banded.length ? banded : looks.slice(0, 1)).map((look) => look.color);
    color = bands[0];
  }
  return {
    time: eventTimeText(event, ctx),
    planned: plannedText(event, state, ctx),
    title: event.summary || type.name,
    typeName: type.name,
    icon: type.icon,
    color,
    bands,
    people,
    who,
    state,
    filled,
    provisional,
    provisionalText: provisional ? t(ctx.lang, 'provisional') : '',
    stateText,
    stateIcon: state ? PROGRESS_ICONS[state] : null,
    detail: rowDetail(event, fieldEntries(event, type.def, ctx.hass)),
    ended: event.end <= ctx.now,
    editable: Boolean(event.uid) && canControl(ctx.calendars, event.entity),
    // Every shown event opens: a read-only one shows its details without
    // actions (issue #65).
    openable: event.index != null,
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

/**
 * One row of the list (ADR-0009, amendment of 2026-12-31): the round icon of
 * the type in the event's color (bands with several people), title, time
 * with a differing plan beside it, place or first field, the state and the
 * pictures. `aria-label` names everything, also what a narrow card hides.
 */
export function renderEvent(doc, view, options = {}) {
  const row = el(doc, 'div', 'event');
  if (view.state) row.setAttribute('data-progress', view.state);
  if (view.openable) {
    row.setAttribute('data-index', String(view.index));
    row.setAttribute('role', 'button');
    row.setAttribute('tabindex', '0');
    row.setAttribute('aria-label', eventLabel(view));
  }

  const badge = el(doc, 'span', 'type-badge');
  // A filled badge without a color keeps the stylesheet's neutral one.
  if (view.color || view.bands?.length > 1 || !view.filled) paint(badge, view);
  else badge.setAttribute('data-fill', 'filled');
  if (view.typeName) badge.setAttribute('title', view.typeName);
  const icon = el(doc, 'ha-icon', 'type-icon');
  icon.setAttribute('icon', view.icon);
  badge.appendChild(icon);
  row.appendChild(badge);

  const main = el(doc, 'div', 'main');
  main.appendChild(el(doc, 'div', 'title', view.title));
  const sub = el(doc, 'div', 'sub');
  sub.appendChild(el(doc, 'span', 'time', view.time));
  if (view.planned) sub.appendChild(el(doc, 'span', 'planned-time', view.planned));
  if (view.detail) sub.appendChild(el(doc, 'span', 'detail', view.detail));
  main.appendChild(sub);
  row.appendChild(main);

  if (view.state) {
    const state = el(doc, 'span', 'state');
    // `plainState` (the chosen day): the round icon already shows planned or
    // happened, so the icon goes and the title keeps the room (issue #98).
    if (!(options.plainState && ROUND_ICON_STATES.has(view.state))) {
      const stateIcon = el(doc, 'ha-icon', 'state-icon');
      stateIcon.setAttribute('icon', view.stateIcon);
      state.appendChild(stateIcon);
    }
    state.appendChild(el(doc, 'span', 'state-text', view.stateText));
    row.appendChild(state);
  }
  if (view.provisional) row.appendChild(el(doc, 'span', 'chip-skipped tag-provisional', view.provisionalText));
  if (view.people?.length) row.appendChild(renderPeople(doc, view.people));
  return row;
}

// --- Daily routine (ADR-0007 and ADR-0009, amendments of 2026-12-31) -------

/** At most this many type icons stand in the row of the daily routine. */
export const ROUTINE_ICONS_MAX = 4;

/**
 * True for an event of our calendars whose type has `daily_routine`. A
 * merged event counts by its lead, the first typed member.
 */
export function isRoutine(event, ctx) {
  if (!event.type || !typedIn(ctx, event)) return false;
  return ctx.types?.[event.type]?.daily_routine === true;
}

/**
 * The row of a day's daily routine: its types by their first start, each
 * with that start, and the number of events (a merged event counts once).
 */
export function routineSummary(events, ctx) {
  const sorted = [...events].sort(compareEvents);
  const time = timeFormat(ctx, { hour: '2-digit', minute: '2-digit' });
  const firsts = [];
  for (const event of sorted) {
    if (firsts.some((first) => first.type === event.type)) continue;
    const type = typeInfo(event, ctx.types);
    firsts.push({
      type: event.type,
      name: type.name,
      icon: type.icon,
      start: event.allDay ? t(ctx.lang, 'all_day') : time.format(event.start),
    });
  }
  return {
    events: sorted,
    count: sorted.length,
    icons: firsts.slice(0, ROUTINE_ICONS_MAX).map((first) => first.icon),
    firsts,
    text: firsts.map((first) => `${first.name} ${first.start}`).join(' · '),
  };
}

/**
 * The rows of one day: the daily routine as one row at the top when the day
 * has two events of it or more, then every other event in its order. A
 * single such event stands as a normal row in its place.
 */
export function dayRows(events, ctx) {
  const routine = events.filter((event) => isRoutine(event, ctx));
  if (routine.length < 2) return events.map((event) => ({ event }));
  return [
    { routine: routineSummary(routine, ctx) },
    ...events.filter((event) => !routine.includes(event)).map((event) => ({ event })),
  ];
}

/** The button of a day's daily routine; `aria-expanded` tells if it is open. */
export function renderRoutine(doc, day, summary, open, ctx) {
  const button = el(doc, 'button', 'event routine');
  button.setAttribute('type', 'button');
  button.setAttribute('data-routine', day);
  button.setAttribute('aria-expanded', String(open));
  const icons = el(doc, 'span', 'routine-icons');
  for (const name of summary.icons) {
    const icon = el(doc, 'ha-icon', 'routine-icon');
    icon.setAttribute('icon', name);
    icons.appendChild(icon);
  }
  button.appendChild(icons);
  const main = el(doc, 'span', 'main');
  const title = el(doc, 'span', 'title', t(ctx.lang, 'daily_routine'));
  // Only the calendar page asks for it, and only today's line has it.
  if (ctx.quips && day === ctx.today) title.appendChild(el(doc, 'span', 'quip', `\u00b7 ${t(ctx.lang, 'routine_quip')}`));
  main.appendChild(title);
  main.appendChild(el(doc, 'span', 'sub', summary.text));
  button.appendChild(main);
  button.appendChild(el(doc, 'span', 'routine-count', t(ctx.lang, 'routine_count', { count: summary.count })));
  const chevron = el(doc, 'ha-icon', 'routine-chevron');
  chevron.setAttribute('icon', open ? 'mdi:chevron-up' : 'mdi:chevron-down');
  button.appendChild(chevron);
  return button;
}

/**
 * The rows of one day, for the list and for a single chosen day. `open` is
 * the set of days whose daily routine is open. The first row of today that
 * is not over carries `data-now`; `marked` tells whether there was one.
 */
export function renderDayRows(doc, group, ctx, open = new Set()) {
  const nodes = [];
  let marked = false;
  const markNow = (node, events) => {
    if (group.isToday && !marked && events.some((event) => event.end > ctx.now)) {
      node.setAttribute('data-now', '');
      marked = true;
    }
  };
  for (const row of dayRows(group.events, ctx)) {
    if (row.event) {
      const node = renderEvent(doc, eventView(row.event, ctx));
      markNow(node, [row.event]);
      nodes.push(node);
      continue;
    }
    const isOpen = open.has(group.day);
    const button = renderRoutine(doc, group.day, row.routine, isOpen, ctx);
    nodes.push(button);
    if (!isOpen) {
      markNow(button, row.routine.events);
      continue;
    }
    const items = el(doc, 'div', 'routine-items');
    items.setAttribute('role', 'group');
    items.setAttribute('aria-label', t(ctx.lang, 'daily_routine'));
    for (const event of row.routine.events) {
      const node = renderEvent(doc, eventView(event, ctx));
      markNow(node, [event]);
      items.appendChild(node);
    }
    nodes.push(items);
  }
  return { nodes, marked };
}

/**
 * The pictures of the people of an event: the person's picture, else the
 * first letter of the name, else the calendar's icon. Each names its person
 * in `title`; the event's own label names them all.
 */
export function renderPeople(doc, people, more = 0) {
  const box = el(doc, 'span', 'people');
  for (const person of people) {
    const node = avatar(doc, person);
    node.setAttribute('title', person.name);
    if (person.skipped) node.setAttribute('data-skipped', '');
    box.appendChild(node);
  }
  if (more) box.appendChild(el(doc, 'span', 'avatar avatar-more', `+${more}`));
  return box;
}

/** One picture: the person's, else the first letter, else the calendar's icon. */
function avatar(doc, person) {
  let node;
  if (person.picture) {
    node = el(doc, 'img', 'avatar');
    node.setAttribute('src', person.picture);
    node.setAttribute('alt', '');
  } else if (person.initial) {
    node = el(doc, 'span', 'avatar initial', person.initial);
  } else {
    node = el(doc, 'ha-icon', 'avatar calendar-icon');
    node.setAttribute('icon', person.icon);
    // Without a person the calendar is a filled circle in its color (issue #98).
    if (person.color) {
      node.style.backgroundColor = person.color;
      node.style.color = textColorOn(person.color) || '#ffffff';
    }
  }
  // The ring in the calendar's color; the panel's own rule makes it thicker.
  if (person.color) node.style.setProperty?.('--calendar-color', person.color);
  return node;
}

/**
 * Diagonal bands, one per color, as a CSS background; a single color stays
 * a plain color.
 */
export function bandBackground(colors, angle = 135) {
  if (!colors?.length) return null;
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  const stops = colors.map((color, i) => `${color} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`);
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}

/**
 * The text color on bands: black or white if it suits every band, else white
 * with a dark halo (`halo`), which stays readable on any of them.
 */
export function bandText(colors) {
  const texts = new Set((colors ?? []).map((color) => textColorOn(color)));
  if (texts.size === 1) {
    const [text] = texts;
    return { color: text, halo: false };
  }
  return { color: '#ffffff', halo: true };
}

/**
 * The day sections. The row closest to now carries `data-now`; `open` is the
 * set of days whose daily routine is open.
 */
export function renderDays(doc, groups, ctx, open = new Set()) {
  const sections = [];
  for (const group of groups) {
    const section = el(doc, 'section', group.isToday ? 'day today' : 'day');
    const header = el(doc, 'div', 'day-title', dayTitle(group.day, group.isToday, ctx));
    section.appendChild(header);
    const { nodes, marked } = renderDayRows(doc, group, ctx, open);
    for (const node of nodes) section.appendChild(node);
    if (!group.events.length) section.appendChild(el(doc, 'div', 'empty', t(ctx.lang, 'nothing')));
    if (group.isToday && !marked) header.setAttribute('data-now', '');
    sections.push(section);
  }
  return sections;
}

/**
 * The full text of an event for `title` and `aria-label`: time, plan, title,
 * type, place or field, progress and people.
 */
export function eventLabel(view) {
  const type = view.typeName && view.typeName !== view.title ? view.typeName : '';
  const people = view.who ?? (view.people ?? []).map((person) => person.name).join(', ');
  return [view.time, view.planned, view.title, type, view.detail, view.stateText, view.provisionalText, people]
    .filter(Boolean)
    .join(' · ');
}

// Progress is shown by an icon, not by color alone; planned and done need none.
const BLOCK_STATE_ICONS = new Set(['running', 'overrun', 'not_recorded', 'skipped']);

function markEvent(node, view) {
  if (view.state) node.setAttribute('data-progress', view.state);
  const label = eventLabel(view);
  node.setAttribute('title', label);
  node.setAttribute('aria-label', label);
  if (view.openable) {
    node.setAttribute('data-index', String(view.index));
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
  } else {
    node.setAttribute('role', 'img');
  }
}

/**
 * The people of a block, chip or bar `width` px wide (null: unknown, all of
 * them), whose icons take `icons` px beside the title.
 */
function peopleThatFit(view, width, icons, size = PICTURE_PX) {
  const count = view.people?.length ?? 0;
  if (width == null) return { pictures: count, more: 0 };
  return picturesBesideTitle(width - BLOCK_SIDES_PX - icons, view.title, count, size);
}

const stateIconPx = (view) => (view.state && BLOCK_STATE_ICONS.has(view.state) ? BLOCK_ICON_PX : 0);

/** A block or chip in the type's color, with icon and title; `fit` is peopleThatFit's answer. */
export function renderBlock(doc, view, className = 'block', fit = null) {
  const node = el(doc, 'div', className);
  markEvent(node, view);
  paint(node, view);
  if (view.state && BLOCK_STATE_ICONS.has(view.state)) {
    const state = el(doc, 'ha-icon', 'block-state');
    state.setAttribute('icon', view.stateIcon);
    node.appendChild(state);
  }
  const icon = el(doc, 'ha-icon', 'block-icon');
  icon.setAttribute('icon', view.icon);
  node.appendChild(icon);
  node.appendChild(el(doc, 'span', 'block-title', view.title));
  if (view.people?.length) {
    node.setAttribute('data-people', '');
    const people = fit ? view.people.slice(0, fit.pictures) : view.people;
    const more = fit?.more ?? 0;
    if (people.length || more) node.appendChild(renderPeople(doc, people, more));
  }
  return node;
}

/**
 * A block of a scrolling grid (issue #95): title (one or two lines), the
 * time below it or behind it, and stacked pictures at the lower right that
 * never cover text; `content` is blockContent's answer. The label names
 * everybody, also those whose picture is left out.
 */
export function renderGridBlock(doc, view, content, times) {
  const node = el(doc, 'div', 'block');
  markEvent(node, view);
  paint(node, view);
  node.setAttribute('data-lines', String(content.lines));
  if (content.symbol) {
    // Only the symbol and a picture; the label still names title, time and people.
    node.setAttribute('data-symbol', '');
    if (content.symbolPx) {
      const symbol = el(doc, 'ha-icon', 'block-icon block-symbol');
      symbol.setAttribute('icon', view.icon);
      if (content.symbolPx < BLOCK_SYMBOL_PX) symbol.style.setProperty?.('--mdc-icon-size', `${content.symbolPx}px`);
      if (content.symbolPx < BLOCK_SYMBOL_PX) {
        symbol.style.width = `${content.symbolPx}px`;
        symbol.style.height = `${content.symbolPx}px`;
      }
      node.appendChild(symbol);
    }
    const first = (view.people ?? []).slice(0, content.pictures);
    if (first.length || content.more) {
      node.setAttribute('data-people', '');
      node.appendChild(renderPeople(doc, first, content.more));
    }
    return node;
  }
  const head = el(doc, 'div', 'block-head');
  if (view.state && BLOCK_STATE_ICONS.has(view.state)) {
    const state = el(doc, 'ha-icon', 'block-state');
    state.setAttribute('icon', view.stateIcon);
    head.appendChild(state);
  }
  const icon = el(doc, 'ha-icon', 'block-icon');
  icon.setAttribute('icon', view.icon);
  head.appendChild(icon);
  const title = el(doc, 'span', 'block-title', view.title);
  if (content.titleLines === 2) title.setAttribute('data-two-lines', '');
  head.appendChild(title);
  node.appendChild(head);
  let last = head;
  if (content.time) {
    const text = content.time === 'range' ? `${times.start} – ${times.end}` : times.start;
    const time = el(doc, 'span', 'block-time', text);
    if (content.inline) head.appendChild(time);
    else {
      node.appendChild(time);
      last = time;
    }
  }
  const people = (view.people ?? []).slice(0, content.pictures);
  const circles = people.length + (content.more ? 1 : 0);
  if (circles) {
    node.setAttribute('data-people', '');
    node.appendChild(renderPeople(doc, people, content.more));
    // The line the pictures stand in ends before them.
    if (content.sharePictures) last.style.paddingRight = `${picturesWidth(circles) + 2}px`;
  }
  return node;
}

// The bands of a bar lie on top of each other: side by side, each person
// would seem to have only some of its days.
const BAR_BAND_ANGLE = 180;
// What an arrow of a bar takes with its gap.
const BAR_ARROW_PX = 12;

/** The first to the last day of an all-day event, in words. */
function dayRangeText(event, ctx) {
  const format = dayFormat(ctx, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${format.format(utcDate(event.startDay))} – ${format.format(utcDate(addDays(event.endDay, -1)))}`;
}

/**
 * An all-day event over several days as one bar across its days: the pictures,
 * then the title; an arrow on a side where it goes on outside the days shown.
 * Its label names the whole range of dates.
 */
function renderBar(doc, view, bar, ctx, columnPx) {
  const node = el(doc, 'div', 'chip allday-bar');
  markEvent(node, view);
  paint(node, view, BAR_BAND_ANGLE);
  const label = `${dayRangeText(bar.event, ctx)} · ${eventLabel(view)}`;
  node.setAttribute('title', label);
  node.setAttribute('aria-label', label);
  const arrow = (side, icon) => {
    node.setAttribute(`data-continues-${side}`, '');
    const mark = el(doc, 'ha-icon', 'bar-arrow');
    mark.setAttribute('icon', icon);
    node.appendChild(mark);
  };
  if (bar.continuesBefore) arrow('before', 'mdi:chevron-left');
  if (view.state && BLOCK_STATE_ICONS.has(view.state)) {
    const state = el(doc, 'ha-icon', 'block-state');
    state.setAttribute('icon', view.stateIcon);
    node.appendChild(state);
  }
  if (view.people?.length) {
    const arrows = (bar.continuesBefore ? 1 : 0) + (bar.continuesAfter ? 1 : 0);
    const width = columnPx == null ? null : columnPx * bar.span;
    const fit = peopleThatFit(view, width, arrows * BAR_ARROW_PX + stateIconPx(view));
    if (fit.pictures || fit.more) node.appendChild(renderPeople(doc, view.people.slice(0, fit.pictures), fit.more));
  } else {
    const icon = el(doc, 'ha-icon', 'block-icon');
    icon.setAttribute('icon', view.icon);
    node.appendChild(icon);
  }
  node.appendChild(el(doc, 'span', 'block-title', view.title));
  if (bar.continuesAfter) arrow('after', 'mdi:chevron-right');
  return node;
}

const percent = (minutes) => `${(minutes / DAY_MINUTES) * 100}%`;

function dayHead(doc, day, ctx, period) {
  const head = el(doc, 'div', day === ctx.today ? 'col-head today' : 'col-head');
  const date = utcDate(day);
  head.appendChild(el(doc, 'span', 'weekday', dayFormat(ctx, { weekday: 'short' }).format(date)));
  head.appendChild(el(doc, 'span', 'date', dayFormat(ctx, { day: 'numeric' }).format(date)));
  head.setAttribute('aria-label', dayTitle(day, day === ctx.today, ctx));
  if ((period.view === 'week' || period.view === 'days') && ctx.views?.includes('day')) {
    head.setAttribute('data-day', day);
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
  }
  return head;
}

/**
 * Week and day: an hour axis 0 … 24 and a column per day, all-day events
 * in a row above. `ctx` carries `today`, `now`, `timeZone` and what
 * eventView needs.
 */
export function renderTimeGrid(doc, period, events, ctx) {
  const columns = `var(--axis-width) repeat(${period.days.length}, minmax(0, 1fr))`;
  const grid = el(doc, 'div', 'grid');
  const head = el(doc, 'div', 'grid-row grid-head');
  head.style.gridTemplateColumns = columns;
  head.appendChild(el(doc, 'div', 'axis-head'));
  for (const day of period.days) head.appendChild(dayHead(doc, day, ctx, period));
  grid.appendChild(head);
  // The width of a day's column, for what fits into blocks, chips and bars.
  const dayPx = ctx.grid ? columnWidth(ctx.grid, period.days.length) : null;
  const chip = (event) => {
    const view = eventView(event, ctx);
    return renderBlock(doc, view, 'chip', peopleThatFit(view, dayPx, BLOCK_ICON_PX + stateIconPx(view)));
  };

  const allDay = period.days.map((day) => allDayOn(events, day));
  if (allDay.some((list) => list.length)) {
    const laid = allDayBars(period.days, events);
    const row = el(doc, 'div', 'grid-row grid-allday');
    row.style.gridTemplateColumns = columns;
    const label = el(doc, 'ha-icon', 'axis-head allday-icon');
    label.setAttribute('icon', 'mdi:calendar-blank');
    label.setAttribute('title', t(ctx.lang, 'all_day'));
    row.appendChild(label);
    if (!laid) {
      for (const list of allDay) {
        const cell = el(doc, 'div', 'allday-cell');
        for (const event of list) cell.appendChild(chip(event));
        row.appendChild(cell);
      }
    } else {
      // The cells only draw the lines between the days; the events lie across them.
      row.className += ' lanes';
      const rows = `1 / span ${laid.lanes}`;
      label.style.gridRow = rows;
      label.style.gridColumn = '1';
      period.days.forEach((day, i) => {
        const cell = el(doc, 'div', 'allday-cell');
        cell.style.gridRow = rows;
        cell.style.gridColumn = `${i + 2}`;
        row.appendChild(cell);
      });
      for (const bar of laid.bars) {
        const node = isMultiDay(bar.event)
          ? renderBar(doc, eventView(bar.event, ctx), bar, ctx, dayPx)
          : chip(bar.event);
        node.style.gridRow = `${bar.lane + 1}`;
        node.style.gridColumn = `${bar.from + 2} / span ${bar.span}`;
        row.appendChild(node);
      }
    }
    grid.appendChild(row);
  }

  // With a panel the grid is higher and scrolls below the heads (issue #95);
  // without one it is the 480 px day as before.
  const scale = ctx.grid?.scroll ? ctx.grid : null;
  const body = el(doc, 'div', 'grid-row grid-body');
  body.style.gridTemplateColumns = columns;
  const axis = el(doc, 'div', 'axis');
  // The axis is wall-clock time: any day formatted in UTC gives its labels.
  const hourText = axisHourText(ctx);
  const every = scale ? GRID_LABEL_HOURS.scroll : GRID_LABEL_HOURS.fixed;
  for (let hour = every; hour < 24; hour += every) {
    const label = el(doc, 'span', 'hour', hourText(hour));
    label.style.top = percent(hour * 60);
    axis.appendChild(label);
  }
  body.appendChild(axis);
  const minMinutes = blockMinMinutes(scale);
  const clock = scale ? timeFormat(ctx, { hour: '2-digit', minute: '2-digit' }) : null;
  const compact = (view, item) => {
    const width = dayPx == null ? null : dayPx / item.columns;
    const icons = BLOCK_ICON_PX + stateIconPx(view);
    const block = renderBlock(doc, view, 'block', peopleThatFit(view, width, icons, COMPACT_PICTURE_PX));
    block.setAttribute('data-compact', '');
    return block;
  };
  for (const day of period.days) {
    const column = el(doc, 'div', day === ctx.today ? 'col today' : 'col');
    column.setAttribute('data-date', day);
    for (const item of layoutDay(events, day, ctx.timeZone, minMinutes)) {
      const view = eventView(item.event, ctx);
      let block;
      if (scale) {
        const times = { start: clock.format(item.event.start), end: clock.format(item.event.end) };
        const content = blockContent({
          height: ((item.bottom - item.top) / 60) * scale.hourPx,
          width: dayPx == null ? null : dayPx / item.columns,
          title: view.title,
          ...times,
          people: view.people?.length ?? 0,
          symbol: Boolean(view.icon),
        });
        block = content.lines < 1 ? compact(view, item) : renderGridBlock(doc, view, content, times);
      } else if (item.bottom - item.top < BLOCK_LABEL_MINUTES) {
        block = compact(view, item);
      } else {
        const width = dayPx == null ? null : dayPx / item.columns;
        // In the 480 px day a higher block has a row of its own for the pictures, below the title.
        const height = ((item.bottom - item.top) / 60) * GRID_HOUR_PX.off;
        const ownRow = width != null && height >= BLOCK_EDGE_PX + BLOCK_LINE_PX + PICTURE_PX;
        const fit = ownRow
          ? fitPictures(width - BLOCK_SIDES_PX, view.people?.length ?? 0)
          : peopleThatFit(view, width, BLOCK_ICON_PX + stateIconPx(view));
        block = renderBlock(doc, view, 'block', fit);
      }
      if (item.continuesBefore) block.setAttribute('data-continues-before', '');
      if (item.continuesAfter) block.setAttribute('data-continues-after', '');
      block.style.top = percent(item.top);
      block.style.height = percent(item.bottom - item.top);
      block.style.left = `${(item.column / item.columns) * 100}%`;
      block.style.width = `calc(${100 / item.columns}% - 2px)`;
      column.appendChild(block);
    }
    const now = nowMinutes(ctx.now, day, ctx.timeZone);
    if (now != null) {
      const line = el(doc, 'div', 'now-line');
      line.style.top = percent(now);
      column.appendChild(line);
    }
    body.appendChild(column);
  }
  if (!scale) {
    grid.appendChild(body);
    return grid;
  }
  grid.className = 'grid scroll';
  body.style.height = `${24 * scale.hourPx}px`;
  const scroller = el(doc, 'div', 'grid-scroll');
  if (scale.visiblePx != null) scroller.style.maxHeight = `${scale.visiblePx}px`;
  scroller.appendChild(body);
  grid.appendChild(scroller);
  return grid;
}

/** The scrollTop of a scrolling grid that shows `minutes` at its top. */
export function gridScrollTop(minutes, scale) {
  return (minutes / 60) * scale.hourPx;
}

/** The scrollTop a scrolling grid opens with: 06:00 and room for its label. */
export function gridStartTop(scale) {
  return Math.max(0, gridScrollTop(GRID_START_MINUTES, scale) - GRID_START_LEAD_PX);
}

/** The minute at the top of a scrolling grid scrolled `scrollTop` px. */
export function gridScrollMinutes(scrollTop, scale) {
  return Math.min(Math.max((scrollTop / scale.hourPx) * 60, 0), DAY_MINUTES);
}

const OUTLINE_TINT = '14%';

const solidLayer = (color) => `linear-gradient(${color}, ${color})`;

/**
 * An outline: a border in the event's color (bands with several people)
 * around a tint of it on the card's background. CSS gives the border and the
 * clipping (`[data-fill="outline"]`); here are the two background layers.
 */
export function outlineBackground(colors, angle) {
  const layer = (list) => (list.length > 1 ? bandBackground(list, angle) : solidLayer(list[0]));
  return `${outlineTint(colors, angle)}, ${layer(colors)}`;
}

/** The tint layer of an outline alone: the surface inside the border. */
export function outlineTint(colors, angle) {
  const tints = colors.map((color) => `color-mix(in srgb, ${color} ${OUTLINE_TINT}, var(--card-background-color, #fff))`);
  return tints.length > 1 ? bandBackground(tints, angle) : solidLayer(tints[0]);
}

/**
 * The event's color on a node (ADR-0009 amendment): filled once it has
 * happened, else an outline with the theme's text color. `data-fill` names
 * which, for the stylesheet and for tests.
 */
function paint(node, view, angle) {
  const bands = view.bands?.length > 1 ? view.bands : null;
  const color = view.color || 'var(--primary-color)';
  node.setAttribute('data-fill', view.filled ? 'filled' : 'outline');
  if (view.provisional) {
    // Dotted, so the border itself carries the color: a transparent dotted
    // border over a solid layer would look solid. Only the tint is a background.
    node.setAttribute('data-provisional', '');
    node.style.backgroundImage = outlineTint(bands ?? [color], angle);
    node.style.borderStyle = 'dotted';
    node.style.borderColor = (bands ?? [color])[0];
    return;
  }
  if (!view.filled) {
    node.style.backgroundImage = outlineBackground(bands ?? [color], angle);
    return;
  }
  node.style.backgroundColor = color;
  node.style.color = textColorOn(view.color) || 'var(--text-primary-color, #fff)';
  if (bands) {
    node.style.backgroundImage = bandBackground(bands, angle);
    const text = bandText(bands);
    node.style.color = text.color;
    if (text.halo) node.setAttribute('data-halo', '');
  }
}

/** A line of a month day: time and title on the event's color. */
function monthLine(doc, event, ctx, time) {
  const view = eventView(event, ctx);
  const line = el(doc, 'div', 'month-event');
  markEvent(line, view);
  paint(line, view);
  if (!event.allDay) line.appendChild(el(doc, 'span', 'line-time', time.format(event.start)));
  line.appendChild(el(doc, 'span', 'line-title', view.title));
  return line;
}

/** A bar over several days: icon and title on the event's color. */
function monthSpan(doc, bar, ctx) {
  const view = eventView(bar.event, ctx);
  const node = el(doc, 'div', 'month-span');
  markEvent(node, view);
  paint(node, view);
  node.style.left = `${(bar.from / 7) * 100}%`;
  node.style.width = `calc(${(bar.span / 7) * 100}% - 2px)`;
  node.style.top = `calc(var(--number-height) + 3px + ${bar.lane} * (var(--bar-height) + 1px))`;
  if (bar.continuesBefore) node.setAttribute('data-continues-before', '');
  if (bar.continuesAfter) node.setAttribute('data-continues-after', '');
  const icon = el(doc, 'ha-icon', 'block-icon');
  icon.setAttribute('icon', view.icon);
  node.appendChild(icon);
  node.appendChild(el(doc, 'span', 'block-title', view.title));
  return node;
}

/** The daily routine of a month day: up to three small icons and "Daily routine". */
function monthRoutine(doc, summary, ctx) {
  const node = el(doc, 'div', 'month-routine');
  node.setAttribute('title', summary.text);
  for (const first of summary.firsts.slice(0, MONTH_ROUTINE_ICONS)) {
    const icon = el(doc, 'ha-icon', 'routine-icon');
    icon.setAttribute('icon', first.icon);
    node.appendChild(icon);
  }
  node.appendChild(el(doc, 'span', 'routine-text', t(ctx.lang, 'daily_routine')));
  return node;
}

/**
 * Month (issue #77): weeks as rows; per week the events over several days as
 * bars above the lines, per day lines with time and title, "+n more" and the
 * daily routine. A tap on a day chooses it (`ctx.chosen`, ring and
 * `aria-pressed`); the card then shows that day in the panel or below.
 */
export function renderMonth(doc, period, events, ctx) {
  const month = el(doc, 'div', 'month');
  const head = el(doc, 'div', 'month-row month-head');
  const weekday = dayFormat(ctx, { weekday: 'short' });
  for (const day of period.days.slice(0, 7)) head.appendChild(el(doc, 'div', 'month-weekday', weekday.format(utcDate(day))));
  month.appendChild(head);
  const time = timeFormat(ctx, { hour: '2-digit', minute: '2-digit' });
  const number = dayFormat(ctx, { day: 'numeric' });
  for (const week of monthWeeks(period, ctx.today)) {
    const { bars, lanes } = monthBars(
      week.map((cell) => cell.day),
      events,
    );
    const box = el(doc, 'div', 'month-week');
    const row = el(doc, 'div', 'month-row');
    for (const cell of week) {
      const chosen = cell.day === ctx.chosen;
      let className = 'month-day';
      if (!cell.inMonth) className += ' other';
      if (cell.isToday) className += ' today';
      if (chosen) className += ' chosen';
      const node = el(doc, 'div', className);
      // The whole day is the place to tap; its number is the button for the keyboard.
      node.setAttribute('data-choose', cell.day);
      const button = el(doc, 'div', 'day-number', number.format(utcDate(cell.day)));
      button.setAttribute('data-choose', cell.day);
      button.setAttribute('role', 'button');
      button.setAttribute('tabindex', '0');
      button.setAttribute('aria-pressed', String(chosen));
      button.setAttribute('aria-label', dayTitle(cell.day, cell.isToday, ctx));
      if (cell.isToday) button.setAttribute('aria-current', 'date');
      node.appendChild(button);
      if (lanes) {
        // Every day of the week keeps the room of all its bars.
        const space = el(doc, 'div', 'bar-space');
        space.style.height = `calc(${lanes} * (var(--bar-height) + 1px) - 1px)`;
        node.appendChild(space);
      }
      const { lines, more, routine } = monthCell(events, cell.day, ctx);
      for (const event of lines) node.appendChild(monthLine(doc, event, ctx, time));
      if (more) {
        const rest = el(doc, 'div', 'more');
        rest.setAttribute('title', t(ctx.lang, 'more_events', { count: more }));
        rest.appendChild(el(doc, 'span', 'more-long', `+${t(ctx.lang, 'more_events', { count: more })}`));
        rest.appendChild(el(doc, 'span', 'more-short', `+${more}`));
        node.appendChild(rest);
      }
      if (routine) node.appendChild(monthRoutine(doc, routine, ctx));
      row.appendChild(node);
    }
    box.appendChild(row);
    for (const bar of bars) box.appendChild(monthSpan(doc, bar, ctx));
    month.appendChild(box);
  }
  return month;
}

/**
 * The chosen day below the month (narrow card or `panel: off`): its heading,
 * which opens the day view if `views` has it, and the rows of the list.
 */
export function renderChosenDay(doc, group, ctx, open = new Set()) {
  const [section] = renderDays(doc, [group], ctx, open);
  section.className += ' chosen-day';
  const header = section.children[0];
  if (ctx.views?.includes('day')) {
    header.setAttribute('data-day', group.day);
    header.setAttribute('role', 'button');
    header.setAttribute('tabindex', '0');
    header.setAttribute('aria-label', t(ctx.lang, 'show_day', { day: header.textContent }));
  }
  return section;
}

export const DAY_PANEL_BACK = 'day-back';

/**
 * The chosen day in the panel beside the calendar: back (to today), the
 * heading, which opens the day view if `views` has it, every event of the
 * day as a row (those of the daily routine too) and "Add event" for it.
 * `model`: `group` (of chosenDayGroup), `canAdd`.
 */
export function renderDayPanel(doc, model, ctx) {
  const { group } = model;
  const panel = el(doc, 'div', 'panel wide day-panel');
  const head = el(doc, 'div', 'day-panel-head');
  const back = el(doc, 'button', 'details-back');
  back.setAttribute('type', 'button');
  back.setAttribute('data-panel', 'back');
  back.setAttribute('data-focus', DAY_PANEL_BACK);
  back.setAttribute('aria-label', t(ctx.lang, 'back'));
  back.setAttribute('title', t(ctx.lang, 'back'));
  const arrow = el(doc, 'ha-icon');
  arrow.setAttribute('icon', 'mdi:arrow-left');
  back.appendChild(arrow);
  head.appendChild(back);
  const title = dayTitle(group.day, group.isToday, ctx);
  if (ctx.views?.includes('day')) {
    const open = el(doc, 'button', 'day-panel-title', title);
    open.setAttribute('type', 'button');
    open.setAttribute('data-day', group.day);
    open.setAttribute('data-focus', 'day-title');
    open.setAttribute('aria-label', t(ctx.lang, 'show_day', { day: title }));
    head.appendChild(open);
  } else {
    head.appendChild(el(doc, 'div', 'day-panel-title', title));
  }
  panel.appendChild(head);
  const list = el(doc, 'div', 'day-panel-events');
  for (const event of group.events) {
    const row = renderEvent(doc, eventView(event, ctx), { plainState: true });
    if (event.index != null) row.setAttribute('data-focus', `event:${event.index}`);
    list.appendChild(row);
  }
  if (!group.events.length) list.appendChild(el(doc, 'div', 'empty', t(ctx.lang, 'nothing')));
  panel.appendChild(list);
  if (model.canAdd) {
    const add = el(doc, 'ha-button', 'panel-add', t(ctx.lang, 'add_event'));
    add.setAttribute('data-action', 'add');
    add.setAttribute('data-focus', 'add');
    panel.appendChild(add);
  }
  return panel;
}

// --- Panel ---------------------------------------------------------------
// ADR-0009: today, the next event, a small month, the calendars to switch on
// and off, and "Add event". Beside the calendar in a wide card, a row above
// it that opens in a narrow one. The width of the card decides.

export const PANEL = Object.freeze(['auto', 'off']);
/** The card's looks (ADR-0009); the class on the card is `look-<look>`. */
export const LOOK = Object.freeze(['home-assistant', 'bubble']);
// From this card width the panel stands beside the calendar (ADR-0009), in a
// column this wide.
export const PANEL_WIDE_PX = 900;
export const PANEL_WIDTH_PX = 270;
// A wide card becomes narrow only this far below the limit, so that a
// scrollbar coming and going near 900 px does not make the layout flicker.
export const PANEL_HYSTERESIS_PX = 24;
// How far ahead "next event" looks, past the shown period (issue #64).
export const NEXT_DAYS = 7;

const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * `off`, `wide` or `narrow` for a card `width` px wide. `previous` is the
 * layout so far: a wide card stays wide down to PANEL_HYSTERESIS_PX below the
 * limit. A card that has no width yet (not laid out) keeps what it had.
 */
export function panelLayout(panel, width, previous = null) {
  if (panel === 'off') return 'off';
  const known = previous === 'wide' || previous === 'narrow' ? previous : null;
  if (!Number.isFinite(width) || width <= 0) return known ?? 'narrow';
  const limit = known === 'wide' ? PANEL_WIDE_PX - PANEL_HYSTERESIS_PX : PANEL_WIDE_PX;
  return width >= limit ? 'wide' : 'narrow';
}

/**
 * The small month of the shown period: the month of its anchor in whole
 * weeks, each day knowing whether it is in the month, today, and shown.
 */
export function miniMonth(period, today, first = 1) {
  const month = viewPeriod('month', period.anchor, { firstWeekday: first });
  return monthWeeks(month, today).map((week) =>
    week.map((cell) => ({ ...cell, inPeriod: period.firstDay <= cell.day && cell.day <= period.lastDay })),
  );
}

/** The events of the calendars that are switched on. */
export function hideCalendars(events, hidden) {
  if (!hidden?.size) return events;
  return events.filter((event) => !hidden.has(event.entity));
}

/** The calendars of the panel in the order of `entities`, each `shown` or not. */
export function panelCalendars(looks, hidden = new Set()) {
  return Object.values(looks ?? {})
    .sort((a, b) => a.order - b.order)
    .map(({ entity, name, picture, initial, icon, color }) => ({
      entity,
      name,
      picture,
      initial,
      icon,
      color,
      shown: !hidden.has(entity),
    }));
}

// Of two events under way at once, one that was reported goes first.
function nextBefore(a, b, now) {
  if (a.start <= now && b.start <= now) {
    const reported = (event) => event.progress === 'running';
    if (reported(a) !== reported(b)) return reported(a);
  }
  return compareEvents(a, b) < 0;
}

/**
 * The event running now or starting next within `days` days, or null. All-day
 * events, skipped and done ones do not count. `running` tells which of the two.
 */
export function nextEvent(events, now, days = NEXT_DAYS) {
  const until = now.getTime() + days * DAY_MS;
  let best = null;
  for (const event of events) {
    if (event.allDay || event.progress === 'skipped' || event.progress === 'done') continue;
    if (event.end <= now || event.start.getTime() >= until) continue;
    if (!best || nextBefore(event, best, now)) best = event;
  }
  return best && { event: best, running: best.start <= now };
}

/** "1 h 15 min", rounded up to whole minutes, at least one. */
export function durationText(ms, lang) {
  const total = Math.max(1, Math.ceil(ms / MINUTE_MS));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return t(lang, 'duration_minutes', { minutes });
  if (!minutes) return t(lang, 'duration_hours', { hours });
  return t(lang, 'duration_hours_minutes', { hours, minutes });
}

/**
 * When the next event is: now, in some time today, tomorrow, or on a day.
 * `undefined` means the events are still loading, null that there is none.
 */
export function nextText(next, ctx) {
  if (next === undefined) return t(ctx.lang, 'loading');
  if (!next) return t(ctx.lang, 'next_none');
  const time = timeFormat(ctx, { hour: '2-digit', minute: '2-digit' });
  const { event } = next;
  if (next.running) return t(ctx.lang, 'next_now', { time: time.format(event.end) });
  const today = ctx.today ?? dayKey(ctx.now, ctx.timeZone);
  const day = dayKey(event.start, ctx.timeZone);
  if (day === today) return t(ctx.lang, 'next_in', { duration: durationText(event.start - ctx.now, ctx.lang) });
  if (day === addDays(today, 1)) return t(ctx.lang, 'next_tomorrow', { time: time.format(event.start) });
  const date = dayFormat(ctx, { weekday: 'short', day: 'numeric', month: 'short' }).format(utcDate(day));
  return t(ctx.lang, 'next_on', { day: date, time: time.format(event.start) });
}

export const PANEL_MORE_ID = 'panel-more';

/**
 * Whether the round calendar symbols stand in one row that scrolls sideways
 * (issue #156): only on a narrow page. A dashboard card and a wide page keep
 * the row that wraps.
 */
export function scrollingSwitches(page, layout) {
  return Boolean(page?.narrow) && layout === 'narrow';
}

/**
 * Which edges of the scrolling row have more symbols behind them, so that
 * they fade out. A pixel of rounding is no "more".
 */
export function switchEdges(scrollLeft, scrollWidth, clientWidth) {
  const left = Math.abs(Number(scrollLeft) || 0);
  const hidden = (Number(scrollWidth) || 0) - (Number(clientWidth) || 0);
  return { before: left > 1, after: hidden - left > 1 };
}

// A pointer that moved this far on the row swiped it; the click that ends the
// move switches no calendar.
export const SWIPE_SLOP_PX = 8;

/**
 * The panel as nodes. `model`: `layout` (wide or narrow), `open` (narrow:
 * the opening part is shown), `title` (narrow: the shown period, on the
 * button that opens), `period`, `view`, `next` (of nextEvent), `calendars`
 * (of panelCalendars), `canAdd` ("Add event" when wide),
 * `firstWeekday`, `scroll` (of scrollingSwitches). `ctx` is that of the views.
 *
 * Every control is a real button. `data-focus` names it, so that the card
 * can give the focus back after a redraw.
 */
export function renderPanel(doc, model, ctx) {
  const wide = model.layout === 'wide';
  const panel = el(doc, 'div', wide ? 'panel wide' : 'panel narrow');
  const more = el(doc, 'div', 'panel-more');
  more.setAttribute('id', PANEL_MORE_ID);

  if (wide) {
    const today = el(doc, 'div', 'panel-today');
    today.appendChild(el(doc, 'div', 'panel-caption', t(ctx.lang, 'today')));
    const date = dayFormat(ctx, { weekday: 'long', day: 'numeric', month: 'long' }).format(utcDate(ctx.today));
    today.appendChild(el(doc, 'div', 'panel-date', date));
    panel.appendChild(today);
    panel.appendChild(renderNext(doc, model.next, ctx, false));
  } else {
    const toggle = el(doc, 'button', 'panel-toggle');
    toggle.setAttribute('type', 'button');
    toggle.setAttribute('data-focus', 'toggle');
    toggle.setAttribute('aria-expanded', String(Boolean(model.open)));
    toggle.setAttribute('aria-controls', PANEL_MORE_ID);
    const title = el(doc, 'span', 'period-text', model.title ?? '');
    title.setAttribute('aria-live', 'polite');
    toggle.appendChild(title);
    const chevron = el(doc, 'ha-icon', 'chevron');
    chevron.setAttribute('icon', model.open ? 'mdi:chevron-up' : 'mdi:chevron-down');
    toggle.appendChild(chevron);
    // The first row (issue #97): the title that opens, previous, Today, next.
    // "Add event" is the floating + outside the card.
    const head = el(doc, 'div', 'panel-head');
    head.appendChild(toggle);
    const nav = el(doc, 'div', 'panel-nav');
    const navButton = (action, icon, label) => {
      const button = el(doc, 'button', 'nav-button');
      button.setAttribute('type', 'button');
      button.setAttribute('data-action', action);
      button.setAttribute('data-focus', action);
      if (icon) {
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
        const glyph = el(doc, 'ha-icon');
        glyph.setAttribute('icon', icon);
        button.appendChild(glyph);
      } else {
        button.textContent = label;
      }
      return button;
    };
    nav.appendChild(navButton('previous', 'mdi:chevron-left', t(ctx.lang, 'previous')));
    nav.appendChild(navButton('today', null, t(ctx.lang, 'today')));
    nav.appendChild(navButton('next', 'mdi:chevron-right', t(ctx.lang, 'next')));
    head.appendChild(nav);
    panel.appendChild(head);

    const row = el(doc, 'div', model.scroll ? 'panel-row scroll' : 'panel-row');
    const people = el(doc, 'div', model.scroll ? 'person-switches scroll' : 'person-switches');
    people.setAttribute('role', 'group');
    people.setAttribute('aria-label', t(ctx.lang, 'panel_calendars'));
    for (const calendar of model.calendars) {
      const button = calendarButton(doc, calendar, 'person-switch', `chip:${calendar.entity}`);
      button.setAttribute('aria-label', calendar.name);
      button.setAttribute('title', calendar.name);
      button.appendChild(avatar(doc, calendar));
      people.appendChild(button);
    }
    row.appendChild(people);
    row.appendChild(renderNext(doc, model.next, ctx, true));
    panel.appendChild(row);
    more.hidden = !model.open;
  }

  if (model.view !== 'month') more.appendChild(renderMiniMonth(doc, model, ctx));
  const list = el(doc, 'div', 'calendar-switches');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', t(ctx.lang, 'panel_calendars'));
  if (wide) list.appendChild(el(doc, 'div', 'panel-caption', t(ctx.lang, 'panel_calendars')));
  for (const calendar of model.calendars) {
    const button = calendarButton(doc, calendar, 'calendar-switch', `switch:${calendar.entity}`);
    button.appendChild(avatar(doc, calendar));
    button.appendChild(el(doc, 'span', 'calendar-name', calendar.name));
    const knob = el(doc, 'span', 'switch');
    knob.setAttribute('aria-hidden', 'true');
    button.appendChild(knob);
    list.appendChild(button);
  }
  more.appendChild(list);
  panel.appendChild(more);

  if (wide && model.canAdd) {
    const add = el(doc, 'ha-button', 'panel-add', t(ctx.lang, 'add_event'));
    add.setAttribute('data-action', 'add');
    add.setAttribute('data-focus', 'add');
    panel.appendChild(add);
  }
  return panel;
}

function calendarButton(doc, calendar, className, focusKey) {
  const button = el(doc, 'button', className);
  button.setAttribute('type', 'button');
  button.setAttribute('data-calendar', calendar.entity);
  button.setAttribute('data-focus', focusKey);
  button.setAttribute('aria-pressed', String(calendar.shown));
  button.style.setProperty?.('--calendar-color', calendar.color);
  return button;
}

/** The next event: when, title and time, pictures. `compact` for the narrow row. */
function renderNext(doc, next, ctx, compact) {
  const box = el(doc, 'div', compact ? 'next compact' : 'next');
  box.appendChild(el(doc, 'div', 'next-when', nextText(next, ctx)));
  if (!next) return box;
  const view = eventView(next.event, ctx);
  if (view.color) box.style.setProperty?.('--next-color', view.color);
  // An outline until it is reported (the same rule as everywhere: isFilled).
  if (next.running && view.filled && !compact) {
    box.setAttribute('data-running', '');
    box.style.color = textColorOn(view.color) || 'var(--text-primary-color, #fff)';
  }
  const title = el(doc, 'div', 'next-title');
  const icon = el(doc, 'ha-icon', 'next-icon');
  icon.setAttribute('icon', view.icon);
  title.appendChild(icon);
  title.appendChild(el(doc, 'span', 'next-name', view.title));
  box.appendChild(title);
  if (!compact) {
    box.appendChild(el(doc, 'div', 'next-time', formatRange(next.event.start, next.event.end, ctx)));
    if (view.people.length) box.appendChild(renderPeople(doc, view.people));
  }
  return box;
}

function renderMiniMonth(doc, model, ctx) {
  const box = el(doc, 'div', 'mini-month');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', t(ctx.lang, 'panel_month'));
  const weeks = miniMonth(model.period, ctx.today, model.firstWeekday);
  const head = el(doc, 'div', 'mini-row mini-head');
  head.setAttribute('aria-hidden', 'true');
  const weekday = dayFormat(ctx, { weekday: 'narrow' });
  for (const cell of weeks[0]) head.appendChild(el(doc, 'span', 'mini-weekday', weekday.format(utcDate(cell.day))));
  box.appendChild(head);
  const number = dayFormat(ctx, { day: 'numeric' });
  for (const week of weeks) {
    const row = el(doc, 'div', 'mini-row');
    for (const cell of week) {
      let className = 'mini-day';
      if (!cell.inMonth) className += ' other';
      if (cell.inPeriod) className += ' in-period';
      if (cell.isToday) className += ' today';
      const button = el(doc, 'button', className, number.format(utcDate(cell.day)));
      button.setAttribute('type', 'button');
      button.setAttribute('data-goto', cell.day);
      button.setAttribute('data-focus', `day:${cell.day}`);
      button.setAttribute('aria-label', dayTitle(cell.day, cell.isToday, ctx));
      if (cell.isToday) button.setAttribute('aria-current', 'date');
      row.appendChild(button);
    }
    box.appendChild(row);
  }
  return box;
}

// --- Opened event --------------------------------------------------------
// ADR-0009 with its amendment of 2026-12-31 (issue #65): a tap shows the
// event; editing, skipping and linking start from there, for everyone or for
// one person. In the panel when it stands at the side, else as a sheet.

// Only these addresses become links; any other scheme stays plain text.
const URL_PATTERN = /https?:\/\/[^\s<>"]+/gi;
// Punctuation after an address ends the sentence, not the address.
const URL_TRAILING = /[.,;:!?'"]+$/;
const URL_BRACKETS = { ')': '(', ']': '[', '}': '{' };
// Longer addresses are cut in the display; the link keeps all of it.
export const LINK_TEXT_MAX = 40;

const countOf = (text, char) => text.split(char).length - 1;

function trimUrl(url) {
  let result = url;
  for (;;) {
    let next = result.replace(URL_TRAILING, '');
    const open = URL_BRACKETS[next.at(-1)];
    // A closing bracket without its opening one belongs to the text around.
    if (open && countOf(next, next.at(-1)) > countOf(next, open)) next = next.slice(0, -1);
    if (next === result) return result;
    result = next;
  }
}

function safeHref(url) {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * A text split into plain pieces `{text}` and links `{text, href}`. Only
 * `http://` and `https://` addresses become links; `text` of a link is the
 * address as written, cut to LINK_TEXT_MAX characters.
 */
export function linkParts(value) {
  const text = String(value ?? '');
  const parts = [];
  let last = 0;
  const plain = (end) => {
    if (end > last) parts.push({ text: text.slice(last, end) });
  };
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0]);
    const href = safeHref(url);
    if (!href) continue;
    plain(match.index);
    const shown = url.length > LINK_TEXT_MAX ? `${url.slice(0, LINK_TEXT_MAX - 1)}…` : url;
    parts.push({ text: shown, href, title: url });
    last = match.index + url.length;
  }
  plain(text.length);
  return parts;
}

/** A text with its addresses as links, built from elements, never as HTML. */
export function renderLinkedText(doc, value, className = 'value') {
  const box = el(doc, 'span', className);
  for (const part of linkParts(value)) {
    if (!part.href) {
      box.appendChild(el(doc, 'span', '', part.text));
      continue;
    }
    const link = el(doc, 'a', 'link', part.text);
    link.setAttribute('href', part.href);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.setAttribute('title', part.title);
    box.appendChild(link);
  }
  return box;
}

/**
 * How what happened differs from the plan, in words: "started 20 min late,
 * ended 10 min early". Only a difference of PLAN_DIFFERENCE_MS or more counts.
 */
export function planDifferenceText(event, lang) {
  const parts = [];
  const add = (actual, planned, late, early) => {
    if (!planned) return;
    const diff = actual - planned;
    if (Math.abs(diff) < PLAN_DIFFERENCE_MS) return;
    parts.push(t(lang, diff > 0 ? late : early, { duration: durationText(Math.abs(diff), lang) }));
  };
  add(event.start, event.plannedStart, 'started_late', 'started_early');
  add(event.end, event.plannedEnd, 'ended_late', 'ended_early');
  const text = parts.join(', ');
  return text && text[0].toLocaleUpperCase() + text.slice(1);
}

/**
 * The plan and what happened as two bars on one scale, from the earlier
 * start to the later end: `left` and `width` in percent. Real instants, so
 * a night across midnight is one stretch.
 */
export function planBars(event) {
  const planned = [event.plannedStart ?? event.start, event.plannedEnd ?? event.end];
  const actual = [event.start, event.end];
  const from = Math.min(planned[0], actual[0]);
  const span = Math.max(planned[1], actual[1]) - from || 1;
  const bar = ([start, end]) => ({ left: ((start - from) / span) * 100, width: (Math.max(0, end - start) / span) * 100 });
  return { planned: bar(planned), actual: bar(actual) };
}

const typedIn = (ctx, event) => ctx.looks?.[event.entity]?.typed ?? true;

/** The name of a calendar: of its person, its own, or its entity's. */
export function calendarName(entity, ctx) {
  return (
    ctx.looks?.[entity]?.name ||
    ctx.calendars?.[entity]?.name ||
    ctx.hass?.states?.[entity]?.attributes?.friendly_name ||
    entity
  );
}

/** The repetition of an opened event in one sentence; a rule the form cannot show as it is. */
export function repeatText(event, ctx) {
  if (!event.rrule) return '';
  const rule = eventRule(event, ctx);
  if (!REPEATING.has(rule.repeat)) return event.rrule;
  return repeatSentence(rule, eventDay(event, ctx.timeZone), ctx);
}

// Field kinds whose values are free text and may hold addresses.
const PLAIN_KINDS = new Set(['person', 'area', 'choice']);

const PRESENCE_ICONS = { away: 'mdi:walk', home: 'mdi:home' };

/** The line of an opened event saying where the person should be, or null. */
function presenceEntry(event, ctx) {
  if (!event.presenceKnown || !event.presence) return null;
  let value = t(ctx.lang, `presence_${event.presence}`);
  const own = event.presenceOverride;
  const fromType = ctx.types?.[event.type]?.presence ?? null;
  if (own && own !== 'inherit' && event.presence !== fromType) value += ` ${t(ctx.lang, 'presence_only_this')}`;
  return { key: 'presence', value, icon: PRESENCE_ICONS[event.presence], typedOnly: true };
}

/** What one event shows below its title, in order, each with a `key` to compare by. */
function entriesOf(event, ctx) {
  const lang = ctx.lang;
  const type = typeInfo(event, ctx.types);
  const entries = [];
  const presence = presenceEntry(event, ctx);
  if (presence) entries.push(presence);
  const repeat = repeatText(event, ctx);
  if (repeat) entries.push({ key: 'repeat', label: t(lang, 'details_repeat'), value: repeat });
  if (event.location) entries.push({ key: 'location', label: t(lang, 'details_location'), value: event.location, links: true });
  for (const field of fieldEntries(event, type.def, ctx.hass)) {
    const kind = type.def?.fields?.find((f) => f.key === field.key)?.kind;
    entries.push({ key: `field:${field.key}`, label: field.label, value: field.value, links: !PLAIN_KINDS.has(kind) });
  }
  if (event.description) {
    entries.push({ key: 'description', label: t(lang, 'form_description'), value: event.description, links: true });
  }
  const state = progressState(event, ctx.now, type.def);
  // Skipped is said at the top or as a chip, not once more as a state.
  if (state && state !== 'skipped') {
    entries.push({
      key: 'state',
      label: t(lang, 'details_state'),
      value: t(lang, state),
      typedOnly: true,
      activeOnly: true,
    });
  }
  return entries;
}

/** The typed members of a shown event the user may change: who an action is for. */
export function eventTargets(event, ctx) {
  return membersOf(event).filter((m) => m.uid && typedIn(ctx, m) && canControl(ctx.calendars, m.entity));
}

/** Which of `targets` an action applies to. Edit and delete apply to all. */
export function actionTargets(action, targets, now, types) {
  return targets.filter((target) => {
    if (action === 'undo') return target.progress === 'skipped';
    if (action === 'start' || action === 'finish' || action === 'skip') {
      return lifecycleActions(target, now, types?.[target.type]).includes(action);
    }
    return true;
  });
}

/**
 * The actions of an opened event for `targets`, as far as today's rules
 * allow them: the first two stand as buttons, the rest behind "⋯". For a
 * skipped event Undo skip comes first.
 */
export function detailActions(targets, now, types, foreignDelete = false, foreignEdit = false) {
  // Only foreign events: Edit where the calendar allows it, Delete where it allows that.
  if (!targets.length) {
    return { buttons: [...(foreignEdit ? ['edit'] : []), ...(foreignDelete ? ['delete'] : [])], menu: [] };
  }
  const can = (action) => actionTargets(action, targets, now, types).length > 0;
  const progress = ['start', 'finish', 'skip'].filter(can);
  const undo = can('undo') ? ['undo'] : [];
  const allSkipped = targets.every((target) => target.progress === 'skipped');
  const list = allSkipped ? [...undo, 'edit', ...progress, 'delete'] : ['edit', ...progress, ...undo, 'delete'];
  return { buttons: list.slice(0, 2), menu: list.slice(2) };
}

/**
 * The calls of an action, one per target and calendar. Start and finish pass
 * the same `time` to each, so the events stay together; `data` and `scope`
 * are those of an edit or a deletion.
 */
export function actionCalls(action, targets, { time, reason, data = {}, scope = null, foreign = null } = {}) {
  return targets.map((target) => {
    const one = { uid: target.uid };
    if (target.recurrenceId) one.recurrence_id = target.recurrenceId;
    switch (action) {
      case 'start':
      case 'finish':
        return { entity: target.entity, service: `${action}_event`, data: time ? { ...one, time } : one };
      case 'skip': {
        const text = clean(reason);
        return { entity: target.entity, service: 'skip_event', data: text ? { ...one, reason: text } : one };
      }
      case 'undo':
        return { entity: target.entity, service: 'update_event', data: { ...one, progress: 'planned' } };
      case 'delete':
        // `foreign`: the entities of other integrations, deleted by Home Assistant's command.
        return {
          entity: target.entity,
          service: foreign?.has(target.entity) ? FOREIGN_DELETE : 'delete_event',
          data: withScope({}, target, scope),
        };
      default:
        // A foreign calendar's `data` already is the command's own (`event`).
        return {
          entity: target.entity,
          service: foreign?.has(target.entity) ? FOREIGN_UPDATE : 'update_event',
          data: withScope(data, target, scope),
        };
    }
  });
}

/**
 * The `time` that start and finish pass to several events: now, to the whole
 * minute. Shown times are compared to the minute, so the events stay one
 * block; and the server refuses a time ahead of its own clock, which a
 * browser clock a few seconds fast would otherwise hit. One event gets none:
 * the server takes its own now.
 */
export function actionTime(action, targets, now = new Date()) {
  if ((action !== 'start' && action !== 'finish') || targets.length < 2) return undefined;
  return new Date(Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS).toISOString();
}

/** True when an event of another calendar names `event` as its `source`. */
function isSourceOf(event, all) {
  return all.some(
    (other) =>
      other.source &&
      other.source.calendar === event.entity &&
      other.source.uid === event.uid &&
      (other.source.recurrence_id == null || other.source.recurrence_id === event.recurrenceId),
  );
}

/** True when either event names the other in its `not_same` (by entity id and uid). */
function markedApart(events, other) {
  const names = (list, entity, uid) => list.some((item) => item.calendar === entity && item.uid === uid);
  return events.some(
    (event) =>
      names(event.notSame ?? [], other.entity, other.uid) || names(other.notSame ?? [], event.entity, event.uid),
  );
}

/**
 * The events an opened one may be linked with: of another shown calendar, at
 * exactly the same planned time, under another title, and neither linked yet.
 * Each comes with the call; a series links the whole series. `apart` is true
 * for a pair somebody marked as not the same: the opened event still offers
 * it (the way back), the questions of Setup leave it out. `keep` is the call
 * that marks a pair as not the same.
 */
export function linkOffers(event, ctx) {
  const all = ctx.all ?? [];
  const lead = event;
  const members = membersOf(event);
  if (!lead.uid || !typedIn(ctx, lead) || !canControl(ctx.calendars, lead.entity)) return [];
  if (members.some((m) => m.source || m.group || isSourceOf(m, all))) return [];
  const entities = new Set(members.map((m) => m.entity));
  const key = plannedKey(lead);
  const title = mergeTitle(lead);
  return all
    .filter(
      (other) =>
        other.uid &&
        !entities.has(other.entity) &&
        other.allDay === lead.allDay &&
        plannedKey(other) === key &&
        mergeTitle(other) !== title &&
        !other.source &&
        !other.group &&
        !isSourceOf(other, all) &&
        (!typedIn(ctx, other) || canControl(ctx.calendars, other.entity)),
    )
    .map((other) => {
      const data = { uid: lead.uid, with_calendar: other.entity, with_uid: other.uid };
      // An occurrence of a series links the whole series (ADR-0008: without
      // recurrence_id); a single event links the one occurrence it meets.
      if (!lead.recurrenceId && other.recurrenceId) data.with_recurrence_id = other.recurrenceId;
      return {
        text: t(ctx.lang, 'same_time', { calendar: calendarName(other.entity, ctx), title: other.summary }),
        call: { entity: lead.entity, service: 'link_event', data },
        keep: {
          entity: lead.entity,
          service: 'keep_apart',
          data: { uid: lead.uid, with_calendar: other.entity, with_uid: other.uid },
        },
        apart: markedApart(members, other),
        other,
      };
    });
}

/** What the links of an opened event say, each with the call that undoes it. */
function linksOf(members, ctx, several) {
  const all = ctx.all ?? members;
  const links = [];
  for (const member of members) {
    if (!typedIn(ctx, member) || (!member.source && !member.group)) continue;
    let text;
    if (member.source) {
      text = t(ctx.lang, 'linked_with', { calendar: calendarName(member.source.calendar, ctx) });
    } else {
      const names = [
        ...new Set(
          [...all, ...members]
            .filter((other) => other.group === member.group && other.entity !== member.entity)
            .map((other) => calendarName(other.entity, ctx)),
        ),
      ];
      text = names.length ? t(ctx.lang, 'linked_with', { calendar: names.join(', ') }) : t(ctx.lang, 'linked');
    }
    if (several) text = `${calendarName(member.entity, ctx)}: ${text}`;
    const data = { uid: member.uid };
    // A link to one occurrence is undone for that one; else for the series.
    if (member.source?.recurrence_id != null && member.recurrenceId) data.recurrence_id = member.recurrenceId;
    const call =
      member.uid && canControl(ctx.calendars, member.entity)
        ? { entity: member.entity, service: 'unlink_event', data }
        : null;
    links.push({ text, call });
  }
  return links;
}

const entryText = (entry) => (entry.label ? `${entry.label}: ${entry.value}` : entry.value);

/**
 * The one line a closed person row shows of an entry (issue #96): label and
 * value, or of a text of several lines only its first line, without label.
 */
export function entryLine(entry) {
  const lines = String(entry.value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > 1) return lines[0];
  return entryText(entry);
}

/**
 * Everything the opened event shows, as plain data. `state.expanded` holds the
 * entities of the person rows that are open. What all members share stands
 * once in `common`; each person's row has only what differs, and open it
 * lists all of it (`more`). With one member there are no rows. What is empty
 * is left out.
 *
 * Issue #96: the state is compared among the members that are not skipped;
 * a foreign event that a typed one is linked with is not compared at all, its
 * row says only its own title and the link, and opens for its own description.
 */
export function eventDetails(event, ctx, state = {}) {
  const lang = ctx.lang;
  const view = eventView(event, ctx);
  const members = membersOf(event);
  const typedMembers = members.filter((m) => typedIn(ctx, m));
  const several = members.length > 1;
  const expanded = state.expanded ?? new Set();

  const dateFormat = dayFormat(ctx, { weekday: 'long', day: 'numeric', month: 'long' });
  // An all-day end is exclusive; a timed one ending exactly at midnight
  // belongs to the day before.
  let lastDay = event.allDay ? addDays(event.endDay, -1) : event.endDay;
  if (!event.allDay && event.end > event.start && dayKey(new Date(event.end.getTime() - 1), ctx.timeZone) < lastDay) {
    lastDay = dayKey(new Date(event.end.getTime() - 1), ctx.timeZone);
  }
  const date =
    lastDay > event.startDay
      ? `${dateFormat.format(utcDate(event.startDay))} – ${dateFormat.format(utcDate(lastDay))}`
      : dateFormat.format(utcDate(event.startDay));
  const time = event.allDay ? t(lang, 'all_day') : formatRange(event.start, event.end, ctx);

  const allSkipped = typedMembers.length > 0 && typedMembers.every((m) => m.progress === 'skipped');
  const skipped = allSkipped
    ? { text: t(lang, 'skipped'), reasons: [...new Set(typedMembers.map((m) => m.reason).filter(Boolean))] }
    : null;

  let plan = null;
  const progress = progressState(event, ctx.now, typeInfo(event, ctx.types).def);
  if (['running', 'overrun', 'done'].includes(progress) && !event.allDay && planDiffers(event)) {
    plan = {
      planned: formatRange(event.plannedStart ?? event.start, event.plannedEnd ?? event.end, ctx),
      actual: formatRange(event.start, event.end, ctx),
      difference: planDifferenceText(event, lang),
      bars: planBars(event),
    };
  }

  const lists = members.map((m) => entriesOf(m, ctx));
  // A foreign event a typed member is linked with follows that one: its
  // repetition, description or missing fields make no difference.
  const follows = members.map((m) => !typedIn(ctx, m) && isSourceOf(m, members));
  const compared = members.map((m, i) => i).filter((i) => !follows[i]);
  const keys = [...new Set(compared.flatMap((i) => lists[i]).map((entry) => entry.key))];
  const common = [];
  const differs = members.map(() => []);
  for (const key of keys) {
    const found = lists.map((list) => list.find((entry) => entry.key === key));
    const first = compared.map((i) => found[i]).find(Boolean);
    // The state of a foreign calendar's event is unknown, not different; a
    // skipped member has none, which does not make the others' differ.
    const relevant = compared.filter(
      (i) =>
        (!first.typedOnly || typedIn(ctx, members[i])) &&
        (!first.activeOnly || members[i].progress !== 'skipped'),
    );
    const values = relevant.map((i) => found[i]?.value ?? '');
    if (values.every((value) => value === values[0])) {
      if (values[0]) common.push(first);
      continue;
    }
    for (const i of relevant) if (found[i]) differs[i].push(found[i]);
  }

  const targets = eventTargets(event, ctx);
  const removable = deleteTargets(event, ctx);
  const rows = several
    ? members.map((member, i) => {
        const look = ctx.looks?.[member.entity] ?? {};
        const items = [];
        const ownTitle = mergeTitle(member) !== mergeTitle(event) && member.summary;
        if (ownTitle) items.push({ value: member.summary, title: true });
        let summary;
        let more;
        let openable = true;
        if (follows[i]) {
          const leaders = members.filter(
            (other) => other.source?.calendar === member.entity && other.source?.uid === member.uid,
          );
          const names = [...new Set(leaders.map((other) => calendarName(other.entity, ctx)))].join(', ');
          summary = [ownTitle ? member.summary : '', t(lang, 'linked_with', { calendar: names })]
            .filter(Boolean)
            .join(' · ');
          const own = lists[i].filter((entry) => entry.key === 'description');
          openable = own.length > 0 || (removable.includes(member) && !targets.includes(member));
          more = [{ value: summary }, ...own];
        } else {
          if (!member.allDay && plannedKey(member) !== plannedKey(event)) {
            const range = formatRange(member.plannedStart ?? member.start, member.plannedEnd ?? member.end, ctx);
            items.push({ value: t(lang, 'planned_range', { range }) });
          }
          items.push(...differs[i]);
          summary = items.length ? entryLine(items[0]) : '';
          more = items;
        }
        const memberSkipped = member.progress === 'skipped';
        const mine = targets.includes(member);
        let actions = [];
        if (mine) actions = memberSkipped ? ['edit', 'undo'] : ['edit'];
        else {
          if (foreignChangeable(member, ctx)) actions.push('edit');
          if (removable.includes(member)) actions.push('delete');
        }
        return {
          note: mine ? '' : foreignLimit(member, ctx),
          entity: member.entity,
          name: look.name || calendarName(member.entity, ctx),
          picture: look.picture ?? null,
          initial: look.initial ?? '',
          icon: look.icon || DEFAULT_CALENDAR_ICON,
          color: look.color ?? null,
          skipped: memberSkipped,
          // Only where the block does not already say it for all.
          provisional: !view.provisional && isProvisional(member, ctx.looks),
          reason: memberSkipped && !allSkipped ? member.reason || '' : '',
          summary,
          more,
          openable,
          expanded: openable && expanded.has(member.entity),
          actions,
        };
      })
    : [];

  const readOnly = !targets.length;
  return {
    index: event.index ?? null,
    title: view.title,
    icon: view.icon,
    color: view.color,
    bands: view.bands,
    filled: view.filled,
    provisional: view.provisional,
    provisionalText: view.provisionalText,
    date,
    time,
    // A foreign event alone names its calendar; merged, its row does.
    calendar: !several && !typedIn(ctx, event) ? calendarName(event.entity, ctx) : '',
    skipped,
    plan,
    common: several ? common : lists[0],
    rows,
    links: linksOf(typedMembers, ctx, several).map((link) => (readOnly ? { ...link, call: null } : link)),
    offers: readOnly ? [] : linkOffers(event, ctx),
    actions: detailActions(targets, ctx.now, ctx.types, removable.length > 0, Boolean(foreignEditTarget(event, ctx))),
    // One foreign event alone says what its calendar cannot do; in a merged one its row does.
    foreignNote: !several && !targets.length ? foreignLimit(event, ctx) : '',
    everyone: targets.length > 1,
    everyoneDelete: removable.length > 1,
  };
}

/** The label of an action button; with several people the common ones say "for everyone". */
export function actionLabel(action, lang, everyone = false) {
  const key = { edit: 'edit', start: 'start_now', finish: 'finish_now', skip: 'skip', undo: 'undo_skip', delete: 'delete' }[
    action
  ];
  const text = t(lang, key);
  return everyone ? t(lang, 'for_everyone', { action: text }) : text;
}

export const DETAILS_MENU_ID = 'details-menu';

function actionButton(doc, action, label, target) {
  const button = el(doc, 'button', `details-action ${action}`, label);
  button.setAttribute('type', 'button');
  button.setAttribute('data-act', 'action');
  button.setAttribute('data-action', action);
  button.setAttribute('data-target', target);
  button.setAttribute('data-focus', `action:${target}:${action}`);
  return button;
}

function entryList(doc, entries) {
  const list = el(doc, 'div', 'details-entries');
  for (const entry of entries) {
    const row = el(doc, 'div', entry.icon ? 'details-entry with-icon' : 'details-entry');
    if (entry.label) row.appendChild(el(doc, 'span', 'label', entry.label));
    if (entry.icon) {
      const icon = el(doc, 'ha-icon', 'entry-icon');
      icon.setAttribute('icon', entry.icon);
      row.appendChild(icon);
    }
    row.appendChild(entry.links ? renderLinkedText(doc, entry.value) : el(doc, 'span', 'value', entry.value));
    list.appendChild(row);
  }
  return list;
}

/**
 * The opened event as nodes. `model` comes from eventDetails, with `menuOpen`,
 * `busy` and `error` of the card. Every control is a real button whose
 * `data-act` says what it does and `data-focus` names it for a redraw.
 */
export function renderDetails(doc, model, ctx) {
  const lang = ctx.lang;
  const box = el(doc, 'div', 'details');
  if (model.color) box.style.setProperty?.('--event-color', model.color);

  const head = el(doc, 'div', 'details-head');
  const back = el(doc, 'button', 'details-back');
  back.setAttribute('type', 'button');
  back.setAttribute('data-act', 'close');
  back.setAttribute('data-focus', 'details-close');
  back.setAttribute('aria-label', t(lang, model.sheet ? 'close' : 'back'));
  back.setAttribute('title', t(lang, model.sheet ? 'close' : 'back'));
  const arrow = el(doc, 'ha-icon');
  arrow.setAttribute('icon', model.sheet ? 'mdi:close' : 'mdi:arrow-left');
  back.appendChild(arrow);
  head.appendChild(back);
  box.appendChild(head);
  // Issue #96: title, date and time in a block painted like the event in
  // the calendar: bands with several people, filled or an outline.
  const block = el(doc, 'div', 'details-block');
  paint(block, model);
  const icon = el(doc, 'ha-icon', 'details-icon');
  icon.setAttribute('icon', model.icon);
  block.appendChild(icon);
  const heading = el(doc, 'div', 'details-heading');
  heading.appendChild(el(doc, 'span', 'details-name', model.title));
  // The range is one piece: it never breaks inside, it moves to the next line whole.
  const when = el(doc, 'span', 'details-when', `${model.date} · `);
  when.appendChild(el(doc, 'span', 'details-range', model.time));
  heading.appendChild(when);
  if (model.calendar) heading.appendChild(el(doc, 'span', 'details-calendar', model.calendar));
  block.appendChild(heading);
  box.appendChild(block);

  if (model.provisional) {
    const provisional = el(doc, 'div', 'details-skipped');
    provisional.appendChild(el(doc, 'span', 'chip-skipped tag-provisional', model.provisionalText));
    box.appendChild(provisional);
  }

  if (model.skipped) {
    const skipped = el(doc, 'div', 'details-skipped');
    skipped.appendChild(el(doc, 'span', 'chip-skipped', model.skipped.text));
    for (const reason of model.skipped.reasons) skipped.appendChild(renderLinkedText(doc, reason, 'reason'));
    box.appendChild(skipped);
  }

  if (model.plan) {
    const plan = el(doc, 'div', 'details-plan');
    for (const [kind, label] of [
      ['planned', 'plan_planned'],
      ['actual', 'plan_actual'],
    ]) {
      const line = el(doc, 'div', `plan-line ${kind}`);
      line.appendChild(el(doc, 'span', 'plan-label', t(lang, label)));
      line.appendChild(el(doc, 'span', 'plan-range', model.plan[kind]));
      const track = el(doc, 'span', 'plan-track');
      track.setAttribute('aria-hidden', 'true');
      const bar = el(doc, 'span', `plan-bar ${kind}`);
      bar.style.left = `${model.plan.bars[kind].left.toFixed(2)}%`;
      bar.style.width = `${model.plan.bars[kind].width.toFixed(2)}%`;
      track.appendChild(bar);
      line.appendChild(track);
      plan.appendChild(line);
    }
    if (model.plan.difference) plan.appendChild(el(doc, 'div', 'plan-difference', model.plan.difference));
    box.appendChild(plan);
  }

  if (model.common.length) box.appendChild(entryList(doc, model.common));
  if (model.foreignNote) box.appendChild(el(doc, 'div', 'details-foreign-note', model.foreignNote));

  if (model.rows.length) {
    const people = el(doc, 'div', 'details-people');
    for (const row of model.rows) {
      const item = el(doc, 'div', 'person-row');
      const openable = row.openable ?? true;
      const toggle = el(doc, openable ? 'button' : 'div', 'person-toggle');
      const moreId = `person-more-${row.entity}`;
      if (openable) {
        toggle.setAttribute('type', 'button');
        toggle.setAttribute('data-act', 'row');
        toggle.setAttribute('data-entity', row.entity);
        toggle.setAttribute('data-focus', `row:${row.entity}`);
        toggle.setAttribute('aria-expanded', String(row.expanded));
        toggle.setAttribute('aria-controls', moreId);
      }
      toggle.style.setProperty?.('--calendar-color', row.color);
      toggle.appendChild(avatar(doc, row));
      const text = el(doc, 'span', 'person-text');
      text.appendChild(el(doc, 'span', 'person-name', row.name));
      // The short line only in a closed row; open, the full entries follow.
      if (row.summary && !row.expanded) text.appendChild(el(doc, 'span', 'person-summary', row.summary));
      toggle.appendChild(text);
      if (row.skipped) toggle.appendChild(el(doc, 'span', 'chip-skipped', t(lang, 'skipped')));
      if (row.provisional) toggle.appendChild(el(doc, 'span', 'chip-skipped tag-provisional', t(lang, 'provisional')));
      if (openable) {
        const chevron = el(doc, 'ha-icon', 'chevron');
        chevron.setAttribute('icon', row.expanded ? 'mdi:chevron-up' : 'mdi:chevron-down');
        toggle.appendChild(chevron);
      }
      item.appendChild(toggle);
      if (!openable) {
        people.appendChild(item);
        continue;
      }
      const more = el(doc, 'div', 'person-more');
      more.setAttribute('id', moreId);
      more.hidden = !row.expanded;
      if (row.expanded) {
        if (row.more.length) {
          more.appendChild(entryList(doc, row.more.map((entry) => (entry.title ? { value: entry.value } : entry))));
        }
        if (row.note) more.appendChild(el(doc, 'div', 'details-foreign-note', row.note));
        if (row.reason) more.appendChild(renderLinkedText(doc, t(lang, 'skipped_reason', { reason: row.reason }), 'reason'));
        if (row.actions.length) {
          const actions = el(doc, 'div', 'person-actions');
          for (const action of row.actions) actions.appendChild(actionButton(doc, action, actionLabel(action, lang), row.entity));
          more.appendChild(actions);
        }
      }
      item.appendChild(more);
      people.appendChild(item);
    }
    box.appendChild(people);
  }

  const notes = [...model.links.map((link, i) => ({ ...link, act: 'unlink', i, label: 'unlink' }))];
  notes.push(...model.offers.map((offer, i) => ({ ...offer, act: 'link', i, label: 'link_them' })));
  if (notes.length) {
    const links = el(doc, 'div', 'details-links');
    for (const note of notes) {
      const line = el(doc, 'div', 'details-link');
      line.appendChild(el(doc, 'span', 'link-text', note.text));
      if (note.call) {
        const button = el(doc, 'button', 'details-action', t(lang, note.label));
        button.setAttribute('type', 'button');
        button.setAttribute('data-act', note.act);
        button.setAttribute('data-i', String(note.i));
        button.setAttribute('data-focus', `${note.act}:${note.i}`);
        line.appendChild(button);
      }
      links.appendChild(line);
    }
    box.appendChild(links);
  }

  if (model.error) {
    const error = el(doc, 'div', 'error', model.error);
    error.setAttribute('role', 'alert');
    box.appendChild(error);
  }

  const { buttons, menu } = model.actions;
  if (buttons.length) {
    const bar = el(doc, 'div', 'details-actions');
    const every = (action) => (action === 'delete' ? (model.everyoneDelete ?? model.everyone) : model.everyone);
    for (const action of buttons) bar.appendChild(actionButton(doc, action, actionLabel(action, lang, every(action)), 'all'));
    if (menu.length) {
      const toggle = el(doc, 'button', 'details-action details-more', '⋯');
      toggle.setAttribute('type', 'button');
      toggle.setAttribute('data-act', 'menu');
      toggle.setAttribute('data-focus', 'menu');
      toggle.setAttribute('aria-label', t(lang, 'more_actions'));
      toggle.setAttribute('title', t(lang, 'more_actions'));
      toggle.setAttribute('aria-expanded', String(Boolean(model.menuOpen)));
      toggle.setAttribute('aria-controls', DETAILS_MENU_ID);
      bar.appendChild(toggle);
    }
    box.appendChild(bar);
    if (menu.length) {
      const list = el(doc, 'div', 'details-menu');
      list.setAttribute('id', DETAILS_MENU_ID);
      list.hidden = !model.menuOpen;
      if (model.menuOpen) {
        for (const action of menu) list.appendChild(actionButton(doc, action, actionLabel(action, lang, every(action)), 'all'));
      }
      box.appendChild(list);
    }
  }
  // While a call runs, only closing stays possible.
  if (model.busy) {
    for (const node of walkNodes(box)) {
      if (String(node.tagName).toLowerCase() === 'button' && node !== back) node.setAttribute('disabled', '');
    }
  }
  return box;
}

function walkNodes(node) {
  return [node, ...[...(node.children ?? [])].flatMap(walkNodes)];
}

/**
 * What to say when calls failed (`failed`: `{call, error}`). A single call
 * says Home Assistant's error; of several, each failed one names its calendar,
 * so the user knows the others are done.
 */
export function failureText(failed, total, ctx) {
  if (!failed.length) return '';
  if (total === 1) return callErrorText(failed[0].call, failed[0].error, ctx.lang);
  return failed
    .map(({ call, error }) =>
      t(ctx.lang, 'failed_in', { calendar: calendarName(call.entity, ctx), error: callErrorText(call, error, ctx.lang) }),
    )
    .join('\n');
}

/**
 * The text of a failed call. When Google refuses a deletion Home Assistant
 * answers only `unknown_error` (docs/upstream.md), which says nothing.
 */
export function callErrorText(call, error, lang) {
  const code = error?.code ?? error?.error?.code;
  if (call?.service === FOREIGN_DELETE && code === 'unknown_error') return t(lang, 'foreign_delete_failed');
  return errorText(error, lang);
}

/** What finds an opened event again after a reload, when indexes change. */
export function openedKey(event) {
  return {
    entity: event.entity,
    uid: event.uid ?? null,
    recurrenceId: event.recurrenceId ?? null,
    start: +event.start,
    summary: event.summary,
  };
}

/**
 * The shown event that holds the member of `key` (of openedKey), or null. An
 * event without uid is known by its start and title.
 */
export function findOpened(events, key) {
  if (!key) return null;
  const same = (m) =>
    m.entity === key.entity &&
    (key.uid
      ? m.uid === key.uid && (m.recurrenceId ?? null) === key.recurrenceId
      : !m.uid && +m.start === key.start && m.summary === key.summary);
  return events.find((event) => membersOf(event).some(same)) ?? null;
}

// --- Config --------------------------------------------------------------

function isDayCount(value) {
  return Number.isInteger(value) && value >= 0;
}

/** Check a card config and fill in the defaults. */
export function normalizeConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('cunning-plan-card: the config must be a mapping');
  }
  const entities = calendarEntries(config).map((entry) => entry.entity);
  const colorBy = config.color_by ?? (entities.length > 1 ? 'calendar' : 'type');
  if (!COLOR_BY.includes(colorBy)) {
    throw new Error(`cunning-plan-card: "color_by" must be one of ${COLOR_BY.join(', ')}`);
  }
  const panel = config.panel ?? (entities.length > 1 ? 'auto' : 'off');
  if (!PANEL.includes(panel)) {
    throw new Error(`cunning-plan-card: "panel" must be one of ${PANEL.join(', ')}`);
  }
  const look = config.look ?? LOOK[0];
  if (!LOOK.includes(look)) {
    throw new Error(`cunning-plan-card: "look" must be one of ${LOOK.join(', ')}`);
  }
  const merged = { ...CARD_DEFAULTS, ...config };
  for (const key of ['days_back', 'days_ahead']) {
    if (!isDayCount(merged[key])) {
      throw new Error(`cunning-plan-card: "${key}" must be a whole number of days, 0 or more`);
    }
  }
  const count = merged.days_count;
  if (!Number.isInteger(count) || count < DAYS_COUNT_MIN || count > DAYS_COUNT_MAX) {
    throw new Error(
      `cunning-plan-card: "days_count" must be a whole number from ${DAYS_COUNT_MIN} to ${DAYS_COUNT_MAX}`,
    );
  }
  const types = config.types ?? [];
  if (!Array.isArray(types) || types.some((key) => typeof key !== 'string')) {
    throw new Error('cunning-plan-card: "types" must be a list of event type keys');
  }
  const views = config.views ?? [...VIEWS];
  if (!Array.isArray(views) || !views.length) {
    throw new Error(`cunning-plan-card: "views" must be a list of one or more of ${VIEWS.join(', ')}`);
  }
  const unknown = views.find((view) => !VIEWS.includes(view));
  if (unknown !== undefined) {
    throw new Error(`cunning-plan-card: unknown view "${unknown}" in "views"; use ${VIEWS.join(', ')}`);
  }
  const defaultView = config.default_view ?? firstView(views);
  if (!views.includes(defaultView)) {
    throw new Error(`cunning-plan-card: "default_view" must be one of the views: ${views.join(', ')}`);
  }
  return {
    entities,
    title: typeof config.title === 'string' ? config.title : '',
    days_back: merged.days_back,
    days_ahead: merged.days_ahead,
    days_count: count,
    types,
    views: [...new Set(views)],
    default_view: defaultView,
    color_by: colorBy,
    panel,
    look,
  };
}

const ENTRY_KEYS = ['person', 'color', 'icon', 'name'];

/**
 * `entities` as `{entity, person, color, icon, name}`, one per calendar in
 * the configured order; a plain entity id has only `entity`. Any calendar
 * entity is allowed (ADR-0009); one that is not ours is read-only.
 */
export function calendarEntries(config) {
  let entities = config?.entities ?? (config?.entity ? [config.entity] : []);
  if (typeof entities === 'string' || (entities && !Array.isArray(entities) && typeof entities === 'object')) {
    entities = [entities];
  }
  const wrong = () =>
    new Error('cunning-plan-card: "entities" must be a list of calendar entity ids or {entity, person, color, icon, name}');
  if (!Array.isArray(entities)) throw wrong();
  const entries = entities.map((item) => {
    if (typeof item === 'string' && item) return { entity: item };
    if (!item || typeof item !== 'object' || typeof item.entity !== 'string' || !item.entity) throw wrong();
    const entry = { entity: item.entity };
    for (const key of ENTRY_KEYS) {
      if (item[key] == null || item[key] === '') continue;
      if (typeof item[key] !== 'string') throw wrong();
      entry[key] = item[key];
    }
    return entry;
  });
  // A calendar listed twice would show each of its events twice.
  const seen = new Set();
  return entries.filter((entry) => !seen.has(entry.entity) && seen.add(entry.entity));
}

/** The view shown first when none is set: the list, or the first of `views`. */
export function firstView(views) {
  return views.includes('list') ? 'list' : views[0];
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
  const views = Array.isArray(config.views) && config.views.length ? config.views : [...VIEWS];
  const data = { ...CARD_DEFAULTS, ...config, views, default_view: config.default_view ?? firstView(views) };
  // The entity picker knows only ids; objects written in YAML show as theirs.
  if (Array.isArray(config.entities)) {
    data.entities = config.entities.map((item) => (typeof item === 'string' ? item : item?.entity)).filter(Boolean);
  }
  return data;
}

/**
 * The config after an edit in the editor. A first view the user took out of
 * `views` is dropped, so the card falls back to its default instead of
 * failing; an empty `views` is left for normalizeConfig to report. A
 * calendar written as an object in YAML (`previous`) keeps its object.
 */
export function editorConfig(value, previous = {}) {
  const config = { ...value };
  if (Array.isArray(config.views) && config.views.length && !config.views.includes(config.default_view)) {
    delete config.default_view;
  }
  if (Array.isArray(config.entities) && Array.isArray(previous.entities)) {
    const objects = new Map(
      previous.entities.filter((item) => item && typeof item === 'object').map((item) => [item.entity, item]),
    );
    config.entities = config.entities.map((id) => objects.get(id) ?? id);
  }
  return config;
}

/** A view's name, e.g. "Week" or "3 days". */
export function viewLabel(lang, view, daysCount = CARD_DEFAULTS.days_count) {
  return t(lang, `view_${view}`, { count: daysCount });
}

// Below this card width a narrow card's title leaves out the year (issue #97).
export const TOOLBAR_TIGHT_PX = 350;

/**
 * The toolbar of a panel layout (issue #97). `parts` are its groups in the
 * visible order, which is also the keyboard order. A narrow card keeps only
 * the views here: title and navigation are the panel's first row. `off` (one
 * calendar or `panel: off`) is the toolbar from before.
 */
export function toolbarLayout(layout) {
  if (layout === 'wide') return { parts: ['period', 'nav', 'views'] };
  if (layout === 'narrow') return { parts: ['views'] };
  return { parts: ['period', 'views', 'nav'] };
}

/** The paths of a view button's icon, drawn in the shared frame. */
export function viewButtonContent(view, daysCount) {
  if (view === 'days') return [DAYS_ICON_PATHS[daysCount] ?? DAYS_ICON_PATHS[3]];
  return VIEW_ICON_PATHS[view] ?? VIEW_ICON_PATHS.list;
}

/** The icon of a view as an inline SVG; its name is on the button. */
export function viewIcon(doc, view, daysCount) {
  const make = (tag) => (doc.createElementNS ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag));
  const svg = make('svg');
  const frame = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  };
  for (const [name, value] of Object.entries(frame)) svg.setAttribute(name, value);
  const path = (d) => {
    const node = make('path');
    node.setAttribute('d', d);
    return node;
  };
  svg.appendChild(path('M8 2v3M16 2v3'));
  const sheet = make('rect');
  for (const [name, value] of Object.entries({ x: '3', y: '4.5', width: '18', height: '17', rx: '2.5' })) {
    sheet.setAttribute(name, value);
  }
  svg.appendChild(sheet);
  for (const d of viewButtonContent(view, daysCount)) svg.appendChild(path(d));
  return svg;
}

/**
 * Whether the floating + is offered (issue #97): on a narrow card with a
 * panel, to those who may add events. It is hidden while an event, the new
 * event or a dialog is open.
 */
export function fabState({ layout, canAdd, open }) {
  const available = layout === 'narrow' && Boolean(canAdd);
  return { available, visible: available && !open };
}

// --- Page mode (issue #107, ADR-0010) ------------------------------------
// The page in the sidebar sets `card.page`; a dashboard never does, so a
// card on a dashboard stays as it was.

/** Sent on a page when the card's `covering` or `canAdd` changed (#111). */
export const PAGE_CHANGED_EVENT = 'cunning-plan-page-changed';

/** `card.page` as the card keeps it: null (a dashboard) or `{ narrow, quips? }`. */
export function pageMode(value) {
  if (!value || typeof value !== 'object') return null;
  return { narrow: Boolean(value.narrow), ...(value.quips && { quips: true }) };
}

/** The classes on the host for a page: `page`, and `page-narrow` when narrow. */
export function pageClasses(page) {
  return { page: Boolean(page), 'page-narrow': Boolean(page?.narrow) };
}

// --- Search on a page (issue #225, ADR-0010 amendment) ----------------------
// The card draws the magnifier and the search; the page owns the address
// (`…/calendar/search`) and tells the card with `card.search`.

/** Sent on a page with `detail.action`: `open`, `close` or `result` (an opened result). */
export const SEARCH_EVENT = 'cunning-plan-search';
export const SEARCH_FILENAME = 'cunning-plan-search.js';
/** The magnifier beside the view buttons: 44 px to tap, as large to see as they are. */
export const SEARCH_BUTTON_PX = 44;
const TOOLBAR_BUTTON_HEIGHT_PX = 32;
// Gap between the view buttons and the magnifier.
export const SEARCH_GAP_PX = 8;
// The least a narrow view button takes: its 22 px icon and the 1 px border.
const VIEW_BUTTON_MIN_PX = 24;

/**
 * Whether the row of `views` view buttons and the magnifier fits a card
 * `width` px wide without wrapping or scrolling; `padding` is the card's own
 * on both sides. The row itself never wraps (`.view-row`); this says that it
 * does not need to shrink its buttons below their icons either.
 */
export function viewRowFits(width, views = VIEWS.length, padding = 32) {
  const row = views * VIEW_BUTTON_MIN_PX + (views - 1) * TOOLBAR_GAP_PX + SEARCH_GAP_PX + SEARCH_BUTTON_PX;
  return row + padding <= width;
}

// --- What a page remembers on the device (issue #108, ADR-0010) -----------
// Home Assistant builds the page anew after a few minutes in the background.
// Only a page reads or writes this; a card on a dashboard never does.

export const PAGE_STORAGE_KEY = 'cunning-plan-page';
const PAGE_STORAGE_VERSION = 1;

/** The browser's storage, or null: merely reading the property can throw. */
function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * What the page stored: `{ view, hidden }`. Broken JSON, another version, a
 * storage that throws, an unknown view: each of them is left out, no error.
 */
export function readPageState(storage = browserStorage()) {
  const state = { view: null, hidden: [] };
  try {
    const data = JSON.parse(storage?.getItem(PAGE_STORAGE_KEY) ?? 'null');
    if (!data || typeof data !== 'object' || data.v !== PAGE_STORAGE_VERSION) return state;
    if (VIEWS.includes(data.view)) state.view = data.view;
    if (Array.isArray(data.hidden)) state.hidden = [...new Set(data.hidden.filter((id) => typeof id === 'string'))];
  } catch {
    // Nothing stored that we can use.
  }
  return state;
}

/**
 * Store the view and the switched-off calendars. Calendars not in `known`
 * (removed since) are dropped. Returns whether it was stored.
 */
export function writePageState({ view, hidden }, known, storage = browserStorage()) {
  try {
    const keep = [...hidden].filter((id) => known.includes(id));
    const data = { v: PAGE_STORAGE_VERSION, view: VIEWS.includes(view) ? view : null, hidden: keep };
    storage.setItem(PAGE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** The calendars switched off on this device, for the Today tab. */
export function pageHiddenCalendars(storage = browserStorage()) {
  return new Set(readPageState(storage).hidden);
}

/**
 * The calendars a page stores switched-off ones for: those it shows, and those
 * it leaves out only for now, because they are unavailable or hidden. Only a
 * calendar that is really gone is forgotten.
 */
export function rememberedCalendars(entities, hidden, hass) {
  const exists = (id) => Boolean(hass?.states?.[id] || hass?.entities?.[id]);
  return [...new Set([...entities, ...[...(hidden ?? [])].filter(exists)])];
}

// How long a page says nothing about a calendar whose events it still shows:
// reloading an integration or restarting Home Assistant is over by then.
export const LOAD_ERROR_DELAY_MS = MINUTE_MS;
// A page asks again this long after an answer that came while our integration
// was still loading.
const NOT_READY_RETRY_MS = 3000;

/**
 * What a page says about calendars that could not be loaded, or null:
 * `entities`, and `asOf` when the events of all of them are still shown, the
 * oldest time they were loaded. `failed` maps a calendar to its first failure,
 * `loadedAt` to when its shown events were loaded. A calendar without events
 * to show is named at once.
 */
export function pageLoadErrors(failed, loadedAt, now = Date.now()) {
  const entities = [...failed]
    .filter(([entity, since]) => !loadedAt.has(entity) || now - since >= LOAD_ERROR_DELAY_MS)
    .map(([entity]) => entity);
  if (!entities.length) return null;
  const kept = entities.every((entity) => loadedAt.has(entity));
  return { entities, asOf: kept ? Math.min(...entities.map((entity) => loadedAt.get(entity))) : null };
}

/** The one line of a page for `errors` (pageLoadErrors), however many there are. */
export function renderLoadErrors(doc, errors, ctx) {
  const names = errors.entities.map((entity) => calendarName(entity, ctx));
  const text =
    names.length === 1
      ? t(ctx.lang, 'load_error', { entity: names[0] })
      : t(ctx.lang, 'load_errors', { count: names.length, names: names.join(', ') });
  const line = el(doc, 'div', 'error load-errors');
  line.setAttribute('role', 'status');
  // Cut off when it does not fit; the whole text on hover.
  line.setAttribute('title', text);
  line.appendChild(el(doc, 'span', 'load-errors-text', text));
  if (errors.asOf != null) {
    const date = new Date(errors.asOf);
    const today = dayKey(date, ctx.timeZone) === dayKey(ctx.now, ctx.timeZone);
    const format = timeFormat(ctx, { ...(today ? {} : { weekday: 'short' }), hour: '2-digit', minute: '2-digit' });
    line.appendChild(el(doc, 'span', 'load-errors-time', t(ctx.lang, 'as_of', { time: format.format(date) })));
  }
  return line;
}

/** The card's own title; the head of the page has one instead (#111). */
export function cardHeader(config, page) {
  return page ? null : config?.title || null;
}

/**
 * Where the card offers "Add event": `actions` (the row below a card without
 * panel), `panel` (beside the calendar) and `fab` (the floating + of a
 * narrow card). A page has its own button, so the card shows none there.
 */
export function addButtons({ layout, canAdd, page = null }) {
  const can = Boolean(canAdd) && !page;
  return { actions: can && layout === 'off', panel: can, fab: can && layout === 'narrow' };
}

/** Whether a card `width` px wide is below TOOLBAR_TIGHT_PX; unknown is not. */
export function isTight(width) {
  return Number.isFinite(width) && width > 0 && width < TOOLBAR_TIGHT_PX;
}

export function editorSchema(
  typeOptions = [],
  { lang = 'en', views = VIEWS, daysCount = CARD_DEFAULTS.days_count } = {},
) {
  const viewOption = (value) => ({ value, label: viewLabel(lang, value, daysCount) });
  const offered = views.filter((view) => VIEWS.includes(view));
  return [
    {
      name: 'entities',
      required: true,
      // Every calendar: one that is not ours is shown read-only (ADR-0009).
      selector: { entity: { multiple: true, filter: { domain: 'calendar' } } },
    },
    { name: 'title', selector: { text: {} } },
    {
      name: 'color_by',
      selector: {
        select: { mode: 'dropdown', options: COLOR_BY.map((value) => ({ value, label: t(lang, `color_by_${value}`) })) },
      },
    },
    {
      name: 'panel',
      selector: {
        select: { mode: 'dropdown', options: PANEL.map((value) => ({ value, label: t(lang, `panel_${value}`) })) },
      },
    },
    {
      name: 'look',
      selector: {
        select: { mode: 'dropdown', options: LOOK.map((value) => ({ value, label: t(lang, `look_${value.replace('-', '_')}`) })) },
      },
    },
    {
      type: 'grid',
      name: '',
      schema: [
        { name: 'days_back', selector: { number: { min: 0, mode: 'box' } } },
        { name: 'days_ahead', selector: { number: { min: 0, mode: 'box' } } },
      ],
    },
    { name: 'types', selector: { select: { multiple: true, mode: 'dropdown', options: typeOptions } } },
    { name: 'views', selector: { select: { multiple: true, mode: 'list', options: VIEWS.map(viewOption) } } },
    {
      name: 'default_view',
      selector: { select: { mode: 'dropdown', options: (offered.length ? offered : VIEWS).map(viewOption) } },
    },
    {
      name: 'days_count',
      selector: { number: { min: DAYS_COUNT_MIN, max: DAYS_COUNT_MAX, step: 1, mode: 'box' } },
    },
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
    // A foreign calendar has no revision; any update of its state may
    // mean changed events.
    if (after.attributes?.revision === undefined) return before.last_updated !== after.last_updated;
    return before.attributes?.revision !== after.attributes?.revision;
  });
}

// --- Foreign calendars: calendar/event/subscribe (issue #126) --------------
// A foreign calendar's state often stays the same when an event in three
// weeks changes. Core's subscription sends the whole list of a period with
// every change, and also without one (docs/upstream.md), so only a list that
// differs from the one before asks for a reload. The events themselves are
// still read with GET /api/calendars, so there is one format.

export const WATCH_MESSAGE = 'calendar/event/subscribe';
// At most one reload this often, however many messages come.
export const WATCH_RELOAD_MS = 2000;

/**
 * The shown calendars to subscribe to: those not ours (`ours`: the calendars
 * of cunning_plan/config) and without `revision`, which does the job for ours.
 * A calendar without a state is gone and gets none.
 */
export function watchedCalendars(entities, hass, ours = {}) {
  return (entities ?? []).filter((entity) => {
    const state = hass?.states?.[entity];
    return Boolean(state) && !ours?.[entity] && state.attributes?.revision === undefined;
  });
}

/** What to subscribe to: every calendar for every period `{ start, end }` (Dates). */
export function watchWanted(entities, periods) {
  return entities.flatMap((entity) =>
    periods.filter(Boolean).map(({ start, end }) => ({ entity, start: start.toISOString(), end: end.toISOString() })),
  );
}

/**
 * The subscriptions of one card or tab. `sync` makes those wanted and ends the
 * others, never two for the same calendar and period; `lost` forgets all after
 * a lost connection (the connection does not make them again, `sync` does);
 * `drop` ends all. `onChange` runs at most once per WATCH_RELOAD_MS.
 */
export class CalendarWatch {
  constructor(onChange, { wait = WATCH_RELOAD_MS } = {}) {
    this._onChange = onChange;
    this._wait = wait;
    this._subs = new Map();
    this._timer = null;
  }

  /** The keys subscribed to or being subscribed to. */
  get keys() {
    return [...this._subs.keys()];
  }

  sync(connection, wanted) {
    const keys = new Map((connection?.subscribeMessage ? wanted : []).map((w) => [`${w.entity}|${w.start}|${w.end}`, w]));
    for (const [key, sub] of this._subs) {
      if (!keys.has(key) || sub.connection !== connection) this._end(key);
    }
    for (const [key, { entity, start, end }] of keys) {
      if (this._subs.has(key)) continue;
      const sub = { connection, last: undefined, unsub: null, closed: false };
      this._subs.set(key, sub);
      let promise;
      try {
        promise = connection.subscribeMessage(
          (message) => this._message(sub, message),
          { type: WATCH_MESSAGE, entity_id: entity, start, end },
          { resubscribe: false },
        );
      } catch {
        promise = Promise.reject(new Error('subscribe'));
      }
      // A failed subscription (older Home Assistant, calendar gone) stays in
      // the map, so it is not tried again for the same period: all works as
      // before, without messages.
      Promise.resolve(promise).then(
        (unsub) => {
          if (sub.closed) callQuietly(unsub);
          else sub.unsub = unsub;
        },
        () => {},
      );
    }
  }

  lost() {
    for (const sub of this._subs.values()) sub.closed = true;
    this._subs.clear();
    this._cancel();
  }

  drop() {
    for (const key of [...this._subs.keys()]) this._end(key);
    this._cancel();
  }

  _end(key) {
    const sub = this._subs.get(key);
    this._subs.delete(key);
    sub.closed = true;
    if (sub.unsub) callQuietly(sub.unsub);
  }

  _cancel() {
    clearTimeout(this._timer);
    this._timer = null;
  }

  _message(sub, message) {
    // `events: null`: the calendar could not be read, nothing is known.
    if (sub.closed || !Array.isArray(message?.events)) return;
    const list = JSON.stringify(message.events);
    const first = sub.last === undefined;
    if (list === sub.last) return;
    sub.last = list;
    // The first message is the list the card has just read.
    if (first || this._timer) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      this._onChange();
    }, this._wait);
  }
}

/** Ends a subscription; a connection already gone may refuse, which is fine. */
function callQuietly(unsub) {
  try {
    Promise.resolve(unsub?.()).catch(() => {});
  } catch {
    // The connection is closed already.
  }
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
const REPEATING = new Set(['daily', 'weekly', 'monthly', 'yearly']);
export const REPEAT_CHOICES = ['never', 'daily', 'weekly', 'monthly', 'yearly'];
const FREQS = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' };
const MAX_INTERVAL = 99;
const MAX_COUNT = 999;
const DEFAULT_COUNT = 10;
// The parts of a rule with no repetition; `ends` is never, until or count.
const NO_RULE = { weekdays: [], interval: 1, monthly: 'date', ends: 'never', until: '', count: DEFAULT_COUNT };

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

function daysInMonth(day) {
  const [y, m] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// Which of the weekdays of its month a day is: 1 to 5.
function nthOf(day) {
  return Math.ceil(Number(day.slice(8, 10)) / 7);
}

/**
 * The monthly choices a start day "YYYY-MM-DD" offers: always the date; the
 * first to fourth weekday for days 1 to 28; the last weekday for a day within
 * the last seven days of its month. A fourth that is also the last offers
 * both, a fifth only "last".
 */
export function monthlyChoices(day) {
  if (!normalizeDate(day)) return ['date'];
  const date = Number(day.slice(8, 10));
  const choices = ['date'];
  if (date <= 28) choices.push('nth');
  if (date + 7 > daysInMonth(day)) choices.push('last');
  return choices;
}

// The monthly kind a day can take: the chosen one, or the date.
function monthlyKind(kind, day) {
  return day && monthlyChoices(day).includes(kind) ? kind : 'date';
}

function wholeNumber(value, max) {
  const n = typeof value === 'number' ? value : /^\s*\d+\s*$/.test(String(value ?? '')) ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

function endsOf(form) {
  return form.ends ?? (form.until ? 'until' : 'never');
}

/** The first day "YYYY-MM-DD" of the form's event, or null. */
function formStartDay(form) {
  return form.all_day ? normalizeDate(form.start_date) : (normalizeDateTime(form.start)?.slice(0, 10) ?? null);
}

/**
 * Read a rule the form can show: daily, weekly on some days, monthly on the
 * date or on the n-th or last weekday, or yearly; every n; ending never, on a
 * day or after n times. Anything else is `custom`; it is shown as text and
 * never rewritten. UNTIL is accepted as a date or as the end of a day in
 * floating time, which is what buildRrule writes, and, with `timeZone` (Home
 * Assistant's, for a timed event), in UTC when it is exactly the end of a day
 * in that zone, which is what foreignEvent writes. Another time of day would
 * change which occurrences fall on the last day if it were rewritten.
 *
 * `day` is the start day of the event the rule belongs to, `ruleDay` the day
 * its recurrence id names. A monthly or yearly rule must match them: an
 * occurrence moved to another day, or a BYDAY of another weekday, is custom.
 * BYMONTHDAY equal to the start day (Google writes it) reads as the date.
 */
export function parseRrule(rrule, { day = null, ruleDay = null, timeZone = null } = {}) {
  if (!rrule) return { repeat: 'never', ...NO_RULE };
  const custom = { repeat: 'custom', ...NO_RULE };
  const parts = {};
  for (const part of String(rrule).split(';')) {
    const [key, value, ...rest] = part.split('=');
    if (!key || value === undefined || rest.length || key in parts) return custom;
    parts[key] = value;
  }
  const { FREQ, INTERVAL, BYDAY, BYMONTHDAY, COUNT, UNTIL, ...others } = parts;
  const repeat = Object.keys(FREQS).find((key) => FREQS[key] === FREQ);
  if (!repeat || Object.keys(others).length) return custom;
  const interval = INTERVAL === undefined ? 1 : /^\d+$/.test(INTERVAL) ? wholeNumber(INTERVAL, MAX_INTERVAL) : null;
  if (interval == null || (COUNT !== undefined && UNTIL !== undefined)) return custom;
  const rule = { repeat, ...NO_RULE, interval };
  if (UNTIL !== undefined) {
    const m = UNTIL.match(/^(\d{4})(\d{2})(\d{2})(T235959)?$/);
    const last = m ? `${m[1]}-${m[2]}-${m[3]}` : timeZone ? untilDayOfUtc(UNTIL, timeZone) : null;
    if (!last) return custom;
    rule.ends = 'until';
    rule.until = last;
  }
  if (COUNT !== undefined) {
    const count = /^\d+$/.test(COUNT) ? wholeNumber(COUNT, MAX_COUNT) : null;
    if (count == null) return custom;
    rule.ends = 'count';
    rule.count = count;
  }
  const start = normalizeDate(day);
  const anchor = normalizeDate(ruleDay) ?? start;
  if (repeat === 'daily') return BYDAY === undefined && BYMONTHDAY === undefined ? rule : custom;
  if (repeat === 'weekly') {
    if (BYDAY === undefined || BYMONTHDAY !== undefined) return custom;
    const days = BYDAY.split(',');
    if (days.some((d) => !WEEKDAYS.includes(d)) || new Set(days).size !== days.length) return custom;
    return { ...rule, weekdays: WEEKDAYS.filter((d) => days.includes(d)) };
  }
  if (repeat === 'yearly') {
    if (BYDAY !== undefined || BYMONTHDAY !== undefined) return custom;
    return start && anchor.slice(5) !== start.slice(5) ? custom : rule;
  }
  if (BYDAY !== undefined) {
    const m = BYDAY.match(/^(-1|[1-4])(MO|TU|WE|TH|FR|SA|SU)$/);
    if (!m || BYMONTHDAY !== undefined) return custom;
    const kind = m[1] === '-1' ? 'last' : 'nth';
    if (start) {
      if (weekdayOf(start) !== m[2] || !monthlyChoices(start).includes(kind)) return custom;
      if (kind === 'nth' && nthOf(start) !== Number(m[1])) return custom;
    }
    return { ...rule, monthly: kind };
  }
  if (BYMONTHDAY !== undefined && !(start && /^\d{1,2}$/.test(BYMONTHDAY) && Number(BYMONTHDAY) === Number(start.slice(8)))) {
    return custom;
  }
  return start && anchor.slice(8) !== start.slice(8) ? custom : rule;
}

/**
 * The rule for the form's repetition; '' for never. INTERVAL only above 1,
 * the monthly weekday from the start day `day`, UNTIL of DTSTART's kind.
 */
export function buildRrule(form, allDay, day = formStartDay(form)) {
  const { repeat, weekdays = [] } = form;
  if (!REPEATING.has(repeat)) return '';
  let rule = `FREQ=${FREQS[repeat]}`;
  const interval = wholeNumber(form.interval ?? 1, MAX_INTERVAL) ?? 1;
  if (interval > 1) rule += `;INTERVAL=${interval}`;
  if (repeat === 'weekly') rule += `;BYDAY=${WEEKDAYS.filter((d) => weekdays.includes(d)).join(',')}`;
  if (repeat === 'monthly') {
    const kind = monthlyKind(form.monthly, day);
    if (kind === 'nth') rule += `;BYDAY=${nthOf(day)}${weekdayOf(day)}`;
    else if (kind === 'last') rule += `;BYDAY=-1${weekdayOf(day)}`;
  }
  const ends = endsOf(form);
  if (ends === 'until' && form.until) rule += `;UNTIL=${form.until.replaceAll('-', '')}${allDay ? '' : 'T235959'}`;
  if (ends === 'count') rule += `;COUNT=${wholeNumber(form.count, MAX_COUNT) ?? DEFAULT_COUNT}`;
  return rule;
}

// Days "YYYY-MM-DD" from parts; null past the year 9999 (no calendar goes there).
function dayOf(y, m, d) {
  return y > 9999 ? null : `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
}

// The days of one period (week, month or year `index` periods after the
// start's) that the form's rule gives, in order; before the start included.
function periodDays(form, start, index) {
  const [y, m, d] = start.split('-').map(Number);
  if (form.repeat === 'weekly') {
    const monday = addDays(start, -WEEKDAYS.indexOf(weekdayOf(start)) + 7 * index);
    return WEEKDAYS.map((code, i) => (form.weekdays?.includes(code) ? addDays(monday, i) : null)).filter(Boolean);
  }
  if (form.repeat === 'yearly') {
    const year = y + index;
    // 29 February only in a leap year.
    return d <= new Date(Date.UTC(year, m, 0)).getUTCDate() ? [dayOf(year, m, d)] : [];
  }
  const months = m - 1 + index;
  const year = y + Math.floor(months / 12);
  const month = (months % 12) + 1;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const kind = monthlyKind(form.monthly, start);
  if (kind === 'date') return d <= length ? [dayOf(year, month, d)] : [];
  const first = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const want = WEEKDAYS.indexOf(weekdayOf(start));
  const firstMatch = 1 + ((want - first + 7) % 7);
  const date = kind === 'last' ? firstMatch + 7 * Math.floor((length - firstMatch) / 7) : firstMatch + 7 * (nthOf(start) - 1);
  return [dayOf(year, month, date)];
}

/**
 * The day "YYYY-MM-DD" of the `count`-th occurrence of the form's repetition
 * from its start day on, the start being the first when the rule gives it
 * (RFC 5545, 3.3.10: a day the rule does not give is not counted, as the
 * `ical` library of Local Calendar does it). Months without the date and
 * years without 29 February are skipped. Null when there is no such day.
 */
export function nthOccurrenceDay(form, count, start = formStartDay(form)) {
  if (!REPEATING.has(form.repeat) || !normalizeDate(start) || !Number.isInteger(count) || count < 1) return null;
  const interval = wholeNumber(form.interval ?? 1, MAX_INTERVAL) ?? 1;
  if (form.repeat === 'daily') {
    const day = addDays(start, (count - 1) * interval);
    return /^\d{4}-/.test(day) ? day : null;
  }
  if (form.repeat === 'weekly' && !form.weekdays?.length) return null;
  let left = count;
  // A yearly 29 February comes every 4 years at least; 999 of them fit.
  for (let index = 0; index <= 4 * MAX_COUNT * 8; index += interval) {
    for (const day of periodDays(form, start, index)) {
      if (day == null) return null;
      if (day < start) continue;
      left -= 1;
      if (!left) return day;
    }
  }
  return null;
}

// The day a recurrence id names, in `timeZone` when it is in UTC.
function ridDay(recurrenceId, timeZone) {
  const m = String(recurrenceId ?? '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  if (!m[7]) return `${m[1]}-${m[2]}-${m[3]}`;
  const instant = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return localDateTime(instant, timeZone).slice(0, 10);
}

function eventDay(event, timeZone) {
  if (event.allDay) return event.startDay ?? null;
  return event.start instanceof Date ? localDateTime(event.start, timeZone).slice(0, 10) : null;
}

/** The repetition of an event as the form reads it: from its rule, its start day and its recurrence id. */
export function eventRule(event, ctx) {
  return parseRrule(event?.rrule, {
    day: event ? eventDay(event, ctx.timeZone) : null,
    ruleDay: ridDay(event?.recurrenceId, ctx.timeZone),
    // Only a timed series ends in UTC (RFC 5545, 3.3.10).
    timeZone: event && !event.allDay ? zoneName(ctx.timeZone) : null,
  });
}

// What the user chose for the repetition, without the monthly kind: that one
// follows the start day by itself (applyFormChange).
function repetitionKey(form) {
  if (!REPEATING.has(form.repeat)) return form.repeat ?? 'never';
  const ends = endsOf(form);
  return JSON.stringify([
    form.repeat,
    wholeNumber(form.interval ?? 1, MAX_INTERVAL) ?? 1,
    form.repeat === 'weekly' ? WEEKDAYS.filter((d) => form.weekdays?.includes(d)) : [],
    ends,
    ends === 'until' ? form.until : '',
    ends === 'count' ? (wholeNumber(form.count, MAX_COUNT) ?? form.count) : null,
  ]);
}

/**
 * Whether the form changes the repetition the event had. Moving the start
 * day is none: a monthly kind that follows the new day is not the user's
 * change ("only this one" stays offered).
 */
function repetitionChanged(initial, form) {
  if (!REPEATING.has(form.repeat)) return false;
  if (repetitionKey(form) !== repetitionKey(initial)) return true;
  return form.repeat === 'monthly' && Boolean(form.monthlySet) && form.monthly !== initial.monthly;
}

/** The ordinal of a day of the month: "15th" / "15.". */
function dayOrdinal(lang, n) {
  if (lang === 'de') return `${n}.`;
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${n}${suffix}`;
}

// "the 15th" / "the third Monday" / "the last Monday" (de: "15." …).
function monthlyWhat(kind, day, ctx) {
  const lang = ctx.lang;
  if (kind === 'date') return t(lang, 'rule_month_date', { day: dayOrdinal(lang, Number(day.slice(8))) });
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Intl.DateTimeFormat(ctx.locale || lang, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
  const nth = t(lang, kind === 'last' ? 'nth_last' : `nth_${nthOf(day)}`);
  return t(lang, 'rule_month_weekday', { nth, weekday });
}

/** The options of "Monthly on" for a start day: "On the 15th", "On the third Monday", "On the last Monday". */
export function monthlyOptions(day, ctx) {
  if (!normalizeDate(day)) return [{ value: 'date', label: t(ctx.lang, 'repeat_monthly') }];
  return monthlyChoices(day).map((value) => ({
    value,
    label: t(ctx.lang, 'monthly_on', { what: monthlyWhat(value, day, ctx) }),
  }));
}

/**
 * The gray line under a repetition that leaves days out (RFC 5545): monthly
 * on the 29th to 31st, yearly on 29 February. '' otherwise.
 */
export function repeatNote(form, ctx) {
  const day = formStartDay(form);
  if (!day) return '';
  const date = Number(day.slice(8));
  if (form.repeat === 'monthly' && monthlyKind(form.monthly, day) === 'date' && date >= 29) {
    return t(ctx.lang, 'note_months_left_out', { day: dayOrdinal(ctx.lang, date) });
  }
  if (form.repeat === 'yearly' && day.slice(5) === '02-29') return t(ctx.lang, 'note_years_left_out');
  return '';
}

/**
 * The repetition in one sentence: "Every month on the third Monday, 10
 * times", "Every 2 weeks on Mon, Thu, until 31 December 2027". `rule` is what
 * parseRrule gives, `day` the start day.
 */
export function repeatSentence(rule, day, ctx) {
  const lang = ctx.lang;
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[rule.repeat];
  if (!unit) return '';
  const n = rule.interval ?? 1;
  let text = n > 1 ? t(lang, `every_n_${unit}s`, { n }) : t(lang, `every_${unit}`);
  const locale = ctx.locale || lang;
  let what = '';
  if (rule.repeat === 'weekly') {
    // German short names end in a dot ("Mo."); the sentence has none.
    what = weekdayOptions(locale)
      .filter((d) => rule.weekdays.includes(d.value))
      .map((d) => d.label.replace(/\.$/, ''))
      .join(', ');
  } else if (rule.repeat === 'monthly' && normalizeDate(day)) {
    what = monthlyWhat(monthlyKind(rule.monthly, day), day, ctx);
  } else if (rule.repeat === 'yearly' && normalizeDate(day)) {
    what = dayFormatOf(locale, { day: 'numeric', month: 'long' }).format(utcDate(day));
  }
  if (what) text = t(lang, 'rule_on', { every: text, what });
  if (rule.ends === 'count') text += t(lang, rule.count === 1 ? 'rule_once' : 'rule_count', { count: rule.count });
  if (rule.ends === 'until' && rule.until) {
    const until = dayFormatOf(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(utcDate(rule.until));
    text += t(lang, 'rule_until', { date: until });
  }
  return text;
}

function dayFormatOf(locale, options) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
}

/** Keys of the known types a calendar allows; no list means all of them. */
export function calendarTypes(calendarId, ctx) {
  const types = ctx.types ?? {};
  const allowed = ctx.calendars?.[calendarId]?.types;
  const limited = ctx.calendars?.[calendarId]?.limited ?? Boolean(allowed?.length);
  return (limited ? allowed ?? [] : Object.keys(types)).filter((key) => key in types);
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

/** Whether the user may change events of a calendar (cunning_plan/config). */
export function canControl(calendars, entity) {
  return calendars?.[entity]?.control === true;
}

/**
 * The form for a new event: the next full hour, one hour long, default type.
 * With `day` (the day a view shows, when that is not today) the same hour on
 * that day.
 */
export function newForm(calendarId, ctx, now, day = null) {
  const hour = new Date(Math.ceil(now.getTime() / HOUR_MS) * HOUR_MS);
  let start = localDateTime(hour, ctx.timeZone);
  let end = localDateTime(new Date(hour.getTime() + HOUR_MS), ctx.timeZone);
  if (day && day !== start.slice(0, 10)) {
    const nextDay = end.slice(0, 10) > start.slice(0, 10) ? 1 : 0;
    end = `${addDays(day, nextDay)}${end.slice(10)}`;
    start = `${day}${start.slice(10)}`;
  }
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
    ...NO_RULE,
    presence: 'inherit',
  };
}

/** Whether the integration knows presence (#83): its types carry the key. */
export function presenceSupported(ctx) {
  return Object.values(ctx.types ?? {}).some((type) => type && 'presence' in type);
}

/** The choices of the presence item; the first names what the type says. */
export function presenceOptions(form, ctx) {
  const lang = ctx.lang;
  const own = ctx.types?.[form.type]?.presence;
  const said = own === 'away' || own === 'home' ? t(lang, `presence_${own}`) : t(lang, 'presence_none').toLowerCase();
  return [
    { value: 'inherit', label: t(lang, 'presence_as_type', { value: said }) },
    ...['away', 'home', 'none'].map((value) => ({ value, label: t(lang, `presence_${value}`) })),
  ];
}

function presenceItem(form, ctx) {
  if (!form.type || !presenceSupported(ctx)) return [];
  return [{ name: 'presence', selector: { select: { mode: 'dropdown', options: presenceOptions(form, ctx) } } }];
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
    ...eventRule(event, ctx),
    presence: event.presenceOverride ?? 'inherit',
  };
  for (const [key, value] of Object.entries(event.fields ?? {})) {
    if (value != null) form[FIELD_PREFIX + key] = value;
  }
  return form;
}

/** The form for an event of a foreign calendar: title, times, repetition, place and description. */
export function foreignFormFromEvent(event, ctx) {
  return { ...formFromEvent(event, ctx), type: undefined, location: event.location ?? '' };
}

/**
 * The repetitions the form offers for an event. One occurrence of a series
 * cannot stop repeating (that would be a different series), and an
 * occurrence without a readable rule offers none.
 */
export function repeatChoices(event, ctx = {}) {
  if (!event?.recurrenceId) return REPEAT_CHOICES;
  return REPEATING.has(eventRule(event, ctx).repeat) ? REPEAT_CHOICES.filter((value) => value !== 'never') : [];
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
 * calendar allows only the type the event already has. `fixedTimes`: the
 * times come from a foreign calendar (ADR-0008) and are shown as a note, not
 * as inputs; the repetition is that calendar's too.
 */
export function formSchema(
  form,
  ctx,
  { calendars = [], repeat = REPEAT_CHOICES, fixedTimes = false, foreign = false } = {},
) {
  const schema = [];
  if (calendars.length > 1 && !foreign) {
    const options = calendars.map((id) => ({ value: id, label: ctx.calendars?.[id]?.name || id }));
    schema.push({ name: 'calendar', required: true, selector: { select: { mode: 'dropdown', options } } });
  }
  // A foreign calendar keeps no type, fields or presence (ADR-0011).
  if (!foreign) {
    const typeKeys = calendarTypes(form.calendar, ctx);
    if (form.type && !typeKeys.includes(form.type)) typeKeys.push(form.type);
    if (typeKeys.length > 1 || (typeKeys.length === 1 && form.type !== typeKeys[0])) {
      const options = typeKeys.map((key) => ({ value: key, label: ctx.types?.[key]?.name || key }));
      schema.push({ name: 'type', selector: { select: { mode: 'dropdown', options } } });
    }
  }
  schema.push({ name: 'summary', selector: { text: {} } });
  if (!foreign) {
    for (const field of ctx.types?.[form.type]?.fields ?? []) {
      schema.push(fieldSchema(field, form[FIELD_PREFIX + field.key]));
    }
    schema.push(...presenceItem(form, ctx));
  }
  if (fixedTimes) {
    schema.push({ name: 'description', selector: { text: { multiline: true } } });
    return schema;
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
    schema.push(...repetitionSchema(form, ctx));
  }
  if (foreign) schema.push({ name: 'location', selector: { text: {} } });
  schema.push({ name: 'description', selector: { text: { multiline: true } } });
  return schema;
}

/** The items below "Repeat": every n, the days or the monthly kind, and how it ends. */
function repetitionSchema(form, ctx) {
  if (!REPEATING.has(form.repeat)) return [];
  const lang = ctx.lang;
  const unit = t(lang, `unit_${form.repeat}`);
  const items = [
    {
      name: 'interval',
      required: true,
      selector: { number: { min: 1, max: MAX_INTERVAL, step: 1, mode: 'box', unit_of_measurement: unit } },
    },
  ];
  if (form.repeat === 'weekly') {
    const days = weekdayOptions(ctx.locale);
    items.push({ name: 'weekdays', selector: { select: { multiple: true, mode: 'list', options: days } } });
  }
  if (form.repeat === 'monthly') {
    const options = monthlyOptions(formStartDay(form), ctx);
    items.push({ name: 'monthly', required: true, selector: { select: { mode: 'dropdown', options } } });
  }
  const ends = ['never', 'until', 'count'].map((value) => ({ value, label: t(lang, `ends_${value}`) }));
  items.push({ name: 'ends', required: true, selector: { select: { mode: 'dropdown', options: ends } } });
  const kind = endsOf(form);
  if (kind === 'until') items.push({ name: 'until', required: true, selector: { date: {} } });
  if (kind === 'count') {
    items.push({ name: 'count', required: true, selector: { number: { min: 1, max: MAX_COUNT, step: 1, mode: 'box' } } });
  }
  return items;
}

/** The label of a form item: a field's own name, or the card's text. */
export function formLabel(item, ctx, form) {
  if (item.name.startsWith(FIELD_PREFIX)) {
    const key = item.name.slice(FIELD_PREFIX.length);
    return ctx.types?.[form.type]?.fields?.find((f) => f.key === key)?.name || key;
  }
  if (item.name === 'location') return t(ctx.lang, 'details_location');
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
  if (form.repeat === 'monthly') {
    // The kind follows a new start day; the same day with another kind is the user's choice.
    const day = formStartDay(form);
    if (day === formStartDay(previous) && previous.repeat === 'monthly' && form.monthly !== previous.monthly) {
      form.monthlySet = true;
    }
    form.monthly = monthlyKind(form.monthly, day);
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
  if (!REPEATING.has(form.repeat)) return null;
  if (wholeNumber(form.interval ?? 1, MAX_INTERVAL) == null) return 'error_interval';
  if (form.repeat === 'weekly' && !form.weekdays?.length) return 'error_weekdays';
  const ends = endsOf(form);
  if (ends === 'until' && !normalizeDate(form.until)) return 'error_until_missing';
  if (ends === 'until' && form.until < startDay) return 'error_until';
  if (ends === 'count' && wholeNumber(form.count, MAX_COUNT) == null) return 'error_count';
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
  const location = clean(form.location);
  if (location) data.location = location;
  if (REPEATING.has(form.repeat)) data.rrule = buildRrule(form, form.all_day);
  if (form.type) data.event_type = form.type;
  const fields = {};
  for (const key of typeFieldKeys(form.type, ctx)) {
    const value = clean(form[FIELD_PREFIX + key]);
    if (value != null) fields[key] = value;
  }
  if (Object.keys(fields).length) data.fields = fields;
  if (form.type && form.presence && form.presence !== 'inherit' && presenceSupported(ctx)) data.presence = form.presence;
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
  const repeatChanged = repetitionChanged(initial, form);
  const rule = buildRrule(form, form.all_day);
  if (repeatChanged) data.rrule = rule;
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
  const presence = form.presence ?? 'inherit';
  if (form.type && presenceSupported(ctx) && presence !== (initial.presence ?? 'inherit')) data.presence = presence;
  const result = { data, timesChanged, repeatChanged };
  if (repeatChanged && fromThisDay(initial, form)) result.futureOnly = true;
  // A monthly or yearly rule tied to the start day follows the series to a
  // new day; the server cannot move it by itself (SeriesDayError). Only for
  // the following ones: one occurrence keeps the series' rule.
  const day = formStartDay(form);
  if (!repeatChanged && timesChanged && (form.repeat === 'monthly' || form.repeat === 'yearly')) {
    if (day !== formStartDay(initial) && rule !== event?.rrule) result.follow = rule;
  }
  const count = countLine(initial, form);
  if (repeatChanged && count) result.count = count;
  return result;
}

// Whether the new rule is derived from this occurrence's day, so that it
// cannot stand for the series from its first day: monthly or yearly newly
// chosen, another monthly kind, or another count.
function fromThisDay(initial, form) {
  if ((form.repeat === 'monthly' || form.repeat === 'yearly') && form.repeat !== initial.repeat) return true;
  if (form.repeat === 'monthly' && form.monthlySet && form.monthly !== initial.monthly) return true;
  return countLine(initial, form) === 'from_here';
}

// How a count the form sends is read when it splits a series (case 5 of
// #224): "total" when it is the stored one, "from_here" otherwise.
function countLine(initial, form) {
  if (!REPEATING.has(form.repeat) || endsOf(form) !== 'count') return null;
  const count = wholeNumber(form.count, MAX_COUNT);
  return endsOf(initial) === 'count' && count === initial.count ? 'total' : 'from_here';
}

/**
 * The gray line at the scope question when a rule ends after n times: the
 * stored count keeps the total, another one counts from this event. For a
 * foreign calendar foreignChanges decides which one is true.
 */
export function countNote(change, form, ctx) {
  if (!change?.count) return '';
  const count = wholeNumber(form.count, MAX_COUNT) ?? form.count;
  const key = change.count === 'total' ? 'count_total' : 'count_from_here';
  return t(ctx.lang, key, { count });
}

/**
 * Which events of a series a save or delete may apply to. "All" cannot take
 * new times: the card only knows this occurrence's times, not the series'
 * start. "Only this one" cannot take a new repetition, and a rule taken from
 * this occurrence's day (`futureOnly`) only applies from here.
 */
/**
 * The event whose series decides the scope question of an edit or deletion:
 * the first target that is an occurrence, else the opened event. A merged
 * event may open on a single event while another calendar's member repeats;
 * without a scope that member's call would carry no `recurrence_id` and
 * change its whole series.
 */
export function scopeEvent(event, targets = []) {
  return targets.find((target) => target?.recurrenceId) ?? event;
}

export function scopeChoices(event, { timesChanged = false, repeatChanged = false, futureOnly = false } = {}) {
  if (!event?.recurrenceId) return [];
  if (futureOnly) return [SCOPE_FUTURE];
  const scopes = [];
  if (!repeatChanged) scopes.push(SCOPE_THIS);
  scopes.push(SCOPE_FUTURE);
  if (!timesChanged) scopes.push(SCOPE_ALL);
  return scopes;
}

/** The data of a save for `scope`: a rule that follows a new day goes along, except for one occurrence. */
export function scopedData(pending, scope) {
  if (!pending.follow || scope === SCOPE_THIS) return pending.data;
  return { ...pending.data, rrule: pending.follow };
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
 * The progress buttons the card chooses to offer (the actions allow more):
 * a planned event can be started or skipped, a running one finished. Done
 * and skipped ones have none; untyped and new events neither.
 */
export function lifecycleActions(event, now = new Date(), typeDef) {
  if (!event?.uid) return [];
  const state = progressState(event, now, typeDef);
  if (state === 'planned' || state === 'not_recorded') return ['start', 'skip'];
  if (state === 'running' || state === 'overrun') return ['finish'];
  return [];
}

/**
 * The note of an edit form whose times come from a foreign calendar: which
 * one, and the times. Null when the event has no `source`.
 */
export function fixedTimesNote(event, ctx) {
  if (!event?.source) return null;
  const range = event.allDay ? t(ctx.lang, 'all_day') : formatRange(event.start, event.end, ctx);
  return t(ctx.lang, 'times_from', { calendar: calendarName(event.source.calendar, ctx), range });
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

/**
 * The title of the dialog: what it does, and whether for everyone. A deletion
 * that failed shows the form, where the event can be edited again.
 */
export function editHeading(edit, lang) {
  const action = edit.start === 'delete' && edit.mode !== 'edit' ? 'delete' : edit.event ? 'edit_event' : 'new_event';
  const text = t(lang, action);
  return edit.targets.length > 1 ? t(lang, 'for_everyone', { action: text }) : text;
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
  if (isNotLoaded(err)) return t(lang, 'error_not_loaded');
  if (isConnectionLost(err)) return t(lang, 'error_connection_lost');
  const message = typeof err === 'string' ? err : (err?.message ?? err?.error?.message);
  return message || t(lang, 'error_unknown');
}

/**
 * The message of a failed call behind "Not saved:" or "Not deleted:" (`wrap`).
 * After a lost connection nobody knows that, so the message stands alone.
 */
export function refusedText(err, lang, wrap) {
  const message = errorText(err, lang);
  return isConnectionLost(err) ? message : wrap(message);
}

// What every page command answers, before it changes anything, while the
// integration reloads (websocket_api.py `_not_loaded`). Sending it again is safe.
export const NOT_LOADED_MESSAGE = 'Cunning Plan is not loaded';

// home-assistant-js-websocket rejects a command cut off by a lost connection
// with this number (ERR_CONNECTION_LOST); some paths use an Error with the
// text. The command may already have run, so it is never sent again.
export const ERR_CONNECTION_LOST = 3;

export function isConnectionLost(err) {
  if (err === ERR_CONNECTION_LOST) return true;
  const message = typeof err === 'string' ? err : (err?.message ?? err?.error?.message);
  return message === 'Connection lost';
}

export function isNotLoaded(err) {
  const message = typeof err === 'string' ? err : (err?.message ?? err?.error?.message);
  return message === NOT_LOADED_MESSAGE && (err?.code === undefined || err.code === 'not_found');
}

/**
 * Send a page command (`send` = hass.callWS). When it is refused because the
 * integration reloads, ask cunning_plan/config until it answers with
 * `settings` again and send the same message once more; at most two sends.
 * Any other error, and a second refusal, is thrown as it came.
 */
export async function sendRetrying(
  send,
  message,
  { timeout = TYPE_WAIT_MS, interval = TYPE_POLL_MS, sleep = (ms) => new Promise((done) => setTimeout(done, ms)), now = () => Date.now() } = {},
) {
  try {
    return await send(message);
  } catch (error) {
    if (!isNotLoaded(error)) throw error;
    const until = now() + timeout;
    for (;;) {
      try {
        if ((await send({ type: `${DOMAIN}/config` }))?.settings) break;
      } catch {
        // The reload may cut the command off; ask again.
      }
      if (now() + interval >= until) throw error;
      await sleep(interval);
    }
    return send(message);
  }
}

// --- Quick new event (issue #66) -------------------------------------------
// ADR-0009: a tap on an empty place presets day and time; who, what and when
// are chosen by buttons. One event per chosen calendar with equal title and
// times, so they merge into one block. Times are the floating local times the
// calendar stores, like those of the form.

export const QUICK_STEP_MINUTES = 15;
export const QUICK_LENGTHS = Object.freeze([30, 60, 120]);
export const QUICK_DEFAULT_MINUTES = 60;
export const QUICK_DAYS = 3;
const TAP_ROUND_MINUTES = 30;
// A pointer that moved this far between down and click scrolled, it did not tap.
export const TAP_SLOP_PX = 10;
export const QUICK_MORE_ID = 'quick-more';
// Home Assistant's command for a foreign calendar; it answers without a uid.
export const FOREIGN_CREATE = 'calendar/event/create';
// A foreign calendar may report a new event late; one more reload after this.
export const FOREIGN_RELOAD_MS = 5000;

/**
 * The wall-clock minute of a tap `y` px below the top of a day column
 * `height` px high, rounded down to the half hour. The grid is wall-clock
 * time (0 … 24 h, also on a day with a clock change), so no zone is needed.
 * The last half hour is the latest start.
 */
export function tapMinutes(y, height) {
  if (!(height > 0) || !Number.isFinite(y)) return null;
  const minutes = Math.floor(((y / height) * DAY_MINUTES) / TAP_ROUND_MINUTES) * TAP_ROUND_MINUTES;
  return Math.min(Math.max(minutes, 0), DAY_MINUTES - TAP_ROUND_MINUTES);
}

/** True unless the pointer moved (a scroll) or was cancelled between down and click. */
export function isTap(down, up) {
  if (!down) return true;
  if (down.cancelled || !up) return false;
  return Math.hypot(up.x - down.x, up.y - down.y) <= TAP_SLOP_PX;
}

const pad2 = (n) => String(n).padStart(2, '0');

function localParts(local) {
  const [day, time = '00:00:00'] = local.split(' ');
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm, ss = 0] = time.split(':').map(Number);
  return [y, m - 1, d, hh, mm, ss];
}

/** A floating local time `minutes` later (or earlier), by the wall clock. */
export function addLocalMinutes(local, minutes) {
  const [y, m, d, hh, mm, ss] = localParts(local);
  return new Date(Date.UTC(y, m, d, hh, mm + minutes, ss)).toISOString().slice(0, 19).replace('T', ' ');
}

/** "YYYY-MM-DD HH:MM:00" at `minutes` after midnight of `day`. */
export function dayTime(day, minutes) {
  return `${day} ${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`;
}

function zoneName(timeZone) {
  return timeZone || new Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * A wall-clock time of zone `from` as the wall-clock time of zone `to`. The
 * grid shows the user's zone, the calendar stores the server's; mostly both
 * are the same and the time stays as it is.
 */
export function shiftZone(local, from, to) {
  if (zoneName(from) === zoneName(to)) return local;
  const guess = Date.UTC(...localParts(local));
  let instant = guess - offsetMs(new Date(guess), from);
  instant = guess - offsetMs(new Date(instant), from);
  return localDateTime(new Date(instant), to);
}

/** Whether a calendar is one of ours (it is in the answer of cunning_plan/config). */
export function isOwnCalendar(entity, ctx) {
  return Boolean(ctx.calendars?.[entity]);
}

/**
 * The shown foreign calendars a new event may go to (ADR-0011): the user may
 * control them and the entity supports creating (`supported_features` bit 1,
 * CalendarEntityFeature.CREATE_EVENT; a missing attribute means no).
 */
export function writableForeign(entities, ctx) {
  return (entities ?? []).filter(
    (entity) =>
      !isOwnCalendar(entity, ctx) &&
      ctx.foreign?.[entity]?.control === true &&
      (Number(ctx.hass?.states?.[entity]?.attributes?.supported_features) & FEATURE_CREATE_EVENT) !== 0,
  );
}

const FEATURE_CREATE_EVENT = 1;
const FEATURE_DELETE_EVENT = 2;
// Home Assistant's own command to delete from a foreign calendar (ADR-0011).
export const FOREIGN_DELETE = 'calendar/event/delete';

/**
 * Whether the user may delete this event of a foreign calendar: it has a
 * `uid`, the user may control the calendar and the entity supports deleting
 * (`supported_features` bit 2, CalendarEntityFeature.DELETE_EVENT).
 */
export function foreignDeletable(member, ctx) {
  return Boolean(
    member?.uid &&
      !isOwnCalendar(member.entity, ctx) &&
      ctx.foreign?.[member.entity]?.control === true &&
      (Number(ctx.hass?.states?.[member.entity]?.attributes?.supported_features) & FEATURE_DELETE_EVENT) !== 0,
  );
}

const FEATURE_UPDATE_EVENT = 4;
// Home Assistant's own command to change an event of a foreign calendar (ADR-0011).
export const FOREIGN_UPDATE = 'calendar/event/update';

/**
 * Whether the user may change this event of a foreign calendar: it has a
 * `uid`, the user may control the calendar and the entity supports changing
 * (`supported_features` bit 4, CalendarEntityFeature.UPDATE_EVENT).
 */
export function foreignChangeable(member, ctx) {
  return Boolean(
    member?.uid &&
      !isOwnCalendar(member.entity, ctx) &&
      ctx.foreign?.[member.entity]?.control === true &&
      (Number(ctx.hass?.states?.[member.entity]?.attributes?.supported_features) & FEATURE_UPDATE_EVENT) !== 0,
  );
}

/**
 * The gray line of an event of a foreign calendar that the user may control
 * but that cannot be changed (Google): what the calendar can do instead. An
 * empty string when nothing is said: a calendar of ours, no right, or a
 * calendar that can neither create nor delete.
 */
export function foreignLimit(member, ctx) {
  if (!member || isOwnCalendar(member.entity, ctx) || ctx.foreign?.[member.entity]?.control !== true) return '';
  const features = Number(ctx.hass?.states?.[member.entity]?.attributes?.supported_features) || 0;
  if (features & FEATURE_UPDATE_EVENT) return '';
  const key = { 1: 'foreign_only_c', 2: 'foreign_only_d', 3: 'foreign_only_cd' }[features & 3];
  if (!key) return '';
  const platform = String(ctx.hass?.entities?.[member.entity]?.platform ?? '')
    .replace(/_/g, ' ')
    .replace(/^./, (first) => first.toUpperCase());
  return t(ctx.lang, key, { platform: platform || t(ctx.lang, 'platform_generic') });
}

/** The one member of a shown event Edit acts on when none of ours is: a single changeable foreign event. */
export function foreignEditTarget(event, ctx) {
  const members = membersOf(event);
  return members.length === 1 && foreignChangeable(members[0], ctx) ? members[0] : null;
}

/** The foreign event that leads a typed event and may be changed: the button in the note of "Times come from". */
export function sourceLeader(event, ctx) {
  if (!event?.source) return null;
  const foreign = (ctx.all ?? []).flatMap(membersOf).filter((member) => !isOwnCalendar(member.entity, ctx));
  const leader = sourceCopy(event, foreign);
  return leader && foreignChangeable(leader, ctx) ? leader : null;
}

/**
 * The `event` of `calendar/event/update`: the whole event, as the form shows
 * it, so unchanged values go along. A repetition the form cannot show, or
 * one the user did not touch, is sent as it was stored; one occurrence ("only
 * this one") carries no repetition. A monthly or yearly rule follows a new
 * start day.
 */
export function foreignUpdateEvent(form, event, ctx, scope = null) {
  const custom = form.repeat === 'custom';
  const data = foreignEvent({ ...form, repeat: custom ? 'never' : form.repeat }, ctx);
  data.summary = data.summary ?? '';
  delete data.rrule;
  if (scope === SCOPE_THIS) return data;
  if (custom) {
    if (event?.rrule) data.rrule = event.rrule;
    return data;
  }
  if (!REPEATING.has(form.repeat)) return data;
  const stored = event?.rrule ? formFromEvent(event, ctx) : null;
  const changed = !stored || repetitionChanged(stored, form);
  const untouched =
    !changed && (formStartDay(form) === formStartDay(stored) || (form.repeat !== 'monthly' && form.repeat !== 'yearly'));
  // A rule that only follows a new start day keeps its count, like the stored one.
  data.rrule = untouched ? event.rrule : foreignEvent(changed ? foreignCountForm(form, scope) : form, ctx).rrule;
  return data;
}

/**
 * A new repetition for "this and future ones" of a foreign series that ends
 * after n times ends on the day of the n-th one from this event on instead.
 * Local Calendar takes COUNT of such a split as the total of the whole series
 * (`ical`'s store subtracts the earlier ones), another calendar may not: a
 * last day means the same to all of them (issue #237).
 */
function foreignCountForm(form, scope) {
  if (scope !== SCOPE_FUTURE || endsOf(form) !== 'count') return form;
  const last = nthOccurrenceDay(form, wholeNumber(form.count, MAX_COUNT) ?? DEFAULT_COUNT);
  return last ? { ...form, ends: 'until', until: last } : form;
}

/** The calls that change the foreign `targets` with the form; `scope` for a series. */
export function foreignUpdateCalls(targets, form, ctx, scope = null) {
  return targets.map((target) => ({
    entity: target.entity,
    service: FOREIGN_UPDATE,
    data: withScope({ event: foreignUpdateEvent(form, target, ctx, scope) }, target, scope),
  }));
}

/**
 * Which events of a foreign series a save may change. Never "all": without
 * `recurrence_id` the command takes this occurrence's start as the series'
 * start (Local Calendar), and the earlier occurrences would be gone. The card
 * does not know the series' start; Home Assistant's own editor offers no
 * "all" either.
 */
export function foreignScopeChoices(event, change) {
  return scopeChoices(event, change).filter((scope) => scope !== SCOPE_ALL);
}

/** What a save of the form of a foreign event changes; `changed` is false when nothing did. */
export function foreignChanges(initial, form, event, ctx) {
  const change = updateChanges(initial, form, event, ctx);
  const place = (clean(form.location) ?? '') !== (clean(initial.location) ?? '');
  const result = { ...change, changed: place || Object.keys(change.data).length > 0 };
  // A new repetition counts from this event on (foreignCountForm); an
  // untouched one is sent as stored, and Home Assistant keeps its total.
  delete result.count;
  if (REPEATING.has(form.repeat) && endsOf(form) === 'count') {
    if (change.repeatChanged) result.count = 'from_here';
    else if (endsOf(initial) === 'count') result.count = 'total';
  }
  return result;
}

/** The members of a shown event Delete may act on: ours that we may change, and deletable foreign ones. */
export function deleteTargets(event, ctx) {
  const own = eventTargets(event, ctx);
  return membersOf(event).filter((member) => own.includes(member) || foreignDeletable(member, ctx));
}

/** The websocket message of a call; a foreign deletion is Home Assistant's own command. */
export function callMessage(call) {
  if (call.service === FOREIGN_DELETE || call.service === FOREIGN_UPDATE) return { type: call.service, entity_id: call.entity, ...call.data };
  return serviceMessage(call.service, call.entity, call.data);
}

/**
 * What the delete dialog says for `targets`, of which `picked` (a Set of
 * entities) are deleted. One foreign calendar names itself; a merged event
 * lists its calendars as `choices`, foreign ones off at first. `note` says
 * that a linked event of ours stays, for the foreign events that go.
 */
export function deletePrompt(event, targets, picked, scoping, ctx) {
  const foreign = targets.filter((target) => !isOwnCalendar(target.entity, ctx));
  const title = event.summary ?? '';
  const scope = scoping ? ` ${t(ctx.lang, 'scope_delete')}` : '';
  const result = { text: t(ctx.lang, scoping ? 'scope_delete' : 'confirm_delete'), choices: [], note: '' };
  if (!foreign.length) return result;
  if (targets.length > 1) {
    result.text = t(ctx.lang, 'delete_from', { title }) + scope;
    result.choices = targets.map((target) => ({
      entity: target.entity,
      name: calendarName(target.entity, ctx),
      on: picked.has(target.entity),
    }));
  } else {
    result.text = t(ctx.lang, 'delete_foreign', { title, calendar: calendarName(foreign[0].entity, ctx) }) + scope;
  }
  const going = targets.filter((target) => picked.has(target.entity));
  const all = [...(ctx.all ?? []).flatMap(membersOf), ...targets];
  const followers = new Set();
  for (const member of going) {
    if (isOwnCalendar(member.entity, ctx)) continue;
    for (const other of all) {
      if (
        other.source &&
        other.source.calendar === member.entity &&
        other.source.uid === member.uid &&
        (other.source.recurrence_id == null || other.source.recurrence_id === member.recurrenceId) &&
        !going.some((gone) => gone.entity === other.entity && gone.uid === other.uid)
      ) {
        followers.add(calendarName(other.entity, ctx));
      }
    }
  }
  if (followers.size) result.note = t(ctx.lang, 'delete_linked_note', { people: [...followers].join(', ') });
  return result;
}

/** Keys of the types every chosen calendar of ours allows, and the card shows (`ctx.only`). */
export function commonTypes(allChosen, ctx) {
  // A foreign calendar keeps no type.
  const chosen = allChosen.filter((id) => isOwnCalendar(id, ctx));
  if (!chosen.length) return [];
  const [first, ...rest] = chosen.map((id) => calendarTypes(id, ctx));
  const only = ctx.only?.length ? new Set(ctx.only) : null;
  return first.filter((key) => rest.every((list) => list.includes(key)) && (!only || only.has(key)));
}

// The type a choice of calendars starts with: the current one if all allow
// it, else their common default type, else the only one offered.
function quickType(allChosen, ctx, current) {
  const chosen = allChosen.filter((id) => isOwnCalendar(id, ctx));
  const offered = commonTypes(chosen, ctx);
  if (current && offered.includes(current)) return current;
  const defaults = new Set(chosen.map((id) => ctx.calendars?.[id]?.default_type));
  const [preset] = defaults;
  if (defaults.size === 1 && offered.includes(preset)) return preset;
  return offered.length === 1 ? offered[0] : undefined;
}

/**
 * The planned length in minutes of the last event of `type` among `events`
 * (the loaded ones), else one hour. All-day events do not count.
 */
export function presetLength(events, type) {
  let last = null;
  for (const event of events ?? []) {
    if (!type || event.type !== type || event.allDay) continue;
    if (!last || event.start > last.start) last = event;
  }
  if (!last) return QUICK_DEFAULT_MINUTES;
  const minutes = Math.round(((last.plannedEnd ?? last.end) - (last.plannedStart ?? last.start)) / MINUTE_MS);
  return minutes > 0 ? minutes : QUICK_DEFAULT_MINUTES;
}

/** What names an event of a foreign calendar among the offers. */
export function offerKey(event) {
  return `${event.entity}|${event.uid}|${event.recurrenceId ?? ''}`;
}

/**
 * The events a new one may take over: of the shown foreign calendars, in the
 * shown period (`events`: the loaded ones of the calendars switched on), and
 * not linked with an event of ours yet.
 */
export function takeOverOffers(events, ctx) {
  return (events ?? [])
    .filter((event) => event.uid && !typedIn(ctx, event) && !isSourceOf(event, events))
    .sort(compareEvents);
}

/**
 * A new quick event. `calendars`: the calendars the user may add to, ours
 * first, then foreign ones; the first of ours that is switched on is chosen,
 * a foreign one only when there is none of ours (ADR-0011). `start`: floating
 * local time. `ctx.events` gives the preset length.
 */
export function newQuick(calendars, ctx, start, hidden = new Set()) {
  const ours = calendars.filter((id) => isOwnCalendar(id, ctx));
  const pool = ours.length ? ours : calendars;
  const chosen = [pool.find((id) => !hidden.has(id)) ?? pool[0]];
  const type = quickType(chosen, ctx);
  return {
    calendars,
    chosen,
    type,
    fields: {},
    presence: 'inherit',
    baseDay: start.slice(0, 10),
    start,
    length: presetLength(ctx.events, type),
    lengthSet: false,
    allDay: false,
    endDate: start.slice(0, 10),
    repeat: 'never',
    ...NO_RULE,
    summary: '',
    location: '',
    description: '',
    more: false,
    source: null,
    busy: false,
    error: '',
    note: '',
    newType: null,
  };
}

// Acts that change only a text the input already shows: no redraw.
export const QUICK_TEXT_ACTS = new Set([
  'summary',
  'location',
  'description',
  'field-text',
  'nt-name',
  'nt-icon',
  'nt-color',
]);

/**
 * The quick event after one change (`act`, `value`, and `key` for a field).
 * `ctx.offers` holds what may be taken over, `ctx.events` the loaded events.
 */
export function quickChange(previous, { act, value, key }, ctx) {
  const quick = { ...previous, fields: { ...previous.fields } };
  const day = quick.start.slice(0, 10);
  switch (act) {
    case 'who': {
      const chosen = new Set(quick.chosen);
      if (chosen.has(value)) chosen.delete(value);
      else chosen.add(value);
      quick.chosen = quick.calendars.filter((id) => chosen.has(id));
      // A link belongs to an event of ours: without one nothing is taken over.
      if (!quick.chosen.some((id) => isOwnCalendar(id, ctx))) quick.source = null;
      const type = quickType(quick.chosen, ctx, quick.type);
      if (type !== quick.type) return quickChange(quick, { act: 'type', value: type ?? null }, ctx);
      break;
    }
    case 'type': {
      quick.type = value && value !== previous.type ? value : undefined;
      const keep = new Set(typeFieldKeys(quick.type, ctx));
      for (const name of Object.keys(quick.fields)) if (!keep.has(name)) delete quick.fields[name];
      if (!quick.lengthSet) quick.length = presetLength(ctx.events, quick.type);
      break;
    }
    case 'day':
      if (normalizeDate(value)) {
        quick.start = `${value}${quick.start.slice(10)}`;
        if (quick.endDate < value) quick.endDate = value;
      }
      break;
    case 'step':
      quick.start = addLocalMinutes(quick.start, Number(value) * QUICK_STEP_MINUTES);
      break;
    case 'time':
      if (/^\d{2}:\d{2}$/.test(value ?? '')) quick.start = `${day} ${value}:00`;
      break;
    case 'length':
      quick.length = Number(value);
      quick.lengthSet = true;
      break;
    case 'end': {
      if (!/^\d{2}:\d{2}$/.test(value ?? '')) break;
      const [h, m] = value.split(':').map(Number);
      const [, , , hh, mm] = localParts(quick.start);
      let minutes = h * 60 + m - (hh * 60 + mm);
      // An end at or before the start is on the next day.
      if (minutes <= 0) minutes += DAY_MINUTES;
      quick.length = minutes;
      quick.lengthSet = true;
      break;
    }
    case 'all_day':
      quick.allDay = !quick.allDay;
      if (quick.endDate < day) quick.endDate = day;
      break;
    case 'end_date':
      if (normalizeDate(value)) quick.endDate = value;
      break;
    case 'repeat':
      quick.repeat = REPEATING.has(value) ? value : 'never';
      if (quick.repeat === 'weekly' && !quick.weekdays.length) quick.weekdays = [weekdayOf(day)];
      break;
    case 'weekday':
      quick.weekdays = quick.weekdays.includes(value)
        ? quick.weekdays.filter((d) => d !== value)
        : WEEKDAYS.filter((d) => d === value || quick.weekdays.includes(d));
      break;
    case 'until':
      quick.until = normalizeDate(value) ?? '';
      if (quick.until) quick.ends = 'until';
      break;
    case 'interval':
      quick.interval = wholeNumber(value, MAX_INTERVAL) ?? value;
      break;
    case 'monthly':
      quick.monthly = monthlyKind(value, day);
      break;
    case 'ends':
      quick.ends = ['never', 'until', 'count'].includes(value) ? value : 'never';
      break;
    case 'count':
      quick.count = wholeNumber(value, MAX_COUNT) ?? value;
      break;
    case 'field':
    case 'field-text':
      if (value == null || value === '') delete quick.fields[key];
      else quick.fields[key] = value;
      break;
    case 'presence':
      quick.presence = value;
      break;
    case 'summary':
    case 'location':
    case 'description':
      quick[act] = value ?? '';
      break;
    case 'nt-open':
      quick.note = '';
      quick.newType = quick.newType ?? { name: '', icon: '', color: '', query: '', off: [], busy: false, error: '' };
      break;
    case 'nt-cancel':
      quick.newType = null;
      break;
    case 'nt-query':
      if (quick.newType) quick.newType = { ...quick.newType, query: value ?? '' };
      break;
    case 'nt-allow':
      // `off` lists the calendars whose switch is turned off; all start on.
      if (quick.newType) {
        const off = quick.newType.off;
        quick.newType = { ...quick.newType, off: off.includes(value) ? off.filter((id) => id !== value) : [...off, value] };
      }
      break;
    case 'nt-name':
    case 'nt-icon':
    case 'nt-color':
      if (quick.newType) quick.newType = { ...quick.newType, [act.slice(3)]: value ?? '' };
      break;
    case 'more':
      quick.more = !quick.more;
      break;
    case 'source': {
      const offer = (ctx.offers ?? []).find((event) => offerKey(event) === value);
      const before = previous.source;
      if (!offer || (before && offerKey(before) === value)) {
        quick.source = null;
        break;
      }
      quick.source = offer;
      // What the last offer preset gives way; what the user typed stays.
      if (!clean(quick.summary) || quick.summary === before?.summary) quick.summary = offer.summary;
      if (!clean(quick.location) || quick.location === before?.location) quick.location = offer.location ?? '';
      if (offer.allDay) {
        quick.allDay = true;
        quick.start = `${offer.startDay}${quick.start.slice(10)}`;
        quick.endDate = addDays(offer.endDay, -1);
      } else {
        quick.allDay = false;
        quick.start = localDateTime(offer.start, ctx.timeZone);
        quick.length = Math.max(1, Math.round((offer.end - offer.start) / MINUTE_MS));
      }
      break;
    }
    default:
      return previous;
  }
  return quick;
}

/** The quick event as the form of the dialog, for formError and createData. */
export function quickForm(quick, ctx) {
  const source = quick.source;
  let times;
  if (source && !source.allDay) {
    times = {
      all_day: false,
      start: localDateTime(source.start, ctx.timeZone),
      end: localDateTime(source.end, ctx.timeZone),
    };
  } else if (source) {
    times = { all_day: true, start_date: source.startDay, end_date: addDays(source.endDay, -1) };
  } else if (quick.allDay) {
    times = { all_day: true, start_date: quick.start.slice(0, 10), end_date: quick.endDate };
  } else {
    times = { all_day: false, start: quick.start, end: addLocalMinutes(quick.start, quick.length) };
  }
  const form = {
    type: quick.type,
    summary: quick.summary,
    description: quick.description,
    location: quick.location,
    ...times,
    // The times of a linked event are the foreign calendar's (ADR-0008).
    repeat: source ? 'never' : quick.repeat,
    weekdays: quick.weekdays,
    interval: quick.interval,
    monthly: quick.monthly,
    ends: quick.ends,
    until: quick.until,
    count: quick.count,
    presence: quick.presence,
  };
  for (const [key, value] of Object.entries(quick.fields)) form[FIELD_PREFIX + key] = value;
  return form;
}

/** The text key of what keeps the quick event from being saved, or null. */
export function quickError(quick, ctx) {
  if (!quick.chosen.length) return 'error_who';
  if (!clean(quick.summary)) {
    // A foreign calendar has no type that could stand for the title.
    if (quick.chosen.some((id) => !isOwnCalendar(id, ctx))) return 'error_title';
    if (!quick.type) return 'error_what';
  }
  return formError(quickForm(quick, ctx));
}

/** `HH:MM` offset text of a zone at an instant: "+02:00". */
function offsetText(date, timeZone) {
  const minutes = Math.round(offsetMs(date, timeZone) / 60000);
  const sign = minutes < 0 ? '-' : '+';
  return `${sign}${pad2(Math.floor(Math.abs(minutes) / 60))}:${pad2(Math.abs(minutes) % 60)}`;
}

// The instant of a floating local time in a zone, as startOfDay finds it.
function zonedInstant(local, timeZone) {
  const guess = Date.UTC(...localParts(local));
  let instant = guess - offsetMs(new Date(guess), timeZone);
  instant = guess - offsetMs(new Date(instant), timeZone);
  return new Date(instant);
}

/** A floating local time with the offset of the zone at that time: "2027-03-28T10:00:00+02:00". */
export function withOffset(local, timeZone) {
  const zone = zoneName(timeZone);
  return `${local.replace(' ', 'T')}${offsetText(zonedInstant(local, zone), zone)}`;
}

/** The UNTIL of a timed foreign series ending on `day`: the end of that day in the zone, in UTC. */
function utcUntil(day, timeZone) {
  const last = zonedInstant(`${day} 23:59:59`, zoneName(timeZone));
  return `${last.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

/** The last day of a UTC UNTIL, if it is exactly what utcUntil writes for it; else null. */
function untilDayOfUtc(until, timeZone) {
  const m = until.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (!m) return null;
  const instant = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  const day = localDateTime(instant, zoneName(timeZone)).slice(0, 10);
  return utcUntil(day, timeZone) === until ? day : null;
}

/**
 * The `event` of `calendar/event/create` for the form (docs/upstream.md:
 * dtstart, dtend, summary, description, location, rrule). A timed event
 * carries the offset of Home Assistant's zone; an all-day one has dates, the
 * end the day after the last. With a zoned start a repetition must end in UTC
 * (RFC 5545, 3.3.10), so the last day's end is converted.
 */
export function foreignEvent(form, ctx) {
  const times = formTimes(form);
  const event = form.all_day
    ? { dtstart: times.start_date, dtend: times.end_date }
    : { dtstart: withOffset(times.start_date_time, ctx.timeZone), dtend: withOffset(times.end_date_time, ctx.timeZone) };
  event.summary = clean(form.summary);
  const description = clean(form.description);
  if (description) event.description = description;
  const location = clean(form.location);
  if (location) event.location = location;
  if (REPEATING.has(form.repeat)) {
    let rule = buildRrule(form, form.all_day);
    if (!form.all_day && form.until) {
      rule = rule.replace(/UNTIL=[^;]*/, `UNTIL=${utcUntil(form.until, ctx.timeZone)}`);
    }
    event.rrule = rule;
  }
  return event;
}

/**
 * The calls that save the quick event: `create_event` per chosen calendar
 * with the same data; with an event taken over each also has `link`, the
 * `link_event` data without the new uid, which only the answer tells.
 */
export function quickCalls(quick, ctx) {
  const form = quickForm(quick, ctx);
  const data = createData(form, ctx);
  const source = quick.source;
  return quick.chosen.map((entity) => {
    // Home Assistant's own command, with nothing of ours in it (ADR-0011).
    if (!isOwnCalendar(entity, ctx)) return { entity, service: FOREIGN_CREATE, data: foreignEvent(form, ctx) };
    const call = { entity, service: 'create_event', data: { ...data } };
    if (source) {
      call.link = { with_calendar: source.entity, with_uid: source.uid };
      if (source.recurrenceId) call.link.with_recurrence_id = source.recurrenceId;
    }
    return call;
  });
}

/**
 * Run the calls of quickCalls through `send` (hass.callWS). `create_event`
 * answers with the uid, which `link_event` needs. Returns the entities
 * created, the creations that failed and the links that failed; an event
 * whose link failed stays.
 */
export async function runQuickCalls(calls, send) {
  const result = { created: [], failed: [], unlinked: [] };
  for (const call of calls) {
    let answer;
    try {
      if (call.service === FOREIGN_CREATE) {
        await send({ type: FOREIGN_CREATE, entity_id: call.entity, event: call.data });
        result.created.push(call.entity);
        continue;
      }
      answer = await send({ ...serviceMessage(call.service, call.entity, call.data), return_response: true });
    } catch (error) {
      result.failed.push({ call, error });
      continue;
    }
    result.created.push(call.entity);
    if (!call.link) continue;
    const link = { entity: call.entity, service: 'link_event', data: { uid: answer?.response?.uid, ...call.link } };
    try {
      if (!link.data.uid) throw new Error('');
      await send(serviceMessage(link.service, link.entity, link.data));
    } catch (error) {
      result.unlinked.push({ call: link, error });
    }
  }
  return result;
}

/** What to say after runQuickCalls: failed creations, then failed links. */
export function quickResultText(result, total, ctx) {
  const lines = [];
  if (result.failed.length) lines.push(failureText(result.failed, total, ctx));
  for (const { call, error } of result.unlinked) {
    lines.push(
      t(ctx.lang, 'not_linked', {
        calendar: calendarName(call.entity, ctx),
        source: calendarName(call.data.with_calendar, ctx),
        error: errorText(error, ctx.lang),
      }),
    );
  }
  return lines.join('\n');
}

// --- New type from the card (issues #67, #122) ------------------------------
// cunning_plan/type/save (ADR-0010) for everyone the settings allow, with the
// calendars that limit their types named in `allow_in`. The integration
// reloads afterwards, so the card waits until the type and the calendars are
// back. Fields and "counts as done" stay on the integration page.

export const TYPE_WAIT_MS = 15000;
export const TYPE_POLL_MS = 1000;

/** Whether the "New type" tile is offered: cunning_plan/config says the user may change settings. */
export function canCreateType(ctx) {
  return ctx.canEdit === true;
}

export const NEW_TYPE_COLOR = '#3f51b5';

/** The chosen calendars that limit their types: each gets a switch. */
export function limitedCalendars(quick, ctx) {
  return quick.chosen.filter((id) => ctx.calendars?.[id]?.limited ?? (ctx.calendars?.[id]?.types ?? []).length > 0);
}

/** The switches of the form: limited calendars, with their names, on unless turned off. */
export function allowSwitches(quick, ctx) {
  const off = quick.newType?.off ?? [];
  return limitedCalendars(quick, ctx).map((entity) => ({
    entity,
    name: ctx.looks?.[entity]?.name || calendarName(entity, ctx),
    on: !off.includes(entity),
  }));
}

/** The cunning_plan/type/save message, or null without a name. Symbol and color left alone are not sent. */
export function typeSaveMessage(quick, ctx) {
  const newType = quick.newType;
  const name = clean(newType?.name);
  if (!name) return null;
  const message = { type: `${DOMAIN}/type/save`, name };
  const icon = clean(newType.icon);
  if (icon) message.icon = icon;
  if (newType.color) message.color = newType.color;
  message.allow_in = allowSwitches(quick, ctx)
    .filter((sw) => sw.on)
    .map((sw) => sw.entity);
  return message;
}

function apiErrorText(error, lang) {
  return errorText(error?.body?.message ? { message: error.body.message } : error, lang);
}

/**
 * Poll cunning_plan/config (`send`) until the type `key` shows up and the
 * `calendars` are back, since the reload takes them away for a moment.
 * Returns `{key, setup}`, or null after `timeout` ms.
 */
export async function waitForType(
  send,
  key,
  calendars,
  { timeout = TYPE_WAIT_MS, interval = TYPE_POLL_MS, sleep = (ms) => new Promise((done) => setTimeout(done, ms)), now = () => Date.now() } = {},
) {
  const until = now() + timeout;
  for (;;) {
    try {
      const setup = await send({ type: `${DOMAIN}/config` });
      if (key in (setup?.types ?? {}) && calendars.every((id) => id in (setup.calendars ?? {}))) return { key, setup };
    } catch {
      // The reload may cut the command off; ask again.
    }
    if (now() + interval >= until) return null;
    await sleep(interval);
  }
}

/** Names of the chosen calendars that limit their types and leave `key` out. */
export function calendarsWithout(quick, key, ctx) {
  return quick.chosen
    .filter((id) => !calendarTypes(id, ctx).includes(key))
    .map((id) => ctx.looks?.[id]?.name || calendarName(id, ctx));
}

// A floating local time as a Date whose UTC reading is that time, for Intl.
function floatingDate(local) {
  return new Date(Date.UTC(...localParts(local)));
}

function floatingTime(local, ctx) {
  return timeFormat({ ...ctx, timeZone: 'UTC' }, { hour: '2-digit', minute: '2-digit' }).format(floatingDate(local));
}

/**
 * Everything the quick view shows, as plain data. `ctx` carries what the
 * form needs (types, calendars, time zone) and `looks`, `hass`, `offers`.
 */
export function quickModel(quick, ctx) {
  const lang = ctx.lang;
  const form = quickForm(quick, ctx);
  const day = quick.start.slice(0, 10);
  const end = addLocalMinutes(quick.start, quick.length);
  const chip = (d) => dayFormat(ctx, { weekday: 'short', day: 'numeric' }).format(utcDate(d));
  const typeDef = ctx.types?.[quick.type];
  const fields = (typeDef?.fields ?? []).map((field) => {
    let options = null;
    if (field.kind === 'choice') options = (field.options ?? []).map((o) => ({ value: o, label: o }));
    else if (field.kind === 'person') {
      options = Object.entries(ctx.hass?.states ?? {})
        .filter(([id]) => id.startsWith('person.'))
        .map(([id, state]) => ({ value: id, label: state?.attributes?.friendly_name || id }));
    } else if (field.kind === 'area') {
      options = Object.values(ctx.hass?.areas ?? {}).map((area) => ({ value: area.area_id, label: area.name || area.area_id }));
    }
    const value = quick.fields[field.key] ?? '';
    // A value that is no longer offered stays visible.
    if (options && value && !options.some((o) => o.value === value)) options.push({ value, label: value });
    return { key: field.key, name: field.name || field.key, options, value };
  });
  const source = quick.source;
  const ownChosen = quick.chosen.filter((id) => isOwnCalendar(id, ctx));
  const foreignChosen = quick.chosen.length > ownChosen.length;
  let fixed = null;
  if (source) {
    const range = source.allDay ? t(lang, 'all_day') : formatRange(source.start, source.end, ctx.display ?? ctx);
    fixed = t(lang, 'times_from', { calendar: calendarName(source.entity, ctx), range });
  }
  return {
    busy: quick.busy || Boolean(quick.newType?.busy),
    error: quick.error,
    note: quick.note ?? '',
    canCreateType: canCreateType(ctx) && ownChosen.length > 0,
    // The title is needed for a foreign calendar, so it stands at the top.
    titleTop: foreignChosen,
    foreignNote:
      foreignChosen && ownChosen.length
        ? t(lang, 'quick_foreign_note', { calendars: ownChosen.map((id) => ctx.looks?.[id]?.name || calendarName(id, ctx)).join(', ') })
        : '',
    newType: quick.newType
      ? {
          ...quick.newType,
          color: quick.newType.color || NEW_TYPE_COLOR,
          colorSet: Boolean(quick.newType.color),
          allow: allowSwitches(quick, ctx),
        }
      : null,
    who:
      quick.calendars.length > 1
        ? quick.calendars.map((entity) => {
            const look = ctx.looks?.[entity] ?? {};
            return {
              entity,
              name: look.name || calendarName(entity, ctx),
              picture: look.picture ?? null,
              initial: look.initial ?? '',
              icon: look.icon || DEFAULT_CALENDAR_ICON,
              color: look.color ?? null,
              chosen: quick.chosen.includes(entity),
            };
          })
        : [],
    types: commonTypes(quick.chosen, ctx).map((key) => ({
      key,
      name: ctx.types[key]?.name || key,
      icon: ctx.types[key]?.icon || 'mdi:calendar',
      chosen: key === quick.type,
    })),
    fields,
    presence: quick.type && presenceSupported(ctx) ? { value: quick.presence, options: presenceOptions(form, ctx) } : null,
    fixed,
    day,
    days: Array.from({ length: QUICK_DAYS }, (_, i) => addDays(quick.baseDay, i)).map((d) => ({
      day: d,
      label: chip(d),
      chosen: d === day,
    })),
    allDay: quick.allDay,
    endDate: quick.endDate,
    time: quick.start.slice(11, 16),
    endTime: end.slice(11, 16),
    range: `${floatingTime(quick.start, ctx)} – ${floatingTime(end, ctx)}`,
    lengths: QUICK_LENGTHS.map((minutes) => ({
      minutes,
      label: durationText(minutes * MINUTE_MS, lang),
      chosen: minutes === quick.length,
    })),
    repeat: quick.repeat,
    repeatOptions: REPEAT_CHOICES.map((value) => ({ value, label: t(lang, `repeat_${value}`) })),
    weekdays: weekdayOptions(ctx.locale).map((d) => ({ ...d, chosen: quick.weekdays.includes(d.value) })),
    interval: String(quick.interval ?? 1),
    unit: REPEATING.has(quick.repeat) ? t(lang, `unit_${quick.repeat}`) : '',
    monthly: quick.repeat === 'monthly' ? { value: monthlyKind(quick.monthly, day), options: monthlyOptions(day, ctx) } : null,
    ends: endsOf(quick),
    endsOptions: ['never', 'until', 'count'].map((value) => ({ value, label: t(lang, `ends_${value}`) })),
    count: String(quick.count ?? DEFAULT_COUNT),
    repeatNote: source ? '' : repeatNote(form, ctx),
    until: quick.until,
    more: quick.more,
    summary: quick.summary,
    location: quick.location,
    description: quick.description,
    offers: (ownChosen.length ? (ctx.offers ?? []) : []).map((event) => {
      const look = ctx.looks?.[event.entity] ?? {};
      const when = event.allDay ? t(lang, 'all_day') : formatRange(event.start, event.end, ctx.display ?? ctx);
      return {
        key: offerKey(event),
        title: event.summary,
        when: `${dayFormat(ctx, { weekday: 'short', day: 'numeric' }).format(utcDate(event.startDay))}, ${when}`,
        name: look.name || calendarName(event.entity, ctx),
        picture: look.picture ?? null,
        initial: look.initial ?? '',
        icon: look.icon || DEFAULT_CALENDAR_ICON,
        color: look.color ?? null,
        chosen: Boolean(source) && offerKey(source) === offerKey(event),
      };
    }),
  };
}

function quickButton(doc, act, value, text, className = 'quick-chip') {
  const button = el(doc, 'button', className, text);
  button.setAttribute('type', 'button');
  button.setAttribute('data-q', act);
  if (value !== undefined) button.setAttribute('data-value', String(value));
  button.setAttribute('data-focus', `q:${act}:${value ?? ''}`);
  return button;
}

function quickInput(doc, act, type, value, label, key) {
  const input = el(doc, type === 'textarea' ? 'textarea' : 'input', 'quick-input');
  if (type !== 'textarea') input.setAttribute('type', type);
  input.setAttribute('data-q', act);
  if (key) input.setAttribute('data-key', key);
  input.setAttribute('data-focus', `q:${act}:${key ?? ''}`);
  input.setAttribute('aria-label', label);
  input.value = value ?? '';
  return input;
}

function quickSelect(doc, act, options, value, label, key, empty = false) {
  const select = el(doc, 'select', 'quick-input');
  select.setAttribute('data-q', act);
  if (key) select.setAttribute('data-key', key);
  select.setAttribute('data-focus', `q:${act}:${key ?? ''}`);
  select.setAttribute('aria-label', label);
  for (const option of empty ? [{ value: '', label: '' }, ...options] : options) {
    const node = el(doc, 'option', '', option.label);
    node.setAttribute('value', option.value);
    if (option.value === value) {
      node.setAttribute('selected', '');
      node.selected = true;
    }
    select.appendChild(node);
  }
  select.value = value ?? '';
  return select;
}

// What makes two elements of the quick form the same control across a redraw.
const SAME_NODE = ['id', 'type', 'class', 'data-focus', 'data-q', 'data-value', 'data-key'];

function nodeKey(node) {
  if (node.nodeType !== 1) return `#${node.nodeType}`;
  const key = [node.localName, ...SAME_NODE.map((name) => node.getAttribute(name) ?? '')];
  // A label is the one of its control.
  if (node.localName === 'label') key.push(node.querySelector('[data-focus]')?.getAttribute('data-focus') ?? '');
  return key.join('|');
}

/**
 * Bring a drawn node to the state of a freshly rendered one, keeping every
 * element that is in both. Replacing the whole form would end typing after
 * the first digit of a date (Chrome reports each part as a change) and
 * swallow a click on "Save" that leaves a changed field.
 * `active` is the focused element; a date or time being typed keeps what it
 * shows until it is left (`settleField`). Nodes under `data-redraw` have
 * listeners of their own and are always the fresh ones.
 */
export function syncNode(node, fresh, active = null) {
  if (node.nodeType !== 1) {
    if (node.textContent !== fresh.textContent) node.textContent = fresh.textContent;
    return;
  }
  for (const { name } of [...node.attributes]) if (!fresh.hasAttribute(name)) node.removeAttribute(name);
  for (const { name, value } of [...fresh.attributes]) if (node.getAttribute(name) !== value) node.setAttribute(name, value);

  const left = [...node.childNodes];
  const kept = [...fresh.childNodes].map((child) => {
    const key = child.nodeType === 1 && child.hasAttribute('data-redraw') ? null : nodeKey(child);
    const at = key == null ? -1 : left.findIndex((old) => nodeKey(old) === key);
    if (at < 0) return child;
    const [old] = left.splice(at, 1);
    syncNode(old, child, active);
    return old;
  });
  for (const old of left) old.remove();
  // Only what is not in its place yet is moved: a moved element loses the focus.
  kept.forEach((child, i) => {
    if (node.childNodes[i] !== child) node.insertBefore(child, node.childNodes[i] ?? null);
  });

  if (!['input', 'select', 'textarea'].includes(node.localName)) return;
  if (node.checked !== fresh.checked) node.checked = fresh.checked;
  const typing = node === active && ['date', 'time'].includes(node.getAttribute('type'));
  node.settled = fresh.value;
  if (!typing && node.value !== fresh.value) node.value = fresh.value;
}

/**
 * A letter typed in a select list picks an entry there; Home Assistant would
 * also take it as a shortcut ("a" opens the assistant).
 */
export function keepListKey(ev) {
  if (ev.key?.length === 1 && ev.target?.localName === 'select') ev.stopPropagation();
}

/** A left date or time shows what the form holds, for example after a half-typed one. */
function settleField(node) {
  if (['date', 'time'].includes(node?.getAttribute?.('type')) && node.settled != null && node.value !== node.settled) {
    node.value = node.settled;
  }
}

function labelled(doc, text, control) {
  const label = el(doc, 'label', 'quick-field');
  label.appendChild(el(doc, 'span', 'quick-label', text));
  label.appendChild(control);
  return label;
}

/** A part with listeners of its own, which `syncNode` always replaces. */
function redrawn(node) {
  node.setAttribute('data-redraw', '');
  return node;
}

function quickSection(doc, title, className) {
  const section = el(doc, 'div', `quick-section ${className}`);
  const caption = el(doc, 'div', 'quick-caption', title);
  section.appendChild(caption);
  return section;
}

/**
 * The quick view as nodes. Every control carries `data-q` (what it changes)
 * and `data-focus` (its name for a redraw); buttons that choose say so with
 * `aria-pressed`. `model` comes from quickModel, with `sheet`.
 */
export function renderQuick(doc, model, ctx) {
  const lang = ctx.lang;
  const box = el(doc, 'div', 'quick');
  box.setAttribute('role', 'form');
  box.setAttribute('aria-label', t(lang, 'new_event'));

  const head = el(doc, 'div', 'details-head quick-head');
  const close = quickButton(doc, 'close', undefined, undefined, 'details-back');
  close.setAttribute('data-focus', 'quick-close');
  close.setAttribute('aria-label', t(lang, model.sheet ? 'close' : 'back'));
  close.setAttribute('title', t(lang, model.sheet ? 'close' : 'back'));
  const icon = el(doc, 'ha-icon');
  icon.setAttribute('icon', model.sheet ? 'mdi:close' : 'mdi:arrow-left');
  close.appendChild(icon);
  head.appendChild(close);
  head.appendChild(el(doc, 'div', 'quick-title', t(lang, 'new_event')));
  const save = quickButton(doc, 'save', undefined, t(lang, 'save'), 'quick-save');
  save.setAttribute('data-focus', 'quick-save');
  head.appendChild(save);
  box.appendChild(head);

  if (model.error) {
    const error = el(doc, 'div', 'error', model.error);
    error.setAttribute('role', 'alert');
    box.appendChild(error);
  }

  if (model.who.length) {
    const who = quickSection(doc, t(lang, 'quick_who'), 'quick-who');
    const row = el(doc, 'div', 'quick-chips');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', t(lang, 'quick_who'));
    for (const person of model.who) {
      const button = quickButton(doc, 'who', person.entity, undefined);
      button.setAttribute('aria-pressed', String(person.chosen));
      button.style.setProperty?.('--calendar-color', person.color);
      button.appendChild(avatar(doc, person));
      button.appendChild(el(doc, 'span', 'quick-name', person.name));
      row.appendChild(button);
    }
    who.appendChild(row);
    box.appendChild(who);
  }

  if (model.note) box.appendChild(el(doc, 'div', 'message', model.note));

  if (model.titleTop) {
    const title = quickSection(doc, t(lang, 'form_summary'), 'quick-title-field');
    title.appendChild(quickInput(doc, 'summary', 'text', model.summary, t(lang, 'form_summary')));
    box.appendChild(title);
  }
  if (model.foreignNote) box.appendChild(el(doc, 'div', 'message', model.foreignNote));

  if (model.types.length || model.canCreateType) {
    const what = quickSection(doc, t(lang, 'quick_what'), 'quick-what');
    const tiles = el(doc, 'div', 'quick-tiles');
    tiles.setAttribute('role', 'group');
    tiles.setAttribute('aria-label', t(lang, 'quick_what'));
    for (const type of model.types) {
      const tile = quickButton(doc, 'type', type.key, undefined, 'quick-tile');
      tile.setAttribute('aria-pressed', String(type.chosen));
      const glyph = el(doc, 'ha-icon');
      glyph.setAttribute('icon', type.icon);
      tile.appendChild(glyph);
      tile.appendChild(el(doc, 'span', 'quick-name', type.name));
      tiles.appendChild(tile);
    }
    if (model.canCreateType) {
      const tile = quickButton(doc, 'nt-open', undefined, undefined, 'quick-tile quick-new-type');
      tile.setAttribute('aria-pressed', String(Boolean(model.newType)));
      const glyph = el(doc, 'ha-icon');
      glyph.setAttribute('icon', 'mdi:plus');
      tile.appendChild(glyph);
      tile.appendChild(el(doc, 'span', 'quick-name', t(lang, 'newtype_tile')));
      tiles.appendChild(tile);
    }
    what.appendChild(tiles);
    if (model.canCreateType && model.newType) {
      const form = el(doc, 'div', 'quick-section quick-newtype');
      form.setAttribute('role', 'group');
      form.setAttribute('aria-label', t(lang, 'newtype_tile'));
      const nt = model.newType;
      if (nt.error) {
        const error = el(doc, 'div', 'error', nt.error);
        error.setAttribute('role', 'alert');
        form.appendChild(error);
      }
      form.appendChild(labelled(doc, t(lang, 'newtype_name'), quickInput(doc, 'nt-name', 'text', nt.name, t(lang, 'newtype_name'))));
      const pickers = ctx.pickers;
      if (pickers) {
        // The pickers of #120, loaded when this form opens; callbacks come from the host.
        const pick = (act) => (value) => ctx.onPick?.(act, value);
        form.appendChild(
          redrawn(labelled(
            doc,
            t(lang, 'newtype_symbol'),
            pickers.renderSymbolPicker(doc, {
              value: nt.icon,
              color: nt.colorSet ? nt.color : '',
              lang,
              query: nt.query,
              onChange: pick('nt-icon'),
              onSearch: pick('nt-query'),
            }),
          )),
        );
        form.appendChild(
          redrawn(labelled(doc, t(lang, 'newtype_color'), pickers.renderColorPicker(doc, { value: nt.colorSet ? nt.color : '', lang, onChange: pick('nt-color') }))),
        );
      } else {
        form.appendChild(labelled(doc, t(lang, 'newtype_icon'), quickInput(doc, 'nt-icon', 'text', nt.icon, t(lang, 'newtype_icon'))));
        form.appendChild(labelled(doc, t(lang, 'newtype_color'), quickInput(doc, 'nt-color', 'color', nt.color, t(lang, 'newtype_color'))));
      }
      for (const sw of nt.allow) {
        const text = t(lang, 'newtype_allow', { name: sw.name });
        const box = quickInput(doc, 'nt-allow', 'checkbox', sw.entity, text, sw.entity);
        // A check box is not a text field: drop the field class, keep the row tappable.
        box.className = 'quick-box';
        box.setAttribute('role', 'switch');
        if (sw.on) box.setAttribute('checked', '');
        box.checked = sw.on;
        const row = el(doc, 'label', 'quick-box-row');
        row.appendChild(box);
        row.appendChild(el(doc, 'span', 'quick-box-text', text));
        form.appendChild(row);
      }
      form.appendChild(el(doc, 'div', 'message', t(lang, 'newtype_hint')));
      if (nt.busy) {
        const waiting = el(doc, 'div', 'message', t(lang, 'newtype_waiting'));
        waiting.setAttribute('aria-live', 'polite');
        form.appendChild(waiting);
      }
      const row = el(doc, 'div', 'quick-chips');
      row.appendChild(quickButton(doc, 'nt-save', undefined, t(lang, 'newtype_create'), 'quick-save'));
      row.appendChild(quickButton(doc, 'nt-cancel', undefined, t(lang, 'cancel')));
      form.appendChild(row);
      what.appendChild(form);
    }
    for (const field of model.fields) {
      const control = field.options
        ? quickSelect(doc, 'field', field.options, field.value, field.name, field.key, true)
        : quickInput(doc, 'field-text', 'text', field.value, field.name, field.key);
      what.appendChild(labelled(doc, field.name, control));
    }
    if (model.presence) {
      const label = t(lang, 'form_presence');
      what.appendChild(labelled(doc, label, quickSelect(doc, 'presence', model.presence.options, model.presence.value, label)));
    }
    box.appendChild(what);
  }

  const when = quickSection(doc, t(lang, 'quick_when'), 'quick-when');
  if (model.fixed) {
    when.appendChild(el(doc, 'div', 'message', model.fixed));
  } else {
    const days = el(doc, 'div', 'quick-chips');
    for (const d of model.days) {
      const button = quickButton(doc, 'day', d.day, d.label);
      button.setAttribute('aria-pressed', String(d.chosen));
      days.appendChild(button);
    }
    days.appendChild(quickInput(doc, 'day', 'date', model.day, t(lang, 'quick_day')));
    when.appendChild(days);
    if (model.allDay) {
      when.appendChild(labelled(doc, t(lang, 'form_end'), quickInput(doc, 'end_date', 'date', model.endDate, t(lang, 'form_end'))));
    } else {
      const times = el(doc, 'div', 'quick-chips quick-times');
      const earlier = quickButton(doc, 'step', -1, '−');
      earlier.setAttribute('aria-label', t(lang, 'quick_earlier'));
      earlier.setAttribute('title', t(lang, 'quick_earlier'));
      times.appendChild(earlier);
      times.appendChild(quickInput(doc, 'time', 'time', model.time, t(lang, 'form_start')));
      const later = quickButton(doc, 'step', 1, '+');
      later.setAttribute('aria-label', t(lang, 'quick_later'));
      later.setAttribute('title', t(lang, 'quick_later'));
      times.appendChild(later);
      const range = el(doc, 'span', 'quick-range', model.range);
      range.setAttribute('aria-live', 'polite');
      times.appendChild(range);
      when.appendChild(times);
      const lengths = el(doc, 'div', 'quick-chips');
      lengths.setAttribute('role', 'group');
      lengths.setAttribute('aria-label', t(lang, 'quick_length'));
      for (const length of model.lengths) {
        const button = quickButton(doc, 'length', length.minutes, length.label);
        button.setAttribute('aria-pressed', String(length.chosen));
        lengths.appendChild(button);
      }
      lengths.appendChild(quickInput(doc, 'end', 'time', model.endTime, t(lang, 'form_end')));
      when.appendChild(lengths);
    }
    const allDay = quickInput(doc, 'all_day', 'checkbox', undefined, t(lang, 'form_all_day'));
    allDay.checked = model.allDay;
    if (model.allDay) allDay.setAttribute('checked', '');
    const line = el(doc, 'label', 'quick-check');
    line.appendChild(allDay);
    line.appendChild(el(doc, 'span', '', t(lang, 'form_all_day')));
    when.appendChild(line);
    when.appendChild(
      labelled(doc, t(lang, 'form_repeat'), quickSelect(doc, 'repeat', model.repeatOptions, model.repeat, t(lang, 'form_repeat'))),
    );
    if (model.repeat === 'weekly') {
      const weekdays = el(doc, 'div', 'quick-chips');
      weekdays.setAttribute('role', 'group');
      weekdays.setAttribute('aria-label', t(lang, 'form_weekdays'));
      for (const d of model.weekdays) {
        const button = quickButton(doc, 'weekday', d.value, d.label);
        button.setAttribute('aria-pressed', String(d.chosen));
        weekdays.appendChild(button);
      }
      when.appendChild(weekdays);
    }
    if (model.repeatNote) when.appendChild(el(doc, 'div', 'message', model.repeatNote));
  }
  box.appendChild(when);

  const more = quickButton(doc, 'more', undefined, t(lang, 'quick_more'), 'quick-more');
  more.setAttribute('data-focus', 'quick-more');
  more.setAttribute('aria-expanded', String(model.more));
  more.setAttribute('aria-controls', QUICK_MORE_ID);
  const chevron = el(doc, 'ha-icon', 'chevron');
  chevron.setAttribute('icon', model.more ? 'mdi:chevron-up' : 'mdi:chevron-down');
  more.appendChild(chevron);
  box.appendChild(more);
  const extra = el(doc, 'div', 'quick-section quick-extra');
  extra.setAttribute('id', QUICK_MORE_ID);
  extra.hidden = !model.more;
  if (model.more) {
    // Every n, the monthly kind and the end; the Repeat list gives the defaults.
    if (!model.fixed && model.repeat !== 'never') {
      const every = el(doc, 'div', 'quick-chips quick-times');
      const interval = quickInput(doc, 'interval', 'number', model.interval, t(lang, 'form_interval'));
      interval.setAttribute('min', '1');
      interval.setAttribute('max', String(MAX_INTERVAL));
      every.appendChild(interval);
      every.appendChild(el(doc, 'span', 'quick-range', model.unit));
      extra.appendChild(labelled(doc, t(lang, 'form_interval'), every));
      if (model.monthly) {
        const label = t(lang, 'form_monthly');
        extra.appendChild(labelled(doc, label, quickSelect(doc, 'monthly', model.monthly.options, model.monthly.value, label)));
      }
      const endsLabel = t(lang, 'form_ends');
      extra.appendChild(labelled(doc, endsLabel, quickSelect(doc, 'ends', model.endsOptions, model.ends, endsLabel)));
      if (model.ends === 'until') {
        extra.appendChild(labelled(doc, t(lang, 'form_until'), quickInput(doc, 'until', 'date', model.until, t(lang, 'form_until'))));
      } else if (model.ends === 'count') {
        const count = quickInput(doc, 'count', 'number', model.count, t(lang, 'form_count'));
        count.setAttribute('min', '1');
        count.setAttribute('max', String(MAX_COUNT));
        extra.appendChild(labelled(doc, t(lang, 'form_count'), count));
      }
    }
    if (!model.titleTop) {
      extra.appendChild(labelled(doc, t(lang, 'form_summary'), quickInput(doc, 'summary', 'text', model.summary, t(lang, 'form_summary'))));
    }
    extra.appendChild(
      labelled(doc, t(lang, 'details_location'), quickInput(doc, 'location', 'text', model.location, t(lang, 'details_location'))),
    );
    extra.appendChild(
      labelled(
        doc,
        t(lang, 'form_description'),
        quickInput(doc, 'description', 'textarea', model.description, t(lang, 'form_description')),
      ),
    );
  }
  box.appendChild(extra);

  if (model.offers.length) {
    const take = quickSection(doc, t(lang, 'quick_take_over'), 'quick-offers');
    for (const offer of model.offers) {
      const row = quickButton(doc, 'source', offer.key, undefined, 'quick-offer');
      row.setAttribute('aria-pressed', String(offer.chosen));
      row.style.setProperty?.('--calendar-color', offer.color);
      const picture = avatar(doc, offer);
      picture.setAttribute('title', offer.name);
      row.appendChild(picture);
      const text = el(doc, 'span', 'person-text');
      text.appendChild(el(doc, 'span', 'person-name', offer.title));
      text.appendChild(el(doc, 'span', 'person-summary', offer.when));
      row.appendChild(text);
      take.appendChild(row);
    }
    box.appendChild(take);
  }

  // While the calls run, only closing stays possible.
  if (model.busy) {
    for (const node of walkNodes(box)) {
      const tag = String(node.tagName).toLowerCase();
      if (['button', 'input', 'select', 'textarea'].includes(tag) && node !== close) node.setAttribute('disabled', '');
    }
  }
  return box;
}

export const FORM_TIMEOUT_MS = 10000;

// ha-form and its selectors are loaded lazily by the frontend. Home Assistant
// defines them by itself shortly after the start, also on a page without a
// dashboard (docs/upstream.md), so waiting is enough; on a dashboard the card
// helpers can load them sooner. Resolves true once ha-form exists, false after
// `timeout` ms.
export async function ensureFormElements({
  registry = globalThis.customElements,
  loadHelpers = globalThis.loadCardHelpers,
  timeout = FORM_TIMEOUT_MS,
} = {}) {
  if (registry?.get('ha-form')) return true;
  if (!registry?.whenDefined) return false;
  const helpers = (async () => {
    try {
      const loaded = await loadHelpers?.();
      const card = await loaded?.createCardElement({ type: 'entities', entities: [] });
      await card?.constructor?.getConfigElement?.();
    } catch {
      // Waiting for the definition below still works.
    }
  })();
  let timer;
  const expired = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), timeout);
  });
  try {
    return await Promise.race([registry.whenDefined('ha-form').then(() => true), expired]);
  } finally {
    clearTimeout(timer);
    helpers.catch(() => {});
  }
}

/** The file `filename` beside a module, with the same query (`?v=…&h=…`), so never an old copy. */
function besideUrl(moduleUrl, filename) {
  const url = new URL(`./${filename}`, moduleUrl);
  url.search = new URL(moduleUrl).search;
  return url.href;
}

// --- Elements ------------------------------------------------------------

export const STYLES = `
  :host { display: block; }
  ha-card { overflow: hidden; }
  .card-content { padding: 0 16px 8px; }
  ha-card:not([header]) .card-content { padding-top: 8px; }
  .timeline { max-height: 480px; overflow-x: hidden; overflow-y: auto; position: relative;
    container-type: inline-size; }
  .day-title {
    position: sticky; top: 0; z-index: 1;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    color: var(--secondary-text-color); font-weight: 500;
    padding: 8px 0 4px; border-bottom: 1px solid var(--divider-color);
  }
  .today .day-title { color: var(--primary-color); font-weight: 700; }
  .event { display: flex; gap: 12px; padding: 8px 0; align-items: center; min-width: 0; }
  .event + .event, .routine-items, .routine-items + .event { border-top: 1px solid var(--divider-color); }
  .type-badge { flex: none; width: 36px; height: 36px; border-radius: 50%; display: inline-flex;
    align-items: center; justify-content: center; --mdc-icon-size: 20px;
    background-color: var(--state-icon-color, var(--secondary-text-color));
    color: var(--card-background-color, #fff); }
  .type-badge[data-halo] .type-icon { filter: drop-shadow(0 0 1px #000); }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .title { color: var(--primary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub { display: flex; gap: 0 8px; min-width: 0; font-size: 0.875em; color: var(--secondary-text-color); }
  .sub > * { white-space: nowrap; }
  .time, .planned-time { flex: none; }
  .planned-time { color: var(--warning-color, #ff9800); }
  .detail { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .detail::before { content: '· '; }
  .sub > .detail { margin-inline-start: -4px; } /* the gap and the space were two spaces */
  .state { flex: none; display: inline-flex; align-items: center; gap: 4px; font-size: 0.875em;
    color: var(--secondary-text-color); }
  .state-icon { --mdc-icon-size: 16px; }
  .routine { width: 100%; font: inherit; color: inherit; background: none; border: none; margin: 0;
    text-align: start; cursor: pointer; }
  .routine:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .routine .title { color: var(--secondary-text-color); }
  .quip { font-weight: 400; margin-left: 0.3em; }
  .routine .sub { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .routine-icons { flex: none; width: 36px; height: 36px; display: grid; grid-template-columns: repeat(2, 1fr);
    place-items: center; --mdc-icon-size: 15px; color: var(--secondary-text-color); }
  .routine-count { flex: none; font-size: 0.75em; color: var(--secondary-text-color); }
  .routine-chevron { flex: none; --mdc-icon-size: 20px; color: var(--secondary-text-color); }
  .routine-items { padding-left: 12px; }
  @container (max-width: 420px) {
    .event .sub { flex-wrap: wrap; }
    .event .detail { flex-basis: 100%; }
    .event .detail::before { content: none; }
    .event .sub > .detail { margin-inline-start: 0; }
    .state-text { display: none; }
  }
  .empty, .message { color: var(--secondary-text-color); padding: 8px 0; }
  .error { color: var(--error-color); padding: 4px 0; white-space: pre-line; }
  .load-errors { display: flex; gap: 8px; font-size: 13px; line-height: 20px; white-space: nowrap; }
  .load-errors-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .load-errors-time { flex: none; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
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

  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 4px 0 8px; }
  .period { flex: 1 1 100%; font-weight: 500; color: var(--primary-text-color); }
  .view-buttons, .nav { display: flex; align-items: center; gap: ${TOOLBAR_GAP_PX}px; }
  .nav { margin-left: auto; }
  .toolbar button, .panel-head .nav-button {
    display: inline-flex; align-items: center; justify-content: center; gap: 4px;
    min-width: ${TOOLBAR_BUTTON_PX}px; height: 32px; padding: 0 6px; border-radius: 16px; cursor: pointer;
    border: 1px solid var(--divider-color); background: none; font: inherit; font-size: 0.875em;
    color: var(--primary-text-color); --mdc-icon-size: 18px;
  }
  .toolbar button svg { width: 22px; height: 22px; flex: none; }
  /* The 22 px icon keeps the button at its minimum width, else the row wraps in a pop-up. */
  .view-buttons button { padding: 0 4px; }
  /* With a panel (issue #97): a larger title, then the navigation, the views
     at the right edge; they go to a second row if they do not fit. */
  .layout.wide .toolbar button, .panel-head .nav-button { flex: none; white-space: nowrap; }
  .layout.wide .period { flex: 0 1 auto; min-width: 0; font-size: 1.5em; font-weight: 400; }
  .layout.wide .nav { margin-left: 0; }
  .layout.wide .view-buttons { margin-left: auto; }
  /* Narrow: the five views share the whole row in equal widths. */
  .layout.narrow .view-buttons { flex: 1 1 100%; min-width: 0; }
  .layout.narrow .toolbar button { flex: 1 1 0; min-width: 0; padding: 0; }
  /* A page (issue #225): the views and the magnifier in one row that neither
     wraps nor scrolls; narrow, the views share what the magnifier leaves. */
  .view-row { display: flex; flex-wrap: nowrap; align-items: center; gap: ${SEARCH_GAP_PX}px; min-width: 0; }
  .layout.wide .view-row { margin-left: auto; }
  .layout.narrow .view-row { flex: 1 1 100%; }
  .layout.narrow .view-row .view-buttons { flex: 1 1 auto; }
  .layout .toolbar button.search-button, .toolbar button.search-button { position: relative; flex: none;
    width: ${TOOLBAR_BUTTON_HEIGHT_PX}px; min-width: ${TOOLBAR_BUTTON_HEIGHT_PX}px; padding: 0;
    margin: 0 ${(SEARCH_BUTTON_PX - TOOLBAR_BUTTON_HEIGHT_PX) / 2}px; --mdc-icon-size: 20px; }
  /* The area to tap, larger than the circle (the border counts). */
  .toolbar button.search-button::after { content: ''; position: absolute;
    inset: -${(SEARCH_BUTTON_PX - TOOLBAR_BUTTON_HEIGHT_PX) / 2 + 1}px; }
  /* The floating +(issue #97): a zero-height sticky wrapper, the button
     catches the pointer; the card leaves room at its end. */
  :host(.has-fab) ha-card { margin-bottom: 80px; }
  .fab-box { position: sticky; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); height: 0;
    z-index: 2; pointer-events: none; }
  .fab { pointer-events: auto; position: absolute; right: 16px; bottom: 0; width: 56px; height: 56px;
    padding: 0; border: none; border-radius: 16px; cursor: pointer; display: inline-flex;
    align-items: center; justify-content: center; --mdc-icon-size: 24px;
    background: var(--primary-color); color: var(--text-primary-color, #fff);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3); }
  .fab:focus-visible { outline: 2px solid var(--primary-text-color); outline-offset: 2px; }
  .toolbar button[aria-pressed="true"] {
    background: var(--primary-color); border-color: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }
  .toolbar button:focus-visible, .block[data-index]:focus-visible, .chip[data-index]:focus-visible,
  .month-event[data-index]:focus-visible, [data-day][role="button"]:focus-visible,
  [data-choose][role="button"]:focus-visible {
    outline: 2px solid var(--primary-color); outline-offset: 1px;
  }

  .grid { --axis-width: 32px; font-size: 0.75em; }
  .grid-row { display: grid; }
  .col-head { display: flex; flex-direction: column; align-items: center; padding: 2px 0;
    color: var(--secondary-text-color); min-width: 0; overflow: hidden; }
  .col-head .date { font-size: 1.25em; color: var(--primary-text-color); }
  .col-head.today .date { color: var(--text-primary-color, #fff); background: var(--primary-color);
    border-radius: 12px; min-width: 24px; text-align: center; }
  .col-head[data-day] { cursor: pointer; }
  .grid-allday { border-top: 1px solid var(--divider-color); }
  .allday-icon { --mdc-icon-size: 14px; color: var(--secondary-text-color); justify-self: center; padding-top: 2px; }
  .allday-cell { display: flex; flex-direction: column; gap: 1px; padding: 1px; min-width: 0;
    border-left: 1px solid var(--divider-color); }
  .grid-body { height: 480px; border-top: 1px solid var(--divider-color); }
  .axis { position: relative; color: var(--secondary-text-color); }
  .hour { position: absolute; right: 4px; transform: translateY(-50%); font-size: 0.9em; }
  .col { position: relative; min-width: 0; border-left: 1px solid var(--divider-color);
    background-image: repeating-linear-gradient(to bottom, var(--divider-color) 0 1px, transparent 1px calc(100% / 8)); }
  .col.today { background-color: color-mix(in srgb, var(--primary-color) 6%, transparent); }
  .block, .chip { display: flex; align-items: flex-start; gap: 2px; overflow: hidden; min-width: 0;
    border-radius: 4px; padding: 1px 2px; box-sizing: border-box; line-height: 1.3; }
  .block { position: absolute; margin-left: 1px; }
  .block[data-compact] { padding: 0; }
  .block[data-compact]:not([data-people]) > * { display: none; }
  .block[data-halo] { text-shadow: 0 0 2px #000, 0 0 3px #000; }
  .people { display: inline-flex; gap: 1px; flex: none; overflow: hidden; }
  .avatar { width: 16px; height: 16px; border-radius: 50%; flex: none; object-fit: cover;
    display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
    font-size: 10px; line-height: 1; --mdc-icon-size: 10px;
    border: 1.5px solid var(--calendar-color, transparent);
    background: var(--card-background-color, #fff); color: var(--primary-text-color); text-shadow: none; }
  .event > .people { align-self: center; }
  .event .avatar { width: 24px; height: 24px; font-size: 12px; --mdc-icon-size: 16px; }
  .block[data-people] .people { position: absolute; right: 1px; bottom: 1px; max-width: calc(100% - 2px); }
  .block[data-compact][data-people] { align-items: center; }
  .block[data-compact][data-people] .people { position: static; flex: none; }
  .block[data-compact][data-people] .avatar { width: ${COMPACT_PICTURE_PX}px; height: ${COMPACT_PICTURE_PX}px; font-size: 8px;
    --mdc-icon-size: 8px; }
  /* Pictures in the grid overlap by a quarter at most (issue #104). */
  .block .people, .chip .people { gap: 0; }
  .block .avatar + .avatar, .chip .avatar + .avatar { margin-left: ${PICTURE_STEP_PX - PICTURE_PX}px; }
  .block[data-compact][data-people] .avatar + .avatar { margin-left: -${COMPACT_PICTURE_PX / 4}px; }
  .avatar.avatar-more { font-size: 9px; font-weight: 500; letter-spacing: -0.02em; border-color: var(--divider-color); }
  .chip { min-height: 18px; align-items: center; }
  /* A bar over several days (issue #103): the events lie in lanes across the columns. */
  .grid-allday.lanes { row-gap: 1px; padding: 1px 0; }
  .grid-allday.lanes .allday-cell { padding: 0; margin: -1px 0; }
  .grid-allday.lanes .chip { margin: 0 1px 0 2px; }
  .chip.allday-bar { gap: 4px; padding: 1px 4px; }
  .allday-bar .block-title { font-weight: 500; }
  .bar-arrow { --mdc-icon-size: 16px; flex: none; margin: 0 -4px; }
  .allday-bar .bar-arrow:last-child { margin-left: auto; }
  .grid-allday.lanes .chip[data-continues-before] { margin-left: 0; border-left-width: 0;
    border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .grid-allday.lanes .chip[data-continues-after] { margin-right: 0; border-right-width: 0;
    border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .block-icon, .block-state { --mdc-icon-size: 12px; flex: none; }
  .block-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .block[data-continues-before] { border-top-left-radius: 0; border-top-right-radius: 0; }
  .block[data-continues-after] { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
  .block[data-index], .chip[data-index], .month-event[data-index], [data-day] { cursor: pointer; }
  [data-progress="skipped"] { opacity: 0.5; }
  [data-progress="skipped"] .block-title, [data-progress="skipped"] .line-title { text-decoration: line-through; }
  .block[data-progress="running"], .chip[data-progress="running"] { box-shadow: inset 3px 0 0 currentColor; }
  .block[data-progress="overrun"], .chip[data-progress="overrun"] { outline: 2px dashed var(--warning-color); outline-offset: -2px; }
  /* Planned is an outline (2 px border in the event's color around a tint of
     it), happened is filled. The two background layers are set inline; the
     border shows the bands layer, the padding box the tint. */
  .block[data-fill="outline"], .chip[data-fill="outline"], .month-event[data-fill="outline"],
  .month-span[data-fill="outline"], .type-badge[data-fill="outline"] {
    box-sizing: border-box; border: 2px solid transparent; background-origin: border-box;
    background-clip: padding-box, border-box; color: var(--primary-text-color); }
  .type-badge[data-fill="outline"] { text-shadow: none; }
  .avatar[data-skipped] { opacity: 0.4; filter: grayscale(1); }
  @container (max-width: 420px) {
    .month-event[data-fill="outline"], .month-span[data-fill="outline"] { border-width: 1px; }
  }
  .now-line { position: absolute; left: 0; right: 0; height: 2px; background: var(--error-color, #db4437);
    pointer-events: none; z-index: 1; }
  /* With a panel (issue #95) the hours scroll below the heads; both reserve
     the same scroll bar gutter, so the heads stay above their columns. */
  .grid.scroll > .grid-head, .grid.scroll > .grid-allday { overflow-y: hidden; scrollbar-gutter: stable; }
  .grid-scroll { overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable; }
  .grid-scroll .grid-body { border-top: none; }
  .grid.scroll .col { background-image: repeating-linear-gradient(to bottom, var(--divider-color) 0 1px,
    transparent 1px calc(100% / ${24 / GRID_LABEL_HOURS.scroll})); }
  .grid.scroll .block:not([data-compact]) { flex-direction: column; align-items: stretch; gap: 0;
    padding: 0 2px; line-height: ${BLOCK_LINE_PX}px; }
  /* Must outweigh the scroll grid's block rule above to centre the symbol. */
  .grid.scroll .block[data-symbol]:not([data-compact]) { align-items: center; padding: 0; overflow: hidden; }
  .block-symbol { --mdc-icon-size: ${BLOCK_SYMBOL_PX}px; height: ${BLOCK_SYMBOL_PX}px; width: ${BLOCK_SYMBOL_PX}px; flex: none; }
  .grid.scroll .block[data-symbol][data-people] .people { position: static; justify-content: center;
    flex-direction: column; align-items: center; }
  .grid.scroll .block[data-symbol] .avatar + .avatar { margin-left: 0; margin-top: ${PICTURE_STEP_PX - PICTURE_PX}px; }
  .block-head { display: flex; align-items: center; gap: 2px; min-width: 0; }
  .block-head .block-icon, .block-head .block-state { align-self: flex-start; height: ${BLOCK_LINE_PX}px; }
  .block-time { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    flex: none; opacity: 0.9; }
  .block-head .block-time { margin-left: 4px; }
  .block-head .block-title { flex: 0 1 auto; }
  /* Two lines wrap between words only; a word too long for its line ends in an ellipsis (issue #100). */
  .block-title[data-two-lines] { white-space: normal; overflow-wrap: normal; word-break: normal; display: -webkit-box;
    -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .grid.scroll .block:not([data-compact]) .avatar { box-shadow: 0 0 0 1px var(--card-background-color, #fff); }
  /* Beside the panel the list may be as high as the grid. */
  .layout.wide .timeline { max-height: ${GRID_VISIBLE_PX.wide}px; }

  .calendar-view { container-type: inline-size; }
  .month { container-type: inline-size; font-size: 0.75em; }
  .month-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .month-weekday { text-align: center; color: var(--secondary-text-color); overflow: hidden; }
  .month-week { position: relative; --number-height: 18px; --bar-height: 16px; }
  .month-day { min-width: 0; min-height: 64px; padding: 1px; overflow: hidden; cursor: pointer;
    border-top: 1px solid var(--divider-color); display: flex; flex-direction: column; gap: 1px; }
  .month-day + .month-day { border-left: 1px solid var(--divider-color); }
  .month-day.other > * { opacity: 0.5; }
  .month-day.chosen { box-shadow: inset 0 0 0 2px var(--primary-color); }
  .day-number { flex: none; align-self: center; min-width: 22px; height: var(--number-height);
    line-height: var(--number-height); text-align: center; border-radius: 9px; }
  .month-day.today .day-number { background: var(--primary-color); color: var(--text-primary-color, #fff); }
  .bar-space { flex: none; }
  .month-event { display: flex; align-items: center; gap: 2px; min-width: 0; white-space: nowrap; overflow: hidden;
    border-radius: 3px; padding: 0 2px; line-height: 1.4; }
  .month-event[data-halo], .month-span[data-halo] { text-shadow: 0 0 2px #000, 0 0 3px #000; }
  .line-time { flex: none; opacity: 0.85; }
  .line-title { overflow: hidden; text-overflow: ellipsis; }
  .month-span { position: absolute; z-index: 1; margin-left: 1px; height: var(--bar-height); box-sizing: border-box;
    display: flex; align-items: center; gap: 2px; padding: 0 3px; overflow: hidden; border-radius: 3px;
    white-space: nowrap; }
  .month-span[data-continues-before] { border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .month-span[data-continues-after] { border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .month-span[data-index] { cursor: pointer; }
  .month-span[data-index]:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .month-routine { display: flex; align-items: center; gap: 2px; min-width: 0; white-space: nowrap; overflow: hidden;
    color: var(--secondary-text-color); --mdc-icon-size: 12px; }
  .month-routine .routine-icon { flex: none; }
  .routine-text { overflow: hidden; text-overflow: ellipsis; }
  .more { color: var(--secondary-text-color); text-align: center; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  .more-short { display: none; }
  .chosen-day { margin-top: 8px; }
  .chosen-day .day-title[role="button"] { cursor: pointer; }
  @container (max-width: 420px) {
    .month-week { --bar-height: 4px; }
    .month-event { height: 6px; padding: 0; }
    .line-time, .line-title, .month-span > *, .month-routine, .more-long { display: none; }
    .more-short { display: inline; }
    /* Thin bars are too small to hit: a tap chooses the day, the list below opens the event. */
    .month-event, .month-span { pointer-events: none; }
  }
  .day-panel { container-type: inline-size; }
  .day-panel-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .panel .day-panel-title { flex: 1; min-width: 0; text-align: start; font-size: 1.1em; font-weight: 500; }
  .day-panel-events { display: flex; flex-direction: column; min-width: 0; }

  .layout, .calendar-main { min-width: 0; }
  .layout.wide { display: grid; grid-template-columns: ${PANEL_WIDTH_PX}px minmax(0, 1fr); gap: 16px; }
  .layout.wide .panel-host { border-right: 1px solid var(--divider-color); padding-right: 16px; }
  .layout.narrow .period { display: none; }
  .panel { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 4px 0 8px; }
  .panel button { font: inherit; color: var(--primary-text-color); background: none; border: none;
    padding: 0; margin: 0; cursor: pointer; min-width: 0; }
  .panel button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .panel-caption { font-size: 0.75em; text-transform: uppercase; letter-spacing: 0.05em;
    color: var(--secondary-text-color); }
  .panel-date { font-size: 1.5em; color: var(--primary-text-color); overflow-wrap: anywhere; }
  .panel-toggle { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start;
    max-width: 100%; font-weight: 500; --mdc-icon-size: 20px; }
  .period-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* The narrow first row (issue #97): the title gives way, the buttons do not. */
  .panel-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .panel-head .panel-toggle { flex: 1 1 auto; min-width: 0; font-size: 1.2em; align-self: center;
    line-height: 32px; }
  .panel-nav { display: flex; align-items: center; gap: ${TOOLBAR_GAP_PX}px; flex: none; }
  .panel-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .person-switches { display: flex; flex-wrap: wrap; gap: 4px; flex: 0 1 auto; min-width: 0; }
  .person-switch { border-radius: 50%; flex: none; display: inline-flex; align-items: center;
    justify-content: center; line-height: 0; }
  /* A narrow page (issue #156): one row that scrolls sideways, without a bar;
     an edge with more behind it fades out. "Next" keeps its place at the right. */
  .person-switches.scroll { flex: 1 1 auto; flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden;
    overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .person-switches.scroll::-webkit-scrollbar { display: none; }
  .person-switches.scroll .person-switch { min-height: 44px; }
  .person-switches.scroll[data-more-after] {
    -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
    mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); }
  .person-switches.scroll[data-more-before] {
    -webkit-mask-image: linear-gradient(to right, transparent, #000 24px);
    mask-image: linear-gradient(to right, transparent, #000 24px); }
  .person-switches.scroll[data-more-before][data-more-after] {
    -webkit-mask-image: linear-gradient(to right, transparent, #000 24px, #000 calc(100% - 24px), transparent);
    mask-image: linear-gradient(to right, transparent, #000 24px, #000 calc(100% - 24px), transparent); }
  .panel-row.scroll .next.compact { flex: 0 0 auto; max-width: 50%; }
  .panel .avatar.calendar-icon { display: flex; align-items: center; justify-content: center; line-height: 0; }
  .panel .avatar { width: 32px; height: 32px; font-size: 14px; --mdc-icon-size: 20px;
    border: 2px solid var(--calendar-color, var(--divider-color)); }
  .panel [aria-pressed="false"] .avatar { opacity: 0.4; filter: grayscale(1); }
  .next { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .next:not(.compact) { border: 2px solid var(--next-color, var(--primary-color)); border-radius: 8px; padding: 8px; }
  .next[data-running]:not(.compact) { background: var(--next-color, var(--primary-color)); }
  .next[data-running] .next-when, .next[data-running] .next-time, .next[data-running] .next-title { color: inherit; }
  .next.compact { flex: 1 1 0; align-items: flex-end; text-align: right; font-size: 0.875em; }
  .next-when, .next-time { color: var(--secondary-text-color); font-size: 0.875em; }
  .next-when, .next-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .next-title { display: flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%;
    color: var(--primary-text-color); --mdc-icon-size: 18px; }
  .next.compact .next-icon { display: none; }
  .next .people { align-self: flex-end; }
  .next .people .avatar { width: 24px; height: 24px; font-size: 12px; --mdc-icon-size: 16px; border: none; }
  .panel-more { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .mini-month { display: flex; flex-direction: column; gap: 2px; font-size: 0.875em; }
  .mini-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .mini-weekday { text-align: center; color: var(--secondary-text-color); font-size: 0.875em; }
  .panel .mini-day { height: 28px; text-align: center; border-radius: 0; }
  .panel .mini-day.other { color: var(--secondary-text-color); }
  .panel .mini-day.in-period { background: color-mix(in srgb, var(--primary-color) 15%, transparent); }
  .panel .mini-day.today { background: var(--primary-color); color: var(--text-primary-color, #fff);
    border-radius: 14px; font-weight: 500; }
  .calendar-switches { display: flex; flex-direction: column; gap: 4px; padding-top: 8px;
    border-top: 1px solid var(--divider-color); }
  .panel .calendar-switch { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 40px;
    text-align: start; }
  .calendar-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .switch { flex: none; position: relative; width: 36px; height: 20px; border-radius: 10px;
    background: var(--disabled-color, #bdbdbd); }
  .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
    border-radius: 50%; background: #fff; }
  [aria-pressed="true"] .switch { background: var(--primary-color); }
  [aria-pressed="true"] .switch::after { left: 18px; }
  .panel-add { align-self: stretch; }

  /* The opened event (issue #65): a ring outside the block marks it. */
  [data-open] { outline: 2px solid var(--primary-text-color); outline-offset: 2px; z-index: 2; }
  .details { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 4px 0 8px;
    overflow-wrap: anywhere; }
  .details button { font: inherit; color: var(--primary-text-color); background: none; border: none;
    padding: 0; margin: 0; cursor: pointer; min-width: 0; }
  .details button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .details button[disabled] { cursor: default; opacity: 0.5; }
  .details-head { display: flex; align-items: flex-start; gap: 8px; }
  .details-back { flex: none; width: 32px; height: 32px; border-radius: 16px; --mdc-icon-size: 20px; }
  /* The head block is painted like the event (issue #96); the text color
     comes from paint() when filled and from the theme as an outline. */
  .details-block { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 10px 12px;
    border-radius: 12px; box-sizing: border-box; --mdc-icon-size: 28px; }
  .details-block[data-fill="outline"] { border: 2px solid transparent; background-origin: border-box;
    background-clip: padding-box, border-box; color: var(--primary-text-color); }
  .details-block[data-halo] { text-shadow: 0 0 2px #000, 0 0 3px #000; }
  .details-icon { flex: none; }
  .details-heading { display: flex; flex-direction: column; min-width: 0; }
  .details-name { font-size: 1.25em; font-weight: 500; }
  .details-when, .details-calendar { font-size: 0.875em; }
  .details-range { white-space: nowrap; }
  .details-entry .value { white-space: pre-line; }
  .details-skipped { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .chip-skipped { flex: none; border-radius: 10px; padding: 0 8px; font-size: 0.875em;
    background: var(--secondary-background-color, #eee); color: var(--secondary-text-color); }
  .reason { color: var(--secondary-text-color); }
  .details-plan { display: flex; flex-direction: column; gap: 4px; font-size: 0.875em; }
  .plan-line { display: grid; grid-template-columns: auto auto minmax(48px, 1fr); gap: 8px; align-items: center; }
  .plan-label { color: var(--secondary-text-color); }
  .plan-track { position: relative; height: 8px; }
  .plan-bar { position: absolute; top: 0; bottom: 0; min-width: 2px; border-radius: 4px; box-sizing: border-box; }
  .plan-bar.planned { border: 2px solid var(--event-color, var(--primary-color)); }
  .plan-bar.actual { background: var(--event-color, var(--primary-color)); }
  .plan-difference { color: var(--secondary-text-color); }
  .details-entries { display: flex; flex-direction: column; gap: 4px; }
  .details-entry { display: flex; flex-direction: column; }
  .details-entry.with-icon { flex-direction: row; align-items: center; gap: 6px; }
  .details-entry .entry-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
  .details-entry .label { font-size: 0.75em; color: var(--secondary-text-color); opacity: 1; }
  .details a.link { color: var(--primary-color); }
  .details-people { display: flex; flex-direction: column; gap: 4px; border-top: 1px solid var(--divider-color);
    padding-top: 8px; }
  .details .person-toggle { box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; min-height: 40px;
    text-align: start; --mdc-icon-size: 20px; }
  .details .avatar { width: 32px; height: 32px; font-size: 14px; --mdc-icon-size: 20px;
    border: 2px solid var(--calendar-color, var(--divider-color)); }
  .person-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .person-summary { font-size: 0.875em; color: var(--secondary-text-color); overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; }
  .person-more { display: flex; flex-direction: column; gap: 8px; padding: 0 0 8px 40px; }
  .person-actions, .details-actions, .details-menu { display: flex; flex-wrap: wrap; gap: 8px; }
  .details-foreign-note { color: var(--secondary-text-color); font-size: 0.875em; }
  .details-links { display: flex; flex-direction: column; gap: 8px; font-size: 0.875em; }
  .details-link { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .link-text { flex: 1 1 12em; color: var(--secondary-text-color); }
  .details .details-action { border: 1px solid var(--divider-color); border-radius: 16px; min-height: 32px;
    padding: 0 12px; }
  .details-actions { border-top: 1px solid var(--divider-color); padding-top: 8px; }
  .details-actions .details-action:first-child { background: var(--primary-color); border-color: var(--primary-color);
    color: var(--text-primary-color, #fff); }
  .details-menu { flex-direction: column; align-items: flex-start; }
  .sheet-backdrop { position: fixed; inset: 0; z-index: 7; background: rgba(0, 0, 0, 0.32); }
  /* The sheet is fixed to the viewport, so no margin of Home Assistant or the page lies below it: the
     phone's insets are added here, once, inside the padding, so the background still reaches the edge
     (issue #163). A side only gets what the centred sheet's own gap to that edge leaves uncovered. */
  .sheet { --cp-sheet-pad-top: 8px; --cp-sheet-pad-x: 16px; --cp-sheet-pad-bottom: 16px;
    --cp-sheet-gap: max(0px, (100vw - 560px) / 2);
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 8; margin: 0 auto; max-width: 560px;
    max-height: 85vh; overflow-y: auto; box-sizing: border-box;
    padding: var(--cp-sheet-pad-top)
      calc(var(--cp-sheet-pad-x) + max(0px, var(--safe-area-inset-right, 0px) - var(--cp-sheet-gap)))
      calc(var(--cp-sheet-pad-bottom) + var(--safe-area-inset-bottom, 0px))
      calc(var(--cp-sheet-pad-x) + max(0px, var(--safe-area-inset-left, 0px) - var(--cp-sheet-gap)));
    border-radius: 16px 16px 0 0; background: var(--ha-card-background, var(--card-background-color, #fff));
    box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.3); }

  /* Quick new event (issue #66). */
  .notice { display: flex; align-items: flex-start; gap: 8px; white-space: pre-line; }
  .notice-text { flex: 1; min-width: 0; }
  .notice-close { font: inherit; background: none; border: none; color: inherit; cursor: pointer; padding: 0 4px; }
  .quick { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 4px 0 8px; }
  .quick .error { white-space: pre-line; }
  .quick button { font: inherit; color: var(--primary-text-color); background: none; border: none;
    padding: 0; margin: 0; cursor: pointer; min-width: 0; }
  .quick button:focus-visible, .quick .quick-input:focus-visible { outline: 2px solid var(--primary-color);
    outline-offset: 1px; }
  .quick [disabled] { cursor: default; opacity: 0.5; }
  .quick-head { align-items: center; }
  .quick-title { flex: 1; min-width: 0; font-size: 1.1em; font-weight: 500; }
  .quick .quick-save { border-radius: 16px; min-height: 32px; padding: 0 16px; background: var(--primary-color);
    color: var(--text-primary-color, #fff); }
  .quick-section { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .quick-caption { font-size: 0.875em; font-weight: 500; color: var(--secondary-text-color); }
  .quick-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
  .quick .quick-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 12px;
    border: 1px solid var(--divider-color); border-radius: 16px; }
  .quick .quick-chip .avatar { width: 24px; height: 24px; font-size: 12px; --mdc-icon-size: 16px; margin-left: -8px;
    border: 2px solid var(--calendar-color, var(--divider-color)); }
  .quick [aria-pressed="true"] { background: var(--primary-color); border-color: var(--primary-color);
    color: var(--text-primary-color, #fff); }
  .quick-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 6px; }
  .quick .quick-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    min-height: 56px; padding: 6px 4px; border: 1px solid var(--divider-color); border-radius: 8px;
    text-align: center; font-size: 0.875em; }
  .quick-range { font-weight: 500; white-space: nowrap; }
  .quick-field { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .quick-label { font-size: 0.75em; color: var(--secondary-text-color); }
  .quick-input { font: inherit; color: var(--primary-text-color); min-width: 0; min-height: 32px; box-sizing: border-box;
    padding: 4px 8px; border: 1px solid var(--divider-color); border-radius: 8px;
    background: var(--card-background-color, transparent); }
  textarea.quick-input { min-height: 64px; resize: vertical; }
  .quick-check { display: flex; align-items: center; gap: 8px; }
  .quick-check .quick-input { min-height: 0; }
  .quick-box-row { display: flex; flex-direction: row; align-items: center; gap: 12px; min-height: 44px; cursor: pointer; }
  .quick-box { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--primary-color); }
  .quick-box-text { min-width: 0; overflow-wrap: anywhere; }
  .quick .quick-box:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .quick .quick-more { display: flex; align-items: center; gap: 4px; align-self: flex-start; font-weight: 500;
    --mdc-icon-size: 20px; }
  .quick .quick-offer { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 4px 8px;
    text-align: start; border-bottom: 1px solid var(--divider-color); border-radius: 8px; }
  .quick .quick-offer .avatar { width: 28px; height: 28px; font-size: 13px; --mdc-icon-size: 18px;
    border: 2px solid var(--calendar-color, var(--divider-color)); }
  .quick .quick-offer[aria-pressed="true"] .person-summary { color: inherit; }
  /* A page (issue #107): the card fills the height it is given and only the
     view scrolls inside it, so the page itself gets no second scroll bar.
     The frame wins over the looks below by specificity. */
  :host(.page) { height: 100%; }
  :host(.page) ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
  :host(.page) .card-content { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  :host(.page) .layout { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  :host(.page) .layout.wide { display: grid; grid-template-rows: minmax(0, 1fr); }
  :host(.page) .layout.wide .panel-host { min-height: 0; overflow-y: auto; }
  :host(.page) .search-host { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  :host(.page) .calendar-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  :host(.page) .calendar-main > .timeline, :host(.page) .calendar-main > .calendar-view {
    flex: 1 1 auto; min-height: 0; max-height: none; overflow-x: hidden; overflow-y: auto; }
  :host(.page) .calendar-view > .grid.scroll { height: 100%; display: flex; flex-direction: column; }
  :host(.page) .grid.scroll > * { flex: none; }
  :host(.page) .grid.scroll > .grid-scroll { flex: 1 1 auto; min-height: 0; }
  /* Room the page keeps free under its floating button (issue #111). */
  :host(.page) .calendar-main > .timeline, :host(.page) .calendar-main > .calendar-view:not(:has(> .grid.scroll)),
  :host(.page) .grid.scroll > .grid-scroll { padding-bottom: var(--cunning-plan-fab-space, 0px); }
  /* Wide: a thin border and rounded corners; narrow: the full width, no frame. */
  :host(.page:not(.page-narrow)) ha-card { border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px); }
  :host(.page.page-narrow) ha-card { border: none; border-radius: 0; box-shadow: none; margin: 0; }
` + `
  /* Look "bubble" (issue #68): only the CSS differs, the structure is the same. Colors come from the
     theme or from --bubble-* when Bubble Card sets them; Bubble Card itself is not needed. */
  :host(.look-bubble) {
    --cp-radius: var(--bubble-border-radius, 28px);
    --cp-background: var(--bubble-main-background-color, var(--ha-card-background, var(--card-background-color)));
    --cp-pill: var(--bubble-button-background-color, color-mix(in srgb, var(--primary-text-color) 8%, transparent));
    --cp-pill-radius: 999px;
    --cp-block-radius: 12px;
    --ha-card-border-width: 0;
    --ha-card-border-radius: var(--cp-radius);
  }
  :host(.look-bubble) ha-card { border: none; border-radius: var(--cp-radius); background: var(--cp-background);
    box-shadow: none; }
  :host(.look-bubble) .card-content { padding: 0 20px 12px; }
  :host(.look-bubble) .day-title { background: var(--cp-background); border-bottom: none; }
  :host(.look-bubble) .event { padding: 8px 12px; margin: 4px 0; border-radius: var(--cp-radius);
    background: var(--cp-pill); }
  :host(.look-bubble) .event + .event, :host(.look-bubble) .routine-items,
  :host(.look-bubble) .routine-items + .event { border-top: none; }
  :host(.look-bubble) .routine-items { padding-left: 0; }
  :host(.look-bubble) .type-badge, :host(.look-bubble) .routine-icons { border-radius: 50%; }
  :host(.look-bubble) .card-actions { border-top: none; }
  :host(.look-bubble) .toolbar button { border: none; border-radius: var(--cp-pill-radius); height: 36px;
    padding: 0 12px; background: var(--cp-pill); }
  :host(.look-bubble) .view-buttons button { padding: 0 10px; }
  :host(.look-bubble) .toolbar button[aria-pressed="true"] { background: var(--primary-color);
    color: var(--text-primary-color); }
  /* Narrow, the first row and the views stay one row each at 350 px (issue #97). */
  :host(.look-bubble) .panel-head .nav-button { border: none; border-radius: var(--cp-pill-radius); height: 36px;
    padding: 0 8px; background: var(--cp-pill); }
  :host(.look-bubble) .layout.narrow .toolbar button { padding: 0; }
  :host(.look-bubble) .panel-head .panel-toggle { line-height: 36px; }
  :host(.look-bubble) .block, :host(.look-bubble) .chip, :host(.look-bubble) .month-event,
  :host(.look-bubble) .month-span { border-radius: var(--cp-block-radius); }
  :host(.look-bubble) .block[data-continues-before] { border-top-left-radius: 0; border-top-right-radius: 0; }
  :host(.look-bubble) .block[data-continues-after] { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
  :host(.look-bubble) .month-span[data-continues-before], :host(.look-bubble) .allday-bar[data-continues-before] {
    border-top-left-radius: 0; border-bottom-left-radius: 0; }
  :host(.look-bubble) .month-span[data-continues-after], :host(.look-bubble) .allday-bar[data-continues-after] {
    border-top-right-radius: 0; border-bottom-right-radius: 0; }
  :host(.look-bubble) .col-head.today .date, :host(.look-bubble) .day-number { border-radius: var(--cp-pill-radius); }
  :host(.look-bubble) .month-day.chosen { box-shadow: inset 0 0 0 2px var(--primary-color);
    border-radius: var(--cp-block-radius); }
  :host(.look-bubble) .layout.wide .panel-host { border-right: none; }
  :host(.look-bubble) .next:not(.compact) { border-radius: var(--cp-radius); background: var(--cp-pill); }
  :host(.look-bubble) .next[data-running]:not(.compact) { background: var(--next-color, var(--primary-color)); }
  :host(.look-bubble) .calendar-switches { border-top: none; }
  :host(.look-bubble) .panel .calendar-switch { padding: 0 12px; border-radius: var(--cp-pill-radius);
    background: var(--cp-pill); }
  :host(.look-bubble) .panel .mini-day.in-period { background: var(--cp-pill); }
  /* Today stays the primary color inside the shown period too (issue #98): it has to be at least as
     specific as the in-period rule above, and come after it. */
  :host(.look-bubble) .panel .mini-day.today, :host(.look-bubble) .panel .mini-day.in-period.today {
    background: var(--primary-color); color: var(--text-primary-color); border-radius: var(--cp-pill-radius); }
  :host(.look-bubble) .details .details-action, :host(.look-bubble) .quick .quick-chip,
  :host(.look-bubble) .quick .quick-save, :host(.look-bubble) .quick .quick-more {
    border: none; border-radius: var(--cp-pill-radius); background: var(--cp-pill); }
  :host(.look-bubble) .details-actions { border-top: none; }
  :host(.look-bubble) .details-actions .details-action:first-child, :host(.look-bubble) .quick .quick-save,
  :host(.look-bubble) .quick [aria-pressed="true"] { background: var(--primary-color);
    color: var(--text-primary-color); }
  :host(.look-bubble) .details .details-back { border-radius: 50%; background: var(--cp-pill); }
  :host(.look-bubble) .details .person-toggle { border-radius: var(--cp-pill-radius); padding: 0 8px;
    background: var(--cp-pill); }
  :host(.look-bubble) .details-people { border-top: none; }
  :host(.look-bubble) .quick .quick-tile, :host(.look-bubble) .quick .quick-offer { border: none;
    border-radius: var(--cp-block-radius); background: var(--cp-pill); }
  /* A chosen tile or offer keeps the primary color (issue #98); it comes after the rule above. */
  :host(.look-bubble) .quick .quick-tile[aria-pressed="true"], :host(.look-bubble) .quick .quick-offer[aria-pressed="true"] {
    background: var(--primary-color); color: var(--text-primary-color); }
  :host(.look-bubble) .quick-input { border: none; border-radius: var(--cp-block-radius); background: var(--cp-pill); }
  :host(.look-bubble) .chip-skipped { border-radius: var(--cp-pill-radius); }
  :host(.look-bubble) .sheet { border-radius: var(--cp-radius) var(--cp-radius) 0 0; background: var(--cp-background);
    --cp-sheet-pad-top: 12px; --cp-sheet-pad-x: 20px; --cp-sheet-pad-bottom: 20px; }

`;

const Base = globalThis.HTMLElement ?? class {};

export class CunningPlanCard extends Base {
  static getStubConfig(hass) {
    return stubConfig(hass);
  }

  static getConfigElement() {
    return document.createElement(EDITOR_TAG);
  }

  setConfig(config) {
    this._config = normalizeConfig(config);
    this._entries = calendarEntries(config);
    // A new config (e.g. from the editor) keeps the view if it still offers it.
    if (!this._config.views.includes(this._view)) this._view = this._config.default_view;
    // Calendars switched off live in the card only (ADR-0009), not stored.
    if (!this._hidden) this._hidden = new Set();
    // So do the days whose daily routine is open in the list.
    if (!this._routinesOpen) this._routinesOpen = new Set();
    if (!this._keepEvents()) {
      this._events = null;
      this._upcoming = null;
      this._scrolled = false;
    }
    this._errors = [];
    this._restorePage();
    this._load();
    if (this.search && this._searchState?.pending) this._loadSearch(this._searchState);
  }

  /**
   * On a page, a new config only means that calendars came or went: the events
   * of the others stay, so nothing flickers and an opened event stays open.
   */
  _keepEvents() {
    if (!this._page || !this._events) return false;
    const still = new Set(this._config.entities);
    const keep = (events) => events?.filter((event) => still.has(event.entity)) ?? null;
    this._setEvents(keep(this._events));
    this._upcoming = keep(this._upcoming);
    for (const map of [this._failed, this._loadedAt]) {
      for (const entity of [...(map?.keys() ?? [])]) if (!still.has(entity)) map.delete(entity);
    }
    return true;
  }

  _setEvents(events) {
    this._events = events;
    events.forEach((event, index) => {
      event.index = index;
    });
  }

  /** On a page, take the stored view and switched-off calendars once. */
  _restorePage() {
    if (!this._page || !this._config || this._pageRestored) return false;
    this._pageRestored = true;
    const stored = readPageState();
    let changed = false;
    if (stored.view && this._config.views.includes(stored.view) && stored.view !== this._view) {
      this._view = stored.view;
      this._anchor = null;
      changed = true;
    }
    if (stored.hidden.length) {
      this._hidden = new Set(stored.hidden);
      changed = true;
    }
    return changed;
  }

  /** On a page, store the view and the switched-off calendars. */
  _storePage() {
    if (!this._page) return;
    const shown = (this._entries ?? []).map((entry) => entry.entity);
    const known = rememberedCalendars(shown, this._hidden, this._hass);
    writePageState({ view: this._view, hidden: this._hidden }, known);
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    this._watchConnection();
    if (this._dialogForm) this._dialogForm.hass = hass;
    if (!this._config) return;
    if (shouldReload(previous, hass, this._config.entities)) {
      // A search kept for Back loads again when it is shown (issue #225).
      this._searchDirty = true;
      this._load();
    } else if (textLanguage(previous) !== textLanguage(hass)) this._render();
  }

  connectedCallback() {
    this._watchConnection();
    // Once a minute: running events can pass their end, and at midnight
    // today moves, which needs new events.
    this._timer = setInterval(() => this._tick(), MINUTE_MS);
    // The width of the card, not of the screen, places the panel; it can
    // change at any time (a sidebar opens, an edit mode, a rotated tablet).
    if (!this._resizeObserver && globalThis.ResizeObserver) {
      this._resizeObserver = new ResizeObserver((entries) => this._resized(entries.at(-1)?.contentRect?.width));
    }
    this._resizeObserver?.observe(this);
    if (this._stale) this._load();
    this._stale = false;
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    clearTimeout(this._retry);
    clearTimeout(this._lateLoad);
    this._resizeObserver?.disconnect();
    this._unwatchConnection();
    this._watch?.drop();
    this._stale = true;
  }

  getCardSize() {
    return 6;
  }

  // --- Page mode (issue #107) ---

  /** Set by the page in the sidebar: `{ narrow }`, or null on a dashboard. */
  set page(value) {
    this._page = pageMode(value);
    if (this._restorePage()) this._load();
    else this._render();
  }

  get page() {
    return this._page ?? null;
  }

  /** Whether the user may add events; the page shows its own button by it. */
  get canAdd() {
    return this._addTargets().length > 0;
  }

  /** Whether a new or opened event, or a dialog, covers the card (issue #111). */
  get covering() {
    return Boolean(this._quick || this._opened || this._edit || this.search);
  }

  /**
   * Set by the page from its address (`…/calendar/search`, issue #225): the
   * search stands in place of the calendar. Only a page searches.
   */
  set search(value) {
    const open = Boolean(value) && Boolean(this._page);
    // After a tap on a result the page may draw once more before its new
    // address is there; that old "open" must not use up the kept search (#237).
    if (!open) this._resultLeaving = false;
    else if (this._resultLeaving) return;
    if (open === Boolean(this._searchOpen)) return;
    this._searchOpen = open;
    if (open) this._startSearch();
    else this._leaveSearch();
    this._render();
  }

  get search() {
    return Boolean(this._searchOpen);
  }

  /** Ask the page for `open`, `close` or, after a tap on a result, `result`. */
  _tellSearch(action) {
    this.dispatchEvent?.(new CustomEvent(SEARCH_EVENT, { detail: { action } }));
  }

  /** The magnifier: a new search, loaded anew. */
  _askSearch() {
    this._searchState = null;
    this._resultLeaving = false;
    this._tellSearch('open');
  }

  /**
   * Open the search. Back from an opened result finds it as it was, text and
   * results, and loads again only when something changed meanwhile; any other
   * opening starts empty and loads.
   */
  _startSearch() {
    this._quick = null;
    this._quickDrawn = null;
    this._opened = null;
    const kept = this._searchState?.kept ? this._searchState : null;
    if (kept) {
      kept.kept = false;
      kept.focus = true;
      if (this._searchDirty || !kept.prepared) this._loadSearch(kept);
      return;
    }
    this._searchState = { text: '', events: null, prepared: null, failed: [], loading: true, showAll: {}, focus: true, kept: false };
    this._loadSearch(this._searchState);
  }

  /** The search went (Back, Esc, another tab): only one left for a result is kept. */
  _leaveSearch() {
    if (!this._searchState?.kept) this._searchState = null;
  }

  /** The search module, loaded beside the card when it is first needed. */
  _searchModule() {
    this._searchLibLoading ??= import(besideUrl(import.meta.url, SEARCH_FILENAME)).then(
      (module) => (this._searchLib = module),
      (error) => {
        console.error('cunning-plan-card: the search could not be loaded', error);
        return null;
      },
    );
    return this._searchLibLoading;
  }

  /** One request per shown calendar, also those switched off, a year back and ahead. */
  async _loadSearch(state) {
    state.loading = true;
    state.seq = (state.seq ?? 0) + 1;
    const seq = state.seq;
    this._searchDirty = false;
    const module = await this._searchModule();
    const hass = this._hass;
    if (this._searchState !== state || state.seq !== seq) return;
    // Opened by its address, the page may not have given the calendars yet.
    state.pending = !module || !hass || !this._config;
    if (state.pending) return;
    // The field is there while the calendars answer.
    this._render();
    const { timeZone } = displayContext(hass);
    const range = module.searchRange(this._today(), timeZone);
    const { events, failed } = await module.loadSearch(hass, this._config.entities, range, timeZone);
    if (this._searchState !== state || state.seq !== seq) return;
    state.events = events;
    state.failed = failed;
    state.prepared = null;
    state.loading = false;
    this._render();
  }

  /** What the rows are drawn with: the calendar's context. */
  _searchContext(ctx) {
    const state = this._searchState;
    // Merged and folded once per load; typing only filters.
    if (state.events && !state.prepared) state.prepared = this._searchLib.prepareSearch(state.events, ctx);
    return state;
  }

  /** Draw the search in place of the calendar; the field is built once. */
  _renderSearch(ctx) {
    const module = this._searchLib;
    const state = this._searchState;
    if (!module || !state) {
      this._searchHost.replaceChildren(el(document, 'div', 'message', t(ctx.lang, 'loading')));
      this._searchView = null;
      if (!this._searchLibLoading) this._searchModule().then(() => this._render());
      return;
    }
    if (!this._searchView) {
      const style = el(document, 'style');
      style.textContent = module.SEARCH_STYLES;
      const view = module.createSearchView(document);
      view.input.addEventListener('input', () => {
        if (!this._searchState) return;
        this._searchState.text = view.input.value;
        this._searchState.showAll = {};
        this._render();
      });
      view.root.addEventListener('click', (ev) => this._searchClick(ev));
      view.root.addEventListener('keydown', (ev) => {
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.getAttribute?.('role') === 'button') {
          ev.preventDefault();
          this._searchClick(ev);
        }
      });
      this._searchView = view;
      this._searchHost.replaceChildren(style, view.root);
    }
    const view = this._searchView;
    module.labelSearchView(view, ctx.lang);
    if (view.input.value !== state.text) view.input.value = state.text;
    const model = module.searchModel(this._searchContext(ctx), ctx);
    this._searchItems = model.items;
    // A row or "Show all" that had the keyboard focus keeps it.
    const focused = this._root?.activeElement;
    let selector = null;
    if (focused && view.results.contains?.(focused)) {
      const index = focused.getAttribute?.('data-index');
      const more = focused.getAttribute?.('data-more');
      if (index != null) selector = `[data-index="${index}"]`;
      else if (more != null) selector = `[data-more="${more}"]`;
    }
    // The minute's redraw keeps where the results were scrolled to; new text starts at the top.
    let scrollTop = state.drawnText === state.text ? view.results.scrollTop : 0;
    // Back from a result: where the list was, once its rows are there again.
    if (state.scroll != null && !state.loading) {
      scrollTop = state.scroll;
      state.scroll = null;
    }
    state.drawnText = state.text;
    view.results.replaceChildren(...module.renderSearchResults(document, model, ctx));
    view.results.scrollTop = scrollTop;
    if (selector) view.results.querySelector?.(selector)?.focus?.();
    if (state.focus) {
      state.focus = false;
      view.input.focus?.();
    }
  }

  _searchClick(ev) {
    if (ev.target.closest?.('[data-act="search-back"]')) {
      this._tellSearch('close');
      return;
    }
    const more = ev.target.closest?.('[data-more]')?.getAttribute('data-more');
    if (more && this._searchState) {
      this._searchState.showAll = { ...this._searchState.showAll, [more]: true };
      this._render();
      return;
    }
    const index = ev.target.closest?.('[data-index]')?.getAttribute('data-index');
    if (index != null) this._openResult(Number(index));
  }

  /**
   * A tap on a result: the search is kept for Back, the page goes to the
   * calendar, and the event opens on its day. A calendar switched off there
   * is switched on first, else it could not open.
   */
  _openResult(position) {
    const item = this._searchItems?.[position];
    const state = this._searchState;
    if (!item || !state) return;
    const { entity, uid, recurrenceId, startDay } = item.event;
    if (this._hidden?.has(entity)) {
      this._hidden.delete(entity);
      this._storePage();
    }
    state.kept = true;
    // Hidden, the list may forget where it was scrolled to.
    state.scroll = this._searchView?.results?.scrollTop ?? null;
    this._searchOpen = false;
    this._resultLeaving = true;
    this._tellSearch('result');
    this.openEvent({ entity, uid, recurrenceId, day: startDay });
  }

  /**
   * On a page, tell it when `covering` or `canAdd` changed: it hides its
   * floating button and shows "New event" by them (issue #111).
   */
  _tellPage() {
    if (!this._page) return;
    const key = `${this.covering}|${this.canAdd}`;
    if (key === this._pageToldKey) return;
    this._pageToldKey = key;
    this.dispatchEvent?.(new CustomEvent(PAGE_CHANGED_EVENT));
  }

  /** Open a new event, once the events are loaded. */
  async openNew() {
    await this._whenLoaded();
    this._openQuick();
  }

  /**
   * Show `day` and open the event `entity`/`uid`/`recurrenceId` on it, once
   * its events are loaded. An event that is not there any more (deleted,
   * its calendar switched off) leaves only the day shown.
   */
  async openEvent({ entity, uid, recurrenceId = null, day } = {}) {
    if (day) {
      const today = this._today();
      if (this._view === 'month') {
        this._navigate('month', day === today ? null : day);
        this._chosen = day;
      } else {
        this._navigate(this._view, day === today ? null : day);
      }
    }
    await this._whenLoaded();
    // What the calendar shows: switched-off calendars left out, merged as drawn.
    const looks = calendarLooks(this._entries, this._calendars ?? {}, this._hass, this._foreign ?? {});
    const shown = mergeEvents(hideCalendars(this._events ?? [], this._hidden), looks);
    const found = findOpened(shown, { entity, uid: uid ?? null, recurrenceId: recurrenceId ?? null });
    const member = found && membersOf(found).find((m) => m.entity === entity && m.uid === uid);
    const index = member?.index ?? found?.index;
    if (index != null && uid) this._openDetails(index);
    else this._render();
  }

  /** Whether the events of the shown period are there and no load is running. */
  _isLoaded() {
    if (!this._config || !this._hass || this._loading) return false;
    if (!this._config.entities.length) return true;
    if (!this._events || !this._window) return false;
    const period = this._period();
    return this._window.firstDay === period.firstDay && this._window.lastDay === period.lastDay;
  }

  /** Resolves once the events of the shown period are loaded. */
  _whenLoaded() {
    if (this._isLoaded()) return Promise.resolve();
    return new Promise((resolve) => (this._waiting ??= []).push(resolve));
  }

  _settle() {
    if (!this._waiting?.length || !this._isLoaded()) return;
    const waiting = this._waiting;
    this._waiting = [];
    for (const resolve of waiting) resolve();
  }

  _tick() {
    if (!this._hass || !this._config) return;
    if (this._window && this._today() !== this._window.today) {
      // Today moves; a period the user navigated to (`_anchor`) stays.
      this._scrolled = false;
      this._load();
    } else if (this._page && (this._failed?.size || this._notReady)) {
      // Nothing may change in Home Assistant when a calendar works again.
      this._load();
    } else {
      this._render();
    }
  }

  _today() {
    return dayKey(new Date(), displayContext(this._hass).timeZone);
  }

  _resized(width) {
    if (!Number.isFinite(width)) return;
    // On the page the card may have been drawn behind the tab Today, where
    // nothing can scroll: once it is seen, it goes to its time.
    const seen = this._page && width > 0 && !(this._width > 0);
    if (seen && this._width == null) this._scrolled = false;
    this._width = width;
    if (!this._config) return;
    const layout = panelLayout(this._config.panel, width, this._layout);
    // A scrolling grid also redraws when its width changed noticeably, so
    // that times and pictures fit the new columns.
    const grid = layout !== 'off' && this._view !== 'list' && this._view !== 'month';
    const moved = grid && Math.abs(width - (this._drawnWidth ?? width)) >= 16;
    this._drawnWidth ??= width;
    if (layout !== this._layout || moved || seen || isTight(width) !== this._tight) {
      this._drawnWidth = width;
      this._render();
    }
  }

  /** The period of the current view; `_anchor` null means "around today". */
  _period(today = this._today()) {
    return viewPeriod(this._view, this._anchor ?? today, {
      firstWeekday: firstWeekday(this._hass),
      daysBack: this._config.days_back,
      daysAhead: this._config.days_ahead,
      daysCount: this._config.days_count,
    });
  }

  /** Switch view and/or day; the other stays. */
  _navigate(view, anchor) {
    this._view = view;
    this._anchor = anchor;
    this._storePage?.();
    // Another month starts without a choice: today if it has it, else its 1st.
    this._chosen = null;
    this._scrolled = false;
    this._load();
  }

  _step(direction) {
    const today = this._today();
    this._navigate(
      this._view,
      stepAnchor(this._view, this._anchor ?? today, direction, {
        daysBack: this._config.days_back,
        daysAhead: this._config.days_ahead,
        daysCount: this._config.days_count,
      }),
    );
  }

  _watchConnection() {
    const connection = this._hass?.connection;
    if (!this.isConnected || connection === this._connection) return;
    this._unwatchConnection();
    if (!connection?.addEventListener) return;
    this._connection = connection;
    // Subscriptions do not survive a lost connection; the load after it makes
    // them again, also those that failed while it was gone.
    this._onReady = () => {
      this._watch?.lost();
      this._load();
    };
    this._onLost = () => this._watch?.lost();
    connection.addEventListener('ready', this._onReady);
    connection.addEventListener('disconnected', this._onLost);
  }

  _unwatchConnection() {
    this._connection?.removeEventListener?.('ready', this._onReady);
    this._connection?.removeEventListener?.('disconnected', this._onLost);
    this._connection = null;
  }

  async _load() {
    const hass = this._hass;
    const config = this._config;
    if (!hass || !config) return;
    this._render();
    if (!config.entities.length) {
      this._loading = false;
      this._watchPeriods = [];
      this._syncWatch();
      this._settle();
      return;
    }
    const seq = (this._seq = (this._seq ?? 0) + 1);
    // openNew and openEvent wait for this (issue #107).
    this._loading = true;
    const { timeZone } = displayContext(hass);
    const today = this._today();
    const period = this._period(today);
    const span = { today, ...period, ...periodSpan(period, timeZone) };
    const queryOf = ({ start, end }) =>
      `start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;
    const query = queryOf(span);
    // "Next event" looks NEXT_DAYS ahead, also past the shown period: one more
    // query per calendar and load, unless the period already covers it.
    const now = new Date();
    const ahead = { start: now, end: new Date(now.getTime() + NEXT_DAYS * DAY_MS) };
    const askAhead = config.panel !== 'off' && !(span.start <= ahead.start && ahead.end <= span.end);
    const [setup, results, upcoming] = await Promise.all([
      hass.callWS({ type: `${DOMAIN}/config` }).then(
        (result) => result,
        () => ({ types: this._types ?? {}, calendars: this._calendars ?? {}, foreign: this._foreign ?? {} }),
      ),
      Promise.all(
        config.entities.map((entity) =>
          hass.callApi('GET', `calendars/${entity}?${query}`).then(
            (events) => ({ entity, events }),
            () => ({ entity, error: true }),
          ),
        ),
      ),
      askAhead
        ? Promise.all(
            config.entities.map((entity) =>
              hass.callApi('GET', `calendars/${entity}?${queryOf(ahead)}`).then(
                (events) => ({ entity, events }),
                // A calendar that cannot be read has no next event.
                () => ({ entity, events: [], error: true }),
              ),
            ),
          )
        : null,
    ]);
    if (seq !== this._seq) return;
    // While our integration reloads, the answer has no settings and lacks
    // types and calendars: a page keeps what it has, also the right to create
    // a type, and asks again.
    const notReady = Boolean(this._page && !setup.settings);
    if (!notReady || !Object.keys(this._calendars ?? {}).length) {
      this._types = setup.types ?? {};
      this._calendars = setup.calendars ?? {};
      this._foreign = setup.foreign ?? {};
      this._canEdit = setup.settings?.can_edit === true;
      this._entryId = setup.entry_id ?? null;
    }
    this._retryWhenReady(notReady);
    const kept = this._page ? this._keptCalendars(results, span) : new Set();
    const before = { events: this._events, upcoming: this._upcoming };
    this._window = span;
    this._errors = results.filter((r) => r.error).map((r) => r.entity);
    const wanted = new Set(config.types);
    const normalize = (list, old) =>
      list
        .flatMap((r) =>
          r.error && kept.has(r.entity)
            ? (old ?? []).filter((event) => event.entity === r.entity)
            : (r.events ?? []).map((raw) => normalizeEvent(raw, r.entity, timeZone)),
        )
        .filter((event) => event && (!wanted.size || wanted.has(event.type)));
    this._upcoming = upcoming ? normalize(upcoming, before.upcoming) : null;
    this._setEvents(normalize(results, before.events));
    this._loading = false;
    // The next event's days, whole, so that the period stays the same all day.
    const aheadDays = askAhead && {
      start: startOfDay(today, timeZone),
      end: startOfDay(addDays(today, NEXT_DAYS + 1), timeZone),
    };
    this._watchPeriods = [span, aheadDays];
    this._syncWatch();
    this._render();
    this._settle();
  }

  /** Subscribe to the shown foreign calendars for the loaded periods (issue #126). */
  _syncWatch() {
    this._watch ??= new CalendarWatch(() => {
      this._searchDirty = true;
      this._load();
    });
    if (!this.isConnected || !this._config) {
      this._watch.drop();
      return;
    }
    const shown = this._config.entities.filter((entity) => !this._hidden?.has(entity));
    const entities = watchedCalendars(shown, this._hass, this._calendars);
    this._watch.sync(this._hass?.connection, watchWanted(entities, this._watchPeriods ?? []));
  }

  /**
   * On a page, note which calendars failed since when. Returns those whose
   * events of the same period are still there: they stay until the calendar
   * can be read again, so a short outage changes nothing on the page.
   */
  _keptCalendars(results, span) {
    const same = this._window?.firstDay === span.firstDay && this._window?.lastDay === span.lastDay;
    this._failed ??= new Map();
    this._loadedAt ??= new Map();
    const now = Date.now();
    for (const { entity, error } of results) {
      if (!error) {
        this._failed.delete(entity);
        this._loadedAt.set(entity, now);
      } else {
        if (!this._failed.has(entity)) this._failed.set(entity, now);
        if (!same) this._loadedAt.delete(entity);
      }
    }
    return new Set(this._loadedAt.keys());
  }

  /** Once soon after an answer that came too early, then with each tick. */
  _retryWhenReady(notReady) {
    clearTimeout(this._retry);
    this._notReady = notReady;
    if (!notReady) this._retried = false;
    else if (!this._retried && this.isConnected) {
      this._retry = setTimeout(() => {
        this._retried = true;
        this._load();
      }, NOT_READY_RETRY_MS);
    }
  }

  /** The shown calendars the user may change. */
  _controllable() {
    return (this._config?.entities ?? []).filter((entity) => canControl(this._calendars, entity));
  }

  /** Where a new event may go: ours first, then foreign ones that can be written to (ADR-0011). */
  _addTargets() {
    const foreign = writableForeign(this._config?.entities, { calendars: this._calendars, foreign: this._foreign, hass: this._hass });
    return [...this._controllable(), ...foreign];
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

  /**
   * The form for a new event (`event` null) or an existing one. `targets`:
   * the events a save, delete or progress button acts on, one per calendar
   * (the opened event's people); the form shows the first. `mode` starts in
   * another step (skip, delete); Back then closes instead of going to the form.
   */
  async _openDialog(event, { targets = event ? [event] : [], mode = 'edit' } = {}) {
    const calendars = this._controllable();
    const removing = mode === 'delete';
    // Deleting also reaches foreign calendars, which need no calendar of ours.
    const foreignCtx = { calendars: this._calendars, foreign: this._foreign ?? {}, hass: this._hass };
    // A foreign event is changed by Home Assistant's command, which needs no calendar of ours.
    const changing = mode === 'edit' && Boolean(event) && targets.every((target) => foreignChangeable(target, foreignCtx));
    if ((!calendars.length && !removing && !changing) || this._edit) return;
    if (
      event &&
      !targets.every(
        (target) =>
          canControl(this._calendars, target.entity) ||
          (removing && foreignDeletable(target, foreignCtx)) ||
          (mode === 'edit' && foreignChangeable(target, foreignCtx)),
      )
    ) {
      return;
    }
    const ctx = this._editContext();
    const foreign = new Set(targets.filter((target) => !isOwnCalendar(target.entity, ctx)).map((t) => t.entity));
    // Of a merged event the foreign calendars are off at first.
    const picked = new Set(
      targets.length > 1 ? targets.filter((t) => !foreign.has(t.entity)).map((t) => t.entity) : targets.map((t) => t.entity),
    );
    // Week, day and month preset a new event to the day shown (the chosen
    // one in the month), if not today.
    const today = this._today();
    let shown = null;
    if (this._view === 'month') shown = this._choice?.day;
    else if (this._view !== 'list') shown = this._anchor;
    const day = shown && shown !== today ? shown : null;
    let form;
    if (!event) form = newForm(calendars[0], ctx, new Date(), day);
    else form = changing ? foreignFormFromEvent(event, ctx) : formFromEvent(event, ctx);
    this._edit = {
      event,
      targets,
      initial: form,
      form,
      calendars: event ? [] : calendars,
      mode: 'edit',
      start: mode,
      error: '',
      busy: false,
      reason: '',
      foreign,
      picked,
    };
    // The delete question needs no form.
    if (mode !== 'delete' && !globalThis.customElements?.get('ha-form')) {
      this._edit.mode = 'loading';
      this._renderDialog();
      if (!(await this._waitForForm())) return;
      this._edit.mode = 'edit';
    }
    if (mode === 'delete') this._delete();
    else if (mode === 'skip') this._setMode('skip');
    else this._renderDialog();
  }

  /** Waits for ha-form; false if it took too long or the dialog was closed. */
  async _waitForForm() {
    const edit = this._edit;
    const ready = await ensureFormElements();
    if (this._edit !== edit) return false;
    if (!ready) {
      edit.mode = 'unavailable';
      this._renderDialog();
    }
    return ready;
  }

  async _retryForm() {
    const start = this._edit.start;
    this._edit.mode = 'loading';
    this._renderDialog();
    if (!(await this._waitForForm())) return;
    if (start === 'skip') this._setMode('skip');
    else this._setMode('edit');
  }

  /** Back from skip, a question or a confirmation: to the form, or closed. */
  _back() {
    if (this._edit.start === 'edit') this._setMode('edit');
    else this._closeDialog();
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
    const heading = editHeading(edit, lang);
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
    // ADR-0008: the times of a linked event come from the foreign calendar.
    const sourced = edit.targets.find((target) => target.source);
    const fixed = sourced ? fixedTimesNote(sourced, { ...ctx, looks: this._looks, hass: this._hass }) : null;
    const foreignForm = this._foreignEdit();
    this._dialogForm.schema = formSchema(edit.form, ctx, {
      calendars: edit.calendars,
      repeat: edit.event ? repeatChoices(edit.event, ctx) : undefined,
      fixedTimes: Boolean(fixed),
      foreign: foreignForm,
    });
    this._dialogForm.computeLabel = (item) => formLabel(item, ctx, this._edit?.form ?? edit.form);
    this._dialogForm.disabled = edit.busy;

    const custom = editing && !fixed && edit.form.repeat === 'custom' && edit.event?.rrule;
    let note = '';
    if (editing && fixed) note = fixed;
    else if (custom) note = t(lang, 'custom_rule', { rule: edit.event.rrule });
    else if (editing) note = repeatNote(edit.form, ctx);
    this._dialogNote.textContent = note;
    this._dialogNote.hidden = !note;

    const extra = [];
    const buttons = [];
    const left = el(document, 'div', 'left');
    const right = el(document, 'div', 'right');
    if (editing) {
      // The foreign event that leads this one can be changed: its form is one tap away.
      const leader = fixed ? sourceLeader(sourced, { ...this._foreignContext(), all: this._visible ?? [] }) : null;
      if (leader) {
        const name = calendarName(leader.entity, { ...ctx, looks: this._looks, hass: this._hass });
        extra.push(this._button(t(lang, 'edit_source', { calendar: name }), () => this._editLeader(leader)));
      }
      // Opened from an event's view, the form only edits; the rest is there.
      if (edit.event && !this._opened && !foreignForm) {
        left.appendChild(this._button(t(lang, 'delete'), () => this._delete(), { danger: true }));
        for (const action of lifecycleActions(edit.event, new Date(), typeInfo(edit.event, ctx.types).def)) {
          const key = { start: 'start_now', finish: 'finish_now', skip: 'skip' }[action];
          left.appendChild(this._button(t(lang, key), () => this._lifecycle(action)));
        }
      }
      right.append(
        this._button(t(lang, 'cancel'), () => this._closeDialog(), { plain: true }),
        this._button(t(lang, 'save'), () => this._save(), { primary: true }),
      );
    } else if (edit.mode === 'loading') {
      extra.push(el(document, 'div', 'message', t(lang, 'loading')));
      right.appendChild(this._button(t(lang, 'cancel'), () => this._closeDialog(), { plain: true }));
    } else if (edit.mode === 'unavailable') {
      extra.push(el(document, 'div', 'message', t(lang, 'form_unavailable')));
      right.append(
        this._button(t(lang, 'cancel'), () => this._closeDialog(), { plain: true }),
        this._button(t(lang, 'try_again'), () => this._retryForm(), { primary: true }),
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
        this._button(t(lang, 'back'), () => this._back(), { plain: true }),
        this._button(t(lang, 'skip_confirm'), () => this._lifecycle('skip', true), { primary: true }),
      );
    } else if (edit.mode === 'scope') {
      const pending = edit.pending;
      if (pending.kind === 'delete') extra.push(...this._deleteNodes(ctx, true));
      else extra.push(el(document, 'div', 'message', t(lang, 'scope_save')));
      if (pending.note) extra.push(el(document, 'div', 'message', pending.note));
      const choices = el(document, 'div', 'scopes');
      for (const scope of pending.scopes) {
        const button = this._button(t(lang, `scope_${scope}`), () => this._applyScope(scope), {
          danger: pending.kind === 'delete',
        });
        if (pending.kind === 'delete' && !edit.picked.size) button.setAttribute('disabled', '');
        choices.appendChild(button);
      }
      extra.push(choices);
      right.appendChild(this._button(t(lang, 'back'), () => this._back(), { plain: true }));
    } else if (edit.mode === 'confirm') {
      extra.push(...this._deleteNodes(ctx, false));
      const gone = this._deleteButton(() =>
        this._callTargets(this._deleteCalls(null)),
      );
      if (!edit.picked.size) gone.setAttribute('disabled', '');
      right.append(this._button(t(lang, 'back'), () => this._back(), { plain: true }), gone);
    }
    buttons.push(left, right);
    this._dialogExtra.replaceChildren(...extra);
    this._dialogButtons.replaceChildren(...buttons);
  }

  _foreignContext() {
    return { calendars: this._calendars, foreign: this._foreign ?? {}, hass: this._hass };
  }

  /** Whether the open form changes an event of a foreign calendar (its own form, its own command). */
  _foreignEdit() {
    const edit = this._edit;
    return Boolean(edit?.event) && edit.targets.length > 0 && edit.targets.every((target) => edit.foreign?.has(target.entity));
  }

  /** Close the form of an event of ours and open the one of the foreign event it follows. */
  _editLeader(leader) {
    this._closeDialog();
    this._openDialog(leader, { targets: [leader] });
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
      this._callTargets([{ entity: edit.form.calendar, service: 'create_event', data: createData(edit.form, ctx) }]);
      return;
    }
    if (this._foreignEdit()) {
      const foreignChange = foreignChanges(edit.initial, edit.form, edit.event, ctx);
      if (!foreignChange.changed) {
        this._closeDialog();
        return;
      }
      const scopes = foreignScopeChoices(scopeEvent(edit.event, edit.targets), foreignChange);
      if (scopes.length) {
        const note = countNote(foreignChange, edit.form, ctx);
        edit.pending = { kind: 'save', data: {}, scopes, note };
        this._setMode('scope');
        return;
      }
      this._callTargets(foreignUpdateCalls(edit.targets, edit.form, ctx));
      return;
    }
    const change = updateChanges(edit.initial, edit.form, edit.event, ctx);
    if (!Object.keys(change.data).length) {
      this._closeDialog();
      return;
    }
    const scopes = scopeChoices(scopeEvent(edit.event, edit.targets), change);
    if (scopes.length) {
      const note = countNote(change, edit.form, ctx);
      edit.pending = { kind: 'save', data: change.data, scopes, note, follow: change.follow };
      this._setMode('scope');
      return;
    }
    this._callTargets(actionCalls('update', edit.targets, { data: change.data }));
  }

  _deleteButton(onClick) {
    return this._button(t(displayContext(this._hass).lang, 'delete'), onClick, { danger: true });
  }

  /** The calls that delete the picked calendars' events; `scope` for a series. */
  _deleteCalls(scope) {
    const edit = this._edit;
    const picked = edit.targets.filter((target) => edit.picked.has(target.entity));
    return actionCalls('delete', picked, { scope, foreign: edit.foreign });
  }

  /** The question of a deletion: the text, a list of calendars for a merged event, the note of a linked one. */
  _deleteNodes(ctx, scoping) {
    const edit = this._edit;
    const prompt = deletePrompt(edit.event, edit.targets, edit.picked, scoping, {
      ...ctx,
      looks: this._looks,
      all: this._visible ?? [],
    });
    const nodes = [el(document, 'div', 'message', prompt.text)];
    if (prompt.choices.length) {
      const list = el(document, 'div', 'delete-choices');
      for (const choice of prompt.choices) {
        const row = el(document, 'label', 'delete-choice');
        const box = document.createElement('input');
        box.setAttribute('type', 'checkbox');
        box.checked = choice.on;
        if (edit.busy) box.setAttribute('disabled', '');
        box.addEventListener('change', () => {
          if (box.checked) edit.picked.add(choice.entity);
          else edit.picked.delete(choice.entity);
          this._renderDialog();
        });
        row.append(box, el(document, 'span', '', choice.name));
        list.appendChild(row);
      }
      nodes.push(list);
    }
    if (prompt.note) nodes.push(el(document, 'div', 'message', prompt.note));
    return nodes;
  }

  _delete() {
    const edit = this._edit;
    const scopes = scopeChoices(scopeEvent(edit.event, edit.targets));
    if (scopes.length) {
      edit.pending = { kind: 'delete', data: {}, scopes };
      this._setMode('scope');
    } else {
      this._setMode('confirm');
    }
  }

  _applyScope(scope) {
    const { pending, targets } = this._edit;
    if (pending.kind === 'delete') {
      this._callTargets(this._deleteCalls(scope));
      return;
    }
    if (this._foreignEdit()) {
      this._callTargets(foreignUpdateCalls(targets, this._edit.form, this._editContext(), scope));
      return;
    }
    this._callTargets(actionCalls('update', targets, { data: scopedData(pending, scope), scope }));
  }

  _lifecycle(action, confirmed = false) {
    if (action === 'skip' && !confirmed) {
      this._setMode('skip');
      return;
    }
    const now = new Date();
    const targets = actionTargets(action, this._edit.targets, now, this._types);
    this._callTargets(actionCalls(action, targets, { time: actionTime(action, targets, now), reason: this._edit.reason }));
  }

  /**
   * Run the calls of the dialog. If some fail, the dialog stays with their
   * calendars named and acts only on those afterwards; the others are done.
   */
  async _callTargets(calls) {
    const edit = this._edit;
    edit.busy = true;
    edit.error = '';
    this._renderDialog();
    const before = edit.mode;
    const failed = await this._runCalls(calls);
    if (calls.some((call) => call.service === FOREIGN_DELETE || call.service === FOREIGN_UPDATE)) {
      // A foreign calendar may report the deletion late: one more reload after a while.
      clearTimeout(this._lateLoad);
      this._lateLoad = setTimeout(() => this._load(), FOREIGN_RELOAD_MS);
    }
    if (this._edit !== edit) return;
    if (!failed.length) {
      this._closeDialog();
      return;
    }
    // The input stays; only the question for a series or a deletion goes.
    edit.busy = false;
    if (edit.event) {
      const left = edit.targets.filter((target) => failed.some((f) => f.call.entity === target.entity));
      if (left.length) edit.targets = left;
      edit.picked = new Set([...edit.picked].filter((entity) => edit.targets.some((target) => target.entity === entity)));
    }
    // A deletion that nobody of ours needs goes back to its question, not to a form.
    const foreignOnly = edit.start === 'delete' && edit.targets.every((target) => edit.foreign?.has(target.entity));
    if (edit.mode !== 'skip') edit.mode = foreignOnly ? before : 'edit';
    edit.error = this._failureText(failed, calls.length);
    this._renderDialog();
  }

  /** Call each action in turn; returns the calls that failed, with their error. */
  async _runCalls(calls) {
    const failed = [];
    for (const call of calls) {
      try {
        await this._hass.callWS(callMessage(call));
      } catch (error) {
        failed.push({ call, error });
      }
    }
    return failed;
  }

  _failureText(failed, total) {
    const lang = displayContext(this._hass).lang;
    const ctx = { lang, looks: this._looks, calendars: this._calendars, hass: this._hass };
    return failureText(failed, total, ctx);
  }

  _createToolbar() {
    const toolbar = el(document, 'div', 'toolbar');
    this._periodTitle = el(document, 'div', 'period');
    this._periodTitle.setAttribute('aria-live', 'polite');
    this._viewButtons = el(document, 'div', 'view-buttons');
    this._viewButtons.setAttribute('role', 'group');
    const iconButton = (icon, onClick) => {
      const button = el(document, 'button');
      button.type = 'button';
      const glyph = document.createElement('ha-icon');
      glyph.setAttribute('icon', icon);
      button.appendChild(glyph);
      button.addEventListener('click', onClick);
      return button;
    };
    this._previous = iconButton('mdi:chevron-left', () => this._step(-1));
    this._next = iconButton('mdi:chevron-right', () => this._step(1));
    this._todayButton = el(document, 'button');
    this._todayButton.type = 'button';
    this._todayButton.addEventListener('click', () => this._navigate(this._view, null));
    this._nav = el(document, 'div', 'nav');
    this._nav.append(this._previous, this._todayButton, this._next);
    this._viewButtonFor = {};
    // Switching keeps the day the user looks at.
    const switchTo = (view) => () =>
      this._navigate(view, switchAnchor(this._period(), view, this._today(), this._anchor ?? null));
    for (const view of VIEWS) {
      const button = el(document, 'button');
      button.type = 'button';
      button.addEventListener('click', switchTo(view));
      this._viewButtonFor[view] = button;
    }
    // On a page the magnifier stands beside the views, in one row that never
    // wraps (issue #225).
    this._searchButton = iconButton('mdi:magnify', () => this._askSearch());
    this._searchButton.className = 'search-button';
    this._viewRow = el(document, 'div', 'view-row');
    return toolbar;
  }

  _renderToolbar(period, ctx, layout) {
    const { parts } = toolbarLayout(layout);
    this._periodTitle.textContent = periodTitle(period, ctx);
    const label = (button, text) => {
      button.setAttribute('aria-label', text);
      button.setAttribute('title', text);
    };
    label(this._previous, t(ctx.lang, 'previous'));
    label(this._next, t(ctx.lang, 'next'));
    this._todayButton.textContent = t(ctx.lang, 'today');
    const views = this._config.views;
    this._viewButtons.hidden = views.length < 2;
    const count = this._config.days_count;
    // Only a new icon is written: a focused button keeps its focus.
    const rewrite = this._viewContent !== count;
    this._viewContent = count;
    for (const view of views) {
      const button = this._viewButtonFor[view];
      // The name is the label in words; the button shows only the icon.
      label(button, viewLabel(ctx.lang, view, count));
      if (rewrite || !button.firstChild) button.replaceChildren(viewIcon(document, view, count));
      button.setAttribute('aria-pressed', String(view === this._view));
    }
    // Re-inserting a focused button would drop the keyboard focus.
    const order = views.join();
    if (this._viewOrder !== order) {
      this._viewOrder = order;
      this._viewButtons.replaceChildren(...views.map((view) => this._viewButtonFor[view]));
    }
    // The groups in their visible order, which is the keyboard order too;
    // moved only when the layout changes.
    label(this._searchButton, t(ctx.lang, 'search'));
    // Only a page searches; a card on a dashboard keeps its toolbar as it was.
    const page = Boolean(this._page);
    const key = `${parts.join()}|${page}`;
    if (this._toolbarParts !== key) {
      this._toolbarParts = key;
      if (page) this._viewRow.replaceChildren(this._viewButtons, this._searchButton);
      const groups = { period: this._periodTitle, nav: this._nav, views: page ? this._viewRow : this._viewButtons };
      this._toolbar.replaceChildren(...parts.map((part) => groups[part]));
    }
  }

  _renderPanel(layout, period, ctx, events) {
    if (layout === 'off') {
      this._panelHost.replaceChildren();
      return;
    }
    // A new event takes the place of the panel beside the calendar (#66).
    if (layout === 'wide' && this._quick) {
      this._fill(this._panelHost, this._quickNodes(layout, ctx), this._quickFocus());
      return;
    }
    // So does an opened event.
    const details = layout === 'wide' ? this._detailsNode(layout, ctx) : null;
    if (details) {
      this._fill(this._panelHost, [details], this._takeFocus());
      return;
    }
    // So does a day chosen in the month (issue #77).
    if (layout === 'wide' && this._view === 'month' && this._choice?.chosen) {
      const model = {
        group: chosenDayGroup(events, this._choice.day, ctx.today),
        canAdd: this._canAddInPanel,
      };
      this._fill(this._panelHost, [renderDayPanel(document, model, ctx)]);
      return;
    }
    // Undefined while loading; `_upcoming` is null when the period covers
    // the days ahead.
    const source = this._upcoming ?? this._events;
    const next = source ? nextEvent(mergeEvents(hideCalendars(source, this._hidden), ctx.looks), ctx.now) : undefined;
    const model = {
      layout,
      open: Boolean(this._panelOpen),
      // Two years in one title do not fit a narrow card.
      title: periodTitle(period, ctx, { year: !this._tight && !crossesYear(period) }),
      period,
      view: this._view,
      next,
      calendars: panelCalendars(ctx.looks, this._hidden),
      canAdd: this._canAddInPanel,
      firstWeekday: firstWeekday(this._hass),
      scroll: scrollingSwitches(this._page, layout),
    };
    // The panel is drawn anew each time; the control that had the keyboard
    // focus gets it back.
    this._fill(this._panelHost, [renderPanel(document, model, ctx)]);
    if (model.scroll) this._keepSwitches(this._panelHost.querySelector?.('.person-switches.scroll'));
  }

  /**
   * The scrolling row of calendar symbols (issue #156) keeps where it was
   * scrolled to across redraws, fades the edges with more behind them,
   * brings a symbol that gets the keyboard focus into view, and notes a
   * swipe so that the click ending it switches nothing.
   */
  _keepSwitches(row) {
    if (!row) return;
    const edges = () => {
      const { before, after } = switchEdges(row.scrollLeft, row.scrollWidth, row.clientWidth);
      row.toggleAttribute?.('data-more-before', before);
      row.toggleAttribute?.('data-more-after', after);
    };
    if (this._switchesLeft) row.scrollLeft = this._switchesLeft;
    edges();
    row.addEventListener(
      'scroll',
      () => {
        this._switchesLeft = row.scrollLeft;
        edges();
      },
      { passive: true },
    );
    row.addEventListener('focusin', (ev) => {
      ev.target.closest?.('.person-switch')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
    row.addEventListener('pointerdown', (ev) => {
      this._switchesPointer = { x: ev.clientX, y: ev.clientY, swiped: false };
    });
    row.addEventListener('pointermove', (ev) => {
      const start = this._switchesPointer;
      if (start && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > SWIPE_SLOP_PX) start.swiped = true;
    });
    row.addEventListener('pointercancel', () => {
      // The browser took the touch over to scroll: a swipe.
      if (this._switchesPointer) this._switchesPointer.swiped = true;
    });
  }

  _panelClick(ev) {
    const target = ev.target;
    // The quick view handles its own clicks.
    if (target.closest?.('.quick')) return;
    if (target.closest?.('.details')) {
      this._detailsClick(ev);
      return;
    }
    // A swipe on the scrolling row (issue #156) switches no calendar and
    // changes neither the period nor the view.
    const swiped = this._switchesPointer?.swiped;
    this._switchesPointer = null;
    if (swiped && target.closest?.('.person-switches')) return;
    const calendar = target.closest?.('[data-calendar]')?.getAttribute('data-calendar');
    if (calendar) {
      if (this._hidden.has(calendar)) this._hidden.delete(calendar);
      else this._hidden.add(calendar);
      this._storePage?.();
      this._syncWatch();
      this._render();
      return;
    }
    // The narrow panel's first row (issue #97).
    const action = target.closest?.('.nav-button')?.getAttribute('data-action');
    if (action === 'previous' || action === 'next') {
      this._step(action === 'next' ? 1 : -1);
      return;
    }
    if (action === 'today') {
      this._navigate(this._view, null);
      return;
    }
    const day = target.closest?.('[data-goto]')?.getAttribute('data-goto');
    if (day) {
      // The day in the current view; today means "around today" again.
      this._navigate(this._view, day === this._today() ? null : day);
      return;
    }
    if (target.closest?.('.panel-toggle')) {
      this._panelOpen = !this._panelOpen;
      this._render();
      return;
    }
    // The chosen day of the month (issue #77): back to today, its events,
    // its heading to the day view.
    if (target.closest?.('[data-panel="back"]')) {
      this._chosen = null;
      this._render();
      this._timeline.querySelector('.month-day.chosen [role="button"]')?.focus();
      return;
    }
    const row = target.closest?.('[data-index]');
    if (row) {
      this._openDetails(Number(row.getAttribute('data-index')));
      return;
    }
    const open = target.closest?.('[data-day]')?.getAttribute('data-day');
    if (open && this._config.views.includes('day')) {
      this._navigate('day', open);
      return;
    }
    // In the month a new event starts on the chosen day.
    if (target.closest?.('[data-action="add"]')) this._openQuick();
  }

  // --- Quick new event (issue #66) ---

  _quickContext() {
    const display = displayContext(this._hass);
    const ctx = {
      ...this._editContext(),
      hour12: display.hour12,
      // Foreign events are shown in the user's zone, form times in the server's.
      display: { ...display },
      hass: this._hass,
      looks: this._looks ?? {},
      only: this._config?.types ?? [],
      events: this._events ?? [],
      canEdit: this._canEdit === true,
      foreign: this._foreign ?? {},
      pickers: this._pickers ?? null,
      onPick: (act, value) => this._pick(act, value),
    };
    ctx.offers = takeOverOffers(this._visible ?? [], ctx);
    return ctx;
  }

  /**
   * Open the quick view. `start`: the floating local time of a tapped place;
   * without one the next full hour, on the day shown (the chosen one in the
   * month) if that is not today.
   */
  _openQuick(start = null) {
    const calendars = this._addTargets();
    if (!calendars.length || this._edit) return;
    const ctx = this._quickContext();
    if (!start) {
      const today = this._today();
      let shown = null;
      if (this._view === 'month') shown = this._choice?.day;
      else if (this._view !== 'list') shown = this._anchor;
      start = newForm(calendars[0], ctx, new Date(), shown && shown !== today ? shown : null).start;
    }
    this._opened = null;
    this._notice = '';
    // Counts on, so a form opened over an open one is drawn with its own time.
    this._quick = { ...newQuick(calendars, ctx, start, this._hidden), rev: (this._quick?.rev ?? -1) + 1, focus: 'quick-close' };
    this._render();
  }

  /** Load the symbol and color pickers once, when the form of a new type opens. */
  async _loadPickers() {
    if (this._pickers || this._pickersLoading) return;
    this._pickersLoading = true;
    try {
      const pickers = await import(besideUrl(import.meta.url, 'cunning-plan-symbols.js'));
      const style = document.createElement('style');
      style.textContent = pickers.SYMBOL_STYLES;
      this._root?.appendChild(style);
      this._pickers = pickers;
    } catch {
      // Without the pickers the form keeps its plain fields.
    }
    this._pickersLoading = false;
    if (this._quick?.newType) {
      this._quick.rev += 1;
      this._render();
    }
  }

  /** A picker of the new type's form chose something. */
  _pick(act, value) {
    const quick = this._quick;
    if (!quick?.newType) return;
    this._quick = { ...quickChange(quick, { act, value }, this._quickContext()), rev: quick.rev + 1 };
    this._render();
    if (act === 'nt-query') {
      // The redraw made a new search field; give the caret back.
      const search = this._root?.querySelector?.('.cp-symbol-search');
      search?.focus?.();
      search?.setSelectionRange?.(value.length, value.length);
    }
  }

  /** Create the type over cunning_plan/type/save, wait for the reload, choose the type. */
  async _createType() {
    const quick = this._quick;
    const nt = quick?.newType;
    if (!nt || nt.busy) return;
    const ctx = this._quickContext();
    const show = (changes, extra = {}) => {
      Object.assign(quick, extra, { newType: changes && { ...quick.newType, ...changes }, rev: quick.rev + 1 });
      this._render();
    };
    const message = typeSaveMessage(quick, ctx);
    if (!message) {
      show({ error: t(ctx.lang, 'error_type_name') });
      return;
    }
    show({ busy: true, error: '' });
    let saved;
    try {
      saved = await sendRetrying((msg) => this._hass.callWS(msg), message);
    } catch (error) {
      if (this._quick !== quick) return;
      show({ busy: false, error: t(ctx.lang, 'newtype_failed', { error: apiErrorText(error, ctx.lang) }) });
      return;
    }
    if (this._quick !== quick) return;
    const key = saved?.key;
    const found = key
      ? await waitForType((msg) => this._hass.callWS(msg), key, quick.calendars.filter((id) => id in (this._calendars ?? {})))
      : null;
    if (this._quick !== quick) return;
    if (!found) {
      show(null, { note: t(ctx.lang, 'newtype_timeout', { name: message.name }) });
      return;
    }
    this._types = found.setup.types ?? {};
    this._calendars = found.setup.calendars ?? {};
    this._canEdit = found.setup.settings?.can_edit === true;
    const after = this._quickContext();
    const blocked = calendarsWithout(quick, found.key, after);
    if (blocked.length) {
      show(null, { note: t(after.lang, 'newtype_not_allowed', { name: message.name, calendars: blocked.join(', ') }) });
      return;
    }
    this._quick = { ...quickChange(quick, { act: 'type', value: found.key }, after), newType: null, rev: quick.rev + 1 };
    this._render();
  }

  _closeQuick() {
    if (!this._quick) return;
    this._quick = null;
    this._quickDrawn = null;
    this._render();
  }

  /** A control of the quick view changed (`ev` of click, change or input). */
  _quickInput(ev) {
    const quick = this._quick;
    const node = ev.target.closest?.('[data-q]');
    if (!quick || !node || node.hasAttribute('disabled')) return;
    const act = node.getAttribute('data-q');
    const tag = String(node.tagName).toLowerCase();
    const control = ['input', 'select', 'textarea'].includes(tag);
    // Buttons act on click; inputs on change, texts already on input.
    if (ev.type === 'click' && control) return;
    if (ev.type === 'input' && !QUICK_TEXT_ACTS.has(act)) return;
    if (ev.type === 'change' && (!control || QUICK_TEXT_ACTS.has(act))) return;
    if (act === 'close') {
      this._closeQuick();
      return;
    }
    if (act === 'save') {
      this._saveQuick();
      return;
    }
    if (act === 'nt-save') {
      this._createType();
      return;
    }
    if (act === 'nt-open') this._loadPickers();
    const value = control ? node.value : node.getAttribute('data-value');
    const next = quickChange(quick, { act, value, key: node.getAttribute('data-key') }, this._quickContext());
    next.rev = quick.rev + (QUICK_TEXT_ACTS.has(act) ? 0 : 1);
    next.error = QUICK_TEXT_ACTS.has(act) ? quick.error : '';
    this._quick = next;
    // A text changes only what its input already shows; a redraw would move the caret.
    if (!QUICK_TEXT_ACTS.has(act)) this._render();
  }

  async _saveQuick() {
    const quick = this._quick;
    if (!quick || quick.busy) return;
    const ctx = this._quickContext();
    const problem = quickError(quick, ctx);
    const bump = (changes) => {
      Object.assign(quick, changes, { rev: quick.rev + 1 });
      this._render();
    };
    if (problem) {
      bump({ error: t(ctx.lang, problem) });
      return;
    }
    const calls = quickCalls(quick, ctx);
    bump({ busy: true, error: '' });
    const result = await runQuickCalls(calls, (message) => this._hass.callWS(message));
    if (this._quick !== quick) return;
    const text = quickResultText(result, calls.length, { ...ctx, looks: this._looks });
    // A foreign calendar may report the event late: one more reload after a while.
    if (result.created.some((entity) => !isOwnCalendar(entity, ctx))) {
      clearTimeout(this._lateLoad);
      this._lateLoad = setTimeout(() => this._load(), FOREIGN_RELOAD_MS);
    }
    if (!result.failed.length) {
      // Saved; a link that failed is said by the card, the events stay.
      this._quick = null;
      this._quickDrawn = null;
      this._notice = text;
      this._render();
      return;
    }
    // What was created is done; the view stays for the calendars that failed.
    const failed = new Set(result.failed.map((f) => f.call.entity));
    bump({ busy: false, error: text, chosen: quick.chosen.filter((entity) => failed.has(entity)) });
  }

  /** The nodes of the quick view; the same ones as long as nothing changed. */
  _quickNodes(layout, ctx) {
    const quick = this._quick;
    const sheet = layout !== 'wide';
    const qctx = this._quickContext();
    const signature = [quick.rev, layout, ctx.lang, qctx.offers.map(offerKey).join()].join('/');
    if (this._quickDrawn?.signature === signature) return this._quickDrawn.nodes;
    const box = renderQuick(document, { ...quickModel(quick, qctx), sheet }, qctx);
    const drawn = this._quickDrawn;
    if (drawn?.box.isConnected && drawn.layout === layout) {
      const active = this._root.activeElement;
      const key = active && drawn.box.contains(active) ? active.getAttribute('data-focus') : null;
      syncNode(drawn.box, box, active);
      // The focused control is gone or was replaced: its successor takes over.
      if (key && this._root.activeElement !== active) {
        [...drawn.box.querySelectorAll('[data-focus]')].find((n) => n.getAttribute('data-focus') === key)?.focus();
      }
      drawn.signature = signature;
      return drawn.nodes;
    }
    for (const type of ['click', 'change', 'input']) box.addEventListener(type, (ev) => this._quickInput(ev));
    box.addEventListener('focusout', (ev) => settleField(ev.target));
    let nodes = [box];
    if (sheet) {
      const backdrop = el(document, 'div', 'sheet-backdrop');
      backdrop.addEventListener('click', () => this._closeQuick());
      const wrap = el(document, 'div', 'sheet');
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', t(ctx.lang, 'new_event'));
      wrap.appendChild(box);
      nodes = [backdrop, wrap];
    }
    this._quickDrawn = { signature, layout, box, nodes };
    return nodes;
  }

  /** The focus the quick view asked for once (on opening), else null. */
  _quickFocus() {
    const key = this._quick?.focus ?? null;
    if (this._quick) this._quick.focus = null;
    return key;
  }

  /** A tap on an empty place of a day column starts a new event there. */
  _gridTap(ev) {
    const down = this._pointer;
    this._pointer = null;
    const target = ev.target;
    if (target.closest?.('[data-index], [role="button"]')) return false;
    const column = target.closest?.('.grid-body .col[data-date]');
    if (!column || !isTap(down, { x: ev.clientX, y: ev.clientY })) return false;
    const rect = column.getBoundingClientRect();
    const minutes = tapMinutes(ev.clientY - rect.top, rect.height);
    if (minutes == null || !this._addTargets().length) return false;
    const wall = dayTime(column.getAttribute('data-date'), minutes);
    this._openQuick(shiftZone(wall, displayContext(this._hass).timeZone, this._hass.config?.time_zone));
    return true;
  }

  /** Choose a day of the month; it closes an opened event. */
  _choose(day) {
    this._chosen = day;
    this._opened = null;
    this._render();
  }

  // --- Opened event (issue #65) ---

  /** Show a shown event: in the panel beside the calendar, else as a sheet. */
  _openDetails(index) {
    const event = this._events?.[index];
    if (!event) return;
    this._quick = null;
    this._quickDrawn = null;
    this._opened = {
      key: openedKey(event),
      block: null,
      model: null,
      expanded: new Set(),
      menuOpen: false,
      busy: false,
      error: '',
      // The focus moves into the view.
      focus: 'details-close',
    };
    this._render();
  }

  /** Close the view; the focus goes back to the event in the calendar. */
  _closeDetails() {
    const opened = this._opened;
    if (!opened) return;
    this._opened = null;
    this._render();
    const index = (findOpened(this._shown ?? [], opened.key) ?? opened.block)?.index;
    if (index == null) return;
    // Back to the chosen day in the panel, if the event stands there.
    const selector = `[data-index="${index}"]`;
    (this._panelHost.querySelector(selector) ?? this._timeline.querySelector(selector))?.focus();
  }

  _detailsClick(ev) {
    if (ev.target.closest?.('.quick')) return;
    const opened = this._opened;
    const button = ev.target.closest?.('[data-act]');
    if (!opened || !button || button.hasAttribute('disabled')) return;
    const act = button.getAttribute('data-act');
    const model = opened.model;
    if (act === 'close') {
      this._closeDetails();
    } else if (act === 'row') {
      const entity = button.getAttribute('data-entity');
      if (opened.expanded.has(entity)) opened.expanded.delete(entity);
      else opened.expanded.add(entity);
      this._render();
    } else if (act === 'menu') {
      opened.menuOpen = !opened.menuOpen;
      this._render();
    } else if (act === 'unlink' || act === 'link') {
      const item = (act === 'unlink' ? model?.links : model?.offers)?.[Number(button.getAttribute('data-i'))];
      if (item?.call) this._detailsCall([item.call]);
    } else if (act === 'action') {
      this._detailsAction(button.getAttribute('data-action'), button.getAttribute('data-target'));
    }
  }

  _detailsAction(action, who) {
    const opened = this._opened;
    if (!opened?.block) return;
    const ctx = { looks: this._looks, calendars: this._calendars, foreign: this._foreign ?? {}, hass: this._hass };
    let pool;
    if (action === 'delete') {
      pool = deleteTargets(opened.block, ctx);
    } else if (action === 'edit') {
      // Edit for everyone is ours only; a foreign event is changed alone, from its row or as the only one.
      const own = eventTargets(opened.block, ctx);
      const lone = foreignEditTarget(opened.block, ctx);
      if (who === 'all') pool = own.length ? own : lone ? [lone] : [];
      else pool = [...own, ...membersOf(opened.block).filter((member) => foreignChangeable(member, ctx))];
    } else {
      pool = eventTargets(opened.block, ctx);
    }
    const targets = who === 'all' ? pool : pool.filter((member) => member.entity === who);
    if (!targets.length) return;
    opened.menuOpen = false;
    const now = new Date();
    if (action === 'edit') {
      this._openDialog(targets[0], { targets });
    } else if (action === 'delete') {
      this._openDialog(targets[0], { targets, mode: 'delete' });
    } else if (action === 'skip') {
      const chosen = actionTargets('skip', targets, now, this._types);
      if (chosen.length) this._openDialog(chosen[0], { targets: chosen, mode: 'skip' });
    } else {
      // Everyone gets the same time, so the events stay together.
      const chosen = actionTargets(action, targets, now, this._types);
      this._detailsCall(actionCalls(action, chosen, { time: actionTime(action, chosen, now) }));
    }
  }

  /** Run calls from the view; a failure names its calendar, the rest stay done. */
  async _detailsCall(calls) {
    const opened = this._opened;
    if (!calls.length || opened.busy) return;
    opened.busy = true;
    opened.error = '';
    this._render();
    const failed = await this._runCalls(calls);
    if (this._opened !== opened) return;
    opened.busy = false;
    opened.error = this._failureText(failed, calls.length);
    this._render();
  }

  /** The view of the opened event, or null. */
  _detailsNode(layout, ctx) {
    const opened = this._opened;
    if (!opened?.block) return null;
    const details = { ...ctx, all: this._visible ?? [] };
    opened.model = eventDetails(opened.block, details, opened);
    return renderDetails(
      document,
      {
        ...opened.model,
        sheet: layout !== 'wide',
        menuOpen: opened.menuOpen,
        busy: opened.busy,
        error: opened.error,
      },
      details,
    );
  }

  /** Put nodes into a host; the control that had the focus (by `data-focus`) keeps it. */
  _fill(host, nodes, wanted = null) {
    const focused = this._root.activeElement;
    const key = wanted ?? (focused && host.contains(focused) ? focused.getAttribute('data-focus') : null);
    // The same nodes stay where they are, with focus and caret.
    const same = host.children.length === nodes.length && nodes.every((node, i) => host.children[i] === node);
    if (same) {
      if (wanted) [...host.querySelectorAll('[data-focus]')].find((n) => n.getAttribute('data-focus') === wanted)?.focus();
      return;
    }
    host.replaceChildren(...nodes);
    if (key) [...host.querySelectorAll('[data-focus]')].find((n) => n.getAttribute('data-focus') === key)?.focus();
  }

  /** Below 900 px and in a card without panel, the view is a sheet from below. */
  _renderSheet(layout, ctx) {
    if (layout !== 'wide' && this._quick) {
      this._fill(this._sheetHost, this._quickNodes(layout, ctx), this._quickFocus());
      return;
    }
    const node = layout === 'wide' ? null : this._detailsNode(layout, ctx);
    if (!node) {
      this._sheetHost.replaceChildren();
      return;
    }
    const backdrop = el(document, 'div', 'sheet-backdrop');
    backdrop.addEventListener('click', () => this._closeDetails());
    const sheet = el(document, 'div', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', this._opened.model.title);
    sheet.appendChild(node);
    this._fill(this._sheetHost, [backdrop, sheet], this._takeFocus());
  }

  /** The focus the view asked for once (on opening), else null. */
  _takeFocus() {
    const key = this._opened?.focus ?? null;
    if (this._opened) this._opened.focus = null;
    return key;
  }

  /** Open or close a day's daily routine in the list; only the card keeps it. */
  _toggleRoutine(day) {
    if (this._routinesOpen.has(day)) this._routinesOpen.delete(day);
    else this._routinesOpen.add(day);
    this._render();
  }

  /**
   * The width of the time grid in px: as laid out, else estimated from the
   * card's width, else null.
   */
  _gridWidth(layout) {
    const measured = this._timeline?.clientWidth;
    if (measured > 0) return measured;
    const card = this._width ?? this.clientWidth;
    if (!(card > 0)) return null;
    // 16 px padding on each side; beside the panel also its column and gap.
    return card - 32 - (layout === 'wide' ? PANEL_WIDTH_PX + 16 : 0);
  }

  /**
   * A scrolling grid shows the minute it showed before (06:00 at first):
   * every redraw (minute tick, new data, an opened event) and every change
   * of view or period keep it. It is kept in minutes, so a grid that changes
   * its hour height keeps the same time at its top.
   */
  _keepGridScroll(grid, scale) {
    const scroller = scale?.scroll ? grid.querySelector?.('.grid-scroll') : null;
    if (!scroller) return;
    const want = this._gridMinutes == null ? gridStartTop(scale) : gridScrollTop(this._gridMinutes, scale);
    scroller.scrollTop = want;
    // A card that is not laid out yet cannot scroll; try again once it is.
    if (Math.abs(scroller.scrollTop - want) > 1 && globalThis.requestAnimationFrame) {
      requestAnimationFrame(() => {
        if (scroller.isConnected && Math.abs(scroller.scrollTop - want) > 1) scroller.scrollTop = want;
      });
    }
    scroller.addEventListener(
      'scroll',
      () => {
        this._gridMinutes = gridScrollMinutes(scroller.scrollTop, scale);
      },
      { passive: true },
    );
  }

  /** Escape closes the new or opened event, else the search, unless a dialog is open above it. */
  _keydown(ev) {
    if (ev.key !== 'Escape' || this._edit) return;
    if (this._quick) {
      ev.preventDefault();
      this._closeQuick();
    } else if (this._opened) {
      ev.preventDefault();
      this._closeDetails();
    } else if (this.search) {
      ev.preventDefault();
      this._tellSearch('close');
    }
  }

  /** Redraw the view; an event or day that had the keyboard focus keeps it. */
  _replaceView(nodes) {
    const focused = this._root.activeElement;
    let selector = null;
    if (focused && this._timeline.contains(focused)) {
      const index = focused.getAttribute('data-index');
      const day = focused.getAttribute('data-day');
      const choose = focused.getAttribute('data-choose');
      const routine = focused.getAttribute('data-routine');
      if (index != null) selector = `[data-index="${index}"]`;
      else if (day != null) selector = `[role="button"][data-day="${day}"]`;
      else if (choose != null) selector = `[role="button"][data-choose="${choose}"]`;
      else if (routine != null) selector = `[data-routine="${routine}"]`;
    }
    this._timeline.replaceChildren(...nodes);
    // The opened event gets a ring outside its block.
    const open = this._opened?.block?.index;
    if (open != null) {
      for (const node of this._timeline.querySelectorAll(`[data-index="${open}"]`)) node.setAttribute('data-open', '');
    }
    if (selector) this._timeline.querySelector(selector)?.focus();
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
      this._toolbar = this._createToolbar();
      this._timeline = el(document, 'div', 'timeline');
      const open = (ev) => {
        const routine = ev.target.closest?.('[data-routine]')?.getAttribute('data-routine');
        if (routine) {
          this._toggleRoutine(routine);
          return true;
        }
        const row = ev.target.closest?.('[data-index]');
        if (row) {
          this._openDetails(Number(row.getAttribute('data-index')));
          return true;
        }
        // A day of the month is chosen, not opened (issue #77).
        const chosen = ev.target.closest?.('[data-choose]')?.getAttribute('data-choose');
        if (chosen) {
          this._choose(chosen);
          return true;
        }
        const day = ev.target.closest?.('[data-day]')?.getAttribute('data-day');
        if (day && this._config.views.includes('day')) {
          this._navigate('day', day);
          return true;
        }
        return false;
      };
      this._timeline.addEventListener('click', (ev) => {
        if (!open(ev)) this._gridTap(ev);
      });
      // A tap is a click that did not move; a scroll on a touch screen moves
      // or is cancelled, and creates nothing.
      this._timeline.addEventListener('pointerdown', (ev) => {
        this._pointer = { x: ev.clientX, y: ev.clientY };
      });
      this._timeline.addEventListener('pointercancel', () => {
        this._pointer = { cancelled: true };
      });
      this._timeline.addEventListener('keydown', (ev) => {
        // Only the focused element itself, not a month cell around a line.
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.getAttribute?.('role') === 'button') {
          if (open(ev)) ev.preventDefault();
        }
      });
      this._panelHost = el(document, 'div', 'panel-host');
      this._panelHost.addEventListener('click', (ev) => this._panelClick(ev));
      // The rows of a chosen day are not real buttons; Enter and Space open them.
      this._panelHost.addEventListener('keydown', (ev) => {
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.getAttribute?.('role') === 'button') {
          ev.preventDefault();
          this._panelClick(ev);
        }
      });
      const main = el(document, 'div', 'calendar-main');
      main.append(this._toolbar, this._timeline);
      this._layoutBox = el(document, 'div', 'layout');
      this._layoutBox.append(this._panelHost, main);
      // The search of a page stands in place of the calendar (issue #225).
      this._searchHost = el(document, 'div', 'search-host');
      this._searchHost.hidden = true;
      content.append(this._messages, this._layoutBox, this._searchHost);
      this._actions = el(document, 'div', 'card-actions');
      this._addButton = document.createElement('ha-button');
      this._addButton.addEventListener('click', () => this._openQuick());
      this._actions.appendChild(this._addButton);
      this._card.append(content, this._actions);
      // The sheet sits outside ha-card, so that nothing of the card clips it.
      this._sheetHost = el(document, 'div', 'sheet-host');
      this._sheetHost.addEventListener('click', (ev) => this._detailsClick(ev));
      // The floating + (issue #97) is a sibling after ha-card: its
      // `overflow: hidden` would stop `position: sticky`. The wrapper has no
      // height; only the button takes pointer events. Last in the keyboard order.
      this._fabBox = el(document, 'div', 'fab-box');
      this._fab = el(document, 'button', 'fab');
      this._fab.type = 'button';
      const plus = document.createElement('ha-icon');
      plus.setAttribute('icon', 'mdi:plus');
      this._fab.appendChild(plus);
      this._fab.addEventListener('click', () => this._openQuick());
      this._fabBox.appendChild(this._fab);
      this._root.append(style, this._card, this._sheetHost, this._fabBox);
      this._root.addEventListener('keydown', (ev) => this._keydown(ev));
      this._root.addEventListener('keydown', keepListKey);
    }
    // On the host, so the sheet (outside ha-card) is styled too.
    this.classList?.toggle('look-bubble', this._config.look === 'bubble');
    const page = this._page ?? null;
    for (const [name, on] of Object.entries(pageClasses(page))) this.classList?.toggle(name, on);
    const header = cardHeader(this._config, page);
    if (header) this._card.setAttribute('header', header);
    else this._card.removeAttribute('header');

    const ctx = {
      ...displayContext(this._hass),
      now: new Date(),
      hass: this._hass,
      types: this._types ?? {},
      calendars: this._calendars ?? {},
      foreign: this._foreign ?? {},
      showCalendar: this._config.entities.length > 1,
      colorBy: this._config.color_by,
    };
    ctx.looks = calendarLooks(this._entries, ctx.calendars, this._hass, this._foreign ?? {});
    this._looks = ctx.looks;
    const width = this._width ?? this.clientWidth;
    const layout = this._config.entities.length ? panelLayout(this._config.panel, width, this._layout) : 'off';
    this._layout = layout;
    this._tight = isTight(width);
    this._layoutBox.className = layout === 'off' ? 'layout' : `layout ${layout}`;
    this._panelHost.hidden = layout === 'off';
    this._addButton.textContent = t(ctx.lang, 'add_event');
    // With a panel "Add event" is in it: a button when wide, + when narrow.
    // A page has its own (issue #107).
    const add = addButtons({ layout, canAdd: this._addTargets().length > 0, page });
    this._canAddInPanel = add.panel;
    this._actions.hidden = !add.actions;
    const fab = fabState({
      layout,
      canAdd: add.fab,
      open: Boolean(this._quick || this._opened || this._edit),
    });
    const addLabel = t(ctx.lang, 'add_event');
    this._fab.setAttribute('aria-label', addLabel);
    this._fab.setAttribute('title', addLabel);
    this._fabBox.hidden = !fab.visible;
    // Room at the end, so that the last event can be scrolled out from under it.
    this.classList?.toggle('has-fab', fab.available);
    this._tellPage();
    const messages = [];
    if (!this._config.entities.length) {
      messages.push(el(document, 'div', 'message', t(ctx.lang, 'no_entities')));
    } else if (!this._events) {
      messages.push(el(document, 'div', 'message', t(ctx.lang, 'loading')));
    }
    const loadErrors = page && this._failed?.size ? pageLoadErrors(this._failed, this._loadedAt) : null;
    if (loadErrors) messages.push(renderLoadErrors(document, loadErrors, ctx));
    for (const entity of page ? [] : (this._errors ?? [])) {
      messages.push(el(document, 'div', 'error', t(ctx.lang, 'load_error', { entity })));
    }
    // A new event whose link failed (#66) stays; the card says so until closed.
    if (this._notice) {
      const notice = el(document, 'div', 'error notice');
      notice.setAttribute('role', 'alert');
      notice.appendChild(el(document, 'span', 'notice-text', this._notice));
      const dismiss = el(document, 'button', 'notice-close', '×');
      dismiss.type = 'button';
      dismiss.setAttribute('aria-label', t(ctx.lang, 'close'));
      dismiss.setAttribute('title', t(ctx.lang, 'close'));
      dismiss.addEventListener('click', () => {
        this._notice = '';
        this._render();
      });
      notice.appendChild(dismiss);
      messages.push(notice);
    }
    this._messages.replaceChildren(...messages);
    ctx.today = dayKey(ctx.now, ctx.timeZone);
    ctx.views = this._config.views;
    const period = this._period(ctx.today);
    this._toolbar.hidden = !this._config.entities.length;
    this._renderToolbar(period, ctx, layout);
    // The search covers the calendar, which is still drawn behind it.
    const searching = this.search;
    this._layoutBox.hidden = searching;
    this._messages.hidden = searching;
    this._searchHost.hidden = !searching;
    if (searching) this._renderSearch(ctx);

    // Until the events of a new period arrive, its frame is drawn empty.
    const loaded =
      Boolean(this._events && this._window) &&
      this._window.firstDay === period.firstDay &&
      this._window.lastDay === period.lastDay;
    // The same event of several calendars is one block (ADR-0009); its
    // `index` is that of its first typed member, which a tap opens. A
    // calendar switched off in the panel is left out before merging, so it
    // leaves no band and no picture in a merged block either.
    this._visible = loaded ? hideCalendars(this._events, this._hidden) : [];
    const events = loaded ? mergeEvents(this._visible, ctx.looks) : [];
    if (loaded) this._shown = events;
    if (this._opened && loaded) {
      // Found again after every reload; gone (deleted, switched off, another
      // period) means closed.
      this._opened.block = findOpened(events, this._opened.key);
      if (!this._opened.block) this._opened = null;
    }
    // The month's chosen day (issue #77): today at the start.
    this._choice = this._view === 'month' ? monthChoice(this._chosen, period, ctx.today) : null;
    ctx.chosen = this._choice?.day ?? null;
    this._renderPanel(layout, period, ctx, events);
    this._renderSheet(layout, ctx);
    if (!this._events || !this._window) {
      this._timeline.replaceChildren();
      return;
    }
    if (!loaded) this._messages.appendChild(el(document, 'div', 'message', t(ctx.lang, 'loading')));
    if (this._view === 'month') {
      this._timeline.className = 'calendar-view';
      const nodes = [renderMonth(document, period, events, ctx)];
      // Beside the calendar the panel shows the chosen day, else the list below.
      if (layout !== 'wide' && loaded) {
        const group = chosenDayGroup(events, this._choice.day, ctx.today);
        nodes.push(renderChosenDay(document, group, ctx, this._routinesOpen));
      }
      this._replaceView(nodes);
      return;
    }
    if (this._view !== 'list') {
      this._timeline.className = 'calendar-view';
      ctx.grid = gridScale(layout, this._gridWidth(layout), page);
      const grid = renderTimeGrid(document, period, events, ctx);
      this._replaceView([grid]);
      this._keepGridScroll(grid, ctx.grid);
      return;
    }
    this._timeline.className = 'timeline';
    const scrollTop = this._timeline.scrollTop;
    const range = { today: ctx.today, firstDay: period.firstDay, lastDay: period.lastDay };
    this._replaceView(renderDays(document, groupByDay(events, range), { ...ctx, quips: Boolean(page?.quips) }, this._routinesOpen));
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

export class CunningPlanCardEditor extends Base {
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
        this._config = editorConfig(ev.detail.value, this._config);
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
    const data = editorData(this._config);
    this._form.data = data;
    this._form.schema = editorSchema(typeOptions(this._types, this._config.types), {
      lang,
      views: data.views,
      daysCount: Number.isInteger(data.days_count) ? data.days_count : CARD_DEFAULTS.days_count,
    });
    this._form.computeLabel = (item) => t(lang, `editor_${item.name}`);
  }
}

// Guarded: the module can be loaded twice (an old Lovelace resource next to
// the bundled URL), and defining a custom element twice throws.
if (globalThis.customElements && !globalThis.customElements.get(CARD_TAG)) {
  globalThis.customElements.define(CARD_TAG, CunningPlanCard);
  if (!globalThis.customElements.get(EDITOR_TAG)) {
    globalThis.customElements.define(EDITOR_TAG, CunningPlanCardEditor);
  }
  globalThis.customCards = globalThis.customCards || [];
  globalThis.customCards.push({
    type: CARD_TAG,
    name: 'Cunning Plan',
    description: 'Month, week, next days, day and list views of typed calendars: plan and actual times, type, icon and fields.',
    preview: true,
  });
  console.info(`%c${CARD_TAG} ${CARD_VERSION}`, 'font-weight: bold');
}
