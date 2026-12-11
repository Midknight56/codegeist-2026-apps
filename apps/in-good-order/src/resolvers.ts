import ResolverNs from '@forge/resolver';
// The bundle is CommonJS, so the default export may sit one level down.
const Resolver: typeof ResolverNs = (ResolverNs as any).default ?? ResolverNs;
import { SENT_PROP } from './service';
import { kvs } from '@forge/kvs';
import {
  DEFAULT_SETTINGS,
  parseSlotProposal,
  type Settings,
} from '@cg/engine-in-good-order';
import * as jira from './jira';
import { ASSIGN_PROP, REPORT_PROP, addCleanCopies, guardProject, guardSample, loadSample, makeSampleProject, markComplete, readState, forgetSample, removeSample, runTests } from './service';
import { clearProposal, forgetRequest, getPresentation, getProposal, getSettings, recentRequests, saveSettings, saveSlots, setPresentation, meter, sampleKeys } from './store';
import { placeFile, portalView, queueRows } from './portal';
import { MESSAGE_PROP } from './service';
import { FAIR_USE_FULL } from './fair-use';
import { counted, letItMove, spent } from './limit';
import { onceThisMonth, readCopy, saveCopy } from './saved';

const resolver = new Resolver();

/** Admin calls check the caller on the server, every call. A screen that hides a button is not a check. */
async function mustBeAdmin(): Promise<void> {
  if (!(await jira.isAdmin())) throw new Error('Only an admin can do this');
}

function issueKeyOf(req: any): string {
  // A work item panel gives `issue.key`; the customer portal panel gives `request.key`.
  const k = req.payload?.issueKey ?? req.context?.extension?.issue?.key ?? req.context?.extension?.request?.key;
  if (typeof k !== 'string' || !/^[A-Z][A-Z0-9_]+-\d+$/.test(k)) throw new Error('No request is open');
  return k;
}

/** The request the page is open on, from Forge's own context. Never from what a screen sends. */
const pageRequest = (req: any): string => String(req?.context?.extension?.issue?.key ?? req?.context?.extension?.request?.key ?? '');

/**
 * Every screen call goes through here: counted, and stopped once the month's server time is spent. A stopped call marks
 * nothing. `past` is for the three calls that still answer then: the two that show a saved result, and "Documents complete".
 */
function define(name: string, fn: (req: any) => Promise<unknown>, past?: (key: string, req: any) => Promise<unknown>): void {
  resolver.define(name, async (req: any) => {
    if (await spent()) {
      const key = pageRequest(req);
      if (!past || !key) throw new Error(FAIR_USE_FULL);
      return counted(() => past(key, req));
    }
    return counted(() => fn(req));
  });
}

/** Past the month's use a request with no saved result counts as never checked, and is let through. */
const notChecked = (key: string) => onceThisMonth(key, () => letItMove(key));

/** A request the app cannot check is let through only when it has no current result: never checked, or changed since. */
async function unlessCurrent(key: string, state: { stale: boolean }): Promise<void> {
  if (state.stale) await letItMove(key);
}

define('getState', async (req) => {
  const state = await readState(issueKeyOf(req));
  // the files of the month are used up and these were never checked: the request is not held for that
  if (!state.fairUse.ok) await unlessCurrent(pageRequest(req), state);
  // what the screen shows now is what it shows when the month's use is spent
  await saveCopy(state);
  if (state.ruleOn) return state;
  // One extra read, only where the rule is not on: it decides whether the admin's button shows.
  const admin = await jira.isSiteAdmin(String(req.context?.accountId ?? ''));
  return admin ? { ...state, canAddRule: true } : state;
}, async (key) => {
  // past the month's use: the saved result from the app's own storage, and nothing is asked of Jira
  const copy = await readCopy(key);
  if (!copy) {
    await notChecked(key);
    throw new Error(FAIR_USE_FULL);
  }
  return { ...copy, saved: true, fairUse: { ...copy.fairUse, ok: false }, canAddRule: false, presentation: await getPresentation() };
});

