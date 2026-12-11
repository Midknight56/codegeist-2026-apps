import * as ResolverModule from '@forge/resolver';
import api, { route, fetch as forgeFetch, privacy } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { removedButListed,
  analyse, carried, listedMalware, accountsStored, forgetAccounts, readAtOf, renameAccounts, capFindings, approve, refuse, record, isApproved, createRegistry, validName, validVersion, RegistryError, needsReason,
  type Approval, type Check,
  isExample, EXAMPLES,
} from '@cg/engine-before-install';
import { gardenFetch, GARDEN, SEEDS, REAL } from '@cg/engine-before-install/fixtures';
import * as Rovo from './rovo';
import { listStore } from './store';
import { FAIR_USE_CHECKS, FAIR_USE_GB_SECONDS, FAIR_USE_MESSAGE, REQUEST_CHECKS_PAST_CAP } from './fairuse';
import { bulkCreate, refusedLine } from './bulk';
import { createMeter, gbSeconds, monthKey, SAMPLE_LABEL, SAMPLE_PROPERTY } from '@cg/kit';

const RM: any = ResolverModule;
const ResolverClass: new () => { define(name: string, fn: (req: any) => unknown): void; getDefinitions(): unknown } =
  typeof RM === 'function' ? RM : typeof RM.default === 'function' ? RM.default : RM.default?.default ?? RM.Resolver;
const resolver = new ResolverClass();

/** Who a call runs as. A screen call is always 'user'. Only the self test passes 'app', and it passes it down, never sets it. */
type Who = 'user' | 'app';
interface Req { payload?: any; context?: any }
type Handler = (req: Req, who: Who, ns: string) => Promise<any>;
const handlers: Record<string, (req: Req, who?: Who, ns?: string) => Promise<any>> = {};

const MEMORY_MB = 512;
const meter = createMeter(
  { get: async (k) => (await kvs.get(k)) as number | undefined, set: async (k, v) => { await kvs.set(k, v); } },
  { gbSecondsPerMonth: FAIR_USE_GB_SECONDS, runsPerMonth: FAIR_USE_CHECKS },
);

/** The handlers as written: a run that is already charged calls these, so nothing is counted twice. */
const bare: Record<string, Handler> = {};
/** The GB seconds stop the app. The 200 checks stop only new checks, which runCheck holds on its own. */
const timeSpent = async () => { const u = await meter.check(); return u.usedGbSeconds >= u.caps.gbSecondsPerMonth; };
const charge = (since: number) => meter.charge(gbSeconds(MEMORY_MB, Date.now() - since), 0).catch(() => {});
/** What a screen may still do past the month's fair use: read what is saved and decide. runCheck has its own rule. */
const PAST_CAP = ['getState', 'getCheck', 'isApproved', 'openFromPanel', 'approveCheck', 'refuseCheck', 'runCheck'];
const define = (name: string, fn: Handler) => {
  bare[name] = fn;
  const run = async (req: Req, who: Who = 'user', ns = '') => {
    const t0 = Date.now();
    try {
      if (!PAST_CAP.includes(name) && (await timeSpent())) return { ok: false, error: FAIR_USE_MESSAGE };
      return { ok: true, ...(await fn(req, who, ns)) };
    } catch (e) {
      console.log(`${name} failed: ${String((e as Error).message ?? e).slice(0, 300)}`);
      return { ok: false, error: String((e as Error).message ?? e), kind: e instanceof RegistryError ? e.kind : undefined };
    } finally {
      await charge(t0);
    }
  };
  handlers[name] = run;
  resolver.define(name, (req: Req) => run(req)); // a screen call: always 'user', never a namespace
};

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

const K = (ns: string, name: string) => `${ns}bi:${name}`;

/** A Jira administrator, or, when one has switched it on, an administrator of the project that holds the requests. */
async function mayApprove(who: Who, ns: string): Promise<boolean> {
  if (await isAdmin(who)) return true;
  const s = (await kvs.get(K(ns, 'settings'))) as { projectKey?: string; projectAdminsApprove?: boolean } | undefined;
  if (!s?.projectAdminsApprove || !s.projectKey) return false;
  const r = await jira(who, 'GET', route`/rest/api/3/mypermissions?projectKey=${s.projectKey}&permissions=ADMINISTER_PROJECTS`);
  return !!r?.permissions?.ADMINISTER_PROJECTS?.havePermission;
}
async function requireApprover(who: Who, ns: string, what: string) {
  if (!(await mayApprove(who, ns))) throw new Error(`Only a Jira administrator may ${what}, or an administrator of the request project when that is switched on in Settings.`);
}
// storage keys allow only letters, digits and : . _ - and spaces, so "@scope/pkg" is written with codes for the other characters
const lists = listStore(kvs);
const safe = (t: string) => t.replace(/[^a-zA-Z0-9:._-]/g, (c) => `_${c.charCodeAt(0).toString(16)}_`);
const checkKey = (ns: string, name: string, version: string) => K(ns, `check:${safe(name)}#${safe(version)}`);

interface RequestRow { id: string; name: string; version: string; state: 'requested' | 'checked' | 'approved' | 'refused'; workItem?: string; sample?: boolean }
type Ledger = { app: string; loadedAt: string; items: { kind: string; id: string }[] };

async function state(ns: string) {
  const out: Record<string, unknown> = {};
  out.approvals = await lists.read(K(ns, 'approvals'));
  out.requests = await lists.read(K(ns, 'requests'));
  out.settings = (await kvs.get(K(ns, 'settings'))) ?? null;
  out.ledger = (await kvs.get(K(ns, 'ledger'))) ?? null;
  out.sample = (await kvs.get(`${ns}${SAMPLE_PROPERTY}`)) ?? null;
  const used = await meter.check();
  out.fairUse = { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth, runs: used.usedRuns, runCap: used.caps.runsPerMonth, ok: used.ok, ...(used.ok ? {} : { message: FAIR_USE_MESSAGE }) };
  return out;
}

