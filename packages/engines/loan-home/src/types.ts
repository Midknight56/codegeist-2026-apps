// Loan Home uses its own names for what any loan file holds. None are taken from a published museum standard.

export type Step = 'requested' | 'agreed' | 'ready' | 'sent' | 'on-loan' | 'extended' | 'returned' | 'closed';

export const STEPS: Step[] = ['requested', 'agreed', 'ready', 'sent', 'on-loan', 'extended', 'returned', 'closed'];
export const STEP_LABEL: Record<Step, string> = {
  requested: 'Requested', agreed: 'Agreed', ready: 'Ready to send', sent: 'Sent', 'on-loan': 'On loan', extended: 'Extended', returned: 'Returned', closed: 'Closed',
};

export type MarkKind = 'scratch' | 'chip' | 'crack' | 'loss' | 'stain' | 'dent' | 'lifting' | 'old repair' | 'other';
export const MARK_KINDS: MarkKind[] = ['scratch', 'chip', 'crack', 'loss', 'stain', 'dent', 'lifting', 'old repair', 'other'];

/** A five word scale for condition. Each word is defined on screen. */
export type Overall = 'excellent' | 'good' | 'fair' | 'poor' | 'very poor';
export const OVERALL: Overall[] = ['excellent', 'good', 'fair', 'poor', 'very poor'];

export interface Drawing {
  shape: string;
  tone?: number;
  /** small old flaws, so a mark points at something */
  flaws?: { x: number; y: number }[];
  /** fresh damage, on a return picture */
  damage?: { x: number; y: number }[];
}

export interface Picture {
  id: string;
  role: 'departure' | 'return';
  /** which side of the object; the front when not said */
  view?: string;
  label: string;
  /** a picture shows only if the rights allow its use */
  rightsAllow: boolean;
  width: number;
  height: number;
  /** a simple drawing made by the app, used by the sample */
  drawing?: Drawing;
  /** a person's own photo, kept in app storage under the picture's id */
  stored?: boolean;
  /** a picture attached to the work item */
  attachmentId?: string;
}

export interface Mark {
  id: string;
  pictureId: string;
  /** the place on the picture: two numbers from 0 to 1, so it holds at any size */
  x: number;
  y: number;
  kind: MarkKind;
  sizeMm: number;
  note: string;
  checker: string;
  date: string;
  reason: string;
  checkId: string;
}

export interface ConditionCheck {
  id: string;
  kind: 'departure' | 'return' | 'yearly';
  date: string;
  checker: string;
  reason: string;
  note: string;
  overall: Overall;
  nextDue?: string;
  pictureIds: string[];
}

export type MarkState = 'as-before' | 'changed' | 'not-yet-seen';
export type Decision = 'missed-at-departure' | 'happened-on-loan' | 'ask-conservator';

/** A look at an object between leaving and coming home. */
export type Leg = 'arrival' | 'leaving' | 'arrival2' | 'leaving2';
/** `account` is set by the server only, when the look was made under a Jira account that the server checked. */
export interface Handover { at: Leg; date: string; checker: string; account?: true }

export interface ReturnEntry { state: MarkState; decision?: Decision; by?: string; on?: string; workItem?: string; /** what the conservator said */ answer?: string; /** the look this change was first seen at, when not at return */ since?: Leg }
export interface NewMark extends Mark { decision?: Decision; decidedBy?: string; decidedOn?: string; workItem?: string; answer?: string; since?: Leg }

export interface ReturnCheck {
  checker: string;
  date: string;
  entries: Record<string, ReturnEntry>;
  newMarks: NewMark[];
}

export interface LoanObject {
  number: string;
  description: string;
  value?: number;
  /** the three letter code the value is in, such as GBP */
  currency?: string;
  sizeMm: { h: number; w: number; d: number };
  needs: { display: string; environment: string; handling: string };
  crate?: string;
  pictures: Picture[];
  checks: ConditionCheck[];
  marks: Mark[];
  returnCheck?: ReturnCheck;
  /** looks made on the way, at most one for each point */
  handovers?: Handover[];
  /** two points a person clicked on each picture, to lay them over each other */
  align?: Align;
  /** the same for the other views, by their name */
  alignViews?: Record<string, Align>;
}

export interface Align { departure: [{ x: number; y: number }, { x: number; y: number }]; back: [{ x: number; y: number }, { x: number; y: number }] }

export interface Override { to: Step; by: string; reason: string; on: string; /** the account that passed it */ byId?: string }

export interface UndoneCheck { checkedBy: string; checkedById?: string; received?: string; undoneBy: string; undoneById?: string; undoneOn: string }

/** A closed loan opened again: who, when and why. */
export interface Reopened { by: string; reason: string; on: string; byId?: string }

export type PaperKind = 'agreement' | 'facilities' | 'insurance' | 'other';
/** A file of the loan, kept in Jira on a work item. */
export interface Paper { kind: PaperKind; name: string; workItem: string; attachmentId: string; on: string }

export interface Loan {
  papers?: Paper[];
  /** set only while closing is asked: follow up work items that are not done. Never stored. */
  waiting?: string[];
  reference: string;
  /** the number of this loan's own page, for the linked papers */
  pageId?: string;
  lender: string;
  borrower: string;
  /** a second venue the loan goes on to: two more looks are kept, on arrival at it and before leaving it */
  secondVenue?: string;
  contact: string;
  address: string;
  reason: string;
  start: string;
  end: string;
  specialConditions: string;
  status: Step;
  statusDate: string;
  approvedBy?: string;
  approvalDate?: string;
  agreementSigned: { lender?: string; borrower?: string };
  insurance?: { kind: 'insurance' | 'indemnity'; ref: string; date: string; renewal?: string };
  facilities?: { asked: boolean; received?: string; checkedBy?: string; checkedById?: string; openPoints?: string; /** checks that were later taken off */ earlier?: UndoneCheck[] };
  dispatchDate?: string;
  travellingReportMade?: boolean;
  yearlyChecks: string[];
  extension?: { requestedOn?: string; answeredOn?: string; newEnd?: string; agreementCurrent?: boolean };
  receiptDate?: string;
  costsSettled?: boolean;
  packetWritten?: boolean;
  overrides: Override[];
  reopened?: Reopened[];
  customDone: Record<string, boolean>;
  /** names the app filled in from an account, so they can be erased with it */
  nameIds?: Record<string, string>;
  /** rises with every save, so two people do not wipe each other */
  rev?: number;
  objects: LoanObject[];
}

export interface GateConfig {
  /** gates a museum switched off */
  off: Step[];
  /** gates a museum added: the loan holds a yes in `customDone[id]` */
  custom: { id: string; to: Step; need: string }[];
  /** people the admin names who may pass a gate with a written reason */
  overriders: string[];
  /** days of notice for dates that matter */
  leadDays: number;
  /** a loan does not close while a follow up work item is not done */
  waitForItems?: boolean;
}

export const DEFAULT_CONFIG: GateConfig = { off: [], custom: [], overriders: [], leadDays: 60 };
