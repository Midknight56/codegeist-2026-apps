export type DeclKind = 'ownership' | 'relative' | 'former-employer' | 'paid-by' | 'outside-business' | 'other';
export const DECL_KINDS: DeclKind[] = ['ownership', 'relative', 'former-employer', 'paid-by', 'outside-business', 'other'];

export interface Declaration {
  id: string;
  /** The account id of the person who declared. */
  person: string;
  /** The firm or person the interest is in. */
  counterparty: string;
  /** Other names for the same firm that the keeper accepted. Nothing fuzzy decides a match. */
  otherNames: string[];
  kind: DeclKind;
  /** Share in percent, for ownership. */
  share?: number;
  /** The day it starts. For a former employer: the day the person left. */
  since: string;
  /** The day it ended, if it ended. It no longer counts on this day. */
  until?: string;
  note?: string;
  /** The keeper marked it "noted, does not block", with a reason. */
  noted?: { reason: string; by: string; at: string };
}

export interface Person {
  id: string;
  name: string;
}

export interface Rules {
  /** Ownership counts from this share. Default 10 (UC Irvine, B2). */
  ownershipThresholdPercent: number;
  /** A former employer counts for this many years after the person left. Default 2 (B2). */
  formerEmployerYears: number;
  /** The keeper may decide when nobody else is left. */
  keeperIsDeputy: boolean;
}

export const DEFAULT_RULES: Rules = { ownershipThresholdPercent: 10, formerEmployerYears: 2, keeperIsDeputy: true };
