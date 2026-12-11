// Presentation view (docs/BUILD.md): a setting, off by default. On, the screens show no outside brand, product or tool name, and no word
// that says the data is made up. Numbers and behaviour do not change. This lists every outside name the app can show and checks that none
// appears with the setting on, in the copy and in the displayed text of every screen file.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { OUTSIDE_NAMES, SAMPLE_WORDS, copy } from '../static/ui/src/copy';

const dir = new URL('../static/ui/src/', import.meta.url);
const values = (o: object): string[] => Object.values(o).filter((v): v is string => typeof v === 'string');

describe('the copy with Presentation view on', () => {
  it('holds no outside name and no sample word', () => {
    for (const text of values(copy(true))) {
      for (const name of OUTSIDE_NAMES) expect(text, `${name} in: ${text}`).not.toContain(name);
      for (const w of SAMPLE_WORDS) expect(text.toLowerCase(), `${w} in: ${text}`).not.toContain(w.toLowerCase());
    }
  });
  it('has no sample controls at all', () => {
    const c = copy(true);
    expect([c.sampleBanner, c.addCleanCopies, c.removeSample, c.homeSampleButton, c.sampleTag, c.adminSample].every((x) => x === null)).toBe(true);
  });
  it('is off by default: the plain copy still names things, so the test is not empty', () => {
    const joined = values(copy(false)).join(' ');
    expect(OUTSIDE_NAMES.some((n) => joined.includes(n))).toBe(true);
    expect(joined.toLowerCase()).toContain('starter');
  });
  it('keeps the same keys with the setting on and off, so nothing else changes', () => {
    expect(Object.keys(copy(true)).sort()).toEqual(Object.keys(copy(false)).sort());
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
    expect(files).toEqual(expect.arrayContaining(['Panel.tsx', 'Home.tsx', 'Admin.tsx', 'Portal.tsx', 'Queue.tsx', 'FileDetail.tsx']));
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
    for (const f of ['resolvers.ts', 'service.ts', 'portal.ts', 'actions.ts', 'graph.ts']) {
      const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of src.matchAll(/(?:new Error|refusal)\(\s*(?:\[)?\s*(['"`])((?:\.|(?!\1).)*)\1/g)) {
        for (const name of OUTSIDE_NAMES) expect(m[2], `${name} in ${f}: ${m[2]}`).not.toContain(name);
      }
    }
  });
});
