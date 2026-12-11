// A judge sees only docs/submission/<app>/ and the app code. The proof files must be there, and the write-up must point at them.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const APPS: Record<string, string[]> = {
  'in-good-order': ['PROOF.md', 'REAL-PDFS.md', 'REAL-PHOTOS.md', 'REAL-INCOMPLETE-FILES.md', 'real-chase-days.json'],
  'my-year': ['PROOF.md', 'REAL-SENTENCES.md', 'REAL-YEARS.md', 'real-years-three.json', 'real-thirty-days.json'],
  'step-out': ['PROOF.md', 'REAL-REGISTERS.md', 'REAL-REGISTERS-HELDOUT.md', 'real-registers-sources.json', 'real-registers-heldout-sources.json'],
};
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

describe.each(Object.entries(APPS))('%s: the proof is in its submission folder', (app, files) => {
  const dir = `docs/submission/${app}`;
  it('has TEST-RUN.md and every file it lists', () => {
    expect(existsSync(new URL(`../${dir}/TEST-RUN.md`, import.meta.url))).toBe(true);
    const run = read(`${dir}/TEST-RUN.md`);
    for (const f of files) {
      expect(existsSync(new URL(`../${dir}/${f}`, import.meta.url)), f).toBe(true);
      expect(run, f).toContain(`\`${f}\``);
    }
  });
  it('the copies are the same as the files in the app test folder', () => {
    for (const f of files) expect(read(`${dir}/${f}`), f).toBe(read(`apps/${app}/test/${f}`));
  });
  it('TEST-RUN.md gives a total that is the sum of its two packages, and none failed', () => {
    const run = read(`${dir}/TEST-RUN.md`);
    const row = (label: string) => Number(new RegExp(`${label}[^\\n]*\\| (\\d+) \\| 0 \\|`).exec(run)?.[1]);
    const all = Number(/\*\*All\*\* \| \| \*\*(\d+)\*\*/.exec(run)?.[1]);
    expect(row('Engine')! + row('App')!).toBe(all);
    expect(run).toContain('| 0 |');
  });
  it('the write-up points at TEST-RUN.md and quotes no repository path', () => {
    const post = read(`${dir}/devpost.md`);
    expect(post).toContain('`TEST-RUN.md`');
    expect(post).not.toMatch(/`(apps|packages)\//);
  });
});
