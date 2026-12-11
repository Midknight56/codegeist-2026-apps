import { savedProduct } from '@cg/engine-support-clock/fixtures';
import * as ResolverModule from '@forge/resolver';
import api, { route, fetch as forgeFetch, privacy } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash, timingSafeEqual } from 'node:crypto';
import * as Rovo from './rovo';
import { listStore } from './store';
import { FAIR_USE_GB_SECONDS, FAIR_USE_MESSAGE } from './fairuse';
import { bulkCreate, refusedLine } from './bulk';
import { applyUpgrade, confirmUpgrade, accountsStored, createEolClient, DEFAULT_SETTINGS, EolError, makeException, updateAccounts, evaluate, isIsoDate, planWorkItems, workItemText, requestException as checkException, type Product, type CacheEntry, type CacheStore, type Component } from '@cg/engine-support-clock';
import { createMeter, gbSeconds, SAMPLE_LABEL, SAMPLE_PROPERTY } from '@cg/kit';

// ---- the Resolver class, whichever way the bundle hands it over ----
const RM: any = ResolverModule;
const ResolverClass: new () => { define(name: string, fn: (req: any) => unknown): void; getDefinitions(): unknown } =
  typeof RM === 'function' ? RM : typeof RM.default === 'function' ? RM.default : RM.default?.default ?? RM.Resolver;
const resolver = new ResolverClass();

/** Who a call runs as. A screen call is always 'user' (Jira checks what that person may see). Only the self test passes 'app', and it passes it down, never sets it. */
type Who = 'user' | 'app';
interface Req { payload?: any; context?: any }
type Handler = (req: Req, who: Who, ns: string) => Promise<any>;
const handlers: Record<string, (req: Req, who?: Who, ns?: string) => Promise<any>> = {};

const MEMORY_MB = 256;
const meter = createMeter(
  { get: async (k) => (await kvs.get(k)) as number | undefined, set: async (k, v) => { await kvs.set(k, v); } },
  { gbSecondsPerMonth: FAIR_USE_GB_SECONDS },
);
const NAMES = ['components', 'settings'] as const;
/** Settings that change what the app does for everyone. The rest (the "as of" day, the first run) any person may change. */
const ADMIN_FIELDS = ['leadDays', 'exceptionMaxDays', 'projectKey', 'autoOpen', 'ownerProjects'];

/** The handlers as written: a run that is already charged calls these, so nothing is counted twice. */
const bare: Record<string, Handler> = {};
const define = (name: string, fn: Handler) => {
  bare[name] = fn;
  const run = async (req: Req, who: Who = 'user', ns = '') => {
    const t0 = Date.now();
    try {
      // past the month's fair use nothing is read or written outside the app's storage: the screen shows the one line
      if (!(await meter.check()).ok) return { ok: false, error: FAIR_USE_MESSAGE, over: true };
      return { ok: true, ...(await fn(req, who, ns)) };
    } catch (e) {
      console.log(`${name} failed: ${String((e as Error).message ?? e).slice(0, 300)}`);
      return { ok: false, error: String((e as Error).message ?? e), kind: e instanceof EolError ? e.kind : undefined };
    } finally {
      await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 1).catch(() => {});
    }
  };
  handlers[name] = run;
  resolver.define(name, (req: Req) => run(req)); // a screen call: always 'user', never a namespace
};

