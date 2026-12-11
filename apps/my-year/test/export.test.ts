// A draft may keep sentences that fail, marked. Export refuses while any sentence fails, and names each one.
// Written first.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleYear } from '@cg/engine-my-year';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));
const wiki: { path: string; method: string }[] = [];
vi.mock('../src/jira', async (orig) => ({
  ...(await orig<typeof import('../src/jira')>()),
  confluence: async (p: any, init?: any) => {
    const path = String(p.value_ ?? p.value);
    wiki.push({ path, method: init?.method ?? 'GET' });
    return { ok: true, status: 200, json: async () => (path.includes('/spaces') ? { results: [{ id: '9' }] } : { title: 'My review', _links: {} }) };
  },
}));

import { handler } from '../src/resolvers';

const sam = sampleYear();
const me = sam.ledger.person;
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId: me } } as any);
const reflection = sam.template.find((s) => s.type === 'reflection')!;

beforeEach(() => {
  mem.clear();
  wiki.length = 0;
  readLedger.mockReset();
  readLedger.mockResolvedValue({ ledger: sam.ledger, notes: { ms: 1 } });
});

describe('export refuses while any sentence fails', () => {
  it('names every failing sentence with its section and reason, and writes no page', async () => {
    await call('saveDraft', { sections: { achievements: 'I led the rewrite [PG-999]. I grew a lot.', [reflection.id]: 'I want 20 more next year.' } });
    const err: Error = await (call('exportPage', { spaceKey: 'TEAM' }) as Promise<any>).then(() => new Error('exported'), (e) => e);
    expect(err.message).toMatch(/^Not exported\./);
    expect(err.message).toContain('I led the rewrite [PG-999].');
    expect(err.message).toContain('PG-999 is not in your ledger');
    expect(err.message).toContain('I grew a lot.');
    expect(err.message).toContain('I want 20 more next year.');
    expect(err.message).toContain(reflection.title);
    expect(wiki).toEqual([]);
  });
  it('saving keeps the draft as typed, failing sentences and all', async () => {
    await call('saveDraft', { sections: { achievements: 'I grew a lot.' } });
    expect((mem.get(`draft:${me}`) as any).sections.achievements).toBe('I grew a lot.');
  });
  it('writes the page when every sentence passes', async () => {
    await call('saveDraft', { sections: { achievements: 'I built it [SAM-101].' } });
    await call('exportPage', { spaceKey: 'TEAM' });
    expect(wiki.some((c) => c.method === 'POST' && c.path.endsWith('/pages'))).toBe(true);
  });
  it('refuses when the work cannot be read, since nothing can be checked', async () => {
    await call('saveDraft', { sections: { achievements: 'I built it [SAM-101].' } });
    readLedger.mockRejectedValue(new Error('HTTP 500'));
    await expect(call('exportPage', { spaceKey: 'TEAM' }) as Promise<any>).rejects.toThrow(/^Not exported\./);
    expect(wiki).toEqual([]);
  });
});
