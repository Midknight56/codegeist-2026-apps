// The Teamwork Graph read with a fallback (plan 05 sections 6.1 and 11): reviews, goals and teams, as the person.
// A missing scope gives an empty answer; the ledger then says "Could not read: reviews, goals and teams".
import { parseGraph } from '@cg/engine-my-year';
import { teamworkGraph } from './jira';

// The gateway refuses an operation that is not named `company_operation` (seen live, 7 Dec 2026).
const q = {
  reviews: `query midknight_myYearReviews($userId: ID!, $since: String!) { atlassianUserPullRequests(userId: $userId, first: 100, since: $since) { edges { node { ... on ExternalPullRequest { id title createdAt } } } } }`,
  goals: `query midknight_myYearGoals($userId: ID!) { atlassianUserGoalsAndProjects(userId: $userId, first: 100) { edges { node { ... on AtlassianGoal { id name createdAt } } } } }`,
  teams: `query midknight_myYearTeams($userId: ID!) { atlassianUserInTeams(userId: $userId, first: 20) { edges { node { ... on AtlassianTeam { id displayName } } } } }`,
};

export async function readGraph(accountId: string, days: number) {
  const userId = `ari:cloud:identity::user/${accountId}`;
  const failed: string[] = [];
  /** The ones that came back full, so there may be more. */
  const capped: string[] = [];
  const ROOM = { reviews: 100, goals: 100, teams: 20 };
  const one = async (name: 'reviews' | 'goals' | 'teams', vars: Record<string, unknown>) => {
    try {
      const answer = (await teamworkGraph(q[name], vars))?.[name === 'reviews' ? 'atlassianUserPullRequests' : name === 'goals' ? 'atlassianUserGoalsAndProjects' : 'atlassianUserInTeams'];
      if ((answer?.edges?.length ?? 0) >= ROOM[name]) capped.push(name);
      return answer;
    } catch {
      failed.push(name); // one failing query does not stop the others, and the ledger says which one failed
      return undefined;
    }
  };
  const [reviews, goals, teams] = await Promise.all([one('reviews', { userId, since: `P${Math.max(1, Math.min(days, 3650))}D` }), one('goals', { userId }), one('teams', { userId })]);
  return { ...parseGraph({ reviews, goals, teams }), failed, capped };
}
