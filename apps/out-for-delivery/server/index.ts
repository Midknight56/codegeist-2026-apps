import * as ResolverModule from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { route as jroute, privacy } from '@forge/api';
import { Queue } from '@forge/events';
import { createHash } from 'node:crypto';
import { createMeter, gbSeconds, SAMPLE_LABEL, summarizeRemoval, type SampleLedger } from '@cg/kit';
import {
  routeView, summaryLine, groupOf, arrivedAt, gadgetGroups, shownInstall, planChecks, stopLabel, ReadError, STOPS, fmtTime, FAIR_USE_READS, type Route, type Stop, type Tracker,
} from '@cg/engine-out-for-delivery';
import { header, runProofs, secretOk } from './proof';
import { examples, EXAMPLES } from './examples';
import { refresh, targetOf, fresh, loadRecord, setReadGate, type RouteRecord } from './routes';
import { hasGithubKeys, hourlyCap, readsThisHour, githubLimit } from './reader';
import { track, untrack, checkTarget, wakeNow, noteLinks, refusedLink, trackersOn, allTrackers, targets, forgetAccount, forgetItem, type TrackerRec } from './tracking';
import { jira, isAdmin, requireAdmin, item, visibleIds, itemWritings, comment, ports, siteSettings, rememberAccount, kvPort, fieldIds, type Who, type SiteSettings } from './jira';
import { placeField, screensFor, addToScreens, fieldHint as hintOnScreens, type ScreenPorts } from './screens';
import * as Rovo from './rovo';
import { runSweep, chainNext, runCheck, type SweepDeps } from './sweep';

const RM: any = ResolverModule;
const ResolverClass: new () => { define(name: string, fn: (req: any) => unknown): void; getDefinitions(): unknown } =
  typeof RM === 'function' ? RM : typeof RM.default === 'function' ? RM.default : RM.default?.default ?? RM.Resolver;
const resolver = new ResolverClass();

interface Req { payload?: any; context?: any }
type Handler = (req: Req, who?: Who) => Promise<any>;
export const handlers: Record<string, Handler> = {};

const MEMORY_MB = 256;
// The $0 sum for this cap (rules 93 and 94; run times from Forge's own metrics, 9 to 10 Dec 2026, in
// docs/reports/out-for-delivery/SWEEP-COST.md). A run costs 0.25 GB x its seconds.
// * Forge's free compute is 200,000 GB s a month for the whole app: every site and every environment together
//   (developer.atlassian.com/platform/forge/forge-platform-pricing/, as read on 9 Dec 2026). It is not per site.
// * Charged work stops at 500 a site: the hourly sweep with work (3 trackers about 150 a month, 18 about 265), the
//   checks (about 1.4 GB s each, 7.5 at most: check-fn's 30 second limit), the 5 minute reads after a release (about
//   33 for each release reached), work item events with a link, screens and Rovo.
// * Past 500 by checks: at most about 8. Each queued check has 7.5 set aside when it is queued, the queue never holds
//   more than the meter has left, and a check reads the meter before any outside call. A chained read and the sweep
//   setting aside at the same moment can pass the cap by one check (7.5); the sweep run that crosses adds under 0.5.
//   The meter adds each charge with a set that returns the old value, so two charges at once both count.
// * Not stopped by the cap, a fixed most per site: the sweep when it has nothing to do (0 trackers, or past the cap),
//   up to about 93 a month; the weekly data report, about 1.6. With the 8 above: 500 + 8 + 93 + 1.6 = about 603 a
//   site, so 200,000 / 603 = about 331 sites at a full cap, and no more.
// * Not stopped by the cap, and not fixed: each work item event turned away at the cap and each deleted work item,
//   about 0.13 GB s each (under 0.5 s). Atlassian's filter (manifest) drops changes to fields the app does not read, so
//   only new items, comments, deletes and summary or description changes count. Screens and Rovo past the cap make no
//   outside read (rule 95) and are charged their short run. These grow with a site's own Jira use: 1,000 such events a
//   month add about 125.
// * Idle floor: every install with 0 trackers uses up to about 93 a month, so about 2,150 idle installs use the
//   whole free 200,000.
export const meter = createMeter(
  {
    get: async (k) => (await kvs.get(`od:${k}`)) as number | undefined,
    set: async (k, v) => { await kvs.set(`od:${k}`, v); },
    // rule 94: the set that returns the old value, so a charge that wrote over another one adds it back
    swap: async (k, v) => (await kvs.set<number>(`od:${k}`, v, { keyPolicy: 'OVERRIDE', returnValue: 'PREVIOUS' }))?.value,
  },
  { gbSecondsPerMonth: 500, runsPerMonth: 20000 },
);
// rule 95: past the cap, the page, the panel, the glance, Rovo and events make no new outside read
setReadGate(async () => (await meter.check()).ok);
// past the cap every screen and Rovo still answer from the last good read, and say so. This reads only the app's own count
const overCap = async () => !(await meter.check()).ok;
const lastRead = (route: Route, over: boolean): Route => (over ? { ...route, couldNotRead: FAIR_USE_READS } : route);
/** The ports of a sweep check: it passed its own meter gate with 7.5 set aside (rule 94), so the read gate is skipped. */
const checkPorts = () => ({ ...ports('app'), route: async (t: Parameters<ReturnType<typeof ports>['route']>[0]) => ({ route: (await refresh(t, { ungated: true })).route }) });
async function metered<T>(fn: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  try { return await fn(); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 1).catch(() => {}); }
}

function define(name: string, fn: Handler) {
  const run = async (req: Req, who: Who = 'user') => {
    const t0 = Date.now();
    try {
      return { ok: true, ...(await fn(req, who)) };
    } catch (e) {
      console.log(`${name} failed: ${String((e as Error).message ?? e).slice(0, 300)}`);
      return { ok: false, error: String((e as Error).message ?? e), kind: e instanceof ReadError ? e.kind : undefined };
    } finally {
      await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0), 0).catch(() => {});
    }
  };
  handlers[name] = run;
  resolver.define(name, (req: Req) => run(req)); // a screen call is always the person
}

const safe = (s: string) => s.replace(/[^A-Za-z0-9:._-]/g, '_');
const presKey = (accountId: string) => `od:pres:${safe(accountId)}`;
async function presentationOf(req: Req): Promise<boolean> {
  const id = String(req.context?.accountId ?? '');
  return id ? !!(await kvs.get(presKey(id))) : false;
}
const noteAccount = rememberAccount;

function view(route: Route, presentation: boolean, extra: { rhythm?: any; odds?: any; plainName?: string } = {}) {
  return routeView(route, { presentation, now: new Date(), rhythm: extra.rhythm ?? null, odds: extra.odds ?? null, plainName: extra.plainName });
}

