// The one queue check. The page, the Rovo actions and the MCP tools all call queueCheck, so they give the same counts.
// Jira reads go through the Reader, which index.ts makes from @forge/api as the person who asked.
import {
  split, headline, runRules, readVerdict, runSet, splitSet, setHeadline, repairSet, withinScope, dropOrder, makeCheck, runCheck, repairFor, possibleTickets, quickFix, deskRepair,
  type Split, type ReadStatus, type SavedCheck,
} from '@cg/engine-between-queues';
import { PUBLIC_SPRINTS, publicTickets, OWNER_EXAMPLE, PUBLIC_SOURCE, HADOOP_WEEK, HADOOP_NAME, XWIKI_RELEASE, XWIKI_NAME, PUBLIC_SETS, setTickets, type SetId } from '@cg/engine-between-queues/fixtures';

export interface Answer { status: number; json: any }
export interface Reader {
  /** POST /rest/api/3/search/jql */
  search(jql: string, nextPageToken: string | undefined, maxResults: number): Promise<Answer>;
  /** GET /rest/api/3/filter/{id} */
  filter(id: string): Promise<Answer>;
  /** GET /rest/servicedeskapi/servicedesk/{sd}/queue/{q} */
  queue(serviceDeskId: string, queueId: string): Promise<Answer>;
}

/** Where a queue rule comes from. A saved filter or a service desk queue is read again on every run. */
export type RuleSource =
  | { kind: 'typed'; jql: string }
  | { kind: 'filter'; id: string; name?: string }
  | { kind: 'queue'; serviceDeskId: string; queueId: string; name?: string };
/** A public scope is one public sprint (sprintId) or the public week of tickets (no sprintId: the opening example). */
export type Scope = { source: 'public'; sprintId?: number; set?: SetId } | { source: 'live'; jql: string; label?: string };
/** The public tickets a public scope with no sprint runs on: the real release unless the week of open tickets is named. */
export const setOf = (sc: { set?: SetId }) => PUBLIC_SETS[sc.set === 'hadoop' ? 'hadoop' : 'xwiki'];
export function setLabel(sc: { set?: SetId }, presentation = false) {
  const w = setOf(sc);
  if (w.id === 'hadoop') return presentation ? `Open tickets of a public project, made ${w.from} to ${w.to}` : `${HADOOP_NAME}: the ${w.tickets.length} open tickets made ${w.from} to ${w.to}`;
  return presentation ? `One release of a public project: its ${w.tickets.length} fixed tickets, as public on 11 Feb 2025` : `${XWIKI_NAME} ${XWIKI_RELEASE.release}: its ${w.tickets.length} fixed tickets, as public on 11 Feb 2025`;
}
export interface CheckInput { scope: Scope; first: RuleSource; second: RuleSource }

export const SCOPE_CAP = 5000;
const PAGE = 1000;

export interface CheckAnswer {
  scopeLabel: string;
  scopeJql: string | null;
  rules: { first: string; second: string; firstName: string; secondName: string };
  total: number;
  first: number;
  second: number;
  missing: string[];
  twice: string[];
  onlyFirst: string[];
  onlySecond: string[];
  headline: string;
  state: 'clean' | 'faulty' | 'partial' | 'unevaluated';
  line: string;
  /** the field values behind each ticket, only for the public sprint (on a site, open the ticket in Jira) */
  values?: Record<string, Record<string, string>>;
  split?: Split;
  /** why a count stopped: which part, and the saved filter or queue by its id only, never its rule words or Jira's own words */
  unread?: Unread;
}
export interface Unread { status: Exclude<ReadStatus, { complete: true }>['status']; part: 'scope' | 'first' | 'second'; filter?: string; queue?: string }

type Read = { keys: string[]; read: ReadStatus };
const statusOf = (code: number): Exclude<ReadStatus, { complete: true }>['status'] =>
  code === 400 ? 'unsupported' : code === 401 || code === 403 || code === 404 ? 'denied' : 'page-failed';
const jiraWords = (json: any) => String(json?.errorMessages?.join(' ') || (json?.errors && Object.values(json.errors).join(' ')) || '').slice(0, 240);

const NO_ANSWER = 'Jira did not answer this time.';
/** Every key a query returns, page by page, up to the cap. */
/** A screen call may run 25 seconds; the three reads of one check share this budget. */
export const TIME_BUDGET_MS = 18000;
export async function readKeys(r: Reader, jql: string, cap = SCOPE_CAP, pageSize = PAGE, until = Infinity, now: () => number = Date.now): Promise<Read> {
  const keys: string[] = [];
  let token: string | undefined;
  for (let page = 0; page < 1000; page++) {
    let a: Answer;
    try { a = await r.search(jql, token, Math.min(pageSize, cap - keys.length + 1)); } catch (e) {
      // Jira's own words stay in the log; the screen says what happened and what to do
      console.warn('search failed', String((e as Error).message ?? e).slice(0, 200));
      return { keys, read: { complete: false, status: 'page-failed', detail: NO_ANSWER } };
    }
    if (a.status !== 200) {
      const status = statusOf(a.status);
      if (status === 'page-failed') console.warn('search answered', a.status, jiraWords(a.json));
      return { keys, read: { complete: false, status, detail: status === 'page-failed' ? NO_ANSWER : jiraWords(a.json) || `Jira answered ${a.status}.` } };
    }
    const got = a.json?.issues ?? [];
    // a page of tickets with no keys would count as nothing: say so instead (seen when only ids were asked for)
    if (got.length && !got.some((i: any) => i?.key)) return { keys, read: { complete: false, status: 'page-failed', detail: 'Jira sent tickets without their keys.' } };
    for (const i of got) {
      if (keys.length >= cap) return { keys, read: { complete: false, status: 'capped', detail: `The first ${cap} were read.` } };
      if (i?.key) keys.push(String(i.key));
    }
    token = a.json?.nextPageToken;
    // Jira may answer with an empty page and the rest behind a token, so only a missing token ends the read
    if (!token) return { keys, read: { complete: true } };
    if (now() > until) return { keys, read: { complete: false, status: 'capped', detail: `Stopped after ${keys.length} tickets to stay inside the time a page may take.` } };
  }
  return { keys, read: { complete: false, status: 'capped' } };
}

