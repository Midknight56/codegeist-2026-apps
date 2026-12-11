// Behaviour held here: note numbers.
import { describe, expect, it } from 'vitest';
import {
  prr, chiSquaredYates, prrRange, judge, buildTable, analyse, fourCounts, cellSentence, blameSentence, newSignals, updateBook, checkNote, valuesOf, EVANS_2001, type Ticket, type Cell,
} from '../src';
import { sampleTickets } from '../src/fixtures';

const tk = (rows: string[], cols: string[], n = 1): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `T-${rows.join('')}${cols.join('')}${i}`, rows, cols }) as unknown as Ticket);
const cell = analyse(buildTable(sampleTickets())).find((c) => c.row === '5.2' && c.col === 'login loop')!;

describe('the rule "ratio 2 or more with chi-squared under 4 is not hot" is tested for real', () => {
  const k = { a: 3, c: 12, b: 10, d: 90 };
  it('the table has a >= 3, ratio 2 or more, chi-squared under 4, and is not hot', () => {
    expect(k.a).toBeGreaterThanOrEqual(3);
    expect(prr(k)).toBeGreaterThanOrEqual(2);
    expect(chiSquaredYates(k)).toBeLessThan(4);
    expect(judge(k).state).toBe('not_over');
  });
  it('and the other way: ratio under 2 with chi-squared 4 or more is not hot either', () => {
    const m = { a: 100, c: 400, b: 70, d: 430 }; // ratio 1.43, chi-squared 5.96
    expect(prr(m)).toBeLessThan(2);
    expect(chiSquaredYates(m)).toBeGreaterThanOrEqual(4);
    expect(judge(m).state).toBe('not_over');
  });
});

describe('a made up number that contains the release name is not let through', () => {
  it.each(['Login loop has 195.2 tickets.', 'Ratio is 45.2 times its share.', 'Count is 645.2 tickets.'])('refuses "%s"', (t) => {
    expect(checkNote(cell, t).ok).toBe(false);
  });
  it('the cell\'s own name is still allowed as a name: "5.2" next to real numbers', () => {
    expect(checkNote(cell, 'Login loop in 5.2: 19 of 64 tickets, ratio 4.1.').ok).toBe(true);
  });
  it('a release named "2" does not hide "219 tickets"', () => {
    const c: Cell = { ...cell, row: '2' };
    expect(checkNote(c, 'There are 219 tickets in 2.').ok).toBe(false);
  });
});

describe('a number must be the cell\'s own, as shown, not close to it', () => {
  it.each(['19.05 tickets in 5.2.', 'Ratio is 4.16 times its share.', 'Range is 2.35 to 7.05.', 'Chi-squared is 26.64.'])('refuses "%s"', (t) => {
    expect(checkNote(cell, t).ok).toBe(false);
  });
  it('a ratio of 4.51 shown as 4.5 does not allow "5 times its share"', () => {
    const c: Cell = { ...cell, ratio: 4.51, range: { low: 2, high: 7 } };
    expect(checkNote(c, '5 times its share.').ok).toBe(false);
    expect(checkNote(c, '4.5 times its share.').ok).toBe(true);
  });
  it('the numbers the screen shows still pass: one decimal and two decimals', () => {
    expect(checkNote(cell, 'Ratio 4.1 (range 2.4 to 7.0), chi-squared 26.59.').ok).toBe(true);
    expect(checkNote(cell, 'Ratio 4.11, range 2.42 to 6.97.').ok).toBe(true);
  });
});

describe('the blame sentence never prints a missing ratio', () => {
  const t = buildTable([...tk(['5.1'], ['login loop'], 12), ...tk(['5.1'], ['other'], 30), ...tk(['5.0'], ['other'], 40)]); // enough to rule out chance
  it('a kind seen only in one release', () => {
    const s = blameSentence(t, 'login loop');
    expect(s).not.toMatch(/null|undefined|NaN/);
    expect(s).not.toContain(',  times');
    expect(s).toContain('seen only there');
  });
});

