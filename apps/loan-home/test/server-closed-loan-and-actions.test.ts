// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const who = {
    requestJira: async (url: unknown) => answer(String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : { displayName: 'Dana Lee' }),
    requestConfluence: async () => answer({}),
    requestTeamworkGraph: async () => answer({}),
  };
  return {
    default: { asUser: () => who, asApp: () => who },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';
import { SAMPLE_PHOTOS } from '../server/sample-photos';
import { buildSample, storedPictureIds } from '@cg/engine-loan-home';

beforeEach(() => { site.store.clear(); });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;

describe('a closed loan', () => {
  it('cannot be removed until it is opened again', async () => {
    const loaded = await call('loadSample');
    const ref = loaded.loan.reference;
    const key = [...site.store.keys()].find((k) => (site.store.get(k) as any)?.reference === ref)!;
    site.store.set(key, { ...(site.store.get(key) as object), status: 'closed' });
    const no = await call('removeLoan', { ref });
    expect(no.notice).toMatch(/closed/);
    expect(site.store.get('lh:index')).toContain(ref);
  });
});

describe('the actions that name an object or a mark', () => {
  it('take the loan too', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r/g, '');
    for (const key of ['draft-borrower-letter', 'marks-for-object']) {
      // from the action's own key to the next one
      const block = manifest.slice(manifest.indexOf(`    - key: ${key}\n      name:`)).split('\n    - key: ')[0];
      expect(block).toContain('        loan:');
    }
  });
});

describe('the sample photographs', () => {
  it('are all there for every picture the sample says is stored', () => {
    const ids = storedPictureIds(buildSample().loan);
    expect(ids).toHaveLength(8);
    for (const id of ids) expect(SAMPLE_PHOTOS[id]?.length ?? 0).toBeGreaterThan(1000);
  });
});
