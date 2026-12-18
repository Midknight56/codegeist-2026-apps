import * as ResolverModule from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import {
  queueCheck, answerFields, notRunWatch, notRunDesk, newRecord, runRecord, repairPreview, possibleTickets, possibleInScope, readKeys, watchOf, futureGaps, newCandidates, withNew, quickCompare, setCheck, setRepair, knownFrom, withKnown, CHECK_CAP,
  type Reader, type CheckInput, type SavedRecord, type RuleSource, type CheckAnswer,
  deskCoverage, deskRun, DESK_CAP, type DeskRecord, type DeskQueue,
} from './core';
import * as Sample from './sample';
import { createMeter, gbSeconds, toolResult } from '@cg/kit';
import { EXAMPLE, OWNER_EXAMPLE } from '@cg/engine-between-queues/fixtures';
import { filterPairs, quickFix, suggestKeep } from '@cg/engine-between-queues';

const RM: any = ResolverModule;
const ResolverClass: new () => { define(name: string, fn: (req: any) => unknown): void; getDefinitions(): unknown } =
  typeof RM === 'function' ? RM : typeof RM.default === 'function' ? RM.default : RM.default?.default ?? RM.Resolver;
const resolver = new ResolverClass();

/** Who a call runs as. Every screen call and every action runs as the person. Only the self test passes 'app', and it passes it down. */
type Who = 'user' | 'app';
interface Req { payload?: any; context?: any }
type Handler = (req: Req, who: Who, ns: string) => Promise<any>;
const handlers: Record<string, (req: Req, who?: Who, ns?: string) => Promise<any>> = {};

// The $0 sum. Forge platform pricing (developer.atlassian.com/platform/forge/forge-platform-pricing/, last updated
// 17 Nov 2026): "Forge Functions: Duration" has a free allowance of 200,000 GB-seconds a month, "per app, per month",
// across all environments, and the overage is $0.000025 a GB-second, paid by the app's developer.
// This app runs at 256 MB (manifest.yml runtime.memoryMB), so 1 GB-second is 4 seconds of run time.
// The cap is 500 GB-seconds a month per site, kept in that site's storage: 2,000 seconds of run time.
// Every server run is metered: each screen call, each Rovo action, the daily watch (watchFn) and the filter edit run
// (guardFn). Measured on the development site (docs/reports/between-queues/WATCH-COST.md): the watch with 3 saved checks
// takes 6.807 s, so 1.702 GB-seconds a run; once a day that is 1.702 x 30 = 51 GB-seconds a month. A filter edit run
// with 1 saved check takes 2.01 s, about 0.5 GB-seconds. The other 449 GB-seconds of the cap cover about 890 filter edit
// runs a month, or the same time in screen calls.
// The free allowance is per app, the cap per site: 200,000 / 500 = 400 sites at a full cap. While 400 sites or fewer
// reach the cap in one month, every run stays inside the free part and costs $0. Past that, each extra site at the cap
// costs at most 500 x $0.000025 = $0.0125 a month.
// Past the cap, check refuses every scope, the page counts the saved snapshot itself (static/page/src/start.ts), and the
// daily watch and the filter edit run read nothing from Jira and write NOT_RUN on each card.
const MEMORY_MB = 256;
const meter = createMeter(
  { get: async (k) => (await kvs.get(k)) as number | undefined, set: async (k, v) => { await kvs.set(k, v); } },
  { gbSecondsPerMonth: 500 },
);

/** The one line every way in gives past the site's monthly fair use. */
export const FULL = 'Monthly fair use reached. Counting resumes next month.';
/**
 * The only screen calls that still run past the cap. None of them counts tickets: they show the page and its fair use
 * note, change the person's own settings, delete what the person saved, or put back what the app wrote. Every other
 * call stops in define below with FULL and asks Jira nothing (test: "past the monthly fair use every way in stops").
 */
export const PAST_CAP_OK: Record<string, string> = {
  getState: 'shows the page and the fair use note; reads app storage only',
  setPrefs: "saves the person's own settings; app storage only",
  deleteCheck: 'deletes a saved check; app storage only',
  deleteDesk: 'deletes a saved service desk; app storage only',
  undoRepair: 'puts back a filter the app wrote: one Jira write, so a write can always be undone',
  removeSample: 'deletes the tickets and filters the sample made, so nothing the app made is left behind',
};

/**
 * What leaves for a screen. The daily run and the filter edit run read as the app, so a card can hold the words of a rule
 * the person may no longer see. Before any of those words go out, Jira is asked as the person whether they can still read
 * each saved filter or service desk behind the card; no clear yes is a no, and past the fair use Jira is not asked.
 * The remembered rules (`known`) are for the app's own runs and never leave.
 */
async function forScreen(who: Who, out: Record<string, any>) {
  if (!out || !(out.checks || out.check || out.desks || out.desk)) return out;
  const ask = (await meter.check()).ok;
  const seen = new Map<string, Promise<boolean>>();
  const reads = (key: string, path: Rt) => {
    if (!seen.has(key)) seen.set(key, ask ? call(who, 'GET', path).then((a) => a.status === 200, () => false) : Promise.resolve(false));
    return seen.get(key)!;
  };
  const filter = (id: string) => reads(`f${id}`, route`/rest/api/3/filter/${id}`);
  const queues = (id: string) => reads(`d${id}`, route`/rest/servicedeskapi/servicedesk/${id}/queue?includeCount=false&limit=1`);
  // the filter editor: storage holds the account id only; the name is read from Jira as the app, once per account, here
  const names = new Map<string, Promise<string>>();
  const editor = (acct: string | null | undefined): Promise<string | null> => {
    if (acct === undefined || acct === null) return Promise.resolve(null);
    if (!acct || !ask) return Promise.resolve(SOMEONE);
    if (!names.has(acct)) names.set(acct, nameOf(acct));
    return names.get(acct)!;
  };
  const check = async (c: SavedRecord) => {
    const { known: _known, ...stored } = c;
    const g = stored.watch?.guard;
    const by = g ? await editor(g.byAccount) : null;
    const card = g ? (() => { const { byAccount: _id, ...rest } = g; return { ...stored, watch: { ...stored.watch!, guard: { ...rest, by } } }; })() : stored;
    const w = card.watch;
    if (!w || !(w.rules || w.lastPassed || w.change || w.guard)) return card;
    const gone = w.guard?.deleted ? w.guard.filterId : null;
    const may = await Promise.all([card.first, card.second].map((x) => (x.kind === 'filter' ? (x.id === gone ? Promise.resolve(false) : filter(x.id)) : x.kind === 'queue' ? queues(x.serviceDeskId) : Promise.resolve(true))));
    if (may.every(Boolean)) return card;
    // the card still says which of its filters was edited or deleted, by the name it was saved with; a deleted one also says
    // by whom. Nothing of any rule goes with it.
    const savedAs = [card.first, card.second].map((x) => (x.kind === 'filter' && x.id === w.guard?.filterId ? x.name : undefined)).find(Boolean);
    const guard = w.guard ? { ...w.guard, filterName: gone ? w.guard.filterName : savedAs ?? '', by: gone ? by : null, future: [] } : undefined;
    return { ...card, watch: { ...w, rules: undefined, lastPassed: undefined, change: undefined, guard, rulesHidden: true as const } };
  };
  const desk = async (d: DeskRecord) => ((await queues(d.serviceDeskId)) ? d : { ...d, queues: [], rulesHidden: true as const, ...(d.last ? { last: { ...d.last, changed: [], future: [] } } : {}) });
  return {
    ...out,
    ...(out.checks ? { checks: await Promise.all((out.checks as SavedRecord[]).map(check)) } : {}),
    ...(out.check ? { check: await check(out.check as SavedRecord) } : {}),
    ...(out.desks ? { desks: await Promise.all((out.desks as DeskRecord[]).map(desk)) } : {}),
    ...(out.desk ? { desk: await desk(out.desk as DeskRecord) } : {}),
  };
}

const define = (name: string, fn: Handler) => {
  const run = async (req: Req, who: Who = 'user', ns = '') => {
    const t0 = Date.now();
    try {
      if (!(name in PAST_CAP_OK) && !(await meter.check()).ok) return { ok: false, error: FULL };
      return { ok: true, ...(await forScreen(who, (await fn(req, who, ns)) as Record<string, any>)) };
    } catch (e) {
      console.log(`${name} failed: ${String((e as Error).message ?? e).slice(0, 300)}`);
      return { ok: false, error: String((e as Error).message ?? e) };
    } finally {
      await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 1).catch(() => {});
    }
  };
  handlers[name] = run;
  resolver.define(name, (req: Req) => run(req));
};

