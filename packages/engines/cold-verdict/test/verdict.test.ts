import { describe, it, expect } from 'vitest';
import { judge, judgeLot, readLogger, type ReadResult, type Reading } from '../src/index';
import { series, flat, sampleProfile, csvText, at } from './helpers';

const ok = (readings: Reading[]): ReadResult => {
  const r = readLogger(csvText(readings));
  if (!r.ok) throw new Error(r.reason);
  return r;
};
/** An excursion of `hours` in band b1 at a 30 minute step. */
const excursion = (hours: number) => flat(11, hours * 2 - 1);

describe('the seven rules, in order', () => {
  it('1. a file that cannot be read: Cannot judge, with the reason', () => {
    const v = judge({ read: readLogger('hello'), profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ verdict: 'cannot-judge', ruleNo: 1 });
    expect(v.words).toMatch(/^Cannot judge: /);
  });
  it('2. no profile, an empty profile or a profile nobody accepted: Hold, no allowance on file', () => {
    const read = ok(series(flat(5, 5)));
    for (const profile of [null, sampleProfile({ bands: [] }), sampleProfile({ acceptedBy: undefined })]) {
      const v = judge({ read, profile }).verdict;
      expect(v).toMatchObject({ verdict: 'hold', ruleNo: 2 });
    }
    expect(judge({ read, profile: null }).verdict.words).toBe('No allowance on file for this product');
    expect(judge({ read, profile: sampleProfile({ acceptedBy: undefined }) }).verdict.words).toBe('The profile for this product is not accepted yet');
  });
  it('3. a discard rule is met: Reject', () => {
    const read = ok(series([5, 5, -1.2, 5, 5]));
    const v = judge({ read, profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ verdict: 'reject', ruleNo: 3, words: 'A reading of -1.2 degrees. The profile says discard' });
  });
  it('4. time in a not allowed band: Hold', () => {
    const read = ok(series([5, 26, 26, 26, 5], 10));
    const v = judge({ read, profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 4, words: '40 minutes above 25 degrees, which this product does not allow' });
  });
  it('4. time where the profile has no band is held too', () => {
    const read = ok(series([5, 1, 5], 60));
    const v = judge({ read, profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 4 });
    expect(v.words).toBe('2 hours between 0 and 2 degrees, where the profile has no allowance');
  });
  it('5. no data over the limit: Hold', () => {
    const read = ok([...series([5, 5, 5], 10), ...series([5, 5], 10, 77)]);
    const v = judge({ read, profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 5, words: '57 minutes with no readings' });
  });
  it('5. no data allowed up to the profile limit (default 30 minutes)', () => {
    const read = ok([...series([5, 5, 5], 10), ...series([5, 5], 10, 20 + 30)]); // 30 minutes without readings
    expect(judge({ read, profile: sampleProfile() }).verdict.verdict).toBe('release');
    const more = ok([...series([5, 5, 5], 10), ...series([5, 5], 10, 20 + 31)]);
    expect(judge({ read: more, profile: sampleProfile() }).verdict.ruleNo).toBe(5);
  });
  it('6. the lot total in a band over its allowance: Hold', () => {
    const read = ok(series([5, ...excursion(26), 5]));
    const v = judge({ read, profile: sampleProfile(), ledgerBefore: { b1: 50 } }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 6, words: '76 of 72 allowed hours used' });
    expect(v.rule).toBe("The lot's total in the band above 8 and up to 15 degrees is over its allowance.");
    expect(v.headline).toBe('76 of 72 allowed hours used. Hold for quality.');
  });
  it('6. every band that is over its allowance is named, not only the first', () => {
    const read = ok(series(flat(5, 10)));
    const v = judge({ read, profile: sampleProfile(), ledgerBefore: { b1: 73, b2: 13 } }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 6 });
    expect(v.words).toBe('73 of 72 allowed hours used in the band above 8 and up to 15 degrees. 13 of 12 allowed hours used in the band above 15 and up to 25 degrees');
    expect(v.rule).toBe("The lot's total is over its allowance in 2 bands.");
  });
  it('6. exactly at the allowance is not over it', () => {
    const read = ok(series([5, ...excursion(22), 5]));
    expect(judge({ read, profile: sampleProfile(), ledgerBefore: { b1: 50 } }).verdict.verdict).toBe('release');
  });
  it('7. none of the above: Release, with the hours left', () => {
    const read = ok(series([5, ...excursion(31), 5]));
    const v = judge({ read, profile: sampleProfile(), ledgerBefore: { b1: 26 } }).verdict;
    expect(v).toMatchObject({ verdict: 'release', ruleNo: 7, words: '57 of 72 allowed hours used. 15 hours left' });
    expect(v.headline).toBe('57 of 72 allowed hours used. 15 hours left. Release.');
  });
  it('7. nothing outside the range', () => {
    const v = judge({ read: ok(series(flat(5, 10))), profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ verdict: 'release', ruleNo: 7, words: 'No time outside the range. 0 of 72 allowed hours used. 72 hours left' });
  });
  it('the order holds: discard before not allowed, not allowed before no data, no data before the lot total', () => {
    const readings = [...series([5, 26, 26, 26, -1.2, 5], 10), ...series([5, 5], 10, 5 * 10 + 77)];
    const read = ok(readings);
    const big = { b1: 80 };
    expect(judge({ read, profile: sampleProfile(), ledgerBefore: big }).verdict.ruleNo).toBe(3);
    expect(judge({ read, profile: sampleProfile({ discard: null }), ledgerBefore: big }).verdict.ruleNo).toBe(4);
    const noBad = ok([...series([5, 5, 5], 10), ...series([5, 5], 10, 77)]);
    expect(judge({ read: noBad, profile: sampleProfile(), ledgerBefore: big }).verdict.ruleNo).toBe(5);
    expect(judge({ read: ok(series(flat(5, 5))), profile: sampleProfile(), ledgerBefore: big }).verdict.ruleNo).toBe(6);
  });
  it('the app never invents a limit: a profile with no allowance never gives Release', () => {
    expect(judge({ read: ok(series(flat(5, 5))), profile: null }).verdict.verdict).not.toBe('release');
  });
  it('the heat figure never decides: a hot mean with no excursion rule hit still releases', () => {
    const profile = sampleProfile({ kind: 'room', labelRange: { min: 15, max: 25 } });
    expect(judge({ read: ok(series(flat(24, 20))), profile }).verdict.verdict).toBe('release');
  });
});

