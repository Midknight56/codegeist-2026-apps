// Reads one person's year as that person, and counts it fresh. Nothing here is stored (plan 05 section 10).
import {
  COMMENT_READ_CAP, buildLedger, cqlImproved, cqlWritten, jqlFinished, jqlGiven, jqlReported, jqlTouched,
  parseChangelog, parseComments, parsePages, parseSearch, parseWorklogs, planReads,
  type History, type Ledger, type Period, type SearchIssue,
} from '@cg/engine-my-year';
import { confluence, jira, route } from './jira';
import { listing } from './listing';
import { readGraph } from './graph';
import { graphOn } from './graphflag';

const FIELDS = ['summary', 'created', 'resolutiondate', 'status', 'assignee', 'reporter', 'project', 'issuetype'];
const PAGE = 100;
const MAX_PAGES = 10; // at most 1,000 items a query

export interface ReadNotes {
  /** Things the app could not read or read only in part, said on screen. */
  couldNotRead: { source: string; reason: string; usual?: boolean }[];
  ms: number;
}

async function search(jql: string, notes: ReadNotes, label: string, pointsField?: string): Promise<SearchIssue[]> {
  const out: SearchIssue[] = [];
  let token: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await jira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql, fields: pointsField ? [...FIELDS, pointsField] : FIELDS, maxResults: PAGE, ...(token ? { nextPageToken: token } : {}) }),
    });
    if (!res.ok) {
      notes.couldNotRead.push({ source: label, reason: `Jira answered ${res.status}` });
      return out;
    }
    const j: any = await res.json();
    out.push(...parseSearch(j, pointsField));
    token = j.nextPageToken ?? undefined;
    if (!token) return out;
  }
  notes.couldNotRead.push({ source: label, reason: `only the first ${MAX_PAGES * PAGE} items were read` });
  return out;
}

/** The id of the story points field, read by name. Null when the site has none. */
async function pointsFieldId(): Promise<string | null> {
  const r = await jira(route`/rest/api/3/field`);
  if (!r.ok) return null;
  const fields: any[] = await r.json();
  return fields.find((f) => /^story points?( estimate)?$/i.test(f.name))?.id ?? null;
}

async function statusNames(): Promise<{ done: string[]; inProgress: string[] }> {
  const res = await jira(route`/rest/api/3/status`);
  if (!res.ok) return { done: ['Done'], inProgress: ['In Progress'] };
  const list: any[] = await res.json();
  const names = (cat: string) => [...new Set(list.filter((s) => s.statusCategory?.key === cat).map((s) => s.name as string))];
  const done = names('done');
  const inProgress = names('indeterminate');
  return { done: done.length ? done : ['Done'], inProgress: inProgress.length ? inProgress : ['In Progress'] };
}

