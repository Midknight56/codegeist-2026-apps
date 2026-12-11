import type { Counts, Kind, Ledger, LedgerItem, Period } from './types';
import { inPeriod } from './period';
import { daysHeld, daysInProgress } from './size';
import type { History, PageRow, SearchIssue } from './jql';

export interface GraphRow {
  id: string;
  title: string;
  date: string;
}

export interface LedgerInput {
  person: string;
  period: Period;
  /** Status names the site counts as "in progress". */
  inProgressStatuses: string[];
  /** Status names the site counts as done. With these and the change history, "finished" means "I moved it to Done". */
  doneStatuses?: string[];
  /** How the size of an item is read: days in progress while assigned (default), or story points. */
  sizeMode?: 'days' | 'points';
  finished: SearchIssue[];
  given: SearchIssue[];
  reported: SearchIssue[];
  touched: SearchIssue[];
  /** Change history by work item id. */
  histories: Record<string, History[]>;
  /** The days of the person's own comments, by work item key. Only items they were read for. */
  commentDates: Record<string, string[]>;
  worklogs: Record<string, { seconds: number; count: number }>;
  pagesWritten: PageRow[];
  pagesImproved: PageRow[];
  /** The Teamwork Graph rows, or undefined when the graph gave no answer. */
  graph?: { reviews?: GraphRow[]; goals?: GraphRow[]; teams?: string[] };
  /** False when the app does not read the Teamwork Graph at all: nothing is said about it. Default true. */
  graphOn?: boolean;
}

/** The counts that are a number of rows. Hours and steps are not rows, so they are added by the caller. */
export function countsFromItems(items: LedgerItem[]): Omit<Counts, 'loggedHours' | 'steps'> {
  const has = (k: Kind) => items.filter((i) => i.kinds.includes(k)).length;
  return {
    finished: has('finished'), given: has('given'), reported: has('reported'), touched: has('touched'), helped: has('helped'),
    loggedItems: has('logged'), pagesWritten: has('page-written'), pagesImproved: has('page-improved'), reviews: has('review'), goals: has('goal'), teams: has('team'),
  };
}

/** A team's proof mark. A comma or a bracket in its name would break the mark in two. */
const teamId = (name: string) => `graph:team:${name.replace(/[,\[\]]/g, ' ')}`;

/** The day a work item was finished when no history is read: its resolution day, else the last change of status, else the day it was made. */
function finishDay(issue: SearchIssue, hist: History[] | undefined): string {
  if (issue.resolved) return issue.resolved;
  const last = [...(hist ?? [])].reverse().find((h) => h.items.some((i) => i.field === 'status'));
  return (last?.created ?? issue.created).slice(0, 10);
}

const clamp = (day: string, p: Period) => (day < p.start ? p.start : day > p.end ? p.end : day);

