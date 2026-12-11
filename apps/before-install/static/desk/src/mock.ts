// A fake backend with the same replies as server/index.ts. Only built with `vite build --mode mock`, for pictures made with no Jira.
import { analyse, approve, refuse, record, isApproved, createRegistry, needsReason, removedButListed, carried, type Approval, type Check } from '@cg/engine-before-install';
import { gardenFetch, GARDEN, SEEDS, REAL } from '@cg/engine-before-install/fixtures';
import { readTgz } from '@cg/engine-before-install';
// pictures only: the real package from the saved copies the engine's tests read
import esRecord from '../../../../../packages/engines/before-install/test/saved/esbuild-0.25.12.json';
import esBefore from '../../../../../packages/engines/before-install/test/saved/esbuild-0.25.11.json';
import yRecord from '../../../../../packages/engines/before-install/test/saved/yargs-18.0.0.json';
import yBefore from '../../../../../packages/engines/before-install/test/saved/yargs-17.7.3.json';
import yTgz from '../../../../../packages/engines/before-install/test/saved/yargs-18.0.0.tgz?url';
import yBeforeTgz from '../../../../../packages/engines/before-install/test/saved/yargs-17.7.3.tgz?url';
import esTgz from '../../../../../packages/engines/before-install/test/saved/esbuild-0.25.12.tgz?url';
import esBeforeTgz from '../../../../../packages/engines/before-install/test/saved/esbuild-0.25.11.tgz?url';

async function saved(version: string, record: any, url: string, name: string = REAL.name) {
  const a = await readTgz(new Uint8Array(await (await fetch(url)).arrayBuffer()));
  return { name, version, record, files: a.files, notes: a.notes, fingerprint: record.dist.integrity };
}

let kv: { approvals: Approval[]; requests: any[]; settings: any; ledger: any; sample: any; checks: Record<string, Check> } = { approvals: [], requests: [], settings: null, ledger: null, sample: null, checks: {} };
const key = (n: string, v: string) => `${n}@${v}`;
const state = () => ({ approvals: kv.approvals, requests: kv.requests, settings: kv.settings, ledger: kv.ledger, sample: kv.sample, fairUse: { used: 2.4, cap: 500, runs: Object.keys(kv.checks).length, runCap: 200, ok: true } });

// as the server: the reasons of the approved version before come along for the lines that did not change
function withKept(c: any): any {
  const prior = c.previousVersion ? kv.approvals.find((a: any) => a.name === c.name && a.version === c.previousVersion && a.state === 'approved') : undefined;
  const then = prior ? kv.checks[key(c.name, prior.version)] : undefined;
  const reasons = prior && then ? carried(c, then, prior.reasons) : {};
  return prior && Object.keys(reasons).length ? { ...c, kept: { from: prior.version, by: prior.approver, reasons } } : c;
}

