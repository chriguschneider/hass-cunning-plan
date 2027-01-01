// The calendar page in the sidebar (issue #110, ADR-0010). Plain ES module,
// no build step (ADR-0006). Home Assistant loads it only when the page is
// opened; it shows one cunning-plan-card in page mode.

const DOMAIN = 'cunning_plan';
const CARD_TAG = 'cunning-plan-card';
export const PANEL_TAG = 'cunning-plan-panel';
const CARD_FILENAME = 'cunning-plan-card.js';
// The head keeps this name, whatever the sidebar calls the page.
export const PAGE_TITLE = 'Cunning Plan';

/**
 * The card's address beside this module, with the same query (`?v=`). Every
 * dashboard loads the card from exactly this URL, so the browser runs the
 * module it has instead of loading the card a second time.
 */
export function cardUrl(moduleUrl) {
  const own = new URL(moduleUrl);
  const url = new URL(`./${CARD_FILENAME}`, own);
  url.search = own.search;
  return url.href;
}

/** The ids of every calendar entity in `hass.states`, as one comparable key. */
export function calendarIdsKey(hass) {
  return Object.keys(hass?.states ?? {})
    .filter((id) => id.startsWith('calendar.'))
    .sort()
    .join(',');
}

/**
 * The calendars of the page: those of cunning_plan/config (`own`) first, then
 * every other calendar entity, each group by name. A calendar hidden in the
 * entity registry is left out.
 */
export function pageCalendars(hass, own = {}) {
  const states = hass?.states ?? {};
  const registry = hass?.entities ?? {};
  const lang = hass?.locale?.language ?? hass?.language;
  const name = (id) => {
    const value = states[id]?.attributes?.friendly_name ?? own[id]?.name;
    return typeof value === 'string' && value ? value : id;
  };
  const byName = (a, b) => name(a).localeCompare(name(b), lang) || (a < b ? -1 : a > b ? 1 : 0);
  const shown = (id) => id.startsWith('calendar.') && !registry[id]?.hidden;
  const ours = Object.keys(own ?? {}).filter(shown).sort(byName);
  const mine = new Set(ours);
  const others = Object.keys(states)
    .filter((id) => shown(id) && !mine.has(id))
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

const STYLE = `
  :host {
    display: flex;
    flex-direction: column;
    min-height: 100%;
    box-sizing: border-box;
    background: var(--primary-background-color);
    /* Registered with handle_safe_area: the page keeps clear of the edges itself. */
    padding: 0 var(--safe-area-inset-right, 0px) var(--safe-area-inset-bottom, 0px)
      var(--safe-area-inset-left, 0px);
  }
  header {
    display: flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    min-height: calc(var(--header-height, 56px) + var(--safe-area-inset-top, 0px));
    padding: var(--safe-area-inset-top, 0px) 16px 0 4px;
    background: var(--app-header-background-color, var(--primary-background-color));
    color: var(--app-header-text-color, var(--primary-text-color));
    border-bottom: var(--app-header-border-bottom, none);
  }
  header h1 {
    margin: 0 0 0 12px;
    font-size: var(--ha-font-size-xl, 20px);
    font-weight: var(--ha-font-weight-normal, 400);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  :host(.narrow) header h1 { margin-left: 0; }
  ha-menu-button[hidden] { display: none; }
  main { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  main > * { flex: 1; }
`;

const Base = globalThis.HTMLElement ?? class {};

export class CunningPlanPanel extends Base {
  constructor() {
    super();
    this._hass = null;
    this._narrow = false;
    // Our calendars from cunning_plan/config; null until it answered.
    this._own = null;
    this._card = null;
    this._configKey = null;
    this._pageNarrow = null;
  }

  set hass(hass) {
    const previous = this._hass;
    this._hass = hass;
    // A calendar added or removed can be ours: ask again.
    if (calendarIdsKey(previous) !== calendarIdsKey(hass)) this._fetchOwn();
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

  // Set by Home Assistant; the page has no tabs yet, so neither is read.
  set route(value) {
    this._route = value;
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

  connectedCallback() {
    this._build();
    this._update();
  }

  _fetchOwn() {
    const hass = this._hass;
    if (!hass?.callWS) return;
    const ask = hass.callWS({ type: `${DOMAIN}/config` }).then(
      (result) => result?.calendars ?? {},
      () => this._own ?? {},
    );
    this._asking = ask;
    ask.then((own) => {
      if (this._asking !== ask) return;
      this._own = own;
      this._update();
    });
  }

  _build() {
    if (this._root) return;
    const root = (this._root = this.attachShadow({ mode: 'open' }));
    const style = document.createElement('style');
    style.textContent = STYLE;
    const header = document.createElement('header');
    this._menu = document.createElement('ha-menu-button');
    const title = document.createElement('h1');
    title.textContent = PAGE_TITLE;
    header.append(this._menu, title);
    this._main = document.createElement('main');
    root.append(style, header, this._main);
    this._loadCard();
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
    this._card = document.createElement(CARD_TAG);
    this._main.append(this._card);
    this._update();
  }

  /** Pass `hass` and `narrow` on, and the calendars once they are known. */
  _update() {
    if (this._menu) {
      this._menu.hass = this._hass;
      this._menu.narrow = this._narrow;
      this._menu.hidden = !this._narrow;
      this.classList?.toggle('narrow', this._narrow);
    }
    const card = this._card;
    if (!card || !this._hass) return;
    if (this._pageNarrow !== this._narrow) {
      this._pageNarrow = this._narrow;
      card.page = { narrow: this._narrow };
    }
    card.hass = this._hass;
    if (this._own === null) return;
    const config = pageConfig(pageCalendars(this._hass, this._own), this._narrow);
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
