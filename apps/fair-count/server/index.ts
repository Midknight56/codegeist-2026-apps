import * as ResolverModule from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash, timingSafeEqual } from 'node:crypto';
import * as Rovo from './rovo';
import { bulkCreate, refusedLine } from './bulk';
import { rulesFor, EVANS_2001, buildTable, analyse, toTicket, jiraFieldName, cellKey, cellJql, rawValues, fieldWords, type FieldSpec, type CountTable, type Ticket } from '@cg/engine-fair-count';
import { sampleIssuePlan, RELEASES, SAMPLE_LABEL_PREFIX } from '@cg/engine-fair-count/fixtures';
import { createMeter, gbSeconds, SAMPLE_LABEL, SAMPLE_PROPERTY } from '@cg/kit';
import { fairUseCap, FAIR_USE_MESSAGE } from './cap';

const RM: any = ResolverModule;
const ResolverClass: new () => { define(name: string, fn: (req: any) => unknown): void; getDefinitions(): unknown } =
  typeof RM === 'function' ? RM : typeof RM.default === 'function' ? RM.default : RM.default?.default ?? RM.Resolver;
const resolver = new ResolverClass();

/** Who a call runs as. A screen call is always 'user'. Only the self test passes 'app', and it passes it down, never sets it. */
type Who = 'user' | 'app';
interface Req { payload?: any; context?: any }
type Handler = (req: Req, who: Who, ns: string) => Promise<any>;
const handlers: Record<string, (req: Req, who?: Who, ns?: string) => Promise<any>> = {};

const MEMORY_MB = 256;
const meter = createMeter(
  { get: async (k) => (await kvs.get(k)) as number | undefined, set: async (k, v) => { await kvs.set(k, v); } },
  { gbSecondsPerMonth: fairUseCap(process.env.FAIR_USE_GB_SECONDS) },
);
const TICKET_CAP = 20000;
/** What a screen may save. The count table is made only by the server's own count, never saved from a screen. */
const SAVABLE = ['settings', 'book'] as const;
const DERIVED = ['table'] as const;
/** Settings that change what is counted. The rest (the kind on screen, the view) any person may change. */
const ADMIN_FIELDS = ['row', 'col', 'windowDays', 'floor', 'types', 'source', 'started', 'strict', 'earliest'];

const define = (name: string, fn: Handler) => {
  const run = async (req: Req, who: Who = 'user', ns = '') => {
    const t0 = Date.now();
    try {
      // past the month's fair use only the screen's first read runs, and it asks Jira nothing
      if (name !== 'getState' && !(await meter.check()).ok) return { ok: false, error: FAIR_USE_MESSAGE };
      return { ok: true, ...(await fn(req, who, ns)) };
    } catch (e) {
      console.log(`${name} failed: ${String((e as Error).message ?? e).slice(0, 300)}`);
      return { ok: false, error: String((e as Error).message ?? e) };
    } finally {
      await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 1).catch(() => {});
    }
  };
  handlers[name] = run;
  resolver.define(name, (req: Req) => run(req)); // a screen call: always 'user', never a namespace
};

type Project = { key: string; id: string };
const project = (req: Req): Project => {
  const p = req.context?.extension?.project;
  if (!p?.key) throw new Error('Open Fair Count from a project.');
  return p as Project;
};
const K = (ns: string, p: Project, name: string) => `${ns}fc:${p.key}:${name}`;

