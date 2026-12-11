import type { Loan } from './types';

/** The loan the sample made, known by the reference the loader wrote down. A loan made by a person's own use is never removed. */
export const isSampleLoan = (loan: Loan | null, sampleRef: string | undefined): boolean => !!loan && !!sampleRef && loan.reference === sampleRef;

/** What a person who may not change the loan is sent: no contact or address of the borrower, no account id. */
export function loanForViewer(loan: Loan, viewerIsOwner: boolean): Loan {
  if (viewerIsOwner) return loan;
  const { checkedById: _id, ...facilities } = loan.facilities ?? { asked: false };
  return { ...loan, contact: '', address: '', ...(loan.facilities ? { facilities } : {}) };
}
