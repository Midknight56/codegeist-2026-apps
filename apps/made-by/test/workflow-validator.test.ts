// The workflow validator: a work item whose fix version is a build with STOP may not move on.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asApp: () => ({ requestJira: async () => ({ ok: true, status: 200, json: async () => ({ fields: { fixVersions: [{ name: '0.41' }] } }) }) }), asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
  webTrigger: { getUrl: async () => '', deleteUrl: async () => {} },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;

describe('the Made By gate as a Jira workflow validator', () => {
  it('stops a work item whose fix version is build 0.41 while the gate says STOP', async () => {
    await call('loadSample');
    const r = await server.gateValidator({ issue: { key: 'REL-1' }, modifiedFields: { fixVersions: [{ name: '0.41' }] } });
    expect(r.result).toBe(false);
    expect(r.errorMessage).toMatch(/^Made By says STOP for build 0\.41 of Lanternfall\. /);
  });
  it('reads the fix version from the work item when the transition changed no field', async () => {
    await call('loadSample');
    expect((await server.gateValidator({ issue: { key: 'REL-1' } })).result).toBe(false);
  });
  it('lets a build through once the gate says CLEAR', async () => {
    await call('loadSample');
    const st = await call('getState');
    const rec = { ...st.record, people: st.record.people.map((p: any) => ({ ...p, listed: true })), builds: [...st.record.builds, { name: '0.50', files: [] }], assets: st.record.assets.map((a: any) => ({ ...a, placeholder: false })) };
    await call('saveRecord', { record: rec, base: rec.rev });
    const clear = await server.gateValidator({ issue: { key: 'REL-1' }, modifiedFields: { fixVersions: [{ name: '0.50' }] } });
    expect(clear).toEqual({ result: true });
  });
  it('lets through a version that is no build, an emptied fix version, a site with no game and a bad key', async () => {
    expect((await server.gateValidator({ issue: { key: 'REL-1' }, modifiedFields: { fixVersions: [{ name: 'Sprint 12' }] } })).result).toBe(true);
    await call('loadSample');
    expect((await server.gateValidator({ issue: { key: 'REL-1' }, modifiedFields: { fixVersions: null } })).result).toBe(true);
    expect((await server.gateValidator({ issue: { key: 'not a key' } })).result).toBe(true);
    site.store.clear();
    expect((await server.gateValidator({ issue: { key: 'REL-1' }, modifiedFields: { fixVersions: [{ name: '0.41' }] } })).result).toBe(true);
  });
  it('is declared in the manifest and wired to its function', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).toContain('jira:workflowValidator');
    expect(manifest).toContain('index.gateValidator');
  });
});