/** Every tracker on the site on a work item the person can see, with its stored route. */
async function trackedForPerson(who: Who) {
  const all = await allTrackers(ports(who));
  const seen = who === 'app' ? null : await visibleIds([...new Set(all.map((t) => t.issueId))]);
  const out: { t: TrackerRec; summary: string; record: Awaited<ReturnType<typeof loadRecord>> }[] = [];
  for (const t of all) {
    const it = seen ? seen.get(t.issueId) : null;
    if (seen && !it) continue;
    out.push({ t: { ...t, issueKey: it?.key ?? t.issueKey }, summary: it?.summary ?? t.issueKey, record: await loadRecord(t.key) });
  }
  return out;
}

async function hasAnyProject(who: Who): Promise<boolean> {
  const r = await jira(who, 'GET', jroute`/rest/api/3/project/search?maxResults=1`);
  return Number(r?.total ?? (r?.values ?? []).length) > 0;
}

/** The one page: the live examples, then everything this site tracks, in three groups. */
define('getPage', async (req, who) => {
  const presentation = await presentationOf(req);
  const [ex, used, tracked, admin, settings, sample] = await Promise.all([
    examples(), meter.check(), trackedForPerson(who!), isAdmin(who!), siteSettings(), kvs.get('od:sample'),
  ]);
  const now = new Date();
  const withRoute = tracked.filter((x) => x.record);
  const rows = withRoute.map((x) => ({
    workItem: x.t.issueKey, summary: presentation ? '' : x.summary, link: presentation ? null : x.t.link, wake: x.t.wake, wokenAt: x.t.wokenAt,
    view: view(x.record!.route, presentation, { rhythm: x.record!.rhythm, odds: x.record!.odds }),
  }));
  return {
    presentation,
    examples: ex.map((e) => ({ link: presentation ? null : e.example.link, why: e.example.why, saved: e.saved, view: view(e.route, presentation, { rhythm: e.record?.rhythm, odds: e.record?.odds, plainName: e.example.plain }) })),
    exampleSummary: summaryLine(ex.map((e) => e.route), now, false),
    tracked: rows,
    summary: rows.length ? summaryLine(withRoute.map((x) => x.record!.route), now) : 'Nothing on your site is tracked yet. Paste a link, or open a work item that names one.',
    reads: { thisHour: await readsThisHour(), cap: hourlyCap(), keys: hasGithubKeys() },
    fairUse: { ok: used.ok, used: Math.round(used.usedGbSeconds * 10) / 10, cap: used.caps.gbSecondsPerMonth },
    isAdmin: admin,
    settings: admin ? settings : null,
    starter: sample ? { projectKey: (sample as any).projectKey, items: ((sample as any).items ?? []).filter((i: any) => i.kind === 'issue').length } : null,
    canStart: admin && !sample,
    emptySite: !sample && !rows.length ? !(await hasAnyProject(who!)) : false,
  };
});

/** Paste a link: its route now. A route read in the last five minutes is shown again rather than read again. */
define('lookUp', async (req) => {
  const presentation = await presentationOf(req);
  const t = targetOf(String(req.payload?.link ?? ''));
  const rec = await fresh(t, 5 * 60_000);
  const example = EXAMPLES.find((x) => x.link.toLowerCase() === String(req.payload?.link ?? '').toLowerCase());
  return { view: view(rec.route, presentation, { rhythm: rec.rhythm, odds: rec.odds, plainName: example?.plain }), group: groupOf(rec.route), stop: rec.route.stop, end: rec.route.end, link: rec.route.url };
});

/** Read one link again now, whatever its age. */
define('readAgain', async (req) => {
  const presentation = await presentationOf(req);
  const rec = await refresh(targetOf(String(req.payload?.link ?? '')));
  return { view: view(rec.route, presentation, { rhythm: rec.rhythm, odds: rec.odds }) };
});

/** Presentation view is each person's own: plain words for outside names, for filming. */
define('setPresentation', async (req) => {
  const id = String(req.context?.accountId ?? '');
  if (!id) throw new Error('Sign in to change this.');
  if (req.payload?.on) { await kvs.set(presKey(id), true); await noteAccount(id); } else await kvs.delete(presKey(id));
  return { presentation: !!req.payload?.on };
});

const by = (req: Req, who: Who) => (who === 'app' ? 'app' : String(req.context?.accountId ?? ''));
const wakeStop = (v: unknown): Stop => (['fixed', 'released', 'registry'].includes(String(v)) ? String(v) as Stop : 'registry');

/** The work item panel: what it tracks, with the route of each. Links in its text are found when it opens. */
define('getItem', async (req, who) => {
  const presentation = await presentationOf(req);
  const issue = req.context?.extension?.issue ?? req.payload?.issue;
  const key = String(issue?.key ?? '');
  const it = key ? await item(who!, key) : null;
  if (!it) throw new Error('You cannot see this work item.');
  const scanKey = `od:scan:${it.id}`;
  const last = (await kvs.get(scanKey)) as string | undefined;
  if (!last || Date.now() - Date.parse(last) > 10 * 60_000) {
    await kvs.set(scanKey, new Date().toISOString());
    try { await noteLinks(ports('app'), it.id, await itemWritings(it.id), by(req, who!)); } catch (e) { console.log(`scan ${it.key}: ${String((e as Error).message).slice(0, 200)}`); }
  }
  const list = await trackersOn(ports(who!), it.id);
  const over = await overCap();
  const rows = [];
  for (const t of list) {
    const rec = await loadRecord(t.key);
    rows.push({ link: presentation ? null : t.link, trackedLink: t.link, wake: t.wake, wakeAt: t.wakeAt, wokenAt: t.wokenAt, view: rec ? view(lastRead(rec.route, over), presentation, { rhythm: rec.rhythm, odds: rec.odds }) : null });
  }
  return { issueKey: it.key, done: it.done, trackers: rows, presentation, fairUse: over ? FAIR_USE_READS : null, refused: await refusedLink(ports(who!), it.id), field: rows.length ? await fieldHint(who!, it.key) : null };
});

/**
 * Rule 33: an admin who opens the panel on a project whose screens lack "Upstream fix" is told so there, with the same
 * one click "Check its screens" as Settings. Only an admin can change screens, so only an admin is asked; a project
 * found complete is not read again for an hour.
 */
