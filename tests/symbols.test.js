// Symbol and color pickers (issue #120): search, order, keys, contrast.
import { describe, expect, it, vi } from 'vitest';
import {
  COLORS,
  SYMBOL_GROUPS,
  contrastWithWhite,
  flatSymbols,
  isPresetColor,
  nextIndex,
  normalize,
  renderColorPicker,
  renderSymbolPicker,
  symbolGroups,
} from '../custom_components/cunning_plan/frontend/cunning-plan-symbols.js';

function fakeDocument() {
  const createElement = (tag) => ({
    tagName: tag,
    className: '',
    children: [],
    attributes: {},
    style: { setProperty() {} },
    text: undefined,
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    get textContent() {
      return this.text ?? this.children.map((c) => c.textContent).join('');
    },
    set textContent(value) {
      this.text = String(value);
      this.children = [];
    },
  });
  return { createElement };
}
const walk = (node) => [node, ...node.children.flatMap(walk)];
const names = (groups) => flatSymbols(groups).map((i) => i.name);
const TOTAL = SYMBOL_GROUPS.flatMap((g) => g.icons).length;

describe('symbol list', () => {
  it('has the eight groups and every icon once', () => {
    expect(SYMBOL_GROUPS).toHaveLength(8);
    const all = SYMBOL_GROUPS.flatMap((g) => g.icons.map((i) => i.name));
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(116);
  });

  it('gives every icon two to four search words per language', () => {
    for (const icon of SYMBOL_GROUPS.flatMap((g) => g.icons)) {
      for (const lang of ['en', 'de']) {
        expect(icon.words[lang].length, icon.name).toBeGreaterThanOrEqual(2);
        expect(icon.words[lang].length, icon.name).toBeLessThanOrEqual(4);
      }
    }
  });
});

describe('symbol search', () => {
  it('finds all balls', () => {
    const found = names(symbolGroups('ball'));
    for (const n of ['soccer', 'basketball', 'volleyball', 'tennis', 'baseball', 'bowling']) {
      expect(found).toContain(`mdi:${n}`);
    }
  });

  it('finds swim by the German word', () => {
    expect(names(symbolGroups('schwimmen'))).toContain('mdi:swim');
  });

  it('ignores case and accents', () => {
    expect(names(symbolGroups('BALL'))).toEqual(names(symbolGroups('ball')));
    expect(names(symbolGroups('Fußball'))).toContain('mdi:soccer');
    expect(names(symbolGroups('Müll'))).toContain('mdi:trash-can');
    expect(names(symbolGroups('muell'))).toContain('mdi:trash-can');
    expect(normalize('Café')).toBe('cafe');
  });

  it('finds by heading', () => {
    expect(names(symbolGroups('Gesundheit'))).toContain('mdi:pill');
  });

  it('returns nothing for nonsense', () => {
    expect(symbolGroups('xyzzyq')).toEqual([]);
  });

  it('offers exactly a full icon name', () => {
    const groups = symbolGroups('mdi:sail-boat');
    expect(names(groups)).toEqual(['mdi:sail-boat']);
    expect(flatSymbols(groups)[0].custom).toBe(true);
  });
});

describe('symbol order', () => {
  it('shows all groups, the chosen icon group first', () => {
    const groups = symbolGroups('', 'mdi:pill');
    expect(groups[0].key).toBe('health');
    expect(groups).toHaveLength(SYMBOL_GROUPS.length);
  });

  it('shows an unknown chosen icon first', () => {
    const groups = symbolGroups('', 'mdi:sail-boat');
    expect(groups[0].key).toBe('chosen');
    expect(names(groups)[0]).toBe('mdi:sail-boat');
    expect(groups).toHaveLength(SYMBOL_GROUPS.length + 1);
  });
});

describe('colors', () => {
  it('has ten swatches, each at least 4:1 against white', () => {
    expect(COLORS).toHaveLength(10);
    for (const c of COLORS) expect(contrastWithWhite(c.hex), c.hex).toBeGreaterThanOrEqual(4);
  });

  it('names every color in both languages', () => {
    for (const c of COLORS) {
      expect(c.name.en).toBeTruthy();
      expect(c.name.de).toBeTruthy();
    }
  });

  it('knows preset colors', () => {
    expect(isPresetColor('#C62828')).toBe(true);
    expect(isPresetColor('#123456')).toBe(false);
  });
});

describe('keys', () => {
  it('moves and wraps', () => {
    expect(nextIndex('ArrowRight', 9, 10)).toBe(0);
    expect(nextIndex('ArrowLeft', 0, 10)).toBe(9);
    expect(nextIndex('ArrowDown', 1, 20, 6)).toBe(7);
    expect(nextIndex('ArrowUp', 2, 20, 6)).toBe(0);
    expect(nextIndex('Home', 5, 10)).toBe(0);
    expect(nextIndex('End', 5, 10)).toBe(9);
    expect(nextIndex('a', 5, 10)).toBeNull();
  });
});

describe('render', () => {
  it('renders a radiogroup that reports the tapped icon', () => {
    const onChange = vi.fn();
    const root = renderSymbolPicker(fakeDocument(), { value: 'mdi:pill', lang: 'de', onChange });
    const nodes = walk(root);
    expect(nodes.find((n) => n.attributes.role === 'radiogroup')).toBeTruthy();
    const buttons = nodes.filter((n) => n.attributes.role === 'radio');
    expect(buttons).toHaveLength(TOTAL);
    expect(buttons[0].attributes['data-icon']).toBe('mdi:medical-bag');
    const pill = buttons.find((b) => b.attributes['data-icon'] === 'mdi:pill');
    expect(pill.attributes['aria-checked']).toBe('true');
    expect(pill.attributes.tabindex).toBe('0');
    expect(pill.attributes.title).toBe('Medikament');
    pill.onclick();
    expect(onChange).toHaveBeenCalledWith('mdi:pill');
    buttons[0].onkeydown({ key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('mdi:doctor');
  });

  it('says so when nothing is found', () => {
    const root = renderSymbolPicker(fakeDocument(), { query: 'zzzz' });
    const empty = walk(root).find((n) => n.className === 'cp-symbol-empty');
    expect(empty.text).toBe('No symbol found');
  });

  it('renders ten swatches plus other, and reports the chosen color', () => {
    const onChange = vi.fn();
    const root = renderColorPicker(fakeDocument(), { value: '#1565c0', onChange });
    const radios = walk(root).filter((n) => n.attributes.role === 'radio');
    expect(radios).toHaveLength(11);
    expect(radios.filter((r) => r.attributes['aria-checked'] === 'true')).toHaveLength(1);
    radios[1].onclick();
    expect(onChange).toHaveBeenCalledWith('#c62828');
    radios[9].onkeydown({ key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('#c2185b');
  });

  it('shows a stored color outside the ten under Other', () => {
    const root = renderColorPicker(fakeDocument(), { value: '#123456' });
    const radios = walk(root).filter((n) => n.attributes.role === 'radio');
    const checked = radios.filter((r) => r.attributes['aria-checked'] === 'true');
    expect(checked).toHaveLength(1);
    expect(checked[0].attributes['data-color']).toBe('other');
  });
});
