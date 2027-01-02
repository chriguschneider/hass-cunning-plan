// The page "Linked events" of the tab Setup (issue #125,
// ADR-0008, ADR-0010, ADR-0011): the links of the next 30 days and the question
// "Same event?". Plain ES module, no build step (ADR-0006); the settings module
// loads it beside itself. Everything here is plain data or nodes: the element in
// cunning-plan-settings.js holds the state and calls the actions. Which events
// match is decided by `linkOffers` of the card, the same rule as in the opened
// event. Colors and boxes are those of design.css.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const calendarLib = await import(besideUrl(import.meta.url, 'cunning-plan-calendar-editor.js'));
const editorLib = await import(besideUrl(import.meta.url, 'cunning-plan-type-editor.js'));
const {
  addDays,
  calendarLooks,
  calendarName,
  canControl,
  dayKey,
  displayContext,
  refusedText,
  eventTimeText,
  isRoutine,
  linkOffers,
  normalizeEvent,
  startOfDay,
} = lib;
const { allCalendars, orderedIds, ring } = calendarLib;
const { el, icon, textButton, problem } = editorLib;

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

/** How many days ahead the section reads. */
export const LINK_DAYS = 30;

export const LINK_TEXTS = {
  en: {
    name: 'Linked events',
    intro: 'The same event in one of our calendars and in another one, looked for in the next 30 days.',
    summary: 'Same events in several calendars',
    none: 'No linked events',
    loading: 'Reading the next 30 days…',
    unreadable: 'Could not read {calendar}. Its events are missing here.',
    unreadable_many: 'Could not read {calendar}. Their events are missing here.',
    same_as: 'Same as "{title}"',
    linked_with: 'Linked with {calendar}',
    gone: 'The other event is gone',
    separate: 'Separate',
    separate_ask: 'Separate them? Our event keeps its last times.',
    cancel: 'Cancel',
    question: 'Same event?',
    position: '{position} of {total}',
    quoted: '"{title}"',
    line: '{title} · {calendar} · {day}, {time}',
    link_them: 'Link them',
    not_same: 'Not the same',
    refused: 'Not saved: {message}',
  },
  de: {
    name: 'Verknüpfte Termine',
    intro: 'Derselbe Termin in einem eigenen und in einem anderen Kalender, gesucht in den nächsten 30 Tagen.',
    summary: 'Gleiche Termine in mehreren Kalendern',
    none: 'Keine verknüpften Termine',
    loading: 'Die nächsten 30 Tage werden gelesen…',
    unreadable: '{calendar} konnte nicht gelesen werden. Seine Termine fehlen hier.',
    unreadable_many: 'Nicht gelesen werden konnten: {calendar}. Ihre Termine fehlen hier.',
    same_as: 'Gleich wie „{title}“',
    linked_with: 'Verknüpft mit {calendar}',
    gone: 'Der andere Termin ist weg',
    separate: 'Trennen',
    separate_ask: 'Trennen? Unser Termin behält seine letzten Zeiten.',
    cancel: 'Abbrechen',
    question: 'Derselbe Termin?',
    position: '{position} von {total}',
    quoted: '„{title}“',
    line: '{title} · {calendar} · {day}, {time}',
    link_them: 'Verknüpfen',
    not_same: 'Nicht derselbe',
    refused: 'Nicht gespeichert: {message}',
  },
};

