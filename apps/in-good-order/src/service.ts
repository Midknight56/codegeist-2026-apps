import { createHash } from 'node:crypto';
import { buildMessage, canComplete, summaryLine, testRequest, HARLOW_SLOTS, MAX_FILES_PER_RUN, type FileInput, type FileReport, type LockResult, type Override, type RequestReport, type Settings, type Slot, hamming, dayOf } from '@cg/engine-in-good-order';
import type { Measured } from '@cg/engine-in-good-order/src/run';
import { decodeImage } from '@cg/engine-in-good-order/src/decode';
import { FAIR_USE_FULL, PAUSED_PROP } from './fair-use';
import { letItMove } from './limit';
import { saveCopy } from './saved';
import * as jira from './jira';
import { plural } from '@cg/kit';
import { validateOverride } from '@cg/engine-in-good-order';
import { SAMPLE_CLEAN_FILES, SAMPLE_FILES } from './sample-pack.generated';
import { addSampleKey, dropSampleKey, forgetRequest, getPresentation, getSettings, getSlots, meter, notePrint, requestsWithPrint, noteRequest, sampleKeys, clearSampleProject, getSampleProject, setSampleProject, ruleOnProject, setRuleOnProject } from './store';
import { handTo, type HandTo } from './graph';
export { displayNames } from './jira';
import { loadPdfjs } from './pdfjs';
import { randomUUID } from 'node:crypto';
import { guarded, ruleAri } from './workflow';
import { getAppContext } from '@forge/api';

export const REPORT_PROP = 'cg.iggo.report';
export const ASSIGN_PROP = 'cg.iggo.assign';
export const OVERRIDE_PROP = 'cg.iggo.override';
export const COMPLETE_PROP = 'cg.iggo.complete';
export const SAMPLE_PROP = 'cg.sample';
export const MESSAGE_PROP = 'cg.iggo.message';
/** What each file gave on its own, by attachment, so a file is read and counted once. No file content: results and a short code. */
export const MEASURED_PROP = 'cg.iggo.measured';

interface Kept { config: string; files: Record<string, Measured> }

/** A short code for a piece of text (FNV 1a), to see whether it changed. */
export function codeOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}
/** The document list and the limits a result was made with. */
export const configOf = (settings: Settings, slots: Slot[]) => codeOf(JSON.stringify([settings, slots]));

/** A file of this request that the same customer sent before, on another request. */
export interface SeenBefore { file: string; name: string; key: string; at: string }

export interface StoredReport {
  seenBefore?: SeenBefore[];
  testedAt: string;
  ms: number;
  /** Attachment ids in the order the files were tested. */
  attachmentIds: string[];
  /** The document list and limits used. Absent on results from before this was kept. */
  config?: string;
  report: RequestReport;
}

/** Keep the stored property under Jira's 32,768 character limit. Drops measured numbers and the text sample. */
function slim(r: RequestReport): RequestReport {
  return {
    ...r,
    files: r.files.map((f): FileReport => ({
      ...f,
      textSample: undefined,
      results: f.results.map((x) => ({ id: x.id, status: x.status, reason: x.reason, ...(x.page ? { page: x.page } : {}), ...(x.info ? { info: x.info } : {}), ...(x.data ? { data: x.data } : {}) })),
      failures: f.failures.map((x) => ({ id: x.id, status: x.status, reason: x.reason, ...(x.page ? { page: x.page } : {}) })),
    })),
  };
}

const PROPERTY_ROOM = 30000;
const short = (s: string) => (s.length > 90 ? `${s.slice(0, 87)}...` : s);

/**
 * Jira holds at most 32768 bytes in one property. A request with many failing pages is cut down step by step until it fits: passing
 * checks first, then repeats. Every file keeps its name, its verdict and its short code, and every failing slot keeps its first reasons.
 */
