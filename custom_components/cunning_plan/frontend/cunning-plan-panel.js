// The calendar page in the sidebar (issues #110, #111, ADR-0010). Plain ES
// module, no build step (ADR-0006). Home Assistant loads it only when the
// page is opened; it shows a head, the tabs and one cunning-plan-card in page
// mode. Its frame is that of the design shared by the owner's extensions
// (cunning-plan-design.js, a copy of repo-standard's design.css; issue #159).

const DOMAIN = 'cunning_plan';
const CARD_TAG = 'cunning-plan-card';
export const PANEL_TAG = 'cunning-plan-panel';
const CARD_FILENAME = 'cunning-plan-card.js';
const ICON_FILENAME = 'cunning-plan-icon.svg';
const DESIGN_FILENAME = 'cunning-plan-design.js';
const TODAY_TAG = 'cunning-plan-today';
const TODAY_FILENAME = 'cunning-plan-today.js';
const SETUP_TAG = 'cunning-plan-settings';
const SETUP_FILENAME = 'cunning-plan-settings.js';
const STEPS_FILENAME = 'cunning-plan-steps.js';
// Where an administrator sets up calendars (the empty Today tab).
const INTEGRATION_PATH = `/config/integrations/integration/${DOMAIN}`;
// The head keeps this name, whatever the sidebar calls the page.
export const PAGE_TITLE = 'Cunning Plan';
// Sent by a card on a page when `covering` or `canAdd` changed.
export const CARD_CHANGED_EVENT = 'cunning-plan-page-changed';
// Sent by the card to open or close the search, or after a result was opened
// (issue #225); `detail.action` says which.
export const CARD_SEARCH_EVENT = 'cunning-plan-search';
// The search's address below the Calendar tab, and the mark of a history entry
// this page pushed for it: closing goes back to the entry before it.
export const SEARCH_SEGMENT = 'search';
export const SEARCH_STATE = Object.freeze({ cunning_plan: 'search' });

const TEXTS = {
  en: {
    calendar: 'Calendar',
    today: 'Today',
    setup: 'Setup',
    new_event: 'New event',
    tabs: 'Pages',
    off_text: 'This page is not switched on for you.',
    open_calendar: 'Open the calendar',
  },
  de: {
    calendar: 'Kalender',
    today: 'Heute',
    setup: 'Einrichten',
    new_event: 'Neuer Termin',
    tabs: 'Seiten',
    off_text: 'Diese Seite ist für dich nicht eingeschaltet.',
    open_calendar: 'Kalender öffnen',
  },
};

// Where the standard calendar stays while this page replaces it (ADR-0010).
export const STANDARD_PATH = '/cunning-plan-standard';
// Where the notice of a switched-off user leads: the standard calendar, or
// the same address again when this page replaces it (then it goes on there).
const CALENDAR_PATH = '/calendar';

/**
 * Whether this user gets the page (issue #205): `on`, `off` (the server says
 * `settings.page: false`) or `wait` until cunning_plan/config has answered
 * with settings. Administrators always get it, at once.
 */
export function pageAccess(config, hass) {
  if (hass?.user?.is_admin === true) return 'on';
  if (!config?.settings) return 'wait';
  return config.settings.page === false ? 'off' : 'on';
}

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
    // Built while another tab is open: its number stands on the tab (#113).
    early: true,
    badge: (panel) => panel._today?.needsCount ?? 0,
    build: (panel) => panel._buildToday(),
  },
];

/**
 * The tab Setup (#119): only there for users whom cunning_plan/config lets
 * change the settings, and always the last one.
 */
export const SETUP_TAB = {
  key: 'setup',
  icon: TAB_ICONS.setup,
  build: (panel) => panel._buildSetup(),
};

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

/** The key of the tab the address names, or null (none, or an unknown one). */
export function routeTab(route, tabs) {
  const segment = String(route?.path ?? '')
    .split('/')
    .find((part) => part);
  return tabs.some((tab) => tab.key === segment) ? segment : null;
}

/**
 * The key of the tab `route` points to. Without a known tab in the address
 * the tab of the setting `first` (`first_tab`) goes first, and without that
 * the first tab.
 */
export function tabFromRoute(route, tabs, first = null) {
  const setting = tabs.some((tab) => tab.key === first) ? first : null;
  return routeTab(route, tabs) ?? setting ?? tabs[0]?.key ?? null;
}

