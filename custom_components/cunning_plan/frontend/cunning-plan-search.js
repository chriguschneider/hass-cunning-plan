// The search of the calendar page (issue #225, ADR-0010 amendment): every
// event of the page's calendars from one year back to one year ahead. Plain ES
// module, no build step (ADR-0006); the card loads it only when the search
// opens. Matching, grouping and the view are here; the card keeps the state.

// The card's helpers come from the card's own module, at the same address as
// the page loads it (`?v=`), so the browser runs the module it has.
const lib = await import(besideUrl(import.meta.url, 'cunning-plan-card.js'));
const { addDays, addMonths, eventLabel, eventView, fieldEntries, mergeEvents, normalizeEvent, renderEvent, startOfDay, typeInfo } = lib;

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

/** Fewer characters than this only give the hint. */
export const SEARCH_MIN_CHARS = 2;
/** Rows per group before "Show all (n)". */
export const SEARCH_ROWS = 50;
/** How far back and ahead of today the search reads, in months. */
export const SEARCH_MONTHS = 12;

export const SEARCH_TEXTS = {
  en: {
    search: 'Search',
    placeholder: 'Search events',
    back: 'Back',
    hint: 'Type at least 2 characters.',
    none: 'No events found from one year ago to one year ahead.',
    past: 'Past',
    show_all: 'Show all ({count})',
    repeats: 'repeats',
    no_answer: '{name} does not answer.',
    loading: 'Loading…',
  },
  de: {
    search: 'Suchen',
    placeholder: 'Termine suchen',
    back: 'Zurück',
    hint: 'Gib mindestens 2 Zeichen ein.',
    none: 'Keine Termine gefunden, von vor einem Jahr bis in einem Jahr.',
    past: 'Vorbei',
    show_all: 'Alle anzeigen ({count})',
    repeats: 'wiederholt sich',
    no_answer: '{name} antwortet nicht.',
    loading: 'Lädt…',
  },
};