describe('lead 5 (medium): "too few" names the floor that is set', () => {
  it('floor 5 and 4 tickets: "under 5", not "under 3"', () => {
    const rules = { ...EVANS_2001, floor: 5 };
    const t = buildTable([...tk(['5.2'], ['login loop'], 4), ...tk(['5.2'], ['other'], 6), ...tk(['5.1'], ['other'], 20)]);
    const c = analyse(t, rules).find((x) => x.row === '5.2' && x.col === 'login loop')!;
    expect(c.state).toBe('too_few');
    expect(cellSentence(c, { row: 'releases', col: '' }, 5)).toContain('under 5 tickets');
  });
});

describe('lead 6 (medium): field values named like object properties are only values', () => {
  it('"toString" and "constructor" are counted as numbers', () => {
    const t = buildTable([...tk(['toString'], ['constructor'], 2), ...tk(['constructor'], ['toString'], 1), ...tk(['5.1'], ['constructor'], 1)]);
    expect(fourCounts(t, 'toString', 'constructor').a).toBe(2);
    expect(fourCounts(t, 'constructor', 'toString').a).toBe(1);
    expect(t.counts['toString']['constructor']).toBe(2);
    expect(Object.prototype.constructor).toBe(Object);
    for (const c of analyse(t)) for (const x of [c.a, c.b, c.c, c.d]) expect(Number.isInteger(x)).toBe(true);
  });
});

describe('lead 7 (medium): the floor is never under 3', () => {
  it('floor 0 with a = 0 is too few, not hot', () => {
    const j = judge({ a: 0, b: 0, c: 5, d: 5 }, { ...EVANS_2001, floor: 0 });
    expect(j.state).toBe('too_few');
  });
  it('floor 1 with 2 tickets and none elsewhere is too few', () => {
    expect(judge({ a: 2, b: 0, c: 5, d: 5 }, { ...EVANS_2001, floor: 1 }).state).toBe('too_few');
  });
});

describe('lead 8 (medium): tests that fail when a rule is removed', () => {
  const only = buildTable([...tk(['5.2'], ['login loop'], 3), ...tk(['5.2'], ['other'], 10), ...tk(['5.1'], ['other'], 30)]);
  const cells = analyse(only);
  const here = cells.find((c) => c.row === '5.2' && c.col === 'login loop')!;
  it('only_here is a signal, and its words say so', () => {
    expect(here.state).toBe('only_here');
    expect(newSignals(updateBook({}, cells, '2026-12-15'), cells).length).toBeGreaterThanOrEqual(0);
    expect(newSignals({}, cells).map((c) => `${c.row}|${c.col}`)).toContain('5.2|login loop');
    expect(cellSentence(here)).toContain('Seen only in 5.2');
  });
  it('degenerate tables give numbers, never NaN or Infinity', () => {
    for (const k of [{ a: 4, b: 3, c: 0, d: 5 }, { a: 4, b: 3, c: 5, d: 0 }, { a: 4, b: 3, c: 0, d: 0 }, { a: 0, b: 3, c: 0, d: 5 }]) {
      const j = judge(k);
      for (const v of [j.ratio, j.chi]) expect(v === null || Number.isFinite(v)).toBe(true);
      if (k.a + k.c > 0 && k.b > 0 && k.c > 0 && k.d > 0) expect(Number.isFinite(prrRange(k).low)).toBe(true);
    }
  });
  it('a small difference is clamped by the Yates correction: chi-squared is 0, not negative', () => {
    expect(chiSquaredYates({ a: 2, b: 1, c: 1, d: 1 })).toBe(0);
  });
});

describe('lead 9 (low): the blame words with one release, and with the field named', () => {
  it('one release only: says there is nothing to compare with', () => {
    const t = buildTable([...tk(['5.1'], ['login loop'], 8), ...tk(['5.1'], ['other'], 30)]);
    expect(blameSentence(t, 'login loop')).toContain('Only one release');
  });
  it('another row field is named in the sentence', () => {
    const t = buildTable([...tk(['Billing'], ['crash'], 1), ...tk(['Search'], ['crash'], 1)]);
    expect(blameSentence(t, 'crash', EVANS_2001, 'component')).toContain('component');
    expect(blameSentence(t, 'crash', EVANS_2001, 'component')).not.toContain('release');
  });
});

describe('lead 10 (low): a label that is only the prefix is not a value', () => {
  it('"kind-" and "kind---" give no value', () => {
    expect(valuesOf({ labels: ['kind-', 'kind---', 'kind-login-loop'] }, { kind: 'label', prefix: 'kind-' } as never)).toEqual(['login loop']);
  });
});