export function fitProperty(stored: StoredReport): StoredReport {
  const big = () => Buffer.byteLength(JSON.stringify(stored)) > PROPERTY_ROOM;
  const files = (cut: (f: FileReport) => FileReport) => { stored.report.files = stored.report.files.map(cut); };
  if (big()) files((f) => ({ ...f, results: f.results.filter((r) => r.status !== 'pass') }));
  for (const keep of [8, 3, 1]) {
    if (!big()) break;
    files((f) => ({ ...f, results: f.results.slice(0, keep), failures: f.failures.slice(0, keep).map((x) => ({ ...x, reason: short(x.reason) })) }));
    stored.report.slots = stored.report.slots.map((s) => ({ ...s, reasons: s.reasons.slice(0, keep).map(short) }));
  }
  if (big()) files((f) => ({ ...f, results: [], infos: [] }));
  return stored;
}

export const SENT_PROP = 'cg.iggo.sent';

export interface State {
  sentAt?: string | null;
  issueKey: string;
  summary: string;
  projectKey: string;
  isSample: boolean;
  /** True when the app put the workflow rule on this project, so Jira itself refuses to resolve a request that is not complete. */
  ruleOn?: boolean;
  /** A site admin may add the rule to this project's workflow with one press. */
  canAddRule?: boolean;
  /** The request type of the sample request, or null when it was made as a plain work item. */
  requestType: string | null;
  slots: Slot[];
  slotSource: 'sample' | 'type' | 'project' | 'default';
  settings: Settings;
  attachments: jira.Attachment[];
  /** True when the attachments, the document list or a limit changed since the last test. */
  stale: boolean;
  testedAt: string | null;
  report: RequestReport | null;
  attachmentIds: string[];
  summaryLine: string | null;
  message: string | null;
  lock: LockResult | null;
  override: Override | null;
  completed: { at: string; overridden: boolean } | null;
  fairUse: { ok: boolean; usedGbSeconds: number; usedRuns: number; capGbSeconds: number; capRuns: number | undefined };
  /** A message the agent reworded and code confirmed, still for the tested files. Null when none or out of date. */
  reworded: { text: string; at: string } | null;
  /** Who a complete request goes to, from the Teamwork Graph with the project lead as fallback. */
  handTo: HandTo | null;
  /** "Could not read: ..." for the graph, or null. */
  couldNotRead: string | null;
  /** Presentation view: no outside names, no sample words on screen. */
  presentation: boolean;
  seenBefore: SeenBefore[];
}

