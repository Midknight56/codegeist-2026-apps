import { describe, it, expect } from 'vitest';
import { accountsStored, emptyRecord, forgetProposals } from '../src/index';

describe('personal data: every stored account is reported', () => {
  it('lists the people on the record and the people an admin named, each once', () => {
    const record = { ...emptyRecord('g'), people: [{ id: 'P1', name: 'A', role: 'x', discipline: 'Other', group: 'creative-technical' as const, listed: true, accountId: 'u1' }] };
    expect(accountsStored(record, [{ accountId: 'u1', name: 'A' }, { accountId: 'u2', name: 'B' }]).sort()).toEqual(['u1', 'u2']);
    expect(accountsStored(null, [])).toEqual([]);
  });
});

describe('personal data: a waiting suggestion holds the account of who asked', () => {
  const person = (id: string, accountId: string) => ({ id, name: 'Ana Ito', role: 'x', discipline: 'Other', group: 'creative-technical' as const, listed: true, accountId });
  const record = { ...emptyRecord('g'), people: [person('P1', 'u9')] };
  const proposals = [
    { id: 'a', kind: 'origin' as const, targetId: 'A1', targetName: 'Door', value: 'bought', by: 'u3', at: '2026-12-07' },
    { id: 'b', kind: 'role' as const, targetId: 'P1', targetName: 'Ana Ito', value: 'Writer', by: 'u4', at: '2026-12-07' },
    { id: 'c', kind: 'origin' as const, targetId: 'A2', targetName: 'Key', value: 'bought', by: 'agent', at: '2026-12-07' },
  ];
  it('reports it, and does not report the word agent', () => {
    expect(accountsStored(null, [], proposals).sort()).toEqual(['u3', 'u4']);
  });
  it('takes a closed account off the suggestion', () => {
    const out = forgetProposals(proposals, ['u3'], record);
    expect(out.map((p) => p.by)).toEqual(['agent', 'u4', 'agent']);
  });
  it('drops a suggestion about a person whose account is closed', () => {
    expect(forgetProposals(proposals, ['u9'], record).map((p) => p.id)).toEqual(['a', 'c']);
  });
});
