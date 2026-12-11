export interface Period {
  /** First day, yyyy-mm-dd. */
  start: string;
  /** Last day, yyyy-mm-dd. */
  end: string;
}

export type PeriodKind = 'year' | 'half' | 'quarter' | 'since' | '30d';

export type Kind =
  | 'finished'
  | 'given'
  | 'reported'
  | 'touched'
  | 'helped'
  | 'logged'
  | 'page-written'
  | 'page-improved'
  | 'review'
  | 'goal'
  | 'team';

export interface LedgerItem {
  /** "PG-212" for a work item, "page:81" for a Confluence page, "graph:..." for a graph row. */
  id: string;
  kinds: Kind[];
  /** The day that counts for the month bar: the day it was finished, or the first day of the person's work on it. */
  date: string;
  title: string;
  url?: string;
  source: 'jira' | 'confluence' | 'graph';
  /** Days in progress while assigned to the person (0 when not known). */
  size: number;
  sizeKnown: boolean;
  project?: string;
  /** True for work that arrived already done, with no change history: it is counted by the day it was resolved. */
  noHistory?: boolean;
}

export interface Ledger {
  person: string;
  period: Period;
  items: LedgerItem[];
  counts: Counts;
  /** Sources the app could not read, said on screen. */
  /** `usual`: the site does not have it or has not allowed it. Not a fault. */
  couldNotRead: { source: string; reason: string; usual?: boolean }[];
  /** 'points' when sizes are story points; 'held' when they are days the work was theirs. Days in progress when not set. */
  sizeMode?: 'days' | 'points' | 'held';
  /** How many finished items arrived with no change history (moved in from another tool). Absent when none. */
  noHistory?: number;
}

export interface Counts {
  finished: number;
  given: number;
  reported: number;
  touched: number;
  helped: number;
  loggedItems: number;
  loggedHours: number;
  steps: number;
  pagesWritten: number;
  pagesImproved: number;
  reviews: number;
  goals: number;
  teams: number;
}

export type SectionType = 'work' | 'reflection';

export interface Section {
  id: string;
  title: string;
  type: SectionType;
  /** Where the facts for this section come from (for the person, in plain words). */
  source: string;
}

export interface Draft {
  /** Section id to text. */
  sections: Record<string, string>;
  updatedAt?: string;
}
