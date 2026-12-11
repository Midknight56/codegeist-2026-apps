// Each check here holds one line of the texts to the code, or to the other texts.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8');
const doc = (name: string) => read(`docs/submission/before-install/${name}`);
// A check that reads a working file the public copy of the repository leaves out skips there, and says which file.
const has = (path: string) => existsSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)));
const notPublic = (path: string) => `needs ${path}, a working file that is not in the public copy`;

describe('Before Install texts agree with the code and with each other', () => {
  it('counts the real runs as they were: one live registry, two saved copies, four on a live Jira site', ({ skip }) => {
    skip(!has('docs/reports/make-test-summary-sw.mjs'), notPublic('docs/reports/make-test-summary-sw.mjs'));
    const said = 'one reads the live npm registry, two read saved copies of real packages, and four were on a live Jira site';
    expect(read('docs/reports/make-test-summary-sw.mjs')).toContain(said);
    expect(doc('TEST-RUN.md')).toContain(said);
  });
  it('does not put fsevents among the 21 most downloaded', () => {
    expect(doc('REAL-DATA.md')).toContain('of the 21 most downloaded packages in the table above, and of fsevents');
    expect(read('apps/before-install/tools/real-data-md.py')).not.toContain('of the 21 most downloaded packages in the table above, read');
  });
  it('shows as new findings only what the app counts as findings', () => {
    for (const tool of ['gallery-shots.mjs', 'stills.mjs']) expect(read(`apps/before-install/tools/${tool}`)).toContain("RULE_INFO_ONLY = ['S1', 'I2']");
  });
  it('never says a newer pnpm lock file tells which packages run a script', () => {
    for (const text of [doc('help.md'), doc('devpost.md')]) {
      expect(text).not.toContain('A pnpm lock file says which packages run a script');
      expect(text).toContain('pnpm 9 and later');
    }
    expect(read('apps/before-install/static/desk/src/App.tsx')).toContain('The lock files of pnpm 9 and later and of yarn do not say which packages have a script');
  });
});
