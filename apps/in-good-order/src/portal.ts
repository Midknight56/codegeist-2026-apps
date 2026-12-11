// The customer's own request page and the queue. A customer sees what passed and what to send again, and nothing else: no tests, no
// numbers, no "saved again" signs. The customer's right to see the request is checked as the customer; the stored result is read as the app.
import { canSeeServiceRequest, customerFiles, getProperty, getPropertyAsApp, openRequests, setProperty, withApp } from './jira';
import { ASSIGN_PROP, REPORT_PROP, COMPLETE_PROP, runTests, type StoredReport } from './service';
import { buildMessage, dayOf, summaryLine } from '@cg/engine-in-good-order';
import { getSlots, recentRequests } from './store';

export interface PortalView {
  tested: boolean;
  allIn: boolean;
  slots: { name: string; status: 'pass' | 'fail' | 'waiting' | 'check'; why: string | null; todo?: string; required: boolean }[];
  message: string | null;
  /** Everything needed is in, and a document that was not needed could still be sent again. */
  optionalFailed?: boolean;
  /** An agent marked the documents complete: nothing more is asked. */
  accepted?: boolean;
  /** Files with no place yet, and the documents each could be. */
  place?: { file: string; choices: { id: string; name: string }[] }[];
  /** Files this viewer sent before, on a request they can see. */
  seenBefore: string[];
  /** Said above the list when the app is stopped for the month. */
  note?: string;
}

/** What the customer can do about a reason, in plain words. Null when the reason says it all. */
const TO_DO: [RegExp, string][] = [
  [/\bblank\b/i, 'Send the file again with that page filled in or scanned.'],
  [/password/i, 'Send a copy that opens without a password.'],
  [/blurred/i, 'Take the photo again: hold still, in good light, the whole page in view.'],
  [/too small/i, 'Take the photo again from closer, or send the original.'],
  [/needs \d+ or more/i, 'Send all the pages in one file.'],
  [/does not open/i, 'Send the file again.'],
];
export const whatToDo = (why: string): string | null => TO_DO.find(([re]) => re.test(why))?.[1] ?? null;

export async function portalView(key: string): Promise<PortalView> {
  if (!(await canSeeServiceRequest(key))) throw new Error('You cannot see this request');
  const stored = await getPropertyAsApp<StoredReport>(key, REPORT_PROP);
  if (!stored) return { tested: false, allIn: false, slots: [], message: null, seenBefore: [] };
  // A file the team attached as internal is not the customer's to hear about: neither its name nor what is wrong with it.
  const mine = await customerFiles(key);
  const hidden = new Set(stored.report.files.filter((_, i) => !mine.has(stored.attachmentIds[i])).map((f) => f.name));
  const r: StoredReport['report'] = {
    ...stored.report,
    unsorted: stored.report.unsorted.filter((name) => !hidden.has(name)),
    slots: stored.report.slots.map((s) => (s.file && hidden.has(s.file) && s.status !== 'pass' && s.status !== 'empty' ? { ...s, status: 'cannot' as const, file: undefined, reasons: [], failures: [] } : s)),
  };
  const slots = r.slots.map((s) => ({
    name: s.slotName,
    required: s.required,
    // "Cannot tell" is for a person on our side to look at. The customer is not asked to send it again.
    status: s.status === 'pass' ? ('pass' as const) : s.status === 'empty' ? ('waiting' as const) : s.status === 'cannot' ? ('check' as const) : ('fail' as const),
    why: s.status === 'fail' ? s.reasons.join('. ') : s.status === 'empty' ? 'We have not received it yet' : s.status === 'cannot' ? 'Our team is checking this one' : null,
    ...(s.status === 'fail' && whatToDo(s.reasons.join('. ')) ? { todo: whatToDo(s.reasons.join('. '))! } : {}),
  }));
  const allIn = r.slots.filter((s) => s.required).every((s) => s.status === 'pass');
  // Only earlier requests this viewer may open themselves: asked as them, once for each.
  const may = new Map<string, Promise<boolean>>();
  const canSee = (other: string) => may.get(other) ?? may.set(other, canSeeServiceRequest(other)).get(other)!;
  const seenBefore: string[] = [];
  const theirs = new Map<string, Promise<Set<string>>>();
  const namesOn = (other: string) => theirs.get(other) ?? theirs.set(other, customerFiles(other).then((m) => new Set(m.values()))).get(other)!;
  for (const s of stored.seenBefore ?? []) {
    if (hidden.has(s.file) || !(await canSee(s.key)) || !(await namesOn(s.key)).has(s.name)) continue;
    seenBefore.push(s.file === s.name ? `You sent '${s.name}' before, on ${s.key} (${dayOf(s.at)}).` : `'${s.file}' is the file you sent before as '${s.name}', on ${s.key} (${dayOf(s.at)}).`);
  }
  const accepted = !!(await getPropertyAsApp<{ at?: string }>(key, COMPLETE_PROP))?.at;
  if (accepted) return { tested: true, allIn: true, accepted, optionalFailed: false, slots, message: null, place: [], seenBefore: [...new Set(seenBefore)] };
  const optionalFailed = allIn && r.slots.some((s) => !s.required && s.status === 'fail');
  return { tested: true, allIn, accepted, optionalFailed, slots, message: allIn && !optionalFailed ? null : buildMessage(r), place: await toPlace(r, stored, new Set(mine.keys())), seenBefore: [...new Set(seenBefore)] };
}

