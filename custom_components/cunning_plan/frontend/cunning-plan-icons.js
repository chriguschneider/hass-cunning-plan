// The symbol of Cunning Plan in Home Assistant's sidebar (ADR-0010, #139): an
// icon set of its own, cunning_plan:cunning_plan. Loaded on every page of the
// frontend, before the sidebar draws, so it imports nothing. Besides the set
// it sends the browser's hidden pages to the server once (#204).

export const ICON_SET = 'cunning_plan';
// repo-standard docs/icons/sidebar/cunning-plan.svg (tests/fixtures).
export const ICONS = {
  cunning_plan: {
    path: 'M17.8 19.4C17.8 19.82 17.69 20.24 17.48 20.6C17.27 20.96 16.96 21.27 16.6 21.48C16.24 21.69 15.82 21.8 15.4 21.8L4.4 21.8C3.98 21.8 3.56 21.69 3.2 21.48C2.84 21.27 2.53 20.96 2.32 20.6C2.11 20.24 2 19.82 2 19.4L2 11.2L17.8 11.2L17.8 19.4ZM17.65 8.06C17.75 8.33 17.8 8.61 17.8 8.9L17.8 10L2 10L2 8.9C2 8.61 2.05 8.33 2.15 8.06L2.6 2.3Q2.69 1.78 2.96 1.66Q3.27 1.53 3.8 1.9L8.85 6.5L10.95 6.5L16 1.9Q16.53 1.53 16.84 1.66Q17.11 1.78 17.2 2.3L17.65 8.06ZM18.7 21.5L18.7 15C18.89 14.83 19.07 14.64 19.24 14.43Q19.31 14.47 19.39 14.49L23.16 15.33C23.2 19 21.76 21.5 18.7 21.5ZM6.87 17.75Q6.74 17.7 6.6 17.7Q6.46 17.7 6.34 17.75Q6.21 17.8 6.11 17.9Q6.01 18 5.95 18.13Q5.9 18.26 5.9 18.4Q5.9 18.54 5.95 18.66Q6 18.79 6.1 18.89Q6.2 18.99 6.33 19.05Q10.6 20.84 13.33 17.66Q13.42 17.55 13.47 17.42Q13.51 17.29 13.5 17.15Q13.49 17.01 13.42 16.88Q13.36 16.76 13.26 16.67Q13.15 16.58 13.02 16.53Q12.89 16.49 12.75 16.5Q12.61 16.51 12.48 16.58Q12.36 16.64 12.27 16.74Q10.2 19.16 6.87 17.75ZM23.11 14.29L19.82 13.56C20.19 12.9 20.53 12.1 20.9 11.1C21.3 10.2 22.3 10.2 22.6 11.2C22.86 12.28 23.03 13.32 23.11 14.29ZM4.6 13C4.49 13.35 4.48 13.72 4.57 14.08C4.65 14.44 4.83 14.77 5.08 15.03C5.33 15.3 5.65 15.49 6 15.6C6.35 15.71 6.72 15.72 7.08 15.63C7.44 15.55 7.77 15.37 8.03 15.12C8.3 14.87 8.49 14.55 8.6 14.2L4.6 13ZM11.77 15.12C12.03 15.37 12.36 15.55 12.72 15.63C13.08 15.72 13.45 15.71 13.8 15.6C14.15 15.49 14.47 15.3 14.72 15.03C14.97 14.77 15.15 14.44 15.23 14.08C15.32 13.72 15.31 13.35 15.2 13L11.2 14.2C11.31 14.55 11.5 14.87 11.77 15.12Z',
  },
};
// Any symbol the frontend has: only drawn for a moment, to draw the entry again.
const STOCK_ICON = 'mdi:calendar-check';

// An unknown name draws nothing: ha-icon reads the fields of what it gets,
// and undefined would be an error in the console.
export const getIcon = async (name) => ICONS[name] ?? {};

// When this module comes after the sidebar, the entry is drawn empty already
// and Home Assistant does not ask again; a changed icon makes it ask. Both
// steps are needed: setting the same name again changes nothing.
export async function redrawEntry(doc) {
  const icon = doc?.querySelector?.('home-assistant')?.shadowRoot
    ?.querySelector?.('home-assistant-main')?.shadowRoot
    ?.querySelector?.('ha-sidebar')?.shadowRoot
    ?.querySelector?.('#sidebar-panel-cunning_plan ha-icon');
  if (!icon) return;
  const name = icon.icon;
  icon.icon = STOCK_ICON;
  await icon.updateComplete;
  icon.icon = name;
}

export function install(win) {
  // The sets of other integrations stay.
  win.customIcons = win.customIcons ?? {};
  win.customIcons[ICON_SET] = { getIcon };
  return redrawEntry(win.document);
}

// Who sees the page (#204): while the server keeps no list of hidden pages
// for this user, the sidebar uses the browser's own one. The server needs it
// to take our entry out without bringing the others back.
export const ENTRY_MESSAGE = 'cunning_plan/entry';
export const SEND_TRIES = 20;
export const SEND_WAIT_MS = 500;

/** The browser's own hidden pages, `[]` when missing or not valid. */
export function knownHidden(storage) {
  try {
    const value = JSON.parse(storage?.getItem?.('sidebarHiddenPanels') ?? '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * Send the browser's list once, as soon as the frontend has its connection;
 * after `tries` attempts give up quietly. True once sent.
 */
export async function sendKnown(win, { tries = SEND_TRIES, wait = SEND_WAIT_MS, sleep = pause } = {}) {
  const doc = win?.document;
  if (!doc) return false;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const app = doc.querySelector?.('home-assistant')?.hass;
    if (typeof app?.callWS === 'function') {
      try {
        await app.callWS({ type: ENTRY_MESSAGE, known: knownHidden(win.localStorage) });
      } catch {
        // An older server or none loaded: nothing to do.
      }
      return true;
    }
    if (attempt + 1 < tries) await sleep(wait);
  }
  return false;
}

install(globalThis);
sendKnown(globalThis);
