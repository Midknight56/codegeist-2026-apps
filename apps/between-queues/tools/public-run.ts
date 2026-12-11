// The app's own check, run end to end on real public Jira sites. The same queueCheck and repairPreview that the page,
// the Rovo actions and the MCP tools call. Only the Reader differs: it reads a public site with no sign in
// (GET /rest/api/2/search, startAt paging) instead of the person's own site through Forge.
//
//   node tools/run-public.mjs <out.json>     (built by: npx esbuild tools/public-run.ts --bundle --platform=node ...)
import { writeFileSync } from 'node:fs';
import { queueCheck, repairPreview, type Reader, type CheckAnswer } from '../server/core';
import { quickFix } from '@cg/engine-between-queues';

const UA = 'queue-leak-survey/1.0';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const requests: { url: string; status: number; got: number; total?: number; at: string }[] = [];

const CLOUD = new Set(['issues.liferay.com', 'issues.redhat.com']);
function publicReader(host: string): Reader {
  return {
    async search(jql, token, maxResults) {
      // a site on Jira Cloud has only the token search (the old one answers 410): the same call the app makes on your site
      if (CLOUD.has(host)) {
        const url = `https://${host}/rest/api/3/search/jql?` + new URLSearchParams({ jql, maxResults: String(maxResults), fields: 'status', ...(token ? { nextPageToken: String(token) } : {}) });
        const at = new Date().toISOString();
        const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
        const json: any = await res.json().catch(() => ({}));
        await sleep(700);
        // the keys too, so a picture can replay this exact answer (the stand-in page, ?redhat=1)
        requests.push({ url, jql, status: res.status, got: json?.issues?.length ?? 0, keys: (json?.issues ?? []).map((i: any) => i.key), at } as any);
        return { status: res.status, json: { issues: json?.issues ?? [], nextPageToken: json?.nextPageToken, errorMessages: json?.errorMessages } };
      }
      const startAt = Number(token ?? 0);
      const url = `https://${host}/rest/api/2/search?` + new URLSearchParams({ jql, startAt: String(startAt), maxResults: String(maxResults), fields: 'status' });
      const at = new Date().toISOString();
      let res: Response;
      try { res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); } catch (e) {
        requests.push({ url, status: 0, got: 0, at, error: String((e as Error).message ?? e) } as any);
        throw e;
      }
      const json: any = await res.json().catch(() => ({}));
      await sleep(700);
      const got = json?.issues?.length ?? 0;
      requests.push({ url, status: res.status, got, total: json?.total, at });
      const next = startAt + got;
      // the Cloud search hands back a token; here the next startAt plays that part
      return { status: res.status, json: { issues: json?.issues ?? [], nextPageToken: got && next < (json?.total ?? 0) ? String(next) : undefined, errorMessages: json?.errorMessages } };
    },
    async filter() { return { status: 404, json: {} }; },
    async queue() { return { status: 404, json: {} }; },
  };
}

type Run = { site: string; who: string; scope: string; field: string; first: string; second: string; keep: 'first' | 'second' };
const RUNS: Run[] = [
  { site: 'issues.apache.org/jira', who: 'Hadoop: the common team and everyone else', scope: 'project = HADOOP AND resolution = Unresolved', field: 'component', first: 'component = common', second: 'component != common', keep: 'first' },
  { site: 'issues.apache.org/jira', who: 'Cassandra: the search index team and everyone else', scope: 'project = CASSANDRA AND resolution = Unresolved', field: 'component', first: 'component = "Feature/SAI"', second: 'component != "Feature/SAI"', keep: 'first' },
  { site: 'issues.apache.org/jira', who: 'Camel: this release and the rest', scope: 'project = CAMEL AND resolution = Unresolved', field: 'fixVersion', first: 'fixVersion = 4.25.0', second: 'fixVersion != 4.25.0', keep: 'first' },
  { site: 'jira.mariadb.org', who: 'MariaDB: the replication team and everyone else', scope: 'project = MDEV AND resolution = Unresolved AND created >= 2024-01-01', field: 'component', first: 'component = Replication', second: 'component != Replication', keep: 'first' },
  { site: 'jira.mariadb.org', who: 'MariaDB Connector/C: performance work and the rest', scope: 'project = CONC AND resolution = Unresolved', field: 'labels', first: 'labels = performance', second: 'labels != performance', keep: 'first' },
  { site: 'jira.mongodb.org', who: 'MongoDB Java driver: the observability team and everyone else', scope: 'project = JAVA AND resolution = Unresolved', field: 'component', first: 'component = Observability', second: 'component != Observability', keep: 'first' },
  { site: 'jira.xwiki.org', who: 'XWiki: development issues and everyone else', scope: 'project = XWIKI AND resolution = Unresolved', field: 'component', first: 'component = "Development Issues only"', second: 'component != "Development Issues only"', keep: 'first' },
  { site: 'jira.atlassian.com', who: 'Jira Software Cloud: high priority and the rest', scope: 'project = JSWCLOUD AND resolution = Unresolved', field: 'priority', first: 'priority = High', second: 'priority != High', keep: 'first' },
  // a real team's own public filter: Red Hat AMQ Broker's "7.14.0 Fixed Issues" (raw/public-filters-7-sites.json), the
  // release's fixed list without documentation and testing work, beside its plain opposite. Its scope is the filter's other
  // clauses, so each queue is read inside the same release and work types
  { site: 'issues.redhat.com', who: 'Red Hat AMQ Broker 7.14.0: fixed issues, and documentation and testing', scope: 'project = ENTMQBR AND "Target Release" in ("AMQ 7.14.0.OPR.1.GA", "AMQ 7.14.0.GA") AND type in (Story, Epic, Bug, Vulnerability)', field: 'component', first: 'component in (documentation, testing)', second: 'component not in (documentation, testing)', keep: 'first' },
];

const brief = (a: CheckAnswer) => ({ total: a.total, first: a.first, second: a.second, missing: a.missing.length, twice: a.twice.length, state: a.state, headline: a.headline, missingSample: a.missing.slice(0, 5) });

async function main(out: string) {
  const results: any[] = [];
  const only = process.argv[3] ? process.argv[3].split(',').map(Number) : null; // run numbers to repeat, from 0
  for (const [n, run] of RUNS.entries()) {
    if (only && !only.includes(n)) continue;
    const r = publicReader(run.site);
    const noClock = { now: () => 0 }; // the public sites are read slowly on purpose, so the page time budget is off
    const input = { scope: { source: 'live' as const, jql: run.scope }, first: { kind: 'typed' as const, jql: run.first }, second: { kind: 'typed' as const, jql: run.second } };
    const before = await queueCheck(r, input, noClock);
    const fix = repairPreview(before, run.keep);
    let after: CheckAnswer | null = null;
    if (fix.ok) after = await queueCheck(r, { scope: input.scope, first: { kind: 'typed', jql: fix.first }, second: { kind: 'typed', jql: fix.second } }, noClock);
    const quick = quickFix(run.first, run.second, 'second');
    const row = { ...run, before: brief(before), repair: fix.ok ? { first: fix.first, second: fix.second } : { reason: (fix as any).reason }, after: after ? brief(after) : null, quickFix: quick };
    results.push(row);
    console.log(run.site, run.who, JSON.stringify({ before: row.before.headline, after: row.after?.headline }));
  }
  writeFileSync(out, JSON.stringify({ read: new Date().toISOString(), results, requests }, null, 1));
}
main(process.argv[2]).catch((e) => { console.error(e); process.exit(1); });