/** The files with no place that this viewer may see, each with the documents still waiting that could take it. */
async function toPlace(r: StoredReport['report'], stored: StoredReport, visible: Set<string>): Promise<NonNullable<PortalView['place']>> {
  const waiting = r.slots.filter((s) => s.status === 'empty').map((s) => ({ id: s.slotId, name: s.slotName }));
  if (waiting.length === 0 || r.unsorted.length === 0) return [];
  // The results list the files in the order of the attachment ids.
  return r.unsorted.filter((name) => visible.has(stored.attachmentIds[r.files.findIndex((f) => f.name === name)])).map((file) => ({ file, choices: waiting }));
}

/**
 * A customer says which document one of their files is. Only a file with no place, only into a document still waiting, only on a
 * request they can see that nobody has accepted. Nothing is read again: the results of each file are already kept.
 */
export async function placeFile(key: string, fileName: string, slotId: string): Promise<PortalView> {
  const view = await portalView(key);
  if (!view.place?.some((p) => p.file === fileName && p.choices.some((c) => c.id === slotId))) throw new Error('That file cannot be moved there');
  await withApp(async () => {
    const assign = (await getProperty<Record<string, string | null>>(key, ASSIGN_PROP)) ?? {};
    await setProperty(key, ASSIGN_PROP, { ...assign, [fileName]: slotId });
    await runTests(key);
  });
  return portalView(key);
}

export interface QueueRow {
  key: string;
  summary: string;
  daysWaiting: number;
  line: string;
  missing: number;
}

/**
 * Requests of one project that wait on documents, oldest first, from one search: only what the person may see. With no project (no
 * page gives none today) the projects of the requests checked lately are read.
 */
export async function queueRows(projectKey?: string): Promise<QueueRow[]> {
  const projects = projectKey ? [projectKey] : [...new Set((await recentRequests()).map((k) => k.split('-')[0]))].slice(0, 3);
  const rows: QueueRow[] = [];
  for (const project of projects) {
    // A request with no file has never been checked. It waits too, where somebody said which documents this project needs.
    const own = await getSlots(project, false, [], null);
    const needed = own.source === 'project' ? own.slots.filter((s) => s.required).length : 0;
    for (const issue of await openRequests(project, [REPORT_PROP, COMPLETE_PROP])) {
      if (issue.properties[COMPLETE_PROP]) continue;
      const stored = issue.properties[REPORT_PROP] as StoredReport | undefined;
      const days = Math.max(0, Math.floor((Date.now() - Date.parse(issue.created)) / 86400000));
      if (!stored) {
        if ((issue.files ?? 0) > 0) rows.push({ key: issue.key, summary: issue.summary, daysWaiting: days, line: `${issue.files} ${issue.files === 1 ? 'file' : 'files'}, not checked yet.`, missing: needed });
        if (needed && issue.files === 0) rows.push({ key: issue.key, summary: issue.summary, daysWaiting: days, line: `No files yet. ${needed} ${needed === 1 ? 'document is' : 'documents are'} needed.`, missing: needed });
        continue;
      }
      const waiting = stored.report.slots.filter((s) => s.required && s.status !== 'pass').length;
      if (waiting === 0) continue;
      rows.push({ key: issue.key, summary: issue.summary, daysWaiting: days, line: summaryLine(stored.report), missing: waiting });
    }
  }
  return rows.sort((a, b) => b.daysWaiting - a.daysWaiting);
}