async function fieldHint(who: Who, issueKey: string): Promise<{ projectKey: string; missing: number; screens: number } | null> {
  try {
    const admin = await isAdmin(who);
    if (!admin) return null;
    const projectKey = issueKey.split('-')[0];
    const okKey = `od:fieldok:${projectKey}`;
    const ok = (await kvs.get(okKey)) as string | undefined;
    if (ok && Date.now() - Date.parse(ok) < 3600_000) return null;
    const p = await projectAndField(who, projectKey);
    const hint = await hintOnScreens(screenPorts(who), { ...p, admin });
    if (!hint && !p.teamManaged) await kvs.set(okKey, new Date().toISOString());
    return hint;
  } catch (e) { console.log(`field hint ${issueKey}: ${String((e as Error).message).slice(0, 200)}`); return null; }
}

define('trackOnItem', async (req, who) => {
  const r = await track(ports(who!), { issueKey: String(req.payload?.issueKey ?? ''), link: String(req.payload?.link ?? ''), by: by(req, who!), wake: req.payload?.wake !== false, wakeAt: wakeStop(req.payload?.wakeAt) });
  if (!r.ok) throw new Error(r.message);
  await noteAccount(by(req, who!));
  return { message: r.message, woke: r.woke };
});
define('untrackOnItem', async (req, who) => {
  const r = await untrack(ports(who!), { issueKey: String(req.payload?.issueKey ?? ''), link: String(req.payload?.link ?? ''), by: by(req, who!) });
  if (!r.ok) throw new Error(r.message);
  return { message: r.message };
});
define('wakeNow', async (req, who) => {
  const r = await wakeNow(ports(who!), { issueKey: String(req.payload?.issueKey ?? ''), link: String(req.payload?.link ?? ''), by: by(req, who!) });
  if (!r.ok) throw new Error(r.message);
  return { message: r.message };
});

/** Settings, checked on the server: a Jira administrator only. */
define('saveSettings', async (req, who) => {
  await requireAdmin(who!, 'change settings');
  const moveTo: Record<string, string> = {};
  for (const [k, v] of Object.entries((req.payload?.moveTo ?? {}) as Record<string, unknown>)) {
    const key = String(k).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const status = String(v ?? '').trim().slice(0, 60);
    if (key && status) moveTo[key] = status;
  }
  const next: SiteSettings = { moveTo };
  await kvs.set('od:settings', next);
  return { settings: next };
});

// ---------- the starter project: only for a site with no project at all; marked, and taken away by Remove ----------
function screenPorts(who: Who): ScreenPorts {
  return {
    schemeOf: async (projectId) => {
      const v = (await jira(who, 'GET', jroute`/rest/api/3/issuetypescreenscheme/project?projectId=${projectId}`))?.values?.[0];
      return v ? { id: String(v.issueTypeScreenScheme?.id), name: String(v.issueTypeScreenScheme?.name ?? ''), projectIds: (v.projectIds ?? []).map(String) } : null;
    },
    screenSchemeIds: async (id) => ((await jira(who, 'GET', jroute`/rest/api/3/issuetypescreenscheme/mapping?issueTypeScreenSchemeId=${id}`))?.values ?? []).map((m: any) => String(m.screenSchemeId)),
    screensOf: async (id) => (await jira(who, 'GET', jroute`/rest/api/3/screenscheme?id=${id}`))?.values?.[0]?.screens ?? {},
    screenName: async (id) => String((await jira(who, 'GET', jroute`/rest/api/3/screens?id=${id}`))?.values?.[0]?.name ?? ''),
    firstTab: async (id) => { const t = await jira(who, 'GET', jroute`/rest/api/3/screens/${id}/tabs`); return t?.[0]?.id !== undefined ? String(t[0].id) : null; },
    fieldsOn: async (id, tab) => ((await jira(who, 'GET', jroute`/rest/api/3/screens/${id}/tabs/${tab}/fields`)) ?? []).map((f: any) => String(f.id)),
    addField: async (id, tab, fieldId) => { await jira(who, 'POST', jroute`/rest/api/3/screens/${id}/tabs/${tab}/fields`, { fieldId }); },
  };
}

/** The field on the starter project's own screens; a failure here never stops the starter project. */
async function fieldOnStarter(who: Who, projectId: string, key: string): Promise<string> {
  try {
    const { upstream } = await fieldIds();
    if (!upstream) return 'The field was not found, so it is not on the screens.';
    const r = await placeField(screenPorts(who), { projectId, key, fieldId: upstream });
    if (r.skipped.length) console.log(`starter screens skipped: ${r.skipped.join('; ').slice(0, 300)}`);
    return '';
  } catch (e) {
    console.log(`starter screens: ${String((e as Error).message).slice(0, 200)}`);
    return '';
  }
}
// ---------- the "Upstream fix" field on any project's screens: an administrator, from Settings, in one click ----------
async function projectAndField(who: Who, key: unknown) {
  const k = String(key ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{0,19}$/.test(k)) throw new Error('Type a project key, for example KAN.');
  const proj = await jira(who, 'GET', jroute`/rest/api/3/project/${k}`);
  if (!proj?.id) throw new Error(`No project ${k} was found.`);
  const { upstream } = await fieldIds();
  if (!upstream) throw new Error('The "Upstream fix" field was not found. Open the app page once, then try again.');
  return { key: String(proj.key), projectId: String(proj.id), fieldId: upstream, teamManaged: proj.style === 'next-gen' || proj.simplified === true };
}
define('fieldScreens', async (req, who) => {
  await requireAdmin(who!, 'change a project\'s screens');
  const p = await projectAndField(who!, req.payload?.key);
  if (p.teamManaged) return { key: p.key, screens: [], otherProjects: 0, teamManaged: true, message: `${p.key} is a team-managed project: it has no shared screens. One of its administrators adds "Upstream fix" in its own Project settings.` };
  const r = await screensFor(screenPorts(who!), p);
  const missing = r.screens.filter((x) => !x.has).length;
  const message = !r.screens.length ? `${p.key} has no screens the app can read.`
    : missing ? `${p.key} uses ${r.screens.length} ${r.screens.length === 1 ? 'screen' : 'screens'}. "Upstream fix" is missing from ${missing}.${r.otherProjects ? ` ${r.otherProjects} other ${r.otherProjects === 1 ? 'project uses' : 'projects use'} the same screens and will show it too.` : ''}`
    : `"Upstream fix" is already on every screen of ${p.key}.`;
  return { key: p.key, ...r, message };
});
define('addFieldToScreens', async (req, who) => {
  await requireAdmin(who!, 'change a project\'s screens');
  const p = await projectAndField(who!, req.payload?.key);
  if (p.teamManaged) throw new Error(`${p.key} is a team-managed project, so the app cannot add the field to it.`);
  const shown = Array.isArray(req.payload?.shown) ? (req.payload.shown as unknown[]).map(String) : [];
  const r = await addToScreens(screenPorts(who!), { ...p, shown });
  return { key: p.key, placed: r.placed, message: r.placed.length ? `Added "Upstream fix" to ${r.placed.length} ${r.placed.length === 1 ? 'screen' : 'screens'} of ${p.key}. Its work items show the field now.` : `"Upstream fix" was already on every screen of ${p.key}.` };
});