type Rt = ReturnType<typeof route>;
/** The bulk create with its answer kept whole: a refusal is read, not thrown away. */
const sendBulk = (who: Who) => (issueUpdates: unknown[]) => raw(who, 'POST', route`/rest/api/3/issue/bulk`, { issueUpdates });
async function raw(who: Who, method: string, rt: Rt, body: unknown) {
  const res = await (who === 'app' ? api.asApp() : api.asUser()).requestJira(rt, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, text: await res.text() };
}
async function jira(who: Who, method: string, rt: Rt, body?: unknown) {
  const res = await (who === 'app' ? api.asApp() : api.asUser()).requestJira(rt, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!res.ok) {
    const msg = json?.errorMessages?.join(' ') || (json?.errors && Object.values(json.errors).join(' ')) || text.slice(0, 200) || res.statusText;
    const err: Error & { status?: number } = new Error(`${method} answered ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/** The caller administers this project (or Jira). Asked of Jira, as the person, on every call. */
async function requireProjectAdmin(who: Who, p: Project, what: string) {
  if (who === 'app') return; // only the self test runs as the app, and it is its own caller
  const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${p.key}&permissions=ADMINISTER_PROJECTS`);
  if (r?.permissions?.ADMINISTER_PROJECTS?.havePermission) return;
  const g = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (g?.permissions?.ADMINISTER?.havePermission) return;
  throw new Error(`Only an administrator of this project may ${what}.`);
}

async function state(ns: string, p: Project) {
  const out: Record<string, unknown> = { project: { key: p.key, id: p.id } };
  for (const n of [...SAVABLE, ...DERIVED]) out[n] = (await kvs.get(K(ns, p, n))) ?? null;
  out.ledger = (await kvs.get(K(ns, p, 'ledger'))) ?? null;
  out.sample = (await kvs.get(`${ns}${SAMPLE_PROPERTY}:${p.key}`)) ?? null;
  const used = await meter.check();
  out.fairUse = { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth, ok: used.ok, ...(used.ok ? {} : { message: FAIR_USE_MESSAGE }) };
  return out;
}

define('getState', async (req, who, ns) => {
  const p = project(req);
  // remembered for the agent, which is given no project on a global page and may guess a key that does not exist
  if (who === 'user') await kvs.set(`${ns}fc:lastProject`, { key: p.key });
  const out = await state(ns, p);
  // the keys of unsorted work items go only to a person who may edit there
  const open = (out.fairUse as { ok: boolean }).ok;
  const table = out.table as { unsorted?: string[] } | null | undefined;
  if (table?.unsorted?.length && !(open && (await mayEdit(who, p.key)))) out.table = { ...table, unsorted: [] };
  const admin = open && (who === 'app' || (await requireProjectAdmin(who, p, 'x').then(() => true, () => false)));
  out.canAdmin = admin;
  // read once, then gone: the project the app just made loads its sample on the first visit
  out.autoload = open && !!(await kvs.get(`${ns}fc:${p.key}:autoload`)); // past the cap it waits for next month
  if (out.autoload) await kvs.delete(`${ns}fc:${p.key}:autoload`);
  return { state: out };
});
async function mayEdit(who: Who, projectKey: string): Promise<boolean> {
  try { await requireEdit(who, projectKey); return true; } catch { return false; }
}

define('save', async (req, who, ns) => {
  const p = project(req);
  const { name, value } = req.payload ?? {};
  if (!(SAVABLE as readonly string[]).includes(name)) throw new Error(`Unknown store name: ${name}`);
  // what is counted and the floor of the test are for an administrator of the project; what a person looks at is for anyone
  if (name === 'settings') {
    // on a fresh project the defaults stand for what is "stored", so a person who only changes the view is not refused
    const stored = (await kvs.get(K(ns, p, 'settings'))) as Record<string, unknown> | undefined;
    const defaults: Record<string, unknown> = { row: DEFAULT_ROW, col: DEFAULT_COL, windowDays: 90, floor: 3 };
    const old = stored ?? defaults;
    const next = { ...(stored ? {} : defaults), ...((value ?? {}) as Record<string, unknown>) };
    if (ADMIN_FIELDS.some((f) => JSON.stringify(old[f]) !== JSON.stringify(next[f]) && !(old[f] === undefined && next[f] === undefined))) {
      await requireProjectAdmin(who, p, 'change what is counted');
    }
  }
  // seeing a project is not enough to change what is dismissed or linked
  if (name === 'book') {
    await requireEdit(who, p.key);
    // which work item belongs to a cell is written by the server when it makes the item, never taken from a screen
    const stored = ((await kvs.get(K(ns, p, 'book'))) ?? {}) as Record<string, { workItem?: string }>;
    const next = (value ?? {}) as Record<string, { workItem?: string }>;
    for (const [cell, entry] of Object.entries(next)) {
      if (!entry || typeof entry !== 'object') { delete next[cell]; continue; }
      if (stored[cell]?.workItem) entry.workItem = stored[cell].workItem; else delete entry.workItem;
    }
    await kvs.set(K(ns, p, name), next);
    return {};
  }
  await kvs.set(K(ns, p, name), value);
  return {};
});

// ---------- reading the tickets: only the two fields, a window, a cap ----------
const DEFAULT_ROW: FieldSpec = { kind: 'fixVersion' };
const DEFAULT_COL: FieldSpec = { kind: 'label', prefix: SAMPLE_LABEL_PREFIX };

const SIGNAL_LABEL = 'fair-count-signal';
async function readTickets(who: Who, key: string, rowSpec: FieldSpec, colSpec: FieldSpec, windowDays: number, only: string[] = []) {
  const tickets: Ticket[] = [];
  const read: { fields: Record<string, unknown> }[] = [];
  const types = new Set<string>();
  let token: string | undefined;
  let capped = false;
  const t0 = Date.now();
  const fields = [...new Set([jiraFieldName(rowSpec), jiraFieldName(colSpec), 'issuetype', 'labels'].filter(Boolean))];
  const days = Math.max(1, Math.floor(Number(windowDays) || 90));
  for (let page = 0; page < 250; page++) {
    const r = await jira(who, 'POST', route`/rest/api/3/search/jql`, {
      jql: `project = "${key.replace(/[^A-Za-z0-9_]/g, '')}" AND created >= -${days}d ORDER BY created DESC`,
      fields, maxResults: 1000, ...(token ? { nextPageToken: token } : {}),
    });
    for (const i of r.issues ?? []) {
      const type = i.fields?.issuetype as { name?: string; hierarchyLevel?: number } | undefined;
      // epics and sub tasks are not tickets about a problem, and neither are the signal items this app opens
      if ((type?.hierarchyLevel ?? 0) !== 0 || ((i.fields?.labels ?? []) as string[]).includes(SIGNAL_LABEL)) continue;
      if (only.length && !only.includes(String(type?.name ?? '').toLowerCase())) continue;
      if (tickets.length >= TICKET_CAP) { capped = true; break; }
      if (type?.name) types.add(type.name);
      tickets.push(toTicket(i, rowSpec, colSpec));
      read.push(i);
    }
    token = r.nextPageToken;
    if (capped || !token || !(r.issues ?? []).length) break;
    // a screen call may run 25 seconds: stop in time, and say that not everything was read
    if (page === 249 || Date.now() - t0 > 17000) { capped = true; break; }
  }
  // the labels as written, so the tickets behind a cell can be found again exactly
  return { tickets, capped, types: [...types].sort(), labels: { rows: rawValues(read, rowSpec), cols: rawValues(read, colSpec) } };
}

// The count reads tickets as the person who asked, so it never shows more than that person may see.
/** Ratios of the cells with enough tickets to say anything, to two places. */
const ratiosOf = (t: CountTable) => Object.fromEntries(analyse(t, EVANS_2001).filter((c) => c.a >= 3 && c.ratio !== null && Number.isFinite(c.ratio)).slice(0, 300).map((c) => [cellKey(c.row, c.col), Number(c.ratio!.toFixed(2))]));

define('count', async (req, who, ns) => {
  const p = project(req);
  const settings = ((await kvs.get(K(ns, p, 'settings'))) ?? {}) as { row?: FieldSpec; col?: FieldSpec; windowDays?: number; types?: string; earliest?: boolean };
  const row = settings.row ?? DEFAULT_ROW;
  const col = settings.col ?? DEFAULT_COL;
  const windowDays = settings.windowDays ?? 90;
  const only = String(settings.types ?? '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  const { tickets, capped, types, labels } = await readTickets(who, p.key, row, col, windowDays, only);
  const table = buildTable(tickets, { earliestRow: settings.earliest === true });
  const unsorted = tickets.filter((t) => t.rows.length && !t.cols.length).slice(0, 50).map((t) => t.key);
  const saved = { table, row, col, windowDays, types, labels, countedAt: new Date().toISOString(), read: tickets.length, capped, unsorted };
  // one count is shared by the project, so only a person who may edit there replaces it; others see their own count
  const shared = await mayEdit(who, p.key);
  // the ratios of the earlier counts of the same two fields are kept, the last eight
  const before = (await kvs.get(K(ns, p, 'table'))) as (typeof saved & { history?: { countedAt: string; ratios: Record<string, number> }[] }) | undefined;
  const same = !!before?.table && JSON.stringify([before.row, before.col, before.windowDays]) === JSON.stringify([row, col, windowDays]);
  const history = same ? [...(before!.history ?? []), { countedAt: before!.countedAt, ratios: ratiosOf(before!.table) }].slice(-8) : [];
  if (shared) await kvs.set(K(ns, p, 'table'), { ...saved, history });
  return { counted: { ...saved, history, shared } };
});

/** The custom fields of this site, so a person picks one by its name and not by an id. */
define('getFields', async (_req, who) => {
  const all = (await jira(who, 'GET', route`/rest/api/3/field`)) as { id: string; name: string; custom?: boolean }[];
  return { fields: (Array.isArray(all) ? all : []).filter((f) => f.custom).map((f) => ({ id: f.id, name: f.name })).slice(0, 300) };
});

// ---------- the sample: 424 work items, written in steps so no call runs past 25 seconds ----------
type Ledger = { app: string; loadedAt: string; items: { kind: string; id: string; n?: number }[] };
const SAMPLE_SUMMARY = /^[A-Z][a-z ]+ reported on 5\.\d \(\d{3}\)$/;

// A project the app made gives its maker no right to delete single work items in it (seen on a live site on 8 Dec 2026:
// a Jira administrator, DELETE_ISSUES false). So a sample is never put where it could not be taken out again, and the
// starter project is removed whole, which a Jira administrator may do. Nobody's rights are changed.
const FORGET = 'Press "Forget the starter data" to take it out of the app. Its work items stay in Jira.';
async function requireRemovable(who: Who, ns: string, key: string) {
  if (who === 'app' || ((await kvs.get(`${ns}fc:sampleProject`)) as { key?: string } | undefined)?.key === key) return;
  const r = await jira(who, 'GET', route`/rest/api/3/mypermissions?projectKey=${key}&permissions=DELETE_ISSUES`);
  if (r?.permissions?.DELETE_ISSUES?.havePermission === false) throw new Error(`Your account cannot delete work items in ${key}, so the sample could not be taken out again. Choose another project, or use "Create a starter project and load it".`);
}
/**
 * May a starter project be deleted? Only when every work item, release and component still in it is one the sample made.
 * The work items are listed twice, as the person and as the app (which may see what the person cannot), page by page until
 * Jira says there is no more: a first page can be empty with the rest behind it. Anything unknown, unread or unfinished
 * keeps the project. A project was deleted with another app's work items in it before this check (8 Dec 2026).
 */
async function onlyOurs(who: Who, key: string, own: { issues?: string[]; versions?: string[]; components?: string[] }): Promise<boolean> {
  const safe = String(key).replace(/[^A-Z0-9_]/g, '');
  if (!safe) return false;
  try {
    const issues = new Set((own.issues ?? []).map(String));
    for (const as of ([who, 'app'] as Who[])) {
      let token: string | undefined;
      for (let page = 0; ; page += 1) {
        if (page > 30) return false;
        const r = await jira(as, 'POST', route`/rest/api/3/search/jql`, { jql: `project = "${safe}"`, fields: ['summary'], maxResults: 100, ...(token ? { nextPageToken: token } : {}) });
        if (!Array.isArray(r?.issues) || r.issues.some((i: { id: string }) => !issues.has(String(i.id)))) return false;
        token = r.isLast ? undefined : r.nextPageToken;
        if (!token) break;
      }
    }
    for (const [rest, mine] of ([[route`/rest/api/3/project/${safe}/versions`, own.versions], [route`/rest/api/3/project/${safe}/components`, own.components]] as [Rt, string[] | undefined][])) {
      const there = await jira(who, 'GET', rest);
      const set = new Set((mine ?? []).map(String));
      if (!Array.isArray(there) || there.some((x: { id: string }) => !set.has(String(x.id)))) return false;
    }
    return true;
  } catch (e) {
    console.log(`starter project kept, it could not be read: ${String((e as Error).message).slice(0, 150)}`);
    return false;
  }
}

/** True when the starter project held nothing but the sample's own work items and is now removed. */
async function removeStarter(who: Who, ns: string, key: string, own: { issues?: string[]; versions?: string[]; components?: string[] }) {
  const mark = (await kvs.get(`${ns}fc:sampleProject`)) as { key?: string; id?: string } | undefined;
  if (!key || mark?.key !== key) return false;
  let proj: any = null;
  try { proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
  if (!proj || String(proj.id) !== String(mark.id) || !(await isSiteAdmin(who))) return false;
  if (!(await onlyOurs(who, key, own))) return false;
  await jira(who, 'DELETE', route`/rest/api/3/project/${key}?enableUndo=true`);
  await kvs.delete(`${ns}fc:sampleProject`);
  return true;
}

define('sampleStep', async (req, who, ns) => {
  const p = project(req);
  await requireProjectAdmin(who, p, 'write the sample');
  const plan = sampleIssuePlan();
  const ledger = ((await kvs.get(K(ns, p, 'ledger'))) ?? { app: 'fair-count', loadedAt: new Date().toISOString(), items: [] }) as Ledger;
  // which lines of the plan exist already: a step that was refused in part must not skip or repeat a line
  const have = new Set(ledger.items.filter((i) => i.kind === 'issue').map((i, n) => i.n ?? n).filter((n) => n >= 0));
  const made = have.size;
  if (made >= plan.length) return { made, total: plan.length, done: true };
  if (!ledger.items.length) await requireRemovable(who, ns, p.key);
  const proj = await jira(who, 'GET', route`/rest/api/3/project/${p.key}`);
  if (made === 0 && !ledger.items.some((i) => i.kind === 'version')) {
    const have = ((await jira(who, 'GET', route`/rest/api/3/project/${p.key}/versions`)) as { name: string }[]).map((v) => v.name);
    for (const r of RELEASES) {
      if (have.includes(r)) continue; // a version that was already there is not ours to remove
      const v = await jira(who, 'POST', route`/rest/api/3/version`, { name: r, projectId: Number(proj.id), description: 'Starter release (cg-sample)' });
      ledger.items.push({ kind: 'version', id: String(v.id) });
    }
    // one component led by the person loading, so "who owns this" has someone to name; a project that takes no component goes without
    try {
      const me = await jira(who, 'GET', route`/rest/api/3/myself`);
      const part = await jira(who, 'POST', route`/rest/api/3/component`, { name: 'Sign in (starter)', project: p.key, leadAccountId: me?.accountId, description: 'Starter component (cg-sample)' });
      ledger.items.push({ kind: 'component', id: String(part.id) });
    } catch (e) { console.log(`sampleStep: no component: ${String((e as Error).message).slice(0, 150)}`); }
    await kvs.set(K(ns, p, 'ledger'), ledger);
    await kvs.set(`${ns}${SAMPLE_PROPERTY}:${p.key}`, { app: 'fair-count', loadedAt: ledger.loadedAt });
  }
  const part = ledger.items.find((i) => i.kind === 'component')?.id;
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  if (!type) throw new Error('This project has no work item type we can use.');
  // about 60 work items a call, in 4 parallel requests, to stay well inside the 25 seconds of a screen call
  const slice = plan.map((it, n) => ({ ...it, n })).filter((it) => !have.has(it.n)).slice(0, 60);
  const chunks = [0, 15, 30, 45].map((o) => slice.slice(o, o + 15)).filter((c) => c.length);
  const replies = await Promise.all(chunks.map((c) => bulkCreate(sendBulk(who), c.map((it) => ({ fields: { project: { key: p.key }, issuetype: { id: type.id }, summary: it.summary, labels: [SAMPLE_LABEL, it.kindLabel], fixVersions: [{ name: it.release }], ...(part && /login/.test(it.kindLabel) ? { components: [{ id: part }] } : {}) } })))));
  replies.forEach((r, c) => r.made.forEach((m, j) => { if (m) ledger.items.push({ kind: 'issue', id: String(m.id), n: chunks[c][j].n }); }));
  await kvs.set(K(ns, p, 'ledger'), ledger);
  const refused = replies.reduce((n, r) => n + r.refused, 0);
  if (refused) throw new Error(refusedLine(refused, replies.find((r) => r.refused)!.reason));
  const now = ledger.items.filter((i) => i.kind === 'issue').length;
  return { made: now, total: plan.length, done: now >= plan.length };
});

// Removes only what the sample made, a part in each call (about 11 seconds of work), until nothing is left.
// A work item is deleted only when it still carries the sample label.
/** The search can lag behind a write, so an id it did not return is read on its own before it is counted as gone. */
async function addLagging(who: Who, ids: string[], labelled: Set<string>) {
  const missing = ids.filter((id) => !labelled.has(id));
  for (let i = 0; i < missing.length; i += 10) {
    await Promise.all(missing.slice(i, i + 10).map(async (id) => {
      try {
        const r = await jira(who, 'GET', route`/rest/api/3/issue/${id}?fields=labels`);
        if (((r?.fields?.labels ?? []) as string[]).includes(SAMPLE_LABEL)) labelled.add(id);
      } catch (e) {
        if ((e as { status?: number }).status !== 404) throw e; // 404: it is gone
      }
    }));
  }
}

// ---------- an empty site: the app can make a project for its sample ----------
const PROJECT_TRIES = [['FCDEMO', 'Fair Count starter'], ['FCDEMO2', 'Fair Count starter 2'], ['FCDEMO3', 'Fair Count starter 3'], ['FCDEMO4', 'Fair Count starter 4'], ['FCDEMO5', 'Fair Count starter 5'], ['FCDEMO6', 'Fair Count starter 6'], ['FCDEMO7', 'Fair Count starter 7'], ['FCDEMO8', 'Fair Count starter 8'], ['FCDEMO9', 'Fair Count starter 9']];
async function isSiteAdmin(who: Who) {
  if (who === 'app') return true;
  const g = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return !!g?.permissions?.ADMINISTER?.havePermission;
}
async function requireEdit(who: Who, projectKey: string) {
  if (who === 'app') return;
  const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=EDIT_ISSUES`);
  if (!r?.permissions?.EDIT_ISSUES?.havePermission) throw new Error('You need the right to edit work items in this project.');
}
define('createSampleProject', async (_req, who, ns) => {
  if (!(await isSiteAdmin(who))) throw new Error('Only a Jira administrator may create a project.');
  const mark = (await kvs.get(`${ns}fc:sampleProject`)) as { key?: string; id?: string } | undefined;
  const person = await jira(who, 'GET', route`/rest/api/3/myself`);
  let last = 'No free project key was found.';
  for (const [key, name] of PROJECT_TRIES) {
    let existing: any = null;
    try { existing = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
    if (existing) {
      if (mark?.key !== key || String(existing.id) !== String(mark.id)) continue;
      // our own starter project again: it shows its starter data on the next visit, unless tickets are written there
      if (!(await kvs.get(`${ns}fc:${key}:ledger`))) await kvs.set(`${ns}fc:${key}:autoload`, true);
      return { key, made: false };
    }
    try {
      const made = await jira(who, 'POST', route`/rest/api/3/project`, { key, name, projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-scrum-classic', leadAccountId: person.accountId, assigneeType: 'UNASSIGNED' });
      await kvs.set(`${ns}fc:sampleProject`, { key, id: String(made.id) });
      await kvs.set(`${ns}fc:${key}:autoload`, true); // the first visit of the new project loads the sample
      return { key, made: true };
    } catch (e) { if ((e as { status?: number }).status !== 400) throw e; last = (e as Error).message; }
  }
  throw new Error(last);
});

// ---------- who owns a hot cell: deployments of its tickets from the graph (as the person), else the component leads ----------
const DEPLOY_QUERY = `query midknight_fairCountDeployments($id: ID!) { dep: jiraWorkItemLinkedExternalDeployments(id: $id, first: 10) { edges { node { ... on ExternalDeployment { displayName state } } } } }`;
define('getOwners', async (req, who, ns) => {
  const p = project(req);
  const release = String(req.payload?.release ?? '').slice(0, 60);
  const kind = String(req.payload?.kind ?? '').slice(0, 80);
  const settings = ((await kvs.get(K(ns, p, 'settings'))) ?? {}) as { row?: FieldSpec; col?: FieldSpec };
  const counted = (await kvs.get(K(ns, p, 'table'))) as { windowDays?: number; types?: string[]; labels?: { rows?: Record<string, string[]>; cols?: Record<string, string[]> } } | undefined;
  const search = { types: counted?.types, windowDays: counted?.windowDays, rowLabels: counted?.labels?.rows?.[release], colLabels: counted?.labels?.cols?.[kind] };
  const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: cellJql(p.key, settings.row ?? DEFAULT_ROW, release, settings.col ?? DEFAULT_COL, kind, search), fields: ['components'], maxResults: 50 });
  const cloudId = String(req.context?.cloudId ?? '');
  const deployments = new Set<string>();
  let error: string | null = null;
  // the work items are asked about side by side
  await Promise.all(((found.issues ?? []) as any[]).map(async (i) => {
    try {
      const res = await (api.asUser() as any).requestTeamworkGraph(DEPLOY_QUERY, { id: `ari:cloud:jira:${cloudId}:issue/${i.id}` });
      const j: any = await res.json();
      if (j?.errors?.length) { error = String(j.errors[0].message).slice(0, 160); return; }
      for (const e of j?.data?.dep?.edges ?? []) if (e?.node?.displayName) deployments.add(e.node.displayName);
    } catch (e) { error = String((e as Error).message ?? e).slice(0, 160); }
  }));
  if (deployments.size) return { deployments: [...deployments].slice(0, 10), leads: [], couldNotRead: null };
  const names = new Set(((found.issues ?? []) as any[]).flatMap((i) => (i.fields?.components ?? []).map((c: any) => c.name)));
  let leads: string[] = [];
  if (names.size) {
    const comps = (await jira(who, 'GET', route`/rest/api/3/project/${p.key}/components`)) as any[];
    leads = comps.filter((c) => names.has(c.name) && c.lead?.displayName).map((c) => `${c.lead.displayName} (${c.name})`);
  }
  // the gateway's own words never reach a person
  const failed = `Could not read: deployments. ${leads.length ? 'The app shows the component leads instead.' : 'There is no component lead to show.'}`;
  return { deployments: [], leads, couldNotRead: error ? failed : 'No deployment was read from the graph (a missing permission also reads as empty).' };
});

/**
 * Removes a release. Jira marks DELETE of a version as deprecated, so its replacement is used. As the person; in the app's
 * own starter project, for an administrator, the app removes it when the person's call is refused or asks to sign in.
 */
async function removeVersion(who: Who, id: string, own?: { inOwnStarter: () => Promise<boolean> }) {
  const send = (as: Who) => jira(as, 'POST', route`/rest/api/3/version/${id}/removeAndSwap`, {});
  try { await send(who); } catch (e) {
    if ((e as { status?: number }).status === 404 || !own || !(await own.inOwnStarter())) throw e;
    await send('app');
  }
}

/**
 * A starter project gives its maker no right to delete single work items. When the project also holds something the sample
 * did not make, the project is kept, and the sample's own items are deleted by the app, which the project's own permission
 * scheme allows. Only for a Jira administrator, only in the project the app made, and only an item that is still in it and
 * still carries the sample label. Nobody's rights are changed.
 */
function ownItemRemover(who: Who, ns: string, key: string) {
  let mine: Promise<boolean> | undefined;
  const inOwnStarter = () => (mine ??= (async () => {
    const mark = (await kvs.get(`${ns}fc:sampleProject`)) as { key?: string; id?: string } | undefined;
    if (!key || mark?.key !== key || !(await isSiteAdmin(who))) return false;
    const proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`);
    return String(proj?.id) === String(mark!.id);
  })().catch(() => false));
  /** true when the item is gone */
  const remove = async (id: string): Promise<boolean> => {
    if (!(await inOwnStarter())) return false;
    try {
      const item = await jira(who, 'GET', route`/rest/api/3/issue/${id}?fields=project,labels`);
      if (item?.fields?.project?.key !== key || !(item.fields.labels ?? []).includes(SAMPLE_LABEL)) return false;
      await jira('app', 'DELETE', route`/rest/api/3/issue/${id}?deleteSubtasks=true`);
      return true;
    } catch (e) {
      console.log(`removal as the app refused: ${String((e as Error).message).slice(0, 150)}`);
      return false;
    }
  };
  return Object.assign(remove, { inOwnStarter });
}

