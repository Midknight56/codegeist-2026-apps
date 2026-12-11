// Follows every public case on: in the release the share named, and in the one the count named, what part of that
// component's bugs did the project fix in its very next patch release (x.y.z+1, released)? Reads the Apache Software
// Foundation's public Jira, read only. A case with no released next patch on either side cannot be followed.
// Usage: npx vite-node apps/fair-count/tools/follow-ups.ts
import { writeFileSync } from 'node:fs';
import { analyse, blame, EVANS_2001 } from '../../../packages/engines/fair-count/src';
import { PUBLIC_TABLES } from '../../../packages/engines/fair-count/src/fixtures';

const API = 'https://issues.apache.org/jira/rest/api/2';
const HEAD = { headers: { Accept: 'application/json', 'User-Agent': 'public-data-check' } };
const pause = () => new Promise((r) => setTimeout(r, 700));
const get = async (url: string): Promise<any> => { const r = await fetch(url, HEAD); await pause(); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.json(); };

const released = new Map<string, Set<string>>();
const releasedOf = async (project: string) => {
  if (!released.has(project)) released.set(project, new Set(((await get(`${API}/project/${project}/versions`)) as { name: string; released?: boolean }[]).filter((v) => v.released).map((v) => v.name)));
  return released.get(project)!;
};
const nextPatch = (v: string) => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v); return m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : null; };
const count = async (jql: string) => (await get(`${API}/search?maxResults=0&jql=${encodeURIComponent(jql)}`)).total as number;
const side = async (project: string, component: string, version: string) => {
  const patch = nextPatch(version);
  if (!patch || !(await releasedOf(project)).has(patch)) return null;
  const jql = `project = ${project} AND issuetype = Bug AND affectedVersion = "${version}" AND component = "${component}" AND created >= "2022-12-08" AND created < "2026-12-08"`;
  const bugs = await count(jql);
  return { version, patch, bugs, fixedInPatch: await count(`${jql} AND fixVersion = "${patch}"`) };
};

const rows: any[] = [];
for (const [project, table] of Object.entries(PUBLIC_TABLES)) {
  const over = [...new Set(analyse(table, EVANS_2001).filter((c) => c.state === 'hot' || c.state === 'only_here').map((c) => c.col))];
  for (const component of over) {
    const b = blame(table, component, EVANS_2001);
    if (!b.byCount || !b.byShare || b.byCount.row === b.byShare.row) continue;
    const share = await side(project, component, b.byShare.row);
    const most = await side(project, component, b.byCount.row);
    const part = (s: { bugs: number; fixedInPatch: number } | null) => (s && s.bugs ? s.fixedInPatch / s.bugs : null);
    const verdict = share === null || most === null ? 'cannot be followed' : part(share)! > part(most)! ? 'share' : part(share)! < part(most)! ? 'count' : 'the same';
    rows.push({ project, component, share, most, verdict });
    console.log(project, component, '|', b.byShare.row, share ? `${share.fixedInPatch}/${share.bugs}` : '-', '|', b.byCount.row, most ? `${most.fixedInPatch}/${most.bugs}` : '-', '|', verdict);
  }
}
const tally = (v: string) => rows.filter((r) => r.verdict === v).length;
const followed = rows.filter((r) => r.verdict !== 'cannot be followed');
const sum = (k: 'share' | 'most', f: 'bugs' | 'fixedInPatch') => followed.reduce((n, r) => n + r[k][f], 0);
const summary = { readOn: new Date().toISOString().slice(0, 10), cases: rows.length, followed: followed.length, towardShare: tally('share'), towardCount: tally('count'), same: tally('the same'), shareSide: { bugs: sum('share', 'bugs'), fixedInPatch: sum('share', 'fixedInPatch') }, countSide: { bugs: sum('most', 'bugs'), fixedInPatch: sum('most', 'fixedInPatch') }, rows };
writeFileSync(new URL('../../../docs/reports/fair-count/follow-ups.json', import.meta.url), JSON.stringify(summary, null, 1));
// the copy the app shows
writeFileSync(new URL('../../../packages/engines/fair-count/src/fixtures/apache-followups.json', import.meta.url), `${JSON.stringify(summary)}\n`);
console.log(JSON.stringify({ ...summary, rows: undefined }));
