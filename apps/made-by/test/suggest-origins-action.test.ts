// The skill that sorts a pasted file list: the action reads the record and writes nothing.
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

describe('suggest-origins as the server answers it', () => {
  it('lists the files the sample record does not know, and writes nothing', async () => {
    await call('loadSample');
    // the fair use meter counts the call; the record and the proposals must not change
    const kept = () => JSON.stringify([...site.store].filter(([k]) => !/meter|use|usage|month/i.test(k)));
    const before = kept();
    const out = JSON.parse(String(await server.suggestOriginsAction({ files: 'art/brand_new_01.png\nart/brand_new_02.png\nui/new_button.png' })));
    expect(out.unrecorded).toBe(3);
    expect(out.groups.length).toBeGreaterThan(0);
    expect(kept()).toBe(before);
  });
  it('is in the manifest as an action, a tool of a skill and an action of the agent', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).toContain('index.suggestOriginsAction');
    expect(manifest).toContain('skills/sort-the-unrecorded-files');
    expect(manifest.match(/- suggest-origins/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