export function linkText(lang, key, vars = {}) {
  const text = LINK_TEXTS[lang]?.[key] ?? LINK_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

// --- Reading ------------------------------------------------------------------

/** The window the section reads: from the start of today for `LINK_DAYS` days. */
export function linksSpan(now, timeZone) {
  const today = dayKey(now, timeZone);
  return { start: startOfDay(today, timeZone), end: startOfDay(addDays(today, LINK_DAYS), timeZone) };
}

/** The entity ids of every calendar the page lists, ours and the others. */
export function linkCalendars(config) {
  const { shown, hidden } = orderedIds(config);
  return [...shown, ...hidden];
}

/**
 * Read the next 30 days of `entities`. A calendar that cannot be read is named
 * in `failed`; the others still count.
 */
export async function loadLinkEvents(hass, entities, now = new Date()) {
  const { timeZone } = displayContext(hass);
  const span = linksSpan(now, timeZone);
  const query = `start=${encodeURIComponent(span.start.toISOString())}&end=${encodeURIComponent(span.end.toISOString())}`;
  const results = await Promise.all(
    entities.map((entity) =>
      hass.callApi('GET', `calendars/${entity}?${query}`).then(
        (events) => ({ entity, events }),
        () => ({ entity, error: true }),
      ),
    ),
  );
  const events = results
    .flatMap((result) => (result.events ?? []).map((raw) => normalizeEvent(raw, result.entity, timeZone)))
    .filter(Boolean);
  events.forEach((event, index) => {
    event.index = index;
  });
  return { events, failed: results.filter((result) => result.error).map((result) => result.entity) };
}

/** The context the rules of the card need, from the answer of cunning_plan/config. */
export function linksContext(config, hass, events, { now = new Date(), failed = [] } = {}) {
  const display = displayContext(hass);
  const looks = calendarLooks(
    linkCalendars(config).map((entity) => ({ entity })),
    config?.calendars ?? {},
    hass,
    config?.foreign ?? {},
  );
  return {
    ...display,
    now,
    hass,
    types: config?.types ?? {},
    calendars: config?.calendars ?? {},
    looks,
    all: events,
    failed: new Set(failed),
  };
}

const typedIn = (ctx, event) => ctx.looks?.[event.entity]?.typed ?? true;
const byStart = (a, b) => a.start - b.start || (a.index ?? 0) - (b.index ?? 0);

// --- The links ----------------------------------------------------------------

/** The foreign event a typed one follows: its own occurrence, else the nearest. */
function sourceOf(event, events) {
  const { source } = event;
  const found = events.filter(
    (other) =>
      other.entity === source.calendar &&
      other.uid === source.uid &&
      (source.recurrence_id == null || other.recurrenceId === source.recurrence_id),
  );
  if (found.length < 2) return found[0] ?? null;
  return found.reduce((best, other) => (Math.abs(other.start - event.start) < Math.abs(best.start - event.start) ? other : best));
}

function unlinkCall(event, ctx) {
  if (!event.uid || !canControl(ctx.calendars, event.entity)) return null;
  const data = { uid: event.uid };
  // A link to one occurrence is undone for that one; else for the series.
  if (event.source?.recurrence_id != null && event.recurrenceId) data.recurrence_id = event.recurrenceId;
  return { entity: event.entity, service: 'unlink_event', data };
}

/**
 * The links of the events: one per link, a series once, and a `group` of our
 * own calendars once, not per side. `other` is the event it is linked with, or
 * null when that is gone. A calendar that could not be read never says gone.
 */
export function linkRows(events, ctx) {
  const rows = [];
  const seen = new Set();
  for (const event of [...events].sort(byStart)) {
    if (!event.uid || !typedIn(ctx, event)) continue;
    if (event.source) {
      const key = `source|${event.entity}|${event.uid}|${event.source.recurrence_id != null ? (event.recurrenceId ?? '') : ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const other = sourceOf(event, events);
      rows.push({
        key,
        entities: [event.entity, event.source.calendar],
        event,
        other,
        gone: !other && !ctx.failed?.has(event.source.calendar),
        otherEntity: event.source.calendar,
        call: unlinkCall(event, ctx),
      });
    } else if (event.group) {
      const key = `group|${event.group}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const members = [];
      for (const member of events.filter((other) => other.group === event.group && typedIn(ctx, other)).sort(byStart)) {
        if (!members.some((done) => done.entity === member.entity && done.uid === member.uid)) members.push(member);
      }
      const mates = members.filter((member) => !(member.entity === event.entity && member.uid === event.uid));
      const other = mates[0] ?? null;
      // One call separates the group; the first member the user may control.
      const caller = members.find((member) => unlinkCall(member, ctx));
      rows.push({
        key,
        entities: [...new Set(members.map((member) => member.entity))],
        event,
        other,
        gone: !other,
        otherEntity: other?.entity ?? null,
        call: caller ? unlinkCall(caller, ctx) : null,
      });
    }
  }
  return rows;
}

// --- The questions ------------------------------------------------------------

/**
 * The pairs to ask about: an event of ours and one of another calendar with
 * exactly the same time and another title, neither linked nor marked as not
 * the same. Asked once per pair, a series once; events of a type with "Daily
 * routine" are left out. Each comes with the calls of "Link them" and "Not the
 * same".
 */
export function linkQuestions(events, ctx) {
  const all = { ...ctx, all: events };
  const seen = new Set();
  const questions = [];
  for (const lead of [...events].sort(byStart)) {
    if (!lead.uid || !typedIn(ctx, lead) || isRoutine(lead, ctx)) continue;
    for (const offer of linkOffers(lead, all)) {
      const { other } = offer;
      if (offer.apart || (typedIn(ctx, other) && isRoutine(other, ctx))) continue;
      const key = [`${lead.entity}|${lead.uid}`, `${other.entity}|${other.uid}`].sort().join('>');
      if (seen.has(key)) continue;
      seen.add(key);
      questions.push({ key, lead, other, link: offer.call, keep: offer.keep });
    }
  }
  return questions;
}

// --- The model ----------------------------------------------------------------

function pictureOf(entity, ctx) {
  const look = ctx.looks?.[entity];
  return { picture: look?.picture ?? null, initial: look?.initial ?? '', icon: look?.icon ?? 'mdi:calendar', color: look?.color ?? null };
}

function dayText(event, ctx) {
  return new Intl.DateTimeFormat(ctx.locale, {
    timeZone: ctx.timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(event.allDay ? new Date(`${event.startDay}T12:00:00Z`) : event.start);
}

function questionLine(event, ctx) {
  return linkText(ctx.lang, 'line', {
    title: linkText(ctx.lang, 'quoted', { title: event.summary }),
    calendar: calendarName(event.entity, ctx),
    day: dayText(event, { ...ctx, timeZone: event.allDay ? 'UTC' : ctx.timeZone }),
    time: eventTimeText(event, ctx),
  });
}

/**
 * Everything the section shows, as plain data. `state`: `events` (null while
 * they are read), `failed` (calendars that could not be read), `answered` (the
 * questions answered since it opened), `busy` (keys being worked on), `asking`
 * (the key of the row that asks "Separate them?") and `problems` (by key).
 */
export function linksModel({ config, hass, state = null, now = new Date(), narrow = false }) {
  const lang = displayContext(hass).lang;
  const base = { lang, narrow: Boolean(narrow), rows: [], question: null, failed: [], loading: true, linked: 0, open: 0 };
  if (!state?.events) return base;
  const ctx = linksContext(config, hass, state.events, { now, failed: state.failed });
  const busy = new Set(state.busy ?? []);
  const problems = state.problems ?? {};
  const rows = linkRows(state.events, ctx).map((row) => {
    const title = row.event.summary;
    let sub;
    if (row.gone) sub = linkText(lang, 'gone');
    else if (row.other) sub = linkText(lang, 'same_as', { title: row.other.summary });
    else sub = linkText(lang, 'linked_with', { calendar: calendarName(row.otherEntity, ctx) });
    return {
      key: row.key,
      title,
      sub,
      gone: row.gone,
      pictures: row.entities.map((entity) => pictureOf(entity, ctx)),
      call: row.call,
      asking: state.asking === row.key,
      busy: busy.has(row.key),
      problem: problems[row.key] ?? null,
    };
  });
  const questions = linkQuestions(state.events, ctx);
  const first = questions[0] ?? null;
  const answered = state.answered ?? 0;
  return {
    ...base,
    loading: false,
    rows,
    linked: rows.length,
    open: questions.length,
    failed: (state.failed ?? []).map((entity) => calendarName(entity, ctx)),
    question: first && {
      key: first.key,
      position: answered + 1,
      total: answered + questions.length,
      lines: [questionLine(first.lead, ctx), questionLine(first.other, ctx)],
      link: first.link,
      keep: first.keep,
      busy: busy.has(first.key),
      problem: problems[first.key] ?? null,
    },
  };
}

/** What is drawn of a model, as one comparable text. */
export function linksKey(model) {
  return JSON.stringify(model);
}

/** A failed call as the words under its buttons. */
export function linkFailure(error, lang) {
  return refusedText(error, lang, (message) => linkText(lang, 'refused', { message }));
}

// --- Drawing ------------------------------------------------------------------

function pictures(doc, list) {
  const box = el(doc, 'span', 'pair');
  for (const item of list) box.append(ring(doc, item));
  return box;
}

function renderRow(doc, row, model, h) {
  const { lang } = model;
  const wrap = el(doc, 'div', 'link-row');
  const line = el(doc, 'div', 'row');
  const words = el(doc, 'span', 'text');
  words.append(el(doc, 'strong', 'cut', row.title), el(doc, 'span', row.gone ? 'small cut gone' : 'small cut', row.sub));
  line.append(pictures(doc, row.pictures), words);
  if (row.call) {
    const chain = el(doc, 'button', 'button round-only');
    chain.type = 'button';
    chain.setAttribute('aria-label', linkText(lang, 'separate'));
    chain.setAttribute('aria-expanded', String(row.asking));
    chain.setAttribute('data-focus', `unlink-${row.key}`);
    if (row.busy) chain.setAttribute('aria-disabled', 'true');
    chain.append(icon(doc, 'mdi:link-variant'));
    chain.addEventListener('click', () => {
      if (!row.busy) h.ask?.(row.asking ? null : row.key);
    });
    line.append(chain);
  }
  wrap.append(line);
  if (row.asking && row.call) {
    const ask = el(doc, 'div', 'ask');
    ask.append(el(doc, 'p', null, linkText(lang, 'separate_ask')));
    const actions = el(doc, 'div', 'actions');
    const yes = textButton(doc, linkText(lang, 'separate'), 'button main', `separate-${row.key}`, () => h.separate?.(row), { disabled: row.busy });
    if (row.busy) yes.setAttribute('data-busy', 'true');
    actions.append(
      yes,
      textButton(doc, linkText(lang, 'cancel'), 'button plain', `cancel-${row.key}`, () => h.ask?.(null), { disabled: row.busy }),
    );
    ask.append(actions);
    wrap.append(ask);
  }
  if (row.problem) wrap.append(problem(doc, row.problem));
  return wrap;
}

function renderQuestion(doc, question, model, h) {
  const { lang } = model;
  const box = el(doc, 'div', 'box notice question');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', linkText(lang, 'question'));
  const top = el(doc, 'div', 'top');
  const mark = el(doc, 'span', 'mark little notice');
  mark.append(icon(doc, 'mdi:exclamation-thick'));
  const heading = el(doc, 'h3', null, linkText(lang, 'question'));
  top.append(mark, heading);
  if (question.total > 1) {
    top.append(el(doc, 'span', 'small', linkText(lang, 'position', { position: question.position, total: question.total })));
  }
  box.append(top);
  for (const text of question.lines) box.append(el(doc, 'p', 'pair-line', text));
  const actions = el(doc, 'div', 'actions');
  const yes = textButton(doc, linkText(lang, 'link_them'), 'button main', 'link-them', () => h.link?.(question), { disabled: question.busy });
  if (question.busy) yes.setAttribute('data-busy', 'true');
  actions.append(
    yes,
    textButton(doc, linkText(lang, 'not_same'), 'button plain', 'not-the-same', () => h.keep?.(question), { disabled: question.busy }),
  );
  box.append(actions);
  // Present before its text comes, so a screen reader announces the change.
  box.append(problem(doc, question.problem));
  return box;
}

/**
 * The section as nodes. `handlers`: `ask(key|null)`, `separate(row)`,
 * `link(question)` and `keep(question)`. Every text is set with textContent.
 */
export function renderLinks(doc, model, handlers = {}) {
  const box = el(doc, 'section', 'box third links');
  box.setAttribute('aria-labelledby', 'links-title');
  const heading = el(doc, 'h2', null, linkText(model.lang, 'name'));
  heading.id = 'links-title';
  box.append(heading, el(doc, 'p', 'small', linkText(model.lang, 'intro')));
  if (model.loading) {
    box.setAttribute('aria-busy', 'true');
    const shape = el(doc, 'div', 'loading');
    shape.style?.setProperty?.('min-height', '52px');
    shape.setAttribute('role', 'status');
    shape.setAttribute('aria-label', linkText(model.lang, 'loading'));
    box.append(shape);
    return box;
  }
  // One line for all of them: a box each would push the links off the page.
  if (model.failed.length) {
    const key = model.failed.length > 1 ? 'unreadable_many' : 'unreadable';
    box.append(el(doc, 'p', 'answer problem', linkText(model.lang, key, { calendar: model.failed.join(', ') })));
  }
  if (model.question) box.append(renderQuestion(doc, model.question, model, handlers));
  for (const row of model.rows) box.append(renderRow(doc, row, model, handlers));
  if (!model.rows.length && !model.question) box.append(el(doc, 'p', 'small none', linkText(model.lang, 'none')));
  return box;
}

export const LINKS_STYLE = `
  .links .question { margin-block: var(--s2) var(--s3); }
  .links .question .top > .mark { flex: none; }
  .links .question .top > h3 { flex: 1; }
  .links .pair-line { margin-top: var(--s1); overflow-wrap: anywhere; }
  .links .pair { flex: none; display: inline-flex; padding-left: 10px; }
  .links .pair > .round { margin-left: -10px; }
  .links .link-row + .link-row > .row { border-top: 1px solid var(--divider-color); }
  .links .small.gone { color: var(--secondary-text-color); font-style: italic; }
  .links .ask { padding: 0 0 var(--s2); }
  .links .ask .actions { margin-top: var(--s2); }
  .links .answer { margin-top: var(--s2); }
  [aria-busy="true"] { cursor: progress; }
`;