describe('the lot over three tickets (26, 31 and 19 hours)', () => {
  const t1 = { id: 'T1', fingerprint: 'a', read: ok(series([5, ...excursion(26), 5])) };
  const t2 = { id: 'T2', fingerprint: 'b', read: ok(series([5, ...excursion(31), 5], 30, 24 * 60)) };
  const e3 = [5, ...flat(11, 15), 5, 5, ...flat(11, 11), 5, 5, ...flat(11, 9), 5];
  const t3 = { id: 'T3', fingerprint: 'c', read: ok(series(e3, 30, 48 * 60)) };
  it('gives 26, 57 and 76 hours and Hold for the third', () => {
    const lot = judgeLot(sampleProfile(), [t1, t2, t3]);
    expect(lot.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'release', 'hold']);
    expect(lot.tickets[0].verdict.words).toBe('26 of 72 allowed hours used. 46 hours left');
    expect(lot.tickets[1].verdict.headline).toBe('57 of 72 allowed hours used. 15 hours left. Release.');
    expect(lot.tickets[2].verdict.headline).toBe('76 of 72 allowed hours used. Hold for quality.');
    expect(lot.tickets[2].numberLine).toBe('3 excursions. 76 of 72 allowed hours used. Hold for quality.');
    expect(lot.ledger.b1).toBe(76);
    expect(lot.tickets[2].analysis!.excursions.map((e) => e.hours)).toEqual([8, 6, 5]);
  });
  it('orders tickets by the time of their readings, not by the order given', () => {
    const lot = judgeLot(sampleProfile(), [t3, t1, t2]);
    expect(lot.tickets.map((t) => t.id)).toEqual(['T1', 'T2', 'T3']);
  });
  it('counts the same file once', () => {
    const lot = judgeLot(sampleProfile(), [t1, { ...t1, id: 'T1b' }]);
    expect(lot.ledger.b1).toBe(26);
    expect(lot.tickets[1].duplicateOf).toBe('T1');
    expect(lot.tickets[1].verdict.verdict).toBe(lot.tickets[0].verdict.verdict);
  });
  it('the same file twice gives the same verdict', () => {
    const a = judge({ read: t1.read, profile: sampleProfile() });
    const b = judge({ read: t1.read, profile: sampleProfile() });
    expect(a.verdict).toEqual(b.verdict);
  });
  it('an unreadable file does not enter the ledger', () => {
    const lot = judgeLot(sampleProfile(), [t1, { id: 'bad', fingerprint: 'x', read: readLogger('nothing') }]);
    expect(lot.ledger.b1).toBe(26);
    expect(lot.tickets.find((t) => t.id === 'bad')!.verdict.verdict).toBe('cannot-judge');
  });
  it('the start of readings is in the record', () => {
    expect(lot0Start()).toBe(at(0));
    function lot0Start() { return judgeLot(sampleProfile(), [t1]).tickets[0].analysis!.start; }
  });
});