// whether the person may approve is said, so the screen asks nobody for reasons it would then refuse
const openKey = (ns: string, accountId: string) => K(ns, `open:${safe(accountId)}`);
define('getState', async (req, who, ns) => {
  const out: Record<string, unknown> = { ...(await state(ns)), isAdmin: await isAdmin(who), canApprove: await mayApprove(who, ns) };
  // what a panel asked to be opened is handed over once
  const accountId = String(req.context?.accountId ?? '');
  const open = accountId ? await kvs.get(openKey(ns, accountId)) : undefined;
  if (open) { out.open = open; await kvs.delete(openKey(ns, accountId)); }
  return { state: out };
});

/** The panel's button: the app then opens on the package of the work item the panel is on. */
define('openFromPanel', async (req, _who, ns) => {
  const key = String(req.context?.extension?.issue?.key ?? '');
  const accountId = String(req.context?.accountId ?? '');
  const row = ((await lists.read(K(ns, 'requests'))) as RequestRow[]).find((r) => r.workItem === key);
  if (row && accountId) await kvs.set(openKey(ns, accountId), { name: row.name, version: row.version });
  return {};
});

/** The panel on a work item: the request that work item holds. The key comes from where the panel is, never from the screen. */
define('getPanel', async (req, who, ns) => {
  const key = String(req.context?.extension?.issue?.key ?? '');
  const row = ((await lists.read(K(ns, 'requests'))) as RequestRow[]).find((r) => r.workItem === key);
  if (!row) return { request: null };
  await jira(who, 'GET', route`/rest/api/3/issue/${key}?fields=summary`); // only for a person who can see it
  const c = (await kvs.get(checkKey(ns, row.name, row.version))) as Check | undefined;
  const decided = ((await lists.read(K(ns, 'approvals'))) as Approval[]).filter((a) => a.name === row.name && a.version === row.version && (a.state === 'approved' || a.state === 'refused')).pop();
  return {
    request: { name: row.name, version: row.version, state: row.state },
    line: c?.line ?? null,
    words: c?.verdict.words ?? null,
    fresh: (c?.findings ?? []).filter((f) => f.severity === 'finding' && f.isNew).slice(0, 8).map((f) => ({ rule: f.rule, file: f.file, line: f.line })),
    decision: decided ? { state: decided.state, by: decided.approver, on: decided.at?.slice(0, 10), reasons: Object.entries(decided.reasons ?? {}).slice(0, 6).map(([id, why]) => ({ where: id === 'all' ? 'Reason' : id.split('|').slice(0, 2).join(' in '), why: String(why).slice(0, 300) })) } : null,
  };
});

