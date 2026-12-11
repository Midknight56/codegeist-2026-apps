/**
 * Real years from Apache's public Jira, read with no sign in: the work items each person finished in 2025 in the projects below, with
 * their change history and comments. One request a second. The pages hold people's names, so the folder stays out of the repository.
 *
 * Used by real-sentences.ts. To download only:
 *   DOWNLOAD=1 npx vite-node packages/engines/my-year/bench/apache-years.ts -- <folder>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLedger } from '../src/ledger';
import type { History, SearchIssue } from '../src/jql';
import type { Ledger } from '../src/types';

const SITE = 'https://issues.apache.org/jira/rest/api/2';
export const PROJECTS = ['KAFKA', 'FLINK', 'HIVE', 'HBASE', 'HDFS', 'HADOOP', 'SPARK', 'IGNITE', 'IMPALA', 'CASSANDRA', 'CAMEL', 'NIFI', 'OAK', 'HDDS', 'SOLR'];
export const PERIOD = { start: '2025-01-01', end: '2025-12-15' };
export const AT_LEAST = 10;

export interface Comment { issue: SearchIssue; author: string; created: string; body: string }
export interface Year { person: string; finished: SearchIssue[]; ledger: Ledger; comments: Comment[] }

async function get(folder: string, path: string, file: string): Promise<any> {
  const at = join(folder, file);
  if (existsSync(at)) return JSON.parse(readFileSync(at, 'utf8'));
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(SITE + path, { headers: { Accept: 'application/json', 'User-Agent': 'work-ledger-bench' }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.text();
      writeFileSync(at, body);
      await new Promise((done) => setTimeout(done, 1000));
      return JSON.parse(body);
    } catch (e) {
      console.error(`try ${tries + 1} ${file}: ${(e as Error).message}`);
      if (tries >= 4) throw e;
      await new Promise((done) => setTimeout(done, 20000 * (tries + 1)));
    }
  }
}

export async function readYears(folder: string): Promise<{ years: Year[]; itemsRead: number }> {
  mkdirSync(folder, { recursive: true });
  const statuses: any[] = await get(folder, '/status', 'status.json');
  const inCategory = (key: string) => [...new Set(statuses.filter((s) => s.statusCategory?.key === key).map((s) => s.name as string))];
  const issues: SearchIssue[] = [];
  const histories: Record<string, History[]> = {};
  const comments: Comment[] = [];
  for (const project of PROJECTS) {
    const jql = encodeURIComponent(`project = ${project} AND resolution = Fixed AND resolved >= "${PERIOD.start}" AND resolved <= "${PERIOD.end}" AND assignee is not EMPTY ORDER BY key ASC`);
    for (let start = 0; ; start += 100) {
      const page = await get(folder, `/search?jql=${jql}&startAt=${start}&maxResults=100&fields=summary,created,resolutiondate,status,assignee,reporter,issuetype,comment&expand=changelog`, `${project}-${start}.json`);
      for (const x of page.issues) {
        const issue: SearchIssue = {
          id: x.id, key: x.key, summary: x.fields.summary, created: x.fields.created, resolved: x.fields.resolutiondate?.slice(0, 10) ?? null,
          status: x.fields.status.name, assignee: x.fields.assignee?.name ?? null, reporter: x.fields.reporter?.name ?? null, project, type: x.fields.issuetype.name, storyPoints: null,
        };
        issues.push(issue);
        histories[x.id] = (x.changelog?.histories ?? []).map((h: any) => ({ created: h.created, author: h.author?.name ?? '', items: h.items }));
        for (const c of x.fields.comment?.comments ?? []) comments.push({ issue, author: c.author?.name ?? '', created: c.created, body: c.body ?? '' });
      }
      if (start + page.issues.length >= page.total || page.issues.length === 0) break;
    }
    console.error(`${project}: ${issues.length} items so far`);
  }
  const people = new Map<string, SearchIssue[]>();
  for (const i of issues) people.set(i.assignee!, [...(people.get(i.assignee!) ?? []), i]);
  const mineSaid = new Map<string, Comment[]>();
  for (const c of comments) if (c.author === c.issue.assignee && c.created.slice(0, 10) >= PERIOD.start && c.created.slice(0, 10) <= PERIOD.end) mineSaid.set(c.author, [...(mineSaid.get(c.author) ?? []), c]);
  const years: Year[] = [];
  for (const [person, finished] of [...people].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (finished.length < AT_LEAST) continue;
    const ledger = buildLedger({
      person, period: PERIOD, inProgressStatuses: inCategory('indeterminate'), doneStatuses: inCategory('done'),
      finished, given: [], reported: [], touched: [], histories: Object.fromEntries(finished.map((i) => [i.id, histories[i.id]])),
      commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [],
    });
    years.push({ person, finished, ledger, comments: mineSaid.get(person) ?? [] });
  }
  return { years, itemsRead: issues.length };
}

if (process.env.DOWNLOAD) {
  const folder = process.argv[process.argv.length - 1];
  if (folder.endsWith('.ts')) throw new Error('Name a folder');
  const { years, itemsRead } = await readYears(folder);
  console.log(`read ${itemsRead} items; ${years.length} people finished ${AT_LEAST} or more; ${years.reduce((n, y) => n + y.comments.length, 0)} comments by them on their own items`);
}