/** The rule text of a source, as it is now. */
export async function resolveRule(r: Reader, s: RuleSource): Promise<{ ok: true; jql: string; name: string } | { ok: false; read: ReadStatus & { complete: false }; name: string }> {
  if (s.kind === 'typed') return { ok: true, jql: dropOrder(String(s.jql ?? '')), name: 'typed rule' };
  if (s.kind === 'filter') {
    const id = String(s.id).replace(/\D/g, '');
    const a = await r.filter(id);
    const name = a.json?.name ? `filter "${a.json.name}"` : `filter ${id}`;
    if (a.status === 404) return { ok: false, name, read: { complete: false, status: 'filter-deleted', detail: s.name ? `The saved filter "${s.name}" is gone, or you cannot see it.` : `Filter ${id} is gone, or you cannot see it.` } };
    if (a.status !== 200 || !a.json?.jql) return { ok: false, name, read: { complete: false, status: statusOf(a.status), detail: jiraWords(a.json) || `Jira answered ${a.status} for filter ${id}.` } };
    return { ok: true, jql: dropOrder(String(a.json.jql)), name };
  }
  const a = await r.queue(String(s.serviceDeskId).replace(/\D/g, ''), String(s.queueId).replace(/\D/g, ''));
  const name = a.json?.name ? `queue "${a.json.name}"` : `queue ${s.queueId}`;
  if (a.status === 404) return { ok: false, name, read: { complete: false, status: 'filter-deleted', detail: `Queue ${s.queueId} is gone, or you cannot see it.` } };
  if (a.status !== 200 || !a.json?.jql) return { ok: false, name, read: { complete: false, status: statusOf(a.status), detail: jiraWords(a.json) || `Jira answered ${a.status} for queue ${s.queueId}.` } };
  return { ok: true, jql: dropOrder(String(a.json.jql)), name };
}

const sprintOf = (id: number) => PUBLIC_SPRINTS.find((s) => s.sprintId === id);
export const publicLabel = (id: number, presentation = false) => {
  const s = sprintOf(id);
  return presentation ? `A public sprint from ${s?.start ?? ''}, ${s?.tickets.length ?? 0} tickets` : `Public sprint ${id} of ${PUBLIC_SOURCE.project}, started ${s?.start ?? ''}`;
};

function answerOf(scopeLabel: string, scopeJql: string | null, rules: CheckAnswer['rules'], s: Split, read: ReadStatus): CheckAnswer {
  const v = readVerdict(s, read);
  if (v.state === 'partial') {
    // the keys of a partial read prove nothing, so none are shown, and nothing can be saved from it
    return { scopeLabel, scopeJql, rules, total: s.total, first: 0, second: 0, missing: [], twice: [], onlyFirst: [], onlySecond: [], headline: 'Not counted to the end.', state: 'partial', line: v.line };
  }
  return {
    scopeLabel, scopeJql, rules, total: s.total, first: s.first, second: s.second,
    missing: s.neither, twice: s.both, onlyFirst: s.onlyFirst, onlySecond: s.onlySecond,
    headline: headline(s), state: v.state, line: v.line, split: s,
  };
}
const unevaluated = (scopeLabel: string, scopeJql: string | null, rules: CheckAnswer['rules'], line: string): CheckAnswer => ({
  scopeLabel, scopeJql, rules, total: 0, first: 0, second: 0, missing: [], twice: [], onlyFirst: [], onlySecond: [],
  headline: 'Not counted.', state: 'unevaluated', line,
});

