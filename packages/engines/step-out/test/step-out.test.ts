import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES, plainName, sameName, isOpen, matchDeclaration, declarationSentence, fmtDate, checkRoute, routeLine,
  visibleDeclarations, panelLine, validateDeclaration, canProposeSameName, quarterOf, lookBack, parseApprovals, roundStatus, sampleCast,
  type Declaration, type Person,
} from '../src/index';

const D = (over: Partial<Declaration> = {}): Declaration => ({ id: 'd1', person: 'dana', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...over });

describe('names are made plain, and nothing fuzzy decides', () => {
  it('drops case, punctuation and legal endings', () => {
    expect(plainName('Northwind Ltd.')).toBe('northwind');
    expect(plainName('NORTHWIND, INC.')).toBe('northwind');
    expect(plainName('Northwind Co., Ltd')).toBe('northwind');
    expect(plainName('Müller GmbH')).toBe('muller');
    expect(plainName('Smith & Sons LLC')).toBe('smith and sons');
    expect(plainName('Harbour   Catering')).toBe('harbour catering');
    expect(plainName('Ltd')).toBe('');
  });
  it('matches equal plain names', () => {
    expect(sameName('Northwind', 'northwind LTD.')).toBe(true);
    expect(sameName('Smith & Sons', 'Smith and Sons Inc')).toBe(true);
  });
  it('does not match a near miss', () => {
    expect(sameName('Northwind', 'North Wind')).toBe(false);
    expect(sameName('Northwind', 'Northwind Traders')).toBe(false);
    expect(sameName('Northwind', 'Northwinds')).toBe(false);
    expect(sameName('', 'Ltd')).toBe(false);
  });
  it('matches a name the keeper accepted', () => {
    expect(sameName('Harbour Catering Co', 'Harbour Catering', ['Harbour Catering Co'])).toBe(true);
    expect(sameName('Harbor Catering', 'Harbour Catering', [])).toBe(false);
    expect(sameName('Harbor Catering', 'Harbour Catering', ['Harbor Catering Inc.'])).toBe(true);
  });
});

describe('when a declaration is open', () => {
  it('counts on and after the day it starts, not before', () => {
    expect(isOpen(D(), '2026-03-02', DEFAULT_RULES)).toBe(false);
    expect(isOpen(D(), '2026-03-03', DEFAULT_RULES)).toBe(true);
    expect(isOpen(D(), '2026-09-01', DEFAULT_RULES)).toBe(true);
  });
  it('stops on the day it ended: "not ended" means the end day has not come', () => {
    expect(isOpen(D({ until: '2026-06-30' }), '2026-06-29', DEFAULT_RULES)).toBe(true);
    expect(isOpen(D({ until: '2026-06-30' }), '2026-06-30', DEFAULT_RULES)).toBe(false);
    expect(isOpen(D({ until: '2026-06-30' }), '2026-07-01', DEFAULT_RULES)).toBe(false);
  });
  it('counts a former employer for 2 years after the person left', () => {
    const d = D({ kind: 'former-employer', share: undefined, since: '2025-01-15' });
    expect(isOpen(d, '2027-01-15', DEFAULT_RULES)).toBe(true);
    expect(isOpen(d, '2027-01-16', DEFAULT_RULES)).toBe(false);
    expect(isOpen(d, '2026-06-01', { ...DEFAULT_RULES, formerEmployerYears: 1.5 })).toBe(true);
    expect(isOpen(d, '2026-06-01', { ...DEFAULT_RULES, formerEmployerYears: 1 })).toBe(false);
    expect(isOpen(d, '2026-06-01', { ...DEFAULT_RULES, formerEmployerYears: 0.25 })).toBe(false);
  });
  it('counts ownership from the threshold, 10 percent by default', () => {
    expect(isOpen(D({ share: 10 }), '2026-04-01', DEFAULT_RULES)).toBe(true);
    expect(isOpen(D({ share: 9.9 }), '2026-04-01', DEFAULT_RULES)).toBe(false);
    expect(isOpen(D({ share: 9.9 }), '2026-04-01', { ...DEFAULT_RULES, ownershipThresholdPercent: 5 })).toBe(true);
    expect(isOpen(D({ share: undefined }), '2026-04-01', DEFAULT_RULES)).toBe(false);
  });
  it('counts a relative, a payment and an outside business with no share', () => {
    for (const kind of ['relative', 'paid-by', 'outside-business', 'other'] as const) {
      expect(isOpen(D({ kind, share: undefined }), '2026-04-01', DEFAULT_RULES), kind).toBe(true);
    }
  });
});