export async function readState(issueKey: string): Promise<State> {
  const issue = await jira.getIssue(issueKey);
  const sampleProp = await jira.getProperty<{ requestType?: string | null }>(issueKey, SAMPLE_PROP);
  const isSample = issue.labels.includes('cg-sample') || !!sampleProp;
  const [settings, { slots, source }, stored, override, completed, assign, fair, presentation, rewordedRaw] = await Promise.all([
    getSettings(),
    (isSample ? Promise.resolve(null) : jira.requestTypeOf(issueKey)).then((type) => getSlots(issue.projectKey, isSample, HARLOW_SLOTS, type)),
    jira.getProperty<StoredReport>(issueKey, REPORT_PROP),
    jira.getProperty<Override>(issueKey, OVERRIDE_PROP),
    jira.getProperty<{ at: string; overridden: boolean }>(issueKey, COMPLETE_PROP),
    jira.getProperty<Record<string, string | null>>(issueKey, ASSIGN_PROP),
    meter.check(),
    getPresentation(),
    jira.getProperty<{ text: string; at: string; forTestedAt?: string | null; forMessage?: string }>(issueKey, MESSAGE_PROP),
  ]);
  const sent = await jira.getProperty<{ at: string }>(issueKey, SENT_PROP);
  void assign;
  const ids = issue.attachments.map((a) => a.id).slice(0, MAX_FILES_PER_RUN);
  const stale = !stored || JSON.stringify(stored.attachmentIds) !== JSON.stringify(ids) || (!!stored.config && stored.config !== configOf(settings, slots));
  const report = stored?.report ?? null;
  const template = report ? buildMessage(report) : null;
  // A rewording holds while the checks still give the same message, so "Check now" on the same files keeps it.
  const holds = !!rewordedRaw && !!stored && !stale && (rewordedRaw.forMessage ? !!template && rewordedRaw.forMessage === codeOf(template) : rewordedRaw.forTestedAt === stored.testedAt);
  const hand = report ? await handTo(issue.projectKey).catch(() => ({ handTo: null, couldNotRead: 'Could not read: teams.' })) : { handTo: null, couldNotRead: null };
  const madeHere = isSample ? await getSampleProject() : null;
  return {
    issueKey,
    summary: issue.summary,
    projectKey: issue.projectKey,
    isSample,
    ...((madeHere?.guarded && madeHere.key === issue.projectKey) || (await ruleOnProject(issue.projectKey)) ? { ruleOn: true } : {}),
    requestType: sampleProp?.requestType ?? null,
    slots,
    slotSource: source,
    settings,
    attachments: issue.attachments,
    stale,
    testedAt: stored?.testedAt ?? null,
    report,
    attachmentIds: stored?.attachmentIds ?? [],
    summaryLine: report ? summaryLine(report) : null,
    message: template,
    lock: report ? canComplete(report, override ?? undefined) : null,
    override: override ?? null,
    completed: completed ?? null,
    fairUse: {
      ok: fair.ok,
      usedGbSeconds: Math.round(fair.usedGbSeconds * 10) / 10,
      usedRuns: fair.usedRuns,
      capGbSeconds: fair.caps.gbSecondsPerMonth,
      capRuns: fair.caps.runsPerMonth,
    },
    reworded: holds ? { text: rewordedRaw!.text, at: rewordedRaw!.at } : null,
    // Only a message sent after the last check still speaks for these results.
    sentAt: sent && stored && sent.at >= stored.testedAt ? sent.at : null,
    handTo: hand.handTo,
    couldNotRead: hand.couldNotRead,
    presentation,
    seenBefore: stored?.seenBefore ?? [],
  };
}

export const fairUseLeft = async () => (await meter.check()).ok;
/** One file checked is one file of the month. The time is counted by the call around it. */
export const countFiles = (files: number) => meter.charge(0, files);

/**
 * Tests the files. With `persist` false it only computes: no property on the request, no entry in the recent list. A GET action uses that,
 * because a read must not write. (The fair use counter still counts the work, as accounting.)
 */
