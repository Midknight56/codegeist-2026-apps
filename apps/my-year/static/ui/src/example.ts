import { draftMarks, forgottenWork, sampleYear, sentenceFor, splitSentences } from '@cg/engine-my-year';

/**
 * What memory keeps beside what the work adds, from the example year inside the app: the first lines of its draft (all from June on)
 * and a line for each of the largest items that draft leaves out. Worked out by the same code as the screens, never typed in.
 */
export function beforeAndAfter(): { memory: string[]; work: { id: string; line: string }[]; missing: number } {
  const y = sampleYear();
  const gone = forgottenWork(y.ledger, draftMarks(y.draft, y.template, y.ledger)).missing;
  return { memory: splitSentences(y.draft.sections.achievements).slice(0, 3), work: gone.slice(0, 3).map((i) => ({ id: i.id, line: sentenceFor(i) })), missing: gone.length };
}