/** The check itself. Same input, same answer, wherever it is asked from. */
export async function queueCheck(r: Reader | null, input: CheckInput, opts: { presentation?: boolean; pageSize?: number; now?: () => number } = {}): Promise<CheckAnswer> {
  if (input.scope.source === 'public' && !input.scope.sprintId) {
    const w = setOf(input.scope);
    const label = setLabel(input.scope, opts.presentation);
    const first = input.first.kind === 'typed' ? dropOrder(input.first.jql) : '';
    const second = input.second.kind === 'typed' ? dropOrder(input.second.jql) : '';
    const rules = { first, second, firstName: 'typed rule', secondName: 'typed rule' };
    if (!first || !second) return unevaluated(label, null, rules, 'On the public tickets, both rules are typed. Saved filters and queues are read on your own site.');
    const run = runRules(setTickets(w), first, second, { viewer: 'you' });
    if (!run.ok) return unevaluated(label, null, rules, `${run.reason} The public tickets hold the component and the work type only.`);
    const a = answerOf(label, null, rules, run.split, { complete: true });
    a.values = Object.fromEntries(w.tickets.map((t) => [t.key, { Component: t.components.length ? t.components.join(', ') : 'none', 'Work type': t.type }]));
    return a;
  }
  if (input.scope.source === 'public') {
    const id = Number(input.scope.sprintId) || OWNER_EXAMPLE.sprintId;
    const label = publicLabel(id, opts.presentation);
    if (!sprintOf(id)) return unevaluated(label, null, { first: '', second: '', firstName: '', secondName: '' }, `There is no public sprint ${id}. The sprints: ${PUBLIC_SPRINTS.map((s) => s.sprintId).join(', ')}.`);
    const first = input.first.kind === 'typed' ? dropOrder(input.first.jql) : '';
    const second = input.second.kind === 'typed' ? dropOrder(input.second.jql) : '';
    const rules = { first, second, firstName: 'typed rule', secondName: 'typed rule' };
    if (!first || !second) return unevaluated(label, null, rules, 'On the public sprint, both rules are typed. Saved filters and queues are read on your own site.');
    // the public record does not say who owned a ticket, so "me" owns none of them
    const run = runRules(publicTickets(id), first, second, { viewer: 'you' });
    if (!run.ok) return unevaluated(label, null, rules, `${run.reason} The public sprint holds owner and story points only.`);
    const a = answerOf(label, null, rules, run.split, { complete: true });
    a.values = Object.fromEntries(sprintOf(id)!.tickets.map((t) => [t.key, { Owner: t.assigned ? 'yes' : 'nobody', 'Story points': t.points === null ? 'none' : String(t.points) }]));
    return a;
  }
  if (!r) throw new Error('No Jira reader.');
  const scopeJql = dropOrder(String(input.scope.jql ?? '')).slice(0, 2000);
  const label = input.scope.label || scopeJql;
  const blank = { first: '', second: '', firstName: '', secondName: '' };
  if (!scopeJql) return unevaluated(label, null, blank, 'Choose a scope first, for example a project or a sprint.');
  const [ra, rb] = [await resolveRule(r, input.first), await resolveRule(r, input.second)];
  const rules = { first: ra.ok ? ra.jql : '', second: rb.ok ? rb.jql : '', firstName: ra.name, secondName: rb.name };
  const now = opts.now ?? Date.now;
  const until = now() + TIME_BUDGET_MS;
  const page = opts.pageSize ?? PAGE;
  const scope = await readKeys(r, scopeJql, SCOPE_CAP, page, until, now);
  for (const [bad, part, src] of [[ra, 'first', input.first], [rb, 'second', input.second]] as const) {
    if (!bad.ok) return { ...answerOf(label, scopeJql, rules, split(scope.keys, [], []), bad.read), unread: { status: bad.read.status, part, ...idOf(src) } };
  }
  if (!scope.read.complete) return { ...answerOf(label, scopeJql, rules, split(scope.keys, [], []), scope.read), unread: { status: scope.read.status, part: 'scope' } };
  const fa = await readKeys(r, withinScope(scopeJql, rules.first), SCOPE_CAP, page, until, now);
  const fb = await readKeys(r, withinScope(scopeJql, rules.second), SCOPE_CAP, page, until, now);
  const read: ReadStatus = !fa.read.complete ? fa.read : !fb.read.complete ? fb.read : { complete: true };
  const a = answerOf(label, scopeJql, rules, split(scope.keys, fa.keys, fb.keys), read);
  return read.complete ? a : { ...a, unread: { status: read.status, part: !fa.read.complete ? 'first' : 'second' } };
}

/** A saved filter or queue by its id only. */
const idOf = (s: RuleSource): { filter?: string; queue?: string } =>
  s.kind === 'filter' ? { filter: String(s.id).replace(/\D/g, '') } : s.kind === 'queue' ? { queue: String(s.queueId).replace(/\D/g, '') } : {};

/** What a Rovo action or MCP tool returns: the same counts as the screen, and the keys. */
export function answerFields(a: CheckAnswer) {
  return {
    line: a.line, state: a.state, scope: a.scopeLabel, tickets: a.total, firstQueue: a.first, secondQueue: a.second,
    missing: a.missing.length, countedTwice: a.twice.length, missingKeys: a.missing.slice(0, 50), countedTwiceKeys: a.twice.slice(0, 50),
    firstRule: a.rules.first, secondRule: a.rules.second,
  };
}

// ---------- saved checks: one list per person, never shared ----------
/**
 * A saved check's result line. Round 44: one ticket takes the singular ("1 of 4 remembered tickets is", "The 1
 * remembered ticket reaches"); two or more keep the words every picture and guide quotes.
 */