/** A site admin adds the rule to this project's own workflow. Asked as the admin, never from an input. */
define('addWorkflowRule', async (req) => {
  if (!(await jira.isSiteAdmin(String(req.context?.accountId ?? '')))) return { on: false, message: 'Only a site admin can change a workflow.' };
  return jira.withApp(() => guardProject(issueKeyOf(req)));
});

define('testNow', async (req) => runTests(issueKeyOf(req)));

define('home', async (req) => {
  const hasDesk = await jira.hasServiceDesk();
  // On a site with a service desk a refused list is not hidden: it is how the person gets asked to allow access.
  const [projects, recent, fair] = await Promise.all([
    jira.listProjects().catch((e) => { if (hasDesk) throw e; return [] as { key: string; name: string }[]; }),
    recentRequests(),
    meter.check(),
  ]);
  const items: { key: string; summary: string; attachments: number; sample: boolean; summaryLine: string | null }[] = [];
  const { summaryLine } = await import('@cg/engine-in-good-order');
  for (const key of recent.slice(0, 12)) {
    try {
      const issue = await jira.getIssue(key);
      const stored = await jira.getProperty<any>(key, REPORT_PROP);
      items.push({
        key,
        summary: issue.summary,
        attachments: issue.attachments.length,
        sample: (await sampleKeys()).includes(key) || issue.labels.includes('cg-sample'),
        summaryLine: stored?.report ? summaryLine(stored.report) : null,
      });
    } catch (e) {
      // Forget a request only when it is gone (404). A 403 means this person may not see it; someone else still may.
      if (e instanceof jira.JiraError && e.status === 404) await forgetRequest(key);
    }
  }
  const admin = await jira.isSiteAdmin(String(req.context?.accountId ?? ''));
  return { projects, items, fairUse: { ok: fair.ok }, presentation: await getPresentation(), canMakeSampleProject: admin && !hasDesk, isAdmin: admin };
});

define('createSampleProject', async (req) => {
  const made = await makeSampleProject(String(req.context?.accountId ?? ''));
  // The sample request in the project the app just made is also written by the app, and the project's workflow gets the rule.
  return jira.withApp(async () => {
    const state = await loadSample(made.key);
    const on = await guardSample(state.issueKey);
    return on ? readState(state.issueKey) : state;
  });
});

define('loadSample', async (req) => loadSample(String(req.payload?.projectKey ?? '')));

define('addCleanCopies', async (req) => addCleanCopies(issueKeyOf(req)));

define('removeSample', async (req) => removeSample(issueKeyOf(req), String(req.context?.accountId ?? '')));

define('forgetSample', async (req) => forgetSample(issueKeyOf(req)));

define('moveFile', async (req) => {
  const key = issueKeyOf(req);
  const name = String(req.payload?.fileName ?? '');
  const slotId = req.payload?.slotId === null ? null : String(req.payload?.slotId ?? '');
  const assign = (await jira.getProperty<Record<string, string | null>>(key, ASSIGN_PROP)) ?? {};
  assign[name] = slotId;
  await jira.setProperty(key, ASSIGN_PROP, assign);
  return runTests(key);
});

define('sendMessage', async (req) => {
  const key = issueKeyOf(req);
  const text = String(req.payload?.text ?? '').trim();
  if (!text) throw new Error('Nothing to send again');
  if (text.length > 4000) throw new Error('The message is too long');
  await jira.addRequestComment(key, text, true);
  // Kept on the request, so a reload does not offer the same message as if it were new.
  await jira.setProperty(key, SENT_PROP, { at: new Date().toISOString() });
  return { sent: true };
});

const finish = (key: string, req: any) => {
  const reason = typeof req.payload?.overrideReason === 'string' ? req.payload.overrideReason : undefined;
  return markComplete(key, req.context?.accountId ?? 'unknown', reason);
};
// It opens no file, and it is how a person moves a request that has a saved result, so it works past the month's use too.
define('markComplete', async (req) => finish(issueKeyOf(req), req), async (key, req) => ({ ...(await finish(key, req)), saved: true }));

