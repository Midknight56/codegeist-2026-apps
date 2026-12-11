import { isSamplePerson } from './samplecase';
// The Teamwork Graph read with a fallback (plan 06 section 11): the members of the approver's teams, to find a deputy in the same team
// (`atlassianUserInTeams`, `atlassianTeamMembers`). With no answer there are no team mates, and the screen says "Could not read: teams".
// Only account ids of members are read. No declaration ever goes into the graph (F101).
import { CouldNotRead, graphOrFallback } from '@cg/kit';
import { currentActor, teamworkGraph } from './jira';
import { graphOn } from './graphflag';

// The gateway refuses an operation that is not named `company_operation` (seen live, 7 Dec 2026).
const TEAMS = `query midknight_stepOutTeams($userId: ID!) { atlassianUserInTeams(userId: $userId, first: 5) { edges { node { ... on AtlassianTeam { id displayName } } } } }`;
const MEMBERS = `query midknight_stepOutMembers($teamAri: ID!) { atlassianTeamMembers(teamAri: $teamAri, first: 50) { edges { node { ... on AtlassianUser { accountId } } } } }`;

/** What a person reads when the teams could not be read. What the gateway said never reaches a screen. */
export const TEAMS_UNREAD = 'Could not read: teams. The app uses the named deputy or the register keeper instead.';

/** The account ids of the people in the same teams as the given people. */
export async function teamMates(accountIds: string[]): Promise<{ ids: string[]; from: 'graph' | 'fallback'; couldNotRead: string | null }> {
  // The Graph is off in the shipped app (graphflag.ts): no team mates, and nothing is said about the Graph.
  if (!graphOn()) return { ids: [], from: 'fallback', couldNotRead: null };
  // The sample's made up people are in no team: nothing is asked for them.
  // Teams are readable only as a person. When the app acts by itself (after a change in Jira) it does not ask (seen live, 8 Dec 2026).
  if (currentActor() === 'app' || (accountIds.length > 0 && accountIds.every(isSamplePerson))) return { ids: [], from: 'graph', couldNotRead: null };
  const cnr = new CouldNotRead();
  // Wrapped, so "in no team" is an answer and not a failure.
  const r = await graphOrFallback<{ ids: string[] }>(
    async () => {
      const found = new Set<string>();
      for (const id of accountIds.slice(0, 5)) {
        const t = await teamworkGraph(TEAMS, { userId: `ari:cloud:identity::user/${id}` });
        for (const e of t?.atlassianUserInTeams?.edges ?? []) {
          const teamAri = e?.node?.id;
          if (!teamAri) continue;
          const m = await teamworkGraph(MEMBERS, { teamAri });
          for (const me of m?.atlassianTeamMembers?.edges ?? []) if (me?.node?.accountId) found.add(me.node.accountId);
        }
      }
      return { ids: [...found] };
    },
    async () => ({ ids: [] }),
    cnr,
    'teams',
  );
  return { ids: r.data.ids, from: r.from, couldNotRead: r.from === 'graph' ? null : TEAMS_UNREAD };
}