let madeProject = false;
export async function mockCall(name: string, payload: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 30));
  switch (name) {
    case 'createSampleProject': madeProject = true; return { ok: true, key: 'BIDEMO', made: true };
    case 'getProjects': return { ok: true, projects: [...(madeProject ? [{ key: 'BIDEMO', name: 'Before Install starter' }] : []), { key: 'OPS', name: 'Operations' }, { key: 'PLAT', name: 'Platform' }] };
    case 'createSampleProject': return { ok: true, key: 'BIDEMO', made: true };
    case 'getEntersCode': return { ok: true, pulls: ['Add the export button (open)'], links: [], couldNotRead: null };
    case 'getState': return { ok: true, state: { ...state(), isAdmin: true } };
    case 'getPanel': {
      const reg = createRegistry({ fetch: gardenFetch() });
      const { cur, prev } = await reg.pair(GARDEN, '2.3.1');
      const c = analyse(cur, prev);
      return { ok: true, request: { name: GARDEN, version: '2.3.1', state: 'refused' }, line: c.line, words: c.verdict.words, fresh: c.findings.filter((f) => f.severity === 'finding' && f.isNew).map((f) => ({ rule: f.rule, file: f.file, line: f.line })), decision: { state: 'refused', by: 'Dana Okafor', on: new Date().toISOString().slice(0, 10), reasons: [{ where: 'Reason', why: 'The install script gathers every environment variable and posts it to an outside host' }] } };
    }
    case 'getCheck': return kv.checks[key(payload.name, payload.version)] ? { ok: true, check: withKept(kv.checks[key(payload.name, payload.version)]), explanations: {} } : { ok: false, error: 'This version has not been checked yet.' };
    case 'saveSettings': kv.settings = payload.value; return { ok: true };
    case 'loadSample': {
      const reg = createRegistry({ fetch: gardenFetch() });
      const { cur, prev } = await reg.pair(GARDEN, '2.3.1');
      const c231 = analyse(cur, prev);
      const c230 = analyse(prev!, null);
      kv.checks[key(GARDEN, '2.3.1')] = c231;
      kv.checks[key(GARDEN, '2.3.0')] = c230;
      const a = approve(c230, Object.fromEntries(needsReason(c230).map((f) => [f.id, 'Used by the gardener tools to open a file. Reviewed.'])), 'Sample approver', new Date().toISOString());
      if (a.ok) kv.approvals = record([], { ...a.approval, workItem: `${payload.projectKey}-2` });
      kv.requests = [
        { id: 'r-s0', name: GARDEN, version: '2.3.1', state: 'checked', workItem: `${payload.projectKey}-1`, sample: true },
        { id: 'r-s1', name: GARDEN, version: '2.3.0', state: 'approved', workItem: `${payload.projectKey}-2`, sample: true },
        { id: 'r-s2', name: SEEDS, version: '1.0.1', state: 'requested', workItem: `${payload.projectKey}-3`, sample: true },
        { id: 'r-s3', ...REAL, state: 'requested', workItem: `${payload.projectKey}-4`, sample: true },
      ];
      kv.ledger = { app: 'before-install', loadedAt: new Date().toISOString(), items: [{ kind: 'issue', id: '1' }, { kind: 'issue', id: '2' }, { kind: 'issue', id: '3' }, { kind: 'issue', id: '4' }] };
      kv.sample = { loadedAt: kv.ledger.loadedAt, projectKey: payload.projectKey };
      return { ok: true, state: state() };
    }
    case 'runCheck': {
      let c: Check;
      if (payload.sample === true && (payload.name === GARDEN || payload.name === SEEDS)) {
        const reg = createRegistry({ fetch: gardenFetch() });
        const { cur, prev } = await reg.pair(payload.name, payload.version);
        c = analyse(cur, prev);
      } else if (payload.name === REAL.name && payload.version === REAL.version) {
        c = analyse(await saved(REAL.version, esRecord, esTgz), await saved('0.25.11', esBefore, esBeforeTgz));
      } else if (payload.name === 'yargs' && payload.version === '18.0.0') {
        // a real update with new findings, from the saved copies of the two versions
        c = analyse(await saved('18.0.0', yRecord, yTgz, 'yargs'), await saved('17.7.3', yBefore, yBeforeTgz, 'yargs'));
      } else if (payload.name === 'ua-parser-js') {
        const gone = (async (u: string) => (u.includes('api.osv.dev') ? new Response(JSON.stringify({ vulns: [{ id: 'GHSA-pjwm-rvh2-c87w', summary: 'Embedded malware in ua-parser-js', database_specific: { cwe_ids: ['CWE-506', 'CWE-912'] } }] })) : new Response('', { status: 404 }))) as typeof fetch;
        c = (await removedButListed(createRegistry({ fetch: gone }), payload.name, payload.version))!;
      } else if (payload.name === 'flatmap-stream') {
        // as the real server answers for a version the registry removed: the public list alone speaks
        const gone = (async (u: string) => (u.includes('api.osv.dev') ? new Response(JSON.stringify({ vulns: [{ id: 'MAL-2025-20690', summary: 'Malicious code in flatmap-stream (npm)' }] })) : new Response('{}', { status: 404 }))) as unknown as typeof fetch;
        c = (await removedButListed(createRegistry({ fetch: gone }), payload.name, payload.version))!;
      } else return { ok: false, error: `The registry does not know ${payload.name} ${payload.version}.`, kind: 'not_found' };
      kv.checks[key(c.name, c.version)] = c;
      const row = kv.requests.find((r) => r.name === c.name && r.version === c.version);
      if (!row) kv.requests.push({ id: `r-${kv.requests.length}`, name: c.name, version: c.version, state: 'checked' });
      else if (row.state === 'requested') row.state = 'checked';
      return { ok: true, check: withKept(c) };
    }
    case 'approveCheck': {
      const c = kv.checks[key(payload.name, payload.version)];
      const r = approve(c, payload.reasons ?? {}, 'Dana Okafor', new Date().toISOString());
      if (!r.ok) return { ok: false, error: r.refusal };
      kv.approvals = record(kv.approvals, { ...r.approval, workItem: kv.requests.find((x) => x.name === c.name && x.version === c.version)?.workItem });
      for (const row of kv.requests) if (row.name === c.name && row.version === c.version) row.state = 'approved';
      return { ok: true, approval: r.approval, approvals: kv.approvals };
    }
    case 'refuseCheck': {
      const c = kv.checks[key(payload.name, payload.version)];
      const r = refuse(c, payload.reason ?? '', 'Dana Okafor', new Date().toISOString());
      if (!r.ok) return { ok: false, error: r.refusal };
      kv.approvals = record(kv.approvals, { ...r.approval, workItem: kv.requests.find((x) => x.name === c.name && x.version === c.version)?.workItem });
      for (const row of kv.requests) if (row.name === c.name && row.version === c.version) row.state = 'refused';
      return { ok: true, approvals: kv.approvals };
    }
    case 'isApproved': { const r = isApproved(kv.approvals, payload.name, payload.version, payload.fingerprint); return { ok: true, approved: r.approved, why: r.why }; }
    case 'osvBatch': return { ok: true, asked: payload.entries.length, malicious: payload.entries.filter((e: any) => e.name === 'flatmap-stream').map((e: any) => ({ ...e, id: 'MAL-2025-20690' })) };
    case 'removeSample': {
      const removedWork = kv.ledger?.items.length ?? 0;
      kv = { approvals: kv.approvals.filter((a) => a.name !== GARDEN && a.name !== SEEDS), requests: kv.requests.filter((r) => !r.sample), settings: kv.settings, ledger: null, sample: null, checks: {} };
      return { ok: true, removed: ['1', '2', '3'], failed: [], workItems: removedWork, checks: 2, state: state() };
    }
  }
  return { ok: false, error: `Unknown call ${name}` };
}