const STARTER_KEY = 'OFDS';
type Ledger = SampleLedger & { projectKey: string; loadedAt: string };
define('createStarter', async (req, who) => {
  await requireAdmin(who!, 'create the starter project');
  if (await kvs.get('od:sample')) throw new Error('The starter project is already there.');
  // a free key: OFDS, then OFDS2 and on, so a project of the site is never touched
  let key = STARTER_KEY;
  for (let i = 2; i < 20; i++) {
    try { await jira(who!, 'GET', jroute`/rest/api/3/project/${key}`); key = `${STARTER_KEY}${i}`; } catch (e) { if ((e as any).status === 404) break; throw e; }
  }
  const person = await jira(who === 'app' ? 'app' : 'user', 'GET', jroute`/rest/api/3/myself`);
  const made = await jira(who!, 'POST', jroute`/rest/api/3/project`, {
    key, name: 'Out for Delivery starter', projectTypeKey: 'software',
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', leadAccountId: person.accountId, assigneeType: 'UNASSIGNED',
  });
  const ledger: Ledger = { app: 'out-for-delivery', projectKey: key, loadedAt: new Date().toISOString(), items: [{ kind: 'project', id: String(made.id) }] };
  await kvs.set('od:sample', ledger);
  const proj = await jira(who!, 'GET', jroute`/rest/api/3/project/${key}`);
  const fieldNote = await fieldOnStarter(who!, String(proj.id), key);
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  const ex = await examples();
  const woke: string[] = [];
  for (const e of ex) {
    const summary = `Waiting for ${e.example.plain}: ${e.route.title}`.slice(0, 250);
    const issue = await jira(who!, 'POST', jroute`/rest/api/3/issue`, {
      fields: {
        project: { key }, issuetype: { id: type?.id }, summary, labels: [SAMPLE_LABEL],
        description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Blocked by ' }, { type: 'text', text: e.example.link, marks: [{ type: 'link', attrs: { href: e.example.link } }] }] }] },
      },
    });
    ledger.items.push({ kind: 'issue', id: String(issue.id) });
    await kvs.set('od:sample', ledger);
    // the app's own new work item, made by a Jira administrator in this call
    const t = await track({ ...ports(who!), canEdit: async () => true }, { issueKey: issue.key, link: e.example.link, by: by(req, who!), wake: true, wakeAt: 'registry' });
    if (t.woke) woke.push(issue.key);
  }
  const wokeLine = woke.length ? ` ${woke.join(' and ')} ${woke.length === 1 ? 'was woken now: that fix has arrived' : 'were woken now: their fixes have arrived'}.` : '';
  return { message: `Created ${key} with ${ex.length} work items. Each one tracks a live example.${wokeLine}${fieldNote ? ` ${fieldNote}` : ''}`, projectKey: key, woke };
});

define('removeStarter', async (_req, who) => {
  await requireAdmin(who!, 'remove the starter project');
  const ledger = (await kvs.get('od:sample')) as Ledger | undefined;
  if (!ledger) throw new Error('There is no starter project to remove.');
  const removed: string[] = [];
  const failed: string[] = [];
  // a Jira administrator removing the app's own work items: only what the starter made is untracked here
  const p = { ...ports(who!), canEdit: async () => true };
  for (const it of ledger.items.filter((i) => i.kind === 'issue')) {
    try {
      const r = await jira(who!, 'GET', jroute`/rest/api/3/issue/${it.id}?fields=labels,project`);
      // only a work item the app made: in the starter project and marked
      if (r?.fields?.project?.key !== ledger.projectKey || !(r?.fields?.labels ?? []).includes(SAMPLE_LABEL)) { failed.push(it.id); continue; }
      for (const t of await trackersOn(p, it.id)) await untrack(p, { issueKey: String(r.key), link: t.link, by: 'app' });
      await jira(who!, 'DELETE', jroute`/rest/api/3/issue/${it.id}`);
      removed.push(it.id);
    } catch (e) { if ((e as any).status === 404) removed.push(it.id); else failed.push(it.id); }
  }
  const project = ledger.items.find((i) => i.kind === 'project');
  if (project) {
    try {
      const left = await jira(who!, 'POST', jroute`/rest/api/3/search/jql`, { jql: `project = ${ledger.projectKey}`, fields: ['summary'], maxResults: 1 });
      if ((left?.issues ?? []).length) failed.push(project.id);
      else { await jira(who!, 'DELETE', jroute`/rest/api/3/project/${project.id}?enableUndo=false`); removed.push(project.id); }
    } catch (e) { if ((e as any).status === 404) removed.push(project.id); else failed.push(project.id); }
  }
  if (!failed.length) await kvs.delete('od:sample');
  return { message: summarizeRemoval(ledger, removed, failed), removed, failed };
});

/** The gadget: tracked fixes that arrived in the last 7 days, those that arrived earlier, and those still waiting. */
define('getArrived', async (req, who) => {
  const presentation = await presentationOf(req);
  const now = new Date();
  const tracked = (await trackedForPerson(who!)).filter((x) => x.record).map((x) => ({ workItem: x.t.issueKey, route: x.record!.route, rec: x.record! }));
  const g = gadgetGroups(tracked, now);
  const row = (x: { workItem: string; rec: RouteRecord; install?: string | null; at?: string }) => ({ workItem: x.workItem, at: x.at ?? null, install: x.install ? shownInstall(x.rec.route, presentation) : null, view: view(x.rec.route, presentation, { rhythm: x.rec.rhythm, odds: x.rec.odds }) });
  // a fresh install tracks nothing yet: the gadget shows the live examples, marked as examples (rule 37)
  const samples = tracked.length ? [] : await examples();
  const seed = samples.map((e) => ({ workItem: '', at: null, install: null, view: view(e.route, presentation, { rhythm: e.record?.rhythm, odds: e.record?.odds, plainName: e.example.plain }) }));
  // the gadget's rows carry no read time of their own, so the one line gives the newest
  const newest = [...tracked.map((x) => x.route.readAt), ...samples.map((e) => e.route.readAt)].sort().at(-1);
  const fairUse = (await overCap()) ? `${FAIR_USE_READS}${newest ? ` Showing the last good read, from ${fmtTime(newest)}.` : ''}` : null;
  return { fairUse, line: tracked.length ? summaryLine(tracked.map((x) => x.route), now) : '', week: g.week.map(row), earlier: g.earlier.slice(0, 5).map(row), waiting: g.waiting.slice(0, 5).map(row), examples: seed };
});

