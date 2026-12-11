import { describe, expect, it } from 'vitest';
import {
  prr, chiSquaredYates, prrRange, judge, buildTable, analyse, fourCounts, cellSentence, verdictWords, blame, blameSentence, one, cellKey,
  newSignals, updateBook, markWorkItem, dismiss, checkNote, checkKind, allowedNumbers, valuesOf, toTicket, EVANS_2001, type Ticket,
} from '../src';
import { sampleTickets, SAMPLE_LINE, KINDS, RELEASES } from '../src/fixtures';
import reference from './reference.json';

const near = (x: number, y: number, tol = 1e-9) => expect(Math.abs(x - y)).toBeLessThan(tol);

describe('the checked numbers of the plan (section 6)', () => {
  it('5.2 login loop: ratio 4.11, range 2.42 to 6.97, chi-squared (Yates) 26.59', () => {
    const k = { a: 19, c: 45, b: 26, d: 334 };
    near(prr(k), 4.11, 0.005);
    const r = prrRange(k)!;
    near(r.low, 2.42, 0.005);
    near(r.high, 6.97, 0.005);
    near(chiSquaredYates(k), 26.59, 0.005);
  });
  it('5.1 login loop is 0.80 and 5.0 is 0.29', () => {
    near(prr({ a: 20, c: 192, b: 25, d: 187 }), 0.8, 0.005);
    near(prr({ a: 6, c: 142, b: 39, d: 237 }), 0.29, 0.005);
  });
  it('the public example: 83 of 1,356 against 1,489 of 53,789 is 2.21', () => {
    near(prr({ a: 83, c: 1356 - 83, b: 1489, d: 53789 - 1489 }), 2.21, 0.005);
  });
});

describe('against the statistics library (scipy), 44 tables', () => {
  it('the ratio, the range and chi-squared with Yates agree to 9 places', () => {
    expect(reference.cases).toHaveLength(44);
    for (const c of reference.cases) {
      near(prr(c), c.ratio, 1e-9);
      // scipy uses the exact 97.5% point of the normal curve (1.959964); the plan and the screen use 1.96
      const exact = prrRange(c, 1.959963984540054)!;
      near(exact.low, c.low, 1e-9);
      near(exact.high, c.high, 1e-9);
      const r = prrRange(c)!;
      expect(Math.abs(r.low / c.low - 1)).toBeLessThan(1e-3);
      expect(Math.abs(r.high / c.high - 1)).toBeLessThan(1e-3);
      near(chiSquaredYates(c), c.chi, 1e-8);
    }
  });
});

describe('the rules around the formula', () => {
  it('a hot cell: a >= 3 and ratio >= 2 and chi-squared >= 4', () => {
    expect(judge({ a: 19, c: 45, b: 26, d: 334 }).state).toBe('hot');
    expect(judge({ a: 20, c: 192, b: 25, d: 187 }).state).toBe('not_over');
  });
  it('under 3 tickets: too few to tell, and no ratio is shown', () => {
    const j = judge({ a: 2, c: 10, b: 1, d: 300 });
    expect(j).toMatchObject({ state: 'too_few', ratio: null, range: null });
  });
  it('the floor can be raised', () => {
    const k = { a: 4, c: 6, b: 5, d: 300 };
    expect(judge(k).state).toBe('hot');
    expect(judge(k, { ...EVANS_2001, floor: 5 }).state).toBe('too_few');
  });
  it('a ratio of 2 or more with chi-squared under 4 is not hot', () => {
    // the table must really have a >= 3, ratio >= 2 and chi-squared < 4 (more in test/note-numbers.test.ts)
    const k = { a: 3, c: 12, b: 10, d: 90 };
    expect(prr(k)).toBeGreaterThanOrEqual(2);
    expect(chiSquaredYates(k)).toBeLessThan(4);
    expect(judge(k).state).toBe('not_over');
  });
  it('b = 0: seen only here, no ratio, hot when a >= 3', () => {
    const j = judge({ a: 5, c: 20, b: 0, d: 100 });
    expect(j).toMatchObject({ state: 'only_here', ratio: null });
    expect(prr({ a: 5, c: 20, b: 0, d: 100 })).toBe(Infinity);
    expect(judge({ a: 2, c: 20, b: 0, d: 100 }).state).toBe('too_few');
  });
  it('nothing outside the row: no comparison', () => {
    expect(judge({ a: 5, c: 20, b: 0, d: 0 }).state).toBe('no_comparison');
  });
  it('chi-squared with Yates is 0 when the difference is under N/2', () => {
    expect(chiSquaredYates({ a: 1, b: 1, c: 1, d: 1 })).toBe(0);
  });
});