export function searchText(lang, key, vars = {}) {
  const text = SEARCH_TEXTS[lang]?.[key] ?? SEARCH_TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/**
 * Text as compared: lower case, `ß` as `ss`, accents and umlauts taken off
 * ("Zürich" → "zurich").
 */
export function foldText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** The folded words of a query, or null when it has fewer than 2 characters. */
export function searchWords(query) {
  const text = String(query ?? '').trim();
  if ([...text].length < SEARCH_MIN_CHARS) return null;
  return foldText(text).split(/\s+/).filter(Boolean);
}

/** The days and instants the search reads: a year back to a year ahead of `today`. */
export function searchRange(today, timeZone) {
  const firstDay = addMonths(today, -SEARCH_MONTHS);
  const lastDay = addMonths(today, SEARCH_MONTHS);
  return { firstDay, lastDay, start: startOfDay(firstDay, timeZone), end: startOfDay(addDays(lastDay, 1), timeZone) };
}

/**
 * The events of `entities` in `range`: one GET /api/calendars per calendar,
 * which checks the rights itself (ADR-0009). A calendar that does not answer
 * is in `failed`; the others are there.
 */
export async function loadSearch(hass, entities, range, timeZone) {
  const query = `start=${encodeURIComponent(range.start.toISOString())}&end=${encodeURIComponent(range.end.toISOString())}`;
  const answers = await Promise.all(
    entities.map((entity) =>
      hass.callApi('GET', `calendars/${entity}?${query}`).then(
        (events) => ({ entity, events: Array.isArray(events) ? events : [] }),
        () => ({ entity, error: true }),
      ),
    ),
  );
  const events = answers
    .flatMap((answer) => (answer.events ?? []).map((raw) => normalizeEvent(raw, answer.entity, timeZone)))
    .filter(Boolean);
  // mergeEvents keeps the order of the calendars by `index`.
  events.forEach((event, index) => {
    event.index = index;
  });
  return { events, failed: answers.filter((answer) => answer.error).map((answer) => answer.entity) };
}

/**
 * Everything of one event that is searched: title, place, description, the
 * values of the fields (a person or area by its shown name), the name of the
 * type and the name of the calendar or person.
 */
export function searchParts(event, ctx) {
  const type = typeInfo(event, ctx.types);
  return [
    event.summary,
    event.location,
    event.description,
    ...fieldEntries(event, type.def, ctx.hass).map((entry) => entry.value),
    type.name,
    ctx.looks?.[event.entity]?.name,
    ctx.calendars?.[event.entity]?.name,
    ctx.hass?.states?.[event.entity]?.attributes?.friendly_name,
  ].filter((part) => typeof part === 'string' && part);
}

/**
 * The events as the search compares them: the same event of several
 * calendars once (mergeEvents), each with the folded text of all its members.
 */
export function prepareSearch(events, ctx) {
  return mergeEvents(events, ctx.looks ?? {}).map((block) => ({
    block,
    text: (block.members ?? [block]).flatMap((member) => searchParts(member, ctx).map(foldText)).join('\n'),
  }));
}

/** Whether every word occurs somewhere in the prepared text. */
export function matchesWords(text, words) {
  return words.every((word) => text.includes(word));
}

const isSeries = (event) => event.recurrenceId != null || Boolean(event.rrule);

/**
 * What the search shows for `words`: `upcoming` (running or to come, by start)
 * and `past` (newest first), each an item `{ event, repeats }`. A series of
 * one calendar appears once: its next matching occurrence, else its last.
 */
export function searchResults(prepared, words, now) {
  const groups = new Map();
  prepared.forEach(({ block, text }, i) => {
    if (!matchesWords(text, words)) return;
    const series = isSeries(block) && block.uid;
    const key = series ? `series|${block.entity}|${block.uid}` : `one|${i}`;
    if (!groups.has(key)) groups.set(key, { repeats: Boolean(series), events: [] });
    groups.get(key).events.push(block);
  });
  const upcoming = [];
  const past = [];
  for (const { repeats, events } of groups.values()) {
    const coming = events.filter((event) => event.end > now);
    if (coming.length) {
      upcoming.push({ event: coming.reduce((a, b) => (b.start < a.start ? b : a)), repeats });
    } else {
      past.push({ event: events.reduce((a, b) => (b.start > a.start ? b : a)), repeats });
    }
  }
  const title = (item) => item.event.summary ?? '';
  upcoming.sort((a, b) => a.event.start - b.event.start || title(a).localeCompare(title(b)));
  past.sort((a, b) => b.event.start - a.event.start || title(a).localeCompare(title(b)));
  return { upcoming, past };
}

/**
 * What the view shows. `search`: `{ text, events, failed, loading, prepared,
 * showAll }` as the card keeps it. `state` is `short` (under 2 characters),
 * `loading`, `empty` or `results`; `failed` are the names of calendars that
 * did not answer; `items` are the rows in their order, which the rows' index
 * points to.
 */
export function searchModel(search, ctx) {
  const failed = (search.failed ?? []).map((entity) => ctx.looks?.[entity]?.name || entity);
  const words = searchWords(search.text);
  const model = { state: 'short', failed, upcoming: null, past: null, items: [] };
  if (!words) return model;
  // Loading again (Back after a change) keeps the results until the new ones are there.
  if (!search.events || !search.prepared) return { ...model, state: 'loading' };
  const results = searchResults(search.prepared, words, ctx.now);
  if (!results.upcoming.length && !results.past.length) return { ...model, state: 'empty' };
  const group = (name) => {
    const all = results[name];
    const rows = search.showAll?.[name] ? all : all.slice(0, SEARCH_ROWS);
    return { name, rows, total: all.length, more: all.length > rows.length };
  };
  const upcoming = group('upcoming');
  const past = group('past');
  return { ...model, state: 'results', upcoming, past, items: [...upcoming.rows, ...past.rows] };
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function findByClass(node, name) {
  for (const child of node?.children ?? []) {
    if (String(child.className ?? '').split(' ').includes(name)) return child;
    const found = findByClass(child, name);
    if (found) return found;
  }
  return null;
}

/** The date of a row: "Mon 4 Jan 2027", in the user's language. */
export function resultDate(day, ctx) {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(ctx.locale, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/** One row, as in the list view, with its date and, for a series, "repeats". */
export function renderResult(doc, item, index, ctx) {
  const view = eventView(item.event, ctx);
  view.time = `${resultDate(item.event.startDay, ctx)} · ${view.time}`;
  view.openable = true;
  view.index = index;
  const row = renderEvent(doc, view);
  if (item.repeats) {
    const repeats = el(doc, 'span', 'repeats', searchText(ctx.lang, 'repeats'));
    const time = findByClass(row, 'time');
    if (time) {
      // The dot stays with the time before it: a narrow line breaks only
      // after it, never with the dot first on the new line (#237).
      time.className = 'time with-repeats';
      time.replaceChildren(el(doc, 'span', 'time-text', `${view.time}\u00a0·`), el(doc, 'span', 'gap', ' '), repeats);
    } else {
      findByClass(row, 'sub')?.appendChild(repeats);
    }
    row.setAttribute('aria-label', `${eventLabel(view)} · ${searchText(ctx.lang, 'repeats')}`);
  }
  return row;
}

/** The nodes below the search field for `model` (searchModel). */
export function renderSearchResults(doc, model, ctx) {
  const lang = ctx.lang;
  const nodes = model.failed.map((name) => {
    const line = el(doc, 'div', 'error search-failed', searchText(lang, 'no_answer', { name }));
    line.setAttribute('role', 'status');
    return line;
  });
  if (model.state === 'short') nodes.push(el(doc, 'div', 'message search-note', searchText(lang, 'hint')));
  if (model.state === 'loading') nodes.push(el(doc, 'div', 'message search-note', searchText(lang, 'loading')));
  if (model.state === 'empty') nodes.push(el(doc, 'div', 'message search-note', searchText(lang, 'none')));
  if (model.state !== 'results') return nodes;
  let index = 0;
  const section = (group, heading) => {
    if (!group.rows.length) return;
    const box = el(doc, 'section', `day search-group search-${group.name}`);
    if (heading) box.appendChild(el(doc, 'div', 'day-title', heading));
    for (const item of group.rows) box.appendChild(renderResult(doc, item, index++, ctx));
    if (group.more) {
      const more = el(doc, 'button', 'search-more', searchText(lang, 'show_all', { count: group.total }));
      more.setAttribute('type', 'button');
      more.setAttribute('data-more', group.name);
      box.appendChild(more);
    }
    nodes.push(box);
  };
  section(model.upcoming, null);
  section(model.past, searchText(lang, 'past'));
  return nodes;
}

/**
 * The frame of the search: the way back, the field and the box of results.
 * Built once, so the field keeps its focus and caret while results change.
 */
export function createSearchView(doc) {
  const root = el(doc, 'div', 'search');
  root.setAttribute('role', 'search');
  const head = el(doc, 'div', 'search-head');
  const back = el(doc, 'button', 'search-back');
  back.setAttribute('type', 'button');
  back.setAttribute('data-act', 'search-back');
  const arrow = el(doc, 'ha-icon');
  arrow.setAttribute('icon', 'mdi:arrow-left');
  back.appendChild(arrow);
  const input = el(doc, 'input', 'search-input');
  input.setAttribute('type', 'search');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('enterkeyhint', 'search');
  head.appendChild(back);
  head.appendChild(input);
  const results = el(doc, 'div', 'search-results');
  results.setAttribute('aria-live', 'polite');
  root.appendChild(head);
  root.appendChild(results);
  return { root, back, input, results };
}

/** The words of the frame in the user's language. */
export function labelSearchView(view, lang) {
  view.back.setAttribute('aria-label', searchText(lang, 'back'));
  view.back.setAttribute('title', searchText(lang, 'back'));
  view.input.setAttribute('aria-label', searchText(lang, 'search'));
  view.input.setAttribute('placeholder', searchText(lang, 'placeholder'));
}

export const SEARCH_STYLES = `
  .search { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
  .search-head { display: flex; align-items: center; gap: 8px; padding: 4px 0 8px; min-width: 0; }
  .search-back { flex: none; width: 44px; height: 44px; padding: 0; border: none; border-radius: 22px;
    background: none; color: var(--primary-text-color); cursor: pointer; display: inline-flex;
    align-items: center; justify-content: center; --mdc-icon-size: 24px; }
  .search-input { flex: 1 1 auto; min-width: 0; height: 44px; box-sizing: border-box; padding: 0 12px;
    font: inherit; color: var(--primary-text-color); background: var(--card-background-color, transparent);
    border: 1px solid var(--divider-color); border-radius: 22px; }
  .search-back:focus-visible, .search-input:focus-visible, .search-more:focus-visible {
    outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .search-input:focus-visible { border-color: transparent; }
  .search-results { flex: 1 1 auto; min-height: 0; overflow-x: hidden; overflow-y: auto;
    container-type: inline-size; padding-bottom: var(--cunning-plan-fab-space, 0px); }
  .search-more { display: block; min-height: 44px; margin: 4px 0; padding: 0 12px; border: none; background: none;
    font: inherit; font-weight: 500; color: var(--primary-color); cursor: pointer; }
  .sub > .time.with-repeats { flex: 0 1 auto; min-width: 0; white-space: normal; }
  .time-text, .repeats { white-space: nowrap; }
`;
