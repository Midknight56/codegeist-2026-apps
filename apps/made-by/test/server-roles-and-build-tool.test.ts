// Server side: a role a person asks for, a text the check turned down, and the build tool for pipelines and agents.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSample } from '@cg/engine-made-by';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; });
const call = (functionKey: string, payload: unknown = {}, account = 'acc-1') =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: account } }) as Promise<any>;
const agent = { principal: { accountId: 'acc-1' } };

describe('a role a person asks for', () => {
  it('waits for the owner', async () => {
    const loaded = await call('loadSample');
    const person = loaded.record.people[0];
    await call('saveRecord', { record: { ...loaded.record, people: loaded.record.people.map((p: any) => (p.id === person.id ? { ...p, accountId: 'acc-2' } : p)), roleList: [...(loaded.record.roleList ?? []), 'Studio Head'] }, base: loaded.record.rev });
    site.admin = false;
    const mine = await call('saveMyCredit', { wantedRole: 'Studio Head' }, 'acc-2');
    expect(mine.record.people.find((p: any) => p.id === person.id).wantedRole).toBeUndefined();
    expect(mine.proposals).toMatchObject([{ kind: 'role', value: 'Studio Head', askedBy: 'self' }]);
    expect((await call('acceptProposal', { id: mine.proposals[0].id }, 'acc-2')).notice).toBeTruthy();
    site.admin = true;
    const done = await call('acceptProposal', { id: mine.proposals[0].id });
    expect(done.record.people.find((p: any) => p.id === person.id).wantedRole).toBe('Studio Head');
  });
});

describe('a text the check turned down', () => {
  it('is shown with the answer', async () => {
    await call('loadSample');
    await server.saveStatementAction({ kind: 'store', text: 'No generative AI was used.' }, agent);
    const s = await call('getState');
    expect(s.refused[0]).toMatchObject({ kind: 'store', text: 'No generative AI was used.' });
    expect(s.refused[0].answer).toMatch(/^Not saved\./);
  });
});

describe('the build tool for pipelines and agents', () => {
  it('takes a list and answers with the gate', async () => {
    await call('loadSample');
    const files = buildSample().builds[1].files.join('\n');
    const out = String(await server.submitBuildAction({ build: '0.42', files }, agent));
    expect(out).toContain('"state"');
    expect((await call('getState')).record.builds.map((b: any) => b.name)).toContain('0.42');
    site.admin = false;
    expect(String(await server.submitBuildAction({ build: '0.43', files }, { principal: { accountId: 'someone' } }))).toMatch(/^Not saved/);
  });
  it('is declared', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r/g, '');
    const mcp = manifest.slice(manifest.indexOf('rovo:mcp'), manifest.indexOf('\n  action:'));
    expect(mcp).toContain('- submit-build');
  });
});