describe('the table', () => {
  const T = (key: string, rows: string[], cols: string[]): Ticket => ({ key, rows, cols });
  it('a ticket with two releases counts once in each', () => {
    const t = buildTable([T('1', ['5.1', '5.2'], ['login loop']), T('2', ['5.2'], ['login loop'])]);
    expect(t.counts['5.1']['login loop']).toBe(1);
    expect(t.counts['5.2']['login loop']).toBe(2);
    expect(t.used).toBe(2);
  });
  it('a ticket with no release or no kind is left out, and counted', () => {
    const t = buildTable([T('1', [], ['x']), T('2', ['5.1'], []), T('3', ['5.1'], ['x']), T('4', [''], ['x'])]);
    expect(t.leftOut).toEqual({ noRow: 2, noCol: 1 });
    expect(t.used).toBe(1);
  });
  it('the same kind twice on one ticket counts once', () => {
    expect(buildTable([T('1', ['5.1'], ['x', 'x'])]).counts['5.1'].x).toBe(1);
  });
  it('releases sort in number order, so 5.10 comes after 5.9', () => {
    const t = buildTable([T('1', ['5.10'], ['x']), T('2', ['5.9'], ['x']), T('3', ['5.2'], ['x'])]);
    expect(t.rows).toEqual(['5.2', '5.9', '5.10']);
  });
  it('the four counts are the same whichever two fields are used', () => {
    const t = buildTable([T('1', ['iPhone'], ['Canada']), T('2', ['iPhone'], ['Canada']), T('3', ['iPhone'], ['UK']), T('4', ['Pixel'], ['Canada']), T('5', ['Pixel'], ['UK'])]);
    expect(fourCounts(t, 'iPhone', 'Canada')).toEqual({ a: 2, c: 1, b: 1, d: 1 });
  });
});

describe('Tideline (the sample)', () => {
  const t = buildTable(sampleTickets());
  it('has 424 tickets: 5.0 has 148, 5.1 has 212, 5.2 has 64, in six kinds', () => {
    expect(t.used).toBe(424);
    const total = (r: string) => Object.values(t.counts[r]).reduce((s, n) => s + n, 0);
    expect([total('5.0'), total('5.1'), total('5.2')]).toEqual([148, 212, 64]);
    expect(t.cols).toHaveLength(6);
    expect(KINDS).toHaveLength(6);
    expect(RELEASES).toHaveLength(3);
  });
  it('45 login loop tickets: 6, 20, 19', () => {
    expect([t.counts['5.0']['login loop'], t.counts['5.1']['login loop'], t.counts['5.2']['login loop']]).toEqual([6, 20, 19]);
  });
  it('the three login loop cells have the checked counts', () => {
    expect(fourCounts(t, '5.2', 'login loop')).toEqual({ a: 19, c: 45, b: 26, d: 334 });
    expect(fourCounts(t, '5.1', 'login loop')).toEqual({ a: 20, c: 192, b: 25, d: 187 });
    expect(fourCounts(t, '5.0', 'login loop')).toEqual({ a: 6, c: 142, b: 39, d: 237 });
  });
  it('the only hot cell is the login loop in 5.2, and one cell is too few to tell', () => {
    const cells = analyse(t);
    expect(cells.filter((c) => c.state === 'hot').map((c) => `${c.row} ${c.col}`)).toEqual(['5.2 login loop']);
    expect(cells.filter((c) => c.state === 'too_few').map((c) => `${c.row} ${c.col}`)).toEqual(['5.2 layout glitch']);
  });
  it(`says: ${SAMPLE_LINE}`, () => expect(blameSentence(t, 'login loop')).toBe(SAMPLE_LINE));
  it('by count 5.1 is highest, by share 5.2 is highest', () => {
    const b = blame(t, 'login loop');
    expect([b.byCount?.row, b.byShare?.row]).toEqual(['5.1', '5.2']);
  });
  it('the cell page in plain words', () => {
    const c = analyse(t).find((x) => x.row === '5.2' && x.col === 'login loop')!;
    expect(cellSentence(c, { row: 'release', col: 'login loop' })).toBe('19 of 64 tickets in 5.2 are login loop. In the other releases, 26 of 360. Ratio 4.1 (range 2.4 to 7.0).');
    expect(verdictWords(c)).toBe('4.1 times its share. Above its fair share.');
    const c51 = analyse(t).find((x) => x.row === '5.1' && x.col === 'login loop')!;
    expect(verdictWords(c51)).toBe('0.8 times its share. Not over.');
  });
  it('too few to tell reads as such', () => {
    const c = analyse(t).find((x) => x.row === '5.2' && x.col === 'layout glitch')!;
    expect(cellSentence(c)).toContain('Too few to tell');
  });
  it('a count alone blames the biggest release for every kind (why the count misleads)', () => {
    const biggest = analyse(t).filter((c) => c.row === '5.1');
    expect(biggest.every((c) => c.a >= (analyse(t).find((x) => x.row === '5.0' && x.col === c.col)?.a ?? 0))).toBe(true);
  });
});

describe('add 2 login loop tickets to 5.0 and count again', () => {
  it('5.0 goes from 6 to 8; the ratio changes; no new hot cell', () => {
    const more = [...sampleTickets(), { key: 'X1', rows: ['5.0'], cols: ['login loop'] }, { key: 'X2', rows: ['5.0'], cols: ['login loop'] }];
    const before = analyse(buildTable(sampleTickets())).find((c) => c.row === '5.0' && c.col === 'login loop')!;
    const t2 = buildTable(more);
    const after = analyse(t2).find((c) => c.row === '5.0' && c.col === 'login loop')!;
    expect([before.a, after.a]).toEqual([6, 8]);
    expect(after.ratio).not.toBe(before.ratio);
    expect(analyse(t2).filter((c) => c.state === 'hot')).toHaveLength(1);
  });
});

