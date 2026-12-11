/// <reference types="node" />
// Quiet words are still words: in all three apps the grey (or soft) text reads at 7 to 1 or more on its surface,
// and the text is large: 17 px, with nothing under 14 px.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');
const colour = (css: string, name: string): string => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)![1];
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

const pairs: [string, string, [string, string][]][] = [
  ['Made By', 'made-by/static/ui/src/styles.css', [['muted', 'panel'], ['muted', 'ground']]],
  ['Cold Verdict', 'cold-verdict/static/ui/src/styles.css', [['muted', 'card'], ['muted', 'ground']]],
  ['Loan Home', 'loan-home/static/ui/src/theme.css', [['soft', 'panel'], ['soft', 'ground'], ['label-soft', 'label']]],
];

describe('quiet words can be read', () => {
  for (const [app, file, list] of pairs) {
    it(`${app}: 7 to 1 or more`, () => {
      const css = read(file);
      for (const [text, surface] of list) expect(ratio(colour(css, text), colour(css, surface)), `${text} on ${surface}`).toBeGreaterThanOrEqual(7);
    });
  }
  it('no text is smaller than 14 px, and body text is 17 px', () => {
    for (const app of ['made-by', 'cold-verdict', 'loan-home']) {
      const css = read(`${app}/static/ui/src/styles.css`);
      const small = [...css.matchAll(/font(?:-size)?:\s*(?:\d{3}\s+)?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1])).filter((n) => n < 14);
      expect(small, app).toEqual([]);
      const body = Number(/^body \{[^}]*font(?:-size)?:\s*(?:\d{3}\s+)?(\d+)px/m.exec(css)![1]);
      expect(body, `${app} body`).toBeGreaterThanOrEqual(17);
    }
  });
  it('no words are faded: opacity only dims a control that cannot be used, and not far', () => {
    for (const app of ['made-by', 'cold-verdict', 'loan-home']) {
      const faded = read(`${app}/static/ui/src/styles.css`).split(/\r?\n/).filter((l) => /opacity:\s*0?\.\d/.test(l));
      for (const line of faded) {
        expect(line, app).toMatch(/:disabled/);
        expect(Number(/opacity:\s*(0?\.\d+)/.exec(line)![1]), `${app}: ${line}`).toBeGreaterThanOrEqual(0.6);
      }
    }
  });
  it('the hint inside an empty box is as readable as other quiet words', () => {
    for (const app of ['made-by', 'cold-verdict', 'loan-home']) expect(read(`${app}/static/ui/src/styles.css`), app).toMatch(/::placeholder[^{]*\{[^}]*color: var\(--(muted|label-soft)\)/);
  });
});