describe('the match', () => {
  const decls = [D(), D({ id: 'd2', person: 'omar', counterparty: 'Acme', kind: 'relative', share: undefined })];
  it('finds a blocking declaration of that person for that firm', () => {
    expect(matchDeclaration('dana', 'Northwind Ltd.', decls, '2026-05-01', DEFAULT_RULES).blocking?.id).toBe('d1');
    expect(matchDeclaration('omar', 'Northwind', decls, '2026-05-01', DEFAULT_RULES).blocking).toBeNull();
    expect(matchDeclaration('dana', 'Acme', decls, '2026-05-01', DEFAULT_RULES).blocking).toBeNull();
  });
  it('"noted, does not block" is reported as noted, not as blocking', () => {
    const noted = D({ noted: { reason: 'Shares are held in a blind trust', by: 'priya', at: '2026-03-10' } });
    const m = matchDeclaration('dana', 'Northwind', [noted], '2026-05-01', DEFAULT_RULES);
    expect(m.blocking).toBeNull();
    expect(m.noted?.id).toBe('d1');
  });
  it('is not found before the declaration starts', () => {
    expect(matchDeclaration('dana', 'Northwind', decls, '2026-03-02', DEFAULT_RULES).blocking).toBeNull();
  });
  it('writes the sentence for each kind', () => {
    expect(fmtDate('2026-03-03')).toBe('3 Mar 2026');
    expect(declarationSentence(D())).toBe('Declared a 12% share in Northwind on 3 Mar 2026.');
    expect(declarationSentence(D({ kind: 'relative', share: undefined }))).toBe('Declared a close relative at Northwind on 3 Mar 2026.');
    expect(declarationSentence(D({ kind: 'former-employer', share: undefined }))).toBe('Declared that they left Northwind on 3 Mar 2026.');
    expect(declarationSentence(D({ kind: 'paid-by', share: undefined }))).toBe('Declared a payment from Northwind on 3 Mar 2026.');
    expect(declarationSentence(D({ kind: 'outside-business', share: undefined }))).toBe('Declared an outside business with Northwind on 3 Mar 2026.');
    expect(declarationSentence(D({ kind: 'other', share: undefined }))).toBe('Declared an interest in Northwind on 3 Mar 2026.');
  });
});