describe('new since last time opens one work item per cell', () => {
  const cells = analyse(buildTable(sampleTickets()));
  it('the first count finds one new signal; the second count finds none', () => {
    expect(newSignals({}, cells)).toHaveLength(1);
    const book = updateBook({}, cells, '2026-12-15');
    expect(Object.values(book)).toEqual([{ state: 'known', since: '2026-12-15' }]);
    expect(newSignals(book, cells)).toHaveLength(0);
    expect(updateBook(book, cells, '2026-12-16')).toEqual(book);
  });
  it('a work item moves it to known; dismissing needs a reason', () => {
    const k = cellKey('5.2', 'login loop');
    let book = updateBook({}, cells, '2026-12-15');
    book = markWorkItem(book, k, 'TL-1');
    expect(book[k]).toMatchObject({ state: 'known', workItem: 'TL-1' });
    expect(dismiss(book, k, ' ', '2026-12-16')).toMatchObject({ ok: false });
    const d = dismiss(book, k, 'Fixed in 5.2.1', '2026-12-16');
    expect(d.ok && d.book[k]).toMatchObject({ state: 'dismissed', dismissedReason: 'Fixed in 5.2.1' });
    expect(dismiss(book, 'nope', 'x', 'd')).toMatchObject({ ok: false });
  });
  it('a dismissed signal does not come back as new', () => {
    const k = cellKey('5.2', 'login loop');
    const d = dismiss(updateBook({}, cells, 'a'), k, 'x', 'b');
    if (!d.ok) throw new Error('dismiss');
    expect(newSignals(d.book, cells)).toHaveLength(0);
  });
});

describe('the actions refuse what code cannot confirm', () => {
  const cell = analyse(buildTable(sampleTickets())).find((c) => c.row === '5.2' && c.col === 'login loop')!;
  it('a note that says "5 times" is refused, because the cell says 4.1', () => {
    const r = checkNote(cell, 'Login loop is 5 times its share in 5.2.');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.refusal).toMatch(/^Not saved\. The note holds a number that is not in the cell: 5\./);
  });
  it('a note with the cell\'s own numbers passes', () => {
    expect(checkNote(cell, 'Login loop: 19 of 64 tickets in 5.2, 26 of 360 elsewhere. Ratio 4.1, range 2.4 to 7.0.').ok).toBe(true);
    expect(checkNote(cell, 'Roughly 4 times its share.').ok).toBe(false); // the cell says 4.1, not 4
  });
  it('an empty note is refused', () => expect(checkNote(cell, '  ').ok).toBe(false));
  it('a number from another cell is refused', () => {
    expect(checkNote(cell, 'The other release had 20 of 212.').ok).toBe(false);
  });
  it('a kind that is not in the list is refused, with the list', () => {
    expect(checkKind('login  loop', [...KINDS])).toMatch(/not one of the kinds/);
    expect(checkKind('Login Loop', [...KINDS])).toBeNull();
    expect(checkKind('sing-in loop', [...KINDS])).toContain('login loop');
  });
  it('allowedNumbers holds counts, totals, ratio, range and chi-squared', () => {
    const n = allowedNumbers(cell);
    for (const x of [19, 26, 45, 334, 64, 360, 424, 4.1]) expect(n).toContain(x);
  });
});

describe('any two fields', () => {
  const issue = { key: 'A-1', fields: { versions: [{ name: '5.2' }], labels: ['kind-login-loop', 'other', 'kind-slow-sync'], components: [{ name: 'Auth' }], customfield_1: { value: 'Canada' }, priority: { name: 'High' } } };
  it('reads versions, components, prefixed labels, custom fields and priority', () => {
    expect(valuesOf(issue.fields, { kind: 'affectsVersion' })).toEqual(['5.2']);
    expect(valuesOf(issue.fields, { kind: 'component' })).toEqual(['Auth']);
    expect(valuesOf(issue.fields, { kind: 'label', prefix: 'kind-' })).toEqual(['login loop', 'slow sync']);
    expect(valuesOf(issue.fields, { kind: 'custom', id: 'customfield_1' })).toEqual(['Canada']);
    expect(valuesOf(issue.fields, { kind: 'priority' })).toEqual(['High']);
  });
  it('a field with no value gives nothing, so the ticket is left out', () => {
    expect(valuesOf({}, { kind: 'component' })).toEqual([]);
    const t = toTicket({ key: 'B-1', fields: {} }, { kind: 'affectsVersion' }, { kind: 'component' });
    expect(buildTable([t]).leftOut.noRow).toBe(1);
  });
  it('rounds like the screen: one()', () => {
    expect(one(4.110576)).toBe('4.1');
    expect(one(6.97262)).toBe('7.0');
    expect(one(null)).toBe('');
  });
});
