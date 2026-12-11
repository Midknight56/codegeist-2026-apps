// Rule 55: the small grey lines on the cards (source, stop details, the read line, the reason) are easy to read: the
// muted ink has a contrast of 7.5 to 1 or more on the card and the page, in light and dark, and no card line is under 13px.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../static/ui/src/styles.css'), 'utf8');
const blocks = css.split('}').slice(0, 2).map((b) => b); // the light and the dark variables come first
const fallback = (block: string, name: string) => {
  const m = block.match(new RegExp(`--${name}:\\s*(?:var\\(--ds-[a-z-]+,\\s*)?(#[0-9a-f]{6})`, 'i'));
  if (!m) throw new Error(`no --${name}`);
  return m[1];
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('rule 55: the small grey lines are easy to read', () => {
  it('muted ink is 7.5 to 1 or more on the card and the page, light and dark', () => {
    for (const b of blocks) {
      const muted = fallback(b, 'muted');
      for (const bg of ['card', 'bg']) expect(ratio(muted, fallback(b, bg)), `${muted} on ${bg}`).toBeGreaterThanOrEqual(7.5);
    }
  });
  it('no card line is set under 13px', () => {
    for (const sel of ['.foot', '.stop .detail', '.card .source', '.gadget .g-h']) {
      const m = css.match(new RegExp(`${sel.replace(/\./g, '\\.')}\\s*\\{[^}]*font-size:\\s*([0-9.]+)px`));
      expect(m, sel).toBeTruthy();
      expect(Number(m![1]), sel).toBeGreaterThanOrEqual(13);
    }
  });
  // still 21 showed a long one-word title (check_all_foreign_keys_valid) running out of its card at 300 pixels
  it('a long word in a gadget title breaks inside the card', () => {
    expect(css).toMatch(/\.gadget \.g-row \.title\s*\{[^}]*overflow-wrap:\s*anywhere/);
  });
});