define('removeStep', async (req, who, ns) => {
  const p = project(req);
  await requireProjectAdmin(who, p, 'remove the sample');
  const ledger = (await kvs.get(K(ns, p, 'ledger'))) as Ledger | undefined;
  if (!ledger) throw new Error('No sample is loaded here.');
  const t0 = Date.now();
  const removed: string[] = [];
  const failed: string[] = [];
  const kindOf = new Map(ledger.items.map((i) => [i.id, i.kind]));
  const removeOwn = ownItemRemover(who, ns, p.key);
  const del = async (id: string) => {
    try { await jira(who, 'DELETE', route`/rest/api/3/issue/${id}?deleteSubtasks=true`); removed.push(id); } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404 || (status === 403 && (await removeOwn(id)))) removed.push(id); else failed.push(`${id} (${(e as Error).message})`);
    }
  };
  const pending = ledger.items.filter((x) => x.kind === 'issue').map((x) => x.id);
  const forget = req.payload?.forget === true; // out of the app only: nothing in Jira is touched
  const ofKind = (kind: string) => ledger.items.filter((x) => x.kind === kind).map((x) => x.id);
  const earlier = (((await kvs.get(K(ns, p, 'removed'))) as { ids?: string[] } | undefined)?.ids) ?? [];
  const whole = !forget && (await removeStarter(who, ns, p.key, { issues: [...pending, ...earlier], versions: ofKind('version'), components: ofKind('component') }));
  if (forget || whole) {
    if (whole) removed.push(...ledger.items.map((x) => x.id));
    pending.length = 0;
  }
  while (pending.length && Date.now() - t0 < 11000) {
    const wave = pending.splice(0, 30);
    const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `id in (${wave.join(',')}) AND labels = "${SAMPLE_LABEL}"`, fields: ['summary'], maxResults: 100 });
    const labelled = new Set(((found.issues ?? []) as { id: string }[]).map((x) => String(x.id)));
    await addLagging(who, wave, labelled);
    for (const id of wave) if (!labelled.has(id)) removed.push(id); // gone, or no longer ours
    await Promise.all(wave.filter((id) => labelled.has(id)).map(del));
  }
  // sweep: a call that was cut off may have made work items the ledger never heard of. Only an item with the sample
  // label AND the shape of a sample summary AND a kind label counts.
  let orphans = 0;
  if (!forget && !whole && !pending.length) {
    const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `project = "${p.key.replace(/[^A-Za-z0-9_]/g, '')}" AND labels = "${SAMPLE_LABEL}"`, fields: ['summary', 'labels'], maxResults: 100 });
    const own = ((found.issues ?? []) as { id: string; fields: { summary: string; labels: string[] } }[]).filter((i) => SAMPLE_SUMMARY.test(i.fields.summary) && i.fields.labels.some((l) => l.startsWith(SAMPLE_LABEL_PREFIX)));
    orphans = own.length;
    for (let i = 0; i < own.length && Date.now() - t0 < 11000; i += 30) await Promise.all(own.slice(i, i + 30).map((x) => del(String(x.id))));
  }
  if (!forget && !whole && !pending.length && orphans === 0) {
    for (const v of ledger.items.filter((x) => x.kind === 'version')) {
      try { await removeVersion(who, v.id, removeOwn); removed.push(v.id); } catch (e) {
        if ((e as { status?: number }).status === 404) removed.push(v.id); else failed.push(`${v.id} (${(e as Error).message})`);
      }
    }
  }
  if (!forget && !whole && !pending.length && orphans === 0) {
    for (const c of ledger.items.filter((x) => x.kind === 'component')) {
      try {
        try { await jira(who, 'DELETE', route`/rest/api/3/component/${c.id}`); } catch (e) {
          if ((e as { status?: number }).status === 404 || !(await removeOwn.inOwnStarter())) throw e;
          await jira('app', 'DELETE', route`/rest/api/3/component/${c.id}`);
        }
        removed.push(c.id);
      } catch (e) {
        if ((e as { status?: number }).status === 404) removed.push(c.id); else failed.push(`${c.id} (${(e as Error).message})`);
      }
    }
  }
  const gone = new Set(removed);
  const rest = ledger.items.filter((i) => !gone.has(i.id));
  const progress = ((await kvs.get(K(ns, p, 'removed'))) ?? { issues: 0, versions: 0 }) as { issues: number; versions: number; ids?: string[] };
  progress.ids = [...(progress.ids ?? []), ...removed.filter((id) => kindOf.get(id) === 'issue')].slice(-2000);
  // only what was truly deleted is counted; an item the sample made but never listed has no kind here
  progress.issues += removed.filter((id) => kindOf.get(id) === 'issue' || !kindOf.has(id)).length;
  progress.versions += removed.filter((id) => kindOf.get(id) === 'version').length;
  if (forget || (!rest.length && !failed.length && orphans === 0)) {
    // the counts and signals that came from the sample go with it; the person's settings stay
    for (const n of [...DERIVED, 'ledger', 'removed']) await kvs.delete(K(ns, p, n));
    // the signal book: only the cells of the sample's releases go, a person's own entries stay
    const book = ((await kvs.get(K(ns, p, 'book'))) ?? {}) as Record<string, unknown>;
    const kept = Object.fromEntries(Object.entries(book).filter(([k]) => !(RELEASES as readonly string[]).includes(k.split(cellKey('', ''))[0])));
    if (Object.keys(kept).length) await kvs.set(K(ns, p, 'book'), kept); else await kvs.delete(K(ns, p, 'book'));
    await kvs.delete(`${ns}${SAMPLE_PROPERTY}:${p.key}`);
    // the project the sample made goes too: the same id, nothing of a person in it, and a site administrator who asks
    let sampleProject: 'removed' | 'kept' | 'kept-admin' | undefined = whole ? 'removed' : undefined;
    const mark = (await kvs.get(`${ns}fc:sampleProject`)) as { key?: string; id?: string } | undefined;
    if (!forget && !whole && mark?.key === p.key && !failed.length) {
      const proj = await jira(who, 'GET', route`/rest/api/3/project/${p.key}`);
      if (String(proj?.id) !== String(mark!.id)) await kvs.delete(`${ns}fc:sampleProject`);
      else {
        if (!(await onlyOurs(who, p.key, { issues: progress.ids, versions: ofKind('version'), components: ofKind('component') }))) sampleProject = 'kept';
        else if (!(await isSiteAdmin(who))) sampleProject = 'kept-admin';
        else {
          await jira(who, 'DELETE', route`/rest/api/3/project/${p.key}?enableUndo=true`);
          await kvs.delete(`${ns}fc:sampleProject`);
          sampleProject = 'removed';
        }
      }
    }
    return { done: true, removedIssues: progress.issues, removedVersions: progress.versions, failed, left: 0, sampleProject, forgot: forget };
  }
  await kvs.set(K(ns, p, 'ledger'), { ...ledger, items: rest });
  await kvs.set(K(ns, p, 'removed'), progress);
  return { done: false, removedIssues: progress.issues, removedVersions: progress.versions, failed, left: rest.length, ...(failed.length ? { hint: FORGET } : {}) };
});

