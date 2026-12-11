// Forge has no hook that can stop a Jira release. It sends a notice after one; the gate writes down what it said then.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
  webTrigger: { getUrl: async () => '', deleteUrl: async () => {} },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const event = (name: string) => ({ eventType: 'avi:jira:released:version', version: { id: '10', name, projectId: 1 }, atlassianId: 'acc-9' });

describe('a release in Jira', () => {
  it('is noted with what the gate said, for a build of the same name', async () => {
    await call('loadSample');
    await server.versionReleased(event('0.41'));
    const s = await call('getState');
    expect(s.released).toMatchObject([{ version: '0.41', state: 'red' }]);
    expect(JSON.stringify(s.released)).not.toContain('acc-9');
  });
  it('of another name changes nothing', async () => {
    await call('loadSample');
    await server.versionReleased(event('Sprint 12'));
    expect((await call('getState')).released).toEqual([]);
  });
  it('keeps one note for a name released again', async () => {
    await call('loadSample');
    await server.versionReleased(event('0.41'));
    await server.versionReleased(event('0.41'));
    expect((await call('getState')).released).toHaveLength(1);
  });
  it('is asked for in the manifest', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).toContain('avi:jira:released:version');
    expect(manifest).toContain('index.versionReleased');
  });
});