export const handler = resolver.getDefinitions();

// ---------- the panel's lozenge while it is collapsed ----------
const LOZENGE: Record<string, string> = { arrived: 'success', onTheWay: 'inprogress', notFixed: 'new', stopped: 'removed' };
export async function panelStatus(payload: any) {
  try {
    const id = String(payload?.extension?.issue?.id ?? '');
    const list = id ? await trackersOn(ports('app'), id) : [];
    let pick: { r: Route; wake: boolean } | null = null;
    for (const t of list) {
      const rec = await loadRecord(t.key);
      if (!rec) continue;
      if (!pick || (t.wake && !pick.wake) || (t.wake === pick.wake && STOPS.indexOf(rec.route.stop) < STOPS.indexOf(pick.r.stop))) pick = { r: rec.route, wake: t.wake };
    }
    if (!pick) return {};
    return { status: { type: 'lozenge', value: { label: stopLabel(pick.r.stop, pick.r.end), type: LOZENGE[groupOf(pick.r)] ?? 'default' } } };
  } catch { return {}; }
}

// ---------- events: links in new and changed work items and comments ----------
export async function onIssueEvent(event: any) {
  const id = String(event?.issue?.id ?? '');
  if (!id) return;
  // rule 95: one line per event that got past Atlassian's filter, so the filter can be read in the logs
  console.log(`event ${String(event?.eventType ?? '').replace('avi:jira:', '')} ${event?.issue?.key ?? id}`);
  if (String(event?.eventType ?? '').includes('deleted')) { const n = await forgetItem(ports('app'), id); if (n) console.log(`deleted ${event?.issue?.key ?? id}: ${n} trackers forgotten`); return; }
  if (!(await meter.check()).ok) return;
  await metered(async () => {
    const writings = await itemWritings(id);
    if (!writings.some((w) => w.text.includes('http'))) return;
    const n = await noteLinks(ports('app'), id, writings, String(event?.atlassianId ?? 'app'));
    if (n) console.log(`links ${event?.issue?.key ?? id}: ${n} new`);
  });
}