// The projects the signed in person can see, for the project picker.
define('getProjects', async (_req, who) => {
  const r = await jira(who, 'GET', route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
  return { projects: ((r.values ?? []) as { key: string; name: string }[]).map((p) => ({ key: p.key, name: p.name })) };
});

define('getCheck', async (req, _who, ns) => {
  const { name, version } = req.payload ?? {};
  const c = (await kvs.get(checkKey(ns, String(name), String(version)))) as Check | undefined;
  if (!c) throw new Error('This version has not been checked yet.');
  // the plain words are each person's own draft: one person's text is never shown to another
  const accountId = String(req.context?.accountId ?? '');
  const explanations = (accountId ? await kvs.get(explainKey(ns, accountId, String(name), String(version))) : null) ?? {};
  return { check: await withKept(ns, c, (await lists.read(K(ns, 'approvals'))) as Approval[]), explanations };
});

// A screen may save only the settings. Approvals, requests and checks are made by the server's own functions.
const ADMIN_FIELDS = ['projectKey', 'projectAdminsApprove'];
define('saveSettings', async (req, who, ns) => {
  const old = ((await kvs.get(K(ns, 'settings'))) ?? {}) as Record<string, unknown>;
  const next = (req.payload?.value ?? {}) as Record<string, unknown>;
  if (ADMIN_FIELDS.some((f) => JSON.stringify(old[f]) !== JSON.stringify(next[f]))) await requireAdmin(who, 'change the settings');
  await kvs.set(K(ns, 'settings'), next);
  return {};
});

/** A check is cut by weight (the heaviest lines stay, the cut is said in its notes) and stored. */
async function storeCheck(ns: string, c: Check): Promise<Check> {
  capFindings(c, 300);
  await kvs.set(checkKey(ns, c.name, c.version), c);
  return c;
}

const explainKey = (ns: string, accountId: string, name: string, version: string) => K(ns, `explain:${safe(accountId)}:${safe(name)}#${safe(version)}`);

// ---------- an empty site: the app can make a project for its sample ----------
const PROJECT_TRIES = [['BIDEMO', 'Before Install starter'], ['BIDEMO2', 'Before Install starter 2'], ['BIDEMO3', 'Before Install starter 3'], ['BIDEMO4', 'Before Install starter 4'], ['BIDEMO5', 'Before Install starter 5'], ['BIDEMO6', 'Before Install starter 6'], ['BIDEMO7', 'Before Install starter 7'], ['BIDEMO8', 'Before Install starter 8'], ['BIDEMO9', 'Before Install starter 9']];
define('createSampleProject', async (_req, who, ns) => {
  await requireAdmin(who, 'create a project');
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

// ---------- where the package enters the code: pull requests of the request from the graph (as the person), else its links ----------
const PULLS_QUERY = `query midknight_beforeInstallPulls($id: ID!) { pr: jiraWorkItemLinkedExternalPullRequests(id: $id, first: 10) { edges { node { ... on ExternalPullRequest { title status } } } } }`;
define('getEntersCode', async (req, who) => {
  const workItem = String(req.payload?.workItem ?? '').toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{0,14}-\d{1,9}$/.test(workItem)) throw new Error('That is not a work item key.');
  const issue = await jira(who, 'GET', route`/rest/api/3/issue/${workItem}?fields=summary`);
  let pulls: string[] = [];
  let error: string | null = null;
  try {
    const res = await (api.asUser() as any).requestTeamworkGraph(PULLS_QUERY, { id: `ari:cloud:jira:${String(req.context?.cloudId ?? '')}:issue/${issue.id}` });
    const j: any = await res.json();
    if (j?.errors?.length) error = String(j.errors[0].message).slice(0, 160);
    else pulls = (j?.data?.pr?.edges ?? []).map((e: any) => e?.node).filter(Boolean).map((x: any) => `${x.title ?? 'Pull request'} (${String(x.status ?? '').toLowerCase()})`);
  } catch (e) { error = String((e as Error).message ?? e).slice(0, 160); }
  if (pulls.length) return { pulls, links: [], couldNotRead: null };
  const full = await jira(who, 'GET', route`/rest/api/3/issue/${workItem}?fields=issuelinks`);
  const links = ((full?.fields?.issuelinks ?? []) as any[]).map((l) => l.outwardIssue ?? l.inwardIssue).filter(Boolean).map((i: any) => `${i.key} ${i.fields?.summary ?? ''}`.trim());
  // the gateway's own words never reach a person
  const failed = `Could not read: pull requests. ${links.length ? 'The app shows the linked work items instead.' : 'There is no linked work item to show.'}`;
  return { pulls: [], links, couldNotRead: error ? failed : 'No pull request was read from the graph (a missing permission also reads as empty).' };
});

/** True when this version has an open request on a work item and the month's reserve for those is not spent. */
async function mayReadForRequest(ns: string, name: string, version: string): Promise<boolean> {
  const open = ((await lists.read(K(ns, 'requests'))) as RequestRow[]).some((r) => r.name === name && r.version === version && r.workItem && r.state !== 'approved' && r.state !== 'refused');
  if (!open) return false;
  const key = `meter:${monthKey(new Date())}:requestChecks`;
  const used = ((await kvs.get(`${ns}${key}`)) as number | undefined) ?? 0;
  if (used >= REQUEST_CHECKS_PAST_CAP) return false;
  await kvs.set(`${ns}${key}`, used + 1);
  console.log(`fair use reached: check ${used + 1} of ${REQUEST_CHECKS_PAST_CAP} for an open request still runs`);
  return true;
}

// ---------- the check: read one version and the one before it, as text. Nothing in a package is run ----------
define('runCheck', async (req, who, ns) => {
  const { name, version, sample, from } = req.payload ?? {};
  if (!validName(String(name)) || !validVersion(String(version))) throw new Error('Name a package and a version like 2.3.1.');
  if (from !== undefined && !validVersion(String(from))) throw new Error('The version to compare with is not a version like 2.3.0.');
  // past the month's fair use (the GB seconds or the number of checks) only a version somebody asked for is still read
  if (!(await meter.check()).ok && !(from === undefined && (await mayReadForRequest(ns, String(name), String(version))))) throw new Error(FAIR_USE_MESSAGE);
  let reg;
  if (sample === true) {
    if (!isExample(String(name))) throw new Error('Only the sample package can be checked from the sample.');
    if (!(await kvs.get(`${ns}${SAMPLE_PROPERTY}`))) throw new Error('Load the starter data first.');
    reg = createRegistry({ fetch: gardenFetch() }); // the saved answers for the sample: stable, and nothing leaves
  } else {
    // the built in example is never fetched: its name is free on the public registry
    if (isExample(String(name))) throw new Error(`${name} is a built in example. Load the starter data in Before Install first.`);
    reg = createRegistry({ fetch: forgeFetch as unknown as typeof fetch });
  }
  let c: Check;
  try {
    const { cur, prev } = await reg.pair(String(name), String(version), from === undefined ? undefined : String(from));
    c = analyse(cur, prev);
  } catch (e) {
    const listed = e instanceof RegistryError && e.kind === 'not_found' && sample !== true ? await removedButListed(reg, String(name), String(version)) : null;
    if (!listed) throw e;
    c = listed;
  }
  // a comparison with a version a person named is only answered: the stored check stays the one with the version before
  if (from !== undefined) { await meter.charge(0, 1); return { check: { ...c, comparedWith: String(from) } }; }
  await storeCheck(ns, c);
  await meter.charge(0, 1); // one check
  const approvals = (await lists.read(K(ns, 'approvals'))) as Approval[];
  // a request shows "approved" only while an approval holds THESE bytes
  const holds = !!c.fingerprint && approvals.some((a) => a.name === c.name && a.version === c.version && a.state === 'approved' && a.fingerprint === c.fingerprint);
  await lists.update<RequestRow>(K(ns, 'requests'), (rows) => {
    const mine = rows.filter((r) => r.name === c.name && r.version === c.version);
    for (const row of mine) row.state = holds ? 'approved' : row.state === 'refused' ? 'refused' : 'checked';
    if (!mine.length) rows.push({ id: `r-${Date.now().toString(36)}`, name: c.name, version: c.version, state: holds ? 'approved' : 'checked' });
    return rows;
  });
  return { check: await withKept(ns, c, approvals) };
});

/**
 * When the version before is approved, its reasons for the unchanged lines come along to fill the form in. Only from the
 * same bytes that were approved.
 */
async function withKept(ns: string, c: Check, approvals: Approval[]): Promise<Check> {
  const prior = c.previousVersion ? approvals.find((a) => a.name === c.name && a.version === c.previousVersion && a.state === 'approved') : undefined;
  if (!prior) return c;
  const then = (await kvs.get(checkKey(ns, c.name, prior.version))) as Check | undefined;
  if (!then || then.fingerprint !== prior.fingerprint) return c;
  const reasons = carried(c, then, prior.reasons);
  return Object.keys(reasons).length ? { ...c, kept: { from: prior.version, by: prior.approver ?? '', reasons } } as Check : c;
}

// ---------- the approval: by a Jira administrator, as the signed in account, with a reason for every finding ----------
define('approveCheck', async (req, who, ns) => {
  const { name, version, reasons } = req.payload ?? {};
  await requireApprover(who, ns, 'approve a package version');
  const c = (await kvs.get(checkKey(ns, String(name), String(version)))) as Check | undefined;
  if (!c) throw new Error('This version has not been checked yet.');
  const person = await me(who);
  const r = approve(c, (reasons ?? {}) as Record<string, string>, `${person.displayName}`, new Date().toISOString());
  if (!r.ok) throw new Error(r.refusal);
  const rows = (await lists.read(K(ns, 'requests'))) as RequestRow[];
  let workItem = rows.find((x) => x.name === c.name && x.version === c.version && x.workItem)?.workItem;
  // an approval lives on a work item: a version that was only checked gets one now, as the person approving
  const projectKey = ((await kvs.get(K(ns, 'settings'))) as { projectKey?: string } | undefined)?.projectKey;
  if (!workItem && projectKey) {
    try { workItem = await makeRequest(who, ns, projectKey, c.name, c.version, 'Approved in Before Install.'); }
    catch (e) { console.log(`approve: no work item could be made: ${String((e as Error).message).slice(0, 150)}`); }
  }
  const approval: Approval = { ...r.approval, workItem, approverId: person.accountId, approverReadAt: new Date().toISOString() };
  const list = await lists.update<Approval>(K(ns, 'approvals'), (all) => record(all, approval));
  await decide(ns, c, 'approved');
  // the record of the approval lives on the work item that holds the request (a property of at most 32,768 characters)
  let property = 'no work item';
  if (workItem) {
    try { await jira(who, 'PUT', route`/rest/api/3/issue/${workItem}/properties/bi.approval`, propertyValue(approval)); property = 'written'; }
    catch (e) { property = `not written: ${(e as Error).message.slice(0, 120)}`; }
  }
  const comment = await decisionComment(who, workItem, approval);
  return { approval, approvals: list, property, comment };
});

define('refuseCheck', async (req, who, ns) => {
  const { name, version, reason } = req.payload ?? {};
  await requireApprover(who, ns, 'refuse a package version');
  const c = (await kvs.get(checkKey(ns, String(name), String(version)))) as Check | undefined;
  if (!c) throw new Error('This version has not been checked yet.');
  const person = await me(who);
  const r = refuse(c, String(reason ?? ''), person.displayName, new Date().toISOString());
  if (!r.ok) throw new Error(r.refusal);
  const rows = (await lists.read(K(ns, 'requests'))) as RequestRow[];
  const workItem = rows.find((x) => x.name === c.name && x.version === c.version && x.workItem)?.workItem;
  const list = await lists.update<Approval>(K(ns, 'approvals'), (all) => record(all, { ...r.approval, workItem, approverId: person.accountId, approverReadAt: new Date().toISOString() }));
  await decide(ns, c, 'refused');
  // an approval written on the work item earlier must not stay there after a refusal
  let property = 'no work item';
  if (workItem) {
    try { await jira(who, 'DELETE', route`/rest/api/3/issue/${workItem}/properties/bi.approval`); property = 'removed'; }
    catch (e) { property = (e as { status?: number }).status === 404 ? 'none was there' : `not removed: ${(e as Error).message.slice(0, 120)}`; }
  }
  const comment = await decisionComment(who, workItem, r.approval);
  return { approvals: list, property, comment };
});

/** Every request row of this version takes the decision. */
const decide = (ns: string, c: { name: string; version: string }, state: 'approved' | 'refused') => lists.update<RequestRow>(K(ns, 'requests'), (rows) => {
  for (const row of rows) if (row.name === c.name && row.version === c.version) row.state = state;
  return rows;
});

/** The decision as a comment on the work item, so it can be read and searched there. Written by the person; no name in the words. */
async function decisionComment(who: Who, workItem: string | undefined, a: Approval): Promise<string> {
  if (!workItem) return 'no work item';
  const lines = [
    `Before Install: ${a.state === 'approved' ? 'approved' : 'Refused'} ${a.name} ${a.version}.`,
    `Fingerprint: ${a.fingerprint || 'none'}`,
    ...Object.entries(a.reasons).slice(0, 40).map(([id, why]) => `${id === 'all' ? 'Reason' : id.split('|').slice(0, 2).join(' in ')}: ${String(why).slice(0, 500)}`),
  ];
  try {
    await jira(who, 'POST', route`/rest/api/3/issue/${workItem}/comment`, { body: { type: 'doc', version: 1, content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) } });
    return 'written';
  } catch (e) { return `not written: ${(e as Error).message.slice(0, 120)}`; }
}

/** The approval as it is kept on the work item: always under 32,768 characters, reasons cut one by one if they are long. */
function propertyValue(a: Approval) {
  // for a person or a search to read on the work item. The workflow rule does not trust it: it asks the app's own storage
  const base = { name: a.name, version: a.version, state: a.state, fingerprint: a.fingerprint, approver: a.approver, at: a.at };
  let cap = 2000;
  for (;;) {
    const reasons = Object.fromEntries(Object.entries(a.reasons).map(([k, v]) => [k.slice(0, 200), String(v).slice(0, cap)]));
    const value = { ...base, reasons };
    if (JSON.stringify(value).length <= 30000 || cap <= 20) return value;
    cap = Math.floor(cap / 2);
  }
}

// "Is this version approved?" for a coding agent or a person.
define('isApproved', async (req, _who, ns) => {
  const { name, version, fingerprint } = req.payload ?? {};
  const list = (await lists.read(K(ns, 'approvals'))) as Approval[];
  const r = isApproved(list, String(name), String(version), fingerprint === undefined || fingerprint === null ? undefined : String(fingerprint));
  return { approved: r.approved, why: r.why, workItem: r.approval?.workItem, fingerprint: r.approval?.fingerprint };
});

// The known bad list for the versions of a lockfile: only names and versions leave, up to 500 at a time.
define('osvBatch', async (req) => {
  const entries = (Array.isArray(req.payload?.entries) ? req.payload.entries : []).slice(0, 500) as { name: string; version: string }[];
  const ok = entries.filter((e) => validName(String(e?.name)) && validVersion(String(e?.version)) && !isExample(String(e.name)));
  if (!ok.length) return { malicious: [], asked: 0 };
  const { found, unread } = await listedMalware(forgeFetch as unknown as typeof fetch, ok.map((e) => ({ name: e.name, version: e.version })));
  return { malicious: found, asked: ok.length, ...(unread ? { unread } : {}) };
});

// ---------- a request from the screen: the same rules as the agent's, as the signed in person ----------
define('openRequest', async (req) => {
  const accountId = String(req.context?.accountId ?? '');
  return { message: await Rovo.requestApproval(rovoDeps(accountId), req.payload ?? {}) };
});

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
  if (!proj || String(proj.id) !== String(mark.id) || !(await isAdmin(who))) return false;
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

// ---------- the sample: 4 requests as work items, 2 checks, written by the app, marked and listed ----------
// Three requests are about the made up packages. One is about a real package, not read until somebody opens it.
define('loadSample', async (req, who, ns) => {
  const { projectKey } = req.payload ?? {};
  if (!projectKey) throw new Error('Pick a project for the requests.');
  await requireAdmin(who, 'load the sample');
  const proj = await requireProject(who, String(projectKey));
  await requireRemovable(who, ns, String(projectKey));
  if (await kvs.get(`${ns}${SAMPLE_PROPERTY}`)) throw new Error('A sample is already loaded. Remove it first.');
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  if (!type) throw new Error('This project has no work item type we can use.');
  const wanted = [
    { name: GARDEN, version: '2.3.1', state: 'checked' as const, text: 'Approve garden-utils 2.3.1' },
    { name: GARDEN, version: '2.3.0', state: 'approved' as const, text: 'Approve garden-utils 2.3.0' },
    { name: SEEDS, version: '1.0.1', state: 'requested' as const, text: `Approve ${SEEDS} 1.0.1` },
    { ...REAL, state: 'requested' as const, text: `Approve ${REAL.name} ${REAL.version}` },
  ];
  const made = await bulkCreate(sendBulk(who), wanted.map((w) => ({ fields: { project: { key: projectKey }, issuetype: { id: type.id }, summary: w.text, labels: [SAMPLE_LABEL, 'bi-request'] } })));
  // nothing half made is left behind, so the next click starts clean
  if (made.refused) {
    for (const m of made.made) if (m) { try { await jira(who, 'DELETE', route`/rest/api/3/issue/${m.id}`); } catch { /* it keeps its sample label */ } }
    throw new Error(refusedLine(made.refused, made.reason));
  }
  const ledger: Ledger = { app: 'before-install', loadedAt: new Date().toISOString(), items: [] };
  const rows: RequestRow[] = [];
  made.made.forEach((m, i) => {
    ledger.items.push({ kind: 'issue', id: String(m!.id) });
    rows.push({ id: `r-s${i}`, name: wanted[i].name, version: wanted[i].version, state: wanted[i].state, workItem: m!.key, sample: true });
  });
  await kvs.set(K(ns, 'ledger'), ledger);
  await kvs.set(`${ns}${SAMPLE_PROPERTY}`, { app: 'before-install', loadedAt: ledger.loadedAt, projectKey });
  // a person's own requests stay; where they already ask for one of these versions, theirs is the one listed
  const mine = ((await lists.read(K(ns, 'requests'))) as RequestRow[]).filter((r) => !r.sample && !isExample(r.name));
  await lists.write(K(ns, 'requests'), [...rows.filter((s) => !mine.some((m) => m.name === s.name && m.version === s.version)), ...mine]);
  // the two checks and the approval of 2.3.0, from the saved answers
  const reg = createRegistry({ fetch: gardenFetch() });
  const { cur, prev } = await reg.pair(GARDEN, '2.3.1');
  const c231 = analyse(cur, prev);
  const c230 = analyse(prev!, null);
  await kvs.set(checkKey(ns, GARDEN, '2.3.1'), c231);
  await kvs.set(checkKey(ns, GARDEN, '2.3.0'), c230);
  const reasons = Object.fromEntries(needsReason(c230).map((f) => [f.id, 'Used by the gardener tools to open a file. Reviewed.']));
  const a = approve(c230, reasons, 'Sample approver', ledger.loadedAt);
  // beside what is there, never over it: only what is said about the made up packages is the starter data's
  const theirs = ((await lists.read(K(ns, 'approvals'))) as Approval[]).filter((x) => !isExample(x.name));
  if (a.ok) await lists.write(K(ns, 'approvals'), record(theirs, { ...a.approval, workItem: rows[1].workItem }));
  return { state: await state(ns) };
});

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
    if (!key || mark?.key !== key || !(await isAdmin(who))) return false;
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
  const sample = (await kvs.get(`${ns}${SAMPLE_PROPERTY}`)) as { projectKey?: string } | undefined;
  if (!sample) throw new Error('No sample is loaded here.');
  await requireAdmin(who, 'remove the sample');
  const ledger = ((await kvs.get(K(ns, 'ledger'))) ?? { items: [] }) as Ledger;
  const removed: string[] = [];
  const failed: string[] = [];
  const ids = ledger.items.filter((x) => x.kind === 'issue').map((x) => x.id);
  const forget = req.payload?.forget === true; // out of the app only: nothing in Jira is touched
  const whole = !forget && (await removeStarter(who, ns, String(sample.projectKey ?? ''), { issues: ids }));
  if (whole) removed.push(...ids);
  const removeOwn = ownItemRemover(who, ns, String(sample.projectKey ?? ''));
  if (!forget && !whole && ids.length) {
    // delete only an item that still carries the sample label
    const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `id in (${ids.map((i) => i.replace(/[^0-9]/g, '')).join(',')}) AND labels = "${SAMPLE_LABEL}"`, fields: ['summary'], maxResults: 100 });
    const labelled = new Set(((found.issues ?? []) as { id: string }[]).map((x) => String(x.id)));
    await addLagging(who, ids, labelled);
    for (const id of ids) if (!labelled.has(id)) removed.push(id);
    await Promise.all(ids.filter((id) => labelled.has(id)).map(async (id) => {
      try { await jira(who, 'DELETE', route`/rest/api/3/issue/${id}?deleteSubtasks=true`); removed.push(id); } catch (e) {
        const status = (e as { status?: number }).status;
        if (status === 404 || (status === 403 && (await removeOwn(id)))) removed.push(id); else failed.push(`${id} (${(e as Error).message})`);
      }
    }));
  }
  const rows = (await lists.read(K(ns, 'requests'))) as RequestRow[];
  const sampleRows = rows.filter((r) => r.sample);
  if (!failed.length) {
    // only the sample's own checks, requests and approvals go; a person's own stay
    const approved = (await lists.read(K(ns, 'approvals'))) as Approval[];
    // everything about the made up packages is the sample's, whoever pressed the button
    for (const [name, versions] of Object.entries(EXAMPLES)) for (const v of versions) await kvs.delete(checkKey(ns, name, v));
    const theirs = async (r: RequestRow) => (!!(await kvs.get(checkKey(ns, r.name, r.version))) || approved.some((a) => a.name === r.name && a.version === r.version));
    const keepRows: RequestRow[] = [];
    for (const r of rows) {
      if (isExample(r.name)) continue;
      if (!r.sample) keepRows.push(r);
      else if (!rows.some((x) => !x.sample && x.name === r.name && x.version === r.version) && (await theirs(r))) { const { workItem: _gone, sample: _s, ...own } = r; keepRows.push(own as RequestRow); }
    }
    if (keepRows.length) await lists.write(K(ns, 'requests'), keepRows); else await lists.write(K(ns, 'requests'), []);
    const approvals = (await lists.read(K(ns, 'approvals'))) as Approval[];
    const keepApprovals = approvals.filter((a) => !isExample(a.name));
    if (keepApprovals.length) await lists.write(K(ns, 'approvals'), keepApprovals); else await lists.write(K(ns, 'approvals'), []);
    await kvs.delete(K(ns, 'ledger'));
    await kvs.delete(`${ns}${SAMPLE_PROPERTY}`);
  }
  if (failed.length) throw new Error(`${failed.length} of ${ids.length} work items could not be removed (${failed.slice(0, 2).join('; ')}). The sample is still loaded. ${FORGET}`);
  // the project the sample made goes too: the same id, and nothing of a person in it
  let sampleProject: 'removed' | 'kept' | undefined = whole ? 'removed' : undefined;
  const mark = (await kvs.get(K(ns, 'sampleProject'))) as { key?: string; id?: string } | undefined;
  if (!forget && !whole && mark?.key) {
    let proj: any = null;
    try { proj = await jira(who, 'GET', route`/rest/api/3/project/${mark.key}`); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
    if (!proj || String(proj.id) !== String(mark.id)) await kvs.delete(K(ns, 'sampleProject'));
    else {
      if (!(await onlyOurs(who, mark.key, { issues: ids }))) sampleProject = 'kept';
      else {
        await jira(who, 'DELETE', route`/rest/api/3/project/${mark.key}?enableUndo=true`);
        await kvs.delete(K(ns, 'sampleProject'));
        sampleProject = 'removed';
      }
    }
  }
  // a project that went to the trash is not the project for requests any more
  if (sampleProject === 'removed') {
    const now = (await kvs.get(K(ns, 'settings'))) as Record<string, unknown> | undefined;
    if (now && now.projectKey === sample.projectKey) { const { projectKey: _gone, ...rest } = now; await kvs.set(K(ns, 'settings'), rest); }
  }
  return { sampleProject, removed, failed, forgot: forget, workItems: ids.length, checks: new Set(sampleRows.filter((r) => isExample(r.name) && r.state !== 'requested').map((r) => `${r.name}@${r.version}`)).size, state: await state(ns) };
});