const who$ = (who: Who) => (who === 'app' ? api.asApp() : api.asUser());
type Rt = ReturnType<typeof route>;
/** The bulk create with its answer kept whole: a refusal is read, not thrown away. */
const sendBulk = (who: Who) => (issueUpdates: unknown[]) => raw(who, 'POST', route`/rest/api/3/issue/bulk`, { issueUpdates });
async function raw(who: Who, method: string, rt: Rt, body: unknown) {
  const res = await who$(who).requestJira(rt, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, text: await res.text() };
}
async function jira(who: Who, method: string, rt: Rt, body?: unknown) {
  const res = await who$(who).requestJira(rt, {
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

/** The caller is a Jira administrator. Asked of Jira, as the person, on every call (a hidden button is not a check). */
async function isAdmin(who: Who): Promise<boolean> {
  if (who === 'app') return true; // only the self test runs as the app, and it is its own caller
  const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return !!r?.permissions?.ADMINISTER?.havePermission;
}
async function requireAdmin(who: Who, what: string) {
  if (!(await isAdmin(who))) throw new Error(`Only a Jira administrator may ${what}.`);
}
async function me(who: Who): Promise<{ accountId: string; displayName: string }> {
  if (who === 'app') return { accountId: 'app', displayName: 'self test' };
  const r = await jira('user', 'GET', route`/rest/api/3/myself`);
  return { accountId: String(r.accountId), displayName: String(r.displayName ?? r.accountId) };
}

const K = (ns: string, name: string) => `${ns}sc:${name}`;
async function state(ns: string, who: Who = 'user') {
  const out: Record<string, unknown> = {};
  const list = await lists.read<Component>(K(ns, 'components'));
  out.components = list.length ? list : null;
  out.settings = (await kvs.get(K(ns, 'settings'))) ?? null;
  out.workItems = (await kvs.get(K(ns, 'workitems'))) ?? {};
  out.rev = (await kvs.get(K(ns, 'rev'))) ?? 0;
  out.ledger = (await kvs.get(K(ns, 'ledger'))) ?? null;
  out.sample = (await kvs.get(`${ns}${SAMPLE_PROPERTY}`)) ?? null;
  const used = await meter.check();
  out.fairUse = { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth, ok: used.ok };
  return out;
}

/** The upgrade work items that are finished, so a component can be marked upgraded. Read as the person. */
async function doneItems(who: Who, map: Record<string, string>): Promise<string[]> {
  const keys = Object.values(map).filter((k) => /^[A-Z][A-Z0-9_]+-\d+$/.test(k)).slice(0, 500);
  const done: string[] = [];
  for (let i = 0; i < keys.length; i += 100) {
    try {
      const r = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `key in (${keys.slice(i, i + 100).join(',')}) AND statusCategory = Done`, fields: ['summary'], maxResults: 100 });
      done.push(...(r.issues ?? []).map((x: { key: string }) => x.key));
    } catch { /* one batch that cannot be read marks nothing done */ }
  }
  return done;
}
/** The panel on an upgrade work item. The key comes from where the panel is, never from the screen. */
/** The file check on screen: the same code a coding agent calls, as the person, and nothing is saved. */
define('checkFile', async (req) => {
  const out = await Rovo.checkAFile(rovoDeps, req.payload ?? {});
  if (!out.startsWith('{')) throw new Error(out.replace(/^Not read\. /, ''));
  return { result: JSON.parse(out) };
});

/**
 * "Upgraded", pressed on the work item itself. The component is the one that work item was opened for, from where the panel
 * is; the release must still be in support, and the day is the server's.
 */
define('upgradeFromPanel', async (req, who, ns) => {
  const key = String(req.context?.extension?.issue?.key ?? '');
  const map = ((await kvs.get(K(ns, 'workitems'))) ?? {}) as Record<string, string>;
  const id = Object.keys(map).find((x) => map[x] === key);
  const list = await lists.read<Component>(K(ns, 'components'));
  const c = id ? list.find((x) => x.id === id) : undefined;
  if (!c) throw new Error('Support Clock did not open this work item.');
  await jira(who, 'GET', route`/rest/api/3/issue/${key}?fields=summary`); // only for a person who can see it
  const settings = ((await kvs.get(K(ns, 'settings'))) ?? {}) as { sample?: boolean; asOf?: string };
  const day = (settings.sample && settings.asOf) || new Date().toISOString().slice(0, 10);
  const product = (settings.sample && savedProduct(c.product)) || (await eol.product(c.product)).data;
  const r = confirmUpgrade(product, String(req.payload?.version ?? '').slice(0, 40), day, { paidExtended: c.paidExtended });
  if (!r.ok) throw new Error(`Not saved. ${r.reason}`);
  const next = applyUpgrade(c, r.release, day);
  next.history = [...(c.history ?? (c.decision ? [c.decision] : [])), next.decision!].slice(-30);
  await markOpenable(who, [c], [next], (await kvs.get(K(ns, 'settings'))) ?? {});
  await lists.write(K(ns, 'components'), list.map((x) => (x.id === c.id ? next : x)));
  await kvs.set(K(ns, 'rev'), (((await kvs.get(K(ns, 'rev'))) as number | undefined) ?? 0) + 1);
  delete map[c.id]; // a new release gets its own work item when its time comes
  await kvs.set(K(ns, 'workitems'), map);
  return { release: r.release.name };
});

define('getPanel', async (req, who, ns) => {
  const key = String(req.context?.extension?.issue?.key ?? '');
  const map = ((await kvs.get(K(ns, 'workitems'))) ?? {}) as Record<string, string>;
  const id = Object.keys(map).find((x) => map[x] === key);
  const c = id ? (await lists.read<Component>(K(ns, 'components'))).find((x) => x.id === id) : undefined;
  if (!c) return { component: null };
  await jira(who, 'GET', route`/rest/api/3/issue/${key}?fields=summary`); // only for a person who can see it
  const { requestedById: _a, ...request } = (c.request ?? {}) as Record<string, unknown>;
  const decision = c.decision?.kind === 'exception' ? (({ approverId: _id, approverReadAt: _at, ...rest }) => rest)(c.decision) : c.decision;
  return { component: { ...c, decision, history: undefined, request: c.request ? request : undefined }, settings: (await kvs.get(K(ns, 'settings'))) ?? null };
});

define('getState', async (_req, who, ns) => {
  const out = await state(ns, who);
  out.doneItems = await doneItems(who, (out.workItems ?? {}) as Record<string, string>);
  const admin = who === 'app' ? null : await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`).catch(() => null);
  out.isAdmin = who === 'app' || !!admin?.permissions?.ADMINISTER?.havePermission;
  return { state: out };
});

const lists = listStore(kvs);

/** Anyone who sees the list may ask; only an administrator's approval holds anything. */
define('requestException', async (req, who, ns) => {
  const { id, reason, until } = req.payload ?? {};
  const list = await lists.read<Component>(K(ns, 'components'));
  const c = list.find((x) => x.id === id);
  if (!c) throw new Error('That entry is not on the list any more.');
  if (c.request) throw new Error(`An exception for ${c.name} is already waiting for an administrator.`);
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get(K(ns, 'settings'))) as object | undefined) ?? {}) };
  const today = new Date().toISOString().slice(0, 10);
  const day = (settings as { sample?: boolean; asOf?: string }).sample ? (settings as { asOf?: string }).asOf ?? today : today;
  const r = checkException({ componentId: c.id, reason: String(reason ?? '').slice(0, 600), decidedAt: day, until: String(until ?? '') }, settings);
  if (!r.ok) throw new Error(r.refusal);
  const person = await me(who);
  c.request = { ...r.request, requestedBy: person.displayName, requestedById: person.accountId, requestedByReadAt: new Date().toISOString() };
  await lists.write(K(ns, 'components'), list);
  await kvs.set(K(ns, 'rev'), (((await kvs.get(K(ns, 'rev'))) as number | undefined) ?? 0) + 1);
  return {};
});

const isSampleId = (id: string) => /^c\d\d$/.test(id);

/** The words of an entry that its work item would carry. */
const wordsOf = (c: Component) => JSON.stringify([c.name, c.product, c.version, c.release ?? null, c.owner ?? null]);
/**
 * The daily run creates work items as the app, so it takes an entry only when whoever last entered its words may create
 * work items where they would go. No clear yes is a no, and a screen's own word is not taken. `all`: an administrator
 * switched the daily run on, so the list as it stands is theirs to clear.
 */
async function markOpenable(who: Who, before: Component[], list: Component[], settings: { projectKey?: string; ownerProjects?: Record<string, string> }, all = false) {
  const asked = new Map<string, Promise<boolean>>();
  const may = (key: string) => {
    if (who === 'app') return Promise.resolve(true);
    if (!asked.has(key)) {
      asked.set(key, jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${key}&permissions=CREATE_ISSUES`)
        .then((r) => r?.permissions?.CREATE_ISSUES?.havePermission === true, () => false));
    }
    return asked.get(key)!;
  };
  const old = new Map(before.map((c) => [c.id, c]));
  for (const c of list) {
    const o = old.get(c.id);
    if (!all && o && wordsOf(o) === wordsOf(c)) { if (o.mayOpen) c.mayOpen = true; else delete c.mayOpen; continue; }
    const key = settings.ownerProjects?.[c.owner ?? ''] || settings.projectKey;
    if (key && (await may(key))) c.mayOpen = true; else delete c.mayOpen;
  }
}

