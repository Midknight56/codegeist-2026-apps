// Study S6: how many public Jira work items link to GitHub at all. One count per site and question, from the same 17
// public sites as S4, with no account: Jira Data Center answers /rest/api/2/search with maxResults=0 (its "total"),
// Jira Cloud answers /rest/api/3/search/approximate-count (its "count", which Atlassian calls approximate). No work item
// is read, only counted. A text match on "github.com" counts any mention (a link in the description or a comment), not
// only a fix the work item waits on; S4 is the study that checks that one by one. Read only.
//   npx esbuild study/s6.ts --bundle --platform=node --format=esm --outfile=<scratch>/s6.mjs && node <scratch>/s6.mjs <outDir>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [outDir] = process.argv.slice(2);
const NOW = new Date();
const YEAR_AGO = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10);
const SITES: { name: string; url: string; cloud: boolean }[] = [
  { name: 'apache', url: 'https://issues.apache.org/jira', cloud: false },
  { name: 'redhat', url: 'https://redhat.atlassian.net', cloud: true },
  { name: 'mongodb', url: 'https://jira.mongodb.org', cloud: false },
  { name: 'mariadb', url: 'https://jira.mariadb.org', cloud: false },
  { name: 'atlassian', url: 'https://jira.atlassian.com', cloud: false },
  { name: 'xwiki', url: 'https://jira.xwiki.org', cloud: false },
  { name: 'whamcloud', url: 'https://jira.whamcloud.com', cloud: false },
  { name: 'qt', url: 'https://qt-project.atlassian.net', cloud: true },
  { name: 'moodle', url: 'https://moodle.atlassian.net', cloud: true },
  { name: 'liferay', url: 'https://liferay.atlassian.net', cloud: true },
  { name: 'sonarsource', url: 'https://sonarsource.atlassian.net', cloud: true },
  { name: 'openmrs', url: 'https://openmrs.atlassian.net', cloud: true },
  { name: 'percona', url: 'https://perconadev.atlassian.net', cloud: true },
  { name: 'rubin', url: 'https://rubinobs.atlassian.net', cloud: true },
  { name: 'hibernate', url: 'https://hibernate.atlassian.net', cloud: true },
  { name: 'onap', url: 'https://lf-onap.atlassian.net', cloud: true },
  { name: 'sakai', url: 'https://sakaiproject.atlassian.net', cloud: true },
];
const QUESTIONS: Record<string, string> = {
  linkToGitHub: 'text ~ "github.com"',
  linkToGitHubOpen: 'text ~ "github.com" AND statusCategory != Done',
  linkToGitHubLastYear: `text ~ "github.com" AND created >= "${YEAR_AGO}"`,
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function count(site: (typeof SITES)[number], jql: string): Promise<number | null> {
  try {
    const res = site.cloud
      ? await fetch(`${site.url}/rest/api/3/search/approximate-count`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ jql }) })
      : await fetch(`${site.url}/rest/api/2/search?jql=${encodeURIComponent(jql)}&maxResults=0`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const j: any = await res.json();
    const n = site.cloud ? j?.count : j?.total;
    return typeof n === 'number' ? n : null;
  } catch { return null; }
}

async function main() {
  const rows: Record<string, unknown>[] = [];
  for (const site of SITES) {
    const row: Record<string, unknown> = { site: site.name, url: site.url, kind: site.cloud ? 'Cloud (approximate count)' : 'Data Center (exact total)' };
    for (const [k, jql] of Object.entries(QUESTIONS)) { row[k] = await count(site, jql); await pause(1000); }
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  const sum = (k: string) => rows.reduce((a, r) => a + (typeof r[k] === 'number' ? (r[k] as number) : 0), 0);
  const answered = (k: string) => rows.filter((r) => typeof r[k] === 'number').length;
  const summary = {
    readAt: NOW.toISOString(), questions: QUESTIONS, sites: SITES.length,
    totals: Object.fromEntries(Object.keys(QUESTIONS).map((k) => [k, { workItems: sum(k), sitesAnswered: answered(k) }])),
    bySite: rows,
  };
  writeFileSync(join(outDir, 'S6-summary.json'), `${JSON.stringify(summary, null, 1)}\n`);
  console.log(`DONE ${JSON.stringify(summary.totals)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