const as = (who: Who) => (who === 'app' ? api.asApp() : api.asUser());
type Rt = ReturnType<typeof route>;
async function call(who: Who, method: string, rt: Rt, body?: unknown) {
  const res = await as(who).requestJira(rt, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, json };
}
async function jira(who: Who, method: string, rt: Rt, body?: unknown) {
  const a = await call(who, method, rt, body);
  if (a.status >= 300) {
    const msg = a.json?.errorMessages?.join(' ') || (a.json?.errors && Object.values(a.json.errors).join(' ')) || `status ${a.status}`;
    const err: Error & { status?: number } = new Error(`${method} answered ${a.status}: ${msg}`);
    err.status = a.status;
    throw err;
  }
  return a.json;
}

/** Every read the check makes, as the person who asked. Only the key is asked for: Jira then sends far bigger pages
 * (PLAT, 5,000 tickets: 13 pages in 5.9 s, against 54 pages in 28 s with one more field; receipts in docs/reports/between-queues). */
export const readerFor = (who: Who): Reader => ({
  search: (jql, nextPageToken, maxResults) =>
    call(who, 'POST', route`/rest/api/3/search/jql`, { jql, fields: ['key'], maxResults, ...(nextPageToken ? { nextPageToken } : {}) }),
  filter: (id) => call(who, 'GET', route`/rest/api/3/filter/${id}`),
  queue: (sd, q) => call(who, 'GET', route`/rest/servicedeskapi/servicedesk/${sd}/queue/${q}`),
});

const accountOf = (req: Req, who: Who): string => {
  const id = String(req.context?.accountId ?? '');
  if (!id && who === 'user') throw new Error('Sign in to Jira to use Between Queues.');
  return id || 'selftest';
};
const CK = (ns: string, account: string) => `${ns}bq:checks:${account}`;
const PK = (ns: string, account: string) => `${ns}bq:prefs:${account}`;
const OK = (ns: string) => `${ns}bq:owners`;
/** The repairs a person wrote into their own filters, newest first, so each can be undone. Read only by that person. */
const UK = (ns: string, account: string) => `${ns}bq:undo:${account}`;
interface UndoRecord { id: string; filterId: string; name: string; old: string; stored: string; at: string }
const UNDO_CAP = 20;
const undoOf = async (ns: string, account: string) => ((await kvs.get(UK(ns, account))) ?? []) as UndoRecord[];
/** Who has saved checks, so the daily watch can find them. */
async function setOwner(ns: string, account: string, has: boolean) {
  const owners = ((await kvs.get(OK(ns))) ?? []) as string[];
  const next = has ? [...new Set([...owners, account])] : owners.filter((o) => o !== account);
  if (next.length !== owners.length) await kvs.set(OK(ns), next);
}
const prefsOf = async (ns: string, account: string) => ((await kvs.get(PK(ns, account))) ?? {}) as { presentation?: boolean };
const checksOf = async (ns: string, account: string) => (((await kvs.get(CK(ns, account))) ?? []) as SavedRecord[]).map(noName);
/**
 * Older records kept the filter editor's display name (guard.by). Storage now keeps only account ids, so the name is
 * dropped on every read: it never reaches a screen, and the next write of the list leaves it out of storage. The card
 * then says "someone on the site" ('' below), as it does when Jira will not name an editor.
 */
function noName(c: SavedRecord): SavedRecord {
  const g = c.watch?.guard;
  if (!g || !('by' in g)) return c;
  const { by, ...rest } = g;
  return { ...c, watch: { ...c.watch!, guard: { ...rest, byAccount: rest.byAccount ?? (by ? '' : null) } } };
}
/** A person's service desks saved as checks. */
const DK = (ns: string, account: string) => `${ns}bq:desks:${account}`;
const desksOf = async (ns: string, account: string) => ((await kvs.get(DK(ns, account))) ?? []) as DeskRecord[];

/** A rule or scope from a screen: only the known shapes, trimmed. */
export function cleanSource(s: any): RuleSource {
  if (s?.kind === 'filter') return { kind: 'filter', id: String(s.id ?? '').replace(/\D/g, '').slice(0, 12), name: String(s.name ?? '').slice(0, 120) };
  if (s?.kind === 'queue') return { kind: 'queue', serviceDeskId: String(s.serviceDeskId ?? '').replace(/\D/g, '').slice(0, 12), queueId: String(s.queueId ?? '').replace(/\D/g, '').slice(0, 12), name: String(s.name ?? '').slice(0, 120) };
  return { kind: 'typed', jql: String(s?.jql ?? '').slice(0, 2000) };
}
export function cleanInput(p: any): CheckInput {
  const scope = p?.scope?.source === 'live'
    ? { source: 'live' as const, jql: String(p.scope.jql ?? '').slice(0, 2000), label: String(p.scope.label ?? '').slice(0, 120) }
    : Number(p?.scope?.sprintId) ? { source: 'public' as const, sprintId: Number(p.scope.sprintId) } : p?.scope?.set === 'hadoop' ? { source: 'public' as const, set: 'hadoop' as const } : { source: 'public' as const };
  return { scope, first: cleanSource(p?.first ?? { kind: 'typed', jql: EXAMPLE.first }), second: cleanSource(p?.second ?? { kind: 'typed', jql: EXAMPLE.second }) };
}
const store: Sample.Store = { get: (k) => kvs.get(k), set: (k, v) => kvs.set(k, v), delete: (k) => kvs.delete(k) };
const strip = (a: CheckAnswer) => { const { split: _s, ...rest } = a; return rest; };

define('getState', async (req, who, ns) => {
  const account = accountOf(req, who);
  const prefs = await prefsOf(ns, account);
  const checks = await checksOf(ns, account);
  const sample = await Sample.ledgerOf(store, ns);
  const used = await meter.check();
  const undo = await undoOf(ns, account);
  const desks = await desksOf(ns, account);
  return { prefs, checks, desks, undo, sample: sample ? { projectKey: sample.projectKey, filters: sample.filters, made: sample.items.length } : null, fairUse: { ok: used.ok } };
});

define('setPrefs', async (req, who, ns) => {
  const account = accountOf(req, who);
  const next = { presentation: !!req.payload?.presentation };
  await kvs.set(PK(ns, account), next);
  return { prefs: next };
});

define('check', async (req, who, ns) => {
  // every server count, public or live, stops at the cap. Past it the page counts the saved snapshot itself (start.ts)
  const account = accountOf(req, who);
  const prefs = await prefsOf(ns, account);
  return { answer: strip(await queueCheck(readerFor(who), cleanInput(req.payload), prefs)) };
});

/** The repair, measured: the proposed rules are run the same way as the old ones. Nothing in Jira changes. */
define('repair', async (req, who, ns) => {
  const account = accountOf(req, who);
  const prefs = await prefsOf(ns, account);
  const input = cleanInput(req.payload);
  const named = req.payload?.keep === 'second' || req.payload?.keep === 'first' ? (req.payload.keep as 'first' | 'second') : null;
  const before = await queueCheck(readerFor(who), input, prefs);
  if (before.state === 'unevaluated') return { before: strip(before), fix: { ok: false, reason: before.line } };
  // no queue named: keep the one that names what it takes, and say why in one line
  const suggested = named ? null : suggestKeep(before.rules.first, before.rules.second);
  const keep = named ?? suggested!.keep;
  const fix = repairPreview(before, keep);
  if (!fix.ok) return { before: strip(before), fix, keep, why: suggested?.why ?? null };
  const after = await queueCheck(readerFor(who), { scope: input.scope, first: { kind: 'typed', jql: fix.first }, second: { kind: 'typed', jql: fix.second } }, prefs);
  // the usual quick fix (add "OR field is EMPTY" at the end), checked on every kind of ticket, so the page can say when it is wrong
  const quick = quickFix(before.rules.first, before.rules.second, keep === 'first' ? 'second' : 'first', before.scopeJql ?? undefined);
  return { before: strip(before), fix, after: strip(after), quick, keep, why: suggested?.why ?? null };
});

/**
 * Writes the repair into the person's own saved filter, after they confirm the exact text. The server works the repair
 * out again itself and writes only when it matches what the person confirmed, so a screen cannot write any other rule.
 * Jira decides who may change a filter (only its owner), because the write runs as the person. The filter is read
 * before and after, the old text is kept for one-click undo, and the check is counted again on the written filter.
 * Service desk queues cannot be written: Jira's service desk API reads queues only (GET is the only operation on
 * /servicedesk/{id}/queue and /queue/{queueId} in its published spec).
 */
