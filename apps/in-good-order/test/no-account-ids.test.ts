// The privacy answer of the listing: the app stores no account id. Jira itself records who wrote a comment. Written first.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const written: unknown[] = [];
const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
const report = { files: [], slots: [{ slotId: 's', slotName: 'S', required: true, status: 'pass', reasons: [], failures: [] }], unsorted: [], notTested: 0 };
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => ({
  ...(await orig<typeof import('../src/jira')>()),
  setProperty: vi.fn(async (_k: string, _p: string, v: unknown) => void written.push(v)),
  addComment: vi.fn(async () => {}),
  addRequestComment: vi.fn(async () => {}),
  requestTypeOf: vi.fn(async () => null),
  hasProjectPermission: vi.fn(async () => true),
  getProperty: vi.fn(async (_k: string, p: string) => (p === 'cg.iggo.report' ? { testedAt: 't', ms: 1, attachmentIds: [], report } : null)),
  getIssue: vi.fn(async () => ({ key: 'HM-1', projectKey: 'HM', attachments: [], labels: [], summary: 's', reporterId: null })),
}));

import { proposeSlots } from '../src/actions';
import { markComplete } from '../src/service';

const WHO = 'acc-secret-123';
const everything = () => JSON.stringify([...mem.entries(), written]);

beforeEach(() => { mem.clear(); written.length = 0; });

describe('no account id is stored', () => {
  it('not with a proposed document list', async () => {
    expect(await proposeSlots({ projectKey: 'HM', slotsJson: JSON.stringify([{ name: 'Passport', required: true, kinds: ['pdf'] }]) }, { principal: { accountId: WHO } })).toMatch(/^Saved/);
    expect(everything()).not.toContain(WHO);
  });
  it('not when a request is completed, with or without an override', async () => {
    await markComplete('HM-1', WHO);
    await markComplete('HM-1', WHO, 'The original was seen in the branch.');
    expect(written.length).toBeGreaterThan(0);
    expect(everything()).not.toContain(WHO);
  });
  it('and no source writes one', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['actions.ts', 'service.ts', 'resolvers.ts', 'store.ts', 'events.ts']) {
      expect(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), f).not.toMatch(/\bby: (who\(context\)|accountId)/);
    }
  });
});