export function savedCheckLine(pass: boolean, failed: number, cases: number, named: string): string {
  if (pass) return cases === 1 ? 'Passed. The 1 remembered ticket reaches one queue.' : `Passed. All ${cases} remembered tickets reach one queue each.`;
  return `Failed. ${failed} of ${cases} remembered ${cases === 1 ? 'ticket' : 'tickets'} ${failed === 1 ? 'is' : 'are'} in the wrong place: ${named}.`;
}
export interface SavedRecord {
  id: string;
  name: string;
  scope: Scope;
  first: RuleSource;
  second: RuleSource;
  /** the rules when the check was saved, so "Put the old rule back" can restore them */
  original: { first: RuleSource; second: RuleSource };
  keep: 'first' | 'second';
  /** each saved filter's rule as last seen, for runs with nobody signed in (see withKnown) */
  known?: Known;
  cases: SavedCheck['cases'];
  createdAt: string;
  lastRun?: { at: string; pass: boolean; line: string; failing?: { key: string; expect: 'first' | 'second'; got: string }[] };
  /** the daily watch, run by the app: pass or fail, the remembered tickets that failed (keys the person already saved
   *  in the check, never another ticket), the rules it read, and what changed since the last daily pass */
  watch?: Watch;
}
/** A saved filter's rule as last seen: read by the person on their own run, or carried by Jira's filter edit event. */
export type Known = Record<string, { jql: string; name?: string; at: string; gone?: true }>;
/** The rules of a check's saved filters, from an answer read as the person. */
export function knownFrom(rec: Pick<SavedRecord, 'first' | 'second' | 'known'>, rules: { first: string; second: string } | undefined, at = new Date()): Known {
  const out: Known = { ...(rec.known ?? {}) };
  if (!rules) return out;
  for (const side of ['first', 'second'] as const) {
    const s = rec[side];
    if (s.kind === 'filter' && rules[side]) out[s.id] = { jql: rules[side], ...(s.name ? { name: s.name } : {}), at: at.toISOString() };
  }
  return out;
}
/**
 * The reader for a run with nobody signed in. A new saved filter in Jira is private, so the app's own read of it
 * answers 404. A rule the filter edit event just carried is used as it is; else the app reads the filter, and when Jira
 * will not show it to the app, the rule the person last read stands in. Tickets are still searched in Jira.
 */
export function withKnown(r: Reader, known: Known = {}, fresh: Known = {}): Reader {
  return {
    ...r,
    filter: async (id) => {
      if (known[id]?.gone || fresh[id]?.gone) return r.filter(id);
      if (fresh[id]) return { status: 200, json: { id, name: fresh[id]!.name, jql: fresh[id]!.jql } };
      const a = await r.filter(id);
      if (a.status !== 200 && known[id]) return { status: 200, json: { id, name: known[id]!.name, jql: known[id]!.jql } };
      return a;
    },
  };
}
export interface Watch {
  at: string; pass: boolean | null; failed: number; line: string;
  failing?: { key: string; expect: 'first' | 'second'; got: string }[];
  rules?: { first: string; second: string };
  lastPassed?: { at: string; rules: { first: string; second: string } };
  change?: { side: 'first' | 'second'; from: string; to: string; passedAt: string };
  /** set when the run came from a filter edit, not the daily clock: which filter, who edited it, and the kinds of
   *  ticket not made yet that the edited pair would put in neither queue or in both. Storage keeps only the editor's
   *  account id (byAccount; '' for an editor known only from an older record). The name (by) is read from Jira as the
   *  app on the way to a screen and is never stored. */
  guard?: { filterId: string; filterName: string; byAccount?: string | null; by?: string | null; future: string[]; deleted?: true };
  /** tickets not in the saved check (made or changed since) that now fall between the queues, only ones the owner may see */
  newGaps?: { key: string; got: 'neither' | 'both' }[];
  /** set when there were such tickets but Jira would not say whether the owner may see them: none is named */
  newUnchecked?: true;
  /** set when the run did not happen: the site's monthly fair use was used up */
  notRun?: true;
  /** set on the way to a screen when its rule words are left out: the person cannot be shown to read them now */
  rulesHidden?: true;
  /** set on a run of the daily watch; a run stored before the watch became daily has none */
  daily?: true;
}
/** The tickets of a run that fall between the queues and are not in the saved check, at most 50. */
export function newCandidates(r: Awaited<ReturnType<typeof runRecord>> | null, rec: Pick<SavedRecord, 'cases'>): { key: string; got: 'neither' | 'both' }[] {
  if (!r || isUnreadLine(r.line)) return [];
  const remembered = new Set(rec.cases.map((c) => c.key));
  return [...r.answer.missing.map((key) => ({ key, got: 'neither' as const })), ...r.answer.twice.map((key) => ({ key, got: 'both' as const }))]
    .filter((t) => !remembered.has(t.key)).slice(0, 50);
}
/**
 * Adds the new tickets to a watch. The run reads as the app, which sees every ticket, so a ticket is named only when
 * Jira says the owner may browse it (visible); with no answer from Jira (null), none is named.
 */
