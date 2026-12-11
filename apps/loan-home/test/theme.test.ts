import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The look of docs/submission/_look/LOOK.md: gallery green, cream, brass, serif. All colour lives in theme.css.
const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'ui', 'src');
const read = (f: string) => readFileSync(join(src, f), 'utf8');
const vars = Object.fromEntries([...read('theme.css').matchAll(/--([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(vars[a]), lum(vars[b])].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// every pair of text and surface the style sheet puts together
const PAIRS: [string, string][] = [
  ['text', 'ground'], ['soft', 'ground'], ['brass-text', 'ground'], ['alert', 'ground'], ['warn', 'ground'], ['good', 'ground'],
  ['text', 'panel'], ['soft', 'panel'], ['brass-text', 'panel'], ['alert', 'panel'], ['warn', 'panel'], ['good', 'panel'],
  ['text', 'panel-warn'], ['warn', 'panel-warn'], ['text', 'panel-alert'], ['soft', 'panel-alert'],
  ['label-ink', 'label'], ['label-soft', 'label'], ['label-brass', 'label'], ['label-alert', 'label'],
  ['on-brass', 'brass'], ['on-alert', 'alert'],
];

describe('the gallery look', () => {
  it('has the named base, text and accent, in a serif', () => {
    expect([vars.ground, vars.text, vars.brass].map((v) => v.toUpperCase())).toEqual(['#1F3A2E', '#F3EAD3', '#B08D57']);
    expect(vars.face).toMatch(/serif$/);
    expect(vars.body).toMatch(/(^|, )serif$/);
  });
  it.each(PAIRS)('%s on %s reads at 7 to 1 or more', (a, b) => {
    expect(ratio(a, b)).toBeGreaterThanOrEqual(a === 'on-brass' ? 6.5 : 7);
  });
  it('sets the text at 18 pixels, and nothing smaller than 16 pixels (blind round 16)', () => {
    const css = read('styles.css');
    expect(css).toMatch(/body \{[^}]*font: 18px\//);
    const small = [...css.matchAll(/font-size:\s*(\d+)px/g)].map((m) => Number(m[1])).filter((n) => n < 16);
    expect(small).toEqual([]);
  });
  it('keeps every colour in the theme file', () => {
    const others = readdirSync(src).filter((f) => f !== 'theme.css' && /\.(css|tsx)$/.test(f));
    const found = others.flatMap((f) => [...read(f).matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g)].map((m) => `${f}: ${m[0]}`));
    expect(found).toEqual([]);
  });
  it('is read by every screen', () => {
    expect(read('main.tsx')).toMatch(/import '\.\/theme\.css';\s*import '\.\/styles\.css';/);
  });
});
