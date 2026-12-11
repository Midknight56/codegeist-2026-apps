// A fake backend with the same replies as src/index.js. Only built with `vite build --mode mock`, for pictures made with no Jira.
import { SAMPLE_ITEMS } from '@cg/engine-first-pass/fixtures';
import { samplePlan, sampleState } from './model';
// The keys of the starter work items on the developer site (project FPDEMO, read 9 Dec 2026), so a picture of the mock and a picture of the real site show the same keys.
const REAL_KEYS: Record<string, string> = {"Add the monthly Garden Plus subscription": "FPDEMO-32", "Watering can animation": "FPDEMO-1", "Garden gnome decorations": "FPDEMO-2", "Add rewarded video ads": "FPDEMO-3", "Seed shop prices": "FPDEMO-4", "Fix wrong plant count on the home screen": "FPDEMO-5", "Daily reward chest": "FPDEMO-6", "Settings page tidy up": "FPDEMO-7", "Fix crash when planting at night": "FPDEMO-8", "Voice note on a plant": "FPDEMO-9", "Keep background audio only for the music player": "FPDEMO-10", "Seasonal event: autumn": "FPDEMO-11", "Friend list": "FPDEMO-12", "Fix tooltips on small phones": "FPDEMO-13", "Sign in with email": "FPDEMO-14", "Add a tracking domain list for the ad kit": "FPDEMO-15", "Delete account in settings": "FPDEMO-16", "Compost bin": "FPDEMO-17", "Spanish text": "FPDEMO-18", "Trade plants with a friend": "FPDEMO-19", "Rewrite the camera permission text": "FPDEMO-20", "Greenhouse level 3": "FPDEMO-21", "Dark mode": "FPDEMO-22", "Fix sound cut on phone call": "FPDEMO-23", "Backup to the cloud": "FPDEMO-24", "New fern plant": "FPDEMO-25", "Beehive plant": "FPDEMO-26", "Plant scanner with the camera": "FPDEMO-27", "Update the app icon": "FPDEMO-28", "Rain weather effect": "FPDEMO-29", "Fix a typo on the shop screen": "FPDEMO-30", "Faster save": "FPDEMO-31"};

let store: Record<string, any> = {};
let ledger: any = null;
let items: any[] = [];
let versions: any[] = [];
let n = 100;

// pictures of the panel open on a page of their own, so the sample is loaded here first
let seeded: Promise<void> | null = null;
async function seed() {
  const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
  // the panel pictures and the read only picture start with the sample loaded
  if (!query || (!query.get('panel') && !query.has('readonly'))) return;
  seeded ??= (async () => {
    const r = await answer('loadSample', { plan: samplePlan() });
    const st = await sampleState(r.keyMap, r.ledger.loadedAt, r.ledger);
    const { ledger: _l, canEdit: _e, canAdmin: _a, all: _x, ...records } = st;
    await answer('saveSample', { state: records });
  })();
  await seeded;
}

export async function mockCall(name: string, payload: any): Promise<any> {
  await seed();
  return answer(name, payload);
}

async function answer(name: string, payload: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 40));
  switch (name) {
    case 'saveSample':
      Object.assign(store, payload.state, { facts: { byVersion: { [payload.state.settings.version]: payload.state.facts } }, notes: { byVersion: { [payload.state.settings.version]: payload.state.notes } } });
      return { ok: true };
    case 'createSampleProject':
      return { ok: true, key: 'FPDEMO', made: true };
    case 'getLinked':
      return { ok: true, checked: items.filter((i) => i.version === payload.version).length, linked: [], couldNotRead: 'Nothing linked was read from the graph. A missing permission reads as empty too.' };
    case 'getState':
      return { ok: true, state: { project: { key: 'FPDEMO', id: '10000' }, ...store, ledger, ...(location.search.includes('readonly') ? { canEdit: false, canAdmin: false } : {}) } };
    case 'save':
      store[payload.name] = payload.value;
      return { ok: true };
    case 'getVersions':
      return { ok: true, versions };
    case 'createVersion': return { ok: true };
    case 'getIssueItem': {
      // the stored work item with its finish day, as the server answers
      const key = new URLSearchParams(location.search).get('panel') ?? 'FPDEMO-3';
      const own = items.find((i) => i.key === key);
      return { ok: true, item: own ? { ...own, versions: [own.version] } : { key, summary: 'Add rewarded video ads', tags: ['ads'], done: true, version: '2.4.0', versions: ['2.4.0'] } };
    }
    case 'setTag': return { ok: true };
    case 'getWorkItems':
      return { ok: true, items };
    case 'loadSample': {
      const loadedAt = new Date().toISOString();
      const keyMap: Record<string, string> = {};
      ledger = { app: 'first-pass', loadedAt, items: [] };
      versions = payload.plan.versions.map((v: any, i: number) => ({ id: String(900 + i), name: v.name, released: !!v.released, releaseDate: v.releaseDate ?? null }));
      versions.forEach((v) => ledger.items.push({ kind: 'version', id: v.id }));
      // the same key for the same work item on every load, so every picture of the starter data shows the same keys
      items = payload.plan.items.map((it: any, at: number) => {
        const key = REAL_KEYS[it.summary] ?? `FPDEMO-${101 + at}`;
        keyMap[it.ref] = key;
        ledger.items.push({ kind: 'issue', id: String(101 + at) });
        const sample = SAMPLE_ITEMS.find((s) => s.key === it.ref);
        return { key, summary: it.summary, tags: it.tags, done: it.done, version: it.version, resolvedAt: it.done ? new Date(Date.now() - 60_000).toISOString() : undefined, sample: !!sample };
      });
      return { ok: true, ledger, keyMap, issueType: 'Task' };
    }
    case 'removeSample': {
      const l = ledger;
      store = {};
      ledger = null;
      items = [];
      versions = [];
      return { ok: true, removed: l.items.map((i: any) => i.id), failed: [], ledger: l };
    }
  }
  return { ok: false, error: `Unknown call ${name}` };
}