export const handler = resolver.getDefinitions();

// ---------- Rovo actions and MCP tools: they run as the person, and use the same check as the screen ----------
const rows = async () => (await lists.read(K('', 'requests'))) as RequestRow[];
const DAILY_CHECKS = 40;
/** Remembers which accounts have something stored, so the weekly report covers them. */
async function noteAccount(accountId: string) {
  const list = ((await kvs.get(K('', 'accounts'))) ?? []) as string[];
  if (accountId && !list.includes(accountId)) await kvs.set(K('', 'accounts'), [...list, accountId].slice(-2000));
}
/** One request for one version: a work item made as the person, put on the row of that version. */
async function makeRequest(who: Who, ns: string, projectKey: string, name: string, version: string, reason: string): Promise<string> {
  // as the person: Jira itself refuses a person who may not create work items there
  const proj = await jira(who, 'GET', route`/rest/api/3/project/${projectKey}`);
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  const made = await jira(who, 'POST', route`/rest/api/3/issue`, { fields: { project: { key: projectKey }, issuetype: { id: type?.id }, summary: `Approve ${name} ${version}`, labels: ['bi-request'], description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: reason }] }] } } });
  // a version that was already read has its row: the work item goes onto it, so one version is listed once
  await lists.update<RequestRow>(K(ns, 'requests'), (list) => {
    const row = list.find((r) => r.name === name && r.version === version && !r.workItem);
    if (row) row.workItem = made.key;
    else list.push({ id: `r-${Date.now().toString(36)}`, name, version, state: 'requested', workItem: made.key });
    return list;
  });
  return made.key as string;
}