export function withNew(w: Watch, cands: { key: string; got: 'neither' | 'both' }[], visible: Set<string> | null): Watch {
  if (!cands.length || w.pass === null) return w;
  if (!visible) return { ...w, newUnchecked: true, line: `${w.line} Tickets not in this check may be in the wrong place too. Run it again to see them as you.` };
  const shown = cands.filter((t) => visible.has(t.key)).slice(0, 12);
  if (!shown.length) return w;
  const neither = shown.filter((t) => t.got === 'neither').map((t) => t.key);
  const both = shown.filter((t) => t.got === 'both').map((t) => t.key);
  const parts = [neither.length ? `in neither queue: ${neither.join(', ')}` : '', both.length ? `in both queues: ${both.join(', ')}` : ''].filter(Boolean).join('; ');
  const lead = w.pass ? `Failed. The ${w.line.match(/All (\d+)/)?.[1] ?? ''} remembered tickets reach one queue each, but` : `${w.line} Also,`;
  return { ...w, pass: false, newGaps: shown, line: `${lead} ${shown.length} ${shown.length === 1 ? 'ticket' : 'tickets'} not in this check ${shown.length === 1 ? 'is' : 'are'} ${parts}.`.replace(/ {2,}/g, ' ') };
}
/** Every kind of ticket not made yet, without the kinds outside the scope: those belong to neither queue by design. */
export function possibleInScope(first: string, second: string, scope = ''): ReturnType<typeof possibleTickets> {
  const p = possibleTickets(first, second);
  if (!p.ok) return p;
  // a ticket outside the scope (another project, when the scope names one) belongs to neither queue by design
  const outside = (r: { assumptions: Record<string, string> }) => Object.entries(r.assumptions).some(([f, v]) => v === 'another value' && new RegExp(`\\b${f.replace(/[^\w ]/g, '')}\\b`, 'i').test(scope));
  return { ...p, rows: p.rows.filter((r) => !outside(r)) };
}
/** The kinds of ticket not made yet that a pair puts in neither queue or in both, in plain words, at most 4. */
export function futureGaps(first: string, second: string, scope = ''): string[] {
  const p = possibleInScope(first, second, scope);
  if (!p.ok) return [];
  return p.rows.filter((r) => r.group === 'neither' || r.group === 'both').sort((a, b) => (a.group === b.group ? 0 : a.group === 'neither' ? -1 : 1)).slice(0, 4)
    .map((r) => `${r.label.replace(/^A possible ticket: /, '')}: ${r.group === 'neither' ? 'in neither queue' : 'in both queues'}`);
}
export const CHECK_CAP = 20;

export function newRecord(input: CheckInput & { name: string; keep: 'first' | 'second' }, a: CheckAnswer, now: Date, id: string): SavedRecord {
  if (!a.split || a.state === 'unevaluated' || a.state === 'partial') throw new Error('Only a complete count can be saved as a check.');
  if (!a.missing.length && !a.twice.length) throw new Error('Nothing went wrong in this count, so there is no ticket to remember. Save a check from a count that finds a problem.');
  const c = makeCheck({ name: input.name, scope: '', first: a.rules.first, second: a.rules.second, keep: input.keep }, a.split);
  return {
    id, name: String(input.name || 'Queue check').slice(0, 80), scope: input.scope, first: input.first, second: input.second,
    original: { first: input.first, second: input.second }, keep: input.keep, cases: c.cases, createdAt: now.toISOString(),
  };
}

/** The words for a run that could not read every ticket, the same on the Check page, a saved check, the daily watch and Rovo. */
export const UNREAD = 'Not counted to the end';
/** The words for a daily or filter edit run that did not happen, because the site's monthly fair use was used up. */
export const NOT_RUN = "Not run: this site's monthly fair use is used up. It runs again next month.";
/** A saved check's watch for a run that did not happen. It keeps the last pass, so the next real run still shows what changed. */
export const notRunWatch = (prev: Watch | undefined, at: string): Watch => ({ at, pass: null, failed: 0, line: NOT_RUN, notRun: true, daily: true, ...(prev?.lastPassed ? { lastPassed: prev.lastPassed } : {}) });
/** A saved service desk's last run, for a daily run that did not happen. */
export const notRunDesk = (at: string): DeskRun => ({ at, how: 'daily', pass: null, line: NOT_RUN, none: [], hidden: 0, changed: [], future: [], notRun: true });
/** True for a run's line that read not every ticket. A run stored before round 39 says "Not run to the end". */
export const isUnreadLine = (line: string) => line.startsWith(UNREAD) || line.startsWith('Not run to the end');

export async function runRecord(r: Reader | null, rec: SavedRecord, opts: { presentation?: boolean } = {}) {
  const a = await queueCheck(r, { scope: rec.scope, first: rec.first, second: rec.second }, opts);
  if (!a.split || a.state === 'unevaluated' || a.state === 'partial') {
    return { answer: a, pass: false, line: `${UNREAD}. ${a.line}`, failing: [] as ReturnType<typeof runCheck>['failing'] };
  }
  const run = runCheck({ name: rec.name, scope: '', first: a.rules.first, second: a.rules.second, keep: rec.keep, cases: rec.cases }, a.split);
  return { answer: a, pass: run.pass, line: run.line, failing: run.failing };
}

/**
 * The watch line for a run that could not read a check. The reason names the part, and a saved filter or queue by its
 * id only: the run reads as the app, so neither a rule's words nor Jira's own words (which may quote the rule) are kept.
 */
export function unreadWatchLine(u: Unread | undefined): string {
  if (!u) return 'The daily run could not read this check to the end. Run it yourself.';
  const what = u.filter ? `saved filter ${u.filter}` : u.queue ? `queue ${u.queue}` : u.part === 'scope' ? 'the scope' : `the ${u.part} rule`;
  const why = {
    'filter-deleted': `${what} is gone, or the app cannot see it`,
    denied: `Jira did not let the app read ${what}`,
    unsupported: `Jira did not accept the search of ${what}`,
    'page-failed': `Jira did not answer for ${what}`,
    capped: `the read stopped before every ticket of ${what} was read`,
  }[u.status];
  return `The daily run could not read this check to the end: ${why}. Run it yourself.`;
}