export async function runTests(issueKey: string, persist = true): Promise<State> {
  const started = Date.now();
  const issue = await jira.getIssue(issueKey);
  const isSample = issue.labels.includes('cg-sample') || !!(await jira.getProperty(issueKey, SAMPLE_PROP));
  const settings = await getSettings();
  const { slots } = await getSlots(issue.projectKey, isSample, HARLOW_SLOTS, isSample ? null : await jira.requestTypeOf(issue.key));
  const assign = (await jira.getProperty<Record<string, string | null>>(issueKey, ASSIGN_PROP)) ?? {};
  const use = issue.attachments.slice(0, MAX_FILES_PER_RUN);
  const config = configOf(settings, slots);
  const kept = await jira.getProperty<Kept>(issueKey, MEASURED_PROP);
  const known = kept?.config === config ? kept.files : {};
  const fresh = use.filter((a) => !known[a.id]);
  // Only a file that has not been checked costs anything, so a move on a spent month still works.
  if (fresh.length && !(await meter.check()).ok) {
    if (persist) await letItMove(issueKey);
    throw new Error(FAIR_USE_FULL);
  }
  const files: FileInput[] = [];
  for (const a of use) {
    if (known[a.id]) files.push({ name: a.fileName, bytes: new Uint8Array(0), known: known[a.id] });
    else if (a.size > settings.maxServerBytes) files.push({ name: a.fileName, bytes: new Uint8Array(0), tooLarge: a.size });
    else {
      try {
        files.push({ name: a.fileName, bytes: await jira.download(a.id) });
      } catch {
        files.push({ name: a.fileName, bytes: new Uint8Array(0), unread: true });
      }
    }
  }
  const pdfjs = await loadPdfjs();
  // What the same customer sent before, from the results kept on their other requests. No file is kept, only its fingerprint.
  const earlier = issue.reporterId ? await jira.sameCustomerRequests(issue.projectKey, issue.reporterId, issue.key, REPORT_PROP).catch(() => []) : [];
  // Jira's search is some seconds behind. The app's own note of fingerprints is not, and the request itself says whose it was.
  if (issue.reporterId) {
    const prints = use.flatMap((a, i) => (known[a.id]?.sha256 ? [known[a.id].sha256] : files[i].bytes.length ? [createHash('sha256').update(files[i].bytes).digest('hex')] : []));
    const more = new Set<string>();
    for (const sha of prints) for (const key of await requestsWithPrint(issue.projectKey, sha)) if (key !== issue.key && !earlier.some((e) => e.key === key)) more.add(key);
    for (const key of [...more].slice(0, 10)) {
      try {
        const other = await jira.getIssue(key);
        if (other.reporterId !== issue.reporterId || other.projectKey !== issue.projectKey) continue;
        const value = await jira.getProperty(key, REPORT_PROP);
        if (value) earlier.push({ key, value });
      } catch { /* a request that was deleted or cannot be read says nothing */ }
    }
  }
  const seen = earlier
    .flatMap((e) => {
      const v = e.value as StoredReport;
      return (v.report?.files ?? []).filter((f) => f.sha256).map((f) => ({ name: f.name, sha256: f.sha256, requestKey: e.key, at: v.testedAt }));
    })
    .sort((a, b) => a.at.localeCompare(b.at));
  const measured: Record<string, Measured> = {};
  const report = await testRequest(files, slots, { pdfjs, settings, seen, decode: decodeImage, onMeasured: (i, m) => { measured[use[i].id] = m; } }, assign);
  // A new photo of a page already sent has other bytes, so it is found by how it looks. It is said to the agent and fails nothing.
  const pictures = earlier.flatMap((e) => ((e.value as StoredReport).report?.files ?? []).filter((f) => f.phash).map((f) => ({ ...f, key: e.key, at: (e.value as StoredReport).testedAt })));
  for (const f of report.files) {
    if (!f.phash || seen.some((x) => x.sha256 === f.sha256)) continue;
    const near = pictures.find((o) => o.sha256 !== f.sha256 && hamming(f.phash!, o.phash!) <= settings.nearCopyMaxBits);
    if (near) f.infos = [...f.infos, `Looks like '${near.name}' on ${near.key}, checked ${dayOf(near.at)}`];
  }
  const seenBefore: SeenBefore[] = report.files.flatMap((f) => {
    const first = f.sha256 ? seen.find((x) => x.sha256 === f.sha256) : undefined;
    return first ? [{ file: f.name, name: first.name, key: first.requestKey, at: first.at }] : [];
  });
  report.notTested += issue.attachments.length - use.length;
  const ms = Date.now() - started;
  const stored: StoredReport = { testedAt: new Date().toISOString(), ms, attachmentIds: use.map((a) => a.id), config, report: slim(report), seenBefore };
  fitProperty(stored);
  await countFiles(fresh.length);
  if (!persist) {
    const base = await readState(issue.key);
    const full = stored.report;
    return { ...base, seenBefore, stale: false, testedAt: stored.testedAt, report: full, attachmentIds: stored.attachmentIds, summaryLine: summaryLine(full), message: buildMessage(full), lock: canComplete(full, base.override ?? undefined) };
  }
  // "Documents complete" holds for the files it was given for. Changed files that do not pass take the mark away, so a workflow
  // rule that reads it cannot let the request move on.
  const before = await jira.getProperty<StoredReport>(issue.key, REPORT_PROP);
  const sameFiles = !!before && JSON.stringify(before.attachmentIds) === JSON.stringify(stored.attachmentIds);
  if (!sameFiles && !canComplete(stored.report).ok && (await jira.getProperty(issue.key, COMPLETE_PROP))) {
    await jira.deleteProperty(issue.key, COMPLETE_PROP);
    await jira.deleteProperty(issue.key, OVERRIDE_PROP);
  }
  await jira.setProperty(issue.key, REPORT_PROP, stored);
  // there is a result again: a mark from a spent month no longer lets the request through
  await jira.deleteProperty(issue.key, PAUSED_PROP).catch(() => {});
  if (issue.reporterId) for (const f of report.files) if (f.sha256) await notePrint(issue.projectKey, f.sha256, issue.key).catch(() => {});
  // As many as fit in one property. The rest are read again next time.
  const room = Object.entries(measured);
  while (room.length && Buffer.byteLength(JSON.stringify({ config, files: Object.fromEntries(room) })) > PROPERTY_ROOM) room.pop();
  await jira.setProperty(issue.key, MEASURED_PROP, { config, files: Object.fromEntries(room) }).catch(() => {});
  await noteRequest(issue.key);
  const state = await readState(issue.key);
  await saveCopy(state);
  return state;
}

