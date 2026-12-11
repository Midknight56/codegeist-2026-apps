import { countsFromItems } from './ledger';
// The pure rules behind the three actions of plan 05 section 7. The person is always the caller: the ledger must be theirs.
import type { Draft, Kind, Ledger, LedgerItem, Section } from './types';
import { marksIn, checkSection, splitSentences, type Failure } from './check';

const NOT_YOURS = 'That ledger belongs to another person';
const MAX_TEXT = 20000;

/** get_my_ledger: the rows of one kind (or all), up to a limit, with the total of that kind. Refuses a ledger that is not the caller's. */
export type RowOrder = 'oldest' | 'newest' | 'largest';
/** How many of the largest rows form the first group of a draft. The rest are grouped by the month they were finished. */
export const LARGEST_GROUP = 5;
/** A row with the group a draft puts it in, when the rows are asked for largest first. */
export type GroupedItem = LedgerItem & { group?: string };
export function ledgerRows(ledger: Ledger, callerId: string, kind: Kind | 'all' = 'all', limit = 200, offset = 0, order: RowOrder = 'oldest'): { ok: true; rows: GroupedItem[]; total: number } | { ok: false; reasons: string[] } {
  if (ledger.person !== callerId) return { ok: false, reasons: [NOT_YOURS] };
  const rows = ledger.items.filter((i) => kind === 'all' || i.kinds.includes(kind));
  // The ledger is kept oldest first.
  const sorted = order === 'newest' ? [...rows].reverse() : order === 'largest' ? [...rows].sort((a, b) => b.size - a.size) : rows;
  const from = Math.max(0, offset);
  const page: GroupedItem[] = sorted.slice(from, from + Math.max(0, limit));
  // The group follows the rank in the whole list, so a later page does not change the group of a row.
  return { ok: true, rows: order === 'largest' ? page.map((r, i) => ({ ...r, group: from + i < LARGEST_GROUP ? `The ${LARGEST_GROUP} largest` : r.date.slice(0, 7) })) : page, total: rows.length };
}

export type SaveResult = { ok: true; draft: Draft } | { ok: false; reasons: string[]; draft: Draft; failures: Failure[] };

/**
 * save_section: the text is saved only if every sentence passes the check. On a refusal the draft that came in is returned as it was.
 * Rovo asks the person to confirm a write before this runs; this is the check of what is written.
 */
export const ONE_MARK = 'Write one claim in each sentence, with one proof mark';

/** What an assistant writes is held to one mark a sentence, so each claim shows its own proof. A sentence the person already has stays. */
function joined(text: string, section: Section, kept: Set<string>): Failure[] {
  return section.type !== 'work' ? [] : splitSentences(text).filter((s) => marksIn(s).length > 1 && !kept.has(s)).map((sentence) => ({ sentence, reason: ONE_MARK }));
}

export function saveSection(draft: Draft, template: Section[], sectionId: string, text: string, ledger: Ledger, callerId: string): SaveResult {
  const refuse = (reasons: string[], failures: Failure[] = []): SaveResult => ({ ok: false, reasons, draft, failures });
  if (ledger.person !== callerId) return refuse([NOT_YOURS]);
  const section = template.find((s) => s.id === sectionId);
  if (!section) return refuse([`There is no section "${sectionId}" in your form`]);
  if (!text.trim()) return refuse(['The text is empty']);
  if (text.length > MAX_TEXT) return refuse([`The text is too long (${MAX_TEXT.toLocaleString('en')} characters at most)`]);
  // "(my words)" and "(my figure)" are the person vouching for something the work cannot show. An assistant may not vouch for them.
  const kept = new Set(splitSentences(draft.sections[sectionId] ?? ''));
  const added = splitSentences(text).filter((s) => /\(my (words|figure)\)/i.test(s) && !kept.has(s));
  if (added.length) return refuse(added.map((s) => `"${s}": Only you can add (my words) or (my figure). Write it in the app yourself, or leave it out`));
  const check = checkSection(text, section, ledger);
  const failures = [...check.failures, ...joined(text, section, kept).filter((j) => !check.failures.some((f) => f.sentence === j.sentence))];
  if (failures.length) return refuse(failures.map((f) => `"${f.sentence}": ${f.reason}`), failures);
  return { ok: true, draft: { ...draft, sections: { ...draft.sections, [sectionId]: text } } };
}

export type DraftCheck = { ok: true; passed: number; hints?: { sentence: string; hint: string }[]; linked?: string[] } | { ok: false; reasons: string[]; failures: Failure[]; passed: number; hints?: { sentence: string; hint: string }[]; linked?: string[] };

/** check_my_draft: judges a text against a section without saving it. */
export function checkDraftText(text: string, template: Section[], sectionId: string | undefined, ledger: Ledger, callerId: string): DraftCheck {
  if (ledger.person !== callerId) return { ok: false, reasons: [NOT_YOURS], failures: [], passed: 0 };
  const section = sectionId === undefined ? (template.find((s) => s.id === 'achievements') ?? template[0]) : template.find((s) => s.id === sectionId);
  // The same refusals as a save: a check that passed on the wrong section would be no check at all.
  if (!section) return { ok: false, reasons: [`There is no section "${sectionId}" in your form`], failures: [], passed: 0 };
  if (text.length > MAX_TEXT) return { ok: false, reasons: [`The text is too long (${MAX_TEXT.toLocaleString('en')} characters at most)`], failures: [], passed: 0 };
  const r = checkSection(text, section, ledger);
  const failures = [...r.failures, ...joined(text, section, new Set()).filter((j) => !r.failures.some((f) => f.sentence === j.sentence))];
  const passed = Math.max(0, splitSentences(text).length - failures.length);
  const hints = { ...(r.hints ? { hints: r.hints } : {}), ...(r.linked ? { linked: r.linked } : {}) };
  return failures.length === 0 ? { ok: true, passed, ...hints } : { ok: false, reasons: failures.map((f) => f.reason), failures, passed, ...hints };
}

/** The ledger of one project alone, counted afresh. Pages, reviews, time logged and moves belong to no one project, so they are left out. */
export function onlyProject(ledger: Ledger, key: string): Ledger {
  const items = ledger.items.filter((i) => i.source === 'jira' && i.project === key);
  return { ...ledger, items, counts: { ...countsFromItems(items), loggedHours: 0, steps: 0 } };
}
