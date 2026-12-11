import { describe, it, expect } from 'vitest';
import { checkNote, checkProfileProposal, VERDICT_RULES, judge, judgeLot, layoutOf, lookAhead, parseHandling, readLogger, type ReadResult, type Reading } from '../src/index';
import { series, flat, sampleProfile, csvText } from './helpers';

/**
 * Rules a US label gives about handling, beside its hours: one period out only, not back in the fridge once out, and
 * a number of days counted from the first time out. See docs/evidence/cold-verdict/count-labels.py.
 */
const ok = (readings: Reading[]): ReadResult => {
  const r = readLogger(csvText(readings));
  if (!r.ok) throw new Error(r.reason);
  return r;
};
/** Readings every 30 minutes from `startHour`. */
const record = (temps: number[], startHour = 0) => ok(series(temps, 30, startHour * 60));
const out = (hours: number) => flat(11, hours * 2);
const inside = (hours: number) => flat(5, hours * 2);
const lot = (handling: object, ...reads: ReadResult[]) =>
  judgeLot(sampleProfile({ handling }), reads.map((read, i) => ({ id: `T-${i + 1}`, fingerprint: `f${i}`, read })));

describe('one time out only', () => {
  const rules = { oneTime: true };
  it('releases one period out of the range', () => {
    const v = judge({ read: record([...inside(1), ...out(2), ...inside(1)]), profile: sampleProfile({ handling: rules }) }).verdict;
    expect(v).toMatchObject({ verdict: 'release', ruleNo: 7 });
  });
  it('holds a second period on the same record', () => {
    const v = judge({ read: record([...inside(1), ...out(2), ...inside(2), ...out(2), ...inside(1)]), profile: sampleProfile({ handling: rules }) }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 6, words: 'Taken out of the range 2 times. The profile allows one time' });
  });
  it('holds a second period on a later record of the lot', () => {
    const r = lot(rules, record([...inside(1), ...out(2), ...inside(1)]), record([...inside(1), ...out(2), ...inside(1)], 48));
    expect(r.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'hold']);
  });
  it('counts one period that runs from one record into the next', () => {
    const r = lot(rules, record([...inside(1), ...out(2)]), record([...out(2), ...inside(1)], 4));
    expect(r.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'release']);
  });
  it('does not count a stretch shorter than the profile says', () => {
    const spike = record([5, 5, 11, 5, 5, ...inside(1), ...out(2), ...inside(1)]);
    // one reading at 11 degrees between two inside covers 60 minutes of intervals, so ask for 90
    expect(judge({ read: spike, profile: sampleProfile({ handling: { oneTime: true, outMinutes: 90 } }) }).verdict.verdict).toBe('release');
    expect(judge({ read: spike, profile: sampleProfile({ handling: { oneTime: true, outMinutes: 30 } }) }).verdict.verdict).toBe('hold');
  });
  it('does not count time below the range as taken out', () => {
    const v = judge({ read: record([...inside(1), 1, 1, 1, ...inside(1), ...out(2), ...inside(1)]), profile: sampleProfile({ handling: rules, bands: [...sampleProfile().bands, { id: 'cool', name: 'above 0 and below 2', lo: 0, loIncl: true, hi: 2, hiIncl: false, hours: 24 }] }) }).verdict;
    expect(v.verdict).toBe('release');
  });
});

describe('not back in the fridge once out', () => {
  const rules = { noReturn: true };
  it('holds a record that comes back into the range', () => {
    const v = judge({ read: record([...inside(1), ...out(2), ...inside(1)]), profile: sampleProfile({ handling: rules }) }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 6, words: 'Back in the range after time out of it. The profile says not to put it back' });
  });
  it('releases while it is still out, and holds when a later record shows it back', () => {
    const r = lot(rules, record([...inside(1), ...out(2)]), record(inside(2), 6));
    expect(r.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'hold']);
  });
  it('releases a lot that never left the range', () => {
    const r = lot(rules, record(inside(2)), record(inside(2), 6));
    expect(r.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'release']);
  });
});

describe('days counted from the first time out', () => {
  const rules = { useWithinHours: 72 };
  it('releases inside the days and holds after them, though the later record never left the range', () => {
    const r = lot(rules, record([...inside(1), ...out(2), ...inside(1)]), record(inside(2), 48), record(inside(2), 96));
    expect(r.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'release', 'hold']);
    expect(r.tickets[2].verdict.words).toBe('4 days since it first left the range. The profile allows 3');
  });
});

describe('a profile with no handling rules', () => {
  it('is judged as before', () => {
    const r = lot({}, record([...inside(1), ...out(2), ...inside(2), ...out(2), ...inside(1)]));
    expect(r.tickets[0].verdict).toMatchObject({ verdict: 'release', ruleNo: 7 });
  });
});