/** Counts every kind of work and keeps one row for each item, with all the kinds that item has. */
export function buildLedger(inp: LedgerInput): Ledger {
  const { person, period } = inp;
  const items = new Map<string, LedgerItem>();

  /** Who it was assigned to just before one change, and just after it. */
  const assigneesAt = (issue: SearchIssue, hs: History[], at: History): (string | null)[] => {
    const ordered = [...hs].sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
    const first = ordered.flatMap((h) => h.items).find((i) => i.field === 'assignee');
    let now: string | null = first ? first.from ?? null : issue.assignee;
    for (const h of ordered) {
      const before = now;
      for (const i of h.items) if (i.field === 'assignee') now = i.to ?? null;
      if (h === at) return [before, now];
    }
    return [now];
  };

  const upsert = (id: string, kind: Kind, base: () => LedgerItem): LedgerItem => {
    let it = items.get(id);
    if (!it) {
      it = base();
      items.set(id, it);
    }
    if (!it.kinds.includes(kind)) it.kinds.push(kind);
    return it;
  };

  const sizeOf = (issue: SearchIssue): { days: number; known: boolean } => {
    if (inp.sizeMode === 'points') return issue.storyPoints != null ? { days: issue.storyPoints, known: true } : { days: 0, known: false };
    return daysInProgress(issue, inp.histories[issue.id], person, inp.inProgressStatuses, period);
  };
  const jiraBase = (issue: SearchIssue, date: string) => (): LedgerItem => {
    const sz = sizeOf(issue);
    return { id: issue.key, kinds: [], date, title: issue.summary, source: 'jira', size: sz.days, sizeKnown: sz.known, project: issue.project };
  };
  const created = (issue: SearchIssue) => issue.created.slice(0, 10);
  /** The day of the item that sits inside the period: the day it was resolved if that is inside, else the day it was made (not before the start). */
  const dayIn = (issue: SearchIssue) => (issue.resolved && inPeriod(issue.resolved, period) ? issue.resolved : clamp(created(issue), period));

  const closedAt = new Map<string, { issue: SearchIssue; at: string }>();
  for (const issue of inp.finished) {
    const hs = inp.histories[issue.id];
    let day: string;
    // Work that arrived already done has no change of status to read. It is the person's when it is assigned to them and was resolved
    // inside the period, and it is marked, so the screen says how it was counted.
    const noStatusHistory = !!hs && hs.length === 0 && issue.assignee === person && !!issue.resolved && inPeriod(issue.resolved, period);
    if (noStatusHistory) {
      const imp = upsert(issue.key, 'finished', jiraBase(issue, issue.resolved!));
      imp.date = issue.resolved!;
      imp.noHistory = true;
      continue;
    }
    if (hs && inp.doneStatuses?.length) {
      // The last time I moved it to done inside the period, or else the last time it was closed while it was mine.
      const closes = [...hs].reverse().filter((h) => inPeriod(h.created.slice(0, 10), period) && h.items.some((i) => i.field === 'status' && typeof i.toString === 'string' && inp.doneStatuses!.includes(i.toString)));
      const mine = closes.find((h) => h.author === person) ?? closes.find((h) => assigneesAt(issue, hs, h).includes(person));
      if (!mine) continue;
      day = mine.created.slice(0, 10);
      closedAt.set(issue.key, { issue, at: mine.created });
    } else {
      day = finishDay(issue, hs);
    }
    if (!inPeriod(day, period)) continue;
    const it = upsert(issue.key, 'finished', jiraBase(issue, day));
    it.date = day;
  }
  for (const issue of inp.given) {
    if (created(issue) > period.end) continue;
    upsert(issue.key, 'given', jiraBase(issue, dayIn(issue)));
  }
  for (const issue of inp.reported) {
    if (issue.reporter !== null && issue.reporter !== person) continue;
    if (!inPeriod(created(issue), period)) continue;
    upsert(issue.key, 'reported', jiraBase(issue, dayIn(issue)));
  }
  for (const issue of inp.touched) {
    if (created(issue) > period.end) continue;
    upsert(issue.key, 'touched', jiraBase(issue, issue.resolved ? clamp(issue.resolved, period) : clamp(created(issue), period)));
    const mine = (inp.commentDates[issue.key] ?? []).filter((d) => inPeriod(d, period)).sort();
    if (issue.assignee !== person && mine.length > 0) {
      const it = upsert(issue.key, 'helped', jiraBase(issue, mine[0]));
      // Help that is the only reason the item is here takes the day of the comment.
      if (!it.kinds.some((k) => k === 'finished' || k === 'given' || k === 'reported')) it.date = mine[0];
    }
  }
  let loggedHours = 0;
  for (const [key, w] of Object.entries(inp.worklogs)) {
    const it = items.get(key);
    if (it && w.count > 0) {
      if (!it.kinds.includes('logged')) it.kinds.push('logged');
      loggedHours += w.seconds / 3600;
    }
  }

  for (const pg of inp.pagesWritten) {
    if (!inPeriod(pg.date, period)) continue;
    upsert(pg.id, 'page-written', () => ({ id: pg.id, kinds: [], date: pg.date, title: pg.title, url: pg.url, source: 'confluence', size: 0, sizeKnown: false }));
  }
  for (const pg of inp.pagesImproved) {
    if (!inPeriod(pg.date, period)) continue;
    upsert(pg.id, 'page-improved', () => ({ id: pg.id, kinds: [], date: pg.date, title: pg.title, url: pg.url, source: 'confluence', size: 0, sizeKnown: false }));
  }

  const couldNotRead: Ledger['couldNotRead'] = [];
  const g = inp.graph;
  if (inp.graphOn === false) {
    // The Graph is not read in this app, so there is nothing to report as unread.
  } else if (!g || (g.reviews?.length ?? 0) + (g.goals?.length ?? 0) + (g.teams?.length ?? 0) === 0) {
    couldNotRead.push({ source: 'reviews, goals and teams', reason: 'the Teamwork Graph gave no answer', usual: true });
  } else {
    for (const name of (g as { failed?: string[] }).failed ?? []) couldNotRead.push({ source: name, reason: 'the Teamwork Graph gave no answer', usual: true });
    for (const name of (g as { capped?: string[] }).capped ?? []) couldNotRead.push({ source: name, reason: 'only the first ones were read' });
    for (const r of g.reviews ?? []) {
      if (!inPeriod(r.date.slice(0, 10), period)) continue;
      upsert(r.id, 'review', () => ({ id: r.id, kinds: [], date: r.date.slice(0, 10), title: r.title, source: 'graph', size: 0, sizeKnown: false }));
    }
    // A goal set before the period can still be the one this period's work fed. It is dated to the start of the period.
    for (const r of g.goals ?? []) {
      const day = r.date.slice(0, 10);
      if (day > period.end) continue;
      upsert(r.id, 'goal', () => ({ id: r.id, kinds: [], date: day < period.start ? period.start : day, title: r.title, source: 'graph', size: 0, sizeKnown: false }));
    }
    for (const t of g.teams ?? []) upsert(teamId(t), 'team', () => ({ id: teamId(t), kinds: [], date: period.start, title: t, source: 'graph', size: 0, sizeKnown: false }));
  }

  // Steps the person moved: status changes they made in the period, over every history that was read.
  let steps = 0;
  for (const hs of Object.values(inp.histories)) {
    for (const h of hs) {
      if (h.author !== person || !inPeriod(h.created.slice(0, 10), period)) continue;
      steps += h.items.filter((i) => i.field === 'status').length;
    }
  }

  // No finished item ever sat in an "in progress" step: size them by the days each was theirs, and say so.
  let held = false;
  if (inp.sizeMode !== 'points' && ![...items.values()].some((i) => i.kinds.includes('finished') && i.sizeKnown)) {
    for (const [key, c] of closedAt) {
      const it = items.get(key);
      const days = daysHeld(c.issue, inp.histories[c.issue.id], person, period, c.at);
      if (!it || days <= 0) continue;
      it.size = days;
      it.sizeKnown = true;
      held = true;
    }
    // An open item's days in progress and a closed item's days held are not one measure.
    if (held) for (const it of items.values()) if (it.source === 'jira' && !closedAt.has(it.id)) { it.size = 0; it.sizeKnown = false; }
  }

  const list = [...items.values()].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
  const counts: Counts = { ...countsFromItems(list), loggedHours: Math.round(loggedHours * 10) / 10, steps };
  const noHistory = list.filter((i) => i.noHistory).length;
  return { person, period, items: list, counts, couldNotRead, ...(noHistory > 0 ? { noHistory } : {}), ...(inp.sizeMode === 'points' ? { sizeMode: 'points' as const } : held ? { sizeMode: 'held' as const } : {}) };
}
