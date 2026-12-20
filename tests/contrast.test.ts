// WCAG 2.x contrast of the text and fill pairs the screens use, in both modes (AA: 4.5:1 for text), read from the
// tokens in index.css. scripts/ledger_contrast.py checks the accent against the shared Ledger table.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const block = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));
const tokens = (selector: string) => Object.fromEntries([...block(selector).matchAll(/--([\w-]+): (\d+) (\d+) (\d+);/g)].map(m => [m[1], [+m[2], +m[3], +m[4]]]));
const MODES = { light: tokens(':root'), dark: { ...tokens(':root'), ...tokens(":root[data-theme='dark']") } };

const lum = ([r, g, b]: number[]) => {
  const f = (c: number) => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const hex = (c: number[]) => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();

// [text, background] as the screens use them (text-muted on bg-sunken, btn-primary, text-danger on a card ...).
const PAIRS: [string, string][] = [
  ...['ink', 'muted', 'brand', 'danger'].flatMap(t => ['canvas', 'surface', 'sunken'].map(b => [t, b] as [string, string])),
  ['success', 'surface'], ['success', 'canvas'],
  ['on-brand', 'brand'], ['on-brand', 'danger'],
  ...[0, 1, 2, 3, 4, 5].map(i => ['ink', `tint-${i}`] as [string, string]),
];

describe('Ledger theme meets WCAG AA', () => {
  for (const [mode, t] of Object.entries(MODES)) {
    it(`${mode}: every text pair is at least 4.5:1`, () => {
      const failing = PAIRS.map(([a, b]) => [`${a} on ${b}`, ratio(t[a], t[b])] as const).filter(([, r]) => r < 4.5);
      expect(failing.map(([n, r]) => `${n} ${r.toFixed(2)}`)).toEqual([]);
    });
  }
  it('uses the GeoTrace accent, the Ledger neutrals and the shared error colours', () => {
    expect([hex(MODES.light.brand), hex(MODES.dark.brand)]).toEqual(['#1C64C8', '#6AA0EA']);
    expect([hex(MODES.light.danger), hex(MODES.dark.danger)]).toEqual(['#B42318', '#FF8A7A']);
    expect([hex(MODES.light.canvas), hex(MODES.light.surface), hex(MODES.light.ink)]).toEqual(['#F7F7F5', '#FFFFFF', '#16181D']);
    expect([hex(MODES.dark.canvas), hex(MODES.dark.surface)]).toEqual(['#111317', '#181B20']);
  });
});
