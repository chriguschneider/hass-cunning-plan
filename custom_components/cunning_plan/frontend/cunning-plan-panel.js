// The calendar page in the sidebar (issues #110, #111, ADR-0010). Plain ES
// module, no build step (ADR-0006). Home Assistant loads it only when the
// page is opened; it shows a head, the tabs and one cunning-plan-card in page
// mode. Its frame follows the design shared by the owner's extensions
// (repo-standard docs/design.md, ADR-0010 amendment).

const DOMAIN = 'cunning_plan';
const CARD_TAG = 'cunning-plan-card';
export const PANEL_TAG = 'cunning-plan-panel';
const CARD_FILENAME = 'cunning-plan-card.js';
const ICON_FILENAME = 'cunning-plan-icon.svg';
const TODAY_TAG = 'cunning-plan-today';
const TODAY_FILENAME = 'cunning-plan-today.js';
// Where an administrator sets up calendars (the empty Today tab).
const INTEGRATION_PATH = `/config/integrations/integration/${DOMAIN}`;
// The head keeps this name, whatever the sidebar calls the page.
export const PAGE_TITLE = 'Cunning Plan';
// Sent by a card on a page when `covering` or `canAdd` changed.
export const CARD_CHANGED_EVENT = 'cunning-plan-page-changed';

const TEXTS = {
  en: {
    calendar: 'Calendar',
    today: 'Today',
    setup: 'Setup',
    new_event: 'New event',
    tabs: 'Pages',
  },
  de: {
    calendar: 'Kalender',
    today: 'Heute',
    setup: 'Einrichten',
    new_event: 'Neuer Termin',
    tabs: 'Seiten',
  },
};

/** German or English, from the user's Home Assistant language. */
export function panelLanguage(hass) {
  const lang = hass?.locale?.language || hass?.language || 'en';
  return String(lang).toLowerCase().startsWith('de') ? 'de' : 'en';
}

export function panelText(lang, key) {
  return TEXTS[lang]?.[key] ?? TEXTS.en[key] ?? key;
}

/** The symbol of each tab; the next issues add their tab with it (#105). */
export const TAB_ICONS = {
  calendar: 'mdi:calendar-month',
  today: 'mdi:calendar-check',
  setup: 'mdi:cog',
};

/**
 * The tabs of the page. Each has a `key` (its address and the key of its
 * name), an `icon` and `build(panel)`, which returns its content once. `add`
 * offers "New event" on it, `full` lets its content use the whole width and
 * `badge(panel)` gives a number to show on it.
 */
export const PAGE_TABS = [
  {
    key: 'calendar',
    icon: TAB_ICONS.calendar,
    add: true,
    full: true,
    build: (panel) => panel._buildCalendar(),
  },
  {
    key: 'today',
    icon: TAB_ICONS.today,
    add: true,
    build: (panel) => panel._buildToday(),
  },
];

// How wide head and content of a tab are on a wide screen (repo-standard
// design.css `.frame`, issue #112): Calendar uses the whole width, every
// other tab stands in the middle.
export const FRAME_WIDTH = '1240px';

/** `--page-width` for the tab `active`: `100%` for a `full` tab, else FRAME_WIDTH. */
export function pageWidth(tabs, active) {
  return tabs?.find((tab) => tab.key === active)?.full ? '100%' : FRAME_WIDTH;
}

/** The tabs in their order: as given, but Setup always last. */
export function orderTabs(tabs) {
  const list = [...(tabs ?? [])];
  return [...list.filter((tab) => tab.key !== 'setup'), ...list.filter((tab) => tab.key === 'setup')];
}

/** The key of the tab `route` points to; an unknown one is the first tab. */
export function tabFromRoute(route, tabs) {
  const first = tabs[0]?.key ?? null;
  const segment = String(route?.path ?? '')
    .split('/')
    .find((part) => part);
  return tabs.some((tab) => tab.key === segment) ? segment : first;
}

/** The address of tab `key`: `/cunning_plan/today`. */
export function tabPath(prefix, key) {
  return `${prefix || `/${DOMAIN}`}/${key}`;
}

