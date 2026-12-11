// The Rovo actions. The agent proposes, the person confirms (Rovo asks for a click on every write), and plain code checks.
// An action never trusts its inputs: the person is read from the context, and every refusal says why and writes nothing.
import { plural, refusal, toolResult } from '@cg/kit';
import { buildMessage, checkReword, parseSlotProposal, testFile, type FileReport, dayOf } from '@cg/engine-in-good-order';
import { decodeImage } from '@cg/engine-in-good-order/src/decode';
import { FAIR_USE_FULL } from './fair-use';
import * as jira from './jira';
import { counted, spent } from './limit';
import { loadPdfjs } from './pdfjs';
import { MESSAGE_PROP as MSG, REPORT_PROP, codeOf, countFiles, fairUseLeft, previewTests, readState, type State } from './service';
import { SMALL_MEMORY_MB, getProposal, getSettings, saveProposal } from './store';
import { handTo } from './graph';

export const MESSAGE_PROP = MSG;
const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const PROJECT = /^[A-Z][A-Z0-9_]+$/;

function keyOf(payload: any): string | null {
  const c = payload?.context;
  const k = payload?.issueKey ?? payload?.request ?? c?.jira?.issueKey ?? c?.issueKey ?? c?.extension?.issue?.key;
  return typeof k === 'string' && KEY.test(k.trim().toUpperCase()) ? k.trim().toUpperCase() : null;
}
const who = (context: any): string => context?.principal?.accountId ?? 'unknown';
const NO_KEY = readError(['Say which request. Give its key, such as HM-12']);

/** A read that could not answer. A GET never "saves", so it never says "Not saved". */
function readError(reasons: string[]): string {
  return `Could not answer. ${reasons.map((r) => r.trim().replace(/\.+$/, '')).filter(Boolean).join('. ')}.`;
}

/** Jira says gone (404), not allowed (403) or something else: a clean sentence, and nothing was written. */
function jiraWords(e: unknown, key: string): string {
  const status = e instanceof jira.JiraError ? e.status : 0;
  if (status === 404) return `Request ${key} was not found, or you may not see it`;
  if (status === 403 || status === 401) return `You may not see or change request ${key}`;
  return `Request ${key} could not be read just now. Try again`;
}

/** The stored result, or a fresh run when there is none or the files changed. Over 15 files the run is left to the panel (55 second limit). */
async function fresh(key: string): Promise<{ state: State; note?: string }> {
  let state = await readState(key);
  if (state.report && !state.stale) return { state };
  if (state.attachments.length > 15) return { state, note: 'There are more than 15 files. Open the Documents panel on the request to check them.' };
  if (!state.fairUse.ok) return { state, note: FAIR_USE_FULL };
  if (state.attachments.length === 0) return { state, note: 'No files are attached yet.' };
  state = await previewTests(key); // computed in memory: a GET writes nothing
  return { state };
}

function slotRows(state: State) {
  const r = state.report;
  return (r?.slots ?? []).map((s) => ({ document: s.slotName, required: s.required, status: s.status, file: s.file ?? null, reasons: s.reasons }));
}

/** Said before the teams line, so it is never taken for a reason the request cannot move on (seen live, 7 Dec 2026). */
const HAND_TO_ONLY = 'Only about who to hand to, not about the request. This is not an error and it blocks nothing: the state of the request comes from the documents.';

async function common(key: string) {
  const { state, note } = await fresh(key);
  const hand = await handTo(state.projectKey).catch(() => ({ handTo: null, couldNotRead: 'Could not read: teams.' }));
  return { state, note, hand };
}

/** GET. What is this request waiting for? */
async function statusOf(payload: any): Promise<string> {
  const key = keyOf(payload);
  if (!key) return NO_KEY;
  try {
    return await documentsStatusInner(key);
  } catch (e) {
    return readError([jiraWords(e, key)]);
  }
}