async function changelogs(issues: SearchIssue[], notes: ReadNotes): Promise<Record<string, History[]>> {
  const out: Record<string, History[]> = {};
  for (let i = 0; i < issues.length; i += 1000) {
    const ids = issues.slice(i, i + 1000).map((x) => x.id);
    let token: string | undefined;
    for (let guard = 0; guard < 5; guard++) {
      const res = await jira(route`/rest/api/3/changelog/bulkfetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ issueIdsOrKeys: ids, fieldIds: ['status', 'assignee'], maxResults: 1000, ...(token ? { nextPageToken: token } : {}) }),
      });
      if (!res.ok) {
        notes.couldNotRead.push({ source: 'change history', reason: `Jira answered ${res.status}, so sizes are not known` });
        return out;
      }
      const j: any = await res.json();
      const parsed = parseChangelog(j);
      for (const [k, v] of Object.entries(parsed)) out[k] = [...(out[k] ?? []), ...v];
      token = j.nextPageToken ?? undefined;
      if (!token) break;
    }
    if (token) notes.couldNotRead.push({ source: 'change history', reason: 'it is longer than one run reads, so only the first pages were read' });
    // Jira answers only for items that have a history. An item asked for and fully read that is missing has none: work moved in already done.
    else for (const id of ids) out[id] ??= [];
  }
  return out;
}

/** Runs `fn` over `items` with a few at a time, and stops early when the time budget is spent. */
async function pool<T>(items: T[], size: number, until: number, fn: (x: T) => Promise<void>): Promise<number> {
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < items.length && Date.now() < until) {
      const it = items[i++];
      await fn(it);
      done++;
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return done;
}

export async function readLedger(person: string, period: Period, budgetMs = 17000, sizeMode: 'days' | 'points' = 'days'): Promise<{ ledger: Ledger; notes: ReadNotes }> {
  const started = Date.now();
  const until = started + budgetMs;
  const notes: ReadNotes = { couldNotRead: [], ms: 0 };
  const { done, inProgress } = await statusNames();
  const pointsField = sizeMode === 'points' ? (await pointsFieldId()) ?? undefined : undefined;
  if (sizeMode === 'points' && !pointsField) notes.couldNotRead.push({ source: 'story points', reason: 'this site has no story points field, so sizes are in days' });

  const [finished, given, reported, touched] = await Promise.all([
    search(jqlFinished(person, period, done), notes, 'finished work', pointsField),
    search(jqlGiven(person, period), notes, 'work given to you'),
    search(jqlReported(person, period), notes, 'work you reported'),
    search(jqlTouched(person, period), notes, 'work you touched'),
  ]);

  // The history of finished work and of work given to you: the second so open work has a size too.
  const sized = [...finished, ...given].filter((x, i, all) => all.findIndex((y) => y.key === x.key) === i);
  const histories = await changelogs(sized, notes);

  // The pages and the graph are asked now and waited for at the end, so they do not wait behind the comments.
  // The listing copy has no Confluence access, so it does not ask.
  const pagesAsked = listing() ? null : Promise.all([
    confluence(route`/wiki/rest/api/search?cql=${cqlWritten(person, period)}&limit=100`),
    confluence(route`/wiki/rest/api/search?cql=${cqlImproved(person, period)}&limit=100`),
  ]).catch(() => null);
  const days = Math.ceil((Date.parse(period.end) - Date.parse(period.start)) / 86400000) + 1;
  const graphAsked = graphOn() ? readGraph(person, days).catch(() => undefined) : Promise.resolve(undefined);

  // Comments on other people's work, and worklogs, capped so one run cannot use up the quota every site shares.
  const others = touched.filter((t) => t.assignee !== person);
  // One budget of reads for the whole run: comments first, then worklogs with what is left.
  const plan = planReads(others, COMMENT_READ_CAP);
  if (plan.overCap.length > 0) notes.couldNotRead.push({ source: 'comments', reason: `read for ${COMMENT_READ_CAP} items; ${plan.overCap.length} more count as touched only` });
  const commentDates: Record<string, string[]> = {};
  let refused = 0;
  let long = 0;
  const read = await pool(plan.read, 8, until, async (issue) => {
    const res = await jira(route`/rest/api/3/issue/${issue.key}/comment?maxResults=100&orderBy=-created`);
    if (!res.ok) { refused++; return; }
    const j: any = await res.json();
    if (j.total > 100) long++;
    commentDates[issue.key] = parseComments(j, person, period);
  });
  if (long > 0) notes.couldNotRead.push({ source: 'comments', reason: `only the newest 100 comments of ${long} long threads were read` });
  if (refused > 0) notes.couldNotRead.push({ source: 'comments', reason: `they could not be read for ${refused} items` });
  if (read < plan.read.length) notes.couldNotRead.push({ source: 'comments', reason: `time ran out after ${read} of ${plan.read.length} items` });

  const worklogs: Record<string, { seconds: number; count: number }> = {};
  const logPlan = planReads([...finished, ...given].filter((x, i, a) => a.findIndex((y) => y.key === x.key) === i), COMMENT_READ_CAP - plan.read.length);
  const logTargets = logPlan.read;
  if (logPlan.overCap.length > 0) notes.couldNotRead.push({ source: 'time logged', reason: `read for ${logTargets.length} items; ${logPlan.overCap.length} more were not read` });
  let logsRefused = 0;
  const logsRead = await pool(logTargets, 8, until, async (issue) => {
    const res = await jira(route`/rest/api/3/issue/${issue.key}/worklog`);
    if (!res.ok) logsRefused++;
    else {
      const w = parseWorklogs(await res.json(), person, period);
      if (w.count > 0) worklogs[issue.key] = w;
    }
  });
  if (logsRefused > 0) notes.couldNotRead.push({ source: 'time logged', reason: `it could not be read for ${logsRefused} items` });
  if (logsRead < logTargets.length) notes.couldNotRead.push({ source: 'time logged', reason: `time ran out after ${logsRead} of ${logTargets.length} items` });

  let pagesWritten: ReturnType<typeof parsePages> = [];
  let pagesImproved: ReturnType<typeof parsePages> = [];
  // Nothing "could not be read" in the listing copy: it never asked.
  if (pagesAsked) try {
    const asked = await pagesAsked;
    if (!asked) throw new Error('no answer');
    const [a, b] = asked;
    if (a.ok) pagesWritten = parsePages(await a.json(), 'created');
    else if (a.status === 404 || a.status === 401) notes.couldNotRead.push({ source: 'Confluence pages', reason: 'no Confluence on this site, counted Jira only', usual: true });
    else if (a.status === 403) notes.couldNotRead.push({ source: 'Confluence pages', reason: 'My Year may not read Confluence here, counted Jira only', usual: true });
    else notes.couldNotRead.push({ source: 'Confluence pages', reason: `Confluence answered ${a.status}` });
    if (b.ok) pagesImproved = parsePages(await b.json(), 'modified');
    else if (a.ok) notes.couldNotRead.push({ source: 'pages you improved', reason: `Confluence answered ${b.status}` });
    if (pagesWritten.length >= 100 || pagesImproved.length >= 100) notes.couldNotRead.push({ source: 'Confluence pages', reason: 'only the first 100 were read' });
  } catch {
    notes.couldNotRead.push({ source: 'Confluence pages', reason: 'could not read Confluence, counted Jira only' });
  }

  const graph = await graphAsked;
  const ledger = buildLedger({
    person, period, inProgressStatuses: inProgress, doneStatuses: done, sizeMode: pointsField ? 'points' : 'days', finished, given, reported, touched, histories, commentDates, worklogs,
    pagesWritten, pagesImproved, graph, graphOn: graphOn(),
  });
  ledger.couldNotRead.push(...notes.couldNotRead);
  notes.ms = Date.now() - started;
  return { ledger, notes };
}