// ---------- the scheduler: every hour, due checks go to a queue, one event per upstream item (rule 93) ----------
// Reads due within 15 minutes are queued with a delay, so the 5 minute reads after a release go on between sweeps.
const queue = new Queue({ key: 'od-checks' });
const hashOf = (key: string) => createHash('sha256').update(key).digest('hex').slice(0, 32);
const sweepDeps = (): SweepDeps => ({
  targets: () => targets(ports('app')),
  loadRecord,
  meter,
  setBanner: async (b) => { await kvs.set('od:banner', b); },
  queuedAt: async (key) => ((await kvs.get(`od:queued:${hashOf(key)}`)) as string | undefined) ?? null,
  markQueued: async (key, at) => { await kvs.set(`od:queued:${hashOf(key)}`, at); },
  push: async (list) => {
    const events = list.map((e) => ({ body: { key: e.key, reserved: e.reserved }, delayInSeconds: e.delaySeconds, concurrency: { key: hashOf(e.key), limit: 1 } }));
    for (let i = 0; i < events.length; i += 50) await queue.push(events.slice(i, i + 50));
  },
  now: () => new Date(),
  ms: () => Date.now(),
  memoryMb: MEMORY_MB,
  // 12 times the old five minute numbers, so an hour holds as many checks as before
  maxPerRun: hasGithubKeys() ? 480 : 72,
  log: (line) => console.log(line),
});
export async function sweep() {
  await runSweep(sweepDeps());
}
export async function checkOne(event: any) {
  const key = String(event?.body?.key ?? '');
  if (!key) return;
  // rule 94: the check reads the meter itself, and is charged what it cost less what the sweep set aside for it
  const d = sweepDeps();
  await runCheck(d, { key, reserved: Number(event?.body?.reserved ?? 0) }, async () => {
    const t0 = Date.now();
    const r = await checkTarget(checkPorts(), key);
    console.log(`check ${key}: read ${r.read}, ${r.items} work items, woke ${r.woke}, stop ${r.route ? stopLabel(r.route.stop, r.route.end) : 'none'}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await chainNext(d, key);
  });
}

// ---------- weekly: the personal data report. A closed account leaves no id behind ----------
export async function weekly() {
  const ids = ((await kvs.get('od:accounts')) ?? []) as string[];
  if (!ids.length) return;
  const now = new Date().toISOString();
  const answer = await privacy.reportPersonalData(ids.map((accountId) => ({ accountId, updatedAt: now })));
  const closed = (answer ?? []).filter((a: any) => a.status === 'closed').map((a: any) => String(a.accountId));
  for (const id of closed) { await forgetAccount(ports('app'), id); await kvs.delete(presKey(id)); }
  if (closed.length) await kvs.set('od:accounts', ids.filter((i) => !closed.includes(i)));
}

// ---------- Rovo actions and MCP tools: as the person, through the same rules as the screens ----------
function rovoDeps(accountId: string): Rovo.Deps {
  const p = ports('user');
  return {
    lookUp: async (link) => { const r = await fresh(targetOf(link), 10 * 60_000); return { route: r.route, rhythm: r.rhythm, odds: r.odds }; },
    trackedOn: async (issueKey) => {
      const it = await item('user', issueKey);
      if (!it) return null;
      const out: Rovo.Tracked[] = [];
      for (const t of await trackersOn(p, it.id)) out.push({ link: t.link, wake: t.wake, route: (await loadRecord(t.key))?.route ?? null });
      return out;
    },
    arrivedThisWeek: async () => {
      const week = Date.now() - 7 * 864e5;
      return (await trackedForPerson('user')).filter((x) => x.record && groupOf(x.record.route) === 'arrived' && Date.parse(arrivedAt(x.record.route) ?? '') >= week).map((x) => ({ issueKey: x.t.issueKey, route: x.record!.route }));
    },
    track: async (i) => { const r = await track(p, { ...i, by: accountId }); if (r.ok) await noteAccount(accountId); return r; },
    untrack: (i) => untrack(p, { ...i, by: accountId }),
    wakeNow: (i) => wakeNow(p, { ...i, by: accountId }),
    postComment: (issueKey, text) => comment('user', issueKey, text),
    now: () => new Date(),
    overCap,
  };
}
const action = (fn: (d: Rovo.Deps, input: any) => Promise<string>, failWord: string) => async (payload: any, context?: any) => {
  try {
    return await metered(() => fn(rovoDeps(String(context?.principal?.accountId ?? payload?.context?.accountId ?? '')), payload ?? {}));
  } catch (e) { return `${failWord}. ${String((e as Error).message ?? e).slice(0, 200)}`; }
};
export const whereAction = action(Rovo.whereIsTheFix, 'Not read');
export const readyAction = action(Rovo.fixesReady, 'Not read');
export const waitAction = action(Rovo.waitOrWorkAround, 'Not read');
export const itemAction = action(Rovo.trackingForWorkItem, 'Not read');
export const startAction = action(Rovo.startTracking, 'Not tracked');
export const stopAction = action(Rovo.stopTracking, 'Not stopped');
export const wakeAction = action(Rovo.wakeNowAction, 'Not woken');
export const noteAction = action(Rovo.postTrackingNote, 'Not posted');

// ---------------------------------------------------------------------------------------------------------------------
// DEV ONLY proof (docs/BUILD.md security rule 1): secret in an encrypted variable, sent in a header, compared in constant
// time. The manifest does not hold its trigger: `scripts/add-selftest.mjs` adds it for a development deploy only, and
// `scripts/strip-selftest.mjs` removes it. The self check touches only the one work item it makes, and deletes it.
// ---------------------------------------------------------------------------------------------------------------------
const PYD = 'https://github.com/pydantic/pydantic/issues/13993';
async function selftest(projectKey: string): Promise<Record<string, unknown>> {
  const log: Record<string, unknown> = {};
  const app = ports('app');
  const proj = await jira('app', 'GET', jroute`/rest/api/3/project/${projectKey}`);
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  const made = await jira('app', 'POST', jroute`/rest/api/3/issue`, {
    fields: {
      project: { key: projectKey }, issuetype: { id: type?.id }, summary: 'Out for Delivery self check', labels: [SAMPLE_LABEL, 'od-selfcheck'],
      description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `Blocked by ${PYD}` }] }] },
    },
  });
  log.made = made.key;
  const id = String(made.id);
  try {
    // Q5 part: flag it, so the wake can take the flag off
    const fields = (await jira('app', 'GET', jroute`/rest/api/3/field`)) as any[];
    const flagged = fields.find((f) => f?.name === 'Flagged' && String(f?.schema?.custom ?? '').includes('multicheckboxes'));
    const upstream = fields.find((f) => String(f?.schema?.custom ?? '').endsWith('/static/upstream-fix'));
    log.fields = { flagged: flagged?.id ?? null, upstream: upstream?.id ?? null };
    if (flagged) {
      const meta = await jira('app', 'GET', jroute`/rest/api/3/issue/${id}/editmeta`);
      const opt = meta?.fields?.[flagged.id]?.allowedValues?.[0];
      if (opt) await jira('app', 'PUT', jroute`/rest/api/3/issue/${id}`, { fields: { [flagged.id]: [{ id: opt.id }] } });
      log.flaggedBefore = !!opt;
    }
    // rule 14 live: the link finder on the work item text, then the wake
    log.linksFound = await noteLinks(app, id, await itemWritings(id), 'app');
    const extra = [flagged?.id, upstream?.id].filter(Boolean).join(',');
    const after = await jira('app', 'GET', jroute`/rest/api/3/issue/${id}?fields=${extra ? `comment,${extra}` : 'comment'}`);
    const comments = after?.fields?.comment?.comments ?? [];
    log.comments = comments.length;
    log.commentStart = JSON.stringify(comments[0]?.body ?? null).match(/"text":"([^"]{0,90})/)?.[1] ?? null;
    log.flaggedAfter = flagged ? after?.fields?.[flagged.id] ?? null : 'no field';
    // Q4: the field is found by a search
    if (upstream) {
      const n = String(upstream.id).replace('customfield_', '');
      // the field is on no screen yet, so a plain read hides it; a search finds it
      for (const jql of [`cf[${n}] is not EMPTY AND labels = od-selfcheck`, `"Upstream fix" = "On the registry" AND labels = od-selfcheck`, `cf[${n}] = "On the registry" AND labels = od-selfcheck`]) {
        let found: string[] = [];
        for (let i = 0; i < 6 && !found.length; i++) {
          await new Promise((r) => setTimeout(r, 2500));
          const s = await jira('app', 'POST', jroute`/rest/api/3/search/jql`, { jql, fields: ['summary'], maxResults: 5 });
          found = (s?.issues ?? []).map((x: any) => x.key);
        }
        (log.search ??= {} as Record<string, string[]>);
        (log.search as Record<string, string[]>)[jql.split(' AND')[0]] = found;
      }
    }
    // rule 12 live: a second check makes no second comment
    const key = (await trackersOn(app, id))[0]?.key ?? '';
    const again = await checkTarget(app, key);
    const after2 = await jira('app', 'GET', jroute`/rest/api/3/issue/${id}?fields=comment`);
    log.secondCheck = { woke: again.woke, comments: (after2?.fields?.comment?.comments ?? []).length };
    log.panel = await panelStatus({ extension: { issue: { id } } });
    // Q6: the queue takes an event (its consumer logs "check ...")
    const pushed = await queue.push({ body: { key } });
    log.queued = !!pushed?.jobId;
  } finally {
    const asApp = { ...app, itemAsPerson: (k: string) => item('app', k) };
    for (const t of await trackersOn(app, id)) await untrack(asApp, { issueKey: made.key, link: t.link, by: 'app' });
    await jira('app', 'DELETE', jroute`/rest/api/3/issue/${id}`);
    log.deleted = made.key;
  }
  return log;
}

async function fieldTest(projectKey: string) {
  const out: Record<string, unknown> = {};
  const proj = await jira('app', 'GET', jroute`/rest/api/3/project/${projectKey}`);
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  const made = await jira('app', 'POST', jroute`/rest/api/3/issue`, { fields: { project: { key: projectKey }, issuetype: { id: type?.id }, summary: 'Out for Delivery field check', labels: [SAMPLE_LABEL, 'od-selfcheck'] } });
  try {
    const f = ((await jira('app', 'GET', jroute`/rest/api/3/field`)) as any[]).find((x) => String(x?.schema?.custom ?? '').endsWith('/static/upstream-fix'));
    for (const [name, idOrKey] of [['id', f.id], ['key', f.key]] as [string, string][]) {
      const api = (await import('@forge/api')).default;
      const res = await api.asApp().requestJira(jroute`/rest/api/3/app/field/${idOrKey}/value`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ updates: [{ issueIds: [Number(made.id)], value: `Fixed via ${name}` }] }) });
      const back = await jira('app', 'GET', jroute`/rest/api/3/issue/${made.id}?fields=${f.id}`);
      out[name] = { status: res.status, text: (await res.text()).slice(0, 200), readBack: back?.fields?.[f.id] ?? null, keys: Object.keys(back?.fields ?? {}) };
    }
    out.contexts = await jira('app', 'GET', jroute`/rest/api/3/field/${f.id}/context`).catch((e) => String(e.message));
    await new Promise((r) => setTimeout(r, 4000));
    const n = String(f.id).replace('customfield_', '');
    out.search = ((await jira('app', 'POST', jroute`/rest/api/3/search/jql`, { jql: `cf[${n}] is not EMPTY AND labels = od-selfcheck`, fields: [f.id], maxResults: 5 }))?.issues ?? []).map((i: any) => [i.key, i.fields?.[f.id] ?? null]);
  } finally { await jira('app', 'DELETE', jroute`/rest/api/3/issue/${made.id}`); }
  return out;
}

/** A wake on a work item outside the starter project, kept for its picture: made, flagged, its link found, then read back. */
const LIVE_LABEL = 'od-livewake';
async function itemRecord(key: string): Promise<Record<string, unknown>> {
  const fields = (await jira('app', 'GET', jroute`/rest/api/3/field`)) as any[];
  const flagged = fields.find((f) => f?.name === 'Flagged' && String(f?.schema?.custom ?? '').includes('multicheckboxes'));
  const upstream = fields.find((f) => String(f?.schema?.custom ?? '').endsWith('/static/upstream-fix'));
  const extra = ['summary', 'status', 'created', 'labels', 'project', 'assignee', 'description', 'comment', flagged?.id, upstream?.id].filter(Boolean).join(',');
  const it = await jira('app', 'GET', jroute`/rest/api/3/issue/${key}?fields=${extra}&expand=changelog,renderedFields`);
  const text = (doc: any): string => (doc?.type === 'text' ? String(doc.text ?? '') : doc?.type === 'mention' ? String(doc.attrs?.text ?? '') : (doc?.content ?? []).map(text).join(doc?.type === 'doc' ? '\n' : ''));
  // a saved record never carries a person's name: only the app's own name is kept
  const names = [it.fields?.assignee?.displayName, ...(it.fields?.comment?.comments ?? []).filter((c: any) => c.author?.accountType !== 'app').map((c: any) => c.author?.displayName), ...(it.changelog?.histories ?? []).filter((h: any) => h.author?.accountType !== 'app').map((h: any) => h.author?.displayName)].filter((n): n is string => typeof n === 'string' && n.length > 0);
  const hide = (v: unknown): any => (typeof v === 'string' ? names.reduce((t, n) => t.split(n).join('(a person; name removed)'), v) : Array.isArray(v) ? v.map(hide) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hide(x)])) : v);
  return hide({
    key: it.key, project: it.fields?.project?.key, created: it.fields?.created, summary: it.fields?.summary, status: it.fields?.status?.name, labels: it.fields?.labels,
    assignee: it.fields?.assignee?.displayName ?? null, descriptionHtml: it.renderedFields?.description ?? null,
    description: text(it.fields?.description), flaggedNow: flagged ? it.fields?.[flagged.id] ?? null : 'no field', upstreamFix: upstream ? it.fields?.[upstream.id] ?? null : 'no field',
    comments: (it.fields?.comment?.comments ?? []).map((c: any, i: number) => ({ at: c.created, by: c.author?.displayName, accountType: c.author?.accountType, text: text(c.body), bodyHtml: it.renderedFields?.comment?.comments?.[i]?.body ?? null })),
    history: (it.changelog?.histories ?? []).flatMap((h: any) => (h.items ?? []).map((x: any) => ({ at: h.created, by: h.author?.displayName ?? 'out-for-delivery', field: x.field, from: x.fromString, to: x.toString }))),
  });
}
async function liveWake(projectKey: string, link: string, summary: string, text: string, assignee: string): Promise<Record<string, unknown>> {
  const t0 = Date.now();
  const proj = await jira('app', 'GET', jroute`/rest/api/3/project/${projectKey}`);
  const type = (proj.issueTypes ?? []).find((t: any) => !t.subtask && /^(task|story|bug)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t: any) => !t.subtask);
  const made = await jira('app', 'POST', jroute`/rest/api/3/issue`, {
    fields: {
      project: { key: projectKey }, issuetype: { id: type?.id }, summary, labels: [LIVE_LABEL], ...(assignee ? { assignee: { accountId: assignee } } : {}),
      description: { type: 'doc', version: 1, content: [...text.split('\n').slice(0, -1).filter(Boolean).map((l) => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })), { type: 'paragraph', content: [{ type: 'text', text: `${text.split('\n').pop() ?? ''} Blocked by ` }, { type: 'text', text: link, marks: [{ type: 'link', attrs: { href: link } }] }, { type: 'text', text: '.' }] }] },
    },
  });
  const id = String(made.id);
  const fields = (await jira('app', 'GET', jroute`/rest/api/3/field`)) as any[];
  const flagged = fields.find((f) => f?.name === 'Flagged' && String(f?.schema?.custom ?? '').includes('multicheckboxes'));
  if (flagged) {
    const meta = await jira('app', 'GET', jroute`/rest/api/3/issue/${id}/editmeta`);
    const opt = meta?.fields?.[flagged.id]?.allowedValues?.[0];
    if (opt) await jira('app', 'PUT', jroute`/rest/api/3/issue/${id}`, { fields: { [flagged.id]: [{ id: opt.id }] } });
  }
  const linksFound = await noteLinks(ports('app'), id, await itemWritings(id), 'app');
  return { made: made.key, linksFound, ms: Date.now() - t0, record: await itemRecord(made.key) };
}

export async function proof(event: any) {
  if (!secretOk(header(event, 'x-selfcheck-key'), process.env.SELFCHECK_SECRET)) {
    return { statusCode: 403, headers: { 'Content-Type': ['text/plain'] }, body: 'Forbidden' };
  }
  const t0 = Date.now();
  const q = (n: string) => String(event?.queryParameters?.[n]?.[0] ?? '');
  const what = q('what') || 'proofs';
  let body: unknown;
  try {
    if (what === 'page') body = await handlers.getPage({ context: {} }, 'app');
    else if (what === 'projects') body = (await jira('app', 'GET', jroute`/rest/api/3/project/search?maxResults=20`))?.values?.map((p: any) => `${p.key} ${p.name}`);
    else if (what === 'selftest') body = { ok: true, ...(await selftest(q('project'))), ms: Date.now() - t0 };
    else if (what === 'fields') body = ((await jira('app', 'GET', jroute`/rest/api/3/field`)) as any[]).filter((f) => /upstream/i.test(String(f?.name ?? ''))).map((f) => ({ id: f.id, name: f.name, schema: f.schema, key: f.key }));
    else if (what === 'fieldtest') body = await fieldTest(q('project'));
    else if (what === 'screens') {
      // read only: each screen of a project's scheme, and whether the "Upstream fix" field is on its first tab
      const sp = screenPorts('app');
      const proj = await jira('app', 'GET', jroute`/rest/api/3/project/${q('project')}`);
      const { upstream } = await fieldIds();
      const scheme = await sp.schemeOf(String(proj.id));
      const out: unknown[] = [];
      for (const ss of scheme ? await sp.screenSchemeIds(scheme.id) : []) {
        for (const [use, id] of Object.entries(await sp.screensOf(ss))) {
          const tab = await sp.firstTab(String(id));
          out.push({ use, id, name: await sp.screenName(String(id)), field: tab ? (await sp.fieldsOn(String(id), tab)).includes(String(upstream)) : null });
        }
      }
      body = { project: proj.key, scheme, field: upstream, screens: out };
    }
    else if (what === 'starter') {
      const made = await handlers.createStarter({ context: {} }, 'app');
      const page = await handlers.getPage({ context: {} }, 'app');
      const rm = q('keep') ? null : await handlers.removeStarter({ context: {} }, 'app');
      body = { made, tracked: (page.tracked ?? []).map((t: any) => `${t.workItem} ${t.view?.lozenge} woken ${!!t.wokenAt}`), removed: rm };
    }
    else if (what === 'delete-mine') {
      // development only: a test work item made by hand inside the starter project, deleted as the app (the project is the app's)
      const ledger = (await kvs.get('od:sample')) as Ledger | undefined;
      const r = await jira('app', 'GET', jroute`/rest/api/3/issue/${String(q('key'))}?fields=labels,project`);
      if (!ledger || r?.fields?.project?.key !== ledger.projectKey || !(r?.fields?.labels ?? []).includes(SAMPLE_LABEL)) body = { ok: false, error: 'not a marked work item in the starter project' };
      else { await jira('app', 'DELETE', jroute`/rest/api/3/issue/${String(r.id)}`); body = { ok: true, deleted: r.key }; }
    }
    else if (what === 'check') { const k = String(q('key')); body = { check: await checkTarget(ports('app'), k), targets: await targets(ports('app')), left: (await allTrackers(ports('app'))).length }; }
    else if (what === 'lock') {
      // 20 atomic writes of one new key at once, on real Forge storage: exactly one may win
      const k = `od:locktest:${Date.now()}`;
      const n = Number(q('n') || 20);
      const wins = await Promise.all(Array.from({ length: n }, (_, i) => kvPort.setIfAbsent!(k, `w${i}`)));
      let refused: unknown = null;
      try { await kvs.set(k, 'again', { keyPolicy: 'FAIL_IF_EXISTS' }); } catch (e) { refused = { code: (e as any).code, message: String((e as Error).message).slice(0, 200), status: (e as any).responseDetails?.status }; }
      const kept = await kvs.get(k);
      await kvs.delete(k);
      body = { tries: n, winners: wins.filter(Boolean).length, kept, refusedSecondWrite: refused };
    }
    else if (what === 'livewake') body = await liveWake(q('project'), q('link'), q('summary'), q('text'), q('assignee'));
    else if (what === 'item') body = await itemRecord(q('key'));
    else if (what === 'ratelimit') body = await githubLimit();
    // the same exported handler the Rovo action and the MCP tool call (manifest: where-fn, wait-fn), with the payload shape
    // they send: { link }. Read only.
    else if (what === 'action') { const fn = q('name') === 'wait' ? waitAction : whereAction; const a0 = Date.now(); body = { name: q('name') === 'wait' ? 'wait_or_work_around' : 'where_is_the_fix', input: { link: q('link') }, answer: await fn({ link: q('link') }, { principal: { accountId: '' } }), ms: Date.now() - a0, at: new Date().toISOString() }; }
    else if (what === 'panel') body = await handlers.getItem({ payload: { issue: { key: q('key') } }, context: {} }, 'app');
    else if (what === 'gadget') body = await handlers.getArrived({ context: {} }, 'app');
    else if (what === 'projects') body = ((await jira('app', 'GET', jroute`/rest/api/3/project/search?maxResults=50`))?.values ?? []).map((x: any) => ({ key: x.key, style: x.style, simplified: x.simplified }));
    else if (what === 'fieldscreens') body = await handlers.fieldScreens({ payload: { key: q('key') }, context: {} }, 'app');
    else if (what === 'fieldadd') {
      // development only: the same two calls an administrator makes in Settings, the check and then the add
      const seen = await handlers.fieldScreens({ payload: { key: q('key') }, context: {} }, 'app') as any;
      const added = seen?.ok ? await handlers.addFieldToScreens({ payload: { key: q('key'), shown: (seen.screens ?? []).map((x: any) => x.id) }, context: {} }, 'app') : null;
      const after = await handlers.fieldScreens({ payload: { key: q('key') }, context: {} }, 'app');
      body = { seen, added, after };
    }
    else if (what === 'delete-livewake') {
      // development only: removes a work item that livewake made, and nothing else
      const r = await jira('app', 'GET', jroute`/rest/api/3/issue/${String(q('key'))}?fields=labels`);
      if (!(r?.fields?.labels ?? []).includes(LIVE_LABEL)) body = { ok: false, error: 'not a work item made by livewake' };
      else {
        const app = ports('app');
        const asApp = { ...app, itemAsPerson: (k: string) => item('app', k) };
        for (const t of await trackersOn(app, String(r.id))) await untrack(asApp, { issueKey: r.key, link: t.link, by: 'app' });
        await jira('app', 'DELETE', jroute`/rest/api/3/issue/${String(r.id)}`);
        body = { ok: true, deleted: r.key, targets: (await targets(app)).length };
      }
    }
    else if (what === 'remove') { body = { removed: await handlers.removeStarter({ context: {} }, 'app'), targets: await targets(ports('app')) }; }
    else if (what === 'sweep') { await sweep(); body = { ok: true, targets: (await targets(ports('app'))).length, banner: await kvs.get('od:banner') }; }
    else body = { ok: true, ...(await runProofs()), ms: Date.now() - t0 };
  } catch (e) { body = { ok: false, error: String((e as Error).message ?? e) }; }
  console.log(`PROOF ${what} ${JSON.stringify(body).slice(0, 3000)}`);
  return { statusCode: 200, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body, null, 1) };
}
