// Small pure rules behind the screens, so they are tested without a browser.
import { checkSection, sentenceFor, type Draft, type Ledger, type LedgerItem, type Section } from '@cg/engine-my-year';

/** The draft as one text, or every sentence that is refused. Nothing unproved is copied. */
export function draftText(template: Section[], draft: Draft, ledger: Ledger): { ok: true; text: string } | { ok: false; refused: string[] } {
  const refused = template.flatMap((s) => checkSection(draft.sections[s.id] ?? '', s, ledger).failures.map((f) => `${s.title}: "${f.sentence}" (${f.reason})`));
  if (refused.length > 0) return { ok: false, refused };
  return { ok: true, text: template.map((s) => `${s.title}\n${(draft.sections[s.id] ?? '').trim() || '(nothing written)'}`).join('\n\n') };
}

/** The ledger rows for the picked month and kind. Rows from the graph are filtered the same way and shown in their own table. */
export function ledgerView(ledger: Ledger, month: string, kind: string): { rows: LedgerItem[]; graph: LedgerItem[] } {
  const picked = ledger.items.filter((i) => (!month || i.date.startsWith(month)) && (!kind || (i.kinds as string[]).includes(kind)));
  return { rows: picked.filter((i) => i.source !== 'graph'), graph: picked.filter((i) => i.source === 'graph') };
}

/** What the size column measures. */
export const sizeWord = (mode: Ledger['sizeMode']) => (mode === 'points' ? 'points' : mode === 'held' ? 'days yours' : 'days');

/** The question a forgotten item belongs under: a page under the one about documents, work under the first one that needs proof. */
export function sectionFor(template: Section[], item: LedgerItem): string {
  const pages = item.id.startsWith('page:') ? template.find((s) => s.type === 'work' && (s.id === 'documents' || /document|writ|page/i.test(s.title))) : undefined;
  return (pages ?? template.find((s) => s.type === 'work') ?? template[0]).id;
}

/** The form as the lines a person would type. */
export const questionsOf = (template: Section[]) => template.map((s) => `${s.title}${s.type === 'reflection' ? ' (reflection)' : ''}`).join('\n');

export { sentenceFor };

/** What was not counted, in two kinds: what this site simply does not have, and what failed to be read. */
export function readNotes(list: { source: string; reason: string; usual?: boolean }[]): { usual: string; failed: string } {
  const say = (xs: typeof list) => xs.map((x) => `${x.source} (${x.reason})`).join('; ');
  const usual = list.filter((x) => x.usual);
  const failed = list.filter((x) => !x.usual);
  return {
    usual: usual.length ? `Not counted here: ${say(usual)}. That is usual where these are not set up. Everything else is counted.` : '',
    failed: failed.length ? `Could not read: ${say(failed)}.` : '',
  };
}

/** The same sentence with "(my words)" before its full stop: the person says the claim is theirs, and every reader sees it. */
export const ownIt = (sentence: string): string => (/\(my words\)/i.test(sentence) ? sentence : /[.!?]$/.test(sentence) ? `${sentence.slice(0, -1)} (my words)${sentence.slice(-1)}` : `${sentence} (my words)`);
