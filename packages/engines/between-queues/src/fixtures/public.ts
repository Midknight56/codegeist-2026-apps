// The public sprint records the app opens with. Kept: sprint id, dates, ticket key, whether it had an owner, its story
// points. Nothing else. Source, licence and credit: PUBLIC_SOURCE, and docs/submission/between-queues/SOURCES.md.
// Made by tools/extract-public.py from the pinned revision below.
import data from './public-sprints.json';
import hadoop from './hadoop-week.json';
import xwiki from './xwiki-release.json';
import type { FieldTicket } from '../jql';

export const PUBLIC_SOURCE = {
  name: 'Jira Sprint Delivery (as-of replay)',
  url: 'https://huggingface.co/datasets/ma-pmo/jira-sprint-delivery',
  revision: '8f00be06725ea5d017223bd88e66c2cd5298c97b',
  file: 'train.parquet',
  licence: 'CC BY 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/legalcode',
  credit:
    'Lloyd Montgomery, Clara Lüders, Walid Maalej, The Public Jira Dataset (Zenodo, 10.5281/zenodo.15719919), as adapted by MA-PMO in Jira Sprint Delivery. CC BY 4.0. Between Queues keeps only the sprint id, dates, ticket key, whether a ticket had an owner and its story points.',
  project: 'JSWSERVER',
} as const;

export interface PublicSprint { sprintId: number; start: string; end: string; tickets: { key: string; assigned: boolean; points: number | null }[] }
export const PUBLIC_SPRINTS = data as PublicSprint[];

/** An owner is a person in the record, but the record does not say who. The viewer owns none of them. */
export const PUBLIC_OWNER = 'a person on that team';

export function publicTickets(sprintId: number): FieldTicket[] {
  const s = PUBLIC_SPRINTS.find((x) => x.sprintId === sprintId);
  if (!s) return [];
  return s.tickets.map((t) => ({ key: t.key, fields: { assignee: t.assigned ? PUBLIC_OWNER : null, 'story points': t.points } }));
}

/**
 * The pair the app opens with, on an empty site: a real team's own split. XWiki's release notes queue is its saved
 * filter "Issues fixed in XWiki 16.10.0" (public, jira.xwiki.org filter 16837): every fixed ticket except the ones only
 * developers need. The other queue is the plain opposite. Run on the release's 90 tickets as the public saw them on
 * 11 Feb 2025 (XWIKI_RELEASE). Intent: keep the first. No viewer is assumed.
 */
export const EXAMPLE = { first: 'component = "Development Issues only"', second: 'component != "Development Issues only"', keep: 'first' as const, set: 'xwiki' as const };
/** The sample project's pair: one component and every other, on 10 tickets shaped like one public Hadoop week. */
export const SAMPLE_PAIR = { first: 'component = common', second: 'component != common', keep: 'first' as const, set: 'hadoop' as const };
/** The owner pair people ask about on the Community, on public sprint 4. Under "Try other rules". */
export const OWNER_EXAMPLE = { first: 'assignee = currentUser()', second: 'assignee != currentUser()', keep: 'first' as const, sprintId: 4 };

/**
 * One week of open Apache Hadoop tickets from the same public dataset (its Jan 2022 copy of issues.apache.org).
 * Kept: ticket key, the day it was made, its work type, its components. Made by tools/extract-hadoop.py; source and credit in
 * HADOOP_SOURCE and docs/submission/between-queues/SOURCES.md.
 */
export interface PublicSet { id: 'hadoop' | 'xwiki'; project: string; from: string; to: string; snapshot?: string; tickets: { key: string; created: string; type: string; components: string[] }[] }
export const HADOOP_WEEK = hadoop as PublicSet;
/**
 * XWiki 16.10.0: the 90 fixed tickets its release filter ran on, as the public saw them at 17:00 UTC on 11 Feb 2025,
 * the hour a contributor reported the 3 it missed. Kept: key, the day it was made, its work type, its components then.
 * Made by tools/extract-xwiki.py from jira.xwiki.org's own change logs.
 */
export interface ReleaseSet extends PublicSet { id: 'xwiki'; release: string; asOf: string; read: string; filter: { id: string; name: string; jql: string; url: string }; dashboard: string; thread: string }
export const XWIKI_RELEASE = xwiki as ReleaseSet;
export const XWIKI_NAME = 'XWiki';
/** What happened after, read from jira.xwiki.org and forum.xwiki.org on 9 Dec 2026 (tools/xwiki-release-filters.py). */
export const XWIKI_AFTER = {
  reported: '2025-02-11', fixedByHand: '2025-02-11', ruleWritten: '2025-03-04',
  ruleUrl: 'https://forum.xwiki.org/t/jira-components-must-be-set/16623',
  fixedSinceRule: 2433, fixedNoComponentSinceRule: 14, releaseFilters: 204, filtersDroppingNow: 35, ticketsDroppedNow: 49, read: '2026-12-09',
} as const;
/** The public sets by id. The first screen opens on XWiki; the Hadoop week stays under Try other rules. */
export const PUBLIC_SETS = { xwiki: XWIKI_RELEASE as PublicSet, hadoop: HADOOP_WEEK } as const;
export type SetId = keyof typeof PUBLIC_SETS;
/** The project's public name, for labels outside Presentation view. */
export const HADOOP_NAME = 'Apache Hadoop';
export const HADOOP_SOURCE = {
  name: 'The Public Jira Dataset',
  url: 'https://doi.org/10.5281/zenodo.15719919',
  file: '2025-06-23 ThePublicJiraDataset.zip, mongodump-JiraReposAnon.archive, collection Apache',
  licence: 'CC BY 4.0',
  credit: 'Lloyd Montgomery, Clara Lüders, Walid Maalej, The Public Jira Dataset (Zenodo, 10.5281/zenodo.15719919). CC BY 4.0. Between Queues keeps only the ticket key, the day it was made, its work type and its components.',
} as const;
export function setTickets(s: PublicSet = XWIKI_RELEASE): FieldTicket[] {
  return s.tickets.map((t) => ({ key: t.key, fields: { component: t.components, issuetype: t.type } }));
}
/** Two rules on two different fields: used by the tests to show tickets counted twice. Not on the first screen. */
export const TWO_FIELDS = { first: 'assignee is not EMPTY', second: '"Story Points" is not EMPTY' };

/** A fact about the data, not about any rule: how many public tickets had no owner. */
export function noOwnerShare() {
  const rows = PUBLIC_SPRINTS.flatMap((s) => s.tickets);
  const keys = new Set(rows.map((t) => t.key));
  const none = new Set(rows.filter((t) => !t.assigned).map((t) => t.key));
  return { rows: rows.length, rowsNoOwner: rows.filter((t) => !t.assigned).length, tickets: keys.size, ticketsNoOwner: none.size };
}
/** Our own owner pair (mine, and owner differs from me). The same shape (assignee, != with no empty case) was seen in a
 *  public Atlassian Community thread; the link only says where. No posted rule is copied. */
export const OWNER_TRAP = {
  first: 'assignee = currentUser()',
  second: 'assignee != currentUser()',
  keep: 'first' as const,
  seenAt: 'https://community.atlassian.com/forums/discussion/965038/is-it-possible-to-filter-by-assignee-is-not-user',
};
