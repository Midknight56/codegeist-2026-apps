export type Origin = 'handmade' | 'bought' | 'edited-ai' | 'made-ai' | 'placeholder' | 'algorithm';
export const ORIGINS: Origin[] = ['handmade', 'bought', 'edited-ai', 'made-ai', 'placeholder', 'algorithm'];
export type Ships = 'ships' | 'behind';
export type AssetKind = 'art' | 'sound' | 'narrative' | 'localization' | 'code' | 'other';

export interface Licence { text: string; creditLine?: string; requiresCredit?: boolean }

export interface Asset {
  id: string;
  name: string;
  file?: string;
  kind: AssetKind;
  /** undefined = no origin yet */
  origin?: Origin;
  /** when origin is 'placeholder', what the placeholder is made with */
  underlying?: Origin;
  /** a placeholder that must go, also when its origin is an AI origin */
  placeholder?: boolean;
  ships: Ships;
  sellerStatesAi?: boolean;
  licence?: Licence;
  /** earlier origins of the same asset */
  history?: Origin[];
  removedInBuild?: string;
  /** the tool that logged the origin, and when */
  loggedBy?: string;
  loggedOn?: string;
}

export type Group = 'creative-technical' | 'other-staff' | 'outside';

export interface Person {
  id: string;
  name: string;
  role: string;
  roles?: string[];
  discipline: string;
  group: Group;
  left?: 'left' | 'let-go';
  /** share of the project this person led, 0 to 1 */
  leadFraction?: number;
  daysByHand?: number;
  listed: boolean;
  /** an opt out is the person's own written request: the date, who wrote it down, and the statement or where it is kept */
  optOut?: { on: string; recordedBy: string; statement: string; note?: string };
  wantedName?: string;
  wantedRole?: string;
  specialThanks?: boolean;
  confirmedNoWork?: boolean;
  /** the Atlassian account this entry belongs to; only that account may change the personal parts of it */
  accountId?: string;
  /** the account was closed and the personal data was erased */
  erased?: boolean;
}

/** one day of work, or a run of days when `to` is set (inclusive) */
export interface WorkEvent { personId: string; date: string; to?: string; source: 'items' | 'pages' | 'graph' | 'list' }

export interface RuleSwitch { on: boolean }
export interface CreditRules {
  whoIsCredited: RuleSwitch & { minDays: number };
  tier: RuleSwitch & { mainMinDays: number };
  leadTitle: RuleSwitch & { minFraction: number };
  keepLeft: RuleSwitch;
  name: RuleSwitch;
  optOut: RuleSwitch;
  order: RuleSwitch;
  stackCap: RuleSwitch & { max: number };
  /** `warnOnly`: an open review says CHECK and does not stop a build */
  review: RuleSwitch & { days: number; warnOnly?: boolean };
  audit: RuleSwitch & { monthsBefore: number };
}

export interface Build { name: string; files: string[] }

export interface GameRecord {
  game: string;
  assets: Asset[];
  people: Person[];
  work: WorkEvent[];
  builds: Build[];
  rules: CreditRules;
  disciplineOrder: string[];
  roleList?: string[];
  reviewStartedOn?: string;
  launchDate?: string;
  /** the time span of the release; work outside it is not counted */
  span?: { from: string; to: string };
  generatesAtRuntime?: boolean;
  /** the day the roll was checked before launch */
  auditedOn?: string;
  /** rises with every write, so two people do not wipe each other */
  rev?: number;
  guardrailText?: string;
  /** the page space of this game, for people the work items miss */
  pagesSpace?: string;
}