const rovoDeps = (accountId: string): Rovo.Deps => ({
  sampleLoaded: async () => !!(await kvs.get(SAMPLE_PROPERTY)),
  integrityOf: async (name, version) => { try { const d = (await createRegistry({ fetch: forgeFetch as unknown as typeof fetch }).record(name, version)).dist; return d?.integrity ?? d?.shasum ?? null; } catch { return null; } },
  withinDailyCap: async () => {
    const key = K('', `day:${safe(accountId || 'unknown')}:${new Date().toISOString().slice(0, 10)}`);
    const used = ((await kvs.get(key)) as number | undefined) ?? 0;
    if (used >= DAILY_CHECKS) return false;
    await kvs.set(key, used + 1);
    await noteAccount(accountId); // the counter's key holds the account id
    return true;
  },
  compare: async (name, from, to) => {
    const sample = isExample(name) && !!(await kvs.get(SAMPLE_PROPERTY));
    const r = await bare.runCheck({ payload: { name, version: to, from, ...(sample ? { sample: true } : {}) }, context: {} }, 'user', '');
    return r.check as Check;
  },
  runCheck: async (name, version) => {
    const sample = isExample(name) && !!(await kvs.get(SAMPLE_PROPERTY));
    const r = await bare.runCheck({ payload: { name, version, ...(sample ? { sample: true } : {}) }, context: {} }, 'user', '');
    return r.check as Check;
  },
  storedCheck: async (name, version) => ((await kvs.get(checkKey('', name, version))) as Check | undefined) ?? null,
  saveExplanation: async (name, version, id, text) => {
    if (!accountId) throw new Error('The person asking is not known, so nothing is saved');
    const key = explainKey('', accountId, name, version);
    await kvs.set(key, { ...(((await kvs.get(key)) as object | undefined) ?? {}), [id]: text });
    await noteAccount(accountId);
    const mine = K('', `drafts:${safe(accountId)}`);
    const keys = ((await kvs.get(mine)) ?? []) as string[];
    if (!keys.includes(key)) await kvs.set(mine, [...keys, key].slice(-500));
  },
  approvals: async () => (await lists.read(K('', 'approvals'))) as Approval[],
  projectKey: async () => ((await kvs.get(K('', 'settings'))) as { projectKey?: string } | undefined)?.projectKey ?? ((await kvs.get(SAMPLE_PROPERTY)) as { projectKey?: string } | undefined)?.projectKey ?? null,
  existingRequest: async (name, version) => (await rows()).find((r) => r.name === name && r.version === version && r.workItem)?.workItem ?? null,
  openRequest: (projectKey, name, version, reason) => makeRequest('user', '', projectKey, name, version, reason),
});
const action = (fn: (d: Rovo.Deps, input: any) => Promise<string>, failWord: string) => async (payload: any, context?: any) => {
  const t0 = Date.now();
  try {
    if (await timeSpent()) return `${failWord}. ${FAIR_USE_MESSAGE}`;
    return await fn(rovoDeps(String(context?.principal?.accountId ?? payload?.context?.accountId ?? '')), payload ?? {});
  } catch (e) { return `${failWord}. ${String((e as Error).message ?? e).slice(0, 200)}`; }
  finally { await charge(t0); }
};
/** Every stored key that starts with a prefix. */
async function keysFrom(prefix: string): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    const r = await (cursor ? q.cursor(cursor) : q).getMany();
    out.push(...r.results.map((x) => x.key));
    cursor = r.nextCursor;
    if (!cursor) break;
  }
  return out;
}
/**
 * Weekly, with no person. The chat counters of earlier days go: they only serve the daily limit and their keys hold an
 * account id. Then the stored accounts are reported. A closed account loses its name, drafts and counter. A changed account
 * gets its name read again; when Jira cannot give it now, the next week tries again.
 */
