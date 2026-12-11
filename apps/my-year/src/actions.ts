// The Rovo actions. The person is always the caller, read from the context and never from an input. Every action reads the person's own
// work as that person. A write (save-section) is checked sentence by sentence by plain code: a sentence with no proof, a mark that is not
// in the person's ledger, or a number the ledger does not hold for what it counts is refused, and the draft stays as it was.
import { listing } from './listing';
import { refusal, toolResult } from '@cg/kit';
import { checkDraftText, forgottenWork, draftMarks, headline, ledgerRows, onlyProject, PERIOD_WORDS, periodOf, saveSection, sentenceFor, type Kind, type Ledger, type PeriodKind } from '@cg/engine-my-year';
import { readLedger } from './read';
import { scrub } from '../static/ui/src/copy';
import { MAX_RUNS_PER_DAY, getCachedLedger, getDraft, getLastCount, getPresentation, formFor, putCachedLedger, saveDraft, takeRun, touch } from './store';
import { projectNamed } from './project';
import { jira, route } from './jira';

const today = () => new Date().toISOString().slice(0, 10);
const PERIODS: PeriodKind[] = ['year', 'half', 'quarter', '30d'];
const KINDS = ['all', 'finished', 'given', 'reported', 'touched', 'helped', 'logged', 'page-written', 'page-improved', 'review', 'goal', 'team'];

const who = (context: any): string | null => (typeof context?.principal?.accountId === 'string' && context.principal.accountId ? context.principal.accountId : null);
/** A read that could not answer never says "Not saved": nothing was being saved. */
const readError = (reason: string) => `Could not answer. ${reason.replace(/\.+$/, '')}.`;
const NOT_SIGNED_IN = 'No signed in person. Open My Year as yourself';

type Got = { ledger: Ledger; kind: PeriodKind } | { reason: string };

async function ledgerFor(accountId: string, payload: any): Promise<Got> {
  if (payload?.period !== undefined && payload.period !== '' && !PERIODS.includes(payload.period)) return { reason: `The period must be one of: ${PERIODS.join(', ')}` };
  const kind: PeriodKind = PERIODS.includes(payload?.period) ? payload.period : 'year';
  try {
    // The count on screen is used first, whatever it was sized by or counted since, so the two never disagree.
    const last = await getLastCount(accountId);
    if (last && (!payload?.period || last.kind === kind)) {
      const same = await getCachedLedger<Ledger>(accountId, last.tag);
      if (same) return { ledger: same, kind: last.kind as PeriodKind };
    }
    const cached = await getCachedLedger<Ledger>(accountId, kind);
    if (cached) return { ledger: cached, kind };
    const run = await takeRun(accountId, today());
    if (!run.ok) return { reason: `You used your ${MAX_RUNS_PER_DAY} full counts for today. Try again tomorrow` };
    const { ledger } = await readLedger(accountId, periodOf(kind, today()));
    await putCachedLedger(accountId, kind, ledger);
    return { ledger, kind };
  } catch {
    return { reason: 'Your work could not be read just now. Try again' };
  }
}

/**
 * What could not be read, told so that it cannot be taken for a failure of the answer. Plain names when the person's Presentation
 * view is on.
 */
async function notCounted(accountId: string, ledger: Ledger): Promise<{ note: string; sources: Ledger['couldNotRead'] } | null> {
  if (ledger.couldNotRead.length === 0) return null;
  const plain = await getPresentation(accountId);
  return {
    note: 'This is not an error. The answer stands. Only these could not be read in full.',
    sources: ledger.couldNotRead.map((x) => ({ source: scrub(x.source, plain), reason: scrub(x.reason, plain) })),
  };
}

/** The ledger the answer is made from: all of it, or one project's when the person named one. */
async function narrowed(ledger: Ledger, payload: any): Promise<{ ledger: Ledger; project?: string } | { reason: string }> {
  const asked = typeof payload?.project === 'string' ? payload.project.trim() : '';
  if (!asked) return { ledger };
  const found = await projectNamed(ledger, asked, async (key) => {
    const res = await jira(route`/rest/api/3/project/${key}`).catch(() => null);
    return res?.ok ? String((await res.json()).name ?? '') || null : null;
  });
  return 'reason' in found ? found : { ledger: onlyProject(ledger, found.key), project: found.key };
}

/** The app page, and the work items and pages an answer names. */
const sources = (ids: string[] = []) => [
  { label: 'My Year', url: '/jira/apps' },
  ...ids.filter((id) => /^[A-Z][A-Z0-9_]+-[0-9]+$|^page:[0-9]+$/.test(id)).slice(0, 10).map((id) => (id.startsWith('page:') ? { label: `page ${id.slice(5)}`, url: `/wiki/pages/viewpage.action?pageId=${id.slice(5)}` } : { label: id, url: `/browse/${id}` })),
];

