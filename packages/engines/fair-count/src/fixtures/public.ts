// Five public Apache trackers (issues.apache.org/jira, open to anyone): bugs created 8 Dec 2022 to 7 Dec 2026, "affects
// version" against component, releases with 50 bugs or more. Counts only: no ticket, no word of one, no name of a person.
// apps/fair-count/tools/real-data-check.ts reads them again from the trackers.
import type { CountTable } from '../table';
import tables from './apache-tables.json';
import followUps from './apache-followups.json';
import history from './apache-history.json';

/** Each public case followed to the next patch release (tools/follow-ups.ts). Counts only. */
export interface FollowSide { version: string; patch: string; bugs: number; fixedInPatch: number }
export const FOLLOW_UPS = followUps as { readOn: string; cases: number; followed: number; towardShare: number; towardCount: number; same: number; shareSide: { bugs: number; fixedInPatch: number }; countSide: { bugs: number; fixedInPatch: number }; rows: { project: string; component: string; share: FollowSide | null; most: FollowSide | null; verdict: string }[] };

export const PUBLIC_TABLES = tables as unknown as Record<string, CountTable>;

/** The ratio of the public cases at eight earlier counts, worked out from the filing dates of the bugs (tools/trackers-history.ts). */
export const APACHE_HISTORY = history as { dates: string[]; history: Record<string, Record<string, (number | null)[]>> };