define('writeRepair', async (req, who, ns) => {
  const account = accountOf(req, who);
  const prefs = await prefsOf(ns, account);
  const input = cleanInput(req.payload);
  if (input.scope.source !== 'live') throw new Error('Only a rule on your own site can be written into Jira. On the public tickets, use the repair here.');
  const keep = req.payload?.keep === 'second' ? 'second' : 'first';
  const before = await queueCheck(readerFor(who), input, prefs);
  if (before.state !== 'faulty') throw new Error(before.state === 'clean' ? 'Every ticket already reaches one queue, so there is nothing to write.' : `Not written. ${before.line}`);
  const fix = repairPreview(before, keep);
  if (!fix.ok) throw new Error(fix.reason);
  const side = fix.changed;
  const src = input[side];
  if (src.kind === 'typed') throw new Error('This rule is a typed rule, not saved in Jira, so there is nothing to write. Copy it instead.');
  if (src.kind === 'queue') throw new Error("Jira lets apps read service desk queues but not change them. Copy the rule, then in Jira open the project's settings, Queues, and edit this queue.");
  const full = side === 'first' ? fix.firstFull : fix.secondFull;
  if (String(req.payload?.confirm ?? '') !== full) throw new Error('The repair changed since you looked, so nothing was written. Preview the repair again.');
  const id = src.id;
  const was = await call(who, 'GET', route`/rest/api/3/filter/${id}`);
  if (was.status !== 200 || !was.json?.jql) throw new Error(`Jira answered ${was.status} for filter ${id}, so nothing was written.`);
  const old = String(was.json.jql);
  const order = /\border\s+by\b[\s\S]*$/i.exec(old)?.[0] ?? '';
  const next = order ? `${full} ${order}` : full;
  const put = await call(who, 'PUT', route`/rest/api/3/filter/${id}`, { jql: next });
  if (put.status >= 300) {
    const words = put.json?.errorMessages?.join(' ') || (put.json?.errors && Object.values(put.json.errors).join(' ')) || `Jira answered ${put.status}.`;
    throw new Error(`Jira did not change the filter: ${words}`);
  }
  const back = await call(who, 'GET', route`/rest/api/3/filter/${id}`);
  const stored = String(back.json?.jql ?? '');
  const rec: UndoRecord = { id: randomUUID(), filterId: id, name: String(was.json.name ?? `filter ${id}`).slice(0, 120), old, stored, at: new Date().toISOString() };
  await kvs.set(UK(ns, account), [rec, ...(await undoOf(ns, account))].slice(0, UNDO_CAP));
  const after = await queueCheck(readerFor(who), input, prefs);
  return { written: rec, sameAsAsked: stored === next, after: strip(after) };
});

/** Puts the old text back into a filter the person repaired, only if nobody changed the filter since. */
define('undoRepair', async (req, who, ns) => {
  const account = accountOf(req, who);
  const list = await undoOf(ns, account);
  const i = list.findIndex((u) => u.id === String(req.payload?.id ?? ''));
  if (i < 0) throw new Error('That repair is not in your list, so there is nothing to undo.');
  const rec = list[i];
  const now = await call(who, 'GET', route`/rest/api/3/filter/${rec.filterId}`);
  if (now.status !== 200) throw new Error(`Jira answered ${now.status} for filter "${rec.name}", so nothing was changed.`);
  if (String(now.json?.jql ?? '') !== rec.stored) throw new Error(`Filter "${rec.name}" was changed after the repair, so it is left as it is. Its rule now: ${String(now.json?.jql ?? '')}`);
  const put = await call(who, 'PUT', route`/rest/api/3/filter/${rec.filterId}`, { jql: rec.old });
  if (put.status >= 300) throw new Error(`Jira did not change the filter: ${put.json?.errorMessages?.join(' ') || `status ${put.status}`}`);
  const back = await call(who, 'GET', route`/rest/api/3/filter/${rec.filterId}`);
  list.splice(i, 1);
  await kvs.set(UK(ns, account), list);
  return { restored: { filterId: rec.filterId, name: rec.name, jql: String(back.json?.jql ?? '') }, undo: list };
});

define('quickCompare', async () => quickCompare());
define('checkSet', async (req, who, ns) => {
  const prefs = await prefsOf(ns, accountOf(req, who));
  const p = req.payload ?? {};
  // at most 7 are passed on, so that more than 6 is refused with its reason
  const queues = (Array.isArray(p.queues) ? p.queues : []).slice(0, 7).map((q: unknown) => cleanSource(q));
  return { set: await setCheck(readerFor(who), { scope: cleanInput({ scope: p.scope }).scope, queues }, prefs) };
});
define('repairSet', async (req, who, ns) => {
  const prefs = await prefsOf(ns, accountOf(req, who));
  const p = req.payload ?? {};
  const queues = (Array.isArray(p.queues) ? p.queues : []).slice(0, 7).map((q: unknown) => cleanSource(q));
  return { repair: await setRepair(readerFor(who), { scope: cleanInput({ scope: p.scope }).scope, queues }, prefs) };
});

/** A service desk's team queues against its open requests: the requests no team queue shows. Read as the person. */
/** A desk's queues and its coverage, read as the person or, in the daily run, as the app. */
async function coverageFor(who: Who, rawId: unknown) {
  const id = String(rawId ?? '').replace(/\D/g, '').slice(0, 12);
  const d = id ? await call(who, 'GET', route`/rest/servicedeskapi/servicedesk/${id}`) : { status: 0, json: null as any };
  const desk = d.status === 200 ? d.json : (await call(who, 'GET', route`/rest/servicedeskapi/servicedesk?limit=50`)).json?.values?.find((x: any) => String(x.id) === id);
  if (!id || !desk?.projectKey) throw new Error('That service desk was not found, or you may not see it.');
  const q = await call(who, 'GET', route`/rest/servicedeskapi/servicedesk/${id}/queue?includeCount=false&limit=50`);
  if (q.status !== 200) throw new Error(`Jira answered ${q.status} for the queues of ${desk.projectKey}.`);
  const queues: DeskQueue[] = (q.json?.values ?? []).map((x: any) => ({ name: String(x.name ?? '').slice(0, 120), jql: String(x.jql ?? '').slice(0, 2000) }));
  const name = String(desk.projectName ?? desk.projectKey).slice(0, 120);
  return { id, name, queues, coverage: await deskCoverage(readerFor(who), { projectKey: String(desk.projectKey).replace(/[^A-Z0-9_]/gi, ''), name }, queues) };
}
define('deskCoverage', async (req, who) => ({ coverage: (await coverageFor(who, req.payload?.serviceDeskId)).coverage }));
define('saveDesk', async (req, who, ns) => {
  const account = accountOf(req, who);
  const list = await desksOf(ns, account);
  if (list.length >= DESK_CAP) throw new Error(`You have ${DESK_CAP} saved service desks. Delete one first.`);
  const c = await coverageFor(who, req.payload?.serviceDeskId);
  const rec = deskRun({ id: randomUUID(), serviceDeskId: c.id, desk: c.name, savedAt: new Date().toISOString(), queues: c.queues }, c.coverage, c.queues, new Date(), 'saved');
  await kvs.set(DK(ns, account), [rec, ...list.filter((x) => x.serviceDeskId !== c.id)]);
  await setOwner(ns, account, true);
  return { desk: rec };
});
const findDesk = async (ns: string, account: string, id: unknown) => {
  const list = await desksOf(ns, account);
  const i = list.findIndex((d) => d.id === String(id));
  if (i < 0) throw new Error('That saved service desk is not in your list.');
  return { list, i };
};
define('runDesk', async (req, who, ns) => {
  const account = accountOf(req, who);
  const { list, i } = await findDesk(ns, account, req.payload?.id);
  const c = await coverageFor(who, list[i].serviceDeskId);
  list[i] = deskRun(list[i], c.coverage, c.queues, new Date(), 'run');
  await kvs.set(DK(ns, account), list);
  return { desk: list[i], coverage: c.coverage };
});
define('deleteDesk', async (req, who, ns) => {
  const account = accountOf(req, who);
  const { list, i } = await findDesk(ns, account, req.payload?.id);
  list.splice(i, 1);
  await kvs.set(DK(ns, account), list);
  if (!list.length && !(await checksOf(ns, account)).length) await setOwner(ns, account, false);
  return { desks: list };
});
define('possible', async (req) => ({ possible: possibleInScope(String(req.payload?.first ?? ''), String(req.payload?.second ?? ''), String(req.payload?.scope ?? '')) }));

