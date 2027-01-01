// Symbol and color pickers for the settings (issue #120, ADR-0006, ADR-0010).
//
// Two building blocks in their own file, used for types, calendars and the
// new event. Plain ES module, no build step; the pure helpers are exported so
// vitest can test them in Node. Nothing here loads Home Assistant's own icon
// picker: the list below is curated, and every name was checked against the
// icons shipped with Home Assistant 2026.10 (hass_frontend/static/mdi,
// version 7.4.47); tests/test_symbols.py repeats that check.

// One row per icon: name | English name | German name | English search words
// | German search words.
const GROUP_DATA = [
  ['sport', 'Sport', 'Sport', [
    'soccer|Soccer|Fussball|football ball|fussball ball kicken',
    'basketball|Basketball|Basketball|ball basket hoop|ball korb',
    'volleyball|Volleyball|Volleyball|ball beach net|ball netz',
    'tennis|Tennis|Tennis|ball racket|ball schlaeger',
    'badminton|Badminton|Badminton|shuttlecock racket|federball schlaeger',
    'table-tennis|Table tennis|Tischtennis|ping pong ball|pingpong ball tischtennis',
    'baseball|Baseball|Baseball|ball bat|ball schlaeger',
    'hockey-sticks|Hockey|Hockey|puck stick|eishockey schlaeger',
    'golf|Golf|Golf|ball club|ball schlaeger',
    'swim|Swimming|Schwimmen|swimmer water|schwimmer wasser',
    'pool|Pool|Schwimmbad|swimming water|baden wasser',
    'karate|Martial arts|Kampfsport|judo kick|karate judo',
    'gymnastics|Gymnastics|Turnen|acrobat floor|geraetturnen akrobatik',
    'bike|Cycling|Radfahren|bicycle ride|velo fahrrad',
    'ski|Skiing|Skifahren|snow winter|schnee winter',
    'skateboard|Skateboard|Skateboard|skate board|rollbrett skaten',
    'run|Running|Laufen|jog sprint|joggen rennen',
    'hiking|Hiking|Wandern|walk trail|spazieren wanderung',
    'yoga|Yoga|Yoga|stretch relax|dehnen entspannung',
    'rowing|Rowing|Rudern|boat paddle|boot paddel',
    'horse-human|Riding|Reiten|horse pony|pferd pony',
    'dance-ballroom|Dancing|Tanzen|dance ballroom|tanz ballett',
    'dumbbell|Weights|Krafttraining|gym fitness|fitness gewichte',
    'bowling|Bowling|Bowling|pins ball|kegeln ball',
    'trophy|Trophy|Pokal|win tournament|turnier sieg',
  ]],
  ['school', 'School and work', 'Schule und Arbeit', [
    'school|School|Schule|class lesson|klasse unterricht',
    'book-open-variant|Book|Buch|read reading|lesen lektuere',
    'bookshelf|Library|Bibliothek|books shelf|buecher regal',
    'pencil|Pencil|Bleistift|write homework|schreiben hausaufgaben',
    'calculator|Calculator|Taschenrechner|math maths|mathe rechnen',
    'flask|Science|Naturwissenschaft|chemistry lab|chemie labor',
    'palette|Art|Kunst|paint drawing|malen zeichnen',
    'briefcase|Work|Arbeit|job office|beruf buero',
    'laptop|Laptop|Laptop|computer notebook|computer rechner',
    'account-group|Meeting|Besprechung|group people team|gruppe leute team',
    'presentation|Presentation|Präsentation|slides talk|vortrag folien',
    'certificate|Certificate|Zeugnis|diploma exam|diplom pruefung',
  ]],
  ['music', 'Music and leisure', 'Musik und Freizeit', [
    'music|Music|Musik|note song|lied note',
    'piano|Piano|Klavier|keys keyboard|tasten klavierstunde',
    'guitar-acoustic|Guitar|Gitarre|strings music|saiten gitarrenstunde',
    'violin|Violin|Geige|strings orchestra|violine orchester',
    'trumpet|Trumpet|Trompete|brass band|blech blasmusik',
    'microphone|Microphone|Mikrofon|sing choir|singen chor',
    'music-clef-treble|Music lesson|Musikstunde|clef notes|notenschluessel noten',
    'movie-open|Movie|Film|cinema video|kino video',
    'theater|Theater|Theater|stage drama|buehne schauspiel',
    'gamepad-variant|Gaming|Spielen|game console|videospiel konsole',
    'puzzle|Puzzle|Puzzle|game jigsaw|spiel raetsel',
    'camera|Camera|Kamera|photo picture|foto fotografie',
    'chess-knight|Chess|Schach|board game|brettspiel spiel',
    'teddy-bear|Toy|Spielzeug|teddy play|teddy spielen',
  ]],
  ['home', 'Home', 'Zuhause', [
    'home|Home|Zuhause|house flat|haus wohnung',
    'broom|Sweeping|Putzen|clean sweep|fegen reinigen',
    'washing-machine|Laundry|Wäsche|washing machine|waschmaschine waschen',
    'dishwasher|Dishwasher|Geschirrspüler|dishes kitchen|geschirr spuelen',
    'vacuum|Vacuum|Staubsauger|clean hoover|saugen putzen',
    'robot-vacuum|Robot vacuum|Saugroboter|vacuum clean|staubsauger roboter',
    'robot-mower|Robot mower|Mähroboter|lawn garden|rasen garten',
    'mower|Mowing|Rasenmähen|lawn grass garden|rasen gras garten',
    'flower|Flower|Blume|garden plant|garten pflanze',
    'watering-can|Watering|Giessen|garden plants|garten pflanzen',
    'fire|Fire|Feuer|fireplace heating|kamin heizen',
    'radiator|Radiator|Heizung|heating warm|heizen waerme',
    'tools|Repair|Reparatur|tools fix|werkzeug reparieren',
    'recycle|Recycling|Recycling|waste sorting|abfall entsorgung',
    'trash-can|Trash|Müll|garbage bin|abfall tonne',
    'lightbulb|Light|Licht|lamp bulb|lampe birne',
    'package-variant|Parcel|Paket|delivery mail|lieferung post',
  ]],
  ['day', 'Day', 'Tag', [
    'alarm|Alarm|Wecker|wake up clock|aufstehen uhr',
    'bed|Bed|Bett|bedtime night|schlafenszeit nacht',
    'sleep|Sleep|Schlaf|sleeping night|schlafen nacht',
    'weather-night|Night|Nacht|moon dark|mond dunkel',
    'weather-sunny|Day|Sonne|sun morning|sonnig morgen',
    'shower|Shower|Dusche|wash bath|duschen waschen',
    'toothbrush|Toothbrush|Zahnbürste|teeth brush|zaehne putzen',
    'silverware-fork-knife|Meal|Essen|eat dinner lunch|mittagessen abendessen',
    'coffee|Coffee|Kaffee|break tea|pause tee',
    'food-apple|Snack|Znüni|fruit apple|obst apfel',
    'walk|Walk|Spaziergang|stroll outside|spazieren gehen',
    'home-export-outline|Leave home|Aus dem Haus|depart out|weggehen verlassen',
    'home-import-outline|Come home|Nach Hause|arrive in|heimkommen ankommen',
  ]],
  ['health', 'Health', 'Gesundheit', [
    'medical-bag|Medical|Medizin|first aid|erste hilfe arzttasche',
    'doctor|Doctor|Arzt|physician check-up|doktor kontrolle',
    'tooth-outline|Dentist|Zahnarzt|tooth teeth|zahn zaehne',
    'pill|Medicine|Medikament|pills tablet|tabletten pille',
    'heart-pulse|Heart|Herzfrequenz|pulse health|puls gesundheit',
    'glasses|Glasses|Brille|optician eyes|optiker augen',
    'needle|Vaccination|Impfung|injection shot|spritze impfen',
    'hospital-building|Hospital|Spital|clinic emergency|klinik krankenhaus',
  ]],
  ['travel', 'On the way', 'Unterwegs', [
    'car|Car|Auto|drive vehicle|fahren wagen',
    'bus|Bus|Bus|public transport|oev schulbus',
    'train|Train|Zug|railway rail|bahn eisenbahn',
    'airplane|Airplane|Flugzeug|flight fly|flug fliegen',
    'bicycle|Bicycle|Fahrrad|bike ride|velo radeln',
    'bag-suitcase|Luggage|Gepäck|suitcase trip|koffer reise',
    'beach|Beach|Strand|holiday vacation|ferien urlaub',
    'tent|Camping|Zelten|tent outdoor|zelt lager',
    'map-marker|Place|Ort|location pin|standort stecknadel',
    'gas-station|Fuel|Tanken|petrol gas|benzin tankstelle',
  ]],
  ['people', 'People and occasions', 'Menschen und Anlässe', [
    'account|Person|Person|user human|mensch benutzer',
    'human-male-child|Child|Kind|kid boy|junge bub',
    'baby-carriage|Baby|Baby|pram infant|kinderwagen saeugling',
    'cake-variant|Birthday|Geburtstag|cake party|kuchen torte',
    'gift|Gift|Geschenk|present birthday|geschenk bescherung',
    'party-popper|Party|Party|celebration event|feier fest',
    'balloon|Balloon|Ballon|party birthday|luftballon fest',
    'heart|Heart|Herz|love favorite|liebe lieblings',
    'phone|Phone|Telefon|call mobile|anruf anrufen',
    'dog|Dog|Hund|pet walk|haustier gassi',
    'cat|Cat|Katze|pet animal|haustier kater',
    'paw|Pet|Haustier|paw animal|pfote tier',
    'cart|Shopping|Einkaufen|groceries cart|einkauf laden',
    'content-cut|Haircut|Haarschnitt|barber hairdresser|coiffeur friseur',
    'church|Church|Kirche|religion service|gottesdienst religion',
    'star|Star|Stern|favorite important|favorit wichtig',
    'calendar|Calendar|Kalender|date appointment|datum termin',
  ]],
];

