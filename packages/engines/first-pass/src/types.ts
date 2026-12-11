import type { IosFacts } from './readers/ipa';
import type { AndroidFacts } from './readers/apk';
import type { ForgeFacts } from './readers/forge';

export type Level = 'MUST' | 'WARN' | 'INFO' | 'SKIP';
export type StoreId = 'apple' | 'google' | 'amazon' | 'headset' | 'pc' | 'microsoft' | 'itch' | 'marketplace';
export const STORE_IDS: StoreId[] = ['apple', 'google', 'amazon', 'headset', 'pc', 'microsoft', 'itch', 'marketplace'];

export type AnswerValue = string | number | boolean | string[];
export interface Answer {
  value: AnswerValue;
  /** ISO date time the team gave this answer */
  answeredAt: string;
  by?: string;
  /** the release version the answer was given for */
  version?: string;
}
export type Answers = Record<string, Answer | undefined>;

export interface Question {
  id: string; // "<store>.<name>"
  store: StoreId;
  text: string;
  kind: 'bool' | 'text' | 'number' | 'list' | 'choice';
  choices?: string[];
}

export interface Context {
  now: Date;
  ios?: IosFacts;
  android?: AndroidFacts;
  forge?: ForgeFacts;
  answers: Answers;
  /** HTTP status of each link the caller has checked. A missing key means "not checked" */
  links: Record<string, number | undefined>;
}

export type Status = 'pass' | 'fail' | 'cannot_tell' | 'skip';
export interface Outcome {
  status: Status;
  message: string;
  /** lowers the level of this one result (for example a MUST rule that found only a WARN problem) */
  level?: Level;
  /** a second, WARN level finding of the same rule (one check can fail a MUST and also warn) */
  alsoWarn?: string;
  /** the level of that second finding; WARN when it is not given */
  alsoLevel?: Level;
  /** a pass whose words are shown too: something is due later */
  say?: boolean;
}

export interface Rule {
  id: string;
  store: StoreId;
  level: Level;
  /** our own one line summary. Never the store's text */
  title: string;
  /** guideline numbers this rule answers to, used to match a pasted rejection */
  cites?: string[];
  source: string;
  /** date the rule was read at its source */
  readAt: string;
  questions: string[];
  check(ctx: Context): Outcome;
}

export interface RuleResult {
  ruleId: string;
  store: StoreId;
  title: string;
  level: Level;
  status: Status;
  message: string;
  source: string;
  readAt: string;
  /** the rule was read more than 90 days before "now" */
  readAgain: boolean;
  /** this result stops the send: a MUST that failed or could not be told */
  blocks: boolean;
  say?: boolean;
  failedBefore?: Rejection[];
  /** a WARN finding that came out of the same check as another result */
  secondary?: boolean;
}

export interface Rejection {
  id: string;
  store: StoreId;
  date: string;
  version: string;
  ruleId: string;
  reviewerWords: string;
  fixItem?: string;
}

export interface Verdict {
  send: boolean;
  blockers: number;
  warnings: number;
  /** answers that went out of date: not a blocker, but on the stamp */
  stale: number;
  headline: string;
}