/** What the daily watch keeps for one check. Ticket keys only from the check's own remembered tickets. */
export function watchOf(r: Awaited<ReturnType<typeof runRecord>> | null, rec: Pick<SavedRecord, 'cases' | 'watch'>, at = new Date()): Watch {
  const cases = rec.cases.length;
  const unread = !r || isUnreadLine(r.line);
  const remembered = new Set(rec.cases.map((c) => c.key));
  const failing = unread ? [] : r!.failing.filter((f) => remembered.has(f.key)).slice(0, 50);
  const rules = unread ? undefined : { first: r!.answer.rules.first, second: r!.answer.rules.second };
  const prev = rec.watch;
  const lastPassed = !unread && r!.pass ? { at: at.toISOString(), rules: rules! } : prev?.lastPassed;
  let change: Watch['change'];
  if (!unread && !r!.pass && lastPassed && rules) {
    const side = lastPassed.rules.second !== rules.second ? 'second' : lastPassed.rules.first !== rules.first ? 'first' : null;
    if (side) change = { side, from: lastPassed.rules[side], to: rules[side], passedAt: lastPassed.at };
  }
  const keys = failing.map((f) => f.key);
  const named = keys.slice(0, 12).join(', ') + (keys.length > 12 ? `, and ${keys.length - 12} more` : '');
  return {
    at: at.toISOString(),
    pass: unread ? null : r!.pass,
    failed: failing.length,
    line: unread ? unreadWatchLine(r?.answer?.unread) : savedCheckLine(r!.pass, failing.length, cases, named),
    failing, rules, lastPassed, ...(change ? { change } : {}),
  };
}

export function repairPreview(a: CheckAnswer, keep: 'first' | 'second') {
  const fix = repairFor(a.rules.first, a.rules.second, keep, a.scopeJql ?? undefined);
  if (!fix.ok) return fix;
  return { ...fix, possible: possibleInScope(fix.first, fix.second, a.scopeJql ?? '') };
}
/** The first screen's comparison: the usual forum fix beside the app's repair, on a rule with two parts. No Jira call. */
/**
 * A rule with two parts, on the real public week: the common team takes common work and every bug, the other queue
 * takes the rest. Run three ways on the same tickets: as written, with the usual forum fix ("add OR field is EMPTY"
 * at the end) and with the app's repair. No Jira call.
 */
export const TWO_PART = { first: 'component = common OR issuetype = Bug', second: 'component != common AND issuetype != Bug' };
export function quickCompare() {
  const quick = quickFix(TWO_PART.first, TWO_PART.second, 'second');
  const fix = repairFor(TWO_PART.first, TWO_PART.second, 'first');
  if (!quick || !fix.ok) throw new Error('The comparison could not be worked out.');
  const tickets = setTickets(HADOOP_WEEK);
  const run = (second: string) => {
    const r = runRules(tickets, TWO_PART.first, second);
    if (!r.ok) throw new Error(r.reason);
    return { line: headline(r.split), missing: r.split.neither, both: r.split.both };
  };
  return { ...TWO_PART, asWritten: run(TWO_PART.second), quick: { rule: quick.rule, ...run(quick.rule) }, repair: { rule: fix.second, ...run(fix.second) }, listed: listedCase(tickets) };
}
/**
 * The second trap, with no empty value in it: queue two lists the other components by name. A ticket with two
 * components lands in both queues, and a component made later lands in neither. The real week shows the first; the
 * kinds of ticket not made yet show both. No Jira call.
 */
export const LISTED = { first: 'component = common', second: 'component in (build, "fs/s3", security, test, util)' };
function listedCase(tickets: ReturnType<typeof setTickets>) {
  const run = (second: string) => {
    const r = runRules(tickets, LISTED.first, second);
    if (!r.ok) throw new Error(r.reason);
    return { line: headline(r.split), missing: r.split.neither, both: r.split.both };
  };
  const fix = repairFor(LISTED.first, LISTED.second, 'first');
  const p = possibleTickets(LISTED.first, LISTED.second);
  if (!fix.ok || !p.ok) throw new Error('The second case could not be worked out.');
  const words = (g: string) => p.rows.filter((r) => r.group === g).map((r) => r.label.replace(/^A possible ticket: /, ''));
  return { ...LISTED, asWritten: run(LISTED.second), future: { both: words('both'), neither: words('neither') }, repair: { rule: fix.second, ...run(fix.second) } };
}
export { possibleTickets };


/**
 * A queue set: 3 to 6 queues that must cover one scope, such as three teams on one project. Each ticket should reach
 * exactly one. Read in Jira as the person, like the two-queue check; the public week runs in the app. It names the
 * tickets in no queue and the tickets in more than one, with the queues. The repair still works two queues at a time.
 */
