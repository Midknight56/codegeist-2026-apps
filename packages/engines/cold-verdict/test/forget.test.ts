import { describe, it, expect } from 'vitest';
import { accountsStored, forgetAccounts, buildSample } from '../src/index';

const data = {
  delegates: [{ accountId: 'u1', name: 'Dana Lee' }, { accountId: 'u2', name: 'Sam Ode' }],
  holds: [{ ticket: 'a', decidedBy: 'Dana Lee', decidedById: 'u1', reason: 'r' }, { ticket: 'b', decidedBy: 'Ana Ito', decidedById: 'u3', reason: 'r' }],
  profile: { ...buildSample().profile, acceptedBy: 'Ana Ito', acceptedById: 'u3' },
};

describe('personal data: every stored account is reported, and a closed one is erased', () => {
  it('lists each account once', () => {
    expect(accountsStored(data).sort()).toEqual(['u1', 'u2', 'u3']);
    expect(accountsStored({ delegates: [], holds: [], profile: null })).toEqual([]);
  });
  it('removes the closed account and its name, and keeps the decision', () => {
    const out = forgetAccounts(data, ['u1', 'u3']);
    expect(out.delegates).toEqual([{ accountId: 'u2', name: 'Sam Ode' }]);
    expect(out.holds[0]).toEqual({ ticket: 'a', decidedBy: 'Former member', reason: 'r' });
    expect(out.holds[1].decidedBy).toBe('Former member');
    expect(out.profile?.acceptedBy).toBe('Former member');
    expect(out.profile?.acceptedById).toBeUndefined();
    expect(JSON.stringify(out)).not.toMatch(/Dana|Ana Ito|u1|u3/);
  });
});

describe('personal data: a waiting suggestion holds the account of who asked', () => {
  const asked = { delegates: [], holds: [], profile: null, proposals: [{ id: 'a', by: 'u7' }, { id: 'b', by: 'agent' }] };
  it('reports it, and does not report the word agent', () => {
    expect(accountsStored(asked)).toEqual(['u7']);
  });
  it('takes a closed account off the suggestion and keeps the suggestion', () => {
    expect(forgetAccounts(asked, ['u7']).proposals).toEqual([{ id: 'a', by: 'agent' }, { id: 'b', by: 'agent' }]);
  });
});