const words = (s) => s.split(' ').filter(Boolean);

/** The curated groups: `{ key, title: {en, de}, icons: [{ name, label, words }] }`. */
export const SYMBOL_GROUPS = Object.freeze(
  GROUP_DATA.map(([key, en, de, rows]) => ({
    key,
    title: { en, de },
    icons: rows.map((row) => {
      const [name, labelEn, labelDe, wordsEn, wordsDe] = row.split('|');
      return {
        name: `mdi:${name}`,
        label: { en: labelEn, de: labelDe },
        words: { en: words(wordsEn), de: words(wordsDe) },
      };
    }),
  })),
);

// Hex values and names from issue #120. Each is dark enough for white text.
export const COLORS = Object.freeze([
  { hex: '#c2185b', name: { en: 'Pink', de: 'Pink' } },
  { hex: '#c62828', name: { en: 'Red', de: 'Rot' } },
  { hex: '#d84315', name: { en: 'Orange', de: 'Orange' } },
  { hex: '#b26a00', name: { en: 'Amber', de: 'Bernstein' } },
  { hex: '#2e7d32', name: { en: 'Green', de: 'Grün' } },
  { hex: '#00796b', name: { en: 'Teal', de: 'Petrol' } },
  { hex: '#1565c0', name: { en: 'Blue', de: 'Blau' } },
  { hex: '#5e4bb5', name: { en: 'Purple', de: 'Violett' } },
  { hex: '#6d4c41', name: { en: 'Brown', de: 'Braun' } },
  { hex: '#546e7a', name: { en: 'Gray', de: 'Grau' } },
]);