/** Jira's own small pictures of this request's image and PDF files, read as the person and kept nowhere. */
define('thumbnails', async (req) => {
  const issue = await jira.getIssue(issueKeyOf(req));
  const thumbs: Record<string, string> = {};
  // Photos only: Jira makes no small picture of a PDF here. Five at a time.
  const pictures = issue.attachments.filter((a) => /\.(jpe?g|png|heic|heif)$/i.test(a.fileName)).slice(0, 20);
  let total = 0;
  for (let i = 0; i < pictures.length; i += 5) {
    const part = pictures.slice(i, i + 5);
    const got = await Promise.all(part.map((a) => jira.thumbnail(a.id)));
    for (const [k, t] of got.entries()) {
      // The screen takes a few megabytes at most, so the pictures stop well before that.
      if (t && (total += t.length) <= 2_000_000) thumbs[part[k].fileName] = t;
    }
  }
  return { thumbs };
});

/** The bytes of one PDF of this request, read as the person and kept nowhere, so the screen can draw its pages. */
define('pdfBytes', async (req) => {
  const issue = await jira.getIssue(issueKeyOf(req));
  const a = issue.attachments.find((x) => x.fileName === String(req.payload?.fileName ?? '') && /\.pdf$/i.test(x.fileName));
  // The screen takes a few megabytes at most in one answer.
  if (!a || a.size > 3_000_000) return { base64: null };
  return { base64: Buffer.from(await jira.download(a.id)).toString('base64') };
});

/** The request type picked in the settings, or null for all request types. */
function typeIdOf(req: any): string | null {
  const id = String(req.payload?.requestTypeId ?? '');
  return /^[0-9]{1,10}$/.test(id) ? id : null;
}

define('getAdmin', async (req) => {
  // A site admin sees every project. A project admin sees their own project's lists, and none of the site wide limits.
  const siteAdmin = await jira.isAdmin();
  const projectKey = String(req.payload?.projectKey ?? '');
  if (!siteAdmin) {
    if (!projectKey) throw new Error('Only an admin can do this');
    await mustAdministerProject(projectKey);
  }
  const settings = await getSettings();
  const requestTypeId = typeIdOf(req);
  const slots = projectKey ? ((await kvs.get(requestTypeId ? `slots:${projectKey}:${requestTypeId}` : `slots:${projectKey}`)) ?? []) : [];
  const requestTypes = projectKey ? await jira.requestTypes(projectKey) : [];
  const projects = siteAdmin ? await jira.listProjects().catch(() => []) : [{ key: projectKey, name: projectKey }];
  const fair = await meter.check();
  return { siteAdmin, settings, defaults: DEFAULT_SETTINGS, projects, requestTypes, slots, presentation: await getPresentation(), proposal: projectKey ? await getProposal(projectKey) : null, fairUse: { ...fair, capGbSeconds: fair.caps.gbSecondsPerMonth, capRuns: fair.caps.runsPerMonth } };
});

define('saveSettings', async (req) => {
  await mustBeAdmin();
  const s = req.payload?.settings as Partial<Settings>;
  const next: Settings = { ...DEFAULT_SETTINGS };
  const take = (k: keyof Settings, min: number, max: number) => {
    const v = Number(s?.[k]);
    if (!Number.isFinite(v) || v < min || v > max) throw new Error(`${k} must be a number from ${min} to ${max}`);
    next[k] = v;
  };
  take('blurMinVariance', 1, 5000);
  take('blurLookBelow', 1, 5000);
  take('minLongSide', 100, 10000);
  take('minShortSide', 100, 10000);
  take('blankInkShare', 0, 0.5);
  take('nearCopyMaxBits', 0, 128);
  take('maxServerBytes', 1_000_000, 100 * 1024 * 1024);
  take('savedAgainMinDays', 0, 3650);
  await saveSettings(next);
  return { settings: next };
});

