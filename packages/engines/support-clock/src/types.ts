/** One release (a "cycle") of a product, as the public list gives it. Dates are "YYYY-MM-DD" or null. */
export interface Release {
  name: string;
  codename: string | null;
  label: string;
  releaseDate: string | null;
  isLts: boolean | null;
  isEoas: boolean | null;
  eoasFrom: string | null;
  isEol: boolean | null;
  eolFrom: string | null;
  isEoes: boolean | null;
  eoesFrom: string | null;
  /** "any level of support, even extended support". Read for display only. NEVER used to decide. */
  isMaintained: boolean | null;
  latest?: { name: string | null; date: string | null } | null;
}

export interface Product {
  name: string;
  label: string;
  category: string;
  aliases: string[];
  releases: Release[];
}

export interface IndexEntry {
  name: string;
  aliases: string[];
  label: string;
  category: string;
}

export type Matters = 'high' | 'normal' | 'low';

export interface Component {
  id: string;
  /** what the team calls it, for example "Billing service runtime" */
  name: string;
  /** slug in the public list */
  product: string;
  /** what the team typed, for example "20.11.1" */
  version: string;
  /** release name in the public list, found by matching the version (or picked by the person) */
  release?: string;
  owner?: string;
  /** set by the server only: whoever last entered these words may create work items where its work item would go */
  mayOpen?: boolean;
  where?: string;
  matters: Matters;
  /** the team pays for extended support, so the extended date counts */
  paidExtended?: boolean;
  /** for a product that has no public date: a date the person typed, with a link to where it came from */
  typedDate?: { date: string; source: string };
  decision?: Decision;
  /** every decision it has had, oldest first; written by the server */
  history?: Decision[];
  /** an exception somebody asked for. It holds nothing until a named approver approves it */
  request?: ExceptionRequest;
}

export type Decision =
  | { kind: 'retired'; date: string; by?: string }
  | { kind: 'upgraded'; date: string; toRelease: string; by?: string }
  /** approverId and approverReadAt are set by the server, for the weekly personal data report */
  | { kind: 'exception'; reason: string; approver: string; approverId?: string; approverReadAt?: string; decidedAt: string; until: string };

export interface ExceptionRequest {
  state: 'requested';
  componentId: string;
  /** who asked, as the server knows the person */
  requestedBy?: string;
  requestedById?: string;
  requestedByReadAt?: string;
  reason: string;
  requestedOn: string;
  until: string;
}

export interface Settings {
  /** lead time in days, by how much a component matters */
  leadDays: Record<Matters, number>;
  /** an exception may run at most this many days */
  exceptionMaxDays: number;
  /** work items of an owner go to the owner's own project, where one is named */
  ownerProjects?: Record<string, string>;
}

export const DEFAULT_SETTINGS: Settings = { leadDays: { high: 180, normal: 90, low: 30 }, exceptionMaxDays: 180 };