/** What the tab's label says: its name, and its number when it has one. */
export function tabLabel(name, count) {
  return badgeCount(count) ? `${name}, ${badgeCount(count)}` : name;
}

/** The number on a tab: a whole number above zero, else none (0). */
export function badgeCount(count) {
  const value = Math.floor(Number(count));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Where the parts of the frame are: `menu` (Home Assistant's menu button),
 * `headTabs` (the tabs in the head), `bar` (the tabs at the bottom),
 * `mainButton` ("New event" in the head) and `fab` (the floating button).
 * One tab gets no tab bar at all.
 */
export function frameLayout({ narrow, tabs, active, canAdd, covering = false }) {
  const several = (tabs?.length ?? 0) > 1;
  const tab = tabs?.find((item) => item.key === active);
  const add = Boolean(canAdd) && Boolean(tab?.add);
  return {
    menu: Boolean(narrow),
    headTabs: !narrow && several,
    bar: Boolean(narrow) && several,
    mainButton: !narrow && add,
    fab: Boolean(narrow) && add && !covering,
  };
}

/**
 * The tab a key moves to in the tablist, or null for any other key: arrows
 * go to the neighbour and wrap around, Home and End to the first and last.
 */
export function tabKeyTarget(key, index, count) {
  if (count < 1) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** Whether Home Assistant shows its dark theme. */
export function isDark(hass) {
  return Boolean(hass?.themes?.darkMode);
}

/**
 * The card's address beside this module, with the same query (`?v=`). Every
 * dashboard loads the card from exactly this URL, so the browser runs the
 * module it has instead of loading the card a second time.
 */
export function cardUrl(moduleUrl) {
  return besideUrl(moduleUrl, CARD_FILENAME);
}

/** The module of the tab Today beside this one, with the same query (`?v=`). */
export function todayUrl(moduleUrl) {
  return besideUrl(moduleUrl, TODAY_FILENAME);
}

/** The color icon of the head, beside this module (a copy of docs/images/icon.svg). */
export function iconUrl(moduleUrl) {
  return besideUrl(moduleUrl, ICON_FILENAME);
}

function besideUrl(moduleUrl, filename) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${filename}`, own);
  url.search = own.search;
  return url.href;
}

/**
 * Go to `path` as Home Assistant's own links do: a new history entry, then
 * `location-changed`, on which the app sets `route` of this page again
 * (frontend src/common/navigate.ts; docs/upstream.md).
 */
export function navigateTo(path, { replace = false } = {}) {
  const history = globalThis.history;
  if (!history) return;
  if (replace) history.replaceState(history.state ?? null, '', path);
  else history.pushState(null, '', path);
  globalThis.dispatchEvent?.(new CustomEvent('location-changed', { detail: { replace } }));
}

/** The ids of every calendar entity in `hass.states`, as one comparable key. */
export function calendarIdsKey(hass) {
  return Object.keys(hass?.states ?? {})
    .filter((id) => id.startsWith('calendar.'))
    .sort()
    .join(',');
}

/** Whether calendar `id` is there and can be read. */
export function isAvailable(hass, id) {
  const state = hass?.states?.[id];
  return Boolean(state) && state.state !== 'unavailable';
}

/**
 * The calendars of the page: those of cunning_plan/config (`own`) first, then
 * every other calendar entity, each group by name. A calendar hidden in the
 * entity registry is left out, and so is another calendar that is not
 * available, as in Home Assistant's own calendar; `keep` are those that stay
 * nevertheless. `names` are the last known names: an unavailable entity can
 * lose its own, and the order must not change by that.
 */
export function pageCalendars(hass, own = {}, { keep = new Set(), names = new Map() } = {}) {
  const states = hass?.states ?? {};
  const registry = hass?.entities ?? {};
  const lang = hass?.locale?.language ?? hass?.language;
  const name = (id) => {
    const value =
      (isAvailable(hass, id) ? null : names.get(id)) ?? states[id]?.attributes?.friendly_name ?? own[id]?.name;
    return typeof value === 'string' && value ? value : id;
  };
  const byName = (a, b) => name(a).localeCompare(name(b), lang) || (a < b ? -1 : a > b ? 1 : 0);
  const shown = (id) => id.startsWith('calendar.') && !registry[id]?.hidden;
  const ours = Object.keys(own ?? {}).filter(shown).sort(byName);
  const mine = new Set(ours);
  const others = [...new Set([...Object.keys(states), ...keep])]
    .filter((id) => shown(id) && !mine.has(id) && (isAvailable(hass, id) || keep.has(id)))
    .sort(byName);
  return [...ours, ...others];
}

/**
 * The card's config on the page. The first view is the week on a wide page
 * and some days on a narrow one; the card itself takes the view the device
 * remembers instead (issue #108).
 */
export function pageConfig(entities, narrow) {
  return { entities: [...entities], default_view: narrow ? 'days' : 'week' };
}

// How long another calendar that was shown stays after it became unavailable:
// reloading its integration or restarting Home Assistant must not take it, or
// its opened event, off the page.
export const GONE_DELAY_MS = 60000;
// Asked again at the earliest this long after an answer without our settings.
const ASK_AGAIN_MS = 3000;

// Height of the floating button (54) and its distance to what lies below it
// (16), plus 8 of air: the room the content keeps free at its end.
const FAB_SPACE = '78px';

export const STYLE = `
  :host {
    /* The blue of the icons; a theme can set its own (ADR-0010 amendment).
       Only this page: a card on a dashboard keeps Home Assistant's color. */
    --page-accent: var(--ha-family-accent, #44739e);
    --page-accent-text: var(--ha-family-accent-text, #44739e);
    --primary-color: var(--page-accent);
    --rgb-primary-color: 68, 115, 158;
    /* Home Assistant works its other colors out on the document, from its own
       primary color, so what its buttons, fields and dialogs take is set anew
       (ha-button, the frontend's semantic and wa color tokens). Words keep a
       contrast of 4.5 on every surface here, also under the pointer. */
    --page-tint: color-mix(in srgb, var(--page-accent) 4%, transparent);
    --page-tint-hover: color-mix(in srgb, var(--page-accent) 8%, transparent);
    --page-accent-hover: color-mix(in srgb, var(--page-accent) 82%, #000);
    --mdc-theme-primary: var(--page-accent);
    --slider-color: var(--page-accent);
    --ha-color-text-link: var(--page-accent-text);
    --ha-color-fill-primary-loud-resting: var(--page-accent);
    --ha-color-fill-primary-loud-hover: var(--page-accent-hover);
    --ha-color-fill-primary-loud-active: var(--page-accent);
    --ha-color-fill-primary-normal-resting: var(--page-tint);
    --ha-color-fill-primary-normal-hover: var(--page-tint-hover);
    --ha-color-fill-primary-normal-active: var(--page-tint);
    --ha-color-fill-primary-quiet-resting: var(--page-tint);
    --ha-color-fill-primary-quiet-hover: var(--page-tint-hover);
    --ha-color-fill-primary-quiet-active: var(--page-tint);
    --ha-color-border-primary-loud: var(--page-accent-text);
    --ha-color-border-primary-normal: var(--page-accent-text);
    --ha-color-border-primary-quiet: var(--page-tint-hover);
    --ha-color-on-primary-loud: #fff;
    --ha-color-on-primary-normal: var(--page-accent-text);
    --ha-color-on-primary-quiet: var(--page-accent-text);
    --wa-color-brand-fill-loud: var(--ha-color-fill-primary-loud-resting);
    --wa-color-brand-fill-normal: var(--ha-color-fill-primary-normal-resting);
    --wa-color-brand-fill-quiet: var(--ha-color-fill-primary-quiet-hover);
    --wa-color-brand-border-loud: var(--ha-color-border-primary-loud);
    --wa-color-brand-border-normal: var(--ha-color-border-primary-normal);
    --wa-color-brand-border-quiet: var(--ha-color-border-primary-quiet);
    --wa-color-brand-on-loud: var(--ha-color-on-primary-loud);
    --wa-color-brand-on-normal: var(--ha-color-on-primary-normal);
    --wa-color-brand-on-quiet: var(--ha-color-on-primary-quiet);
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    box-sizing: border-box;
    background: var(--primary-background-color);
    color: var(--primary-text-color);
    font-size: 15px;
    /* Registered with handle_safe_area: the page keeps clear of the edges itself. */
    padding: 0 var(--safe-area-inset-right, 0px) 0 var(--safe-area-inset-left, 0px);
  }
  :host(.dark) {
    --page-accent-text: var(--ha-family-accent-text, #84d1fd);
    --page-tint: color-mix(in srgb, var(--page-accent) 24%, transparent);
    --page-tint-hover: color-mix(in srgb, var(--page-accent) 40%, transparent);
  }
  [hidden] { display: none !important; }
  /* Head and content stand in the middle, on the same line, at most
     --page-width wide; the page sets it by the tab (repo-standard design.css). */
  .frame {
    width: 100%;
    max-width: var(--page-width, ${FRAME_WIDTH});
    margin: 0 auto;
    box-sizing: border-box;
  }
  header {
    flex: none;
    display: flex;
    min-width: 0;
    box-sizing: border-box;
    min-height: calc(var(--header-height, 56px) + var(--safe-area-inset-top, 0px));
    /* The same side padding as main, so head and content share one line. */
    padding: calc(var(--safe-area-inset-top, 0px) + 8px) 24px 8px 24px;
    /* The surface of the page, wide and narrow, not the theme's head color:
       the blue button and tabs stand on it (repo-standard design.css). */
    background: var(--primary-background-color);
    color: var(--primary-text-color);
  }
  header .frame { display: flex; align-items: center; gap: 8px; min-width: 0; }
  :host(.narrow) header { padding: var(--safe-area-inset-top, 0px) 16px 0 4px; }
  .logo { flex: none; width: 34px; height: 34px; }
  header h1 {
    margin: 0 8px 0 0;
    min-width: 0;
    font-size: 18px;
    font-weight: 600;
    line-height: 24px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .spacer { flex: 1 1 auto; min-width: 0; }
  [role="tablist"] { display: flex; min-width: 0; }
  header [role="tablist"] {
    gap: 4px;
    padding: 4px;
    border-radius: 9999px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
  }
  .tab, .main-button, .fab {
    font: inherit;
    border: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .tab {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    min-width: 44px;
    padding: 0 16px;
    border-radius: 9999px;
    background: none;
    color: var(--primary-text-color);
    font-size: 15px;
    font-weight: 400;
    white-space: nowrap;
  }
  header .tab[aria-selected="true"] { background: var(--page-accent); color: #fff; font-weight: 600; }
  .tab:focus-visible, .main-button:focus-visible, .fab:focus-visible {
    outline: 2px solid var(--page-accent-text);
    outline-offset: 2px;
  }
  .tab-icon { position: relative; display: flex; align-items: center; justify-content: center; }
  .tab ha-icon { --mdc-icon-size: 22px; }
  .badge {
    min-width: 18px;
    height: 18px;
    box-sizing: border-box;
    padding: 0 4px;
    border-radius: 9999px;
    background: #ff9800;
    color: #1f1f1f;
    font-size: 13px;
    font-weight: 600;
    line-height: 18px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .main-button {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 24px 0 16px;
    border-radius: 9999px;
    background: var(--page-accent);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
  }
  .body { position: relative; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  main {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    overflow-x: hidden;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    padding: 0 24px 24px;
  }
  :host(.narrow) main { padding: 0; }
  /* Without a tab bar the content keeps clear of the phone's lower edge itself. */
  :host(:not(.narrow)) main { padding-bottom: calc(24px + var(--safe-area-inset-bottom, 0px)); }
  :host(.narrow:not(.has-bar)) main { padding-bottom: var(--safe-area-inset-bottom, 0px); }
  .tab-panel {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .tab-panel > * { flex: 1 1 auto; min-height: 0; }
  /* A tab that is not full is as high as its content; main scrolls it. */
  .tab-panel:not(.full), .tab-panel:not(.full) > * { flex: none; }
  /* Room at the end, so nothing stays hidden behind the floating button. */
  :host(.has-fab) .tab-panel { --cunning-plan-fab-space: ${FAB_SPACE}; }
  :host(.has-fab) .tab-panel:not(.full) { padding-bottom: ${FAB_SPACE}; }
  .fab {
    position: absolute;
    right: 16px;
    bottom: 16px;
    z-index: 5;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 54px;
    height: 54px;
    border-radius: 16px;
    background: var(--page-accent);
    color: #fff;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.24);
  }
  :host(:not(.has-bar)) .fab { bottom: calc(16px + var(--safe-area-inset-bottom, 0px)); }
  .fab ha-icon { --mdc-icon-size: 28px; }
  nav.bar {
    flex: none;
    box-sizing: border-box;
    padding: 4px 8px calc(4px + var(--safe-area-inset-bottom, 0px));
    background: var(--card-background-color, var(--primary-background-color));
    border-top: 1px solid var(--divider-color);
  }
  nav.bar [role="tablist"] { width: 100%; }
  nav.bar .tab {
    flex: 1 1 0;
    min-width: 0;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 4px;
    border-radius: 16px;
    font-size: 13px;
    color: var(--secondary-text-color, var(--primary-text-color));
  }
  nav.bar .tab-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  nav.bar .tab-icon { width: 56px; height: 28px; border-radius: 9999px; }
  nav.bar .tab[aria-selected="true"] { color: var(--page-accent-text); font-weight: 600; }
  nav.bar .tab[aria-selected="true"] .tab-icon {
    background: color-mix(in srgb, var(--page-accent) 18%, transparent);
  }
  nav.bar .badge { position: absolute; top: -6px; left: calc(50% + 6px); }
`;

const Base = globalThis.HTMLElement ?? class {};

export class CunningPlanPanel extends Base {
  constructor() {
    super();
    this._hass = null;
    this._narrow = false;
    this._route = null;
    // Our calendars from cunning_plan/config; null until it answered.
    this._own = null;
    // Other calendars on the page, and since when one of them is unavailable.
    this._others = [];
    this._goneSince = new Map();
    this._names = new Map();
    this._card = null;
    this._configKey = null;
    this._pageNarrow = null;
    this._tabs = orderTabs(PAGE_TABS);
    this._active = this._tabs[0]?.key ?? null;
    // Content of each tab, built once on first show and kept when left.
    this._panels = new Map();
    this._onCardChanged = () => this._renderFrame();
    // The tab Today, once loaded, and the page's calendars it was given.
    this._today = null;
    // Resolves with the card once there is one (openEvent from Today waits).
    this._cardReady = new Promise((resolve) => (this._resolveCard = resolve));
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    // A calendar added or removed can be ours: ask again.
    const early = this._ownEarly && Date.now() - this._askedAt >= ASK_AGAIN_MS;
    if (early || calendarIdsKey(previous) !== calendarIdsKey(hass)) this._fetchOwn();
    this._update();
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    this._narrow = Boolean(value);
    this._update();
  }

  get narrow() {
    return this._narrow;
  }

  /** Set by Home Assistant: `{ prefix, path }`; the path names the tab. */
  set route(value) {
    this._route = value;
    this._active = tabFromRoute(value, this._tabs);
    this._update();
  }

  get route() {
    return this._route;
  }

  set panel(value) {
    this._panel = value;
  }

  get panel() {
    return this._panel;
  }

  /** The tabs of the page (`PAGE_TABS`); set anew in tests. */
  set tabs(value) {
    this._tabs = orderTabs(value);
    this._active = tabFromRoute(this._route, this._tabs);
    this._tabKey = null;
    this._update();
  }

  get tabs() {
    return this._tabs;
  }

  /** The key of the tab shown. */
  get activeTab() {
    return this._active;
  }

  connectedCallback() {
    this._build();
    this._update();
  }

  disconnectedCallback() {
    clearTimeout(this._goneTimer);
  }

  _fetchOwn() {
    const hass = this._hass;
    if (!hass?.callWS) return;
    this._askedAt = Date.now();
    const ask = hass.callWS({ type: `${DOMAIN}/config` }).catch(() => null);
    this._asking = ask;
    ask.then((result) => {
      if (this._asking !== ask) return;
      // Without settings our integration is still loading and the calendars
      // are not complete: keep those known and ask again.
      this._ownEarly = !result?.settings;
      this._own = (this._ownEarly && this._own) || (result?.calendars ?? {});
      this._update();
    });
  }

  /**
   * The calendars of the page now. Another calendar that was shown and is not
   * available stays for GONE_DELAY_MS, then it goes until it is back.
   */
  _calendars() {
    const hass = this._hass;
    const now = Date.now();
    clearTimeout(this._goneTimer);
    for (const id of Object.keys(hass.states ?? {})) {
      const name = id.startsWith('calendar.') && isAvailable(hass, id) && hass.states[id].attributes?.friendly_name;
      if (name) this._names.set(id, name);
    }
    const gone = this._others.filter((id) => !isAvailable(hass, id));
    this._goneSince = new Map(gone.map((id) => [id, this._goneSince.get(id) ?? now]));
    const keep = new Set(gone.filter((id) => now - this._goneSince.get(id) < GONE_DELAY_MS));
    if (keep.size) {
      const first = Math.min(...[...keep].map((id) => this._goneSince.get(id)));
      this._goneTimer = setTimeout(() => this._update(), first + GONE_DELAY_MS - now);
    }
    const calendars = pageCalendars(hass, this._own, { keep, names: this._names });
    this._others = calendars.filter((id) => !this._own[id]);
    return calendars;
  }

  _build() {
    if (this._root) return;
    const root = (this._root = this.attachShadow({ mode: 'open' }));
    const style = document.createElement('style');
    style.textContent = STYLE;

    const header = document.createElement('header');
    this._menu = document.createElement('ha-menu-button');
    const logo = document.createElement('img');
    logo.className = 'logo';
    logo.setAttribute('src', iconUrl(import.meta.url));
    logo.setAttribute('alt', '');
    const title = document.createElement('h1');
    title.textContent = PAGE_TITLE;
    // One tablist; it moves between the head and the bar at the bottom.
    this._tablist = document.createElement('div');
    this._tablist.setAttribute('role', 'tablist');
    this._tablist.addEventListener('keydown', (ev) => this._tabKeydown(ev));
    const spacer = (this._spacer = document.createElement('span'));
    spacer.className = 'spacer';
    this._mainButton = this._addButton('main-button', true);
    const frame = document.createElement('div');
    frame.className = 'frame';
    frame.append(this._menu, logo, title, this._tablist, spacer, this._mainButton);
    header.append(frame);
    this._header = frame;

    const body = document.createElement('div');
    body.className = 'body';
    this._main = document.createElement('main');
    this._fab = this._addButton('fab', false);
    body.append(this._main, this._fab);
    this._bar = document.createElement('nav');
    this._bar.className = 'bar';
    root.append(style, header, body, this._bar);
    this._tabKey = null;
  }

  /** "New event": the button in the head (with its word) or the floating one. */
  _addButton(className, withText) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    const plus = document.createElement('ha-icon');
    plus.setAttribute('icon', 'mdi:plus');
    button.append(plus);
    if (withText) {
      button._text = document.createElement('span');
      button.append(button._text);
    }
    button.addEventListener('click', () => this.newEvent());
    return button;
  }

  /** The Calendar tab: a box the card is put into once it is loaded. */
  _buildCalendar() {
    const box = document.createElement('div');
    box.className = 'calendar';
    this._calendarBox = box;
    this._loadCard();
    return box;
  }

  async _loadCard() {
    try {
      await import(cardUrl(import.meta.url));
      await customElements.whenDefined(CARD_TAG);
    } catch (error) {
      console.error('cunning-plan-panel: the card could not be loaded', error);
      return;
    }
    if (this._card) return;
    // Created only once defined, so the properties below reach its setters.
    const card = document.createElement(CARD_TAG);
    this._useCard(card);
    this._calendarBox?.append(card);
    this._update();
  }

  /** Take `card` as the page's card and follow what it offers. */
  _useCard(card) {
    this._card?.removeEventListener?.(CARD_CHANGED_EVENT, this._onCardChanged);
    this._card = card;
    card?.addEventListener?.(CARD_CHANGED_EVENT, this._onCardChanged);
    if (card) this._resolveCard(card);
  }

  /** The Today tab: a box the tab's element is put into once it is loaded. */
  _buildToday() {
    const box = document.createElement('div');
    box.className = 'today';
    this._todayBox = box;
    this._loadToday();
    return box;
  }

  async _loadToday() {
    try {
      await import(todayUrl(import.meta.url));
      await customElements.whenDefined(TODAY_TAG);
    } catch (error) {
      console.error('cunning-plan-panel: the tab Today could not be loaded', error);
      return;
    }
    if (this._today) return;
    this._useToday(document.createElement(TODAY_TAG));
    this._todayBox?.append(this._today);
    this._update();
  }

  /** Take `today` as the element of the tab Today. */
  _useToday(today) {
    this._today = today;
    today.iconUrl = iconUrl(import.meta.url);
    today.onOpen = (target) => this.openEvent(target);
    today.onEmpty = (action) => {
      if (action === 'integration') navigateTo(INTEGRATION_PATH);
      else this.selectTab('calendar');
    };
  }

  /** Change to Calendar and open the event there (a tap on Today). */
  async openEvent(target) {
    this.selectTab('calendar');
    const card = await this._cardReady;
    await card.openEvent?.(target);
  }

  /** Show tab `key` and give it its address. */
  selectTab(key, { focus = false } = {}) {
    if (!this._tabs.some((tab) => tab.key === key)) return;
    const changed = key !== this._active;
    this._active = key;
    if (changed) navigateTo(tabPath(this._route?.prefix, key));
    this._update();
    if (focus) this._tabButtons?.get(key)?.focus?.();
  }

  /** "New event": on the Calendar tab, where the card opens it. */
  async newEvent() {
    if (this._active !== 'calendar') this.selectTab('calendar');
    const card = this._card;
    if (!card?.openNew) return;
    await card.openNew();
  }

  _tabKeydown(ev) {
    const index = this._tabs.findIndex((tab) => tab.key === this._active);
    const target = tabKeyTarget(ev.key, Math.max(index, 0), this._tabs.length);
    if (target === null) return;
    ev.preventDefault();
    this.selectTab(this._tabs[target].key, { focus: true });
  }

  /** The tab buttons, built anew only when the tabs or the language change. */
  _renderTabs(lang) {
    const key = `${lang}|${this._tabs.map((tab) => tab.key).join(',')}`;
    if (key !== this._tabKey) {
      this._tabKey = key;
      this._tabButtons = new Map();
      this._tablist.setAttribute('aria-label', panelText(lang, 'tabs'));
      const buttons = this._tabs.map((tab) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tab';
        button.id = `tab-${tab.key}`;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', `panel-${tab.key}`);
        const icon = document.createElement('span');
        icon.className = 'tab-icon';
        const symbol = document.createElement('ha-icon');
        symbol.setAttribute('icon', tab.icon);
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.setAttribute('aria-hidden', 'true');
        icon.append(symbol);
        const name = document.createElement('span');
        name.className = 'tab-name';
        name.textContent = panelText(lang, tab.key);
        button.append(icon, name, badge);
        button._badge = badge;
        button._icon = icon;
        button._name = name;
        button.addEventListener('click', () => this.selectTab(tab.key));
        this._tabButtons.set(tab.key, button);
        return button;
      });
      this._tablist.replaceChildren(...buttons);
    }
    for (const tab of this._tabs) {
      const button = this._tabButtons.get(tab.key);
      const selected = tab.key === this._active;
      const count = badgeCount(tab.badge?.(this));
      button.setAttribute('aria-selected', String(selected));
      button.setAttribute('tabindex', selected ? '0' : '-1');
      button.setAttribute('aria-label', tabLabel(panelText(lang, tab.key), count));
      button._badge.textContent = count ? String(count) : '';
      button._badge.hidden = !count;
      // In the bar the number sits on the symbol, in the head after the word.
      if (this._narrow) button._icon.append(button._badge);
      else button.append(button._badge);
    }
  }

  /** Build the active tab's content once and show only it. */
  _renderPanels() {
    const tab = this._tabs.find((item) => item.key === this._active);
    if (tab && !this._panels.has(tab.key)) {
      const section = document.createElement('section');
      section.className = tab.full ? 'frame tab-panel full' : 'frame tab-panel';
      section.id = `panel-${tab.key}`;
      section.setAttribute('role', 'tabpanel');
      section.setAttribute('aria-labelledby', `tab-${tab.key}`);
      const content = tab.build?.(this);
      if (content) section.append(content);
      this._panels.set(tab.key, section);
      this._main.append(section);
    }
    for (const [key, section] of this._panels) section.hidden = key !== this._active;
  }

  /**
   * The content of the tab, the card (whether one may add events depends on
   * it), then the frame.
   */
  _update() {
    if (this._root) this._renderPanels();
    // Worked out once: it keeps track of calendars that went away.
    const calendars = this._hass && this._own !== null ? this._calendars() : null;
    this._updateCard(calendars);
    this._updateToday(calendars);
    this._renderFrame();
  }

  /** Pass `hass`, `narrow` and the calendars on to Today; shown again, it catches up. */
  _updateToday(calendars) {
    const today = this._today;
    if (!today || !this._hass) return;
    today.narrow = this._narrow;
    today.hass = this._hass;
    if (calendars) today.calendars = calendars;
    const shown = this._active === 'today';
    if (shown && !this._todayShown) today.refresh?.();
    this._todayShown = shown;
  }

  _renderFrame() {
    const lang = panelLanguage(this._hass);
    const canAdd = Boolean(this._card?.canAdd);
    const layout = frameLayout({
      narrow: this._narrow,
      tabs: this._tabs,
      active: this._active,
      canAdd,
      covering: Boolean(this._card?.covering),
    });
    this.classList?.toggle('narrow', this._narrow);
    this.classList?.toggle('dark', isDark(this._hass));
    this.classList?.toggle('has-bar', layout.bar);
    this.classList?.toggle('has-fab', layout.fab);
    // One value for head and content, so both change together with the tab.
    this.style?.setProperty?.('--page-width', pageWidth(this._tabs, this._active));
    if (this._root) {
      this._menu.hass = this._hass;
      this._menu.narrow = this._narrow;
      this._menu.hidden = !layout.menu;
      this._renderTabs(lang);
      if (layout.bar) this._bar.append(this._tablist);
      else this._header.insertBefore(this._tablist, this._spacer);
      this._tablist.hidden = !(layout.headTabs || layout.bar);
      this._bar.hidden = !layout.bar;
      const label = panelText(lang, 'new_event');
      this._mainButton._text.textContent = label;
      this._mainButton.hidden = !layout.mainButton;
      this._fab.setAttribute('aria-label', label);
      this._fab.setAttribute('title', label);
      this._fab.hidden = !layout.fab;
    }
  }

  /** Pass `hass` and `narrow` on, and the calendars once they are known. */
  _updateCard(calendars) {
    const card = this._card;
    if (!card || !this._hass) return;
    if (this._pageNarrow !== this._narrow) {
      this._pageNarrow = this._narrow;
      card.page = { narrow: this._narrow };
    }
    card.hass = this._hass;
    if (!calendars) return;
    const config = pageConfig(calendars, this._narrow);
    // A new config reloads the events: only when the calendars change.
    const key = config.entities.join(',');
    if (key === this._configKey) return;
    this._configKey = key;
    card.setConfig(config);
  }
}

if (globalThis.customElements && !globalThis.customElements.get(PANEL_TAG)) {
  globalThis.customElements.define(PANEL_TAG, CunningPlanPanel);
}
