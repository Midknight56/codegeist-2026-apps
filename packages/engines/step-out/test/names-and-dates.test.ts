// Other names, days a declaration counts, duplicates and legal endings.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES, plainName, sameName, isOpen, matchDeclaration, checkRoute, panelLine, routeLine, visibleRoute, validateDeclaration, lookBack,
  parseApprovals, type Declaration,
} from '../src/index';

const D = (over: Partial<Declaration> = {}): Declaration => ({ id: 'd1', person: 'dana', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...over });
const names = { dana: 'Dana', omar: 'Omar', lena: 'Lena', ines: 'Ines', priya: 'Priya', marc: 'Marc' };
const route = (over: Record<string, unknown> = {}) => checkRoute({
  counterparty: 'Northwind', day: '2026-06-01', approvers: ['dana', 'omar'], needed: 1, decls: [D()], rules: DEFAULT_RULES, deputies: {}, groupMembers: [], keepers: ['priya'], names, ...over,
} as any);

describe('an other name must match the request, never the declared name', () => {
  it('does not match every firm because an other name equals the declared name', () => {
    expect(sameName('Lakeside Print', 'Harbour Catering', ['Harbour Catering Co'])).toBe(false);
  });
  it('matches through the other names only', () => {
    const d = D({ counterparty: 'Harbour Catering', otherNames: ['Harbor Catering Inc.'] });
    expect(matchDeclaration('dana', 'Harbor Catering', [d], '2026-06-01', DEFAULT_RULES).blocking).not.toBeNull();
    expect(matchDeclaration('dana', 'Lakeside Print', [d], '2026-06-01', DEFAULT_RULES).blocking).toBeNull();
    expect(matchDeclaration('dana', 'Harbor Catering', [{ ...d, otherNames: [] }], '2026-06-01', DEFAULT_RULES).blocking).toBeNull();
  });
  it('a route steps a person out through an other name', () => {
    const d = D({ counterparty: 'Harbour Catering', otherNames: ['Harbor Catering Inc.'], kind: 'relative', share: undefined });
    expect(route({ counterparty: 'Harbor Catering', decls: [d] }).stepOut.map((s) => s.person)).toEqual(['dana']);
    expect(route({ counterparty: 'Lakeside Print', decls: [d] }).stepOut).toEqual([]);
  });
  it('a name that is only a legal ending or punctuation never matches', () => {
    expect(sameName('Ltd.', 'Ltd', ['---'])).toBe(false);
    expect(sameName('---', '---', ['---'])).toBe(false);
    expect(sameName('Acme', 'Acme Ltd', ['Ltd', ''])).toBe(true);
    expect(sameName('Beta', 'Acme', ['Ltd', ''])).toBe(false);
  });
});

describe('a declaration that ended today does not count today', () => {
  it('is open the day before its end day, and closed on it', () => {
    const d = D({ until: '2026-06-30' });
    expect(isOpen(d, '2026-06-29', DEFAULT_RULES)).toBe(true);
    expect(isOpen(d, '2026-06-30', DEFAULT_RULES)).toBe(false);
    expect(isOpen(d, '2026-07-01', DEFAULT_RULES)).toBe(false);
  });
  it('declared and ended on the same day never counts', () => {
    expect(isOpen(D({ since: '2026-06-01', until: '2026-06-01' }), '2026-06-01', DEFAULT_RULES)).toBe(false);
  });
  it('the red line is gone the moment the person ends it', () => {
    const ended = D({ counterparty: 'Acme', until: '2026-06-01' });
    expect(matchDeclaration('dana', 'Acme Ltd', [ended], '2026-06-01', DEFAULT_RULES).blocking).toBeNull();
  });
});