describe('the deputy and the route', () => {
  const people: Person[] = ['dana', 'omar', 'lena', 'ines', 'priya', 'marc'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const base = (over: Record<string, unknown> = {}) => ({
    counterparty: 'Northwind', day: '2026-06-01', approvers: ['dana', 'omar'], needed: 1,
    decls: [D()], rules: DEFAULT_RULES, deputies: {} as Record<string, string[]>, groupMembers: ['dana', 'omar'], keepers: ['priya'], names, ...over,
  });
  it('is valid when enough approvers are left, and says who decides instead', () => {
    const r = checkRoute(base());
    expect(r.valid).toBe(true);
    expect(r.stepOut.map((s) => s.person)).toEqual(['dana']);
    expect(r.decides).toEqual(['omar']);
    expect(r.added).toEqual([]);
  });
  it('takes the named deputy first', () => {
    const r = checkRoute(base({ needed: 2, deputies: { dana: ['marc'] }, groupMembers: ['dana', 'omar', 'lena'] }));
    expect(r.valid).toBe(true);
    expect(r.added).toEqual([{ for: 'dana', deputy: 'marc', via: 'named' }]);
    expect(r.decides).toEqual(['omar', 'marc']);
  });
  it('skips a named deputy who has an interest too, then takes another group member, then the keeper', () => {
    const decls = [D(), D({ id: 'd2', person: 'marc' })];
    const r = checkRoute(base({ decls, needed: 2, deputies: { dana: ['marc'] }, groupMembers: ['dana', 'omar', 'lena'] }));
    expect(r.added).toEqual([{ for: 'dana', deputy: 'lena', via: 'group' }]);
    const k = checkRoute(base({ decls, needed: 2, deputies: { dana: ['marc'] }, groupMembers: ['dana', 'omar'] }));
    expect(k.added).toEqual([{ for: 'dana', deputy: 'priya', via: 'keeper' }]);
  });
  it('does not use the keeper when the setting is off, and does not use one deputy twice', () => {
    const r = checkRoute(base({ needed: 2, rules: { ...DEFAULT_RULES, keeperIsDeputy: false } }));
    expect(r.valid).toBe(false);
    const decls = [D(), D({ id: 'd2', person: 'omar' })];
    const two = checkRoute(base({ decls, approvers: ['dana', 'omar'], needed: 2, deputies: { dana: ['lena'], omar: ['lena', 'ines'] }, groupMembers: ['dana', 'omar'] }));
    expect(two.added.map((a) => a.deputy)).toEqual(['lena', 'ines']);
  });
  it('says there is no valid route, and what would fix it', () => {
    const decls = [D({ person: 'omar' }), D({ id: 'd2', person: 'ines' }), D({ id: 'd3', person: 'priya' })];
    const r = checkRoute(base({ decls, approvers: ['omar', 'ines', 'lena'], needed: 2, groupMembers: ['omar', 'ines', 'lena'] }));
    expect(r.valid).toBe(false);
    expect(routeLine(r, { id: 'priya', keepers: ['priya'] }, names)).toBe('No valid route. 2 of 3 approvers must step out and the rule needs 2. Add a deputy for Omar or for Ines.');
  });
  it('a noted declaration does not make anyone step out', () => {
    const noted = D({ noted: { reason: 'A blind trust holds the shares', by: 'priya', at: '2026-03-10' } });
    const r = checkRoute(base({ decls: [noted] }));
    expect(r.stepOut).toEqual([]);
    expect(r.noted.map((n) => n.person)).toEqual(['dana']);
    expect(r.valid).toBe(true);
  });
  it('one line for one person, "A, B or C" for more', () => {
    const decls = [D({ person: 'omar' }), D({ id: 'd2', person: 'ines' }), D({ id: 'd3', person: 'lena' })];
    const r = checkRoute(base({ decls, approvers: ['omar', 'ines', 'lena'], needed: 1, groupMembers: ['omar', 'ines', 'lena'], rules: { ...DEFAULT_RULES, keeperIsDeputy: false } }));
    expect(routeLine(r, { id: 'priya', keepers: ['priya'] }, names)).toBe('No valid route. 3 of 3 approvers must step out and the rule needs 1. Add a deputy for Omar, Ines or Lena.');
  });
});

describe('who sees what', () => {
  const names = { dana: 'Dana', omar: 'Omar', priya: 'Priya', rosa: 'Rosa' };
  const r = checkRoute({ counterparty: 'Northwind', day: '2026-06-01', approvers: ['dana', 'omar'], needed: 1, decls: [D()], rules: DEFAULT_RULES, deputies: {}, groupMembers: ['dana', 'omar'], keepers: ['priya'], names });
  const decls = [D(), D({ id: 'd2', person: 'omar', counterparty: 'Acme' })];
  it('the keeper sees the whole register', () => {
    expect(visibleDeclarations('priya', ['priya'], decls)).toHaveLength(2);
  });
  it('a person sees only their own declarations', () => {
    expect(visibleDeclarations('dana', ['priya'], decls).map((d) => d.id)).toEqual(['d1']);
    expect(visibleDeclarations('rosa', ['priya'], decls)).toEqual([]);
  });
  it('the keeper sees the reason, the person sees it in the first person, everyone else sees no reason', () => {
    expect(panelLine(r, 'priya', ['priya'], names)).toBe('Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead.');
    expect(panelLine(r, 'dana', ['priya'], names)).toBe('You must step out. You declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead.');
    const other = panelLine(r, 'rosa', ['priya'], names, true);
    expect(other).toBe('An approver stepped out. Omar decides instead.');
    for (const secret of ['12%', 'share', 'Dana', 'Declared', 'Mar 2026']) expect(other).not.toContain(secret);
  });
  it('shows nothing when nobody steps out', () => {
    const none = checkRoute({ counterparty: 'Other Co', day: '2026-06-01', approvers: ['dana', 'omar'], needed: 1, decls, rules: DEFAULT_RULES, deputies: {}, groupMembers: [], keepers: ['priya'], names });
    expect(panelLine(none, 'priya', ['priya'], names)).toBe('No approver here has a declared interest.');
  });
  it('a conflicted approver with no deputy is told so, even when they are the keeper', () => {
    const solo = checkRoute({ counterparty: 'Acme Ltd', day: '2026-06-01', approvers: ['dana'], needed: 1, decls: [D({ counterparty: 'Acme' })], rules: DEFAULT_RULES, deputies: {}, groupMembers: [], keepers: ['dana'], names });
    expect(solo.valid).toBe(false);
    expect(panelLine(solo, 'dana', ['dana'], names)).toBe('You must step out. You declared a 12% share in Acme on 3 Mar 2026. No deputy is set: add one. No valid route. 1 of 1 approvers must step out and the rule needs 1. Add a deputy for Dana.');
    expect(panelLine(solo, 'omar', ['priya'], names, true)).toBe('No valid route yet. Ask the keeper.');
    expect(panelLine(solo, 'priya', ['priya'], names)).toBe('No valid route. 1 of 1 approvers must step out and the rule needs 1. Add a deputy for Dana.');
  });
  it('only the keeper may propose that two names are one firm', () => {
    expect(canProposeSameName('priya', ['priya'])).toEqual({ ok: true });
    expect(canProposeSameName('dana', ['priya']).ok).toBe(false);
  });
});

describe('what a declaration may say', () => {
  const ok = { counterparty: 'Northwind', kind: 'ownership', share: 12, since: '2026-03-03', note: '' };
  it('accepts a good one', () => {
    expect(validateDeclaration(ok, '2026-12-06')).toEqual({ ok: true });
  });
  it('refuses a kind that is not one of the six', () => {
    const r = validateDeclaration({ ...ok, kind: 'friend' }, '2026-12-06');
    expect(r.ok).toBe(false);
  });
  it('refuses a share that is not a number from 0 to 100, and an ownership with no share', () => {
    expect(validateDeclaration({ ...ok, share: 101 }, '2026-12-06').ok).toBe(false);
    expect(validateDeclaration({ ...ok, share: -1 }, '2026-12-06').ok).toBe(false);
    expect(validateDeclaration({ ...ok, share: Number.NaN }, '2026-12-06').ok).toBe(false);
    expect(validateDeclaration({ ...ok, share: undefined }, '2026-12-06').ok).toBe(false);
    expect(validateDeclaration({ ...ok, kind: 'relative', share: undefined }, '2026-12-06').ok).toBe(true);
  });
  it('refuses a date in the future or one that is not a date', () => {
    expect(validateDeclaration({ ...ok, since: '2027-01-01' }, '2026-12-06').ok).toBe(false);
    expect(validateDeclaration({ ...ok, since: 'last spring' }, '2026-12-06').ok).toBe(false);
  });
  it('refuses an empty counterparty and a very long note', () => {
    expect(validateDeclaration({ ...ok, counterparty: '  ' }, '2026-12-06').ok).toBe(false);
    expect(validateDeclaration({ ...ok, note: 'x'.repeat(501) }, '2026-12-06').ok).toBe(false);
  });
});

describe('the look back', () => {
  it('finds the quarter of a day', () => {
    expect(quarterOf('2026-12-06')).toEqual({ start: '2026-10-01', end: '2026-12-31' });
    expect(quarterOf('2026-02-01')).toEqual({ start: '2026-01-01', end: '2026-03-31' });
  });
  it('reads the approvals of a request', () => {
    const answer = { values: [{ id: '5', name: 'Approve', finalDecision: 'approved', completedDate: { iso8601: '2026-11-02T10:00:00+0000' }, approvers: [{ approver: { accountId: 'dana' }, approverDecision: 'approved' }, { approver: { accountId: 'omar' }, approverDecision: 'pending' }] }, { id: '6', finalDecision: 'pending', approvers: [] }] };
    const a = parseApprovals('PG-1', 'Northwind', answer);
    expect(a).toEqual([{ requestKey: 'PG-1', counterparty: 'Northwind', day: '2026-11-02', decisions: [{ person: 'dana', decision: 'approved' }] }]);
  });
  const rec = (n: number, person: string, counterparty: string, day: string) => ({ requestKey: `R-${n}`, counterparty, day, decisions: [{ person, decision: 'approved' as const }] });
  const decls = [D()];
  it('counts approvals in the quarter and the ones made by a person with a declared interest', () => {
    const approvals = [rec(1, 'dana', 'Northwind Ltd', '2026-11-02'), rec(2, 'omar', 'Northwind', '2026-11-03'), rec(3, 'dana', 'Acme', '2026-11-04'), rec(4, 'dana', 'Northwind', '2026-09-30')];
    const r = lookBack(approvals, decls, quarterOf('2026-12-06'), DEFAULT_RULES);
    expect(r.total).toBe(3);
    expect(r.flagged).toHaveLength(1);
    expect(r.flagged[0]).toMatchObject({ requestKey: 'R-1', person: 'dana', declarationId: 'd1' });
    expect(r.line).toBe('3 approvals this quarter. 1 was made by a person with a declared interest.');
  });
  it('does not flag an approval made before the declaration began, or a noted one', () => {
    const early = lookBack([rec(1, 'dana', 'Northwind', '2026-03-02')], decls, quarterOf('2026-03-10'), DEFAULT_RULES);
    expect(early.flagged).toEqual([]);
    const noted = lookBack([rec(1, 'dana', 'Northwind', '2026-11-02')], [D({ noted: { reason: 'A blind trust holds the shares', by: 'p', at: '2026-03-10' } })], quarterOf('2026-11-10'), DEFAULT_RULES);
    expect(noted.flagged).toEqual([]);
  });
  it('says none when none', () => {
    expect(lookBack([rec(1, 'dana', 'Acme', '2026-11-02')], decls, quarterOf('2026-11-10'), DEFAULT_RULES).line).toBe('1 approval this quarter. None were made by a person with a declared interest.');
  });
});

describe('the yearly round', () => {
  it('lists who answered and who did not', () => {
    const people: Person[] = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
    const r = roundStatus(people, [{ person: 'a', at: '2026-12-01', nothingNew: true }, { person: 'b', at: '2025-12-01', nothingNew: true }], 2026);
    expect(r.answered.map((p) => p.id)).toEqual(['a']);
    expect(r.notAnswered.map((p) => p.id)).toEqual(['b', 'c']);
  });
});

describe('the sample cast, section 13 of the plan', () => {
  const s = sampleCast();
  it('has 8 people, 6 declarations and 41 approvals this quarter', () => {
    expect(s.people).toHaveLength(8);
    expect(s.declarations).toHaveLength(6);
    expect(s.approvals).toHaveLength(41);
  });
  it('says 41 approvals, 3 by a person with a declared interest', () => {
    const r = lookBack(s.approvals, s.declarations, quarterOf(s.today), s.rules);
    expect(r.line).toBe('41 approvals this quarter. 3 were made by a person with a declared interest.');
  });
  it('Northwind: Dana must step out, Omar decides instead', () => {
    const req = s.requests.find((x) => x.key === 'SO-1')!;
    const r = checkRoute({ counterparty: req.counterparty, day: s.today, approvers: req.approvers, needed: req.needed, decls: s.declarations, rules: s.rules, deputies: s.deputies, groupMembers: req.groupMembers, keepers: s.keepers, names: s.names });
    expect(panelLine(r, s.keepers[0], s.keepers, s.names)).toBe('Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead.');
  });
  it('Catering contract: no valid route', () => {
    const req = s.requests.find((x) => x.key === 'SO-2')!;
    const r = checkRoute({ counterparty: req.counterparty, day: s.today, approvers: req.approvers, needed: req.needed, decls: s.declarations, rules: s.rules, deputies: s.deputies, groupMembers: req.groupMembers, keepers: s.keepers, names: s.names });
    expect(routeLine(r, { id: s.keepers[0], keepers: s.keepers }, s.names)).toBe('No valid route. 2 of 3 approvers must step out and the rule needs 2. Add a deputy for Omar or for Ines.');
  });
  it('the small holding and the noted declaration do not block', () => {
    const rosa = matchDeclaration('rosa', 'Northwind', s.declarations, s.today, s.rules);
    expect(rosa.blocking).toBeNull();
    const tomas = matchDeclaration('tomas', 'Acme Ltd', s.declarations, s.today, s.rules);
    expect(tomas.blocking).toBeNull();
    expect(tomas.noted).not.toBeNull();
  });
});