/** The panel on a work item: how its own release and kind stand in the last count. */
define('getPanel', async (req, who, ns) => {
  const p = project(req);
  const key = String(req.context?.extension?.issue?.key ?? '');
  if (!/^[A-Z][A-Z0-9_]{0,14}-\d{1,9}$/.test(key)) return { cells: [], reason: 'No work item.' };
  const saved = (await kvs.get(K(ns, p, 'table'))) as { table?: CountTable; row?: FieldSpec; col?: FieldSpec; countedAt?: string } | undefined;
  if (!saved?.table) return { cells: [], reason: 'Nothing is counted in this project yet. Open Fair Count and count.' };
  const row = saved.row ?? DEFAULT_ROW;
  const col = saved.col ?? DEFAULT_COL;
  const issue = await jira(who, 'GET', route`/rest/api/3/issue/${key}?fields=${[jiraFieldName(row), jiraFieldName(col)].join(',')}`);
  const mine = toTicket(issue, row, col);
  const chosen = ((await kvs.get(K(ns, p, 'settings'))) as { floor?: number; strict?: boolean } | undefined) ?? {};
  const floor = chosen.floor ?? 3;
  const cells = analyse(saved.table, rulesFor(chosen)).filter((c) => mine.rows.includes(c.row) && mine.cols.includes(c.col));
  const words = { row: fieldWords(row), col: fieldWords(col) };
  return { key: p.key, cells, words, floor, countedAt: saved.countedAt, reason: cells.length ? null : `This work item needs both a ${words.row.one} and a ${words.col.one} that were counted.` };
});

