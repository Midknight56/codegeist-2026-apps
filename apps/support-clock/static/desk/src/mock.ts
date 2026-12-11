// A fake backend with the same replies as server/index.ts. Only built with `vite build --mode mock`, for pictures made with no Jira.
import { DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { SAVED_INDEX, savedProduct, sampleComponents, SAMPLE_AS_OF } from '@cg/engine-support-clock/fixtures';
import { checkAFile } from '../../../server/rovo';
import { createEolClient } from '@cg/engine-support-clock';

// for the one picture of a live read: the app's own reader, on the public list, with the day and time of that moment
const live = createEolClient({ cache: { get: async () => undefined, set: async () => {} } });

let kv: Record<string, any> = {};
let workItems: Record<string, string> = {};
let ledger: any = null;
let sample: any = null;
let n = 0; // the live starter project numbers its work items from 1, and the pictures show the same keys

const state = () => ({ components: kv.components ?? null, settings: kv.settings ?? null, workItems, ledger, sample, fairUse: { used: 3.2, cap: 500, ok: true } });

export async function mockCall(name: string, payload: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 30));
  switch (name) {
    case 'upgradeFromPanel': return { ok: true, release: String(payload.version) };
    // the real check, over what the pictures hold
    case 'checkFile': {
      const out = await checkAFile({
        components: async () => kv.components ?? [],
        settings: async () => ({ ...DEFAULT_SETTINGS, ...(kv.settings ?? {}) }),
        product: async (slug: string) => savedProduct(slug) ?? undefined,
        today: () => SAMPLE_AS_OF,
      } as any, payload);
      return out.startsWith('{') ? { ok: true, result: JSON.parse(out) } : { ok: false, error: out };
    }
    case 'getState': return { ok: true, state: { ...state(), isAdmin: !location.search.includes('member'), doneItems: location.search.includes('done') && workItems.c01 ? [workItems.c01] : [] } };
    case 'save': {
      // like the server: the approver of an exception is who is signed in
      const v = payload.name === 'components' ? (payload.value as any[]).map((c) => (c.decision?.kind === 'exception' ? { ...c, decision: { ...c.decision, approver: 'Dana Okafor' } } : c)) : payload.value;
      kv[payload.name] = v;
      return { ok: true };
    }
    case 'requestException': kv.components = (kv.components as any[]).map((c) => (c.id === payload.id ? { ...c, request: { state: 'requested', componentId: c.id, reason: payload.reason, requestedOn: '2026-12-15', until: payload.until, requestedBy: 'Priya Raman' } } : c)); return { ok: true };
    case 'getPanel': return { ok: true, component: sampleComponents().find((c) => /billing service/i.test(c.name)) ?? sampleComponents()[0], settings: { asOf: SAMPLE_AS_OF } };
    case 'checkSampleProject': return { ok: true };
    case 'createSampleProject': return { ok: true, key: 'SCDEMO', made: true };
    case 'getTeams': return { ok: true, from: 'graph', teams: ['Platform team'], lead: null, couldNotRead: null };
    case 'getProjects': return { ok: true, projects: [{ key: 'ITO', name: 'IT Operations', style: 'classic' }, { key: 'PLAT', name: 'Platform Development', style: 'classic' }] };
    case 'eolIndex': return { ok: true, index: SAVED_INDEX, readAt: '2026-12-06T12:00:00Z', from: 'cache' };
    case 'eolProduct': {
      if (location.search.includes('live')) {
        const r = await live.product(payload.slug);
        return { ok: true, product: r.data, readAt: r.readAt, from: r.from, url: r.url };
      }
      const p = savedProduct(payload.slug);
      return p ? { ok: true, product: p, readAt: '2026-12-06T12:00:00.000Z', from: 'cache', url: `https://endoflife.date/${payload.slug}` } : { ok: false, error: 'No such product in the public list.', kind: 'not_found' };
    }
    case 'createWorkItems': {
      let created = 0;
      for (const i of payload.items) if (!(i.componentId in workItems)) { workItems[i.componentId] = `${payload.projectKey === 'ITO' ? 'SCDEMO' : payload.projectKey}-${++n}`; created++; }
      if (payload.sample === true) {
        ledger = ledger ?? { app: 'support-clock', loadedAt: new Date().toISOString(), items: [] };
        for (let i = 0; i < created; i++) ledger.items.push({ kind: 'issue', id: String(n - i) });
        sample = { app: 'support-clock', loadedAt: ledger.loadedAt, projectKey: payload.projectKey };
      }
      // pictures only: one request waits, and one work item is finished
      if (payload.sample === true && kv.components) kv.components = kv.components.map((c: any) => (c.id === 'c02' ? { ...c, request: { state: 'requested', componentId: c.id, reason: 'The vendor ships the fix in March', requestedOn: '2026-12-15', until: '2027-03-31', requestedBy: 'Priya Raman' } } : c));
      return { ok: true, created, map: workItems };
    }
    case 'markSample': sample = { app: 'support-clock', loadedAt: new Date().toISOString(), projectKey: payload.projectKey }; ledger = ledger ?? { app: 'support-clock', loadedAt: sample.loadedAt, items: [] }; return { ok: true, state: state() };
    case 'removeSample': {
      const l = ledger;
      const componentCount = (kv.components ?? []).length;
      kv = {}; workItems = {}; ledger = null; sample = null;
      return { ok: true, removed: (l?.items ?? []).map((i: any) => i.id), failed: [], componentCount, ledger: l, state: state() };
    }
  }
  return { ok: false, error: `Unknown call ${name}` };
}
