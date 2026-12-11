import { describe, it, expect, vi, beforeEach } from 'vitest';

// The real server code. Storage, the site's answers and Atlassian's personal data report are stood in.
const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: false, closed: [] as string[], reported: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async (list: { accountId: string }[]) => { site.reported.push(...list.map((a) => a.accountId)); return list.filter((a) => site.closed.includes(a.accountId)).map((a) => ({ accountId: a.accountId, status: 'closed' })); } },
}));

beforeEach(() => { site.store.clear(); site.admin = false; site.closed = []; site.reported = []; });

import { buildSample } from '@cg/engine-loan-home';
import * as server from '../server/index';

describe('the weekly step covers a waiting suggestion', () => {
  it('reports the account of who asked, and takes it off when the account closes', async () => {
    site.store.set('lh:proposals', [{ id: 'p', fields: {}, by: 'u-gone', at: '2026-12-07' }]);
    site.closed = ['u-gone'];
    await server.eraseClosedAccounts();
    expect(site.reported).toContain('u-gone');
    expect(JSON.stringify(site.store.get('lh:proposals'))).not.toContain('u-gone');
    expect((site.store.get('lh:proposals') as { by: string }[])[0].by).toBe('agent');
  });
});

const sample = buildSample().loan;
const seed = () => { site.store.set('lh:meta', { museum: sample.lender, conservators: [] }); site.store.set('lh:loan', sample); };
const getState = () => (server.handler as any)({ call: { functionKey: 'getState', payload: {} }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-viewer' } });
const packet = () => server.returnPacketAction({ loan: sample.reference }, { principal: { accountId: 'acc-viewer' } });

describe('the borrower contact and address are for owners only', () => {
  it('has both on the loan used here', () => {
    expect(sample.contact).toBeTruthy();
    expect(sample.address).toBeTruthy();
  });
  it('sends a viewer neither', async () => {
    seed();
    const sent = JSON.stringify(await getState());
    expect(sent).toContain(sample.borrower);
    expect(sent).not.toContain(sample.contact);
    expect(sent).not.toContain(sample.address);
  });
  it('sends an owner both', async () => {
    seed();
    site.admin = true;
    const sent = JSON.stringify(await getState());
    expect(sent).toContain(sample.contact);
    expect(sent).toContain(sample.address);
  });
  it('keeps the contact out of the return packet a viewer asks the agent for', async () => {
    seed();
    const text = await packet();
    expect(text).toContain(sample.borrower);
    expect(text).not.toContain(sample.contact);
    expect(text).not.toContain('Contact:');
    site.admin = true;
    expect(await packet()).toContain(sample.contact);
  });
  it('does not change what is stored when a viewer looks', async () => {
    seed();
    await getState();
    expect((site.store.get(`lh:loan:${sample.reference}`) as typeof sample).contact).toBe(sample.contact);
  });
});