async function documentsStatusInner(key: string): Promise<string> {
  const { state, note, hand } = await common(key);
  if (!state.report) return toolResult({ request: key, summary: note ?? 'The files are not checked yet.' }, [{ label: `${key}`, url: `/browse/${key}` }], `/browse/${key}`);
  return toolResult(
    { request: key, summary: state.summaryLine, documents: slotRows(state), seenBefore: state.seenBefore.map((x) => `'${x.file}' was sent before as '${x.name}' on ${x.key}, checked ${dayOf(x.at)}`), locked: state.lock && !state.lock.ok ? state.lock.reason : null, complete: !!state.completed, requestBlocked: !!(state.lock && !state.lock.ok), handTo: hand.handTo?.label ?? null, handToNote: hand.couldNotRead ? `${HAND_TO_ONLY} ${hand.couldNotRead}` : null, note: note ?? null },
    [{ label: `${key}: Documents panel`, url: `/browse/${key}` }],
    `/browse/${key}`,
  );
}

/** GET. Only what must be sent again, with the file, the page and the reason. */
async function missingOf(payload: any): Promise<string> {
  const key = keyOf(payload);
  if (!key) return NO_KEY;
  try {
    return await whatIsMissingInner(key);
  } catch (e) {
    return readError([jiraWords(e, key)]);
  }
}

async function whatIsMissingInner(key: string): Promise<string> {
  const { state, note } = await fresh(key);
  if (!state.report) return toolResult({ request: key, missing: [], summary: note ?? 'The files are not checked yet.' }, [{ label: key, url: `/browse/${key}` }], `/browse/${key}`);
  const rows = slotRows(state).filter((s) => s.status === 'fail' || (s.required && (s.status === 'empty' || s.status === 'cannot')));
  const missing = rows.map((s) => ({ document: s.document, file: s.file, why: s.status === 'empty' ? 'not received yet' : s.reasons.join('; ') || 'could not be checked here' }));
  // A failing file with no slot is also asked for again (the message to the customer lists it).
  for (const name of state.report.unsorted) {
    const f = state.report.files.find((x) => x.name === name);
    if (f && f.verdict === 'fail') missing.push({ document: 'Unsorted file', file: name, why: f.failures.map((x) => x.reason).join('; ') });
  }
  return toolResult({ request: key, missing, summary: state.summaryLine, note: note ?? null }, [{ label: `${key}: Documents panel`, url: `/browse/${key}` }], `/browse/${key}`);
}

/** GET. Tests one attachment on its own and returns each test with its result. */
async function checkOne(payload: any): Promise<string> {
  const id = String(payload?.attachmentId ?? '').trim();
  if (!/^\d{1,12}$/.test(id)) return readError(['Give the attachment id, a number']);
  const meta = await jira.attachmentMeta(id);
  if (!meta) return readError([`Attachment ${id} was not found, or you may not see it`]);
  const settings = await getSettings();
  if (!(await fairUseLeft())) return FAIR_USE_FULL;
  if (meta.size > settings.maxServerBytes) return toolResult({ attachment: id, file: meta.fileName, result: 'Too large to check automatically: open and check this file by hand' }, [{ label: meta.fileName }]);
  let bytes: Uint8Array;
  try {
    bytes = await jira.download(id);
  } catch {
    return readError([`Could not download attachment ${id}`]);
  }
  const pdfjs = await loadPdfjs();
  const report: FileReport = await testFile({ name: meta.fileName, bytes }, { pdfjs, settings, seen: [], decode: decodeImage });
  // One file checked is one file of the month, whoever asked for it.
  await countFiles(1);
  return toolResult(
    { attachment: id, file: report.name, verdict: report.verdict, tests: report.results.map((r) => ({ test: r.id, result: r.status, why: r.reason, page: r.page ?? null })), notes: report.infos },
    [{ label: report.name }],
  );
}

/** GET. The message the template would send to the customer, built by code. */
async function messageOf(payload: any): Promise<string> {
  const key = keyOf(payload);
  if (!key) return NO_KEY;
  try {
    return await resendMessageInner(key);
  } catch (e) {
    return readError([jiraWords(e, key)]);
  }
}

async function resendMessageInner(key: string): Promise<string> {
  const { state, note } = await fresh(key);
  const msg = state.report ? buildMessage(state.report) : null;
  return toolResult({ request: key, message: msg, nothingToSend: !!state.report && msg === null, note: note ?? (state.report ? null : 'The files are not checked yet.') }, [{ label: `${key}: Documents panel`, url: `/browse/${key}` }], `/browse/${key}`);
}

