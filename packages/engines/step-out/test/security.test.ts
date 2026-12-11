// Step Out security: no person may learn another person's entry, not even by a yes or no answer.
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, checkRoute, panelLine, visibleRoute, closedAccounts, type Declaration } from '../src/index';

const D = (over: Partial<Declaration> = {}): Declaration => ({ id: 'd1', person: 'dana', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...over });
const names = { dana: 'Dana', omar: 'Omar', rosa: 'Rosa', priya: 'Priya', lena: 'Lena' };
const route = (decls: Declaration[], over: Record<string, unknown> = {}) => checkRoute({
  counterparty: 'Northwind', day: '2026-06-01', approvers: ['dana', 'omar'], needed: 1, decls, rules: DEFAULT_RULES, deputies: {}, groupMembers: [], keepers: ['priya'], names, ...over,
} as any);

describe('a viewer who is neither the keeper nor the person gets the same line, whatever the declarations say', () => {
  it('shows nothing for a conflict, for no conflict, and for an invalid route, until the hand over is announced', () => {
    const conflict = route([D()]);
    const none = route([]);
    const invalid = route([D()], { approvers: ['dana'], needed: 1, rules: { ...DEFAULT_RULES, keeperIsDeputy: false } });
    const lines = [conflict, none, invalid].map((r) => panelLine(r, 'rosa', ['priya'], names));
    expect(lines).toEqual(['', '', '']);
    expect(new Set(lines).size).toBe(1);
  });
  it('says what happened once the hand over is announced', () => {
    expect(panelLine(route([D()]), 'rosa', ['priya'], names, true)).toBe('An approver stepped out. Omar decides instead.');
  });
  it('still says the rule needs more people than are named, which depends on no declaration', () => {
    const r = route([], { approvers: ['omar'], needed: 2 });
    expect(panelLine(r, 'rosa', ['priya'], names)).toBe('The rule needs 2 approvals and only 1 person is named. Add another approver.');
  });
  it('the keeper and the person themselves still see their lines', () => {
    const r = route([D()]);
    expect(panelLine(r, 'priya', ['priya'], names)).toContain('Dana must step out.');
    expect(panelLine(r, 'dana', ['priya'], names)).toContain('You must step out.');
    expect(panelLine(route([]), 'priya', ['priya'], names)).toBe('No approver here has a declared interest.');
  });
});

describe('the route a viewer may read hides a noted entry too', () => {
  it('gives a non keeper none of the noted entries of others, and the keeper all', () => {
    const noted = D({ noted: { reason: 'A blind trust holds the shares', by: 'priya', at: '2026-03-10' } });
    const r = route([noted]);
    expect(r.noted).toHaveLength(1);
    expect(visibleRoute(r, 'rosa', ['priya']).noted).toEqual([]);
    expect(visibleRoute(r, 'dana', ['priya']).noted).toHaveLength(1);
    expect(visibleRoute(r, 'priya', ['priya']).noted).toHaveLength(1);
  });
});

describe('the personal data report', () => {
  it('names the closed accounts that the app holds, and no other', () => {
    expect(closedAccounts(['a', 'b', 'c'], [{ accountId: 'a', status: 'closed' }, { accountId: 'b', status: 'updated' }, { accountId: 'x', status: 'closed' }])).toEqual(['a']);
    expect(closedAccounts(['a'], [])).toEqual([]);
  });
});