export interface SetInput { scope: Scope; queues: RuleSource[] }
export interface SetAnswer { label: string; complete: boolean; line: string; state: 'clean' | 'faulty' | 'partial' | 'unevaluated'; queues: { name: string; jql: string; count: number }[]; missing: string[]; several: { key: string; queues: string[] }[] }
export async function setCheck(r: Reader | null, input: SetInput, opts: { presentation?: boolean; pageSize?: number; now?: () => number } = {}): Promise<SetAnswer> {
  const qs = Array.isArray(input.queues) ? input.queues : [];
  const sc = input.scope;
  const label = sc.source === 'public' ? setLabel(sc, opts.presentation) : sc.label || sc.jql;
  const stop = (line: string, queues: SetAnswer['queues'] = []): SetAnswer => ({ label, complete: false, line, state: 'unevaluated', queues, missing: [], several: [] });
  if (qs.length < 3 || qs.length > 6) return stop('A queue set needs 3 to 6 queues. For two queues, use the check above.');
  const done = (sp: ReturnType<typeof splitSet>, queues: SetAnswer['queues']): SetAnswer => ({
    label, complete: true, line: setHeadline(sp), state: sp.neither.length || sp.several.length ? 'faulty' : 'clean',
    queues: queues.map((q, i) => ({ ...q, count: sp.counts[i]! })), missing: sp.neither,
    several: sp.several.map((x) => ({ key: x.key, queues: x.queues.map((i) => queues[i]!.name) })),
  });
  if (sc.source === 'public') {
    if (sc.sprintId) return stop('A queue set runs on the public tickets or on your own projects.');
    const rules = qs.map((q) => (q.kind === 'typed' ? dropOrder(q.jql) : ''));
    if (rules.some((x) => !x)) return stop('On the public tickets, every rule is typed. Saved filters and queues are read on your own site.');
    const run = runSet(setTickets(setOf(sc)), rules, { viewer: 'you' });
    const queues = rules.map((jql, i) => ({ name: `Queue ${i + 1}`, jql, count: 0 }));
    if (!run.ok) return stop(`${run.reason} The public tickets hold the component and the work type only.`, queues);
    return done(run.split, queues);
  }
  if (!r) throw new Error('No Jira reader.');
  const scopeJql = dropOrder(String(sc.jql ?? '')).slice(0, 2000);
  if (!scopeJql) return stop('Choose a scope first, for example a project.');
  const resolved = [];
  for (const q of qs) resolved.push(await resolveRule(r, q));
  const queues = resolved.map((x, i) => ({ name: x.ok && x.name !== 'typed rule' ? x.name : `Queue ${i + 1}`, jql: x.ok ? x.jql : '', count: 0 }));
  const now = opts.now ?? Date.now;
  const until = now() + TIME_BUDGET_MS;
  const page = opts.pageSize ?? PAGE;
  const partial = (read: ReadStatus): SetAnswer => ({ ...stop(readVerdict(split([], [], []), read).line, queues), state: 'partial' });
  for (const x of resolved) if (!x.ok) return partial(x.read);
  const scope = await readKeys(r, scopeJql, SCOPE_CAP, page, until, now);
  if (!scope.read.complete) return partial(scope.read);
  const lists: string[][] = [];
  for (const q of queues) {
    const got = await readKeys(r, withinScope(scopeJql, q.jql), SCOPE_CAP, page, until, now);
    if (!got.read.complete) return partial(got.read);
    lists.push(got.keys);
  }
  return done(splitSet(scope.keys, lists), queues);
}
/**
 * The queue set's repair, tested first: the set is checked as it is, the "everything else" queue is rewritten
 * (repairSet), and the set is checked again with that one queue changed, on the same tickets. Nothing in Jira changes.
 */
export async function setRepair(r: Reader | null, input: SetInput, opts: { presentation?: boolean; pageSize?: number; now?: () => number } = {}) {
  const before = await setCheck(r, input, opts);
  if (!before.complete) return { before, fix: { ok: false as const, reason: before.line } };
  const scopeJql = input.scope.source === 'live' ? dropOrder(String(input.scope.jql ?? '')) : undefined;
  const fix = repairSet(before.queues.map((q) => q.jql), scopeJql);
  if (!fix.ok) return { before, fix };
  const queues = input.queues.map((q, i) => (i === fix.changed ? { kind: 'typed' as const, jql: fix.rule } : q));
  const after = await setCheck(r, { scope: input.scope, queues }, opts);
  return { before, fix, after, name: before.queues[fix.changed]!.name };
}

// ---------- a service desk: the open requests that no team queue shows ----------

export interface Coverage {
  desk: string; scope: string; complete: boolean; line: string; open: number;
  queues: { name: string; count: number }[]; skipped: { name: string; why: string }[]; none: string[];
  repair?: DeskFix;
}
/** The desk's repair: one new queue, tested in Jira on the same open requests. "took" are the requests it takes. */
export type DeskFix =
  | { ok: true; rule: string; full: string; queue: string; before: string[]; took: string[]; after: { open: number; none: number; both: number }; line: string }
  | { ok: false; reason: string };
/** At most this many team queues are read in one run. */
export const DESK_QUEUES_CAP = 12;
const norm = (j: string) => dropOrder(j).replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Coverage, not a split: an open request may sit in two team queues, but it should sit in at least one. The catch all
 * queue (its rule is the whole scope) and personal queues (currentUser()) are skipped, since they show a request to
 * nobody in particular. Every list is read by Jira's own search, so any field or function Jira knows works here.
 */