/** UPDATE. Keeps a reworded message only if code confirms every file, page and reason in it. Otherwise the template text is kept. */
async function keepMessage(payload: any, context: any): Promise<string> {
  const key = keyOf(payload);
  if (!key) return refusal(['Say which request. Give its key, such as HM-12']);
  try {
    return await saveCustomerMessageInner(key, payload, context);
  } catch (e) {
    return `${refusal([jiraWords(e, key)])} Nothing was saved.`;
  }
}

async function saveCustomerMessageInner(key: string, payload: any, context: any): Promise<string> {
  const text = String(payload?.text ?? '').trim();
  if (!text) return refusal(['The message is empty']);
  if (text.length > 4000) return refusal(['The message is too long (4,000 characters at most)']);
  const state = await readState(key);
  if (!state.report) return refusal(['The files have not been looked at yet, so there is nothing to compare the message with']);
  // The words come first: a message that says all is fine over a failing file is refused for that, even when the checks are old, so the
  // strongest reason is the one a person reads. Only a message that passes is then held back for a fresh check.
  const check = checkReword(text, state.report);
  if (!check.ok) return `${refusal(check.reasons)} The template message is kept.${state.stale ? ' The checks are also out of date: check them again.' : ''}`;
  if (state.stale) return refusal(['The files, the document list or a limit changed since the last check. Check them again first']);
  await jira.setProperty(key, MESSAGE_PROP, { text, at: new Date().toISOString(), forMessage: codeOf(state.message ?? '') });
  return `Saved. The reworded message is in the Documents panel of ${key}, ready for a person to send. Every file, page and reason in it was confirmed by the checks.`;
}

/** CREATE. A proposal for the document list of a project. An admin has to accept it. */
async function proposeList(payload: any, context: any): Promise<string> {
  const c = payload?.context;
  const raw = String(payload?.projectKey ?? c?.jira?.projectKey ?? c?.projectKey ?? '').trim().toUpperCase();
  if (!PROJECT.test(raw)) return refusal(['Say which project, by its key, such as HM']);
  if (!(await jira.hasProjectPermission(raw, 'BROWSE_PROJECTS'))) return refusal([`You may not see project ${raw}`]);
  const parsed = parseSlotProposal(String(payload?.slotsJson ?? ''));
  if (!parsed.ok) return refusal(parsed.reasons);
  if (await getProposal(raw)) return refusal([`A proposal for ${raw} is waiting. An admin has to accept or reject it first`]);
  const asked = String(payload?.requestType ?? '').trim();
  let type: { id: string; name: string } | undefined;
  if (asked) {
    const types = await jira.requestTypes(raw);
    type = types.find((t) => t.id === asked || t.name.toLowerCase() === asked.toLowerCase());
    if (!type) return refusal([`There is no request type "${asked}" in ${raw}${types.length ? `. It has: ${types.map((t) => t.name).join(', ')}` : ''}`]);
  }
  await saveProposal(raw, { slots: parsed.slots, at: new Date().toISOString(), ...(type ? { requestTypeId: type.id, requestTypeName: type.name } : {}) });
  return `Saved as a proposal of ${plural(parsed.slots.length, 'document')} for ${type ? `${type.name} in ${raw}` : raw}. It is not in use yet: an admin accepts it on the admin page.`;
}

/** Every chat and outside tool call goes through here: counted, and stopped once the month's server time is spent. */
const metered = (fn: (payload: any, context: any) => Promise<string>, memoryMB?: number) => async (payload: any, context?: any): Promise<string> =>
  (await spent()) ? FAIR_USE_FULL : counted(() => fn(payload, context), memoryMB);

export const documentsStatus = metered(statusOf);
export const whatIsMissing = metered(missingOf);
export const testAttachment = metered(checkOne);
export const resendMessage = metered(messageOf);
export const saveCustomerMessage = metered(keepMessage, SMALL_MEMORY_MB);
export const proposeSlots = metered(proposeList, SMALL_MEMORY_MB);

void REPORT_PROP;
