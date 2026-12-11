// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, pages: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(v)).length > 240 * 1024) throw new Error('value too large: ' + k);
    site.store.set(k, structuredClone(v));
  },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({
    requestJira: async (url: unknown) => {
      const u = String(url);
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
      if (u.includes('mypermissions')) return ok({ permissions: { ADMINISTER: { havePermission: site.admin } } });
      if (u.includes('?fields=status')) return ok({ fields: { status: { name: 'Done' }, comment: { comments: [{ body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Old damage.' }] }] }, author: { displayName: 'Priya' } }] } } });
      return ok({ displayName: 'Dana Lee' });
    },
    requestConfluence: async (url: unknown) => { site.pages.push(String(url)); return { ok: false, status: 404, json: async () => ({}) }; },
    requestTeamworkGraph: async () => ({ ok: true, json: async () => ({ errors: [{}] }) }),
  }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.pages = []; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const open = async (ref = 'L-2026-014') => (await call('getState', { ref })).loan;

describe('chat and tools count against the monthly use', () => {
  it('and stop at the limit', async () => {
    await call('loadSample');
    await call('getState');
    for (const k of [...site.store.keys()]) if (k.startsWith('meter:')) site.store.set(k, 1e12);
    expect(String(await server.loanStatusAction({ loan: 'L-2026-014' }, { principal: { accountId: 'acc-1' } }))).toMatch(/fair use/i);
  });
});

describe('a passed gate cannot be rewritten', () => {
  const close = async (reason: string) => {
    const loan = await open();
    return call('saveLoan', { loan: { ...loan, status: 'closed', packetWritten: true, overrides: [{ to: 'closed', by: 'x', reason, on: '2026-12-07' }] }, base: loan.rev });
  };
  it('needs a written reason', async () => {
    await call('loadSample');
    expect((await close('  ')).notice).toMatch(/reason/i);
    expect((await open()).status).toBe('returned');
  });
  it('keeps the words and the name as they were written', async () => {
    await call('loadSample');
    await close('Agreed by phone');
    const loan = await open();
    expect(loan.overrides[0].byId).toBe('acc-1');
    await call('saveLoan', { loan: { ...loan, overrides: [{ ...loan.overrides[0], reason: 'something else', by: 'Nobody' }] }, base: loan.rev });
    expect((await open()).overrides[0]).toMatchObject({ reason: 'Agreed by phone', by: 'Dana Lee' });
  });
});

describe('a very long loan', () => {
  it('is stored in pieces and read back whole', async () => {
    await call('startEmpty', {});
    const loan = (await call('getState')).loan;
    const note = 'A long condition note about a mark on the object. '.repeat(4);
    const objects = Array.from({ length: 200 }, (_, i) => ({ number: `A-${i}`, description: 'Jug', sizeMm: { h: 1, w: 1, d: 1 }, needs: { display: note, environment: note, handling: note }, pictures: [], checks: [], marks: Array.from({ length: 3 }, (_, m) => ({ id: `A-${i}-m${m}`, pictureId: 'p', x: 0.5, y: 0.5, kind: 'chip', sizeMm: 2, note, checker: 'D', date: '2026-12-01', reason: 'r', checkId: 'c' })) }));
    expect((await call('saveLoan', { loan: { ...loan, objects }, base: loan.rev })).ok).toBe(true);
    expect((await open(loan.reference)).objects.length).toBe(200);
  });
});

describe('each loan has its own page', () => {
  it('and its papers are read from it', async () => {
    await call('startEmpty', {});
    const loan = (await call('getState')).loan;
    await call('saveLoan', { loan: { ...loan, pageId: '4242' }, base: loan.rev });
    await call('readLinked', { ref: loan.reference });
    expect(site.pages.some((u) => u.includes('4242'))).toBe(true);
  });
});

describe('the follow up work item', () => {
  it('gives its status and its last words', async () => {
    expect(await call('workItemStatus', { key: 'CON-9' })).toEqual({ status: 'Done', comment: 'Old damage.' });
  });
});

describe('the sample\'s photographs', () => {
  it('are stored with it and go with it', async () => {
    await call('loadSample');
    for (const id of ['up-sample-hm007-d', 'up-sample-hm007-r']) expect((await call('getPicture', { id })).data).toMatch(/^\/9j\//);
    await call('removeSample');
    expect([...site.store.keys()].filter((k) => k.startsWith('lh:pic:'))).toEqual([]);
  });
});