/**
 * The dashboard gadget: what is above its fair share in one project, from its last count. The project comes from the gadget's own
 * setting, not from the page, so seeing that project is asked of Jira on every call.
 */
define('getGadget', async (req, who, ns) => {
  const key = String(req.payload?.projectKey ?? '');
  if (!/^[A-Z][A-Z0-9_]{1,14}$/.test(key)) return { cells: [], reason: 'No project chosen. Open the settings of this gadget and pick one.' };
  const seen = who === 'app' || !!(await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${key}&permissions=BROWSE_PROJECTS`))?.permissions?.BROWSE_PROJECTS?.havePermission;
  if (!seen) return { cells: [], reason: `You cannot see a project with the key ${key}.` };
  const counted = Rovo.countedOf(await kvs.get(`${ns}fc:${key}:table`), ((await kvs.get(`${ns}fc:${key}:settings`)) ?? {}) as { floor?: number; source?: string; strict?: boolean });
  if (!counted?.table.rows.length) return { key, cells: [], reason: 'Nothing is counted in this project yet. Open Fair Count there and count.' };
  const over = analyse(counted.table, rulesFor(counted)).filter((c) => c.state === 'hot' || c.state === 'only_here').sort((a, b) => (b.ratio ?? Infinity) - (a.ratio ?? Infinity));
  return { key, cells: over.slice(0, 6), more: Math.max(0, over.length - 6), countedAt: counted.builtIn ? null : counted.countedAt, reason: over.length ? null : 'No cell is above its fair share.' };
});

define('listProjects', async (_req, who) => {
  const r = await jira(who, 'GET', route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
  return { projects: ((r?.values ?? []) as { key: string; name: string }[]).map((p) => ({ key: p.key, name: p.name })) };
});

// One work item for a hot cell, once. It is made as the person who asked.
define('createSignalItem', async (req, who, ns) => {
  const p = project(req);
  const { cell, summary, description, sample } = req.payload ?? {};
  if (!cell || !summary) throw new Error('A cell and a summary are needed.');
  const book = ((await kvs.get(K(ns, p, 'book'))) ?? {}) as Record<string, { workItem?: string }>;
  if (book[cell]?.workItem) return { workItem: book[cell].workItem, existing: true };
  const proj = await jira(who, 'GET', route`/rest/api/3/project/${p.key}`);
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  const text = String(description ?? '').split('\n');
  // a work item about the starter data belongs to the starter data: removing that takes it too
  // a screen that shows the starter view (counts from data inside the app) says so: its work item is the starter data's, and gets a ledger of its own
  const inLedger = (await kvs.get(K(ns, p, 'ledger'))) as Ledger | undefined;
  const sampleCell = (RELEASES as readonly string[]).includes(String(cell).split(cellKey('', ''))[0]);
  const ofSample = sampleCell && (!!inLedger || sample === true);
  const ledger = inLedger ?? (ofSample ? ({ app: 'fair-count', loadedAt: new Date().toISOString(), items: [] } as Ledger) : undefined);
  const made = await jira(who, 'POST', route`/rest/api/3/issue`, {
    fields: {
      project: { key: p.key }, issuetype: { id: type.id }, summary: String(summary).slice(0, 250), labels: ofSample ? [SIGNAL_LABEL, SAMPLE_LABEL] : [SIGNAL_LABEL],
      description: { type: 'doc', version: 1, content: text.map((l: string) => ({ type: 'paragraph', content: l ? [{ type: 'text', text: l }] : [] })) },
    },
  });
  if (ofSample) await kvs.set(K(ns, p, 'ledger'), { ...ledger!, items: [...ledger!.items, { kind: 'issue', id: String(made.id), n: -1 }] });
  // the server notes which item belongs to the cell, so a second click or a screen cannot change it
  const before = (book[cell] ?? {}) as { state?: string; since?: string };
  await kvs.set(K(ns, p, 'book'), { ...book, [cell]: { ...before, state: before.state === 'dismissed' ? 'dismissed' : 'known', since: before.since ?? new Date().toISOString().slice(0, 10), workItem: made.key } });
  return { workItem: made.key, existing: false };
});

export const handler = resolver.getDefinitions();

// ---------- Rovo actions and MCP tools: they answer from the stored count, and every call runs as the person ----------
const rovoDeps: Rovo.Deps = {
  canSee: async (key) => { try { await jira('user', 'GET', route`/rest/api/3/project/${key}`); return true; } catch { return false; } },
  canEdit: async (key) => { try { await requireEdit('user', key); return true; } catch { return false; } },
  lastProject: async () => (((await kvs.get('fc:lastProject')) ?? (await kvs.get('fc:sampleProject'))) as { key?: string } | undefined)?.key ?? null,
  counted: async (key) => Rovo.countedOf(await kvs.get(`fc:${key}:table`), ((await kvs.get(`fc:${key}:settings`)) ?? {}) as { floor?: number; source?: string }),
  book: async (key) => ((await kvs.get(`fc:${key}:book`)) ?? {}) as never,
  addComment: async (issueKey, text) => { await jira('user', 'POST', route`/rest/api/3/issue/${issueKey}/comment`, { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }); },
  labelsOf: async (issueKey) => { try { return (await jira('user', 'GET', route`/rest/api/3/issue/${issueKey}?fields=labels`))?.fields?.labels ?? []; } catch { return null; } },
  componentsOf: async (issueKey) => { try { return ((await jira('user', 'GET', route`/rest/api/3/issue/${issueKey}?fields=components`))?.fields?.components ?? []).map((c: { name: string }) => c.name); } catch { return null; } },
  addComponent: async (issueKey, name) => { await jira('user', 'PUT', route`/rest/api/3/issue/${issueKey}`, { update: { components: [{ add: { name } }] } }); },
  addLabels: async (issueKey, labels) => { await jira('user', 'PUT', route`/rest/api/3/issue/${issueKey}`, { update: { labels: labels.map((l) => ({ add: l })) } }); },
  summaries: async (keys) => {
    const safe = keys.filter((k) => /^[A-Z][A-Z0-9_]{0,14}-\d{1,9}$/.test(k));
    if (!safe.length) return [];
    const r = await jira('user', 'POST', route`/rest/api/3/search/jql`, { jql: `key in (${safe.join(',')})`, fields: ['summary'], maxResults: 50 });
    return ((r.issues ?? []) as { key: string; fields: { summary: string } }[]).map((i) => ({ key: i.key, summary: String(i.fields.summary).slice(0, 200) }));
  },
  search: async (jql) => (((await jira('user', 'POST', route`/rest/api/3/search/jql`, { jql, fields: ['summary'], maxResults: 50 })).issues ?? []) as { key: string }[]).map((i) => i.key),
};
const action = (fn: (d: Rovo.Deps, input: any) => Promise<string>, write: boolean) => async (payload: any) => {
  const t0 = Date.now();
  try {
    if (!(await meter.check()).ok) return `${write ? 'Not saved' : 'Not read'}. ${FAIR_USE_MESSAGE}`;
    return await fn(rovoDeps, payload ?? {});
  } catch (e) { return `${write ? 'Not saved' : 'Not read'}. ${String((e as Error).message ?? e).slice(0, 200)}`; }
  finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 0).catch(() => {}); }
};
export const getShareAction = action(Rovo.getShare, false);
export const writeSignalNoteAction = action(Rovo.writeSignalNote, true);
export const proposeKindAction = action(Rovo.proposeKind, true);
export const listNewSignalsAction = action(Rovo.listNewSignals, false);
export const listUnsortedAction = action(Rovo.listUnsorted, false);
export const signalsAction = action(Rovo.signals, false);
export const shareTableAction = action(Rovo.shareTable, false);
export const isItOverItsShareAction = action(Rovo.isItOverItsShare, false);
export const ticketsBehindAction = action(Rovo.ticketsBehind, false);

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
  const phase = String(event?.queryParameters?.phase?.[0] ?? 'state');
  const NS = 'st:';
  const req = (payload: unknown = {}) => ({ payload, context: { extension: { project: { key: String(process.env.SELFCHECK_PROJECT), id: String(process.env.SELFCHECK_PROJECT_ID) } } } });
  const run = (key: string, payload: unknown = {}) => handlers[key](req(payload), 'app', NS);
  const log: string[] = [];
  const t0 = Date.now();
  if (phase === 'write') {
    let steps = 0;
    for (;;) {
      const r = await run('sampleStep');
      steps++;
      if (!r.ok) { log.push(`sampleStep ERROR ${r.error}`); break; }
      log.push(`step ${steps}: ${r.made} of ${r.total} (${Date.now() - t0} ms)`);
      if (r.done || Date.now() - t0 > 40000) break;
    }
  } else if (phase === 'count') {
    const c = await run('count');
    const tab = c.counted?.table as CountTable | undefined;
    log.push(`count ${c.ok} read ${c.counted?.read} tickets in ${Date.now() - t0} ms ${c.error ?? ''}`);
    if (tab) {
      const cells = analyse(tab);
      const hot = cells.filter((x) => x.state === 'hot').map((x) => `${x.row} ${x.col} (${x.a} of ${x.rowTotal}; ratio ${x.ratio?.toFixed(2)})`);
      log.push(`rows ${tab.rows.join(',')}; used ${tab.used}; hot: ${hot.join('; ')}; key ${cellKey('5.2', 'login loop').length > 0}`);
      log.push(`PASS_COUNT=${tab.used === 424 && hot.length === 1}`);
    }
  } else if (phase === 'remove') {
    let last: any;
    let n = 0;
    for (;;) {
      last = await run('removeStep');
      n++;
      log.push(`removeStep ${n}: ok ${last.ok} done ${last.done} removed ${last.removedIssues} work items, left ${last.left} (${Date.now() - t0} ms) ${last.error ?? ''}`);
      if (!last.ok || last.done || Date.now() - t0 > 38000) break;
    }
    const after = await run('getState');
    log.push(`ledger ${after.state?.ledger === null ? 'gone' : 'still there'}; PASS_REMOVE=${!!last.done && last.removedIssues === 424 && after.state?.ledger === null}`);
  } else {
    const st = await run('getState');
    log.push(`state ok ${st.ok}; ledger items ${st.state?.ledger?.items?.length ?? 0}`);
  }
  console.log(`SELFCHECK ${phase} ${log.join(' | ')}`);
  return { statusCode: 200, headers: { 'Content-Type': ['text/plain'] }, body: log.join(' | ') };
}

export const __test = { handlers };