export const SYMBOL_TEXTS = Object.freeze({
  en: {
    search: 'Search symbols, for example ball',
    other: 'Other',
    otherColor: 'Other color',
    nothing: 'No symbol found',
    symbols: 'Symbols',
    colors: 'Colors',
  },
  de: {
    search: 'Symbole suchen, zum Beispiel Ball',
    other: 'Andere',
    otherColor: 'Andere Farbe',
    nothing: 'Kein Symbol gefunden',
    symbols: 'Symbole',
    colors: 'Farben',
  },
});

const lang2 = (lang) => (lang === 'de' || String(lang).startsWith('de') ? 'de' : 'en');

/** Lower case, without accents; umlauts also match their two-letter form. */
export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

const FULL_NAME = /^[a-z0-9_]+:[a-z0-9_-]+$/;

/** True for an icon name such as `mdi:sail-boat`. */
export function isFullIconName(text) {
  return FULL_NAME.test(normalize(text));
}

function haystack(icon, group) {
  return normalize(
    [
      icon.name,
      icon.label.en,
      icon.label.de,
      group.title.en,
      group.title.de,
      ...icon.words.en,
      ...icon.words.de,
    ].join(' '),
  );
}

const known = (name) => SYMBOL_GROUPS.some((g) => g.icons.some((i) => i.name === name));