describe('rows with a time and no temperature', () => {
  const text = ['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '2026-03-01,08:30,', '2026-03-01,09:00,5.1'].join('\n');
  it('are still not skipped unasked, and the reader says a person may leave them out', () => {
    const r = readLogger(text);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('bad-readings'); expect(r.blankRows).toBe(1); }
  });
  it('are left out when a person chooses that, and the record says so', () => {
    const r = readLogger(text, { leaveBlanksOut: true });
    expect(r.ok && r.readings).toHaveLength(2);
    expect(r.ok && r.notes).toContain('1 row had a time and no temperature. It was left out, as chosen.');
  });
  it('never leaves out a row that holds something else, such as an error code', () => {
    const r = readLogger(text.replace('08:30,', '08:30,ERR'), { leaveBlanksOut: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.blankRows).toBeUndefined();
  });
});

describe('the look ahead keeps the handling rules', () => {
  const profile = (handling: object) => sampleProfile({ handling });
  it('says one more time out would hold a lot that may leave only once', () => {
    const l = lot({ oneTime: true }, record([...inside(1), ...out(2), ...inside(1)]));
    expect(lookAhead(l, profile({ oneTime: true }), 2, 11)?.verdict).toBe('hold');
  });
  it('counts days from the real first time out, not from the day the question is asked of the code', () => {
    const l = lot({ useWithinHours: 72 }, record([...inside(1), ...out(2), ...inside(1)]));
    expect(lookAhead(l, profile({ useWithinHours: 72 }), 10, 5)?.verdict).toBe('release');
    expect(lookAhead(l, profile({ useWithinHours: 72 }), 80, 5)?.verdict).toBe('hold');
  });
});

describe('the choice to leave empty rows out is kept with the logger layout', () => {
  it('reads the same file again without asking', () => {
    const text = ['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '2026-03-01,08:30,', '2026-03-01,09:00,5.1'].join('\n');
    const first = readLogger(text, { leaveBlanksOut: true });
    if (!first.ok) throw new Error(first.reason);
    expect(readLogger(text, { layout: layoutOf(first) }).ok).toBe(true);
  });
});

describe('a proposed allowance may carry the handling rules', () => {
  const p = { product: 'Vial', kind: 'biologic', labelRange: { min: 2, max: 8 }, source: 'Label, section 16', bands: [{ name: 'room', lo: 8, hi: 30, hours: 168 }] };
  it('is refused when the days are not a number above 0', () => {
    const c = checkProfileProposal({ ...p, handling: { useWithinHours: 0 } });
    expect(c.ok).toBe(false);
  });
  it('passes with the rules', () => {
    expect(checkProfileProposal({ ...p, handling: { oneTime: true, noReturn: true } }).ok).toBe(true);
  });
});

describe('the agent gives the handling rules in one line of words', () => {
  it('reads the three rules', () => {
    expect(parseHandling('one time only; do not return to the refrigerator; use within 14 days')).toEqual({ handling: { oneTime: true, noReturn: true, useWithinHours: 336 }, problems: [] });
  });
  it('reads a single period and not back in the fridge', () => {
    expect(parseHandling('single period, not back in the fridge')).toEqual({ handling: { oneTime: true, noReturn: true }, problems: [] });
  });
  it('gives nothing for nothing', () => {
    expect(parseHandling('')).toEqual({ handling: {}, problems: [] });
  });
  it('names a part it does not understand rather than dropping it', () => {
    expect(parseHandling('no more than 3 excursions').problems).toEqual(['The handling rule "no more than 3 excursions" is not one the app can hold']);
  });
});

describe('rule 6 names which part decided: 6a, 6b, 6c or 6d', () => {
  it('lists the parts on the method page', () => {
    expect(VERDICT_RULES.map((r) => r.label)).toEqual(['1', '2', '3', '4', '5', '6a', '6b', '6c', '6d', '7']);
    expect(VERDICT_RULES.filter((r) => r.no === 6)).toHaveLength(4);
  });
  it('6a: the hours of one band are over', () => {
    const v = judge({ read: ok(series([...flat(5, 2), ...flat(11, 150), ...flat(5, 2)])), profile: sampleProfile() }).verdict;
    expect(v).toMatchObject({ ruleNo: 6, ruleLabel: '6a' });
  });
  it('6b: the total over all bands is over, and no one band is', () => {
    const profile = sampleProfile({ totalHours: 20 });
    const v = judge({ read: ok(series([...flat(5, 2), ...flat(11, 48), ...flat(5, 2)])), profile }).verdict;
    expect(v).toMatchObject({ ruleNo: 6, ruleLabel: '6b' });
  });
  it('6c: one stretch lasted longer than the maker allows', () => {
    const profile = sampleProfile({ bands: sampleProfile().bands.map((b) => (b.id === 'b1' ? { ...b, maxStretchHours: 6 } : b)) });
    const v = judge({ read: ok(series([...flat(5, 2), ...flat(11, 24), ...flat(5, 2)])), profile }).verdict;
    expect(v).toMatchObject({ ruleNo: 6, ruleLabel: '6c' });
  });
  it('6d: a rule about handling was broken', () => {
    const v = judge({ read: record([...inside(1), ...out(2), ...inside(1)]), profile: sampleProfile({ handling: { noReturn: true } }) }).verdict;
    expect(v).toMatchObject({ ruleNo: 6, ruleLabel: '6d' });
  });
  it('the other rules keep their number and name no part', () => {
    expect(judge({ read: record(inside(2)), profile: sampleProfile() }).verdict).toMatchObject({ ruleNo: 7, ruleLabel: '7' });
  });
  it('a note that names the wrong part of rule 6 is turned down, and the right part passes', () => {
    const j = judge({ read: record([...inside(1), ...out(2), ...inside(1)]), profile: sampleProfile({ handling: { noReturn: true } }) });
    expect(checkNote('Rule 6a decided this hold.', j, sampleProfile({ handling: { noReturn: true } }))).toMatchObject({ ok: false });
    expect(checkNote('Rule 6d decided this hold.', j, sampleProfile({ handling: { noReturn: true } }))).toMatchObject({ ok: true });
  });
});

describe('the rules as the Method page counts them (blind round 15)', () => {
  it('are 7 rules, and rule 6 has 4 parts', async () => {
    const { RULE_LIST } = await import('../src/index');
    expect(RULE_LIST).toHaveLength(7);
    expect(RULE_LIST.map((r) => r.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(RULE_LIST[5].parts?.map((p) => p.label)).toEqual(['6a', '6b', '6c', '6d']);
    expect(RULE_LIST.filter((r) => r.parts).length).toBe(1);
  });
});