describe('duplicates, blanks and a rule that needs nobody', () => {
  it('counts a person once', () => {
    const r = route({ approvers: ['omar', 'omar'], needed: 2, decls: [], keepers: [] });
    expect(r.valid).toBe(false);
    expect(r.decides).toEqual(['omar']);
  });
  it('does not count a blank id as an approver or a deputy', () => {
    expect(route({ approvers: ['', 'omar'], needed: 2, decls: [], keepers: [] }).valid).toBe(false);
    const r = route({ approvers: ['dana', 'omar'], needed: 2, groupMembers: ['', 'ines'], keepers: [''] });
    expect(r.added.map((a) => a.deputy)).toEqual(['ines']);
    expect(route({ approvers: ['dana', 'omar'], needed: 2, groupMembers: [''], keepers: [''] }).valid).toBe(false);
  });
  it('is not valid when the rule needs none, or a number that is not one', () => {
    for (const needed of [0, -1, Number.NaN]) {
      const r = route({ needed });
      expect(r.valid, String(needed)).toBe(false);
      expect(r.problem).toMatch(/at least 1/);
    }
  });
});

describe('legal endings', () => {
  it('does not strip ordinary words that are also legal endings in some countries', () => {
    expect(plainName('Willow Spa LLC')).toBe('willow spa');
    expect(sameName('Willow Spa', 'Willow Ltd')).toBe(false);
    expect(sameName('Valley Ag Inc', 'Valley Ltd')).toBe(false);
    expect(sameName('The Spa', 'The Co')).toBe(false);
    expect(sameName('Northwind SA', 'Northwind')).toBe(false);
  });
  it('strips dotted forms', () => {
    for (const n of ['Northwind L.L.C.', 'Northwind S.p.A.', 'Northwind B.V.', 'Northwind S.A.', 'Northwind G.m.b.H.', 'Northwind N.V.', 'Northwind A.G.', 'Northwind, Inc.', 'Northwind Pty. Ltd.']) {
      expect(sameName(n, 'Northwind'), n).toBe(true);
    }
  });
  it('still strips two endings in a row', () => {
    expect(plainName('Northwind Co., Ltd')).toBe('northwind');
    expect(plainName('Acme Pty Ltd')).toBe('acme');
    expect(plainName('Acme Sdn Bhd')).toBe('acme');
  });
});

describe('the deputy order is tier by tier', () => {
  it('takes the named deputy of the second person before a group member for the first', () => {
    const decls = [D({ person: 'dana' }), D({ id: 'd2', person: 'omar' })];
    const r = route({ approvers: ['dana', 'omar', 'lena'], needed: 2, decls, deputies: { omar: ['marc'] }, groupMembers: ['ines'] });
    expect(r.added).toEqual([{ for: 'omar', deputy: 'marc', via: 'named' }]);
    expect(r.valid).toBe(true);
  });
  it('does not let a group fallback take the named deputy of another person', () => {
    const decls = [D({ person: 'dana' }), D({ id: 'd2', person: 'omar' })];
    const r = route({ approvers: ['dana', 'omar'], needed: 2, decls, deputies: { omar: ['marc'] }, groupMembers: ['marc', 'ines'] });
    expect(r.added).toEqual([{ for: 'omar', deputy: 'marc', via: 'named' }, { for: 'dana', deputy: 'ines', via: 'group' }]);
  });
});