define('save', async (req, who, ns) => {
  const { name, value } = req.payload ?? {};
  if (!(NAMES as readonly string[]).includes(name)) throw new Error(`Unknown store name: ${name}`);
  if (name === 'settings') {
    // lead times, the exception limit and the project for work items are for an administrator; the "as of" day is a view
    // a site that never saved settings has the defaults, and sending those back changes nothing
    const full = (v: unknown) => { const s = (v ?? {}) as { leadDays?: object }; return { ...DEFAULT_SETTINGS, ...s, leadDays: { ...DEFAULT_SETTINGS.leadDays, ...(s.leadDays ?? {}) } } as Record<string, unknown>; };
    const old = full(await kvs.get(K(ns, 'settings')));
    const next = full(value);
    if (ADMIN_FIELDS.some((f) => JSON.stringify(old[f]) !== JSON.stringify(next[f]))) await requireAdmin(who, 'change the settings');
    await kvs.set(K(ns, 'settings'), value);
    // switched on, or pointed somewhere else, by an administrator: the list as it stands is cleared in their name
    if (next.autoOpen && ['autoOpen', 'projectKey', 'ownerProjects'].some((f) => JSON.stringify(old[f]) !== JSON.stringify(next[f]))) {
      const list = await lists.read<Component>(K(ns, 'components'));
      await markOpenable(who, list, list, next as { projectKey?: string; ownerProjects?: Record<string, string> }, true);
      if (list.length) await lists.write(K(ns, 'components'), list);
    }
    return {};
  }
  // components: an exception is a decision of an administrator, and the approver is who the server says it is (never typed text)
  const incoming = (Array.isArray(value) ? value : []) as Component[];
  // a screen left open must not wipe what was added meanwhile: a save names the number of the list it was made from
  const rev = ((await kvs.get(K(ns, 'rev'))) as number | undefined) ?? 0;
  if (req.payload?.rev !== rev) throw new Error('The list changed since you opened it. It is loaded again: make your change once more.');
  const before = (await lists.read<Component>(K(ns, 'components')));
  const old = new Map(before.map((c) => [c.id, c]));
  const changedException = (c: Component) => {
    const d = c.decision;
    if (d?.kind !== 'exception') return false;
    const o = old.get(c.id)?.decision;
    return !(o?.kind === 'exception' && o.reason === d.reason && o.until === d.until); // the day of a decision is not the screen's to say
  };
  // the day of a decision is the server's: a screen looking at another day cannot stretch a limit or back date anything
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get(K(ns, 'settings'))) as object | undefined) ?? {}) } as typeof DEFAULT_SETTINGS & { sample?: boolean; asOf?: string };
  const day = (settings.sample && settings.asOf) || new Date().toISOString().slice(0, 10);
  if (incoming.some(changedException)) {
    await requireAdmin(who, 'approve an exception');
    for (const c of incoming) if (changedException(c) && c.decision?.kind === 'exception') c.decision = { ...c.decision, decidedAt: day };
    // the screen checks these too; the server does not take its word
    for (const c of incoming) {
      if (!changedException(c) || c.decision?.kind !== 'exception') continue;
      const checked = makeException({ reason: String(c.decision.reason ?? ''), approver: 'pending', decidedAt: String(c.decision.decidedAt ?? ''), until: String(c.decision.until ?? '') }, settings);
      if (!checked.ok) throw new Error(checked.refusal);
    }
    const person = await me(who);
    for (const c of incoming) {
      if (changedException(c) && c.decision?.kind === 'exception') {
        c.decision = { ...c.decision, approver: person.displayName, approverId: person.accountId, approverReadAt: new Date().toISOString() };
      }
    }
  }
  // an exception that was there before cannot be rewritten by a client
  for (const c of incoming) {
    const o = old.get(c.id)?.decision;
    if (o?.kind === 'exception' && c.decision?.kind === 'exception' && !changedException(c)) c.decision = o;
  }
  // a date typed by a person stands only with a real day and a place it came from
  for (const c of incoming) {
    if (!c.typedDate || JSON.stringify(c.typedDate) === JSON.stringify(old.get(c.id)?.typedDate)) continue;
    if (!isIsoDate(c.typedDate.date)) throw new Error('Not saved. The date must be a real day like 2027-03-31.');
    if (!/^https?:\/\/\S+\.\S+/.test(String(c.typedDate.source))) throw new Error('Not saved. Give the web address where the date comes from.');
  }
  // a retirement is dated by the server too
  for (const c of incoming) {
    if (c.decision?.kind !== 'retired' || old.get(c.id)?.decision?.kind === 'retired') continue;
    c.decision = { ...c.decision, date: day };
  }
  // "upgraded" stands only for a release that is still in support
  for (const c of incoming) {
    if (c.decision?.kind !== 'upgraded' || JSON.stringify(c.decision) === JSON.stringify(old.get(c.id)?.decision)) continue;
    const product = (settings.sample && savedProduct(c.product)) || (await eol.product(c.product)).data;
    const r = confirmUpgrade(product, c.decision.toRelease, day, { paidExtended: c.paidExtended });
    if (!r.ok) throw new Error(`Not saved. ${r.reason}`);
    c.decision = { ...c.decision, date: day };
  }
  // a product that is new here must be a name of the public list, so no free text ever leaves for it
  const fresh = [...new Set(incoming.filter((c) => old.get(c.id)?.product !== c.product).map((c) => String(c.product)))];
  if (fresh.length) {
    const names = new Set((await eol.products()).data.map((x) => x.name));
    const bad = fresh.find((x) => !names.has(x));
    if (bad !== undefined) throw new Error(`"${bad.slice(0, 60)}" is not in the public list, so it is not stored.`);
  }
  // a waiting request keeps what was asked and by whom; only an administrator takes it away
  // a name or an account id on a request comes from the server only, never from a screen
  for (const c of incoming) {
    const o = old.get(c.id);
    if (!c.request) continue;
    if (o?.request) c.request = o.request;
    else { delete c.request.requestedBy; delete c.request.requestedById; delete c.request.requestedByReadAt; }
  }
  if (before.some((o) => o.request && incoming.some((c) => c.id === o.id && !c.request))) await requireAdmin(who, 'decide on an exception request');
  const now = new Map(incoming.map((c) => [c.id, c]));
  // deleting what an exception or a request holds is a decision of an administrator
  if (before.some((o) => !now.has(o.id) && (o.decision?.kind === 'exception' || o.request))) await requireAdmin(who, 'delete a component that an exception holds');
  // the history is the server's: every decision a component has had stays, whatever the screen sends
  for (const c of incoming) {
    const o = old.get(c.id);
    const past = o?.history ?? (o?.decision ? [o.decision] : []);
    const changed = c.decision && JSON.stringify(c.decision) !== JSON.stringify(o?.decision);
    const history = changed ? [...past, c.decision!] : past;
    c.history = history.length ? history.slice(-30) : undefined;
  }
  await markOpenable(who, before, incoming, settings as { projectKey?: string; ownerProjects?: Record<string, string> });
  // ids only, never a person or what was typed: which new entries the daily run may open by itself
  const added = incoming.filter((c) => !old.has(c.id));
  if (added.length) console.log(`SAVE new entries: ${added.slice(0, 5).map((c) => `${c.id} mayOpen=${c.mayOpen === true}`).join(', ')}${added.length > 5 ? ` and ${added.length - 5} more` : ''}`);
  await lists.write(K(ns, 'components'), incoming);
  await kvs.set(K(ns, 'rev'), rev + 1);
  // a deleted or upgraded component forgets its old work item, so a new one can be opened when its time comes
  const map = ((await kvs.get(K(ns, 'workitems'))) ?? {}) as Record<string, string>;
  const stale = before.filter((o) => { const c = now.get(o.id); return o.id in map && (!c || c.release !== o.release); });
  if (stale.length) {
    for (const o of stale) delete map[o.id];
    await kvs.set(K(ns, 'workitems'), map);
  }
  return { rev: rev + 1 };
});