define('saveCheck', async (req, who, ns) => {
  const account = accountOf(req, who);
  const prefs = await prefsOf(ns, account);
  const input = cleanInput(req.payload);
  const keep = req.payload?.keep === 'second' ? 'second' : 'first';
  const list = await checksOf(ns, account);
  if (list.length >= CHECK_CAP) throw new Error(`You have ${CHECK_CAP} saved checks. Delete one first.`);
  // the cases come from the server's own count, never from the screen
  const a = await queueCheck(readerFor(who), input, prefs);
  const made = newRecord({ ...input, name: String(req.payload?.name ?? ''), keep }, a, new Date(), randomUUID());
  const kept = { ...made, known: knownFrom(made, a.rules) };
  // the name each filter had when this person saved it: the one name their card may still say later
  for (const side of ['first', 'second'] as const) {
    const x = kept[side];
    const read = /^filter "(.*)"$/.exec(side === 'first' ? a.rules.firstName : a.rules.secondName)?.[1];
    if (x.kind === 'filter' && !x.name && read) kept[side] = { ...x, name: read };
  }
  // run once on save, on the same count, so the card says Passed or Failed at once
  const r = await runRecord(withKnown(readerFor(who), kept.known), kept, prefs);
  const rec = { ...kept, lastRun: { at: new Date().toISOString(), pass: r.pass, line: r.line, failing: r.failing.slice(0, 50) } };
  await kvs.set(CK(ns, account), [rec, ...list]);
  await setOwner(ns, account, true);
  return { check: rec };
});

const findCheck = async (ns: string, account: string, id: unknown) => {
  const list = await checksOf(ns, account);
  const i = list.findIndex((c) => c.id === String(id));
  if (i < 0) throw new Error('That saved check is not in your list.');
  return { list, i };
};

define('runCheck', async (req, who, ns) => {
  const account = accountOf(req, who);
  const prefs = await prefsOf(ns, account);
  const { list, i } = await findCheck(ns, account, req.payload?.id);
  const r = await runRecord(readerFor(who), list[i], prefs);
  list[i] = { ...list[i], known: who === 'user' ? knownFrom(list[i], r.answer.rules) : list[i].known, lastRun: { at: new Date().toISOString(), pass: r.pass, line: r.line, failing: r.failing.slice(0, 50) } };
  await kvs.set(CK(ns, account), list);
  return { check: list[i], run: { pass: r.pass, line: r.line, failing: r.failing }, answer: strip(r.answer) };
});

/** Change a typed rule of a saved check, or put the rules it was saved with back. Saved filters are changed in Jira, not here. */
define('setCheckRules', async (req, who, ns) => {
  const account = accountOf(req, who);
  const { list, i } = await findCheck(ns, account, req.payload?.id);
  const rec = list[i];
  if (req.payload?.restore) list[i] = { ...rec, first: rec.original.first, second: rec.original.second };
  else {
    const next = { ...rec };
    for (const side of ['first', 'second'] as const) {
      const v = req.payload?.[side];
      if (v === undefined) continue;
      const src = cleanSource(v);
      if (src.kind !== 'typed') throw new Error('Only a typed rule can be changed here.');
      next[side] = src;
    }
    list[i] = next;
  }
  await kvs.set(CK(ns, account), list);
  return { check: list[i] };
});

define('deleteCheck', async (req, who, ns) => {
  const account = accountOf(req, who);
  const { list, i } = await findCheck(ns, account, req.payload?.id);
  list.splice(i, 1);
  if (!list.length && !(await desksOf(ns, account)).length) await setOwner(ns, account, false);
  await kvs.set(CK(ns, account), list);
  return { checks: list };
});

/** What the person can pick from: projects, saved filters and service desk queues they can see. */
define('sources', async (_req, who) => {
  const out: { projects: { key: string; name: string }[]; filters: { id: string; name: string; jql: string }[]; queues: { serviceDeskId: string; queueId: string; name: string; project: string; jql: string }[]; couldNotRead: string[] } = { projects: [], filters: [], queues: [], couldNotRead: [] };
  const p = await call(who, 'GET', route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
  if (p.status === 200) out.projects = (p.json?.values ?? []).map((x: any) => ({ key: String(x.key), name: String(x.name) }));
  else out.couldNotRead.push(`projects (${p.status})`);
  const f = await call(who, 'GET', route`/rest/api/3/filter/search?expand=jql&maxResults=100&orderBy=name`);
  if (f.status === 200) out.filters = (f.json?.values ?? []).map((x: any) => ({ id: String(x.id), name: String(x.name), jql: String(x.jql ?? '') }));
  else out.couldNotRead.push(`saved filters (${f.status})`);
  const sd = await call(who, 'GET', route`/rest/servicedeskapi/servicedesk?limit=20`);
  if (sd.status === 200) {
    for (const desk of (sd.json?.values ?? []).slice(0, 10)) {
      const q = await call(who, 'GET', route`/rest/servicedeskapi/servicedesk/${String(desk.id)}/queue?includeCount=false&limit=50`);
      if (q.status !== 200) { out.couldNotRead.push(`queues of ${desk.projectKey} (${q.status})`); continue; }
      for (const x of q.json?.values ?? []) out.queues.push({ serviceDeskId: String(desk.id), queueId: String(x.id), name: String(x.name), project: String(desk.projectKey), jql: String(x.jql ?? '') });
    }
  } else if (sd.status !== 404) out.couldNotRead.push(`service desk queues (${sd.status})`);
  return out;
});

/** One click: pairs of the person's saved filters and service desk queues that split one project. Only finds them; the page then checks each. */
/** Reads the person's saved filters and service desk queues, as the person, and keeps the pairs meant to split one project. */
async function scanFor(who: Who) {
  const refs: { id: string; name: string; jql: string }[] = [];
  const f = await call(who, 'GET', route`/rest/api/3/filter/search?expand=jql&maxResults=100&orderBy=name`);
  if (f.status === 200) for (const x of f.json?.values ?? []) refs.push({ id: `filter:${x.id}`, name: String(x.name), jql: String(x.jql ?? '') });
  const sd = await call(who, 'GET', route`/rest/servicedeskapi/servicedesk?limit=20`);
  if (sd.status === 200) {
    for (const desk of (sd.json?.values ?? []).slice(0, 10)) {
      const q = await call(who, 'GET', route`/rest/servicedeskapi/servicedesk/${String(desk.id)}/queue?includeCount=false&limit=50`);
      for (const x of q.status === 200 ? q.json?.values ?? [] : []) refs.push({ id: `queue:${desk.id}:${x.id}`, name: `${desk.projectKey} ${x.name}`, jql: String(x.jql ?? '') });
    }
  }
  const toSource = (r: { id: string; name: string }): RuleSource => {
    const [kind, a, b] = r.id.split(':');
    return kind === 'filter' ? { kind: 'filter', id: a, name: r.name } : { kind: 'queue', serviceDeskId: a, queueId: b, name: r.name };
  };
  const pairs = filterPairs(refs).map((p) => ({ scope: p.scope, why: p.why, first: toSource(p.first), second: toSource(p.second), leaks: p.leaks, repair: p.repair, changed: p.changed, more: p.more }));
  return { pairs, read: refs.length };
}
define('scanPairs', async (_req, who) => scanFor(who));

export const OPENING_BUDGET_MS = 9000;
/**
 * The first screen on a site with saved filters: the pair that loses the most tickets, counted now, as the person.
 * Pairs are checked in the scan's order (most kinds of leak first) until the budget is spent. With no pair that
 * leaks, the page opens on the public example instead.
 */
export async function openingFor(who: Who, prefs: { presentation?: boolean }, now: () => number = Date.now) {
  const t0 = now();
  const scan = await scanFor(who);
  let best: { input: CheckInput; answer: ReturnType<typeof strip> } | null = null;
  let checked = 0;
  for (const p of scan.pairs) {
    if (!p.leaks) continue;
    if (now() - t0 > OPENING_BUDGET_MS) break;
    const input: CheckInput = { scope: { source: 'live', jql: p.scope, label: p.scope }, first: p.first, second: p.second };
    const a = await queueCheck(readerFor(who), input, prefs);
    checked++;
    if (a.state !== 'faulty') continue;
    const bad = a.missing.length + a.twice.length;
    if (!best || bad > best.answer.missing.length + best.answer.twice.length) best = { input, answer: strip(a) };
  }
  return { read: scan.read, pairs: scan.pairs.length, checked, open: best };
}
define('opening', async (req, who, ns) => {
  const prefs = await prefsOf(ns, accountOf(req, who));
  return openingFor(who, prefs);
});

// ---------- the daily watch: every saved check is run again by the app, in turn ----------
const WATCH_BUDGET_MS = 20_000;
/** Runs every person's saved checks as the app. A reading by the app may see tickets the person cannot, so only
 * pass or fail and a count are kept: the keys show when the person runs the check, as themselves. */
/**
 * The daily watch and the filter edit run sit on the same per-site fair use meter as every screen call. Each run is
 * charged; past the cap a run reads nothing from Jira and writes NOT_RUN on each card it would have checked.
 */
async function metered<T>(work: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  try { return await work(); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 1).catch(() => {}); }
}
export const watchAll = (ns: string, now = () => Date.now()) => metered(async () => {
  if (!(await meter.check()).ok) return watchNotRun(ns, now);
  return watchWork(ns, now);
});
async function watchNotRun(ns: string, now: () => number) {
  const t0 = now();
  const at = new Date().toISOString();
  const owners = ((await kvs.get(OK(ns))) ?? []) as string[];
  let notRun = 0;
  for (const account of owners) {
    const list = await checksOf(ns, account);
    if (list.length) await kvs.set(CK(ns, account), list.map((c) => ({ ...c, watch: notRunWatch(c.watch, at) })));
    const desks = await desksOf(ns, account);
    if (desks.length) await kvs.set(DK(ns, account), desks.map((d) => ({ ...d, last: notRunDesk(at) })));
    notRun += list.length + desks.length;
  }
  const out = { at, owners: owners.length, checked: 0, passed: 0, failed: 0, unread: 0, stopped: false, notRun, ms: now() - t0 };
  console.log(`watch ${ns || 'site'}: ${JSON.stringify(out)}`);
  await kvs.set(`${ns}bq:watch:last`, out);
  return out;
}
/** One saved check or saved service desk the daily run reaches in turn. */
type WatchJob = { account: string; kind: 'check' | 'desk'; id: string };
/** Where the next daily run starts: the first job the last run did not reach. */
const WATCH_NEXT = (ns: string) => `${ns}bq:watch:next`;
/**
 * One daily run checks saved checks and service desks in turn and starts no new one after WATCH_BUDGET_MS (3 took
 * 6.807 s in docs/reports/between-queues/WATCH-COST.md; the first daily run on dev checked 3 in 8.1 s). The next day starts where it stopped, so every one gets its turn.
 */
