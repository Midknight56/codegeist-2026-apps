import { describe, it, expect } from 'vitest';
import { accountsStored, forgetAccounts, newLoan, type Loan } from '../src/index';

const loan: Loan = { ...newLoan('m', '2026-12-07'), facilities: { asked: true, received: '2026-12-07', checkedBy: 'Dana Lee', checkedById: 'u1' } };
const data = { delegates: [{ accountId: 'u2', name: 'Sam Ode' }], loan };

describe('personal data: every stored account is reported, and a closed one is erased', () => {
  it('lists the named people and who checked the facilities report', () => {
    expect(accountsStored(data).sort()).toEqual(['u1', 'u2']);
    expect(accountsStored({ delegates: [], loan: null })).toEqual([]);
  });
  it('erases the closed account and keeps that the report was checked', () => {
    const out = forgetAccounts(data, ['u1', 'u2']);
    expect(out.delegates).toEqual([]);
    expect(out.loan?.facilities).toEqual({ asked: true, received: '2026-12-07', checkedBy: 'Former member' });
  });
});

describe('personal data: a waiting suggestion holds the account of who asked', () => {
  const asked = { delegates: [], loan: null, proposals: [{ id: 'a', by: 'u7' }, { id: 'b', by: 'agent' }] };
  it('reports it, and does not report the word agent', () => {
    expect(accountsStored(asked)).toEqual(['u7']);
  });
  it('takes a closed account off the suggestion and keeps the suggestion', () => {
    expect(forgetAccounts(asked, ['u7']).proposals).toEqual([{ id: 'a', by: 'agent' }, { id: 'b', by: 'agent' }]);
  });
});
