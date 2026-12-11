import type { Period } from './types';
import type { History, SearchIssue } from './jql';

const DAY = 86400000;

/**
 * The days a finished item was the person's own, up to the moment it was closed. Used when a workflow never marks work as in progress.
 * These are days open and assigned, not days spent, so no sentence may claim them.
 */
export function daysHeld(issue: SearchIssue, histories: History[] | undefined, person: string, period: Period, closedAt: string): number {
  const hs = [...(histories ?? [])].sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
  const first = hs.flatMap((h) => h.items).find((i) => i.field === 'assignee');
  let assignee: string | null = first ? first.from ?? null : issue.assignee;
  const start = Date.parse(period.start + 'T00:00:00Z');
  const end = Math.min(Date.parse(closedAt), Date.parse(period.end + 'T00:00:00Z') + DAY);
  let t = Date.parse(issue.created) || start;
  let ms = 0;
  const add = (to: number) => {
    const span = Math.min(to, end) - Math.max(t, start);
    if (assignee === person && span > 0) ms += span;
    t = to;
  };
  for (const h of hs) {
    add(Date.parse(h.created));
    for (const it of h.items) if (it.field === 'assignee') assignee = it.to ?? null;
  }
  add(end);
  return Math.round((ms / DAY) * 10) / 10;
}

/**
 * The size of an item (my decision, plan 05 section 6.2): the days it was in progress while assigned to the person.
 * In progress means a status the site lists as "in progress" (the app reads those from Jira's status categories).
 * Time before the period starts, or after it ends, is not counted.
 */
export function daysInProgress(
  issue: SearchIssue,
  histories: History[] | undefined,
  person: string,
  inProgressStatuses: string[],
  period: Period,
): { days: number; known: boolean } {
  if (!histories) return { days: 0, known: false };
  const hs = [...histories].sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
  const firstAssignee = hs.flatMap((h) => h.items).find((i) => i.field === 'assignee');
  const firstStatus = hs.flatMap((h) => h.items).find((i) => i.field === 'status');
  let assignee: string | null = firstAssignee ? firstAssignee.from ?? null : issue.assignee;
  let status: string = firstStatus ? (typeof firstStatus.fromString === 'string' ? firstStatus.fromString : '') : issue.status;
  const winStart = Date.parse(period.start + 'T00:00:00Z');
  // The period ends at the end of its last day.
  const winEnd = Date.parse(period.end + 'T00:00:00Z') + DAY;
  const endOfWork = issue.resolved ? Math.min(Date.parse(issue.resolved + 'T00:00:00Z') + DAY, winEnd) : winEnd;
  let t = Date.parse(issue.created) || winStart;
  let ms = 0;
  const add = (from: number, to: number) => {
    if (!(assignee === person && inProgressStatuses.includes(status))) return;
    const a = Math.max(from, winStart);
    const b = Math.min(to, endOfWork);
    if (b > a) ms += b - a;
  };
  for (const h of hs) {
    const at = Date.parse(h.created);
    add(t, at);
    t = at;
    for (const it of h.items) {
      if (it.field === 'assignee') assignee = it.to ?? null;
      // A change item may lack the key "toString"; reading it then would give the built in function, so the type is checked.
      if (it.field === 'status') status = typeof it.toString === 'string' ? it.toString : '';
    }
  }
  add(t, endOfWork);
  const days = Math.round((ms / DAY) * 100) / 100;
  // Work that never sat in an "in progress" step has no measured size. That is not a size of zero.
  return { days, known: days > 0 };
}
