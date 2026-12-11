import { describe, it, expect } from 'vitest';
import { computeRoll, defaultRules, creditsText, creditsData, creditsRoll, daysOnGame, reviewDone, auditDue } from '../src/index';
import { person, days, record } from './helpers';

const span = { from: '2026-01-01', to: '2026-12-31' };

describe('days on the game', () => {
  it('counts days with work, not events', () => {
    const work = [...days('a', 3), { personId: 'a', date: '2026-01-01', source: 'pages' as const }];
    expect(daysOnGame(person({ id: 'a' }), work, span)).toBe(3);
  });
  it('uses the number set by hand and says so', () => {
    const r = computeRoll(record({ people: [person({ id: 'a', daysByHand: 45 })], work: days('a', 3) }), span);
    expect(r.entries[0].days).toBe(45);
    expect(r.entries[0].daysByHand).toBe(true);
  });
  it('ignores work outside the span', () => {
    expect(daysOnGame(person({ id: 'a' }), days('a', 5, '2025-01-01'), span)).toBe(0);
  });
});

describe('tiers (30 days)', () => {
  const rec = (n: number, rules = defaultRules()) =>
    record({ people: [person({ id: 'a' })], work: days('a', n), rules });
  it('30 days or more is main, under 30 is additional', () => {
    expect(computeRoll(rec(30), span).entries[0].tier).toBe('main');
    expect(computeRoll(rec(29), span).entries[0].tier).toBe('additional');
  });
  it('with the rule off everyone is main (rule off)', () => {
    const rules = defaultRules(); rules.tier.on = false;
    expect(computeRoll(rec(5, rules), span).entries[0].tier).toBe('main');
  });
  it('a special thanks person is special thanks', () => {
    const r = computeRoll(record({ people: [person({ id: 's', specialThanks: true, group: 'outside' })] }), span);
    expect(r.entries[0].tier).toBe('special-thanks');
  });
});

describe('lead in the title', () => {
  const mk = (frac: number, rules = defaultRules()) =>
    computeRoll(record({ people: [person({ id: 'a', role: 'Lead Artist', leadFraction: frac })], work: days('a', 40), rules }), span).entries[0].role;
  it('kept at half the project or more', () => { expect(mk(0.5)).toBe('Lead Artist'); });
  it('dropped under half', () => { expect(mk(0.4)).toBe('Artist'); });
  it('kept always with the rule off (rule off)', () => {
    const rules = defaultRules(); rules.leadTitle.on = false;
    expect(mk(0.1, rules)).toBe('Lead Artist');
  });
});

describe('people who left, opt out, name', () => {
  it('people who left keep their credit', () => {
    const rec = record({ people: [person({ id: 'a', left: 'left', listed: false }), person({ id: 'b', left: 'let-go', listed: false })], work: [...days('a', 40), ...days('b', 40)] });
    const r = computeRoll(rec, span);
    expect(r.missing.map((m) => m.id)).toEqual(['a', 'b']);
    expect(r.missing.every((m) => m.left)).toBe(true);
  });
  it('a person who left is not missing with the keep rule off (rule off)', () => {
    const rules = defaultRules(); rules.keepLeft.on = false;
    const rec = record({ people: [person({ id: 'a', left: 'left', listed: false })], work: days('a', 40), rules });
    expect(computeRoll(rec, span).missing).toEqual([]);
  });
  it('an opt out recorded in writing removes the person from the roll and from missing', () => {
    const rec = record({ people: [person({ id: 'a', listed: false, optOut: { on: '2026-11-01', recordedBy: 'Producer', statement: 'Email from the person, 2026-10-30' } })], work: days('a', 40) });
    const r = computeRoll(rec, span);
    expect(r.missing).toEqual([]);
    expect(r.entries).toEqual([]);
    expect(r.optedOut).toEqual(['a']);
  });
  it('an opt out with no written record does not count and is flagged', () => {
    const p = person({ id: 'a', listed: false, optOut: { on: '', recordedBy: '', statement: '' } });
    const r = computeRoll(record({ people: [p], work: days('a', 40) }), span);
    expect(r.missing.map((m) => m.id)).toEqual(['a']);
    expect(r.issues.join(' ')).toMatch(/opt out/i);
  });
  it('writes the name the person wants and the role they want', () => {
    const rec = record({ people: [person({ id: 'a', name: 'Jo Smith', wantedName: 'Joanna Smith-Reyes', wantedRole: 'Environment Artist' })], work: days('a', 40) });
    const e = computeRoll(rec, span).entries[0];
    expect(e.displayName).toBe('Joanna Smith-Reyes');
    expect(e.role).toBe('Environment Artist');
  });
  it('uses the account name with the name rule off (rule off)', () => {
    const rules = defaultRules(); rules.name.on = false;
    const rec = record({ people: [person({ id: 'a', name: 'Jo Smith', wantedName: 'Joanna' })], work: days('a', 40), rules });
    expect(computeRoll(rec, span).entries[0].displayName).toBe('Jo Smith');
  });
});