/** GET. The rows of the caller's own ledger, by kind. */
export async function myLedger(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return readError(NOT_SIGNED_IN);
  if (payload?.kind !== undefined && payload.kind !== '' && !KINDS.includes(payload.kind)) return readError(`The kind must be one of: ${KINDS.join(', ')}`);
  const kind = KINDS.includes(payload?.kind) ? (payload.kind as Kind | 'all') : 'all';
  const r = await ledgerFor(id, payload);
  if ('reason' in r) return readError(r.reason);
  const offset = Math.max(0, Math.floor(Number(payload?.offset)) || 0);
  const order = payload?.order === 'newest' || payload?.order === 'largest' ? payload.order : 'oldest';
  const in_ = await narrowed(r.ledger, payload);
  if ('reason' in in_) return readError(in_.reason);
  const rows = ledgerRows(in_.ledger, id, kind, 60, offset, order);
  if (!rows.ok) return readError(rows.reasons.join('. '));
  return toolResult(
    { period: r.ledger.period, periodWords: PERIOD_WORDS[r.kind], ...(in_.project ? { onlyProject: in_.project } : {}), kind, total: rows.total, shown: rows.rows.length, offset, order, next: offset + rows.rows.length < rows.total ? offset + rows.rows.length : null, rows: rows.rows.map((x) => ({ id: x.id, kinds: x.kinds, date: x.date, title: x.title, size: x.sizeKnown ? x.size : null, ...(x.group ? { group: x.group } : {}), ...(x.kinds.includes('finished') || x.kinds.includes('page-written') ? { line: sentenceFor(x) } : {}) })), notCounted: await notCounted(id, r.ledger) },
    sources(rows.rows.map((x) => x.id)),
  );
}

/** GET. The counts of the caller's own year, and the one line about the draft. */
export async function myCounts(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return readError(NOT_SIGNED_IN);
  const r = await ledgerFor(id, payload);
  if ('reason' in r) return readError(r.reason);
  const template = await formFor(id);
  const draft = (await getDraft(id)) ?? { sections: {} };
  const in_ = await narrowed(r.ledger, payload);
  if ('reason' in in_) return readError(in_.reason);
  // The listing copy counts no pages, so the agent is not handed two zeros to talk about.
  const counts = listing() ? Object.fromEntries(Object.entries(in_.ledger.counts).filter(([k]) => !k.startsWith('pages'))) : in_.ledger.counts;
  return toolResult({ period: r.ledger.period, periodWords: PERIOD_WORDS[r.kind], ...(in_.project ? { onlyProject: in_.project } : {}), counts, headline: headline(in_.ledger, draft, template, r.kind), notCounted: await notCounted(id, r.ledger), sections: template.map((x) => ({ id: x.id, title: x.title, type: x.type })) }, sources());
}

/** GET. The ten largest finished items, which of them the draft names, and the line about what is missing. */
export async function myForgottenWork(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return readError(NOT_SIGNED_IN);
  const r = await ledgerFor(id, payload);
  if ('reason' in r) return readError(r.reason);
  const template = await formFor(id);
  const draft = (await getDraft(id)) ?? { sections: {} };
  const in_ = await narrowed(r.ledger, payload);
  if ('reason' in in_) return readError(in_.reason);
  const f = forgottenWork(in_.ledger, draftMarks(draft, template, in_.ledger));
  return toolResult({ ...(in_.project ? { onlyProject: in_.project } : {}), line: f.line, largest: f.largest.map((x) => ({ id: x.item.id, title: x.item.title, date: x.item.date, days: x.item.sizeKnown && (r.ledger.sizeMode ?? 'days') === 'days' ? x.item.size : null, ...(r.ledger.sizeMode === 'held' ? { daysYours: x.item.sizeKnown ? x.item.size : null } : {}), ...(r.ledger.sizeMode === 'points' ? { points: x.item.sizeKnown ? x.item.size : null } : {}), inDraft: x.inDraft })), bySize: f.bySize, pagesMissing: listing() ? undefined : f.pagesMissing.map((p) => ({ id: p.id, title: p.title, date: p.date })), notCounted: await notCounted(id, r.ledger) }, sources(f.largest.map((x) => x.item.id)));
}

/** GET. Judges a text against a section of the person's form and says which sentences pass. Saves nothing. */
export async function checkMyDraft(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return readError(NOT_SIGNED_IN);
  const text = String(payload?.text ?? '');
  if (!text.trim()) return readError('There is no text to check');
  const r = await ledgerFor(id, payload);
  if ('reason' in r) return readError(r.reason);
  const template = await formFor(id);
  const section = typeof payload?.section === 'string' ? payload.section : undefined;
  const c = checkDraftText(text, template, section, r.ledger, id);
  return toolResult(c.ok ? { ok: true, passed: c.passed, note: 'Every sentence is tied to the person\'s own work, and its numbers match. "linked" lists sentences that also say details the work cannot show; those words stay the person\'s own.', hints: c.hints, linked: c.linked } : { ok: false, passed: c.passed, refused: c.failures.map((f) => ({ sentence: f.sentence, reason: f.reason })), reasons: c.failures.length ? undefined : c.reasons, hints: c.hints, linked: c.linked }, sources());
}

/** UPDATE. Saves a section of the person's own draft only if every sentence passes the check. Otherwise nothing is changed. */
export async function saveSectionAction(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return refusal([NOT_SIGNED_IN]);
  const sectionId = String(payload?.section ?? '');
  const text = String(payload?.text ?? '');
  const r = await ledgerFor(id, payload);
  if ('reason' in r) return refusal([r.reason]);
  const template = await formFor(id);
  const draft = (await getDraft(id)) ?? { sections: {} };
  const out = saveSection(draft, template, sectionId, text, r.ledger, id);
  if (!out.ok) return `${refusal(out.reasons)} Nothing was changed.`;
  await saveDraft(id, out.draft);
  await touch(id);
  return `Saved. The section "${template.find((s) => s.id === sectionId)?.title}" is in your draft. Every sentence is tied to your work.`;
}
