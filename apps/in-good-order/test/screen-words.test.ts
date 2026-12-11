// Every sentence on the screens says only what the app does.
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { copy, shownInfo } from '../static/ui/src/copy';

const read = (u: string) => readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
/** The text a person can read: string literals with a space in them, and the text between tags. */
const displayed = (code: string): string[] => {
  const out: string[] = [];
  for (const m of code.matchAll(/(['"`])((?:\.|(?!\1)[^\n])*)\1/g)) if (/\s/.test(m[2]) && !/className|^\s|=>|\)\s*\{/.test(m[2])) out.push(m[2]);
  for (const m of code.matchAll(/>([^<>{}=;]+)</g)) if (m[1].trim()) out.push(m[1].trim());
  return out;
};
const ui = '../static/ui/src/';
const screens = readdirSync(new URL(ui, import.meta.url)).filter((f) => f.endsWith('.tsx'));
const engine = '../../../packages/engines/in-good-order/src/';
const sources = [
  ...screens.map((f) => ui + f), `${ui}copy.ts`,
  ...['actions.ts', 'service.ts', 'resolvers.ts', 'portal.ts', 'jira.ts'].map((f) => `../src/${f}`),
  ...['run.ts', 'pdf.ts', 'sniff.ts', 'message.ts', 'lock.ts', 'image.ts', 'hash.ts'].map((f) => engine + f),
];
/** Words that say the data is made up, and the checking verb the viewer reads as one of them. */
const BANNED = /\b(sample|fake|made up|tests?|tested|testing)\b/i;
/** Sentences handed to a person: not code, keys or addresses. */
const sentences = (f: string) => displayed(read(f)).filter((t) => /[A-Za-z]{3,} [A-Za-z]{2,}/.test(t) && !/^[\w./:-]+$/.test(t) && !t.includes('${route'));

describe('claims the app cannot back are gone', () => {
  it('no file is said to be checked in the browser, and no absolute words', () => {
    for (const f of sources) {
      const src = read(f);
      for (const bad of ['in your browser', 'never fails', 'can always', 'GB-seconds', 'Only the results are.', 'Jira could not be read']) expect(src, `${bad} in ${f}`).not.toContain(bad);
    }
  });
});

describe('with Presentation view on', () => {
  it('no screen, and no sentence from the server or the checks, says sample, fake or test', () => {
    const shownScreens = screens.map((f) => ui + f);
    for (const f of [...shownScreens, ...sources.filter((x) => !x.startsWith(ui))]) {
      for (const t of sentences(f)) if (!t.includes('selftest') && !t.includes('Made so you can') && !t.startsWith('[Made by the') /* the removal mark in the project description, not a screen */) expect(t, `${f}: ${t}`).not.toMatch(BANNED);
    }
    for (const [k, v] of Object.entries(copy(true))) if (typeof v === 'string') expect(v, k).not.toMatch(BANNED);
  });
  it('the editing tool of a file is not named', () => {
    const info = 'Saved again 2 days after it was made (last tool: Photo Editor 9)';
    expect(shownInfo(info, true)).toBe('Saved again 2 days after it was made');
    expect(shownInfo(info, false)).toBe(info);
  });
  it('the admin screen does not say the measuring files were ours', () => {
    expect(copy(true).adminBench).not.toMatch(/we made|ourselves/);
    expect(copy(false).adminBench).toContain('{files}');
    expect(read(`${ui}Admin.tsx`)).not.toContain('we made ourselves');
  });
});

describe('short sentences on the screens', () => {
  it('none is longer than 30 words', () => {
    for (const f of screens) for (const t of sentences(ui + f)) for (const s of t.split(/(?<=[.!?])\s+/)) expect(s.split(/\s+/).length, `${f}: ${s}`).toBeLessThanOrEqual(30);
  });
});
void vi;
