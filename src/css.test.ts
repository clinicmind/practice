import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');

function lum(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rule = (selector: string) => {
  const m = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.:()]/g, '\\$&')}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`no rule for ${selector}`);
  return m[1];
};
const prop = (body: string, name: string) => body.match(new RegExp(`(?:^|[;\\s])${name}:\\s*([^;]+)`))?.[1].trim();
const PAPER = '#f3f5f2';
const CARD = '#ffffff';

describe('disabled buttons stay readable (WCAG AA, 4.5:1)', () => {
  test('a disabled primary button: dark text on a light pine tint, not white text faded by opacity', () => {
    const body = rule('.btn.primary:disabled');
    expect(prop(body, 'opacity')).toBeUndefined();
    expect(ratio(prop(body, 'color')!, prop(body, 'background')!)).toBeGreaterThanOrEqual(4.5);
  });
  test('any other disabled button: the text meets 4.5:1 on the paper and on a card', () => {
    const body = rule('.btn:disabled');
    expect(prop(body, 'opacity')).toBeUndefined();
    const color = prop(body, 'color')!;
    expect(ratio(color, PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(color, CARD)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Chinese: a number and a Chinese character are always separated by a space', () => {
  // Source text of the interface strings: literal digits, and template slots that hold counts.
  const SLOT = String.raw`\$\{\s*(?:n|total|met|modules|count|first|later|rate|pct|days|words|chars|correct|num|number|index|i|k)\b[^}]*\}`;
  const HAN = String.raw`[\u3400-\u9fff]`;
  const adjacent = new RegExp(`${HAN}(?:\\d|${SLOT})|(?:\\d|${SLOT})${HAN}`, 'g');
  test.each([['zh-Hant', 'i18n/zh-Hant.ts'], ['zh-Hans', 'i18n/zh-Hans.ts']] as const)('%s interface text', (_n, file) => {
    const src = readFileSync(join(__dirname, file), 'utf8');
    const lines = src.split('\n').flatMap((l, i) => (l.trim().startsWith('//') ? [] : [[i + 1, l] as const]));
    const found = lines.filter(([, l]) => { adjacent.lastIndex = 0; return adjacent.test(l); }).map(([i, l]) => `${file}:${i}: ${l.trim()}`);
    expect(found).toEqual([]);
  });

  test('on the entry page the stage name and its module count have a visible gap, not only a space character (mixed fonts shrink it)', () => {
    const body = rule('.landing-stages .stage-count');
    expect(prop(body, 'margin-inline-start')).toMatch(/^0?\.\d+em$/);
  });
});