export async function deskCoverage(r: Reader, desk: { projectKey: string; name: string }, raw: { name: string; jql: string }[], opts: { pageSize?: number; now?: () => number } = {}): Promise<Coverage> {
  const scope = `project = ${desk.projectKey} AND resolution = Unresolved`;
  const skipped: Coverage['skipped'] = [];
  const team: { name: string; jql: string }[] = [];
  for (const q of raw) {
    const j = dropOrder(String(q.jql ?? ''));
    if (!j || norm(j) === norm(scope)) skipped.push({ name: q.name, why: 'shows every open request' });
    else if (/currentUser\(\)/i.test(j)) skipped.push({ name: q.name, why: 'shows each person their own' });
    else team.push({ name: q.name, jql: j });
  }
  const base = { desk: desk.name, scope, skipped, queues: team.slice(0, DESK_QUEUES_CAP).map((q) => ({ name: q.name, count: 0 })), none: [] as string[], open: 0 };
  const now = opts.now ?? Date.now;
  const until = now() + TIME_BUDGET_MS;
  const page = opts.pageSize ?? PAGE;
  const stopped = (read: ReadStatus): Coverage => ({ ...base, complete: false, line: `Not counted to the end. ${readVerdict(split([], [], []), read).line}` });
  if (!team.length) return { ...base, complete: true, line: 'This service desk has no team queue to check: only the catch all and personal queues.' };
  if (team.length > DESK_QUEUES_CAP) return { ...base, complete: false, line: `This service desk has ${team.length} team queues. One run reads at most ${DESK_QUEUES_CAP}.` };
  const all = await readKeys(r, scope, SCOPE_CAP, page, until, now);
  if (!all.read.complete) return stopped(all.read);
  const seen = new Set<string>();
  const queues: Coverage['queues'] = [];
  for (const q of team) {
    const got = await readKeys(r, withinScope(scope, q.jql), SCOPE_CAP, page, until, now);
    if (!got.read.complete) return stopped(got.read);
    got.keys.forEach((k) => seen.add(k));
    queues.push({ name: q.name, count: got.keys.length });
  }
  const none = all.keys.filter((k) => !seen.has(k));
  let repair: DeskFix | undefined;
  const fix = deskRepair(team.map((q) => q.jql), scope);
  if (!fix.ok) repair = fix;
  else {
    // the new queue, read by Jira's own search on the same open requests before anyone adds it
    const got = await readKeys(r, withinScope(scope, fix.rule), SCOPE_CAP, page, until, now);
    if (!got.read.complete) repair = { ok: false, reason: `The new queue was not tested to the end. ${readVerdict(split([], [], []), got.read).line}` };
    else {
      const took = new Set(got.keys);
      const after = { open: all.keys.length, none: all.keys.filter((k) => !seen.has(k) && !took.has(k)).length, both: got.keys.filter((k) => seen.has(k)).length };
      repair = { ok: true, rule: fix.rule, full: fix.full, queue: fix.queue, before: fix.before, took: got.keys, after,
        line: `With the new queue: ${after.open} open ${after.open === 1 ? 'request' : 'requests'}. ${after.none} ${after.none === 1 ? 'is' : 'are'} in no queue. ${after.both} ${after.both === 1 ? 'is' : 'are'} in two queues.` };
    }
  }
  return { ...base, queues, none, repair, open: all.keys.length, complete: true, line: `${all.keys.length} open ${all.keys.length === 1 ? 'request' : 'requests'}. ${none.length} ${none.length === 1 ? 'reaches' : 'reach'} no team queue.` };
}

// ---------- a service desk saved as a check ----------
export interface DeskQueue { name: string; jql: string }
export interface DeskRun {
  /** 'hourly' is the word stored by runs before the watch became daily, read as 'daily' */
  at: string; how: 'saved' | 'run' | 'daily' | 'hourly'; pass: boolean | null; line: string; none: string[]; hidden: number; notRun?: true;
  /** each queue whose rule is not what it was when the check last passed (or was saved): null means added or gone */
  changed: { name: string; then: string | null; now: string | null }[];
  /** kinds of request not made yet that no team queue takes, in words */
  future: string[];
  /** when the pass that changed is measured against happened; absent means against the rules as saved */
  since?: string;
}
export interface DeskRecord { id: string; serviceDeskId: string; desk: string; savedAt: string; queues: DeskQueue[]; last?: DeskRun; passedAt?: string; rulesHidden?: true }
export const DESK_CAP = 10;
const flat = (j: string) => j.replace(/\s+/g, ' ').trim();
/** The record after one run: the result in words, the queues edited since the last pass, and the kinds not made yet. */
export function deskRun(rec: DeskRecord, c: Coverage, now: DeskQueue[], at: Date, how: DeskRun['how'], visible: Set<string> | null = null): DeskRecord {
  const then = new Map(rec.queues.map((q) => [q.name, flat(q.jql)]));
  const cur = new Map(now.map((q) => [q.name, flat(q.jql)]));
  const changed: DeskRun['changed'] = [];
  for (const [name, j] of cur) if (then.get(name) !== j) changed.push({ name, then: then.get(name) ?? null, now: j });
  for (const [name, j] of then) if (!cur.has(name)) changed.push({ name, then: j, now: null });
  // A saved or hand run reads Jira as the person, so every key it found is theirs to see. The daily run reads as the app:
  // it names only the keys Jira's permission check clears for the owner, and with no answer from Jira it names none.
  const clear = how === 'daily' ? (visible ?? new Set<string>()) : visible;
  const shown = clear ? c.none.filter((k) => clear.has(k)) : c.none;
  const pass = c.complete ? c.none.length === 0 : null;
  const n = c.none.length;
  const line = pass === null ? c.line
    : pass ? 'Passed. Every open request reaches a queue.'
    : `Failed. ${n} open ${n === 1 ? 'request reaches' : 'requests reach'} no team queue${shown.length ? `: ${shown.slice(0, 20).join(', ')}${shown.length > 20 ? ` and ${shown.length - 20} more` : ''}` : ''}.`;
  const last: DeskRun = { at: at.toISOString(), how, pass, line, none: shown.slice(0, 50), hidden: n - shown.length, changed, future: c.repair?.ok ? c.repair.before : [], ...(rec.passedAt ? { since: rec.passedAt } : {}) };
  // a pass is the new baseline, so the next edit shows against the rules that last worked
  return { ...rec, queues: pass ? now.map((q) => ({ ...q })) : rec.queues, last, ...(pass ? { passedAt: at.toISOString() } : rec.passedAt ? { passedAt: rec.passedAt } : {}) };
}