/** The address of tab `key`: `/cunning_plan/today`. */
export function tabPath(prefix, key) {
  return `${prefix || `/${DOMAIN}`}/${key}`;
}

/** Whether the address is the search of the Calendar tab: `/calendar/search`. */
export function isSearchRoute(route) {
  const [tab, sub] = String(route?.path ?? '')
    .split('/')
    .filter(Boolean);
  return tab === 'calendar' && sub === SEARCH_SEGMENT;
}

/** The address of the search: `/cunning_plan/calendar/search`. */
export function searchPath(prefix) {
  return `${tabPath(prefix, 'calendar')}/${SEARCH_SEGMENT}`;
}

/** Whether the history entry shown is one this page pushed for the search. */
export function pushedSearch(state) {
  return state?.cunning_plan === SEARCH_STATE.cunning_plan;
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

/** The module of the tab Setup beside this one, with the same query (`?v=`). */
export function setupUrl(moduleUrl) {
  return besideUrl(moduleUrl, SETUP_FILENAME);
}

/** The module of the steps and the first page beside this one, with the same query (`?v=`). */
export function stepsUrl(moduleUrl) {
  return besideUrl(moduleUrl, STEPS_FILENAME);
}

/**
 * Whether there is no calendar at all (issue #199): ours, others and hidden
 * ones all count. The page then shows its first page instead of Calendar and
 * Today. False until cunning_plan/config has answered with the settings.
 */
export function noCalendarAtAll(config) {
  return Boolean(config?.settings) && Object.keys(config.calendars ?? {}).length === 0 && Object.keys(config.foreign ?? {}).length === 0;
}

/** The module with design.css beside this one, with the same query. */
export function designUrl(moduleUrl) {
  return besideUrl(moduleUrl, DESIGN_FILENAME);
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
export function navigateTo(path, { replace = false, state = null } = {}) {
  const history = globalThis.history;
  if (!history) return;
  if (replace) history.replaceState(history.state ?? null, '', path);
  else history.pushState(state, '', path);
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
 * lose its own, and the order must not change by that. With `order` (the
 * server's list, #116) those calendars are shown in that order, and only
 * those; the rules for hidden and unavailable ones stay.
 */
export function pageCalendars(hass, own = {}, { keep = new Set(), names = new Map(), order = null } = {}) {
  if (Array.isArray(order)) {
    const registry = hass?.entities ?? {};
    return [...new Set(order)].filter(
      (id) =>
        typeof id === 'string' &&
        id.startsWith('calendar.') &&
        !registry[id]?.hidden &&
        (own?.[id] || isAvailable(hass, id) || keep.has(id)),
    );
  }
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

// The room the calendar keeps free at its end for the floating button; on the
// other tabs design.css keeps the same.
const FAB_SPACE = '88px';

// Only what this page needs besides design.css.
export const STYLE = `
  :host {
    --rgb-primary-color: 68, 115, 158;
    /* Home Assistant works its other colors out on the document, from its own
       primary color, so what its buttons, fields and dialogs take is set anew
       (ha-button, the frontend's semantic and wa color tokens). Words keep a
       contrast of 4.5 on every surface here, also under the pointer. */
    --page-tint: color-mix(in srgb, var(--accent) 4%, transparent);
    --page-tint-hover: color-mix(in srgb, var(--accent) 8%, transparent);
    --page-accent-hover: color-mix(in srgb, var(--accent) 82%, #000);
    --mdc-theme-primary: var(--accent);
    --slider-color: var(--accent);
    --ha-color-text-link: var(--accent-text);
    --ha-color-fill-primary-loud-resting: var(--accent);
    --ha-color-fill-primary-loud-hover: var(--page-accent-hover);
    --ha-color-fill-primary-loud-active: var(--accent);
    --ha-color-fill-primary-normal-resting: var(--page-tint);
    --ha-color-fill-primary-normal-hover: var(--page-tint-hover);
    --ha-color-fill-primary-normal-active: var(--page-tint);
    --ha-color-fill-primary-quiet-resting: var(--page-tint);
    --ha-color-fill-primary-quiet-hover: var(--page-tint-hover);
    --ha-color-fill-primary-quiet-active: var(--page-tint);
    --ha-color-border-primary-loud: var(--accent-text);
    --ha-color-border-primary-normal: var(--accent-text);
    --ha-color-border-primary-quiet: var(--page-tint-hover);
    --ha-color-on-primary-loud: #fff;
    --ha-color-on-primary-normal: var(--accent-text);
    --ha-color-on-primary-quiet: var(--accent-text);
    --wa-color-brand-fill-loud: var(--ha-color-fill-primary-loud-resting);
    --wa-color-brand-fill-normal: var(--ha-color-fill-primary-normal-resting);
    --wa-color-brand-fill-quiet: var(--ha-color-fill-primary-quiet-hover);
    --wa-color-brand-border-loud: var(--ha-color-border-primary-loud);
    --wa-color-brand-border-normal: var(--ha-color-border-primary-normal);
    --wa-color-brand-border-quiet: var(--ha-color-border-primary-quiet);
    --wa-color-brand-on-loud: var(--ha-color-on-primary-loud);
    --wa-color-brand-on-normal: var(--ha-color-on-primary-normal);
    --wa-color-brand-on-quiet: var(--ha-color-on-primary-quiet);
  }
  :host(.dark) {
    --page-tint: color-mix(in srgb, var(--accent) 24%, transparent);
    --page-tint-hover: color-mix(in srgb, var(--accent) 40%, transparent);
  }

  /* No room for the edges of a phone anywhere here: Home Assistant keeps them
     free around the page, and design.css takes them off its height. */
  .content { overflow-x: hidden; }

  .narrow ha-icon.symbol { --mdc-icon-size: 22px; }
  .narrow .action ha-icon.symbol { --mdc-icon-size: 26px; }
  .narrow .frame > .action { z-index: 5; }
  .narrow:not(.has-bar) .frame > .action { bottom: 16px; }

  /* A tab that fills the page: the calendar is as high as the content and
     scrolls inside; on a phone it goes from edge to edge. The card keeps the
     line height it has on a dashboard. */
  .content.full { display: flex; flex-direction: column; align-items: stretch; padding-top: 0; line-height: normal; }
  .narrow .content.full { padding: 0; }
  .full > .tab-panel { flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .full > .tab-panel > * { flex: 1 1 auto; min-height: 0; }
  .has-fab .full { --cunning-plan-fab-space: ${FAB_SPACE}; }

  /* The first page, while there is no calendar at all. */
  .empty { align-content: center; }
  .empty .actions { justify-content: center; }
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
    // The server's list of calendars to show, in order, and its first tab;
    // null from a server that does not send them (an older version).
    this._order = null;
    this._firstTab = null;
    // Other calendars on the page, and since when one of them is unavailable.
    this._others = [];
    this._goneSince = new Map();
    this._names = new Map();
    this._card = null;
    this._configKey = null;
    this._pageNarrow = null;
    // The tabs the page is given, and whether the user may change the settings
    // (null until cunning_plan/config said): Setup is added on top of them.
    this._baseTabs = orderTabs(PAGE_TABS);
    this._canEdit = null;
    this._tabs = this._baseTabs;
    this._active = this._tabs[0]?.key ?? null;
    // The last answer of cunning_plan/config with settings, and the tab Setup.
    this._config = null;
    // Whether the server says that expressions are shown (no_humor off).
    this._quips = false;
    this._setup = null;
    // Content of each tab, built once on first show and kept when left.
    this._panels = new Map();
    this._onCardChanged = () => this._renderFrame();
    this._onCardSearch = (ev) => this.searchAction(ev?.detail?.action);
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
    // Each address of a switched-off user at /calendar is sent on once.
    this._leftForStandard = false;
    this._syncTabs();
    this._active = tabFromRoute(value, this._tabs, this._firstTab);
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
    this._baseTabs = orderTabs(value);
    this._syncTabs();
    this._active = tabFromRoute(this._route, this._tabs, this._firstTab);
    this._tabKey = null;
    this._update();
  }

  /**
   * The given tabs, plus Setup for a user who may change the settings. An
   * address that names Setup keeps it until the server has said: a page built
   * anew (Home Assistant does so when its title changes) must come back there.
   */
  _syncTabs() {
    const base = this._baseTabs;
    const named = String(this._route?.path ?? '').split('/').find((part) => part) === 'setup';
    const add =
      !base.some((tab) => tab.key === 'setup') && (this._canEdit === true || (this._canEdit === null && named));
    this._tabs = orderTabs(add ? [...base, SETUP_TAB] : base);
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
      this._applyConfig(result);
    });
  }

  /** Take an answer of cunning_plan/config (also one the tab Setup waited for). */
  _applyConfig(result) {
    // Without settings our integration is still loading and the calendars
    // are not complete: keep those known and ask again.
    this._ownEarly = !result?.settings;
    this._own = (this._ownEarly && this._own) || (result?.calendars ?? {});
    if (!this._ownEarly) {
      this._config = result;
      // An older server sends neither: the page then lists the calendars itself.
      this._order = Array.isArray(result.order) ? result.order : null;
      this._firstTab = typeof result.settings?.first_tab === 'string' ? result.settings.first_tab : null;
      this._canEdit = result.settings?.can_edit === true;
      // No expressions before the server has said that they are wanted.
      this._quips = result.settings?.no_humor === false;
      this._syncTabs();
      if (pageAccess(this._config, this._hass) !== 'on') {
        // Switched off: no tab, and the address stays as it is (its query too).
      } else if (!this._tabs.some((tab) => tab.key === this._active)) {
        // The right was taken away while Setup was open: the tab goes.
        this._active = tabFromRoute(this._route, this._tabs, this._firstTab);
        navigateTo(tabPath(this._route?.prefix, this._active), { replace: true });
      } else if (!this._chosen && !routeTab(this._route, this._tabs)) {
        // The address and a tab the user chose go first; the setting is only
        // for a page opened without one.
        this._active = tabFromRoute(this._route, this._tabs, this._firstTab);
      }
    }
    this._update();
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
    const calendars = pageCalendars(hass, this._own, { keep, names: this._names, order: this._order });
    this._others = calendars.filter((id) => !this._own[id]);
    return calendars;
  }

  _build() {
    if (this._root) return;
    this._root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    this._loadDesign(style);

    const brand = document.createElement('header');
    brand.className = 'brand';
    this._menu = document.createElement('ha-menu-button');
    this._menu.className = 'menu';
    const logo = document.createElement('img');
    logo.setAttribute('src', iconUrl(import.meta.url));
    logo.setAttribute('alt', '');
    const title = document.createElement('h1');
    title.textContent = PAGE_TITLE;
    brand.append(this._menu, logo, title);
    // design.css puts the tabs into the head or, when narrow, to the bottom,
    // and lets the main button float there.
    this._tablist = document.createElement('div');
    this._tablist.className = 'tabs';
    this._tablist.setAttribute('role', 'tablist');
    this._tablist.addEventListener('keydown', (ev) => this._tabKeydown(ev));
    this._mainButton = this._addButton();
    this._main = document.createElement('main');
    this._frame = document.createElement('div');
    this._frame.className = 'frame';
    this._frame.append(brand, this._tablist, this._mainButton, this._main);
    // `page` and `dark` are on the host, `narrow` on this element.
    this.classList?.toggle('page', true);
    this._shell = document.createElement('div');
    this._shell.hidden = true;
    this._shell.append(this._frame);
    this._root.append(style, this._shell);
    this._tabKey = null;
  }

  /**
   * Fill `style`; until then the page stays unseen. Not an `await` at the top
   * of this module: Home Assistant creates the page's element as soon as the
   * module has loaded and would not wait for it.
   */
  async _loadDesign(style) {
    let design = '';
    try {
      design = (await import(designUrl(import.meta.url))).DESIGN;
    } catch (error) {
      console.error('cunning-plan-panel: the design could not be loaded', error);
    }
    style.textContent = design + STYLE;
    this._shell.hidden = false;
  }

  /** "New event": with its word in the head, only the plus when it floats. */
  _addButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button main action';
    const plus = document.createElement('ha-icon');
    plus.className = 'symbol';
    plus.setAttribute('icon', 'mdi:plus');
    button._text = document.createElement('span');
    button.append(plus, button._text);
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
    this._card?.removeEventListener?.(CARD_SEARCH_EVENT, this._onCardSearch);
    this._card = card;
    card?.addEventListener?.(CARD_CHANGED_EVENT, this._onCardChanged);
    card?.addEventListener?.(CARD_SEARCH_EVENT, this._onCardSearch);
    if (card) this._resolveCard(card);
  }

  /**
   * The card asks (issue #225): `open` pushes the search's address, `close`
   * goes back to the entry before it, or, when the search was opened by its
   * address, replaces it with the Calendar tab; `result` pushes the Calendar
   * tab, so Back returns to the search.
   */
  searchAction(action) {
    const prefix = this._route?.prefix;
    if (action === 'open') {
      if (!isSearchRoute(this._route)) navigateTo(searchPath(prefix), { state: SEARCH_STATE });
    } else if (action === 'close') {
      if (!isSearchRoute(this._route)) return;
      if (pushedSearch(globalThis.history?.state)) globalThis.history.back();
      else navigateTo(tabPath(prefix, 'calendar'), { replace: true });
    } else if (action === 'result') {
      navigateTo(tabPath(prefix, 'calendar'));
    }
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
    today.onOpen = (target) => this.openEvent(target);
    today.onCount = () => this._renderFrame();
  }

  /** The tab Setup: a box the tab's element is put into once it is loaded. */
  _buildSetup() {
    const box = document.createElement('div');
    box.className = 'setup';
    this._setupBox = box;
    this._loadSetup();
    return box;
  }

  async _loadSetup() {
    try {
      await import(setupUrl(import.meta.url));
      await customElements.whenDefined(SETUP_TAG);
    } catch (error) {
      console.error('cunning-plan-panel: the tab Setup could not be loaded', error);
      return;
    }
    if (this._setup) return;
    const setup = document.createElement(SETUP_TAG);
    // A section has its own address, so Back of the browser closes it.
    setup.onNavigate = (section) =>
      navigateTo(`${tabPath(this._route?.prefix, 'setup')}${section ? `/${section}` : ''}`);
    setup.onIntegration = () => navigateTo(INTEGRATION_PATH);
    // The summary of the steps leads on.
    setup.onNewEvent = () => this.newEvent();
    setup.onSelectTab = (key) => this.selectTab(key);
    // Where Back wanted to go, after unsaved changes were discarded.
    setup.onPath = (path, options) => navigateTo(path, options);
    // A save the server refused for the right: ask again, and the tab goes.
    setup.onDenied = () => this._fetchOwn();
    // A change: the answer the tab waited for, or ask anew.
    setup.onChanged = (config) => (config?.settings ? this._applyConfig(config) : this._fetchOwn());
    this._setup = setup;
    this._setupBox?.append(setup);
    this._update();
  }

  /** Pass `hass`, `narrow`, the address and the settings on to Setup. */
  _updateSetup() {
    const setup = this._setup;
    if (!setup || !this._hass) return;
    setup.narrow = this._narrow;
    setup.route = this._route;
    setup.hass = this._hass;
    if (this._config) setup.config = this._config;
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
    // The tab Calendar on its own search closes the search.
    if (!changed && key === 'calendar' && isSearchRoute(this._route)) this.searchAction('close');
    // Unsaved changes in Setup ask before the tab goes.
    if (changed && this._active === 'setup' && this._setup?.guard?.(() => this.selectTab(key, { focus }))) return;
    this._chosen = true;
    this._active = key;
    if (changed) {
      navigateTo(tabPath(this._route?.prefix, key));
      // Calendars switched on or off in Setup do not change any state: look again.
      this._fetchOwn();
    }
    this._update();
    if (focus) this._tabButtons?.get(key)?.focus?.();
  }

  /** "New event": on the Calendar tab, where the card opens it. */
  async newEvent() {
    if (this._active !== 'calendar') this.selectTab('calendar');
    // A new event opens in the calendar, not behind the search.
    else if (isSearchRoute(this._route)) this.searchAction('close');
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
        button.id = `tab-${tab.key}`;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', `panel-${tab.key}`);
        const symbol = document.createElement('ha-icon');
        symbol.className = 'symbol';
        symbol.setAttribute('icon', tab.icon);
        const badge = document.createElement('span');
        badge.className = 'count';
        badge.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = panelText(lang, tab.key);
        button.append(symbol, name, badge);
        button._badge = badge;
        button.addEventListener('click', () => this.selectTab(tab.key));
        this._tabButtons.set(tab.key, button);
        return button;
      });
      this._tablist.replaceChildren(...buttons);
    }
    for (const tab of this._tabs) {
      const button = this._tabButtons.get(tab.key);
      const selected = tab.key === this._active;
      const count = noCalendarAtAll(this._config) ? 0 : badgeCount(tab.badge?.(this));
      button.setAttribute('aria-selected', String(selected));
      button.setAttribute('tabindex', selected ? '0' : '-1');
      button.setAttribute('aria-label', tabLabel(panelText(lang, tab.key), count));
      button._badge.textContent = count ? String(count) : '';
      button._badge.hidden = !count;
    }
  }

  /**
   * Build the active tab's content once and show only it. A tab with "New
   * event" needs the calendar too, unseen: its card says whether one may add
   * events, also when the page was opened at /cunning_plan/today.
   */
  _renderPanels() {
    const active = this._tabs.find((item) => item.key === this._active);
    for (const tab of this._tabs) {
      if (this._panels.has(tab.key)) continue;
      if (tab !== active && !tab.early && !(active?.add && tab.key === 'calendar')) continue;
      const section = document.createElement('section');
      section.className = 'tab-panel wide';
      section.id = `panel-${tab.key}`;
      section.setAttribute('role', 'tabpanel');
      section.setAttribute('aria-labelledby', `tab-${tab.key}`);
      const content = tab.build?.(this);
      if (content) section.append(content);
      this._panels.set(tab.key, section);
      this._main.append(section);
    }
    const first = this._firstShown();
    for (const [key, section] of this._panels) section.hidden = key !== this._active || first;
    this._main.className = active?.full && !first ? 'content full' : 'content';
  }

  /**
   * The content of the tab, the card (whether one may add events depends on
   * it), then the frame.
   */
  _update() {
    // A user who is not an administrator gets no content before the server
    // said that the page is on for them: no flash of the calendar.
    const access = pageAccess(this._config, this._hass);
    if (this._root) {
      if (access === 'on') this._renderPanels();
      else this._hidePanels();
    }
    // Worked out once: it keeps track of calendars that went away.
    const calendars = this._hass && this._own !== null ? this._calendars() : null;
    this._updateCard(calendars);
    this._updateToday(calendars);
    this._updateSetup();
    this._updateFirst(access === 'on');
    this._updateOff(access);
    this._renderFrame();
  }

  /** Nothing of the tabs shows: the page waits for the server, or is switched off. */
  _hidePanels() {
    for (const section of this._panels.values()) section.hidden = true;
    this._main.className = 'content';
  }

  /** Whether the page is switched off for this user and stands in for the standard calendar. */
  _offAtCalendar(access = pageAccess(this._config, this._hass)) {
    return access === 'off' && this._route?.prefix === CALENDAR_PATH;
  }

  /**
   * Switched off: at /calendar the standard calendar is opened in its place;
   * at /cunning_plan one box says so and leads to the calendar.
   */
  _updateOff(access) {
    if (this._offAtCalendar(access)) {
      if (!this._leftForStandard) {
        this._leftForStandard = true;
        navigateTo(`${STANDARD_PATH}${globalThis.location?.search ?? ''}`, { replace: true });
      }
    }
    const show = access === 'off' && !this._offAtCalendar(access);
    if (!this._root || (!show && !this._offBox)) return;
    if (!this._offBox) {
      this._offBox = document.createElement('div');
      this._offBox.className = 'off wide';
      this._main.append(this._offBox);
    }
    this._offBox.hidden = !show;
    const lang = panelLanguage(this._hass);
    if (!show || this._offLang === lang) return;
    this._offLang = lang;
    const box = document.createElement('section');
    box.className = 'box wide empty';
    const text = document.createElement('p');
    text.textContent = panelText(lang, 'off_text');
    const actions = document.createElement('div');
    actions.className = 'actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button main';
    button.textContent = panelText(lang, 'open_calendar');
    button.addEventListener('click', () => navigateTo(CALENDAR_PATH));
    actions.append(button);
    box.append(text, actions);
    this._offBox.replaceChildren(box);
  }

  /** The first page stands in for Calendar and Today while there is no calendar at all. */
  _firstShown() {
    return noCalendarAtAll(this._config) && (this._active === 'calendar' || this._active === 'today');
  }

  async _loadSteps() {
    if (this._stepsLoading) return;
    this._stepsLoading = true;
    try {
      this._stepsLib = await import(stepsUrl(import.meta.url));
    } catch (error) {
      console.error('cunning-plan-panel: the first page could not be loaded', error);
      return;
    } finally {
      this._stepsLoading = false;
    }
    this._update();
  }

  /** Draw the first page when it is due; the module of the steps is loaded only then. */
  _updateFirst(allowed = true) {
    if (!this._root || !this._hass) return;
    if (!this._firstBox) {
      this._firstBox = document.createElement('div');
      this._firstBox.className = 'first wide';
      this._main.append(this._firstBox);
    }
    const show = allowed && this._firstShown();
    this._firstBox.hidden = !show;
    if (!show) return;
    if (!this._stepsLib) {
      this._loadSteps();
      return;
    }
    const model = this._stepsLib.firstModel({ config: this._config, hass: this._hass });
    const key = JSON.stringify(model);
    if (key === this._firstKey) return;
    this._firstKey = key;
    this._firstBox.replaceChildren(
      this._stepsLib.renderFirst(document, model, { steps: () => this._firstSteps(model), myself: () => this._firstMyself(model) }, iconUrl(import.meta.url)),
    );
  }

  _firstSteps(model) {
    navigateTo(`${tabPath(this._route?.prefix, 'setup')}/steps/${model.target}`);
  }

  /** "Do it myself": an administrator stores that the setup is done; then the overview. */
  async _firstMyself(model) {
    const overview = `${tabPath(this._route?.prefix, 'setup')}/overview`;
    if (!model.admin) {
      navigateTo(overview);
      return;
    }
    try {
      await this._stepsLib.sendCommand(this._hass, { type: `${DOMAIN}/setup/save`, done: true });
    } catch (error) {
      console.error('cunning-plan-panel: the setup could not be stored', error);
      return;
    }
    navigateTo(overview);
    this._fetchOwn();
  }

  /** Pass `hass`, `narrow` and the calendars on to Today; shown again, it catches up. */
  _updateToday(calendars) {
    const today = this._today;
    if (!today || !this._hass) return;
    today.narrow = this._narrow;
    today.quips = this._quips;
    today.hass = this._hass;
    if (calendars) today.calendars = calendars;
    const shown = this._active === 'today';
    if (shown && !this._todayShown) today.refresh?.();
    else if (!shown && this._todayShown) today.leave?.();
    this._todayShown = shown;
  }

  _renderFrame() {
    const lang = panelLanguage(this._hass);
    // No "New event" and no number on a tab while there is no calendar at all.
    // Waiting or switched off: the head with the menu button, nothing else.
    const open = pageAccess(this._config, this._hass) === 'on';
    const canAdd = open && Boolean(this._card?.canAdd) && !noCalendarAtAll(this._config);
    const layout = frameLayout({
      narrow: this._narrow,
      tabs: open ? this._tabs : [],
      active: this._active,
      canAdd,
      covering: Boolean(this._card?.covering),
    });
    this.classList?.toggle('dark', isDark(this._hass));
    if (!this._root) return;
    this._shell.className = [
      this._narrow && 'narrow',
      layout.bar && 'has-bar',
      layout.fab && 'has-fab',
    ]
      .filter(Boolean)
      .join(' ');
    // On its way to the standard calendar nothing of this page shows.
    this._frame.hidden = this._offAtCalendar();
    // One value for head and content, so both change together with the tab.
    this._frame.style?.setProperty?.('--page-width', pageWidth(this._tabs, this._active));
    this._menu.hass = this._hass;
    this._menu.narrow = this._narrow;
    this._menu.hidden = !layout.menu;
    this._renderTabs(lang);
    this._tablist.hidden = !(layout.headTabs || layout.bar);
    const label = panelText(lang, 'new_event');
    this._mainButton._text.textContent = label;
    this._mainButton.setAttribute('aria-label', label);
    this._mainButton.setAttribute('title', label);
    this._mainButton.hidden = !(layout.mainButton || layout.fab);
  }

  /** Pass `hass` and `narrow` on, and the calendars once they are known. */
  _updateCard(calendars) {
    const card = this._card;
    if (!card || !this._hass) return;
    if (this._pageNarrow !== this._narrow || this._pageQuips !== this._quips) {
      this._pageNarrow = this._narrow;
      this._pageQuips = this._quips;
      card.page = { narrow: this._narrow, ...(this._quips && { quips: true }) };
    }
    card.hass = this._hass;
    // The search only for a user who gets the page, on its address (#225).
    const access = pageAccess(this._config, this._hass);
    card.search = access === 'on' && this._active === 'calendar' && isSearchRoute(this._route);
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