async function watchWork(ns: string, now: () => number) {
  const t0 = now();
  const owners = ((await kvs.get(OK(ns))) ?? []) as string[];
  const lists = new Map<string, { checks: SavedRecord[]; desks: DeskRecord[] }>();
  const jobs: WatchJob[] = [];
  for (const account of owners) {
    const checks = await checksOf(ns, account);
    const desks = await desksOf(ns, account);
    lists.set(account, { checks, desks });
    for (const c of checks) jobs.push({ account, kind: 'check', id: c.id });
    for (const d of desks) jobs.push({ account, kind: 'desk', id: d.id });
  }
  const next = (await kvs.get(WATCH_NEXT(ns))) as WatchJob | undefined;
  const start = Math.max(0, next ? jobs.findIndex((j) => j.account === next.account && j.kind === next.kind && j.id === next.id) : 0);
  let checked = 0;
  let k = 0;
  let stopped = false;
  const tally = { passed: 0, failed: 0, unread: 0 };
  const changed = { checks: new Set<string>(), desks: new Set<string>() };
  for (; k < jobs.length; k++) {
    if (now() - t0 > WATCH_BUDGET_MS) { stopped = true; break; }
    const job = jobs[(start + k) % jobs.length];
    const l = lists.get(job.account)!;
    if (job.kind === 'check') {
      const i = l.checks.findIndex((c) => c.id === job.id);
      const prefs = await prefsOf(ns, job.account);
      const r = await runRecord(withKnown(readerFor('app'), l.checks[i].known), l.checks[i], prefs).catch(() => null);
      const cands = newCandidates(r, l.checks[i]);
      l.checks[i] = { ...l.checks[i], watch: { ...withNew(watchOf(r, l.checks[i]), cands, await visibleTo(job.account, cands.map((t) => t.key))), daily: true } };
      changed.checks.add(job.account);
      checked++;
      const w = l.checks[i].watch!;
      if (w.pass === true) tally.passed++; else if (w.pass === false) tally.failed++; else tally.unread++;
    } else {
      // a service desk queue edit fires no Forge event, so the daily run (or Run again) is what catches it
      const i = l.desks.findIndex((d) => d.id === job.id);
      const c = await coverageFor('app', l.desks[i].serviceDeskId).catch(() => null);
      if (!c) { tally.unread++; continue; }
      l.desks[i] = deskRun(l.desks[i], c.coverage, c.queues, new Date(), 'daily', await visibleTo(job.account, c.coverage.none));
      changed.desks.add(job.account);
      checked++;
      const p = l.desks[i].last!.pass;
      if (p === true) tally.passed++; else if (p === false) tally.failed++; else tally.unread++;
    }
  }
  for (const account of changed.checks) await kvs.set(CK(ns, account), lists.get(account)!.checks);
  for (const account of changed.desks) await kvs.set(DK(ns, account), lists.get(account)!.desks);
  // the next run starts at the first job this one did not reach; after a full round it starts where this one did
  if (jobs.length) await kvs.set(WATCH_NEXT(ns), jobs[(start + k) % jobs.length]);
  else await kvs.delete(WATCH_NEXT(ns));
  const out = { at: new Date().toISOString(), owners: owners.length, checked, ...tally, waiting: jobs.length - k, stopped, ms: now() - t0 };
  console.log(`watch ${ns || 'site'}: ${JSON.stringify(out)}`);
  await kvs.set(`${ns}bq:watch:last`, out);
  return out;
}
export const watchHandler = async () => { await watchAll(''); };

// ---------- the guard: a saved check runs again the moment one of its saved filters is edited ----------
/**
 * Forge sends avi:jira:updated:filter with the filter's new rule and, when Jira knows it, the account that edited it.
 * Every saved check that reads that filter runs again at once, as the app, exactly like the daily watch, and its card
 * says what set it off and who. The edited pair is also worked out for tickets not made yet, so an edit that opens a
 * gap for future tickets is named even when no ticket today falls out. The app's own writes (a repair the person
 * confirmed) are skipped: the person is already looking.
 */
