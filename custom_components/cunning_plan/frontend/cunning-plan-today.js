// The tab Today of the calendar page (issue #112, ADR-0010 amendment): how the
// day stands, what is on now and next per person, and tomorrow. Plain ES
// module, no build step (ADR-0006); the page loads it only when the tab opens.
// Colors, sizes and building blocks are those of design.css (issue #159).

// The card's helpers (merging, looks, states, times) come from the card's own
// module, imported at the same address as the page loads it (`?v=`), so the
// browser runs the module it has instead of loading the card a second time.
const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const { DESIGN } = await import(besideUrl(import.meta.url, 'cunning-plan-design.js'));
const {
  addDays,
  CalendarWatch,
  calendarLooks,
  canControl,
  dayKey,
  displayContext,
  durationText,
  errorText,
  formatRange,
  hideCalendars,
  isFilled,
  isProvisional,
  isRoutine,
  membersOf,
  mergeEvents,
  normalizeEvent,
  pageHiddenCalendars,
  progressState,
  renderPeople,
  serviceMessage,
  shouldReload,
  startOfDay,
  textColorOn,
  typeInfo,
  watchedCalendars,
  watchWanted,
} = lib;

export const TODAY_TAG = 'cunning-plan-today';
const DOMAIN = 'cunning_plan';
const MINUTE_MS = 60 * 1000;
// Asked again this long after an answer given while the integration reloads.
const RELOAD_RETRY_MS = 3000;

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

export const TODAY_TEXTS = {
  en: {
    more_one: '1 more event today',
    more_many: '{count} more events today',
    nothing_more: 'Nothing more today',
    no_events: 'No events today',
    all_answered: 'All answered',
    quip_plan: 'A cunning plan',
    quip_empty: 'Hakuna Matata',
    quip_answered: 'A plan that came together',
    status_next: 'Next: {title} at {time}',
    status_now: 'Now: {title}',
    status_tomorrow_one: 'Tomorrow: 1 event',
    status_tomorrow_many: 'Tomorrow: {count} events',
    status_tomorrow_none: 'Tomorrow: nothing planned',
    problem_one: 'A calendar cannot be read',
    problem_many: '{count} calendars cannot be read',
    overlap_one: 'Two events at the same time',
    overlap_many: '{count} times two events at the same time',
    overlap_detail: '{person}, {time}: {a} and {b}',
    quip_overlap: 'Time-Turner needed',
    new_today: 'New today',
    provisional: 'Provisional',
    quip_new: 'Nobody expects the Spanish Inquisition',
    since: 'Since {time}',
    left: '{duration} left',
    until: 'Until {day}',
    until_short: 'until {day}',
    all_day: 'All day',
    nothing_now: 'Nothing on right now',
    nothing_on: 'Nothing on',
    next_at: 'Next {time}',
    nothing_else: 'Nothing else today',
    tomorrow: 'Tomorrow',
    nothing_planned: 'Nothing planned',
    empty: 'No calendar to show yet.',
    loading: 'Loading…',
    needs_title: 'Needs you',
    needs_question: 'Did this happen?',
    needs_all: 'Show all {count}',
    needs_less: 'Show less',
    took_place: 'Took place',
    skipped: 'Skipped',
    today: 'Today',
    yesterday: 'Yesterday',
  },
  de: {
    more_one: 'Heute noch 1 Termin',
    more_many: 'Heute noch {count} Termine',
    nothing_more: 'Heute nichts mehr',
    no_events: 'Heute keine Termine',
    all_answered: 'Alles beantwortet',
    quip_plan: 'Ein schlauer Plan',
    quip_empty: 'Hakuna Matata',
    quip_answered: 'Ein Plan, der funktioniert',
    status_next: 'Als Nächstes: {title} um {time}',
    status_now: 'Jetzt: {title}',
    status_tomorrow_one: 'Morgen: 1 Termin',
    status_tomorrow_many: 'Morgen: {count} Termine',
    status_tomorrow_none: 'Morgen: nichts geplant',
    problem_one: 'Ein Kalender kann nicht gelesen werden',
    problem_many: '{count} Kalender können nicht gelesen werden',
    overlap_one: 'Zwei Termine gleichzeitig',
    overlap_many: '{count} Mal zwei Termine gleichzeitig',
    overlap_detail: '{person}, {time}: {a} und {b}',
    quip_overlap: 'Zeitumkehrer nötig',
    new_today: 'Heute neu dazugekommen',
    provisional: 'Provisorisch',
    quip_new: 'Niemand erwartet die spanische Inquisition',
    since: 'Seit {time}',
    left: 'noch {duration}',
    until: 'Bis {day}',
    until_short: 'bis {day}',
    all_day: 'Ganztägig',
    nothing_now: 'Gerade nichts los',
    nothing_on: 'Nichts los',
    next_at: 'Als Nächstes {time}',
    nothing_else: 'Heute sonst nichts',
    tomorrow: 'Morgen',
    nothing_planned: 'Nichts geplant',
    empty: 'Noch kein Kalender zum Zeigen.',
    loading: 'Wird geladen…',
    needs_title: 'Braucht dich',
    needs_question: 'Hat das stattgefunden?',
    needs_all: 'Alle {count} anzeigen',
    needs_less: 'Weniger anzeigen',
    took_place: 'Hat stattgefunden',
    skipped: 'Ausgefallen',
    today: 'Heute',
    yesterday: 'Gestern',
  },
};