const mimeOf = (name: string) => (name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.png') ? 'image/png' : 'image/jpeg');
const fromB64 = (b: string) => new Uint8Array(Buffer.from(b, 'base64'));

/** Jira's own "General service management" template: it makes the Queues and the portal (a REST project of the wrong type never got them). */
export const SERVICE_TEMPLATE = 'com.atlassian.servicedesk:company-managed-general-service-project';
/** Written into the description of the project the sample made. The project is removed only while this is still there. */
export const SAMPLE_PROJECT_MARK = '[Made by the In Good Order sample]';

/**
 * An empty site: make a service project for the sample. A site admin only, checked here every call by the caller's own account.
 * The work runs as the app, so the person is not asked to allow access before they have seen anything. It touches only the new project.
 */
export async function makeSampleProject(accountId: string): Promise<{ key: string }> {
  if (!accountId || !(await jira.isSiteAdmin(accountId))) throw new Error('Only a site admin can make a new project here');
  return jira.withApp(async () => {
    // A key and a name that are both free: IGO and "Harlow Mutual desk", then IGO2 and "Harlow Mutual desk 2", and so on.
    for (let n = 1; n <= 20; n++) {
      const key = n === 1 ? 'IGO' : `IGO${n}`;
      if (!(await jira.projectKeyFree(key))) continue;
      try {
        const made = await jira.createProject({
          key,
          name: n === 1 ? 'Harlow Mutual desk' : `Harlow Mutual desk ${n}`,
          description: `Made so you can try In Good Order. Removed with the sample. ${SAMPLE_PROJECT_MARK}`,
          projectTypeKey: 'service_desk',
          projectTemplateKey: SERVICE_TEMPLATE,
          leadAccountId: accountId,
        });
        await setSampleProject({ key: made.key, id: made.id, at: new Date().toISOString() });
        await jira.giveProjectAdmin(made.key, accountId);
        return { key: made.key };
      } catch (e: any) {
        if (!String(e?.message ?? e).includes('projectName')) throw e;
      }
    }
    throw new Error('No free project name was found for the new project');
  });
}

/**
 * Puts the rule on the sample project's own workflow. Only in the project this app made and recorded. A refusal by Jira leaves the
 * sample working without the rule.
 */
export async function guardSample(issueKey: string): Promise<boolean> {
  try {
    const app = getAppContext();
    const ari = ruleAri(app.appAri.appId, app.environmentAri.environmentId);
    const made = await getSampleProject();
    if (!ari || !made) return false;
    const at = await jira.projectAndTypeOf(issueKey);
    if (at.projectKey !== made.key) return false;
    const body = guarded(await jira.workflowsOf(at.projectId, at.issueTypeId), made.key, ari, () => randomUUID());
    if (!body) return false;
    await jira.updateWorkflows(body);
    await setSampleProject({ ...made, guarded: true });
    return true;
  } catch (e: any) {
    console.log(`IGGO new project: the workflow rule was not added: ${String(e?.message ?? e).slice(0, 200)}`);
    return false;
  }
}

/**
 * One press by a site admin: the rule on this project's own workflow, in any project. A workflow that other projects share is left
 * alone (its name does not start with the project's key), and the answer says how to add the rule by hand.
 */
export async function guardProject(issueKey: string): Promise<{ on: boolean; message: string }> {
  try {
    const app = getAppContext();
    const ari = ruleAri(app.appAri.appId, app.environmentAri.environmentId);
    if (!ari) return { on: false, message: 'The app could not name its rule.' };
    const at = await jira.projectAndTypeOf(issueKey);
    if (await ruleOnProject(at.projectKey)) return { on: true, message: BY_JIRA };
    const read = await jira.workflowsOf(at.projectId, at.issueTypeId);
    const alone = await usedByThisProjectAlone(read, at.projectId);
    const body = guarded(read, at.projectKey, ari, () => randomUUID(), (w: any) => alone.has(String(w.name)));
    if (!body) return { on: false, message: `This project uses a workflow that other projects share, so the app leaves it alone. In Jira, open the workflow, choose the step into Done, then Rules, Add rule, Validator, and pick "Documents are complete".` };
    await jira.updateWorkflows(body);
    await setRuleOnProject(at.projectKey);
    return { on: true, message: BY_JIRA };
  } catch (e: any) {
    return { on: false, message: `Jira did not allow it: ${String(e?.message ?? e).slice(0, 160)}` };
  }
}
/** The names of the workflows, among those read, that no project but this one uses. A name that says so is not trusted: a key can be renamed. */
async function usedByThisProjectAlone(read: any, projectId: string): Promise<Set<string>> {
  return jira.ownWorkflows((read?.workflows ?? []).map((w: any) => String(w.name)), projectId);
}
const BY_JIRA = 'The rule is on this project\'s workflow. Jira now refuses Resolved until the documents are complete.';

export async function loadSample(projectKey: string): Promise<State> {
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) throw new Error('Pick a project first');
  const made = await jira.createRequestIssue(projectKey, 'Open a business account (Harlow Mutual)');
  await addSampleKey(made.key);
  await jira.setProperty(made.key, SAMPLE_PROP, { app: 'in-good-order', loadedAt: new Date().toISOString(), requestType: made.requestType });
  for (const f of SAMPLE_FILES) await jira.attachFile(made.key, f.name, fromB64(f.base64), mimeOf(f.name));
  return runTests(made.key);
}

