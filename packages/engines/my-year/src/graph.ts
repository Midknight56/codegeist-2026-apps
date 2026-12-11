import type { GraphRow } from './ledger';

const day = (v: unknown) => (typeof v === 'string' ? v.slice(0, 10) : '');
// A node of another type (a project among the goals) comes back empty, with no id: it is not counted.
const nodes = (conn: any): any[] => (conn?.edges ?? []).map((e: any) => e?.node).filter((n: any) => !!n?.id);

/**
 * Reads the three Teamwork Graph curated answers: `atlassianUserPullRequests` (reviews), `atlassianUserGoalsAndProjects` (goals)
 * and `atlassianUserInTeams` (teams). It accepts the three connections as `{ reviews, goals, teams }` or as the `data` of one call each.
 * Node fields are from docs/platform/twg-schema-2026-12-06.graphql.
 */
export function parseGraph(answer: any): { reviews: GraphRow[]; goals: GraphRow[]; teams: string[] } {
  const d = answer?.data ?? answer ?? {};
  const reviews = nodes(d.reviews ?? d.atlassianUserPullRequests).map((n) => ({ id: `graph:${n.id}`, title: String(n.title ?? 'A review'), date: day(n.createdAt) }));
  const goals = nodes(d.goals ?? d.atlassianUserGoalsAndProjects).map((n) => ({ id: `graph:${n.id}`, title: String(n.name ?? 'A goal'), date: day(n.createdAt) }));
  const teams = nodes(d.teams ?? d.atlassianUserInTeams).map((n) => String(n.displayName ?? n.name ?? n.id));
  return { reviews, goals, teams };
}