export function todayText(lang, key, vars = {}) {
  const text = TODAY_TEXTS[lang]?.[key] ?? TODAY_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

// --- Times -----------------------------------------------------------------

function timeFormat(ctx, options) {
  // As the card: h23, so midnight is never "24:00".
  let cycle = {};
  if (ctx.hour12 === true) cycle = { hour12: true };
  else if (ctx.hour12 === false) cycle = { hourCycle: 'h23' };
  return new Intl.DateTimeFormat(ctx.locale, { timeZone: ctx.timeZone, ...cycle, ...options });
}

/** "16:00" or "04:00 PM", by the user's profile. */
export function clockText(date, ctx) {
  return timeFormat(ctx, { hour: '2-digit', minute: '2-digit' }).format(date);
}

function dayFormat(ctx, options) {
  return new Intl.DateTimeFormat(ctx.locale, { timeZone: 'UTC', ...options });
}

function utcDate(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** "Friday" within the week, else "3 Feb"; `short` gives "Fri". */
export function untilDayText(day, today, ctx, short = false) {
  const within = day <= addDays(today, 6);
  const options = within ? { weekday: short ? 'short' : 'long' } : { day: 'numeric', month: 'short' };
  return dayFormat(ctx, options).format(utcDate(day));
}

/** The heading's day of the tomorrow box: "Thursday, January 14". */
export function tomorrowDayText(day, ctx) {
  return dayFormat(ctx, { weekday: 'long', day: 'numeric', month: 'long' }).format(utcDate(day));
}

// How far back events nobody reported are asked about (Needs you, issue #113).
const NEEDS_DAYS = 7;
// Rows shown before "Show all": the newest ones.
export const NEEDS_SHOWN = 5;

/** Today and tomorrow, and the instants the events are asked for. */
export function todaySpan(now, timeZone) {
  const today = dayKey(now, timeZone);
  const tomorrow = addDays(today, 1);
  return {
    today,
    tomorrow,
    weekStart: startOfDay(addDays(today, -NEEDS_DAYS), timeZone),
    start: startOfDay(today, timeZone),
    tomorrowStart: startOfDay(tomorrow, timeZone),
    end: startOfDay(addDays(today, 2), timeZone),
  };
}

// --- The model -------------------------------------------------------------

const skipped = (event) => event.progress === 'skipped';

/** Whether an event covers `day` (all-day) or touches it (timed). */
function touchesDay(event, day, dayStart, dayEnd) {
  if (event.allDay) return event.startDay <= day && day < event.endDay;
  if (+event.start === +event.end) return event.start >= dayStart && event.start < dayEnd;
  return event.start < dayEnd && event.end > dayStart;
}

/**
 * Whether an event is on now: an all-day one on today, a timed one between its
 * start and end, or reported running and not finished yet. Skipped and done
 * ones never are.
 */
export function isNow(event, now, today) {
  if (skipped(event) || event.progress === 'done') return false;
  if (event.allDay) return event.startDay <= today && today < event.endDay;
  if (event.start > now) return false;
  return event.end > now || event.progress === 'running';
}

/** Whether an event is still to come today: timed, not skipped or done. */
export function isLaterToday(event, now, span) {
  if (event.allDay || skipped(event) || event.progress === 'done') return false;
  return event.start > now && event.start < span.tomorrowStart;
}

// A timed event before an all-day one, a reported before an unreported one. One
// whose end was never reported and is over goes behind those still in their time.
function nowBefore(a, b, now) {
  if (a.allDay !== b.allDay) return a.allDay ? 1 : -1;
  const over = (event) => (!event.allDay && event.end <= now ? 1 : 0);
  if (over(a) !== over(b)) return over(a) - over(b);
  const reported = (event) => (event.progress === 'running' ? 0 : 1);
  return reported(a) - reported(b) || a.start - b.start || a.end - b.end;
}

function titleOf(event, types) {
  return (event.summary ?? '').trim() || typeInfo(event, types).name;
}

/** The names of the people of a block, once each, without skipped members. */
function peopleNames(block, looks) {
  const names = [];
  for (const member of membersOf(block)) {
    if (skipped(member)) continue;
    const name = looks[member.entity]?.name;
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function listText(names, ctx) {
  if (!names.length) return '';
  try {
    return new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

function withPeople(text, block, looks, ctx) {
  const people = listText(peopleNames(block, looks), ctx);
  return people ? `${text}, ${people}` : text;
}

/**
 * One tile per person (ADR-0010 amendment): calendars with the same person
 * share one, a calendar without a person gets one only with an event today.
 * Each tile has `now` (the block and the member of its calendars on now, or
 * null) and `next` (the next one later today, or null). `blocks` are the
 * merged events of every shown calendar; a block of two people is in both
 * tiles.
 */
export function personTiles(blocks, looks, now, span) {
  const tiles = [];
  const byKey = new Map();
  for (const look of Object.values(looks).sort((a, b) => a.order - b.order)) {
    const key = look.person ?? look.entity;
    let tile = byKey.get(key);
    if (!tile) {
      tile = {
        key,
        person: look.person,
        name: look.name,
        picture: look.picture,
        initial: look.initial,
        icon: look.icon,
        color: look.color,
        entities: [],
      };
      byKey.set(key, tile);
      tiles.push(tile);
    }
    tile.entities.push(look.entity);
  }
  const mine = (tile, block) =>
    membersOf(block).filter((member) => tile.entities.includes(member.entity) && !skipped(member));
  const result = [];
  for (const tile of tiles) {
    const current = [];
    const later = [];
    let today = false;
    for (const block of blocks) {
      for (const member of mine(tile, block)) {
        if (touchesDay(member, span.today, span.start, span.tomorrowStart)) today = true;
        if (isNow(member, now, span.today)) current.push({ block, member });
        else if (isLaterToday(member, now, span)) later.push({ block, member });
      }
    }
    if (!tile.person && !today) continue;
    current.sort((a, b) => nowBefore(a.member, b.member, now));
    later.sort((a, b) => a.member.start - b.member.start || a.member.end - b.member.end);
    result.push({ ...tile, now: current[0] ?? null, next: later[0] ?? null });
  }
  return result;
}

/** Only a provisional event carries the flag and its word; others keep their shape. */
function provisionalPart(provisional, lang) {
  return provisional ? { provisional: true, provisionalText: todayText(lang, 'provisional') } : {};
}

/**
 * What a tile says about the event on now: `time` ("Since 13:35 · 15 min
 * left", "13:30 – 15:00 · 15 min left", "Until Friday", "All day"), `left`
 * (the pill of a narrow page), `until` (its plain text), `progress` (0 … 1 of
 * the time passed, null for all-day) and `filled` (it runs or was recorded).
 */
export function nowView({ block, member }, ctx) {
  const { lang, now, today, types } = ctx;
  const def = typeInfo(member, types).def;
  // Provisional is never drawn as happened (dotted outline, never filled).
  const provisional = isProvisional(block, ctx.looks);
  const base = {
    title: titleOf(block, types),
    icon: typeInfo(block, types).icon,
    filled: !provisional && isFilled(member, now, def),
    ...provisionalPart(provisional, lang),
  };
  if (member.allDay) {
    const last = addDays(member.endDay, -1);
    const more = last > today;
    return {
      ...base,
      time: more ? todayText(lang, 'until', { day: untilDayText(last, today, ctx) }) : todayText(lang, 'all_day'),
      left: null,
      until: more
        ? todayText(lang, 'until_short', { day: untilDayText(last, today, ctx, true) })
        : todayText(lang, 'all_day'),
      progress: null,
    };
  }
  const left = member.end > now ? todayText(lang, 'left', { duration: durationText(member.end - now, lang) }) : null;
  const when =
    member.progress === 'running'
      ? todayText(lang, 'since', { time: clockText(member.start, ctx) })
      : formatRange(member.start, member.end, ctx);
  const length = member.end - member.start;
  const progress = length > 0 ? Math.min(1, Math.max(0, (now - member.start) / length)) : 1;
  return { ...base, time: left ? `${when} · ${left}` : when, left, until: null, progress };
}

/**
 * Whether an event still to come was added today. Only the integration's own
 * calendars say so (`created`); anything without a value is never new.
 */
export function isNewToday(event, ctx) {
  return Boolean(event.created) && dayKey(event.created, ctx.timeZone) === ctx.today;
}

/** "Next 17:30" with icon and title, or null; `isNew` for one added today. */
export function nextView(next, ctx) {
  if (!next) return null;
  return {
    time: todayText(ctx.lang, 'next_at', { time: clockText(next.member.start, ctx) }),
    title: titleOf(next.block, ctx.types),
    icon: typeInfo(next.block, ctx.types).icon,
    isNew: isNewToday(next.member, ctx),
    ...provisionalPart(isProvisional(next.block, ctx.looks), ctx.lang),
  };
}

/**
 * The pairs of events of one person that are at the same time for at least a
 * minute between now and the end of today, the next one first: `name` of the
 * person, `start` of the common time and the `titles` of both events. All-day,
 * skipped and done events, daily routine, calendars without a person and
 * events shown as one (a block) do not count. Two events are one pair once,
 * also when several calendars of the person hold them.
 */
export function overlapPairs(blocks, looks, ctx) {
  const until = +ctx.span.tomorrowStart;
  const seen = [];
  const found = new Map();
  blocks.forEach((block, index) => {
    if (block.allDay || isRoutine(block, ctx)) return;
    const mine = [];
    for (const member of membersOf(block)) {
      const person = looks[member.entity]?.person;
      if (!person || skipped(member) || member.progress === 'done') continue;
      const start = Math.max(+member.start, +ctx.now);
      const end = Math.min(+member.end, until);
      for (const other of seen) {
        if (other.person !== person || other.index === index) continue;
        const common = Math.max(start, other.start);
        if (Math.min(end, other.end) - common < MINUTE_MS) continue;
        const key = `${other.index}|${index}|${person}`;
        if (found.has(key) && found.get(key).start <= common) continue;
        const [first, second] = other.block.start <= block.start ? [other.block, block] : [block, other.block];
        found.set(key, {
          name: looks[member.entity].name,
          start: common,
          titles: [titleOf(first, ctx.types), titleOf(second, ctx.types)],
        });
      }
      mine.push({ person, start, end, index, block });
    }
    seen.push(...mine);
  });
  return [...found.values()].sort((a, b) => a.start - b.start);
}

/**
 * The status field: `kind` `ok` or `problem`, `title` (one sentence), `detail`
 * (the short second line) and, with `ctx.quips`, `quip` (an expression behind
 * the title). Calendars that cannot be read come first; otherwise whether
 * there is any event today besides daily routine, then the events still to
 * come today, each block once.
 */
export function statusModel(blocks, looks, ctx, errors = []) {
  const { lang, now, types } = ctx;
  if (errors.length) {
    const names = errors.map((entity) => looks[entity]?.name ?? entity);
    return {
      kind: 'problem',
      title:
        errors.length === 1
          ? todayText(lang, 'problem_one')
          : todayText(lang, 'problem_many', { count: errors.length }),
      detail: listText(names, ctx),
    };
  }
  const span = ctx.span;
  const active = (block) => membersOf(block).filter((member) => !skipped(member));
  const quip = (key) => (ctx.quips ? { quip: todayText(lang, key) } : {});
  const overlaps = overlapPairs(blocks, looks, ctx);
  if (overlaps.length) {
    const [next] = overlaps;
    return {
      kind: 'notice',
      title:
        overlaps.length === 1
          ? todayText(lang, 'overlap_one')
          : todayText(lang, 'overlap_many', { count: overlaps.length }),
      detail: todayText(lang, 'overlap_detail', {
        person: next.name,
        time: clockText(new Date(next.start), ctx),
        a: next.titles[0],
        b: next.titles[1],
      }),
      ...quip('quip_overlap'),
    };
  }
  const free = !blocks.some(
    (block) =>
      !isRoutine(block, ctx) &&
      active(block).some((member) => touchesDay(member, span.today, span.start, span.tomorrowStart)),
  );
  const later = blocks
    .filter((block) => active(block).some((member) => isLaterToday(member, now, span)))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (later.length && !free) {
    const [first] = later;
    return {
      kind: 'ok',
      title: later.length === 1 ? todayText(lang, 'more_one') : todayText(lang, 'more_many', { count: later.length }),
      detail: withPeople(
        todayText(lang, 'status_next', { title: titleOf(first, types), time: clockText(first.start, ctx) }),
        first,
        looks,
        ctx,
      ),
      ...quip('quip_plan'),
    };
  }
  const running = blocks
    .filter((block) => active(block).some((member) => !member.allDay && isNow(member, now, span.today)))
    .sort((a, b) => nowBefore(a, b, now));
  let detail;
  if (running.length) {
    detail = withPeople(todayText(lang, 'status_now', { title: titleOf(running[0], types) }), running[0], looks, ctx);
  } else {
    const count = tomorrowBlocks(blocks, span).filter((block) => active(block).length).length;
    if (!count) detail = todayText(lang, 'status_tomorrow_none');
    else if (count === 1) detail = todayText(lang, 'status_tomorrow_one');
    else detail = todayText(lang, 'status_tomorrow_many', { count });
  }
  if (free) return { kind: 'ok', title: todayText(lang, 'no_events'), detail, ...quip('quip_empty') };
  return { kind: 'ok', title: todayText(lang, 'nothing_more'), detail };
}

/** The blocks of tomorrow: all-day ones that cover it, timed ones that start on it. */
export function tomorrowBlocks(blocks, span) {
  return blocks
    .filter((block) => (block.allDay ? touchesDay(block, span.tomorrow) : block.startDay === span.tomorrow))
    .sort((a, b) => (a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : a.start - b.start || a.end - b.end));
}

/**
 * One row per event of tomorrow: `time` (or "All day"), `icon`, `title`,
 * `people` (for renderPeople, skipped members marked) and `skipped` (every
 * member skipped: pale and struck through).
 */
export function tomorrowRows(blocks, looks, ctx) {
  return tomorrowBlocks(blocks, ctx.span).map((block) => {
    const members = membersOf(block);
    return {
      block,
      time: block.allDay ? todayText(ctx.lang, 'all_day') : clockText(block.start, ctx),
      icon: typeInfo(block, ctx.types).icon,
      title: titleOf(block, ctx.types),
      people: members
        .map((member) => (looks[member.entity] ? { ...looks[member.entity], skipped: skipped(member) } : null))
        .filter(Boolean),
      skipped: members.every(skipped),
      ...provisionalPart(isProvisional(block, looks), ctx.lang),
    };
  });
}

// --- Needs you (issue #113) ------------------------------------------------

/** The day of an event: "Today", "Yesterday" or "Mon, Jan 11". */
function needsDayText(day, ctx) {
  if (day === ctx.today) return todayText(ctx.lang, 'today');
  if (day === addDays(ctx.today, -1)) return todayText(ctx.lang, 'yesterday');
  return dayFormat(ctx, { weekday: 'short', day: 'numeric', month: 'short' }).format(utcDate(day));
}

/**
 * The rows of "Needs you": events that are over in the last 7 days and nobody
 * reported (`not_recorded`), of calendars the user may control, newest first.
 * Types with `daily_routine` are left out: nobody reports sleep or school.
 * A merged event is one row; its `targets` are the members still to report.
 * `answered` are the keys of rows the server has answered already.
 */
export function needsRows(blocks, looks, ctx, { answered = new Set(), busy = new Set(), problems = {} } = {}) {
  const { now, types, span } = ctx;
  const rows = [];
  for (const block of blocks) {
    const targets = membersOf(block).filter(
      (member) =>
        member.uid &&
        looks[member.entity]?.typed &&
        types?.[member.type]?.daily_routine !== true &&
        canControl(ctx.calendars, member.entity) &&
        member.end <= now &&
        member.end > span.weekStart &&
        progressState(member, now, types?.[member.type]) === 'not_recorded',
    );
    if (!targets.length) continue;
    const key = targets.map((target) => `${target.entity}|${target.uid}|${target.recurrenceId ?? ''}`).join(',');
    if (answered.has(key)) continue;
    const time = block.allDay ? todayText(ctx.lang, 'all_day') : formatRange(block.start, block.end, ctx);
    rows.push({
      key,
      block,
      targets,
      end: block.end,
      icon: typeInfo(block, types).icon,
      title: titleOf(block, types),
      when: `${needsDayText(block.startDay, ctx)}, ${time}`,
      people: membersOf(block)
        .map((member) => (looks[member.entity] ? { ...looks[member.entity], skipped: skipped(member) } : null))
        .filter(Boolean),
      busy: busy.has(key),
      error: problems[key] ?? '',
    });
  }
  return rows.sort((a, b) => b.end - a.end || b.block.start - a.block.start);
}

/**
 * The calls of a tap on a row: "Took place" finishes each target at the shown
 * end (the start stays as planned); an all-day event is marked done instead,
 * as finishing would make it a timed one. "Skipped" skips without a reason.
 */
export function needsCalls(row, action) {
  return row.targets.map((target) => {
    const one = { uid: target.uid };
    if (target.recurrenceId) one.recurrence_id = target.recurrenceId;
    if (action === 'skip') return { entity: target.entity, service: 'skip_event', data: one };
    if (target.allDay) return { entity: target.entity, service: 'update_event', data: { ...one, progress: 'done' } };
    return { entity: target.entity, service: 'finish_event', data: { ...one, time: row.end.toISOString() } };
  });
}

/**
 * What the tab says when every calendar is switched off. Without any calendar
 * the page shows its first page instead (issue #199); this is only a line.
 */
export function emptyModel(hass) {
  return { text: todayText(displayContext(hass).lang, 'empty') };
}

/** The calendars shown: those of the page, without those switched off on this device. */
export function shownCalendars(calendars, hidden = new Set()) {
  return (calendars ?? []).filter((entity) => !hidden.has(entity));
}

/**
 * Everything the tab shows, as plain data. `events` are normalized events of
 * the shown calendars, `calendars` and `types` those of cunning_plan/config,
 * `errors` the calendars that could not be read.
 */
export function todayModel({
  entities,
  events,
  calendars = {},
  foreign = {},
  types = {},
  hass,
  now,
  errors = [],
  answered,
  busy,
  problems,
  quips = false,
  answeredOne = false,
}) {
  const display = displayContext(hass);
  const span = todaySpan(now, display.timeZone);
  const ctx = { ...display, now, types, span, today: span.today, calendars, quips };
  // Until the page knows its calendars, the tab is loading, not empty.
  if (!entities) return { loading: true, ctx };
  if (!entities.length) return { empty: emptyModel(hass), ctx };
  const looks = calendarLooks(
    entities.map((entity) => ({ entity })),
    calendars,
    hass,
    foreign,
  );
  ctx.looks = looks;
  if (!events) return { loading: true, ctx, looks };
  // The events of the last days are only for Needs you; the rest of the tab
  // shows today and tomorrow, as before.
  const inSpan = (event) =>
    event.allDay ? event.endDay > span.today : event.end > span.start || event.start >= span.start;
  const blocks = mergeEvents(events.filter(inSpan), looks);
  const needs = needsRows(mergeEvents(events, looks), looks, ctx, { answered, busy, problems });
  const tiles = personTiles(blocks, looks, now, span).map((tile) => ({
    ...tile,
    nowView: tile.now ? nowView(tile.now, ctx) : null,
    nextView: nextView(tile.next, ctx),
  }));
  // The expression stands once on the page, at the first new event.
  const first = tiles.find((tile) => tile.nextView?.isNew);
  if (first && ctx.quips) first.nextView.quip = todayText(ctx.lang, 'quip_new');
  return {
    ctx,
    looks,
    status: statusModel(blocks, looks, ctx, errors),
    needs,
    // The last row was answered here: the block stays until the tab is left.
    ...(answeredOne && !needs.length && !errors.length ? { needsDone: true } : {}),
    tiles,
    tomorrow: { day: tomorrowDayText(span.tomorrow, ctx), rows: tomorrowRows(blocks, looks, ctx) },
  };
}

/**
 * Everything of a model that is drawn, as one comparable text. Home Assistant
 * sets `hass` several times a second; drawing anew each time would take the
 * button from under a finger or the keyboard focus from it.
 */
export function drawnKey(model, narrow) {
  const { ctx, ...shown } = model;
  return JSON.stringify([narrow, ctx.lang, ctx.today, Boolean(ctx.quips), shown], (name, value) =>
    name === 'progress' && typeof value === 'number' ? Math.round(value * 100) : value,
  );
}

/** Where a tap on an event goes: the card opens it on `day` (openEvent). */
export function openTarget(event, day) {
  return { entity: event.entity, uid: event.uid ?? null, recurrenceId: event.recurrenceId ?? null, day };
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

/** The small word of a provisional event, so the dotted line never says it alone. */
function provisionalTag(doc, view) {
  return el(doc, 'span', 'new-badge provisional-tag', view.provisionalText);
}

function tapTarget(doc, tag, className, target, open) {
  const node = el(doc, tag, className);
  if (tag === 'button') node.type = 'button';
  node.addEventListener('click', () => open?.(target));
  return node;
}

/** The expression behind a title, set apart from the plain statement. */
function quipped(doc, node, quip) {
  if (!quip) return node;
  const words = el(doc, 'span', 'quip');
  words.append(el(doc, 'span', 'dot', '\u00b7'), el(doc, 'span', null, quip));
  node.append(' ', words);
  return node;
}

function renderStatus(doc, status) {
  const box = el(doc, 'div', `status wide ${status.kind}`);
  box.setAttribute('role', 'status');
  const mark = el(doc, 'span', 'mark');
  const symbols = { problem: 'mdi:close', notice: 'mdi:exclamation' };
  mark.append(icon(doc, symbols[status.kind] ?? 'mdi:check'));
  const words = el(doc, 'span', 'text');
  words.append(quipped(doc, el(doc, 'strong', null, status.title), status.quip));
  if (status.detail) words.append(el(doc, 'span', 'detail', status.detail));
  box.append(mark, words);
  return box;
}

function picture(doc, tile) {
  const node = renderPeople(doc, [tile]);
  node.className = 'people big';
  return node;
}

function setColor(node, color) {
  if (!color) return;
  node.style?.setProperty?.('--tile-color', color);
  node.style?.setProperty?.('--tile-on', textColorOn(color) || '#ffffff');
}

function renderNeed(doc, row, model, { narrow, open, answer }) {
  const lang = model.ctx.lang;
  const box = el(doc, 'div', narrow ? 'need narrow' : 'need');
  const line = el(doc, 'div', 'line-up');
  const target = tapTarget(doc, 'button', 'open', openTarget(row.block, row.block.startDay), open);
  const words = el(doc, 'span', 'text');
  // Symbol and title share one line; the symbol has a fixed width so titles align.
  const title = el(doc, 'strong', 'title-line');
  title.append(icon(doc, row.icon), el(doc, 'span', 'cut', row.title));
  // Narrow, day and time break rather than being cut off.
  words.append(title, el(doc, 'span', narrow ? 'small when-line' : 'small cut', row.when));
  target.append(renderPeople(doc, row.people), words);
  line.append(target);
  const answers = el(doc, 'div', 'answers');
  const choices = [
    { action: 'done', text: todayText(lang, 'took_place'), symbol: 'mdi:check', main: true },
    { action: 'skip', text: todayText(lang, 'skipped'), symbol: 'mdi:close', main: false },
  ];
  // Narrow: the cross first, then the check, as round buttons at the right.
  if (narrow) choices.reverse();
  for (const choice of choices) {
    const kind = narrow ? 'round-only' : 'labelled';
    const button = el(doc, 'button', `button ${kind}${choice.main ? ' main' : ''}`);
    button.type = 'button';
    button.setAttribute('aria-label', choice.text);
    if (row.busy) {
      button.setAttribute('data-busy', 'true');
      button.setAttribute('aria-disabled', 'true');
    }
    button.append(icon(doc, choice.symbol));
    if (!narrow) button.append(el(doc, 'span', null, choice.text));
    button.addEventListener('click', () => answer?.(row, choice.action));
    answers.append(button);
  }
  line.append(answers);
  box.append(line);
  if (row.error) {
    const problem = el(doc, 'p', 'answer problem', row.error);
    problem.setAttribute('role', 'alert');
    box.append(problem);
  }
  return box;
}

function renderNeeds(doc, model, options) {
  const lang = model.ctx.lang;
  const box = el(doc, 'section', 'box needs wide');
  const head = el(doc, 'div', 'top');
  // Heading and number are one element: .top > :first-child takes the free room.
  const title = el(doc, 'span', 'needs-heading');
  title.append(el(doc, 'h2', null, todayText(lang, 'needs_title')), el(doc, 'span', 'count', String(model.needs.length)));
  head.append(title, el(doc, 'span', 'small', todayText(lang, 'needs_question')));
  const many = model.needs.length > NEEDS_SHOWN;
  const rows = many && !options.expanded ? model.needs.slice(0, NEEDS_SHOWN) : model.needs;
  const list = el(doc, 'div', 'needs-list');
  list.append(...rows.map((row) => renderNeed(doc, row, model, options)));
  box.append(head, list);
  if (many) {
    const text = options.expanded
      ? todayText(lang, 'needs_less')
      : todayText(lang, 'needs_all').replace('{count}', String(model.needs.length));
    const more = el(doc, 'button', 'button more', text);
    more.type = 'button';
    more.setAttribute('aria-expanded', options.expanded ? 'true' : 'false');
    more.addEventListener('click', () => options.toggle?.());
    box.append(more);
  }
  return box;
}

function renderNeedsDone(doc, model) {
  const lang = model.ctx.lang;
  const box = el(doc, 'section', 'box needs wide');
  const head = el(doc, 'div', 'top');
  head.append(el(doc, 'h2', null, todayText(lang, 'needs_title')));
  const row = el(doc, 'div', 'row');
  row.setAttribute('role', 'status');
  const words = el(doc, 'span', 'text');
  words.append(quipped(doc, el(doc, 'span', null, todayText(lang, 'all_answered')), model.ctx.quips && todayText(lang, 'quip_answered')));
  row.append(icon(doc, 'mdi:check'), words);
  box.append(head, row);
  return box;
}

function renderTile(doc, tile, model, open) {
  const box = el(doc, 'section', 'box tile third');
  setColor(box, tile.color);
  const head = el(doc, 'div', 'top');
  const name = el(doc, 'h2', 'who');
  name.append(picture(doc, tile), el(doc, 'span', 'cut', tile.name));
  head.append(name);
  box.append(head);
  const day = model.ctx.today;
  if (tile.nowView) {
    const view = tile.nowView;
    const kind = `${view.filled ? 'now filled' : 'now'}${view.provisional ? ' provisional' : ''}`;
    const block = tapTarget(doc, 'button', kind, openTarget(tile.now.member, day), open);
    const line = el(doc, 'span', 'line');
    line.append(icon(doc, view.icon), el(doc, 'strong', 'cut', view.title));
    if (view.provisional) line.append(provisionalTag(doc, view));
    block.append(line, el(doc, 'span', 'when', view.time));
    if (view.progress != null) {
      const bar = el(doc, 'span', 'bar');
      const passed = el(doc, 'i');
      passed.style?.setProperty?.('width', `${Math.round(view.progress * 100)}%`);
      bar.append(passed);
      block.append(bar);
    }
    box.append(block);
  } else {
    const idle = el(doc, 'div', 'now idle');
    idle.append(icon(doc, 'mdi:sofa-outline'), el(doc, 'span', null, todayText(model.ctx.lang, 'nothing_now')));
    box.append(idle);
  }
  box.append(renderNext(doc, tile, model, open));
  return box;
}

function renderNext(doc, tile, model, open) {
  if (!tile.nextView) return el(doc, 'div', 'next muted', todayText(model.ctx.lang, 'nothing_else'));
  const line = tapTarget(doc, 'button', 'next', openTarget(tile.next.member, model.ctx.today), open);
  line.append(
    el(doc, 'span', 'muted', tile.nextView.time),
    icon(doc, tile.nextView.icon),
    el(doc, 'span', 'cut', tile.nextView.title),
  );
  if (tile.nextView.provisional) line.append(provisionalTag(doc, tile.nextView));
  if (!tile.nextView.isNew) return line;
  // The note and the expression have a line of their own below "Next", so the
  // title keeps its room; the expression follows the note if it fits.
  const note = el(doc, 'div', 'new-note');
  note.append(el(doc, 'span', 'new-badge', todayText(model.ctx.lang, 'new_today')));
  if (tile.nextView.quip) note.append(el(doc, 'span', 'small muted quip-new', tile.nextView.quip));
  const group = el(doc, 'div', 'next-group');
  group.append(line, note);
  return group;
}

function renderRow(doc, tile, model, open) {
  const view = tile.nowView;
  // The row opens the event on now, else the next one.
  const member = tile.now?.member ?? tile.next?.member;
  const target = member ? openTarget(member, model.ctx.today) : null;
  const row = target ? tapTarget(doc, 'button', 'row', target, open) : el(doc, 'div', 'row');
  setColor(row, tile.color);
  const words = el(doc, 'span', 'text');
  // The row is the event on now, else the next one; the tag is that one's.
  const shown = view ?? tile.nextView;
  words.append(
    view ? el(doc, 'strong', 'cut', view.title) : el(doc, 'span', 'cut muted', todayText(model.ctx.lang, 'nothing_on')),
  );
  const next = tile.nextView
    ? `${tile.nextView.time} ${tile.nextView.title}`
    : todayText(model.ctx.lang, 'nothing_else');
  if (tile.nextView?.isNew) {
    // No room for the expression here: only the gray note, on a line of its own.
    words.append(
      el(doc, 'span', 'small cut', next),
      el(doc, 'span', 'new-badge row-note', todayText(model.ctx.lang, 'new_today')),
    );
  } else words.append(el(doc, 'span', 'small cut', next));
  if (shown?.provisional) words.append(provisionalTag(doc, shown));
  row.append(picture(doc, tile), words);
  if (view?.left) row.append(el(doc, 'span', 'pill', view.left));
  else if (view?.until) row.append(el(doc, 'span', 'small', view.until));
  return row;
}

/** Width of the time column of Tomorrow in characters: the widest time ("8:30 PM", "All day"), no more. */
export function timeColumnChars(rows) {
  return Math.max(0, ...rows.map((row) => String(row.time ?? '').length));
}

function renderTomorrow(doc, model, open) {
  const box = el(doc, 'section', 'box tomorrow wide');
  const head = el(doc, 'div', 'top');
  head.append(el(doc, 'h2', null, todayText(model.ctx.lang, 'tomorrow')), el(doc, 'span', 'small', model.tomorrow.day));
  box.append(head);
  if (!model.tomorrow.rows.length) {
    box.append(el(doc, 'p', 'muted', todayText(model.ctx.lang, 'nothing_planned')));
    return box;
  }
  box.style?.setProperty?.('--time-ch', String(timeColumnChars(model.tomorrow.rows)));
  for (const row of model.tomorrow.rows) {
    const line = tapTarget(doc, 'button', row.skipped ? 'row skipped' : 'row', openTarget(row.block, model.ctx.span.tomorrow), open);
    line.append(
      el(doc, 'span', 'time muted', row.time),
      icon(doc, row.icon),
      el(doc, 'span', 'text cut', row.title),
    );
    if (row.provisional) line.append(provisionalTag(doc, row));
    line.append(renderPeople(doc, row.people));
    box.append(line);
  }
  return box;
}

/**
 * The tab as nodes. `open(target)` opens an event in Calendar, `empty(action)`
 * follows the button of an empty tab, `answer(row, action)` ("done" or "skip")
 * a button of Needs you. Every text is set with textContent.
 */
export function renderToday(
  doc,
  model,
  { narrow = false, open = null, answer = null, expanded = false, toggle = null } = {},
) {
  const root = el(doc, 'div', 'content today');
  if (model.empty) {
    const box = el(doc, 'section', 'box wide');
    box.append(el(doc, 'p', 'small', model.empty.text));
    root.append(box);
    return root;
  }
  if (model.loading) {
    // The quiet gray shape of the status field; its words are for a screen reader.
    const shape = el(doc, 'div', 'loading wide');
    shape.setAttribute('role', 'status');
    shape.setAttribute('aria-label', todayText(model.ctx.lang, 'loading'));
    root.append(shape);
    return root;
  }
  root.append(renderStatus(doc, model.status));
  if (model.needs?.length) root.append(renderNeeds(doc, model, { narrow, open, answer, expanded, toggle }));
  else if (model.needsDone) root.append(renderNeedsDone(doc, model));
  if (model.tiles.length) {
    // Narrow: one list. Wide: a box each, as many side by side as design.css lets fit.
    if (narrow) {
      const list = el(doc, 'section', 'box rows wide');
      list.append(...model.tiles.map((tile) => renderRow(doc, tile, model, open)));
      root.append(list);
    } else root.append(...model.tiles.map((tile) => renderTile(doc, tile, model, open)));
  }
  root.append(renderTomorrow(doc, model, open));
  return root;
}

// Only what this tab needs besides design.css.
export const TODAY_STYLE = `
  /* The boxes stand in the columns of .content; its room at the sides and its
     scrolling are the page's. */
  .content.today { padding: 0; overflow: visible; }
  .cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .text > .cut, .detail { display: block; }
  .text { min-width: 0; }
  .muted { color: var(--secondary-text-color); }
  /* An expression that does not fit moves to the next line as a whole. */
  .quip { display: inline-block; }
  .quip .dot { margin-right: 4px; }
  .status .quip { font-size: 15px; }
  /* On a phone it has a line of its own, so nothing to set it apart from. */
  .narrow .status .quip { display: block; }
  .narrow .status .quip .dot { display: none; }
  .loading { min-height: 76px; border-radius: var(--box); }

  .tile { display: flex; flex-direction: column; }
  .who { display: flex; align-items: center; gap: 12px; }
  .people { display: inline-flex; flex: none; }
  .avatar { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px;
    border-radius: 50%; object-fit: cover; font-size: 13px; line-height: 1; --mdc-icon-size: 16px;
    border: 1.5px solid var(--calendar-color, transparent); background: var(--card-background-color, #fff);
    color: var(--primary-text-color); }
  .avatar + .avatar { margin-left: -6px; }
  .avatar[data-skipped] { opacity: 0.4; filter: grayscale(1); }
  .big .avatar { width: 36px; height: 36px; font-size: 15px; --mdc-icon-size: 20px; border-width: 2px; }

  /* The event on now: an outline while planned, filled once it runs. */
  .now { display: flex; flex-direction: column; justify-content: center; gap: var(--s1); min-height: 84px; padding: 10px 12px;
    border-radius: var(--part); border: 2px solid var(--tile-color, var(--accent)); --bar: var(--tile-color, var(--accent)); }
  .now.filled { background: var(--tile-color, var(--accent)); color: var(--tile-on, #fff); --bar: currentColor; }
  .now.provisional { border-style: dotted; }
  .provisional-tag { flex: none; }
  .now.filled .bar { background: color-mix(in srgb, currentColor 30%, transparent); }
  .now.idle { flex-direction: row; align-items: center; justify-content: flex-start; gap: var(--s2); border: 0;
    background: var(--soft); color: var(--secondary-text-color); }
  .line { display: flex; align-items: center; gap: var(--s2); min-width: 0; }
  .when, .pill, .time { font-variant-numeric: tabular-nums; }
  .next { display: flex; align-items: center; gap: var(--s2); min-height: var(--tap); margin-bottom: calc(-1 * var(--s2)); }
  .next > .muted { flex: none; }
  /* Never cut: a note wider than its box wraps. */
  .new-badge { display: inline-block; min-width: 0; box-sizing: border-box; padding: 2px 8px; border-radius: 12px;
    font-size: 12px; background: var(--soft); color: var(--secondary-text-color); overflow-wrap: anywhere; }
  .row-note { display: block; width: fit-content; margin-top: 2px; }
  .next-group { margin-bottom: calc(-1 * var(--s2)); min-width: 0; }
  .next-group .next { margin-bottom: 0; }
  .new-note { display: flex; flex-wrap: wrap; align-items: center; gap: 2px var(--s2); min-width: 0; padding-bottom: var(--s1, 4px); }
  .quip-new { min-width: 0; overflow-wrap: anywhere; }

  .pill { flex: none; padding: 4px 10px; border-radius: 99px; font-size: 13px; font-weight: 600; white-space: nowrap;
    background: var(--tile-color, var(--accent)); color: var(--tile-on, #fff); }
  .row > .small { flex: none; }
  .time { flex: none; min-width: 72px; }
  .needs-heading { display: flex; align-items: center; gap: var(--s2); min-width: 0; }
  .top > .needs-heading + .small { margin-left: var(--s2); }
  .title-line { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .when-line { overflow-wrap: anywhere; }
  /* The symbol stands at the left edge of the title line, so the time below it starts at the same place. */
  .title-line > .symbol { flex: none; width: 24px; justify-content: flex-start; }
  /* The picture column is as wide as its pictures; the title and the time start at one edge. */
  .need .open { text-align: start; }
  .need .open > .people { flex: none; }
  .need .open .text { align-items: stretch; flex: 1 1 auto; min-width: 0; }
  .tomorrow .time { min-width: calc(var(--time-ch, 5) * 1ch); }
  .needs .more { width: 100%; min-height: var(--tap); margin-top: var(--s2); }
  .needs-list { display: flex; flex-wrap: wrap; gap: var(--s2) var(--s3); }
  .need { flex: 1 1 340px; min-width: 0; display: flex; flex-direction: column; gap: var(--s2); }
  .need .line-up { display: flex; flex-direction: column; gap: var(--s2); min-width: 0; }
  .need.narrow .line-up { flex-direction: row; align-items: center; }
  .need .open { display: flex; align-items: center; gap: 12px; min-height: var(--tap); min-width: 0; flex: 1; }
  .need .open .text { display: flex; flex-direction: column; }
  .need .answers { display: flex; gap: var(--s2); flex-wrap: wrap; }
  .need .answers .button { min-height: var(--tap); border-radius: 99px; }
  .need.narrow .answers { flex: none; flex-wrap: nowrap; }
  .need.narrow .answers .button:not(.main) { color: var(--secondary-text-color); }
  .skipped { opacity: 0.5; }
  .skipped .text { text-decoration: line-through; }
`;

// --- The element -----------------------------------------------------------

const Base = globalThis.HTMLElement ?? class {};

export class CunningPlanToday extends Base {
  constructor() {
    super();
    this._hass = null;
    this._narrow = false;
    // The calendars of the page; null until the page knows them.
    this._calendars = null;
    this._events = null;
    this._errors = [];
    this._setup = { types: {}, calendars: {} };
    this._loadedKey = null;
    // Needs you: rows being answered, failed ones with their message, answered ones.
    this._busy = new Set();
    this._problems = {};
    this._answered = new Set();
    // A row answered since the tab was opened, and whether expressions are shown.
    this._answeredOne = false;
    this._quips = false;
    this._count = 0;
    // Needs you: all rows instead of the newest five; lasts until the page is left.
    this._expanded = false;
    // Set by the page: opens an event in Calendar, and follows the empty tab's button.
    this.onOpen = null;
    // Set by the page: told when the number of Needs you rows changes.
    this.onCount = null;
  }

  /** The number of events that need the user: the page shows it on its tab. */
  get needsCount() {
    return this._count;
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    this._watchConnection();
    if (shouldReload(previous, hass, this._shown())) this._load();
    else this._render();
  }

  get hass() {
    return this._hass;
  }

  /** Set by the page from the setting `no_humor`. */
  set quips(value) {
    if (Boolean(value) === this._quips) return;
    this._quips = Boolean(value);
    this._render();
  }

  get quips() {
    return this._quips;
  }

  /** The tab is left: "All answered" goes. */
  leave() {
    this._answeredOne = false;
    this._render();
  }

  set narrow(value) {
    if (Boolean(value) === this._narrow) return;
    this._narrow = Boolean(value);
    this._render();
  }

  get narrow() {
    return this._narrow;
  }

  /** The calendars of the page, in their order. */
  set calendars(value) {
    const list = [...(value ?? [])];
    if (this._calendars && list.join(',') === this._calendars.join(',')) return;
    this._calendars = list;
    this._load();
  }

  get calendars() {
    return this._calendars;
  }

  connectedCallback() {
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = DESIGN + TODAY_STYLE;
      this._content = document.createElement('div');
      this._root.append(style, this._content);
      this.classList?.toggle('page', true);
    }
    // Once a minute the times move on; at midnight today does, with new events.
    clearInterval(this._timer);
    this._timer = setInterval(() => this._tick(), MINUTE_MS);
    this._watchConnection();
    this._load();
  }

  disconnectedCallback() {
    clearTimeout(this._retry);
    clearInterval(this._timer);
    this._unwatchConnection();
    this._watch?.drop();
  }

  /** Subscriptions do not survive a lost connection; the load after it makes them again. */
  _watchConnection() {
    const connection = this._hass?.connection;
    if (!this.isConnected || connection === this._connection) return;
    this._unwatchConnection();
    if (!connection?.addEventListener) return;
    this._connection = connection;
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

  /** Subscribe to the shown foreign calendars for the loaded days (issue #126). */
  _syncWatch(entities, span) {
    this._watch ??= new CalendarWatch(() => this._load());
    if (!this.isConnected || !span) {
      this._watch.drop();
      return;
    }
    const watched = watchedCalendars(entities, this._hass, this._setup.calendars);
    this._watch.sync(this._hass?.connection, watchWanted(watched, [{ start: span.weekStart, end: span.end }]));
  }

  /**
   * Called when the tab is shown again: calendars switched on or off in
   * Calendar meanwhile are loaded, else the times move on.
   */
  refresh() {
    const { timeZone } = displayContext(this._hass);
    const key = `${this._shown().join(',')}|${dayKey(new Date(), timeZone)}`;
    if (key !== this._loadedKey) this._load();
    else this._render();
  }

  /** The calendars shown: those switched off on this device are left out. */
  _shown() {
    return shownCalendars(this._calendars ?? [], pageHiddenCalendars());
  }

  _tick() {
    if (!this._hass) return;
    const { timeZone } = displayContext(this._hass);
    if (this._span && dayKey(new Date(), timeZone) !== this._span.today) this._load();
    else this._render();
  }

  async _load() {
    const hass = this._hass;
    if (!hass?.callApi || this._calendars === null) {
      this._render();
      return;
    }
    const entities = this._shown();
    const seq = (this._seq = (this._seq ?? 0) + 1);
    const { timeZone } = displayContext(hass);
    const span = todaySpan(new Date(), timeZone);
    const key = `${entities.join(',')}|${span.today}`;
    // New calendars or a new day: nothing old stays on the tab.
    if (key !== this._loadedKey) this._events = null;
    this._render();
    if (!entities.length) {
      this._syncWatch([], null);
      return;
    }
    const query = `start=${encodeURIComponent(span.weekStart.toISOString())}&end=${encodeURIComponent(span.end.toISOString())}`;
    const [setup, results] = await Promise.all([
      hass.callWS?.({ type: `${DOMAIN}/config` }).then(
        (result) => result ?? this._setup,
        () => this._setup,
      ) ?? this._setup,
      Promise.all(
        entities.map((entity) =>
          hass.callApi('GET', `calendars/${entity}?${query}`).then(
            (events) => ({ entity, events }),
            () => ({ entity, error: true }),
          ),
        ),
      ),
    ]);
    if (seq !== this._seq) return;
    // While the integration reloads, the answer has neither types nor settings:
    // without the types, daily routine would be counted in Needs you.
    const loading = !setup.settings && !Object.keys(setup.types ?? {}).length;
    clearTimeout(this._retry);
    if (loading) this._retry = setTimeout(() => this._load(), RELOAD_RETRY_MS);
    if (!loading) this._setup = { types: setup.types ?? {}, calendars: setup.calendars ?? {}, foreign: setup.foreign ?? {} };
    this._span = span;
    this._loadedKey = key;
    this._errors = results.filter((result) => result.error).map((result) => result.entity);
    const events = results
      .flatMap((result) => (result.events ?? []).map((raw) => normalizeEvent(raw, result.entity, timeZone)))
      .filter(Boolean);
    events.forEach((event, index) => {
      event.index = index;
    });
    this._events = events;
    this._answered = new Set();
    this._syncWatch(entities, span);
    this._render();
  }

  /** A tap on "Took place" or "Skipped": the row goes once the server answered. */
  async _answer(row, action) {
    const hass = this._hass;
    if (!hass?.callWS || this._busy.has(row.key)) return;
    this._busy.add(row.key);
    delete this._problems[row.key];
    this._render();
    const failed = [];
    for (const call of needsCalls(row, action)) {
      try {
        await hass.callWS(serviceMessage(call.service, call.entity, call.data));
      } catch (error) {
        failed.push(error);
      }
    }
    this._busy.delete(row.key);
    if (failed.length) this._problems[row.key] = errorText(failed[0], displayContext(hass).lang);
    else {
      this._answered.add(row.key);
      this._answeredOne = true;
    }
    this._render();
    await this._load();
  }

  _render() {
    if (!this._content || !this._hass) return;
    this.classList?.toggle('dark', Boolean(this._hass.themes?.darkMode));
    this._content.className = this._narrow ? 'narrow' : '';
    const hidden = pageHiddenCalendars();
    const entities = shownCalendars(this._calendars ?? [], hidden);
    const model = todayModel({
      entities: this._calendars === null ? null : entities,
      events: this._events && hideCalendars(this._events, hidden),
      calendars: this._setup.calendars,
      foreign: this._setup.foreign,
      types: this._setup.types,
      hass: this._hass,
      now: new Date(),
      errors: this._errors.filter((entity) => entities.includes(entity)),
      answered: this._answered,
      busy: this._busy,
      problems: this._problems,
      quips: this._quips,
      answeredOne: this._answeredOne,
    });
    const count = model.needs?.length ?? 0;
    if (count !== this._count) {
      this._count = count;
      this.onCount?.(count);
    }
    const key = drawnKey(model, this._narrow) + (this._expanded ? '|all' : '');
    if (key === this._drawn) return;
    this._drawn = key;
    this._content.replaceChildren(
      renderToday(document, model, {
        narrow: this._narrow,
        open: (target) => this.onOpen?.(target),
        answer: (row, action) => this._answer(row, action),
        expanded: this._expanded,
        toggle: () => {
          this._expanded = !this._expanded;
          this._render();
        },
      }),
    );
  }
}

if (globalThis.customElements && !globalThis.customElements.get(TODAY_TAG)) {
  globalThis.customElements.define(TODAY_TAG, CunningPlanToday);
}