// The cache of the public list lives in the app's own storage, so one product is read at most once a day.
const cache: CacheStore = {
  get: async (k) => (await kvs.get(`eol:${k}`)) as CacheEntry | undefined,
  set: async (k, e) => { try { await kvs.set(`eol:${k}`, e); } catch { /* a value over the size limit is simply not cached */ } },
};
const eol = createEolClient({ cache, fetch: forgeFetch as unknown as typeof fetch });

define('eolProduct', async (req) => {
  const slug = String(req.payload?.slug ?? '');
  if (!/^[a-z0-9][a-z0-9.\-_]*$/i.test(slug)) throw new Error('That is not a product name in the public list.');
  // only a name that is in the public list leaves for the public list
  const index = (await eol.products()).data;
  if (!index.some((p) => p.name === slug)) throw new Error('That is not a product name in the public list.');
  const r = await eol.product(slug);
  return { product: r.data, readAt: r.readAt, from: r.from, warning: r.warning, url: r.url, renamedTo: r.renamedTo };
});

define('eolIndex', async () => {
  const r = await eol.products();
  return { index: r.data, readAt: r.readAt, from: r.from, warning: r.warning };
});

// ---------- an empty site: the app can make a project for its sample, and removes only that one ----------
const PROJECT_TRIES = [['SCDEMO', 'Support Clock starter'], ['SCDEMO2', 'Support Clock starter 2'], ['SCDEMO3', 'Support Clock starter 3'], ['SCDEMO4', 'Support Clock starter 4'], ['SCDEMO5', 'Support Clock starter 5'], ['SCDEMO6', 'Support Clock starter 6'], ['SCDEMO7', 'Support Clock starter 7'], ['SCDEMO8', 'Support Clock starter 8'], ['SCDEMO9', 'Support Clock starter 9']];
async function isSiteAdmin(who: Who) {
  if (who === 'app') return true;
  const g = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return !!g?.permissions?.ADMINISTER?.havePermission;
}
define('createSampleProject', async (_req, who, ns) => {
  if (!(await isSiteAdmin(who))) throw new Error('Only a Jira administrator may create a project.');
  const mark = (await kvs.get(K(ns, 'sampleProject'))) as { key?: string; id?: string } | undefined;
  const person = await jira(who, 'GET', route`/rest/api/3/myself`);
  let last = 'No free project key was found.';
  for (const [key, name] of PROJECT_TRIES) {
    let existing: any = null;
    try { existing = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
    if (existing) { if (mark?.key === key && String(existing.id) === String(mark.id)) return { key, made: false }; continue; }
    try {
      const made = await jira(who, 'POST', route`/rest/api/3/project`, { key, name, projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', leadAccountId: person.accountId, assigneeType: 'UNASSIGNED' });
      await kvs.set(K(ns, 'sampleProject'), { key, id: String(made.id) });
      return { key, made: true };
    } catch (e) { if ((e as { status?: number }).status !== 400) throw e; last = (e as Error).message; }
  }
  throw new Error(last);
});

// ---------- From the graph: the teams of the person who looks; the project lead when the graph says nothing ----------
const TEAMS_QUERY = `query midknight_supportClockTeams($userId: ID!) { atlassianUserInTeams(userId: $userId, first: 10) { edges { node { ... on AtlassianTeam { id displayName } } } } }`;
define('getTeams', async (req, who) => {
  const accountId = String(req.context?.accountId ?? '');
  const projectKey = String(req.payload?.projectKey ?? '').replace(/[^A-Z0-9_]/gi, '');
  let teams: string[] = [];
  let error: string | null = null;
  try {
    const res = await (api.asUser() as any).requestTeamworkGraph(TEAMS_QUERY, { userId: `ari:cloud:identity::user/${accountId}` });
    const j: any = await res.json();
    if (j?.errors?.length) error = String(j.errors[0].message).slice(0, 160);
    else teams = (j?.data?.atlassianUserInTeams?.edges ?? []).map((e: any) => e?.node?.displayName).filter(Boolean);
  } catch (e) { error = String((e as Error).message ?? e).slice(0, 160); }
  if (teams.length) return { from: 'graph', teams, lead: null, couldNotRead: null };
  let lead: string | null = null;
  if (projectKey) { try { lead = (await jira(who, 'GET', route`/rest/api/3/project/${projectKey}`))?.lead?.displayName ?? null; } catch { /* no lead to show */ } }
  // the gateway's own words never reach a person
  const failed = `Could not read: teams. ${lead ? 'The app shows the project lead instead.' : 'There is no project lead to show.'}`;
  return { from: 'fallback', teams: [], lead, couldNotRead: error ? failed : 'No team was read from the graph (a missing permission also reads as empty).' };
});

define('getProjects', async (_req, who) => {
  const r = await jira(who, 'GET', route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
  return { projects: (r.values ?? []).map((p: any) => ({ key: p.key, name: p.name, style: p.style })) };
});

const adf = (text: string) => ({
  type: 'doc', version: 1,
  content: text.split('\n').map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })),
});

type Ledger = { app: string; loadedAt: string; items: { kind: string; id: string }[] };

// One work item per component, never two: the map of component to work item is checked here as well.
// Only work items made for the SAMPLE enter the removal ledger, and each carries the sample label.
// A project the app made gives its maker no right to delete single work items in it (seen on a live site on 8 Dec 2026:
// a Jira administrator, DELETE_ISSUES false). So a sample is never put where it could not be taken out again, and the
// starter project is removed whole, which a Jira administrator may do. Nobody's rights are changed.
const FORGET = 'Press "Forget the starter data" to take it out of the app. Its work items stay in Jira.';
async function requireRemovable(who: Who, ns: string, key: string) {
  if (who === 'app' || ((await kvs.get(K(ns, 'sampleProject'))) as { key?: string } | undefined)?.key === key) return;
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
  const mark = (await kvs.get(K(ns, 'sampleProject'))) as { key?: string; id?: string } | undefined;
  if (!key || mark?.key !== key) return false;
  let proj: any = null;
  try { proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
  if (!proj || String(proj.id) !== String(mark.id) || !(await isSiteAdmin(who))) return false;
  if (!(await onlyOurs(who, key, own))) return false;
  await jira(who, 'DELETE', route`/rest/api/3/project/${key}?enableUndo=true`);
  await kvs.delete(K(ns, 'sampleProject'));
  return true;
}

/** A project in the trash, or never there, is said plainly before anything is written. */
async function requireProject(who: Who, key: string) {
  let proj: any = null;
  try { proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
  if (!proj || proj.deleted || proj.archived) throw new Error(`The project ${key} is not there any more. Choose another project, or use "Create a starter project and load it".`);
  return proj;
}

/** Asked before the sample writes anything, so a refusal leaves nothing half loaded. */
define('checkSampleProject', async (req, who, ns) => {
  await requireAdmin(who, 'load the sample'); // the sample writes the settings, which only an administrator may
  await requireProject(who, String(req.payload?.projectKey ?? ''));
  await requireRemovable(who, ns, String(req.payload?.projectKey ?? ''));
  return {};
});

define('createWorkItems', async (req, who, ns) => {
  const { projectKey, items, sample } = req.payload ?? {};
  if (!projectKey || !Array.isArray(items)) throw new Error('A project and a list of work items are needed.');
  const map = ((await kvs.get(K(ns, 'workitems'))) ?? {}) as Record<string, string>;
  const todo = items.filter((i: any) => i?.componentId && !(i.componentId in map)) as { componentId: string; summary: string; description: string }[];
  if (!todo.length) return { created: 0, map };
  if (req.payload?.sample === true) await requireRemovable(who, ns, String(req.payload?.projectKey ?? ''));
  const ledger = sample === true ? (((await kvs.get(K(ns, 'ledger'))) ?? { app: 'support-clock', loadedAt: new Date().toISOString(), items: [] }) as Ledger) : null;
  if (ledger) {
    // marked here, before anything that can fail, so what was written can always be removed
    await kvs.set(K(ns, 'ledger'), ledger);
    await kvs.set(`${ns}${SAMPLE_PROPERTY}`, { app: 'support-clock', loadedAt: ledger.loadedAt, projectKey });
  }
  // an owner with a project of their own gets the work item there; the sample stays in its one project
  const owners = (((await kvs.get(K(ns, 'settings'))) as { ownerProjects?: Record<string, string> } | undefined)?.ownerProjects) ?? {};
  const owned = ledger || !Object.keys(owners).length ? new Map<string, string>() : new Map((await lists.read<Component>(K(ns, 'components'))).map((c) => [c.id, c.owner ?? '']));
  const where = (id: string) => owners[owned.get(id) ?? ''] || String(projectKey);
  const chunks: typeof todo[] = [];
  const replies: Awaited<ReturnType<typeof bulkCreate>>[] = [];
  for (const target of [...new Set(todo.map((i) => where(i.componentId)))]) {
    const proj = await jira(who, 'GET', route`/rest/api/3/project/${target}`);
    const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
    if (!type) throw new Error(`The project ${target} has no work item type we can use.`);
    const here = todo.filter((i) => where(i.componentId) === target);
    const parts: typeof todo[] = [];
    for (let i = 0; i < here.length; i += 16) parts.push(here.slice(i, i + 16));
    chunks.push(...parts);
    replies.push(...(await Promise.all(parts.map((c) => bulkCreate(sendBulk(who), c.map((it) => ({
      fields: { project: { key: target }, issuetype: { id: type.id }, summary: it.summary, description: adf(it.description), labels: [...(sample === true ? [SAMPLE_LABEL] : []), `sc-${it.componentId}`] },
    })))))));
  }
  let created = 0;
  replies.forEach((r, c) => {
    r.made.forEach((made, j) => {
      if (!made) return;
      map[chunks[c][j].componentId] = made.key;
      ledger?.items.push({ kind: 'issue', id: String(made.id) });
      created++;
    });
  });
  await kvs.set(K(ns, 'workitems'), map);
  if (ledger) await kvs.set(K(ns, 'ledger'), ledger);
  const refused = replies.reduce((n, r) => n + r.refused, 0);
  if (refused) throw new Error(refusedLine(refused, replies.find((r) => r.refused)!.reason));
  return { created, map };
});

/** Removing the sample is for the person who may administer the project it was written to, or a Jira administrator. */
async function requireSiteAdmin(who: Who, what: string) {
  if (who === 'app') return;
  const g = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (!g?.permissions?.ADMINISTER?.havePermission) throw new Error(`Only a Jira administrator may ${what}.`);
}

async function requireProjectOrAdmin(who: Who, projectKey?: string) {
  if (who === 'app') return;
  if (await isAdmin('user')) return;
  if (projectKey) {
    const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=ADMINISTER_PROJECTS`);
    if (r?.permissions?.ADMINISTER_PROJECTS?.havePermission) return;
  }
  throw new Error('Only a Jira administrator or an administrator of that project may remove the sample.');
}

// Removes only what the sample made: the work items in the ledger that still carry the sample label, the sample's own
// components, and the work item links of those components. A person's own components and settings stay.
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

/**
 * A starter project gives its maker no right to delete single work items. When the project also holds something the sample
 * did not make, the project is kept, and the sample's own items are deleted by the app, which the project's own permission
 * scheme allows. Only for a Jira administrator, only in the project the app made, and only an item that is still in it and
 * still carries the sample label. Nobody's rights are changed.
 */
function ownItemRemover(who: Who, ns: string, key: string) {
  let mine: Promise<boolean> | undefined;
  const inOwnStarter = () => (mine ??= (async () => {
    const mark = (await kvs.get(K(ns, 'sampleProject'))) as { key?: string; id?: string } | undefined;
    if (!key || mark?.key !== key || !(await isSiteAdmin(who))) return false;
    const proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`);
    return String(proj?.id) === String(mark!.id);
  })().catch(() => false));
  /** true when the item is gone */
  return async (id: string): Promise<boolean> => {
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
}

define('removeSample', async (req, who, ns) => {
  const sample = await kvs.get(`${ns}${SAMPLE_PROPERTY}`);
  if (!sample) throw new Error('No sample is loaded here.');
  await requireProjectOrAdmin(who, (sample as { projectKey?: string }).projectKey);
  const ledger = ((await kvs.get(K(ns, 'ledger'))) ?? { items: [] }) as Ledger;
  const removed: string[] = [];
  const failed: string[] = [];
  const ids = ledger.items.filter((x) => x.kind === 'issue').map((x) => x.id);
  const forget = req.payload?.forget === true; // out of the app only: nothing in Jira is touched
  const whole = !forget && (await removeStarter(who, ns, String((sample as { projectKey?: string }).projectKey ?? ''), { issues: ids }));
  if (whole) removed.push(...ids);
  const removeOwn = ownItemRemover(who, ns, String((sample as { projectKey?: string }).projectKey ?? ''));
  for (let i = 0; !forget && !whole && i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    // delete only an item that still carries the sample label
    const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `id in (${batch.join(',')}) AND labels = "${SAMPLE_LABEL}"`, fields: ['summary'], maxResults: 100 });
    const labelled = new Set(((found.issues ?? []) as { id: string }[]).map((x) => String(x.id)));
    await addLagging(who, batch, labelled);
    for (const id of batch) if (!labelled.has(id)) removed.push(id); // gone, or no longer ours: nothing to delete
    const own = batch.filter((id) => labelled.has(id));
    for (let k = 0; k < own.length; k += 12) {
      await Promise.all(own.slice(k, k + 12).map(async (id) => {
        try { await jira(who, 'DELETE', route`/rest/api/3/issue/${id}?deleteSubtasks=true`); removed.push(id); } catch (e) {
          const status = (e as { status?: number }).status;
          if (status === 404 || (status === 403 && (await removeOwn(id)))) removed.push(id); else failed.push(`${id} (${(e as Error).message})`);
        }
      }));
    }
  }
  let sampleProject: 'removed' | 'kept' | 'kept-admin' | undefined = whole ? 'removed' : undefined;
  const comps = await lists.read<Component>(K(ns, 'components'));
  const sampleComps = comps.filter((c) => isSampleId(c.id));
  if (!failed.length) {
    const keep = comps.filter((c) => !isSampleId(c.id));
    if (keep.length) await lists.write(K(ns, 'components'), keep); else await lists.write(K(ns, 'components'), []);
    const map = ((await kvs.get(K(ns, 'workitems'))) ?? {}) as Record<string, string>;
    // by the id, not by the list: a sample component the person deleted must not leave its work item note behind
    for (const id of Object.keys(map)) if (isSampleId(id)) delete map[id];
    await kvs.set(K(ns, 'workitems'), map);
    const settings = ((await kvs.get(K(ns, 'settings'))) ?? null) as Record<string, unknown> | null;
    if (settings) {
      delete settings.sample; delete settings.asOf;
      if (!keep.length) {
        delete settings.started;
        if (settings.projectKey === (sample as { projectKey?: string }).projectKey) delete settings.projectKey;
      }
      await kvs.set(K(ns, 'settings'), settings);
    }
    await kvs.delete(K(ns, 'ledger'));
    await kvs.delete(`${ns}${SAMPLE_PROPERTY}`);
    // the project the sample made goes too, only when nothing of a person is in it
    const mark = (await kvs.get(K(ns, 'sampleProject'))) as { key?: string; id?: string } | undefined;
    if (!forget && !whole && mark?.key) {
      let proj: any = null;
      try { proj = await jira(who, 'GET', route`/rest/api/3/project/${mark.key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
      if (!proj || String(proj.id) !== String(mark.id)) await kvs.delete(K(ns, 'sampleProject')); // gone, or another project took the key: not ours
      else {
        if (!(await onlyOurs(who, mark.key, { issues: ids }))) sampleProject = 'kept';
        else if (!(await isSiteAdmin(who))) sampleProject = 'kept-admin';
        else {
          await jira(who, 'DELETE', route`/rest/api/3/project/${mark.key}?enableUndo=true`);
          await kvs.delete(K(ns, 'sampleProject'));
          sampleProject = 'removed';
        }
      }
    }
  }
  // a project that is gone cannot stay the place for work items
  if (sampleProject === 'removed') {
    const now = (await kvs.get(K(ns, 'settings'))) as Record<string, unknown> | undefined;
    if (now && now.projectKey === (sample as { projectKey?: string }).projectKey) { delete now.projectKey; await kvs.set(K(ns, 'settings'), now); }
  }
  return { sampleProject, removed, failed, forgot: forget, ...(failed.length ? { hint: FORGET } : {}), componentCount: sampleComps.length, ledger, state: await state(ns) };
});

export const handler = resolver.getDefinitions();

// ---------- Rovo actions and MCP tools: they read and write the same lists as the screens ----------
const rovoDeps: Rovo.Deps = {
  components: async () => await lists.read<Component>(K('', 'components')),
  saveComponents: async (list) => {
    await markOpenable('user', await lists.read<Component>(K('', 'components')), list, ((await kvs.get(K('', 'settings'))) as object | undefined) ?? {});
    await lists.write(K('', 'components'), list);
    await kvs.set(K('', 'rev'), (((await kvs.get(K('', 'rev'))) as number | undefined) ?? 0) + 1); // an open screen must read again
  },
  who: async () => {
    const r = await jira('user', 'GET', route`/rest/api/3/myself`);
    return { name: String(r?.displayName ?? 'someone'), id: String(r?.accountId ?? ''), at: new Date().toISOString() };
  },
  settings: async () => ({ ...DEFAULT_SETTINGS, ...(((await kvs.get(K('', 'settings'))) as object | undefined) ?? {}) }),
  index: async () => (await eol.products()).data,
  product: async (slug) => {
    const s = (await kvs.get(K('', 'settings'))) as { sample?: boolean } | undefined;
    const kept = s?.sample ? savedProduct(slug) : undefined;
    if (kept) return kept;
    return (await eol.product(slug)).data;
  },
  today: () => new Date().toISOString().slice(0, 10),
  newId: () => `u-${Date.now().toString(36)}`,
};
const action = (name: string, fn: (d: Rovo.Deps, input: any) => Promise<string>, write: boolean) => async (payload: any) => {
  const t0 = Date.now();
  let result = 'Not read.';
  const failed = write ? 'Not saved' : 'Not read';
  try {
    result = (await meter.check()).ok ? await fn(rovoDeps, payload ?? {}) : `${failed}. ${FAIR_USE_MESSAGE}`;
    return result;
  } catch (e) { return `${failed}. ${String((e as Error).message ?? e).slice(0, 200)}`; }
  finally {
    console.log(Rovo.logLine(name, result)); // so a call can be traced in forge logs
    await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 0).catch(() => {});
  }
};
export const proposeComponentAction = action('propose-component', Rovo.proposeComponent, true);
export const listEndingAction = action('list-ending', Rovo.listEnding, false);
export const draftUpgradeItemAction = action('draft-upgrade-item', Rovo.draftUpgradeItem, false);
export const requestExceptionAction = action('request-exception', Rovo.requestException, true);
export const supportStatusAction = action('support-status', Rovo.supportStatus, false);
export const componentsPastSupportAction = action('components-past-support', Rovo.componentsPastSupport, false);
export const daysLeftAction = action('days-left', Rovo.daysLeft, false);
export const openExceptionsAction = action('open-exceptions', Rovo.openExceptions, false);
export const checkAFileAction = action('check-a-file', Rovo.checkAFile, false);

// ---------------------------------------------------------------------------------------------------------------------
// DEV ONLY self check. Security rules (docs/BUILD.md): the secret is an encrypted environment variable sent in a header
// (never in the address), compared in constant time; nothing runs without it; it runs as the app only through a value
// passed down; it uses its own storage namespace and only touches what it makes and labels. `scripts/strip-selftest.mjs`
// removes this trigger from the manifest before a production deploy.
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
  const NS = 'st:';
  const run = (key: string, payload: unknown = {}) => handlers[key]({ payload, context: {} }, 'app', NS);
  const log: string[] = [];
  const t0 = Date.now();
  const s = await run('getState');
  const p = await run('eolProduct', { slug: 'nodejs' });
  const r20 = p?.product?.releases?.find((r: any) => r.name === '20');
  log.push(`getState ${s?.ok}`, `eolProduct ${p?.ok} (${p?.from})`, `nodejs 20 eolFrom ${r20?.eolFrom} isMaintained ${r20?.isMaintained}`);
  const bad = await run('eolProduct', { slug: 'no-such-product-zz' });
  log.push(`unknown product -> ${bad?.ok === false ? `refused (${bad.kind ?? 'not in the list'})` : 'NOT REFUSED'}`);
  await run('removeSample');
  await run('save', { name: 'components', value: [{ id: 'c01', name: 'x', product: 'nodejs', version: '20', matters: 'normal' }] });
  const items = Array.from({ length: 23 }, (_, i) => ({ componentId: `c${String(i + 1).padStart(2, '0')}`, summary: `Self check item ${i + 1}`, description: 'Line one. Line two.' }));
  const t1 = Date.now();
  const made = await run('createWorkItems', { projectKey: String(process.env.SELFCHECK_PROJECT), items, sample: true });
  log.push(`createWorkItems ${made?.ok} created ${made?.created} in ${Date.now() - t1} ms ${made?.error ?? ''}`);
  const again = await run('createWorkItems', { projectKey: String(process.env.SELFCHECK_PROJECT), items, sample: true });
  log.push(`second run created ${again?.created} (never two)`);
  const t2 = Date.now();
  const rm = await run('removeSample');
  log.push(`removeSample ${rm?.ok} removed ${rm?.removed?.length} failed ${rm?.failed?.length} in ${Date.now() - t2} ms ${rm?.error ?? ''}`);
  const after = await run('getState');
  log.push(`after removal: sample ${after?.state?.sample === null ? 'gone' : 'STILL THERE'}`);
  const pass = s?.ok && p?.ok && made?.created === 23 && again?.created === 0 && rm?.failed?.length === 0 && after?.state?.sample === null && bad?.ok === false;
  log.push(`PASS=${!!pass} total ${Date.now() - t0} ms`);
  console.log(`SELFCHECK ${log.join(' | ')}`);
  return { statusCode: 200, headers: { 'Content-Type': ['text/plain'] }, body: log.join(' | ') };
}

// exported for the tests of this file
export const __test = { handlers };

/**
 * Weekly, with no person: report the accounts whose names are stored. A closed account loses its name and id. A changed
 * account gets its name read again; when Jira cannot give it now, the next week tries again.
 */
export async function eraseClosedAccounts() {
  // this one runs past the fair use too: it takes a closed account's name out, which cannot wait for next month
  const t0 = Date.now();
  try { await eraseClosed(); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 0).catch(() => {}); }
}
async function eraseClosed() {
  const list = await lists.read<Component>(K('', 'components'));
  const accounts = accountsStored(list);
  const closed: string[] = [];
  const renamed = new Map<string, string>();
  const answer = accounts.length ? await privacy.reportPersonalData(accounts) : [];
  for (const a of answer) {
    if (a.status === 'closed') closed.push(a.accountId);
    else if (a.status === 'updated') {
      try {
        const u = await jira('app', 'GET', route`/rest/api/3/user?accountId=${a.accountId}`);
        if (u?.displayName) renamed.set(a.accountId, String(u.displayName));
      } catch { /* next week */ }
    }
  }
  // read the list again: a person may have saved while the report ran
  const now = await lists.read<Component>(K('', 'components'));
  const next = updateAccounts(now, closed, renamed, new Date().toISOString());
  if (!next.changed) return;
  await lists.write(K('', 'components'), next.list);
  await kvs.set(K('', 'rev'), (((await kvs.get(K('', 'rev'))) as number | undefined) ?? 0) + 1); // an open screen must read again
}

/**
 * Once a day, with no person, and only when an administrator switched it on: open the upgrade work item of every
 * component that reached its lead time. A component that already has one gets no second one. The starter entries are left
 * to their own button, so removing them leaves nothing behind.
 */
export async function dailyRun() {
  const t0 = Date.now();
  try {
    if ((await meter.check()).ok) await openDue();
    else console.log(`DAILY skipped: ${FAIR_USE_MESSAGE}`);
  } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 0).catch(() => {}); }
}
async function openDue() {
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get(K('', 'settings'))) as object | undefined) ?? {}) } as typeof DEFAULT_SETTINGS & { autoOpen?: boolean; projectKey?: string; sample?: boolean };
  const map = ((await kvs.get(K('', 'workitems'))) ?? {}) as Record<string, string>;
  const all = (await lists.read<Component>(K('', 'components'))).filter((c) => c.decision?.kind !== 'retired' && !(settings.sample && isSampleId(c.id)));
  const today = new Date().toISOString().slice(0, 10);
  // a run out exception is said on its work item whether or not work items are opened by themselves
  await remindEnded(all, map, today);
  if (!settings.autoOpen || !settings.projectKey) return;
  const comps = all.filter((c) => c.mayOpen === true && !(c.id in map));
  const products = await Rovo.readProducts(comps.map((c) => c.product), (slug) => eol.product(slug).then((r) => r.data));
  const need = planWorkItems(comps.map((c) => evaluate(c, products.get(c.product), today, settings)), map).slice(0, 40);
  if (!need.length) return;
  let r: { created?: number } | null = null;
  try { r = await bare.createWorkItems({ payload: { projectKey: settings.projectKey, items: need.map((i) => ({ componentId: i.component.id, ...workItemText(i, products.get(i.component.product)) })) }, context: {} }, 'app', ''); }
  catch (e) { console.log(`DAILY createWorkItems failed: ${String((e as Error).message ?? e).slice(0, 200)}`); }
  console.log(`DAILY opened ${r?.created ?? 0} of ${need.length}${r ? '' : ', refused'}`);
}

/**
 * The comment holds no words a person typed. Where a project has customers it is an internal note, so the app never starts
 * a message to a customer by itself; if Jira's answer does not say it is hidden from them, it is removed at once.
 */
async function sayEnded(key: string, until: string) {
  const item = await jira('app', 'GET', route`/rest/api/3/issue/${key}?fields=project`);
  const internal = !['software', 'business', 'product_discovery'].includes(String(item?.fields?.project?.projectTypeKey ?? ''));
  const made = await jira('app', 'POST', route`/rest/api/3/issue/${key}/comment`, {
    body: adf(`The exception ended on ${until}. What this work item is about is past its end of support again and needs an upgrade or a new decision in Support Clock.`),
    ...(internal ? { properties: [{ key: 'sd.public.comment', value: { internal: true } }] } : {}),
  });
  if (internal && made?.jsdPublic !== false) await jira('app', 'DELETE', route`/rest/api/3/issue/${key}/comment/${String(made?.id)}`);
}

/** A component with a work item whose exception has run out gets one comment there, once for each end date. */
async function remindEnded(all: Component[], map: Record<string, string>, today: string) {
  const said = ((await kvs.get(K('', 'reminded'))) ?? {}) as Record<string, string>;
  const due = all.filter((c) => c.decision?.kind === 'exception' && c.decision.until < today && map[c.id] && said[c.id] !== c.decision.until).slice(0, 20);
  for (const c of due) {
    const until = (c.decision as { until: string }).until;
    try {
      await sayEnded(map[c.id], until);
      said[c.id] = until;
    } catch (e) { console.log(`DAILY could not comment on ${map[c.id]}: ${String((e as Error).message).slice(0, 150)}`); }
  }
  if (due.length) await kvs.set(K('', 'reminded'), said);
}
