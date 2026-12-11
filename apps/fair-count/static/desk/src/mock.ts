// A fake backend with the same replies as server/index.ts. Only built with `vite build --mode mock`, for pictures made with no Jira.
import { analyse, buildTable, jiraFieldName } from '@cg/engine-fair-count';
import { sampleTickets, sampleIssuePlan } from '@cg/engine-fair-count/fixtures';

let kv: Record<string, any> = {};
let ledger: any = null;
let written = 0;
let removedSoFar = 0;

const state = () => ({ project: { key: 'TIDE', id: '10300' }, settings: kv.settings ?? null, book: kv.book ?? null, table: kv.table ?? null, ledger, sample: ledger ? { loadedAt: ledger.loadedAt } : null, fairUse: { used: 4.1, cap: 500, ok: true } });

export async function mockCall(name: string, payload: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 30));
  switch (name) {
    case 'createSampleProject': return { ok: true, key: 'FCDEMO', made: true };
    case 'getOwners': return { ok: true, deployments: ['Release 5.2 rollout'], leads: [], couldNotRead: null };
    case 'getPanel': return { ok: true, cells: analyse(buildTable(sampleTickets())).filter((c) => c.row === '5.2' && c.col === 'login loop'), words: { row: { one: 'release', many: 'releases' }, col: { one: 'kind of problem', many: 'kinds of problem' } }, floor: 3, countedAt: new Date().toISOString(), reason: null };
    case 'getGadget': return { ok: true, key: 'FCDEMO', cells: analyse(buildTable(sampleTickets())).filter((c) => c.state === 'hot'), more: 0, countedAt: new Date().toISOString(), reason: null };
    case 'listProjects': return { ok: true, projects: [{ key: 'FCDEMO', name: 'Fair Count starter' }] };
    case 'getState': return { ok: true, state: state() };
    case 'save': kv[payload.name] = payload.value; return { ok: true };
    case 'count': {
      const t = sampleTickets();
      const extra = written >= 424 ? t : [];
      const table = buildTable(extra);
      kv.table = { table, row: kv.settings?.row, col: kv.settings?.col, windowDays: 90, countedAt: new Date().toISOString(), read: extra.length, capped: false, unsorted: [] };
      void jiraFieldName;
      return { ok: true, counted: kv.table };
    }
    case 'sampleStep': {
      const plan = sampleIssuePlan();
      ledger = ledger ?? { app: 'fair-count', loadedAt: new Date().toISOString(), items: [{ kind: 'version', id: 'v1' }, { kind: 'version', id: 'v2' }, { kind: 'version', id: 'v3' }] };
      written = Math.min(plan.length, written + 100);
      return { ok: true, made: written, total: plan.length, done: written >= plan.length };
    }
    case 'removeStep': {
      const left = Math.max(0, 424 - removedSoFar - 150);
      removedSoFar = Math.min(424, removedSoFar + 150);
      if (removedSoFar >= 424) {
        const r = { ok: true, done: true, removedIssues: 424, removedVersions: 3, failed: [], left: 0 };
        kv = {}; ledger = null; written = 0; removedSoFar = 0;
        return r;
      }
      return { ok: true, done: false, removedIssues: removedSoFar, removedVersions: 0, failed: [], left };
    }
    case 'createSignalItem': return { ok: true, workItem: `TIDE-${500 + Object.keys(kv.book ?? {}).length}`, existing: false };
  }
  return { ok: false, error: `Unknown call ${name}` };
}