export const guardFilter = (ns: string, event: any, at = new Date()) => metered(async () => {
  if (!(await meter.check()).ok) return guardNotRun(ns, event, at);
  return guardWork(ns, event, at);
});
/** Past the cap: the checks that read the edited filter keep the event's rule for later, and say the run did not happen. */
async function guardNotRun(ns: string, event: any, at: Date) {
  const id = String(event?.filter?.id ?? '').replace(/\D/g, '').slice(0, 12);
  if (!id || event?.selfGenerated) return { filter: id, checked: 0, warned: 0, notRun: 0, self: !!event?.selfGenerated };
  const gone = String(event?.eventType ?? '') === 'avi:jira:deleted:filter';
  const jql = String(event?.filter?.jql ?? '').slice(0, 4000);
  const name = String(event?.filter?.name ?? '').slice(0, 120);
  const acct = String(event?.atlassianId ?? '').slice(0, 128);
  const fresh: Record<string, { jql: string; name?: string; at: string; gone?: true }> = gone ? { [id]: { jql: '', at: at.toISOString(), gone: true } }
    : jql ? { [id]: { jql, name: name || undefined, at: at.toISOString() } } : {};
  const owners = ((await kvs.get(OK(ns))) ?? []) as string[];
  let notRun = 0;
  for (const account of owners) {
    const list = await checksOf(ns, account);
    let touched = false;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (![c.first, c.second].some((s) => s.kind === 'filter' && s.id === id)) continue;
      list[i] = { ...c, known: { ...(c.known ?? {}), ...fresh }, watch: { ...notRunWatch(c.watch, at.toISOString()), guard: { filterId: id, filterName: name, byAccount: acct || null, future: [], ...(gone ? { deleted: true as const } : {}) } } };
      notRun++; touched = true;
    }
    if (touched) await kvs.set(CK(ns, account), list);
  }
  const out = { filter: id, checked: 0, warned: 0, notRun, at: at.toISOString() };
  console.log(`guard ${ns || 'site'}: ${JSON.stringify(out)}`);
  return out;
}
async function guardWork(ns: string, event: any, at: Date) {
  const id = String(event?.filter?.id ?? '').replace(/\D/g, '').slice(0, 12);
  if (!id || event?.selfGenerated) return { filter: id, checked: 0, warned: 0, self: !!event?.selfGenerated };
  const owners = ((await kvs.get(OK(ns))) ?? []) as string[];
  const acct = String(event?.atlassianId ?? '').slice(0, 128);
  let checked = 0, warned = 0;
  for (const account of owners) {
    const list = await checksOf(ns, account);
    let touched = false;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (![c.first, c.second].some((s) => s.kind === 'filter' && s.id === id)) continue;
      // the event carries the filter's new rule: use it, and remember it for the daily run
      // a deleted filter is marked gone, so no remembered rule stands in for it
      const jql = String(event?.filter?.jql ?? '').slice(0, 4000);
      const gone = String(event?.eventType ?? '') === 'avi:jira:deleted:filter';
      const fresh: Record<string, { jql: string; name?: string; at: string; gone?: true }> = gone ? { [id]: { jql: '', at: at.toISOString(), gone: true } }
        : jql ? { [id]: { jql, name: String(event?.filter?.name ?? '').slice(0, 120) || undefined, at: at.toISOString() } } : {};
      const r = await runRecord(withKnown(readerFor('app'), c.known, fresh), c, await prefsOf(ns, account)).catch(() => null);
      const cands = newCandidates(r, c);
      const w = withNew(watchOf(r, c, at), cands, await visibleTo(account, cands.map((t) => t.key)));
      const future = w.rules ? futureGaps(w.rules.first, w.rules.second, c.scope.source === 'live' ? c.scope.jql : '') : [];
      list[i] = { ...c, known: { ...(c.known ?? {}), ...fresh }, watch: { ...w, guard: { filterId: id, filterName: String(event?.filter?.name ?? '').slice(0, 120), byAccount: acct || null, future, ...(gone ? { deleted: true as const } : {}) } } };
      checked++;
      if (w.pass === false || future.length) warned++;
      touched = true;
    }
    if (touched) await kvs.set(CK(ns, account), list);
  }
  const out = { filter: id, checked, warned, at: at.toISOString() };
  console.log(`guard ${ns || 'site'}: ${JSON.stringify(out)}`);
  return out;
}
/**
 * Which of these tickets the account may browse. The runs with nobody signed in read as the app, which sees every
 * ticket, so a ticket outside the saved check is named only after Jira says yes (Jira API spec: POST
 * /rest/api/3/permissions/check, scope read:jira-work). Any refusal gives null, and then no ticket is named.
 */
async function visibleTo(accountId: string, keys: string[]): Promise<Set<string> | null> {
  if (!keys.length) return new Set();
  if (!accountId || accountId === 'selftest') return null;
  const want = keys.slice(0, 50).filter((k) => /^[A-Z][A-Z0-9_]*-\d+$/.test(k));
  const s = await call('app', 'POST', route`/rest/api/3/search/jql`, { jql: `key in (${want.join(', ')})`, fields: ['key'], maxResults: 50 }).catch(() => null);
  if (!s || s.status !== 200) return null;
  const keyOf = new Map<string, string>((s.json?.issues ?? []).map((i: any) => [String(i.id), String(i.key)]));
  if (!keyOf.size) return new Set();
  const p = await call('app', 'POST', route`/rest/api/3/permissions/check`, { accountId, projectPermissions: [{ permissions: ['BROWSE_PROJECTS'], issues: [...keyOf.keys()].map(Number) }] }).catch(() => null);
  if (!p || p.status !== 200) return null;
  const ok = (p.json?.projectPermissions ?? []).find((x: any) => x.permission === 'BROWSE_PROJECTS');
  if (!ok) return null;
  return new Set((ok.issues ?? []).map((id: unknown) => keyOf.get(String(id))).filter(Boolean) as string[]);
}
/** A person's display name for a card on its way to the screen, read as the app; never stored. */
const SOMEONE = 'someone on the site';
async function nameOf(accountId: string): Promise<string> {
  const r = await call('app', 'GET', route`/rest/api/3/user?accountId=${accountId}`).catch(() => null);
  return r && r.status === 200 && r.json?.displayName ? String(r.json.displayName).slice(0, 80) : SOMEONE;
}
export const filterGuardHandler = async (event: any) => { await guardFilter('', event); };

// ---------- the sample tickets: added only by this button, into an empty project, removed only by "Remove the sample" ----------
const sampleJira = (who: Who): Sample.Jira => ({
  call: (method, path, body) => {
    // the sample's own paths only, built with route so nothing outside can slip in; none writes a project or component
    switch (path.kind) {
      case 'myself': return call(who, method, route`/rest/api/3/myself`);
      case 'projectGet': return call(who, 'GET', route`/rest/api/3/project/${path.key}`);
      case 'createmeta': return call(who, method, route`/rest/api/3/issue/createmeta/${path.key}/issuetypes`);
      case 'bulk': return call(who, method, route`/rest/api/3/issue/bulk`, body);
      case 'issueOne': return call(who, method, route`/rest/api/3/issue/${path.id}?fields=summary,project`);
      case 'filter': return call(who, method, route`/rest/api/3/filter`, body);
      case 'filterOne': return call(who, method, route`/rest/api/3/filter/${path.id}`, body);
      case 'search': return call(who, method, route`/rest/api/3/search/jql`, body);
    }
  },
});

// no administrator needed: the person adds the tickets to an empty project they may create work items in
define('createSample', async (req, who, ns) => ({ sample: await Sample.create(sampleJira(who), ns, store, String(req.payload?.projectKey ?? '')) }));
/** Writes a proposed rule into a saved filter, only when that filter was made by the sample. Other filters are copied by hand. */
define('applyToSampleFilter', async (req, who, ns) => {
  const ledger = await Sample.ledgerOf(store, ns);
  const id = String(req.payload?.id ?? '').replace(/\D/g, '');
  if (!ledger?.filters.some((f) => f.id === id)) throw new Error('Only a filter made by the sample can be changed from here. Copy the rule into your own filter in Jira.');
  const jql = String(req.payload?.jql ?? '').slice(0, 2000);
  await jira(who, 'PUT', route`/rest/api/3/filter/${id}`, { jql });
  return { id, jql };
});
define('removeSample', async (_req, who, ns) => Sample.remove(sampleJira(who), ns, store));
/** Forgets the sample list after Jira refused a delete. Deletes and writes nothing in Jira. */
define('releaseSample', async (_req, who, ns) => ({ line: await Sample.release(sampleJira(who), ns, store) }));

export const handler = resolver.getDefinitions();

// ---------- Rovo actions and MCP tools: the same queueCheck, as the person ----------
const ACTION_SOURCE = [{ label: 'Between Queues, the queue check' }];
const actionInput = (p: any): CheckInput => {
  const typed = (x: unknown, d: string) => ({ kind: 'typed' as const, jql: String(x ?? d).slice(0, 2000) });
  const filterOrTyped = (rule: unknown, filterId: unknown, d: string): RuleSource =>
    filterId ? { kind: 'filter', id: String(filterId).replace(/\D/g, '') } : typed(rule, d);
  if (p?.scope) return { scope: { source: 'live', jql: String(p.scope).slice(0, 2000) }, first: filterOrTyped(p.firstRule, p.firstFilterId, ''), second: filterOrTyped(p.secondRule, p.secondFilterId, '') };
  const sprint = Number(p?.publicSprint);
  const ex = sprint ? OWNER_EXAMPLE : EXAMPLE;
  return { scope: sprint ? { source: 'public', sprintId: sprint } : { source: 'public' }, first: typed(p?.firstRule || undefined, ex.first), second: typed(p?.secondRule || undefined, ex.second) };
};
const action = (fn: (payload: any, account: string) => Promise<string>) => async (payload: any, context?: any) => {
  const t0 = Date.now();
  const account = String(context?.principal?.accountId ?? payload?.context?.accountId ?? '');
  try {
    // the same meter and the same line as the screen: past the cap the agent and the MCP tools ask Jira nothing
    if (!(await meter.check()).ok) return `Not read. ${FULL}`;
    return await fn(payload ?? {}, account);
  } catch (e) { return `Not read. ${String((e as Error).message ?? e).slice(0, 200)}`; }
  finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 1).catch(() => {}); }
};
export async function queueCheckFor(payload: any, who: Who = 'user'): Promise<string> {
  const a = await queueCheck(readerFor(who), actionInput(payload));
  return toolResult(answerFields(a), ACTION_SOURCE);
}
export async function savedChecksFor(account: string): Promise<string> {
  if (!account) return 'Not read. Sign in to Jira to see your saved checks.';
  const list = await checksOf('', account);
  return toolResult({ checks: list.map((c) => ({ name: c.name, remembered: c.cases.length, lastRun: c.lastRun?.line ?? 'not run yet' })) }, ACTION_SOURCE);
}
export async function runSavedFor(payload: any, account: string): Promise<string> {
  if (!account) return 'Not read. Sign in to Jira to run your saved checks.';
  const list = await checksOf('', account);
  const want = String(payload?.name ?? '').trim().toLowerCase();
  const rec = list.find((c) => c.name.toLowerCase() === want) ?? (list.length === 1 && !want ? list[0] : undefined);
  if (!rec) return `Not read. You have no saved check called "${String(payload?.name ?? '').slice(0, 80)}". Your checks: ${list.map((c) => c.name).join(', ') || 'none'}.`;
  const r = await runRecord(readerFor('user'), rec);
  const i = list.indexOf(rec);
  list[i] = { ...rec, lastRun: { at: new Date().toISOString(), pass: r.pass, line: r.line } };
  await kvs.set(CK('', account), list);
  return toolResult({ ...answerFields(r.answer), check: rec.name, pass: r.pass, line: r.line }, ACTION_SOURCE);
}
export const queueCheckAction = action((p) => queueCheckFor(p));
export const savedChecksAction = action((_p, account) => savedChecksFor(account));
export const runSavedAction = action((p, account) => runSavedFor(p, account));

