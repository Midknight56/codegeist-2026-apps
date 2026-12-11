// Presentation view (docs/BUILD.md): a setting, off by default. On, the screens show no outside brand, product or tool name, and no word
// that says the data is made up. Numbers and behaviour do not change. This lists every outside name the app can show and checks that none
// appears with the setting on, in the copy and in the displayed text of every screen file.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { OUTSIDE_NAMES, SAMPLE_WORDS, copy, scrub } from '../static/ui/src/copy';

const dir = new URL('../static/ui/src/', import.meta.url);
const values = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? values(v) : []));

describe('the copy with Presentation view on', () => {
  it('holds no outside name and no sample word', () => {
    const c = copy(true);
    for (const text of [...values(c), c.keeperHint(true), c.keeperHint(false)]) {
      for (const name of OUTSIDE_NAMES) expect(text, `${name} in: ${text}`).not.toContain(name);
      for (const w of SAMPLE_WORDS) expect(text.toLowerCase(), `${w} in: ${text}`).not.toContain(w.toLowerCase());
    }
  });
  it('has no banner that calls the data made up (the ways in stay, in plain words)', () => {
    expect(copy(true).sampleBanner).toBeNull();
  });
  it('is off by default: the plain copy still names things, so the test is not empty', () => {
    const joined = [...values(copy(false)), copy(false).keeperHint(false)].join(' ');
    expect(OUTSIDE_NAMES.some((n) => joined.includes(n))).toBe(true);
    expect(joined.toLowerCase()).toContain('starter');
  });
  it('keeps the same keys with the setting on and off, so nothing else changes', () => {
    expect(Object.keys(copy(true)).sort()).toEqual(Object.keys(copy(false)).sort());
  });
  it('scrub swaps every outside name that can come from the server, and leaves the words alone when the setting is off', () => {
    const line = 'Could not read: reviews, goals and teams (the Teamwork Graph gave no answer). Confluence, Jira, Atlassian and Rovo.';
    expect(scrub(line, false)).toBe(line);
    const plain = scrub(line, true);
    for (const name of OUTSIDE_NAMES) expect(plain).not.toContain(name);
    expect(plain).toContain('the work graph gave no answer');
  });
});

describe('no screen file shows an outside name or a sample word outside the copy file', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.tsx'));
  // The text a person can read: string literals with a space in them, and the text between tags. Words with no space are keys and names in code.
  const displayed = (src: string): string[] => {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const out: string[] = [];
    for (const m of code.matchAll(/(['"`])((?:\.|(?!\1).)*)\1/g)) if (/\s/.test(m[2]) || /[A-Z][a-z]+ [a-z]/.test(m[2])) out.push(m[2]);
    for (const m of code.matchAll(/>([^<>{}]+)</g)) if (m[1].trim()) out.push(m[1]);
    return out;
  };
  it('lists the screen files it reads', () => {
    expect(files).toEqual(expect.arrayContaining(['Page.tsx', 'Panel.tsx', 'Door.tsx']));
  });
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx'))) {
    it(`${f}`, () => {
      const texts = displayed(readFileSync(new URL(f, dir), 'utf8'));
      for (const t of texts) {
        for (const name of OUTSIDE_NAMES) expect(t, `${name} in ${f}: ${t}`).not.toContain(name);
        expect(t.toLowerCase(), `a sample word in ${f}: ${t}`).not.toMatch(/\bsample\b|made up/);
      }
    });
  }
});

describe('the words the server sends to a screen', () => {
  it('hold no outside name in an error or a refusal', () => {
    for (const f of ['resolvers.ts', 'actions.ts', 'lookback.ts']) {
      const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of src.matchAll(/(?:new Error|refusal)\(\s*(?:\[)?\s*(['"`])((?:\.|(?!\1).)*)\1/g)) {
        for (const name of OUTSIDE_NAMES) expect(m[2], `${name} in ${f}: ${m[2]}`).not.toContain(name);
      }
    }
  });
});

describe('the panel on a work item reads at a glance', () => {
  const css = readFileSync(new URL('../static/ui/src/styles.css', import.meta.url), 'utf8');
  it('sets the one line at 22 px and the small text at 14 px', () => {
    expect(css).toContain('.stage .line { font: 700 22px/1.35 var(--sign); }');
    expect(css).toContain('.small { font-size: 14px; }');
  });
});
