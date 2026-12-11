import type { Loan, Paper, PaperKind } from './types';

export const PAPER_LABEL: Record<PaperKind, string> = { agreement: 'Signed agreement', facilities: 'Facilities report', insurance: 'Insurance or indemnity', other: 'Other paper' };
export const PAPER_MOST = 20;

export type AddPaperResult = { ok: true; loan: Loan } | { ok: false; problem: string };

/** A paper put on a work item. The file stays in Jira; the loan keeps what it is called and where it is. */
export function addPaper(loan: Loan, input: { kind: PaperKind; name: string; workItem: string; attachmentId: string }, today: string): AddPaperResult {
  const workItem = input.workItem.trim().toUpperCase();
  const name = input.name.trim().slice(0, 120);
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(workItem)) return { ok: false, problem: 'Give a work item key, for example ABC-12' };
  if (!name || !input.attachmentId) return { ok: false, problem: 'The file was not named' };
  const papers = loan.papers ?? [];
  if (papers.length >= PAPER_MOST) return { ok: false, problem: `A loan keeps at most ${PAPER_MOST} papers` };
  const kind: PaperKind = input.kind in PAPER_LABEL ? input.kind : 'other';
  return { ok: true, loan: { ...loan, papers: [...papers, { kind, name, workItem, attachmentId: input.attachmentId, on: today }] } };
}

/** Takes a paper off the loan's list. The file on the work item is not touched. */
export const removePaper = (loan: Loan, attachmentId: string): Loan => ({ ...loan, papers: (loan.papers ?? []).filter((p) => p.attachmentId !== attachmentId) });