// ---------------------------------------------------------------------------------------------------------------------
// DEV ONLY self check (docs/BUILD.md, security rule 1): secret in an encrypted variable, sent in a header, compared in
// constant time; nothing runs without it; runs as the app only by a value passed down; its own storage namespace;
// touches only what it makes and labels. `scripts/strip-selftest.mjs` removes it from the manifest before production.
// ---------------------------------------------------------------------------------------------------------------------
const sha = (s: string) => createHash('sha256').update(s).digest();
export function secretOk(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  return timingSafeEqual(sha(provided), sha(expected));
}
const header = (event: any, name: string): string | undefined => {
  const h = event?.headers ?? {};
  for (const k of Object.keys(h)) if (k.toLowerCase() === name) return Array.isArray(h[k]) ? h[k][0] : String(h[k]);
  return undefined;
};

export async function selfcheck(event: any) {
  if (!secretOk(header(event, 'x-selfcheck-key'), process.env.SELFCHECK_SECRET)) {
    return { statusCode: 403, headers: { 'Content-Type': ['text/plain'] }, body: 'Forbidden' };
  }
  const q = (k: string) => String(event?.queryParameters?.[k]?.[0] ?? '');
  const phase = q('phase') || 'probe';
  const NS = 'st:';
  const run = (key: string, payload: unknown = {}) => handlers[key]({ payload, context: { accountId: 'selftest' } }, 'app', NS);
  const out: Record<string, unknown> = { phase };
  const t0 = Date.now();
  if (phase === 'probe') {
    const p = await call('app', 'GET', route`/rest/api/3/project/search?maxResults=50`);
    out.projects = (p.json?.values ?? []).map((x: any) => `${x.key} ${x.projectTypeKey} ${x.style ?? ''}`);
    const f = await call('app', 'GET', route`/rest/api/3/field`);
    out.pointFields = (f.json ?? []).filter((x: any) => /story ?point/i.test(String(x.name))).map((x: any) => `${x.id} ${x.name} ${x.schema?.custom ?? ''}`);
    if (q('meta')) {
      const key = q('meta').replace(/[^A-Z0-9]/g, '');
      const t = await call('app', 'GET', route`/rest/api/3/issue/createmeta/${key}/issuetypes`);
      out.types = (t.json?.issueTypes ?? t.json?.values ?? []).map((x: any) => `${x.id} ${x.name}`);
      const story = (t.json?.issueTypes ?? t.json?.values ?? []).find((x: any) => /story/i.test(x.name));
      if (story) {
        const m = await call('app', 'GET', route`/rest/api/3/issue/createmeta/${key}/issuetypes/${String(story.id)}?maxResults=200`);
        out.metaKeys = Object.keys(m.json ?? {});
        out.storyFields = (m.json?.fields ?? m.json?.values ?? []).map((x: any) => `${x.fieldId} ${x.name} ${x.schema?.type}`);
      }
    }
  } else if (phase === 'proof') {
    // two rules on a real project, read page by page with a small page so pagination is exercised
    const scope = `project = "${q('project').replace(/[^A-Za-z0-9_]/g, '')}"`;
    const size = Number(q('page')) || 5;
    const reader = readerFor('app');
    let pages = 0;
    const counting: Reader = { ...reader, search: async (jql, tok, max) => { pages++; return reader.search(jql, tok, max); } };
    const until = Date.now() + 15000;
    const s = await readKeys(counting, scope, 5000, size, until);
    const a = await readKeys(counting, `(${scope}) AND (${q('first') || 'assignee is not EMPTY'})`, 5000, size, until);
    const b = await readKeys(counting, `(${scope}) AND (${q('second') || 'assignee is EMPTY'})`, 5000, size, until);
    out.scope = { n: s.keys.length, complete: s.read.complete, firstKeys: s.keys.slice(0, 3) };
    out.first = { n: a.keys.length, complete: a.read.complete, keys: a.keys.slice(0, 8) };
    out.second = { n: b.keys.length, complete: b.read.complete, keys: b.keys.slice(0, 8) };
    out.pages = pages;
    const both = queueCheck(counting, { scope: { source: 'live', jql: scope }, first: { kind: 'typed', jql: q('first') || 'assignee is not EMPTY' }, second: { kind: 'typed', jql: q('second') || 'assignee is EMPTY' } }, { pageSize: size });
    out.check = answerFields(await both);
  } else if (phase === 'sample') {
    out.create = await run('createSample', { projectKey: q('project') });
  } else if (phase === 'opening') {
    // the first screen on this site: the pair in the saved filters that loses the most tickets, else the public week
    const o = await run('opening');
    out.opening = { read: o.read, pairs: o.pairs, checked: o.checked, input: o.open?.input, headline: o.open?.answer?.headline, missing: o.open?.answer?.missing };
  } else if (phase === 'live') {
    const st = await run('getState');
    const key = st.sample?.projectKey;
    out.state = { sample: st.sample };
    if (key) {
      const f = st.sample.filters as { id: string; role: string }[];
      const firstF = f.find((x) => x.role === 'first')!;
      const secondF = f.find((x) => x.role === 'second')!;
      const input = { scope: { source: 'live', jql: `project = ${key}` }, first: { kind: 'filter', id: firstF.id }, second: { kind: 'filter', id: secondF.id } };
      out.check = (await run('check', input)).answer?.line;
      out.action = await queueCheckFor({ scope: `project = ${key}`, firstFilterId: firstF.id, secondFilterId: secondF.id }, 'app').catch((e) => String(e));
    }
  } else if (phase === 'loop') {
    // the saved check on the sample's real filters: fix the second filter in Jira, run again, put it back, run again
    const st = await run('getState');
    const f = st.sample.filters as { id: string; role: string; jql: string }[];
    const firstF = f.find((x) => x.role === 'first')!;
    const secondF = f.find((x) => x.role === 'second')!;
    const key = st.sample.projectKey;
    const input = { scope: { source: 'live', jql: `project = ${key}` }, first: { kind: 'filter', id: firstF.id }, second: { kind: 'filter', id: secondF.id } };
    const saved = await run('saveCheck', { ...input, name: 'Sample split', keep: 'first' });
    out.saved = saved.ok ? `${saved.check.cases.length} tickets remembered` : saved.error;
    const repair = await run('repair', { ...input, keep: 'first' });
    out.repair = { proposed: repair.fix?.second, after: repair.after?.line, queues: [repair.after?.first, repair.after?.second] };
    const applied = await run('applyToSampleFilter', { id: secondF.id, jql: repair.fix?.secondFull });
    out.applied = applied.ok ? applied.jql : applied.error;
    out.runAfterRepair = (await run('runCheck', { id: saved.check?.id })).run;
    await run('applyToSampleFilter', { id: secondF.id, jql: secondF.jql });
    out.runAfterRestore = (await run('runCheck', { id: saved.check?.id })).run;
    await run('deleteCheck', { id: saved.check?.id });
  } else if (phase === 'watch') {
    // the hourly watch, run by hand on the self test's own records: save a check on the sample, edit its filter, watch, put it back, watch
    const st = await run('getState');
    const f = st.sample.filters as { id: string; role: string; jql: string }[];
    const firstF = f.find((x) => x.role === 'first')!;
    const secondF = f.find((x) => x.role === 'second')!;
    const input = { scope: { source: 'live', jql: `project = ${st.sample.projectKey}` }, first: { kind: 'filter', id: firstF.id }, second: { kind: 'filter', id: secondF.id } };
    const saved = await run('saveCheck', { ...input, name: 'Watched split', keep: 'first' });
    const repair = await run('repair', { ...input, keep: 'first' });
    await run('applyToSampleFilter', { id: secondF.id, jql: repair.fix?.secondFull });
    out.watchAfterRepair = await watchAll(NS);
    out.afterRepair = ((await run('getState')).checks as SavedRecord[]).find((c) => c.id === saved.check?.id)?.watch;
    await run('applyToSampleFilter', { id: secondF.id, jql: secondF.jql });
    out.watchAfterRestore = await watchAll(NS);
    out.afterRestore = ((await run('getState')).checks as SavedRecord[]).find((c) => c.id === saved.check?.id)?.watch;
    await run('deleteCheck', { id: saved.check?.id });
  } else if (phase === 'write') {
    // the whole loop on the sample's real filters, through the same handlers the page calls: save a check, preview the
    // repair, write it into the filter after the confirm (filter read before and after), hourly watch, undo, hourly watch
    const st = await run('getState');
    const f = st.sample.filters as { id: string; role: string; name: string }[];
    const firstF = f.find((x) => x.role === 'first')!;
    const secondF = f.find((x) => x.role === 'second')!;
    const input = { scope: { source: 'live', jql: `project = ${st.sample.projectKey}` }, first: { kind: 'filter', id: firstF.id }, second: { kind: 'filter', id: secondF.id } };
    const jqlOf = async (id: string) => String((await call('app', 'GET', route`/rest/api/3/filter/${id}`)).json?.jql ?? '');
    const before = await run('check', input);
    out.before = { filter: secondF.name, jql: await jqlOf(secondF.id), line: before.answer?.headline, missing: before.answer?.missing };
    const saved = await run('saveCheck', { ...input, name: 'Live write and undo', keep: 'first' });
    out.saved = saved.check ? { remembered: saved.check.cases.map((c: { key: string }) => c.key) } : saved;
    const preview = await run('repair', { ...input, keep: 'first' });
    out.preview = { confirmText: preview.fix?.secondFull, afterLine: preview.after?.headline };
    const refused = await run('writeRepair', { ...input, keep: 'first', confirm: 'project = BQ' }).catch((e: unknown) => ({ error: String(e) }));
    out.refusedOtherText = refused.error ?? refused;
    const written = await run('writeRepair', { ...input, keep: 'first', confirm: preview.fix?.secondFull });
    out.written = { old: written.written?.old, stored: written.written?.stored, readBack: await jqlOf(secondF.id), sameAsAsked: written.sameAsAsked, afterLine: written.after?.headline };
    out.runAfterWrite = (await run('runCheck', { id: saved.check?.id })).run?.line;
    out.watchAfterWrite = { tally: await watchAll(NS), watch: ((await run('getState')).checks as SavedRecord[]).find((c) => c.id === saved.check?.id)?.watch };
    const undone = await run('undoRepair', { id: written.written?.id });
    out.undone = { restored: undone.restored, readBack: await jqlOf(secondF.id) };
    const again = await run('check', input);
    out.afterUndo = { line: again.answer?.headline, missing: again.answer?.missing };
    out.watchAfterUndo = { tally: await watchAll(NS), watch: ((await run('getState')).checks as SavedRecord[]).find((c) => c.id === saved.check?.id)?.watch };
    out.runAfterUndo = (await run('runCheck', { id: saved.check?.id })).run;
    if (q('keep') === '1') {
      // hand the failing check to the real hourly trigger: the same record, in the site's real space, under the self
      // test's own account. The scheduled run then watches it on its own. Read with read-watch, removed by unseed-watch.
      const rec = ((await run('getState')).checks as SavedRecord[]).find((c) => c.id === saved.check?.id);
      if (rec) { await kvs.set(CK('', 'selftest-watch'), [rec]); await setOwner('', 'selftest-watch', true); out.handedToHourly = { id: rec.id, at: new Date().toISOString() }; }
    }
    await run('deleteCheck', { id: saved.check?.id });
    out.undoLeft = ((await run('getState')).undo as unknown[]).length;
  } else if (phase === 'read-watch') {
    // what the real hourly trigger stored on the self test's own checks in the site's real space
    const recs = ((await kvs.get(CK('', 'selftest-watch'))) ?? []) as SavedRecord[];
    out.checks = recs.map((c) => ({ id: c.id, name: c.name, lastRun: c.lastRun, watch: c.watch }));
  } else if (phase === 'seed-watch' || phase === 'unseed-watch') {
    // two checks of the self test's own, in the site's real space, so the unattended hourly run has work: one on the old
    // rules (fails), one on the repair (passes). Public tickets only, so no Jira data is involved. Removed by unseed-watch.
    const acct = 'selftest-watch';
    if (phase === 'unseed-watch') {
      await kvs.delete(CK('', acct));
      await setOwner('', acct, false);
      out.removed = true;
    } else {
      const a = await queueCheck(null, { scope: { source: 'public' }, first: { kind: 'typed', jql: EXAMPLE.first }, second: { kind: 'typed', jql: EXAMPLE.second } });
      const old = newRecord({ scope: { source: 'public' }, first: { kind: 'typed', jql: EXAMPLE.first }, second: { kind: 'typed', jql: EXAMPLE.second }, name: 'Self test: old rules', keep: 'first' }, a, new Date(), randomUUID());
      const fixed = { ...old, id: randomUUID(), name: 'Self test: repaired', second: { kind: 'typed' as const, jql: `${EXAMPLE.second} OR component is EMPTY` } };
      await kvs.set(CK('', acct), [old, fixed]);
      await setOwner('', acct, true);
      out.seeded = [old.name, fixed.name];
    }
  } else if (phase === 'scan') {
    // one click: find pairs among the filters and queues, then check each pair
    const sc = await run('scanPairs');
    out.read = sc.read;
    out.pairs = [];
    for (const p of (sc.pairs ?? []).slice(0, 6)) {
      const c = await run('check', { scope: { source: 'live', jql: p.scope }, first: p.first, second: p.second });
      (out.pairs as unknown[]).push({ first: p.first.name, second: p.second.name, scope: p.scope, why: p.why, repair: p.repair, changed: p.changed, more: p.more, line: c.answer?.headline });
    }
  } else if (phase === 'queues') {
    // real service desk queues, read live: list a desk's queues, then check two of them inside its open tickets
    const desks = await call('app', 'GET', route`/rest/servicedeskapi/servicedesk?limit=50`);
    const want = q('desk');
    const desk = (desks.json?.values ?? []).find((d: any) => !want || d.projectKey === want);
    out.desks = (desks.json?.values ?? []).map((d: any) => `${d.id} ${d.projectKey}`);
    if (desk) {
      const qs = await call('app', 'GET', route`/rest/servicedeskapi/servicedesk/${String(desk.id)}/queue?limit=50`);
      const list = (qs.json?.values ?? []) as { id: string; name: string; jql: string }[];
      out.queues = list.map((x) => `${x.id} ${x.name}: ${x.jql}`);
      const a = list.find((x) => x.name === (q('a') || list[0]?.name));
      const b = list.find((x) => x.name === (q('b') || list[1]?.name));
      if (a && b) {
        const input = { scope: { source: 'live', jql: q('scope') || `project = ${desk.projectKey} AND resolution = Unresolved` }, first: { kind: 'queue', serviceDeskId: String(desk.id), queueId: String(a.id) }, second: { kind: 'queue', serviceDeskId: String(desk.id), queueId: String(b.id) } };
        out.check = answerFields((await run('check', input)).answer ?? {});
      }
    }
  } else if (phase === 'remove') {
    out.remove = await run('removeSample');
    out.after = (await run('getState')).sample;
  }
  out.ms = Date.now() - t0;
  const body = JSON.stringify(out);
  console.log(`SELFCHECK ${body.slice(0, 3000)}`);
  return { statusCode: 200, headers: { 'Content-Type': ['application/json'] }, body };
}

export const __test = { handlers };
