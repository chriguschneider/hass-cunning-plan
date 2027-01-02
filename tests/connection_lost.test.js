// A lost connection, the first page's "Do it myself" and the pictures of
// "Who sees the page" (issue #231).
import { describe, expect, it, vi } from 'vitest';
import { TEXTS, errorText, refusedText, sendRetrying } from '../custom_components/cunning_plan/frontend/cunning-plan-card.js';
import { sendCommand, viewerRows, renderViewers } from '../custom_components/cunning_plan/frontend/cunning-plan-steps.js';

const EN = 'No connection to Home Assistant. Check whether it was saved.';
const DE = 'Keine Verbindung zu Home Assistant. Schau nach, ob es gespeichert ist.';

describe('a lost connection (#231)', () => {
  it('is said in both languages, for the number 3 and for the text', () => {
    for (const lost of [3, new Error('Connection lost'), { message: 'Connection lost' }, 'Connection lost']) {
      expect(errorText(lost, 'en')).toBe(EN);
      expect(errorText(lost, 'de')).toBe(DE);
    }
    expect(errorText(new Error('Something else'), 'en')).toBe('Something else');
    expect(errorText(4, 'en')).not.toBe(EN);
  });

  it('does not claim that nothing was saved', () => {
    const wrap = (message) => `Not saved: ${message}`;
    expect(refusedText(3, 'en', wrap)).toBe(EN);
    expect(refusedText(new Error('Something else'), 'en', wrap)).toBe('Not saved: Something else');
  });

  it('is never sent again, by any command', async () => {
    for (const lost of [3, new Error('Connection lost')]) {
      for (const type of ['cunning_plan/setup/save', 'cunning_plan/type/save', 'cunning_plan/calendar/delete', 'call_service']) {
        const sent = [];
        const send = async (msg) => {
          sent.push(msg);
          throw lost;
        };
        await expect(sendRetrying(send, { type }, { sleep: async () => {}, interval: 1 })).rejects.toBe(lost);
        expect(sent).toEqual([{ type }]);
      }
    }
  });

  it('words the hint of a new type for the calendar page', () => {
    expect(TEXTS.en.newtype_hint).toBe('Fields and "counts as done when it is over" are set in Setup on the calendar page.');
    expect(TEXTS.de.newtype_hint).toBe('Felder und «gilt als erledigt, wenn er vorbei ist» stellst du auf der Kalenderseite unter «Einrichten» ein.');
  });
});

describe('"Do it myself" sends through the shared helper (#231)', () => {
  const NOT_LOADED = { code: 'not_found', message: 'Cunning Plan is not loaded' };

  it('sends again once when the integration was reloading', async () => {
    const calls = [];
    let refused = true;
    const hass = {
      callWS: async (msg) => {
        calls.push(msg.type);
        if (msg.type === 'cunning_plan/config') return { settings: {} };
        if (refused) {
          refused = false;
          throw NOT_LOADED;
        }
        return {};
      },
    };
    await sendCommand(hass, { type: 'cunning_plan/setup/save', done: true });
    expect(calls).toEqual(['cunning_plan/setup/save', 'cunning_plan/config', 'cunning_plan/setup/save']);
  });

  it('does not send again after a lost connection', async () => {
    const callWS = vi.fn(async () => {
      throw 3;
    });
    await expect(sendCommand({ callWS }, { type: 'cunning_plan/setup/save', done: true })).rejects.toBe(3);
    expect(callWS).toHaveBeenCalledTimes(1);
  });
});

function fakeNode(tag) {
  return {
    tagName: tag,
    className: '',
    children: [],
    attributes: {},
    listeners: {},
    style: { setProperty() {} },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    addEventListener(type, fn) {
      (this.listeners[type] ??= []).push(fn);
    },
    fire(type) {
      for (const fn of this.listeners[type] ?? []) fn({ preventDefault() {} });
    },
    append(...nodes) {
      this.children.push(...nodes.filter((n) => typeof n !== 'string'));
    },
    appendChild(node) {
      this.children.push(node);
      return node;
    },
    replaceChildren(...nodes) {
      this.children = [...nodes];
    },
    textContent: '',
  };
}
const doc = { createElement: fakeNode, createElementNS: (ns, tag) => fakeNode(tag) };
const all = (node, test, found = []) => {
  if (test(node)) found.push(node);
  for (const child of node.children ?? []) all(child, test, found);
  return found;
};

describe('pictures in "Who sees the page" (#231)', () => {
  const STATES = {
    'person.alex': { attributes: { friendly_name: 'Alex', user_id: 'u-alex', entity_picture: '/local/alex.png' } },
    'person.sam': { attributes: { friendly_name: 'Sam', user_id: 'u-sam' } },
  };
  const users = [
    { id: 'u-alex', name: 'Alex', admin: false, sees: true },
    { id: 'u-sam', name: 'Sam', admin: false, sees: true },
    { id: 'u-robin', name: 'Robin', admin: true, sees: true },
  ];
  const config = { calendars: { 'calendar.alex': { name: 'Alex', person: 'person.alex', color: '#c2185b' } }, foreign: {} };
  const rings = () => {
    const rows = viewerRows(users, config, { states: STATES });
    return renderViewers(doc, { lang: 'en', rows }, () => {}).flatMap((n) => all(n, (x) => String(x.className).includes('ring')));
  };

  it('takes the picture of the person that belongs to the user', () => {
    expect(viewerRows(users, config, { states: STATES }).map((row) => row.picture)).toEqual(['/local/alex.png', null, null]);
  });

  it('draws the picture in the ring of the letter color, the letter without one', () => {
    const [alex, sam, robin] = rings();
    expect(all(alex, (n) => n.tagName === 'img')[0].attributes.src).toBe('/local/alex.png');
    expect(all(alex, (n) => n.className === 'initial')).toHaveLength(0);
    expect(all(sam, (n) => n.className === 'initial')[0]).toBeTruthy();
    expect(all(robin, (n) => n.className === 'initial')[0]).toBeTruthy();
  });

  it('goes back to the letter when the picture does not load', () => {
    const [alex] = rings();
    all(alex, (n) => n.tagName === 'img')[0].fire('error');
    expect(all(alex, (n) => n.tagName === 'img')).toHaveLength(0);
    expect(all(alex, (n) => n.className === 'initial')[0]).toBeTruthy();
  });
});
