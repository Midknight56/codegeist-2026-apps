// Every stored account is reported, and erased everywhere when it closes.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));

import { addSameNameProposal, eraseAccount, forgetIfNothingLeft, heldAccounts, saveDecls, setDeputies, setKeepers, setRound, touch } from '../src/store';

const ids = async () => (await heldAccounts()).map((a) => a.id).sort();
const decl = (person: string, noted?: string) => ({ id: `d-${person}`, person, counterparty: 'Acme', kind: 'ownership' as const, share: 20, since: '2026-01-01', ...(noted ? { noted: { by: noted, reason: 'small holding, seen', at: '2026-02-01' } } : {}) });

beforeEach(() => mem.clear());

describe('every stored account is reported, however it was stored', () => {
  it('a keeper, a deputy and the person they stand for, a proposal author and a note author', async () => {
    await setKeepers(['keeper-only']);
    await setDeputies({ 'has-deputy': ['is-deputy'] });
    await addSameNameProposal({ a: 'Acme', b: 'ACME Group', by: 'proposer', at: 'x' });
    await saveDecls('declarer', [decl('declarer', 'noted-by')]);
    expect(await ids()).toEqual(['declarer', 'has-deputy', 'is-deputy', 'keeper-only', 'noted-by', 'proposer']);
  });
  it('two people at the same moment are both kept', async () => {
    await Promise.all([touch('one'), touch('two')]);
    expect(await ids()).toEqual(['one', 'two']);
  });
});

describe('closing an account removes every mention', () => {
  it('declarations, rounds, keeper and deputy lists, proposals and notes on other people\'s entries', async () => {
    await setKeepers(['gone', 'stays']);
    await setDeputies({ gone: ['stays'], other: ['gone'] });
    await addSameNameProposal({ a: 'Acme', b: 'ACME Group', by: 'gone', at: 'x' });
    await saveDecls('gone', [decl('gone')]);
    await saveDecls('stays', [decl('stays', 'gone')]);
    await setRound(2026, 'gone', { at: 'x', nothingNew: true });
    await touch('gone');
    await eraseAccount('gone');
    expect(JSON.stringify([...mem.entries()])).not.toContain('gone');
    expect(await ids()).toEqual(['stays']); // "other" had only a row naming the closed account, so nothing of theirs is left
  });
});

describe('"delete my declarations" leaves no report entry when nothing else is stored', () => {
  it('removes the person from the report, and keeps a keeper in it', async () => {
    await touch('p');
    await forgetIfNothingLeft('p');
    expect(await ids()).toEqual([]);
    await setKeepers(['k']);
    await touch('k');
    await forgetIfNothingLeft('k');
    expect(await ids()).toEqual(['k']);
  });
});
