// The tab Today of the calendar page (issue #112, ADR-0010 amendment): how the
// day stands, what is on now and next per person, and tomorrow. Plain ES
// module, no build step (ADR-0006); the page loads it only when the tab opens.
//
// The card's helpers (merging, looks, states, times) come from the card's own
// module, imported at the same address as the page loads it (`?v=`), so the
// browser runs the module it has instead of loading the card a second time.

const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const {
  addDays,
  calendarLooks,
  dayKey,
  displayContext,
  durationText,
  formatRange,
  hideCalendars,
  isFilled,
  membersOf,
  mergeEvents,
  normalizeEvent,
  pageHiddenCalendars,
  renderPeople,
  shouldReload,
  startOfDay,
  textColorOn,
  typeInfo,
} = lib;

export const TODAY_TAG = 'cunning-plan-today';
const DOMAIN = 'cunning_plan';
const MINUTE_MS = 60 * 1000;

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
    status_next: 'Next: {title} at {time}',
    status_now: 'Now: {title}',
    status_tomorrow_one: 'Tomorrow: 1 event',
    status_tomorrow_many: 'Tomorrow: {count} events',
    status_tomorrow_none: 'Tomorrow: nothing planned',
    problem_one: 'A calendar cannot be read',
    problem_many: '{count} calendars cannot be read',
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
    open_integration: 'Set up calendars',
    open_calendar: 'Open calendar',
    loading: 'Loading…',
  },
  de: {
    more_one: 'Heute noch 1 Termin',
    more_many: 'Heute noch {count} Termine',
    nothing_more: 'Heute nichts mehr',
    status_next: 'Als Nächstes: {title} um {time}',
    status_now: 'Jetzt: {title}',
    status_tomorrow_one: 'Morgen: 1 Termin',
    status_tomorrow_many: 'Morgen: {count} Termine',
    status_tomorrow_none: 'Morgen: nichts geplant',
    problem_one: 'Ein Kalender kann nicht gelesen werden',
    problem_many: '{count} Kalender können nicht gelesen werden',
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
    open_integration: 'Kalender einrichten',
    open_calendar: 'Kalender öffnen',
    loading: 'Wird geladen…',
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

/** Today and tomorrow, and the instants the events are asked for. */
export function todaySpan(now, timeZone) {
  const today = dayKey(now, timeZone);
  const tomorrow = addDays(today, 1);
  return {
    today,
    tomorrow,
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

// A timed event before an all-day one, a reported before an unreported one.
function nowBefore(a, b) {
  if (a.allDay !== b.allDay) return a.allDay ? 1 : -1;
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
    current.sort((a, b) => nowBefore(a.member, b.member));
    later.sort((a, b) => a.member.start - b.member.start || a.member.end - b.member.end);
    result.push({ ...tile, now: current[0] ?? null, next: later[0] ?? null });
  }
  return result;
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
  const base = {
    title: titleOf(block, types),
    icon: typeInfo(block, types).icon,
    filled: isFilled(member, now, def),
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

/** "Next 17:30" with icon and title, or null. */
export function nextView(next, ctx) {
  if (!next) return null;
  return {
    time: todayText(ctx.lang, 'next_at', { time: clockText(next.member.start, ctx) }),
    title: titleOf(next.block, ctx.types),
    icon: typeInfo(next.block, ctx.types).icon,
  };
}

/**
 * The status field: `kind` `ok` or `problem`, `title` (one sentence) and
 * `detail` (the short second line). Calendars that cannot be read come first;
 * otherwise the events still to come today, each block once.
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
  const later = blocks
    .filter((block) => active(block).some((member) => isLaterToday(member, now, span)))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (later.length) {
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
    };
  }
  const running = blocks
    .filter((block) => active(block).some((member) => !member.allDay && isNow(member, now, span.today)))
    .sort(nowBefore);
  let detail;
  if (running.length) {
    detail = withPeople(todayText(lang, 'status_now', { title: titleOf(running[0], types) }), running[0], looks, ctx);
  } else {
    const count = tomorrowBlocks(blocks, span).filter((block) => active(block).length).length;
    if (!count) detail = todayText(lang, 'status_tomorrow_none');
    else if (count === 1) detail = todayText(lang, 'status_tomorrow_one');
    else detail = todayText(lang, 'status_tomorrow_many', { count });
  }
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
    };
  });
}

/** What an empty tab offers: administrators set up calendars, others open the calendar. */
export function emptyModel(hass) {
  const lang = displayContext(hass).lang;
  const admin = Boolean(hass?.user?.is_admin);
  return {
    text: todayText(lang, 'empty'),
    button: todayText(lang, admin ? 'open_integration' : 'open_calendar'),
    action: admin ? 'integration' : 'calendar',
  };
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
export function todayModel({ entities, events, calendars = {}, types = {}, hass, now, errors = [] }) {
  const display = displayContext(hass);
  const span = todaySpan(now, display.timeZone);
  const ctx = { ...display, now, types, span, today: span.today };
  // Until the page knows its calendars, the tab is loading, not empty.
  if (!entities) return { loading: true, ctx };
  if (!entities.length) return { empty: emptyModel(hass), ctx };
  const looks = calendarLooks(
    entities.map((entity) => ({ entity })),
    calendars,
    hass,
  );
  if (!events) return { loading: true, ctx, looks };
  const blocks = mergeEvents(events, looks);
  const tiles = personTiles(blocks, looks, now, span).map((tile) => ({
    ...tile,
    nowView: tile.now ? nowView(tile.now, ctx) : null,
    nextView: nextView(tile.next, ctx),
  }));
  return {
    ctx,
    looks,
    status: statusModel(blocks, looks, ctx, errors),
    tiles,
    tomorrow: { day: tomorrowDayText(span.tomorrow, ctx), rows: tomorrowRows(blocks, looks, ctx) },
  };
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

function icon(doc, name, className = 'icon') {
  const node = el(doc, 'ha-icon', className);
  node.setAttribute('icon', name);
  return node;
}

function tapTarget(doc, tag, className, target, open) {
  const node = el(doc, tag, className);
  if (tag === 'button') node.type = 'button';
  node.addEventListener('click', () => open?.(target));
  return node;
}

function renderStatus(doc, status) {
  const box = el(doc, 'div', `status ${status.kind}`);
  box.setAttribute('role', 'status');
  const circle = el(doc, 'span', 'status-symbol');
  circle.append(icon(doc, status.kind === 'problem' ? 'mdi:close' : 'mdi:check'));
  const words = el(doc, 'div', 'status-words');
  words.append(el(doc, 'div', 'status-title', status.title));
  if (status.detail) words.append(el(doc, 'div', 'status-detail', status.detail));
  box.append(circle, words);
  return box;
}

function picture(doc, tile) {
  const node = renderPeople(doc, [tile]);
  node.className = 'people tile-picture';
  return node;
}

function setColor(node, color) {
  if (!color) return;
  node.style?.setProperty?.('--tile-color', color);
  node.style?.setProperty?.('--tile-on', textColorOn(color) || '#ffffff');
}

function renderTile(doc, tile, model, open) {
  const box = el(doc, 'div', 'tile');
  setColor(box, tile.color);
  const head = el(doc, 'div', 'tile-head');
  head.append(picture(doc, tile), el(doc, 'span', 'tile-name', tile.name));
  box.append(head);
  const day = model.ctx.today;
  if (tile.nowView) {
    const view = tile.nowView;
    const block = tapTarget(doc, 'button', view.filled ? 'now filled' : 'now', openTarget(tile.now.member, day), open);
    const line = el(doc, 'span', 'now-title');
    line.append(icon(doc, view.icon), el(doc, 'span', 'title', view.title));
    block.append(line, el(doc, 'span', 'now-time', view.time));
    if (view.progress != null) {
      const bar = el(doc, 'span', 'now-bar');
      const passed = el(doc, 'span', 'now-passed');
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
  box.append(renderNext(doc, tile, model, open, 'tile-next'));
  return box;
}

function renderNext(doc, tile, model, open, className) {
  if (!tile.nextView) return el(doc, 'div', `${className} none`, todayText(model.ctx.lang, 'nothing_else'));
  const line = tapTarget(doc, 'button', className, openTarget(tile.next.member, model.ctx.today), open);
  line.append(
    el(doc, 'span', 'next-time', tile.nextView.time),
    icon(doc, tile.nextView.icon),
    el(doc, 'span', 'title', tile.nextView.title),
  );
  return line;
}

function renderRow(doc, tile, model, open) {
  const view = tile.nowView;
  // The row opens the event on now, else the next one.
  const member = tile.now?.member ?? tile.next?.member;
  const target = member ? openTarget(member, model.ctx.today) : null;
  const row = target ? tapTarget(doc, 'button', 'row', target, open) : el(doc, 'div', 'row');
  setColor(row, tile.color);
  const words = el(doc, 'span', 'row-words');
  words.append(el(doc, 'span', view ? 'row-title' : 'row-title muted', view ? view.title : todayText(model.ctx.lang, 'nothing_on')));
  const next = tile.nextView
    ? `${tile.nextView.time} ${tile.nextView.title}`
    : todayText(model.ctx.lang, 'nothing_else');
  words.append(el(doc, 'span', 'row-next', next));
  row.append(picture(doc, tile), words);
  if (view?.left) row.append(el(doc, 'span', 'pill', view.left));
  else if (view?.until) row.append(el(doc, 'span', 'until', view.until));
  return row;
}

function renderTomorrow(doc, model, open) {
  const box = el(doc, 'section', 'box tomorrow');
  const head = el(doc, 'div', 'box-head');
  head.append(el(doc, 'h2', null, todayText(model.ctx.lang, 'tomorrow')), el(doc, 'span', 'box-day', model.tomorrow.day));
  box.append(head);
  if (!model.tomorrow.rows.length) {
    box.append(el(doc, 'div', 'none', todayText(model.ctx.lang, 'nothing_planned')));
    return box;
  }
  for (const row of model.tomorrow.rows) {
    const line = tapTarget(doc, 'button', row.skipped ? 'tomorrow-row skipped' : 'tomorrow-row', openTarget(row.block, model.ctx.span.tomorrow), open);
    line.append(
      el(doc, 'span', 'tomorrow-time', row.time),
      icon(doc, row.icon),
      el(doc, 'span', 'title', row.title),
      renderPeople(doc, row.people),
    );
    box.append(line);
  }
  return box;
}

/**
 * The tab as nodes. `open(target)` opens an event in Calendar, `empty(action)`
 * follows the button of an empty tab. Every text is set with textContent.
 */
export function renderToday(doc, model, { narrow = false, iconUrl = null, open = null, empty = null } = {}) {
  const root = el(doc, 'div', narrow ? 'today narrow' : 'today');
  if (model.empty) {
    const box = el(doc, 'div', 'empty');
    if (iconUrl) {
      const logo = el(doc, 'img', 'empty-logo');
      logo.setAttribute('src', iconUrl);
      logo.setAttribute('alt', '');
      box.append(logo);
    }
    const button = el(doc, 'button', 'empty-button', model.empty.button);
    button.type = 'button';
    button.addEventListener('click', () => empty?.(model.empty.action));
    box.append(el(doc, 'p', null, model.empty.text), button);
    root.append(box);
    return root;
  }
  if (model.loading) {
    root.append(el(doc, 'div', 'loading', todayText(model.ctx.lang, 'loading')));
    return root;
  }
  root.append(renderStatus(doc, model.status));
  if (model.tiles.length) {
    const people = el(doc, 'section', narrow ? 'box rows' : 'tiles');
    for (const tile of model.tiles) {
      people.append(narrow ? renderRow(doc, tile, model, open) : renderTile(doc, tile, model, open));
    }
    root.append(people);
  }
  root.append(renderTomorrow(doc, model, open));
  return root;
}

export const TODAY_STYLE = `
  :host { display: block; --today-radius: var(--ha-card-border-radius, 12px); }
  :host(.look-bubble) { --today-radius: 24px; }
  [hidden] { display: none !important; }
  .today { display: flex; flex-direction: column; gap: 16px; padding: 16px 0; }
  .today.narrow { gap: 12px; padding: 12px; }
  button { font: inherit; color: inherit; text-align: start; border: none; background: none; padding: 0;
    cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .icon { --mdc-icon-size: 18px; flex: none; }
  .status { display: flex; align-items: center; gap: 16px; padding: 16px 20px; border-radius: var(--today-radius);
    background: color-mix(in srgb, #84d1fd 27%, transparent); }
  .status.problem { background: color-mix(in srgb, #db4437 17%, transparent); }
  .status-symbol { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;
    border-radius: 50%; background: var(--primary-color); color: #fff; }
  .status.problem .status-symbol { background: #db4437; }
  .status-symbol .icon { --mdc-icon-size: 26px; }
  .status-title { font-size: 18px; font-weight: 600; line-height: 24px; }
  .status-detail { font-size: 15px; line-height: 20px; }
  .box, .tile { box-sizing: border-box; border: 1px solid var(--divider-color); border-radius: var(--today-radius);
    background: var(--card-background-color, var(--primary-background-color)); }
  :host(.look-bubble) .box, :host(.look-bubble) .tile { border: none; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
  .tile { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; min-width: 0; }
  .tile-head { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 500; }
  .tile-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .people { display: inline-flex; flex: none; }
  .avatar { width: 24px; height: 24px; border-radius: 50%; flex: none; object-fit: cover; display: inline-flex;
    align-items: center; justify-content: center; box-sizing: border-box; font-size: 12px; line-height: 1;
    --mdc-icon-size: 16px; border: 1.5px solid var(--calendar-color, transparent);
    background: var(--card-background-color, #fff); color: var(--primary-text-color); }
  .avatar + .avatar { margin-left: -6px; }
  .avatar[data-skipped] { opacity: 0.4; filter: grayscale(1); }
  .tile-picture .avatar { width: 44px; height: 44px; font-size: 18px; --mdc-icon-size: 26px; border-width: 2px; }
  .now { display: flex; flex-direction: column; gap: 4px; min-height: 80px; box-sizing: border-box; padding: 10px 14px;
    border-radius: calc(var(--today-radius) * 0.75); border: 2px solid var(--tile-color, var(--primary-color)); }
  .now.filled { background: var(--tile-color, var(--primary-color)); color: var(--tile-on, #fff); }
  .now.idle { flex-direction: row; align-items: center; gap: 10px; border: none; color: var(--secondary-text-color);
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.12)); }
  .now-title { display: flex; align-items: center; gap: 6px; font-weight: 600; min-width: 0; }
  .now-time { font-size: 14px; }
  .now-bar { display: block; height: 4px; margin-top: 6px; border-radius: 2px; overflow: hidden;
    background: color-mix(in srgb, currentColor 30%, transparent); }
  .now-passed { display: block; height: 100%; background: currentColor; }
  .tile-next, .row-next { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .tile-next .title { font-weight: 500; }
  .next-time, .none, .box-day, .tomorrow-time { color: var(--secondary-text-color); }
  .rows { display: flex; flex-direction: column; overflow: hidden; }
  .row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 8px 16px;
    box-sizing: border-box; }
  .row + .row { border-top: 1px solid var(--divider-color); }
  .row-words { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
  .row-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row-title.muted { font-weight: 400; color: var(--secondary-text-color); }
  .row-next { display: block; font-size: 14px; color: var(--secondary-text-color); overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; }
  .pill { flex: none; padding: 4px 10px; border-radius: 9999px; font-size: 14px; font-weight: 600;
    background: var(--tile-color, var(--primary-color)); color: var(--tile-on, #fff); white-space: nowrap; }
  .until { flex: none; font-size: 14px; color: var(--secondary-text-color); white-space: nowrap; }
  .tomorrow { display: flex; flex-direction: column; padding: 12px 18px; }
  .box-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-bottom: 8px; }
  .box-head h2 { margin: 0; font-size: 18px; font-weight: 500; }
  .tomorrow-row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; }
  .tomorrow-time { flex: none; width: 64px; font-variant-numeric: tabular-nums; }
  .tomorrow-row .title { flex: 1 1 auto; }
  .tomorrow-row.skipped { opacity: 0.5; }
  .tomorrow-row.skipped .title { text-decoration: line-through; }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 48px 16px; text-align: center; }
  .empty-logo { width: 64px; height: 64px; }
  .empty p { margin: 0; font-size: 16px; }
  .empty-button { min-height: 44px; padding: 0 24px; border-radius: 9999px; background: var(--primary-color);
    color: #fff; font-weight: 600; }
  .loading { padding: 24px 0; color: var(--secondary-text-color); }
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
    this.look = 'home-assistant';
    // Set by the page: opens an event in Calendar, and follows the empty tab's button.
    this.onOpen = null;
    this.onEmpty = null;
    this.iconUrl = null;
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    if (shouldReload(previous, hass, this._shown())) this._load();
    else this._render();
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
      style.textContent = TODAY_STYLE;
      this._content = document.createElement('div');
      this._root.append(style, this._content);
    }
    // Once a minute the times move on; at midnight today does, with new events.
    clearInterval(this._timer);
    this._timer = setInterval(() => this._tick(), MINUTE_MS);
    this._load();
  }

  disconnectedCallback() {
    clearInterval(this._timer);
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
    if (!entities.length) return;
    const query = `start=${encodeURIComponent(span.start.toISOString())}&end=${encodeURIComponent(span.end.toISOString())}`;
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
    this._setup = { types: setup.types ?? {}, calendars: setup.calendars ?? {} };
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
    this._render();
  }

  _render() {
    if (!this._content || !this._hass) return;
    this.classList?.toggle('look-bubble', this.look === 'bubble');
    const hidden = pageHiddenCalendars();
    const entities = shownCalendars(this._calendars ?? [], hidden);
    const model = todayModel({
      entities: this._calendars === null ? null : entities,
      events: this._events && hideCalendars(this._events, hidden),
      calendars: this._setup.calendars,
      types: this._setup.types,
      hass: this._hass,
      now: new Date(),
      errors: this._errors.filter((entity) => entities.includes(entity)),
    });
    this._content.replaceChildren(
      renderToday(document, model, {
        narrow: this._narrow,
        iconUrl: this.iconUrl,
        open: (target) => this.onOpen?.(target),
        empty: (action) => this.onEmpty?.(action),
      }),
    );
  }
}

if (globalThis.customElements && !globalThis.customElements.get(TODAY_TAG)) {
  globalThis.customElements.define(TODAY_TAG, CunningPlanToday);
}
