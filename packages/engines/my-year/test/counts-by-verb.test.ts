// A number must be the count of what the sentence says.
import { describe, expect, it } from 'vitest';
import { checkSection, sampleYear } from '../src/index';
import { withGraph } from './with-graph';

const s = withGraph(sampleYear());
const work = s.template.find((t) => t.id === 'achievements')!;
const refused = (text: string) => { const r = checkSection(text, work, s.ledger); return r.ok ? null : r.failures[0].reason; };

describe('a count is tied to the verb: finished 143, given 151, reported 34, touched 187, helped 22, logged 61', () => {
  it('passes the right verb with its own count', () => {
    for (const t of ['I finished 143 things [SAM-101].', 'I was given 151 items [SAM-101].', 'I reported 34 bugs [SAM-101].', 'I touched 187 items [SAM-101].', 'I helped on 22 items [SAM-101].', 'I logged time on 61 items [SAM-101].']) {
      expect(refused(t), t).toBeNull();
    }
  });
  it('refuses a count of another verb', () => {
    expect(refused('I finished 187 things [SAM-101].')).toMatch(/187/);
    expect(refused('I reported 143 bugs [SAM-101].')).toMatch(/143/);
    expect(refused('I helped on 151 items [SAM-101].')).toMatch(/151/);
  });
  it('refuses a count with no verb that says what it counts', () => {
    expect(refused('There were 143 things [SAM-101].')).toMatch(/143/);
  });
  it('refuses 0 when the ledger has none of that kind to show', () => {
    expect(refused('I finished 0 things [SAM-101].')).toMatch(/\b0\b/);
  });
  it('the pages follow the verb: wrote 9, improved 14', () => {
    expect(refused('I wrote 9 pages [page 901].')).toBeNull();
    expect(refused('I improved 14 pages [page 901].')).toBeNull();
    expect(refused('I wrote 14 pages [page 901].')).toMatch(/14/);
    expect(refused('I improved 9 pages [page 901].')).toMatch(/9/);
    expect(refused('There are 9 pages [page 901].')).toMatch(/9/);
  });
});

describe('the other bypasses', () => {
  it('a number before "may" is a day only when it is 1 to 31 and reads as a date', () => {
    expect(refused('I delivered 999 May items [SAM-101].')).toMatch(/999/);
    expect(refused('This 500 may save hours [SAM-101].')).toMatch(/500/);
    expect(refused('I shipped it on 5 May [SAM-101].')).toBeNull();
    expect(refused('I shipped it on 31 May, 2026 [SAM-101].')).toBeNull();
  });
  it('a minus sign is part of the number', () => {
    expect(refused('-18 reviews [SAM-101].')).toMatch(/18/);
    expect(refused('I worked on 18 pull requests [SAM-101].')).toBeNull();
  });
  it('a letter in front of a number is a label only for short tags such as Q3 and v2', () => {
    expect(refused('I shipped it in Q3 [SAM-101].')).toBeNull();
    expect(refused('It moved v2 forward [SAM-101].')).toBeNull();
    expect(refused('It saved USD500000 [SAM-101].')).toMatch(/500000/);
  });
  it('an ordinal is a date or a rank: only 1st to 31st pass', () => {
    expect(refused('I shipped it on the 3rd [SAM-101].')).toBeNull();
    expect(refused('It was my 200th ticket [SAM-101].')).toMatch(/200/);
  });
});
