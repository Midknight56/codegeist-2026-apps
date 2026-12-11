import type { Draft, Forgotten, Ledger, Section } from '@cg/engine-my-year';

export interface Loaded {
  mode: 'sample' | 'mine';
  ledger: Ledger;
  headline: string;
  forgotten: Forgotten;
  template: Section[];
  draft: Draft;
  periodKind: 'year' | 'half' | 'quarter' | 'since' | '30d';
  /** The start date, when the period is "since a date". */
  since?: string;
  ms?: number;
  runsToday?: number;
}
export interface Start {
  /** Set when the site reached its monthly fair use: the one message. The draft can still be read and erased. */
  fairUseReached?: string;
  draft: Draft | null;
  template: Section[];
  usingDefaultTemplate: boolean;
  maxRunsPerDay: number;
  presentation?: boolean;
  reminder?: boolean;
  canMakeSampleProject?: boolean;
  sampleProject?: string | null;
  formFrom?: 'own' | 'company' | 'default';
  canSetFormForAll?: boolean;
}