describe('what each viewer sees', () => {
  it('says plainly when the rule needs more people than are named', () => {
    const r = route({ approvers: ['omar'], needed: 2, decls: [] });
    expect(r.valid).toBe(false);
    for (const v of ['priya', 'omar', 'lena']) expect(panelLine(r, v, ['priya'], names)).toBe('The rule needs 2 approvals and only 1 person is named. Add another approver.');
  });
  it('a keeper who must step out also sees the others who must', () => {
    const decls = [D({ person: 'priya' }), D({ id: 'd2', person: 'omar' })];
    const r = route({ approvers: ['priya', 'omar', 'lena'], needed: 1, decls, keepers: ['priya'] });
    const line = panelLine(r, 'priya', ['priya'], names);
    expect(line).toContain('You must step out.');
    expect(line).toContain('Omar must step out.');
    expect(line).toContain('Lena decides instead.');
  });
  it('does not say that no deputy is set when one is', () => {
    const decls = [D({ person: 'dana' }), D({ id: 'd2', person: 'omar' })];
    const r = route({ approvers: ['dana', 'omar', 'lena'], needed: 3, decls, deputies: { dana: ['marc'] }, rules: { ...DEFAULT_RULES, keeperIsDeputy: false } });
    expect(r.valid).toBe(false);
    expect(panelLine(r, 'dana', ['priya'], names)).not.toContain('No deputy is set: add one.');
    expect(panelLine(r, 'dana', ['priya'], names)).toContain('Ask the keeper');
    expect(panelLine(r, 'omar', ['priya'], names)).toContain('No deputy is set: add one.');
  });
  it('gives a person only their own declaration in the route they may read', () => {
    const decls = [D({ person: 'dana' }), D({ id: 'd2', person: 'omar', counterparty: 'Northwind Ltd' })];
    const r = route({ approvers: ['dana', 'omar', 'lena'], needed: 1, decls });
    const dana = visibleRoute(r, 'dana', ['priya']);
    expect(dana.stepOut.map((s) => s.person)).toEqual(['dana']);
    const other = visibleRoute(r, 'lena', ['priya']);
    expect(other.stepOut).toEqual([]);
    expect(other.noted).toEqual([]);
    expect(JSON.stringify(other)).not.toContain('12');
    expect(visibleRoute(r, 'priya', ['priya']).stepOut).toHaveLength(2);
    expect(other.decides).toEqual(r.decides);
  });
  it('a route view for a non keeper never shows the invalid line with names', () => {
    const decls = [D({ person: 'dana' })];
    const r = route({ approvers: ['dana'], needed: 1, decls, rules: { ...DEFAULT_RULES, keeperIsDeputy: false } });
    expect(routeLine(r, { id: 'lena', keepers: ['priya'] }, names)).toBe('');
    expect(routeLine(r, { id: 'lena', keepers: ['priya'] }, names, true)).toBe('No valid route yet. Ask the keeper.');
  });
});

describe('rules that were not tested', () => {
  const rec = (n: number, persons: string[], day: string, decision: 'approved' | 'declined' = 'approved') => ({ requestKey: `R-${n}`, counterparty: 'Northwind', day, decisions: persons.map((p) => ({ person: p, decision })) });
  const Q = { start: '2026-10-01', end: '2026-12-31' };
  it('leaves out an approval after the quarter ended', () => {
    expect(lookBack([rec(1, ['dana'], '2027-01-02')], [D()], Q, DEFAULT_RULES).total).toBe(0);
  });
  it('counts one approval once when two people on it have an interest', () => {
    const r = lookBack([rec(1, ['dana', 'omar'], '2026-11-02')], [D(), D({ id: 'd2', person: 'omar' })], Q, DEFAULT_RULES);
    expect(r.flaggedCount).toBe(1);
    expect(r.flagged).toHaveLength(2);
    expect(r.line).toBe('1 approval this quarter. 1 was made by a person with a declared interest.');
  });
  it('reads a declined approval and a person who declined', () => {
    const answer = { values: [{ id: '1', finalDecision: 'declined', completedDate: '2026-11-02T10:00:00+0000', approvers: [{ approver: { accountId: 'dana' }, approverDecision: 'declined' }] }] };
    expect(parseApprovals('R-1', 'Northwind', answer)).toEqual([{ requestKey: 'R-1', counterparty: 'Northwind', day: '2026-11-02', decisions: [{ person: 'dana', decision: 'declined' }] }]);
  });
  it('accepts a declaration that starts today', () => {
    expect(validateDeclaration({ counterparty: 'Northwind', kind: 'relative', since: '2026-12-06' }, '2026-12-06')).toEqual({ ok: true });
  });
});

describe('small cases', () => {
  it('refuses a firm name that is only punctuation or a legal ending', () => {
    for (const counterparty of ['Ltd.', '---', 'Inc', '  .  ']) {
      const v = validateDeclaration({ counterparty, kind: 'relative', since: '2026-03-03' }, '2026-12-06');
      expect(v.ok, counterparty).toBe(false);
    }
  });
  it('skips an approver that has no account id', () => {
    const answer = { values: [{ id: '1', finalDecision: 'approved', completedDate: '2026-11-02T10:00:00+0000', approvers: [{ approver: {}, approverDecision: 'approved' }, { approver: { accountId: '' }, approverDecision: 'approved' }, { approver: { accountId: 'omar' }, approverDecision: 'approved' }] }] };
    expect(parseApprovals('R-1', 'Northwind', answer)[0].decisions).toEqual([{ person: 'omar', decision: 'approved' }]);
  });
});
