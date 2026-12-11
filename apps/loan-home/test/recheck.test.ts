// What a second reader found: each line here once said more than its source, named another picture, or was out of date.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8');
const doc = (name: string) => read(`docs/submission/loan-home/${name}`);

describe('Loan Home texts say no more than their sources and name the right pictures', () => {
  it('tells the whole of the published case: the first court said no, and the city was later to be paid', () => {
    expect(doc('devpost.md')).not.toContain('lost for want of one');
    for (const text of [doc('devpost.md'), doc('REAL-DATA.md')]) {
      expect(text).toContain('€280,000');
      expect(text).toContain('Il Giornale');
    }
    expect(doc('devpost.md')).toContain('first instance');
    expect(doc('devpost.md')).toContain('second ground');
  });
  it('names the source of the sum claimed in the sentence that gives it, since other sums are in print', () => {
    for (const text of [doc('devpost.md'), doc('REAL-DATA.md')]) {
      const said = text.split('\n').filter((line) => line.includes('€900,000'));
      expect(said.length).toBeGreaterThan(0);
      for (const line of said) expect(line).toContain('€900,000 for the loss in value, according to Art at Law');
    }
  });
  it('names the picture each Marketplace highlight shows', () => {
    const m = doc('marketplace.md');
    expect(m).not.toContain('The return packet, ready to copy.');
    expect(m).toContain('The travelling report: the object as it left, with its numbered marks.');
    expect(m).toContain('`marketplace/highlight-2.png` (from `stills/02-where-the-damage-happened.png`)');
    expect(m).toContain('`marketplace/highlight-3.png` (from `stills/09-travelling-report.png`)');
  });
  it('takes the work item picture on the part that shows the work item', () => {
    expect(read('apps/made-by/test/stills.mjs')).toContain("k.shot('decisions-and-a-work-item', { css: '.panel', text: 'Work item QA' })");
  });
  it('knows the agent was seen on a real site', ({ skip }) => {
    // the film plan is a working file the public copy leaves out
    skip(!existsSync(fileURLToPath(new URL('../../../docs/submission/loan-home/FILM.md', import.meta.url))), 'needs docs/submission/loan-home/FILM.md, a working file that is not in the public copy');
    expect(doc('FILM.md')).not.toContain('not yet in a live chat');
    expect(doc('FILM.md')).toContain('seen in a live chat on 9 December');
  });
});