describe('missing people and names without work', () => {
  it('missing = worked and not listed', () => {
    const rec = record({ people: [person({ id: 'a', listed: false }), person({ id: 'b' })], work: [...days('a', 2), ...days('b', 2)] });
    expect(computeRoll(rec, span).missing.map((m) => m.id)).toEqual(['a']);
  });
  it('names without work: listed with no work found, until confirmed', () => {
    const rec = record({ people: [person({ id: 'a' }), person({ id: 'b', confirmedNoWork: true })] });
    const r = computeRoll(rec, span);
    expect(r.namesWithoutWork.map((n) => n.id)).toEqual(['a']);
  });
  it('who is credited rule: minimum days', () => {
    const rules = defaultRules(); rules.whoIsCredited.minDays = 5;
    const rec = record({ people: [person({ id: 'a', listed: false })], work: days('a', 2), rules });
    expect(computeRoll(rec, span).missing).toEqual([]);
  });
  it('counts', () => {
    const rec = record({ people: [person({ id: 'a', listed: false, left: 'left' }), person({ id: 'b' }), person({ id: 'c', listed: false })], work: [...days('a', 3), ...days('b', 3), ...days('c', 3)] });
    const r = computeRoll(rec, span);
    expect(r.counts).toEqual({ worked: 3, listed: 1, missing: 2, missingLeft: 1, namesWithoutWork: 0 });
  });
});

describe('order and stacked credits', () => {
  const people = [
    person({ id: 'z', name: 'Ann Zed', discipline: 'Art' }),
    person({ id: 'a', name: 'Bo Alpha', discipline: 'Art' }),
    person({ id: 'l', name: 'Cy Lead', discipline: 'Art', role: 'Lead Artist', leadFraction: 1 }),
    person({ id: 'd', name: 'Di Design', discipline: 'Design' }),
    person({ id: 'f', name: 'Ed Finance', discipline: 'Finance', group: 'other-staff' }),
    person({ id: 'o', name: 'Fay Vendor', discipline: 'Art', group: 'outside' }),
  ];
  const work = people.flatMap((p) => days(p.id, 40));
  it('creative and technical, then other staff, then outside; by discipline; leads first; then last name', () => {
    const r = computeRoll(record({ people, work }), span);
    expect(r.entries.map((e) => e.id)).toEqual(['d', 'l', 'a', 'z', 'f', 'o']);
  });
  it('keeps list order with the order rule off (rule off)', () => {
    const rules = defaultRules(); rules.order.on = false;
    const r = computeRoll(record({ people, work, rules }), span);
    expect(r.entries.map((e) => e.id)).toEqual(['z', 'a', 'l', 'd', 'f', 'o']);
  });
  it('caps stacked credits at 3 and says which were cut', () => {
    const p = person({ id: 'a', roles: ['A', 'B', 'C', 'D', 'E'] });
    const e = computeRoll(record({ people: [p], work: days('a', 40) }), span).entries[0];
    expect(e.roles).toEqual(['A', 'B', 'C']);
    expect(e.cutRoles).toEqual(['D', 'E']);
  });
  it('no cap with the rule off (rule off)', () => {
    const rules = defaultRules(); rules.stackCap.on = false;
    const p = person({ id: 'a', roles: ['A', 'B', 'C', 'D'] });
    expect(computeRoll(record({ people: [p], work: days('a', 40), rules }), span).entries[0].roles).toHaveLength(4);
  });
});

describe('review and audit dates', () => {
  it('the review is done after 2 weeks', () => {
    const rec = record({ reviewStartedOn: '2026-11-20' });
    expect(reviewDone(rec, '2026-12-04')).toBe(true);
    expect(reviewDone(rec, '2026-12-03')).toBe(false);
    expect(reviewDone(record(), '2026-12-30')).toBe(false);
  });
  it('the review rule off means done (rule off)', () => {
    const rec = record(); rec.rules.review.on = false;
    expect(reviewDone(rec, '2026-12-01')).toBe(true);
  });
  it('the audit is due 3 months before launch', () => {
    expect(auditDue(record({ launchDate: '2027-06-15' }))).toBe('2027-03-15');
    expect(auditDue(record())).toBeNull();
  });
});

describe('credits outputs', () => {
  const people = [
    person({ id: 'd', name: 'Di Design', discipline: 'Design', role: 'Designer' }),
    person({ id: 'a', name: 'Bo Alpha', discipline: 'Art', role: 'Artist' }),
    person({ id: 'x', name: 'Xi Brief', discipline: 'Art', role: 'Artist' }),
  ];
  const work = [...days('d', 40), ...days('a', 40), ...days('x', 5)];
  const roll = computeRoll(record({ people, work }), span);
  it('text lists main then additional, by discipline', () => {
    expect(creditsText(roll)).toBe(['Design', 'Di Design, Designer', '', 'Art', 'Bo Alpha, Artist', '', 'Additional', 'Xi Brief, Artist'].join('\n'));
  });
  it('data file has tiers and entries', () => {
    const d = creditsData(roll);
    expect(d.main.map((e) => e.name)).toEqual(['Di Design', 'Bo Alpha']);
    expect(d.additional.map((e) => e.name)).toEqual(['Xi Brief']);
  });
  it('the roll frames play in the same order', () => {
    const f = creditsRoll(roll);
    expect(f.map((x) => x.text)).toEqual(['Design', 'Di Design', 'Designer', 'Art', 'Bo Alpha', 'Artist', 'Additional', 'Xi Brief', 'Artist']);
    expect(f[0].kind).toBe('heading');
  });
});