/**
 * The groups to show. Without a query: all groups, the chosen icon's group
 * first, and a chosen icon that is not in the list as a group of its own
 * (`key: 'chosen'`, no title) before them. With a query: the matching icons,
 * one group per heading that has a match. A full icon name offers exactly
 * that icon (`custom: true`, for the preview).
 */
export function symbolGroups(query = '', chosen = '') {
  const q = normalize(query);
  if (q && isFullIconName(q)) {
    return [{ key: 'custom', title: null, icons: [{ name: q, label: { en: q, de: q }, words: { en: [], de: [] }, custom: true }] }];
  }
  let groups = SYMBOL_GROUPS;
  if (q) {
    const tokens = q.split(/\s+/);
    groups = SYMBOL_GROUPS.map((g) => ({
      ...g,
      icons: g.icons.filter((i) => {
        const h = haystack(i, g);
        return tokens.every((tok) => h.includes(tok));
      }),
    })).filter((g) => g.icons.length);
    return groups;
  }
  const first = groups.find((g) => g.icons.some((i) => i.name === chosen));
  const ordered = first ? [first, ...groups.filter((g) => g !== first)] : [...groups];
  if (chosen && !known(chosen)) {
    ordered.unshift({
      key: 'chosen',
      title: null,
      icons: [{ name: chosen, label: { en: chosen, de: chosen }, words: { en: [], de: [] }, custom: true }],
    });
  }
  return ordered;
}

/** Icons of `symbolGroups` in reading order (the order of the arrow keys). */
export function flatSymbols(groups) {
  return groups.flatMap((g) => g.icons);
}

// --- Colors ----------------------------------------------------------------

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG contrast ratio of a `#rrggbb` color against white. */
export function contrastWithWhite(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const lum = 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  return 1.05 / (lum + 0.05);
}

/** True when `hex` is one of the ten swatches (case-insensitive). */
export function isPresetColor(hex) {
  return COLORS.some((c) => c.hex === String(hex ?? '').toLowerCase());
}

export function colorName(hex, lang = 'en') {
  const c = COLORS.find((x) => x.hex === String(hex ?? '').toLowerCase());
  return c ? c.name[lang2(lang)] : String(hex ?? '');
}

/**
 * The next index for an arrow key in a radiogroup of `count` items, wrapping
 * around; `null` for any other key. `columns` makes up/down move by a row.
 */