const NOT_APPROVED = 'This package version is not approved in Before Install. Open the request there and approve it first.';
const NOT_CHECKED = 'Before Install could not check the approval just now, so the move is held. Try it again.';

/**
 * The workflow validator: may this request work item move? Only the app's own storage says yes. Nothing stored on the work
 * item is trusted, since anyone who may edit it can write there. No clear yes is a no, also when something cannot be read.
 * It answers past the month's fair use too (a few stored lists and the title), so an approval still lets a move through.
 */
export async function approvedValidator(payload: { issue?: { key?: unknown }; modifiedFields?: { summary?: unknown } }): Promise<{ result: boolean; errorMessage?: string }> {
  const t0 = Date.now();
  try {
    const key = String(payload?.issue?.key ?? '');
    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(key)) return { result: false, errorMessage: NOT_CHECKED };
    // the title the move itself sets, else the one the work item has
    const set = payload.modifiedFields?.summary;
    const summary = typeof set === 'string' ? set : String((await jira('app', 'GET', route`/rest/api/3/issue/${key}?fields=summary`))?.fields?.summary ?? '');
    const asked = /^Approve (\S+) (\S+)$/.exec(summary);
    if (!asked) return { result: false, errorMessage: NOT_APPROVED };
    const [, name, version] = asked;
    // a request opened for one package does not pass by being renamed to another that is approved
    const rows = ((await lists.read(K('', 'requests'))) as RequestRow[]).filter((r) => r.workItem === key);
    if (rows.length && !rows.some((r) => r.name === name && r.version === version)) return { result: false, errorMessage: NOT_APPROVED };
    const yes = ((await lists.read(K('', 'approvals'))) as Approval[]).some((a) => a.name === name && a.version === version && a.state === 'approved' && !!a.fingerprint);
    return yes ? { result: true } : { result: false, errorMessage: NOT_APPROVED };
  } catch (e) {
    console.log(`workflow check held: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    return { result: false, errorMessage: NOT_CHECKED };
  } finally {
    await charge(t0);
  }
}

export async function eraseClosedAccounts() {
  // this one runs past the fair use too: it takes a closed account's name out, which cannot wait for next month
  const t0 = Date.now();
  try { await eraseClosed(); } finally { await charge(t0); }
}
async function eraseClosed() {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  for (const key of await keysFrom(K('', 'day:'))) if (!key.endsWith(`:${today}`)) await kvs.delete(key);

  const approvals = (await lists.read(K('', 'approvals'))) as Approval[];
  const noted = ((await kvs.get(K('', 'accounts'))) ?? []) as string[];
  const ids = [...new Set([...accountsStored(approvals), ...noted])];
  const answer = ids.length ? await privacy.reportPersonalData(ids.map((accountId) => ({ accountId, updatedAt: readAtOf(approvals, accountId) ?? now }))) : [];
  const closed: string[] = [];
  const renamed = new Map<string, string>();
  for (const a of answer) {
    if (a.status === 'closed') closed.push(a.accountId);
    else if (a.status === 'updated' && readAtOf(approvals, a.accountId)) {
      try {
        const u = await jira('app', 'GET', route`/rest/api/3/user?accountId=${a.accountId}`);
        if (u?.displayName) renamed.set(a.accountId, String(u.displayName));
      } catch { /* next week */ }
    }
  }

  if (closed.length || renamed.size) {
    // read again: a person may have decided while the report ran
    const fresh = (await lists.read(K('', 'approvals'))) as Approval[];
    const next = renameAccounts(forgetAccounts(fresh, closed), renamed, now);
    await lists.write(K('', 'approvals'), next);
    for (const [n, a] of next.entries()) {
      if (a !== fresh[n] && a.workItem) { try { await jira('app', 'PUT', route`/rest/api/3/issue/${a.workItem}/properties/bi.approval`, propertyValue(a)); } catch { /* the work item may be gone */ } }
    }
  }
  for (const id of closed) {
    for (const key of (((await kvs.get(K('', `drafts:${safe(id)}`))) ?? []) as string[])) await kvs.delete(key);
    await kvs.delete(K('', `drafts:${safe(id)}`));
    await kvs.delete(K('', `day:${safe(id)}:${today}`));
  }
  // the list keeps only accounts that still have something stored
  const keep: string[] = [];
  for (const id of ((await kvs.get(K('', 'accounts'))) ?? []) as string[]) {
    if (closed.includes(id)) continue;
    if ((await kvs.get(K('', `drafts:${safe(id)}`))) !== undefined || (await kvs.get(K('', `day:${safe(id)}:${today}`))) !== undefined) keep.push(id);
  }
  if (keep.length !== noted.length || closed.length) await kvs.set(K('', 'accounts'), keep);
}

export const checkVersionAction = action(Rovo.checkVersion, 'Not checked');
export const explainFindingAction = action(Rovo.explainFinding, 'Not saved');
export const isApprovedAction = action(Rovo.isApprovedTool, 'Not read');
export const requestApprovalAction = action(Rovo.requestApproval, 'Not saved');
export const diffVersionsAction = action(Rovo.diffVersions, 'Not checked');

// ---------------------------------------------------------------------------------------------------------------------
// DEV ONLY self check (docs/BUILD.md, security rule 1): secret in an encrypted variable, sent in a header, compared in
// constant time; nothing runs without it; as the app only by a value passed down; its own storage namespace; touches only
// what it makes and labels. `scripts/strip-selftest.mjs` removes it from the manifest before production.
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
  await run('removeSample');
  const load = await run('loadSample', { projectKey: String(process.env.SELFCHECK_PROJECT) });
  log.push(`loadSample ${load.ok} ${load.error ?? ''} (${Date.now() - t0} ms)`);
  const chk = await run('runCheck', { name: GARDEN, version: '2.3.1', sample: true });
  log.push(`runCheck ${chk.ok}: ${chk.check?.line ?? chk.error}`);
  const live = await run('runCheck', { name: 'left-pad', version: '1.3.0' });
  log.push(`runCheck left-pad (public registry, from inside Forge) ${live.ok}: ${live.check?.line ?? live.error}`);
  const missing = await run('approveCheck', { name: GARDEN, version: '2.3.1', reasons: {} });
  log.push(`approve with no reasons -> ${missing.ok ? 'NOT REFUSED' : `refused: ${String(missing.error).slice(0, 80)}`}`);
  const reasons = Object.fromEntries((chk.check?.findings ?? []).filter((f: any) => f.severity === 'finding').map((f: any) => [f.id, 'Reviewed in the self check']));
  const ok = await run('approveCheck', { name: GARDEN, version: '2.3.1', reasons });
  log.push(`approve with a reason for each: ${ok.ok} ${ok.error ?? ''}`);
  const asked = await run('isApproved', { name: GARDEN, version: '2.3.1' });
  const other = await run('isApproved', { name: GARDEN, version: '2.3.2' });
  log.push(`isApproved 2.3.1 ${asked.approved}; 2.3.2 ${other.approved}`);
  const osv = await run('osvBatch', { entries: [{ name: 'flatmap-stream', version: '0.1.1' }, { name: 'left-pad', version: '1.3.0' }] });
  log.push(`osvBatch asked ${osv.asked}, malicious: ${(osv.malicious ?? []).map((m: any) => `${m.name}@${m.version} ${m.id}`).join(', ')}`);
  const rm = await run('removeSample');
  log.push(`removeSample ${rm.ok} removed ${rm.removed?.length} (${rm.workItems} work items) failed ${rm.failed?.length} ${rm.error ?? ''}`);
  const after = await run('getState');
  log.push(`after: sample ${after.state?.sample === null ? 'gone' : 'STILL THERE'}`);
  const pass = load.ok && chk.ok && chk.check?.counts?.found === 6 && !missing.ok && ok.ok && asked.approved === true && other.approved === false && (osv.malicious ?? []).length === 1 && rm.ok && rm.failed?.length === 0 && after.state?.sample === null;
  log.push(`PASS=${!!pass} total ${Date.now() - t0} ms`);
  console.log(`SELFCHECK ${log.join(' | ')}`);
  return { statusCode: 200, headers: { 'Content-Type': ['text/plain'] }, body: log.join(' | ') };
}

export const __test = { handlers, storeCheck };