define('saveSlots', async (req) => {
  const projectKey = String(req.payload?.projectKey ?? '');
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) throw new Error('Pick a project first');
  // A site admin, or an admin of this project, every call.
  if (!(await jira.isAdmin()) && !(await jira.hasProjectPermission(projectKey, 'ADMINISTER_PROJECTS'))) throw new Error('Only an admin of this project can change its document list');
  const requestTypeId = typeIdOf(req);
  // An empty list takes the saved one away: a request type then uses the project's list, and a project the default list.
  if (Array.isArray(req.payload?.slots) && req.payload.slots.length === 0) {
    await saveSlots(projectKey, [], requestTypeId);
    return { slots: [] };
  }
  const parsed = parseSlotProposal(JSON.stringify(req.payload?.slots ?? []));
  if (!parsed.ok) throw new Error(parsed.reasons.join('. '));
  await saveSlots(projectKey, parsed.slots, requestTypeId);
  return { slots: parsed.slots };
});

// ---- Phase B: the proposal, the reworded message, presentation view, the customer's page, the queue ----------------------

/** A site admin, or an admin of that project, every call. The key must look like a project key. */
async function mustAdministerProject(projectKey: string): Promise<void> {
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) throw new Error('Pick a project first');
  if (!(await jira.isAdmin()) && !(await jira.hasProjectPermission(projectKey, 'ADMINISTER_PROJECTS'))) throw new Error('Only an admin of this project can do this');
}

define('getProposal', async (req) => {
  const projectKey = String(req.payload?.projectKey ?? '');
  await mustAdministerProject(projectKey);
  return { proposal: await getProposal(projectKey) };
});

define('acceptProposal', async (req) => {
  const projectKey = String(req.payload?.projectKey ?? '');
  await mustAdministerProject(projectKey);
  const p = await getProposal(projectKey);
  if (!p) throw new Error('There is no proposal for this project');
  await saveSlots(projectKey, p.slots, p.requestTypeId ?? null);
  await clearProposal(projectKey);
  return { slots: p.slots };
});

define('rejectProposal', async (req) => {
  const projectKey = String(req.payload?.projectKey ?? '');
  await mustAdministerProject(projectKey);
  await clearProposal(projectKey);
  return { ok: true };
});

define('useTemplateMessage', async (req) => {
  const key = issueKeyOf(req);
  await jira.deleteProperty(key, MESSAGE_PROP);
  return readState(key);
});

define('setPresentation', async (req) => {
  await mustBeAdmin();
  await setPresentation(req.payload?.on === true);
  return { presentation: await getPresentation() };
});

/** What the customer reads when their documents cannot be shown. Never an error text. */
const PORTAL_UNREADABLE = 'Your documents cannot be shown here right now. Open the request again in a moment.';
const noPortalView = () => ({ tested: false, allIn: false, slots: [], message: null, seenBefore: [], note: PORTAL_UNREADABLE });

/** The names inside a page's context, never a value: enough to see what a page gives if it ever gives no request. */
const namesIn = (o: unknown) =>
  Object.entries((o ?? {}) as Record<string, unknown>)
    .map(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? `${k}(${Object.keys(v).join(',')})` : k))
    .join(' ');

define('portal', async (req) => {
  let key: string;
  try {
    key = issueKeyOf(req);
  } catch {
    console.log(`IGGO portal: no request key. Context names: ${namesIn(req.context?.extension)}`);
    return noPortalView();
  }
  try {
    return await portalView(key);
  } catch (e) {
    // Only the app's own refusal becomes a sentence. Anything else goes on, so Jira can still ask the person to allow access.
    if ((e as Error)?.message !== 'You cannot see this request') throw e;
    return noPortalView();
  }
}, async (key) => {
  // The note alone, the same for every request: this page is for an outside person, and with no Jira call nothing here
  // can ask whether they may see this one.
  if (!(await readCopy(key))) await notChecked(key);
  return { ...noPortalView(), note: FAIR_USE_FULL };
});

define('portalPlace', async (req) => placeFile(issueKeyOf(req), String(req.payload?.fileName ?? ''), String(req.payload?.slotId ?? '')));

// The queue page sits in one service project: it lists that project's requests only.
define('queue', async (req) => ({ rows: await queueRows(req.context?.extension?.project?.key), presentation: await getPresentation() }));

export const handler = resolver.getDefinitions();