export async function addCleanCopies(key: string): Promise<State> {
  const state = await readState(key);
  if (!state.isSample) throw new Error('The clean copies belong to the starter request only');
  const have = new Set(state.attachments.map((a) => a.fileName));
  for (const f of SAMPLE_CLEAN_FILES) if (!have.has(f.name)) await jira.attachFile(key, f.name, fromB64(f.base64), mimeOf(f.name));
  return runTests(key);
}

/**
 * "Remove the starter". A project the app made that holds nothing but the sample goes whole, which a Jira admin may do even where the
 * project gives them no right to delete a single work item (seen live, 8 Dec 2026). Anywhere else the request is deleted only where
 * the person may delete; otherwise it is refused before anything is tried. `accountId` is the caller; the self test has none.
 */
export async function removeSample(key: string, accountId = ''): Promise<{ message: string }> {
  // Only a request that the sample loader made is removed. A label or a property is something any person can set on any request,
  // so they prove nothing: the loader's own list does.
  if (!(await sampleKeys()).includes(key)) throw new Error('This request was not made by the app, so it is left alone');
  const issue = await jira.getIssue(key);
  const files = issue.attachments.length;
  const person = jira.currentActor() === 'user';
  const sampleProject = await getSampleProject();
  const inOurProject = !!sampleProject && issue.projectKey === sampleProject.key && ((await jira.projectDescription(sampleProject.key)) ?? '').includes(SAMPLE_PROJECT_MARK);
  const others = inOurProject && ((await sampleKeys()).some((k) => k !== key && k.startsWith(`${sampleProject!.key}-`)) || (await jira.projectHasOtherRequests(sampleProject!.key, key)));
  const admin = person && inOurProject && (await jira.isSiteAdmin(accountId));
  const refused = (e: unknown) => {
    console.log(`IGGO remove ${key}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    return new Error(`${key} could not be deleted. Delete it yourself, or press "Let it go".`);
  };
  const done = async () => {
    await dropSampleKey(key);
    await forgetRequest(key);
  };

  if (inOurProject && !others) {
    if (person && !admin) throw new Error('Only an admin of the site can remove the project the app made.');
    await jira.withApp(async () => jira.deleteProject(sampleProject!.key)).catch((e) => { throw refused(e); });
    await done();
    await clearSampleProject();
    return { message: `Removed the project ${sampleProject!.key} with ${plural(1, 'request')} and ${plural(files, 'file')}. Nothing else was touched.` };
  }

  const may = !person || (await jira.hasProjectPermission(issue.projectKey, 'DELETE_ISSUES'));
  if (!may && !admin) throw new Error(`You may not delete work items in ${issue.projectKey}, so the request stays. Ask a project admin to delete it, or press "Let it go".`);
  // In the app's own project a Jira admin's wish is carried out by the app, which made the request.
  await (may ? (async () => jira.deleteIssue(key))() : jira.withApp(async () => jira.deleteIssue(key))).catch((e) => { throw refused(e); });
  await done();
  const stays = others ? ` The project ${sampleProject!.key} stays, because it holds other requests.` : '';
  return { message: `Removed ${plural(1, 'request')} and ${plural(files, 'file')}.${stays} Nothing else was touched.` };
}

/** Lets go of a sample request the app cannot delete: its own note of it goes, the work item stays. */
export async function forgetSample(key: string): Promise<{ message: string }> {
  if (!(await sampleKeys()).includes(key)) throw new Error('This request was not made by the app, so it is left alone');
  await dropSampleKey(key);
  await forgetRequest(key);
  return { message: `The app forgot ${key}. The request itself is still there. Delete it yourself if you want it gone.` };
}

export async function markComplete(key: string, accountId: string, overrideReason?: string): Promise<State> {
  const state = await readState(key);
  if (!state.report) throw new Error('Check the files first');
  let override: Override | undefined;
  if (overrideReason) {
    const v = validateOverride(overrideReason);
    if (!v.ok) throw new Error(v.message);
    override = { reason: overrideReason.trim(), at: new Date().toISOString() };
  }
  const lock = canComplete(state.report, override);
  if (!lock.ok) throw new Error(lock.reason);
  if (override) {
    await jira.setProperty(key, OVERRIDE_PROP, override);
    await jira.addRequestComment(key, `Documents complete with an override.\n\nReason: ${override.reason}\n\nNot passing: ${lock.failing.join(', ')}`, false);
  } else {
    await jira.addRequestComment(key, 'Documents complete. Every required document passes.', false);
  }
  await jira.setProperty(key, COMPLETE_PROP, { at: new Date().toISOString(), overridden: !!override });
  const done = await readState(key);
  await saveCopy(done);
  return done;
}

/** The read-only twin of runTests, for GET actions. */
export const previewTests = (issueKey: string): Promise<State> => runTests(issueKey, false);