export function nextIndex(key, index, count, columns = 1) {
  if (!count) return null;
  const wrap = (i) => ((i % count) + count) % count;
  switch (key) {
    case 'ArrowRight':
      return wrap(index + 1);
    case 'ArrowLeft':
      return wrap(index - 1);
    case 'ArrowDown':
      return Math.min(index + columns, count - 1);
    case 'ArrowUp':
      return Math.max(index - columns, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

// --- DOM -------------------------------------------------------------------
// The builders take the document as an argument so tests can pass a fake.
// All text goes through textContent, never innerHTML.

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setStyle(node, props) {
  for (const [name, value] of Object.entries(props)) {
    if (node.style.setProperty) node.style.setProperty(name, value);
    else node.style[name] = value;
  }
}

/** Styles for both pickers; the host puts them into its shadow root. */
export const SYMBOL_STYLES = `
.cp-symbols { display: flex; flex-direction: column; gap: 8px; }
.cp-symbols input[type=search] { min-height: 44px; box-sizing: border-box; padding: 0 12px; font: inherit; }
.cp-symbol-box { max-height: 280px; overflow-y: auto; }
.cp-symbol-heading { margin: 8px 0 4px; font-size: 0.85em; color: var(--secondary-text-color); }
.cp-symbol-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(max(48px, calc((100% - 24px) / 7)), 1fr)); gap: 4px; }
.cp-symbol { min-width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: var(--primary-text-color); cursor: pointer; display: flex; align-items: center; justify-content: center; }
.cp-symbol[aria-checked=true] { color: #fff; background: var(--cp-chosen-color, var(--primary-color)); }
.cp-symbol-empty { padding: 12px; color: var(--secondary-text-color); }
.cp-colors { display: flex; flex-wrap: wrap; gap: 0; }
.cp-color { width: 44px; height: 44px; border: 0; background: transparent; padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.cp-swatch { width: 28px; height: 28px; border-radius: 50%; display: block; box-sizing: border-box; }
.cp-color[aria-checked=true] .cp-swatch { outline: 2px solid var(--cp-ring); outline-offset: 2px; }
.cp-color-other { position: relative; }
.cp-color-other input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
`;

/** How many symbols stand in one row as drawn; 6 where nothing is laid out. */
function columnsOf(button) {
  const row = Array.from(button.parentElement?.children ?? []);
  const count = row.filter((other) => other.offsetTop === row[0].offsetTop).length;
  return row.length && row[0].offsetTop !== undefined && count ? count : 6;
}

/**
 * The symbol picker: a search field and a scrolling `radiogroup` of icons.
 * `options`: `{ value, color, lang, query, headings, onChange(name), onSearch(query) }`.
 * Returns the root node; the host rebuilds it with a new `query`/`value`
 * after a callback (no state is kept in here).
 */
export function renderSymbolPicker(doc, options = {}) {
  const lang = lang2(options.lang ?? 'en');
  const texts = SYMBOL_TEXTS[lang];
  const { value = '', color = '', query = '', headings = true } = options;
  const root = el(doc, 'div', 'cp-symbols');
  if (color) setStyle(root, { '--cp-chosen-color': color });

  const search = el(doc, 'input', 'cp-symbol-search');
  search.setAttribute('type', 'search');
  search.setAttribute('placeholder', texts.search);
  search.setAttribute('aria-label', texts.search);
  search.value = query;
  search.oninput = () => options.onSearch?.(search.value);
  root.appendChild(search);

  const groups = symbolGroups(query, value);
  const icons = flatSymbols(groups);
  const box = el(doc, 'div', 'cp-symbol-box');
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', texts.symbols);
  if (!icons.length) box.appendChild(el(doc, 'div', 'cp-symbol-empty', texts.nothing));
  const buttons = [];
  let grid = null;
  for (const group of groups) {
    // A chosen symbol from outside the list leads the first group instead of
    // taking a row of its own; without headings all groups are one grid, so
    // every row is full.
    const joins = grid !== null;
    if (!joins) {
      if (group.title && headings) box.appendChild(el(doc, 'div', 'cp-symbol-heading', group.title[lang]));
      grid = el(doc, 'div', 'cp-symbol-grid');
      box.appendChild(grid);
    }
    for (const icon of group.icons) {
      const b = el(doc, 'button', 'cp-symbol');
      const label = icon.label[lang];
      b.setAttribute('type', 'button');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', icon.name === value ? 'true' : 'false');
      b.setAttribute('aria-label', label);
      b.setAttribute('title', label);
      b.setAttribute('data-icon', icon.name);
      const glyph = el(doc, 'ha-icon');
      glyph.setAttribute('icon', icon.name);
      b.appendChild(glyph);
      buttons.push(b);
      grid.appendChild(b);
    }
    if (group.key !== 'chosen' && headings) grid = null;
  }
  // Roving tabindex: the chosen icon, else the first, is the one tab stop.
  const stop = Math.max(0, icons.findIndex((i) => i.name === value));
  buttons.forEach((b, i) => {
    b.setAttribute('tabindex', i === stop ? '0' : '-1');
    b.onclick = () => options.onChange?.(icons[i].name);
    b.onkeydown = (ev) => {
      const next = nextIndex(ev.key, i, buttons.length, columnsOf(b));
      if (next === null) return;
      ev.preventDefault?.();
      buttons[next].focus?.();
      options.onChange?.(icons[next].name);
    };
  });
  root.appendChild(box);
  return root;
}

/**
 * The color picker: ten round swatches and "Other" (the browser's color
 * field), as a `radiogroup`. `options`: `{ value, lang, onChange(hex) }`.
 * A stored color outside the ten shows as chosen under "Other".
 */
export function renderColorPicker(doc, options = {}) {
  const lang = lang2(options.lang ?? 'en');
  const texts = SYMBOL_TEXTS[lang];
  const value = String(options.value ?? '').toLowerCase();
  const root = el(doc, 'div', 'cp-colors');
  root.setAttribute('role', 'radiogroup');
  root.setAttribute('aria-label', texts.colors);

  const buttons = [];
  const choose = (i) => options.onChange?.(COLORS[i].hex);
  COLORS.forEach((c, i) => {
    const b = el(doc, 'button', 'cp-color');
    b.setAttribute('type', 'button');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', c.hex === value ? 'true' : 'false');
    b.setAttribute('aria-label', c.name[lang]);
    b.setAttribute('title', c.name[lang]);
    b.setAttribute('data-color', c.hex);
    const dot = el(doc, 'span', 'cp-swatch');
    setStyle(dot, { background: c.hex });
    setStyle(b, { '--cp-ring': c.hex });
    b.appendChild(dot);
    b.onclick = () => choose(i);
    buttons.push(b);
    root.appendChild(b);
  });

  const custom = value && !isPresetColor(value);
  const other = el(doc, 'label', 'cp-color cp-color-other');
  other.setAttribute('role', 'radio');
  other.setAttribute('aria-checked', custom ? 'true' : 'false');
  other.setAttribute('aria-label', texts.otherColor);
  other.setAttribute('title', texts.other);
  other.setAttribute('data-color', 'other');
  const dot = el(doc, 'span', 'cp-swatch');
  setStyle(
    dot,
    custom
      ? { background: value }
      : { background: 'conic-gradient(#c62828, #b26a00, #2e7d32, #1565c0, #5e4bb5, #c62828)' },
  );
  setStyle(other, { '--cp-ring': custom ? value : 'currentColor' });
  other.appendChild(dot);
  const input = el(doc, 'input');
  input.setAttribute('type', 'color');
  input.setAttribute('aria-label', texts.otherColor);
  input.value = custom ? value : '#1565c0';
  input.onchange = () => options.onChange?.(String(input.value).toLowerCase());
  other.appendChild(input);
  root.appendChild(other);

  // Roving tabindex over the ten swatches: the chosen one, else the first.
  const stop = Math.max(0, COLORS.findIndex((c) => c.hex === value));
  buttons.forEach((b, i) => {
    b.setAttribute('tabindex', custom || i !== stop ? '-1' : '0');
    b.onkeydown = (ev) => {
      const next = nextIndex(ev.key, i, buttons.length);
      if (next === null) return;
      ev.preventDefault?.();
      buttons[next].focus?.();
      choose(next);
    };
  });
  input.setAttribute('tabindex', custom ? '0' : '-1');
  return root;
}
