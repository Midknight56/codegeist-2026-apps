// Everything stored under an account is reported every week and erased when it closes.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem, ttl } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), ttl: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem, ttl));
const report = vi.fn();
vi.mock('@forge/api', async (orig) => {
  const real = await orig<typeof import('@forge/api')>();
  return { ...real, privacy: { reportPersonalData: (...a: unknown[]) => report(...a) } };
});

import { CACHE_MINUTES, eraseAccount, heldAccounts, putCachedLedger, saveTemplate, setPresentation, takeRun, touch } from '../src/store';
import { weeklyReport } from '../src/weekly';

const ids = async () => (await heldAccounts()).map((a) => a.id).sort();

beforeEach(() => { mem.clear(); ttl.clear(); report.mockReset(); });

describe('every kind of stored data puts the account in the weekly report', () => {
  it('a form, a view setting, a ledger copy and a count of runs', async () => {
    await saveTemplate('a-form', []);
    await setPresentation('b-view', true);
    await putCachedLedger('c-cache', 'year', {});
    await takeRun('d-runs', '2026-12-07');
    expect(await ids()).toEqual(['a-form', 'b-view', 'c-cache', 'd-runs']);
  });
  it('two people at the same moment are both kept (one key each, no shared list to overwrite)', async () => {
    await Promise.all([touch('one'), touch('two'), touch('three')]);
    expect(await ids()).toEqual(['one', 'three', 'two']);
  });
  it('still reads the list stored before this change', async () => {
    mem.set('accounts', [{ id: 'old', lastOpened: new Date().toISOString() }]);
    await touch('new');
    expect(await ids()).toEqual(['new', 'old']);
  });
  it('reports more than a page of accounts', async () => {
    for (let i = 0; i < 230; i++) await touch(`u${String(i).padStart(3, '0')}`);
    report.mockResolvedValue([]);
    await weeklyReport();
    expect(report.mock.calls.flatMap((c) => c[0]).length).toBe(230);
  });
});

describe('closing an account erases everything stored under it', () => {
  it('the form, the view, the copy, the run counts of every day and the account entry', async () => {
    await saveTemplate('gone', []);
    await setPresentation('gone', true);
    await putCachedLedger('gone', 'year', { items: [] });
    await takeRun('gone', '2026-12-06');
    await takeRun('gone', '2026-12-07');
    await takeRun('stays', '2026-12-07');
    await eraseAccount('gone');
    expect([...mem.keys()].filter((k) => k.includes('gone'))).toEqual([]);
    expect(await ids()).toEqual(['stays']);
  });
});

describe('the ledger copy does not outlive its ten minutes', () => {
  it('is stored with an expiry, as are the run counts', async () => {
    await putCachedLedger('p', 'year', {});
    await takeRun('p', '2026-12-07');
    expect(ttl.get('cache:p')).toEqual({ unit: 'MINUTES', value: CACHE_MINUTES });
    expect(ttl.get('runs:p:2026-12-07')).toEqual({ unit: 'DAYS', value: 2 });
  });
  it('the weekly run removes an old copy even if the person never comes back', async () => {
    mem.set('cache:away', { at: Date.now() - 3600000, kind: 'year', ledger: {} });
    mem.set('cache:now', { at: Date.now(), kind: 'year', ledger: {} });
    await touch('away'); await touch('now');
    report.mockResolvedValue([]);
    await weeklyReport();
    expect(mem.has('cache:away')).toBe(false);
    expect(mem.has('cache:now')).toBe(true);
  });
});
