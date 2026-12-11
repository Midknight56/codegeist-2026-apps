import type { Period } from './types';
import { addDays } from './period';

/** Quotes and backslashes cannot be in an account id or a status name, so they are dropped, never escaped. */
const q = (s: string) => s.replace(/["\\\r\n]/g, '');

const endExclusive = (p: Period) => addDays(p.end, 1);

/** Work you moved to done, and work that was yours when someone else did (an approver, a tester, a rule). The ledger decides which. */
export const jqlFinished = (accountId: string, p: Period, doneStatuses: string[]): string => {
  const done = doneStatuses.map((s) => `"${q(s)}"`).join(', ');
  const during = `DURING ("${p.start}", "${endExclusive(p)}")`;
  // The third clause is for work moved in from another tool: it arrives already Done, with no change of status to read.
  return `(status CHANGED TO (${done}) BY "${q(accountId)}" ${during}) OR (assignee WAS "${q(accountId)}" ${during} AND status CHANGED TO (${done}) ${during}) OR (assignee = "${q(accountId)}" AND statusCategory = Done AND resolved >= "${p.start}" AND resolved < "${endExclusive(p)}")`;
};

export const jqlGiven = (accountId: string, p: Period): string =>
  `assignee WAS "${q(accountId)}" DURING ("${p.start}", "${endExclusive(p)}")`;

export const jqlReported = (accountId: string, p: Period): string =>
  `reporter = "${q(accountId)}" AND created >= "${p.start}" AND created < "${endExclusive(p)}"`;

// updatedBy() takes whole days, the last one included (BUSINESS-FACTS A6), so it gets the last day itself.
export const jqlTouched = (accountId: string, p: Period): string =>
  `issue in updatedBy("${q(accountId)}", "${p.start}", "${p.end}")`;

export const cqlWritten = (accountId: string, p: Period): string =>
  `creator = "${q(accountId)}" AND type = page AND created >= "${p.start}" AND created < "${endExclusive(p)}"`;

export const cqlImproved = (accountId: string, p: Period): string =>
  `contributor = "${q(accountId)}" AND type = page AND lastmodified >= "${p.start}" AND lastmodified < "${endExclusive(p)}"`;

/** Comment and worklog reads cost quota that every site shares (F130), so each run reads at most this many items. */
export const COMMENT_READ_CAP = 500;

/** One budget of reads for a whole run: plan the comments first, then the worklogs with what is left. */
export function planReads<T>(items: T[], budget: number = COMMENT_READ_CAP): { read: T[]; overCap: T[] } {
  const n = Math.max(0, Math.min(budget, COMMENT_READ_CAP));
  return { read: items.slice(0, n), overCap: items.slice(n) };
}

// ---- Reading recorded answers ---------------------------------------------------------------------------------

export interface SearchIssue {
  id: string;
  key: string;
  summary: string;
  /** ISO date and time. */
  created: string;
  /** yyyy-mm-dd or null. */
  resolved: string | null;
  status: string;
  assignee: string | null;
  reporter: string | null;
  project: string;
  type: string;
  /** Story points, when the site has them and the field was asked for. */
  storyPoints: number | null;
}

/** `pointsField` is the id of the story points field, read by name from Jira (never hard coded). */
export function parseSearch(answer: any, pointsField?: string): SearchIssue[] {
  return (answer?.issues ?? []).map((i: any): SearchIssue => ({
    id: String(i.id),
    key: i.key,
    summary: i.fields?.summary ?? '',
    created: i.fields?.created ?? '',
    resolved: i.fields?.resolutiondate ? String(i.fields.resolutiondate).slice(0, 10) : null,
    status: i.fields?.status?.name ?? '',
    assignee: i.fields?.assignee?.accountId ?? null,
    reporter: i.fields?.reporter?.accountId ?? null,
    project: i.fields?.project?.key ?? String(i.key).split('-')[0],
    type: i.fields?.issuetype?.name ?? '',
    storyPoints: pointsField && typeof i.fields?.[pointsField] === 'number' ? i.fields[pointsField] : null,
  }));
}

export interface HistoryItem {
  field: string;
  from?: string | null;
  to?: string | null;
  fromString?: string | null;
  toString?: string | null;
}
export interface History {
  created: string;
  author: string;
  items: HistoryItem[];
}

/** Jira gives a change time as text in some answers and as a number of milliseconds in the bulk answer. */
function isoTime(v: unknown): string {
  if (typeof v === 'number') return new Date(v).toISOString();
  if (typeof v === 'string' && /^\d{12,}$/.test(v)) return new Date(Number(v)).toISOString();
  return String(v ?? '');
}

export function parseChangelog(answer: any): Record<string, History[]> {
  const out: Record<string, History[]> = {};
  for (const log of answer?.issueChangeLogs ?? []) {
    out[String(log.issueId)] = (log.changeHistories ?? [])
      .map((h: any): History => ({ created: isoTime(h.created), author: h.author?.accountId ?? '', items: h.items ?? [] }))
      .sort((a: History, b: History) => Date.parse(a.created) - Date.parse(b.created));
  }
  return out;
}

const day = (iso: string) => String(iso).slice(0, 10);

/** The days (yyyy-mm-dd) of the person's own comments in the period. Other people's comments are dropped here. */
export function parseComments(answer: any, person: string, p: Period): string[] {
  return (answer?.comments ?? [])
    .filter((c: any) => c.author?.accountId === person && day(c.created) >= p.start && day(c.created) <= p.end)
    .map((c: any) => day(c.created));
}

/** The person's own worklogs in the period. */
export function parseWorklogs(answer: any, person: string, p: Period): { seconds: number; count: number } {
  let seconds = 0;
  let count = 0;
  for (const w of answer?.worklogs ?? []) {
    if (w.author?.accountId !== person) continue;
    const d = day(w.started);
    if (d < p.start || d > p.end) continue;
    seconds += Number(w.timeSpentSeconds) || 0;
    count++;
  }
  return { seconds, count };
}

export interface PageRow {
  id: string;
  title: string;
  url?: string;
  date: string;
}

export function parsePages(answer: any, which: 'created' | 'modified'): PageRow[] {
  return (answer?.results ?? []).map((r: any): PageRow => ({
    id: `page:${r.content?.id}`,
    title: r.content?.title ?? '',
    url: r.content?._links?.webui,
    date: day(which === 'created' ? r.createdDate ?? r.lastModified : r.lastModified ?? r.createdDate),
  }));
}
