// The Teamwork Graph read with a fallback (plan 07 section 11): which team a complete request is handed to.
// The graph answer is the teams of the project lead (`atlassianUserInTeams`). Fallback: the project lead by name.
// Nothing about a customer's documents goes into the graph (F101): only a person's teams are read.
import { CouldNotRead, graphOrFallback } from '@cg/kit';
import { currentActor, projectLead, teamworkGraph } from './jira';
import { graphOn } from './graphflag';

// The gateway refuses an operation that is not named `company_operation` (seen live, 7 Dec 2026).
const QUERY = `query midknight_inGoodOrderTeams($userId: ID!) {
  atlassianUserInTeams(userId: $userId, first: 5) { edges { node { ... on AtlassianTeam { id displayName } } } }
}`;

export interface HandTo {
  label: string;
  from: 'graph' | 'fallback';
}

/** What a person reads when the teams could not be read. What the gateway said never reaches a screen. */
export const TEAMS_UNREAD = 'Could not read: teams. The app shows the project lead instead.';

export async function handTo(projectKey: string): Promise<{ handTo: HandTo | null; couldNotRead: string | null }> {
  const cnr = new CouldNotRead();
  const lead = await projectLead(projectKey);
  if (!lead) {
    return { handTo: null, couldNotRead: 'Could not read: the project lead.' };
  }
  // The Graph is off in the shipped app (graphflag.ts): the project lead is named and nothing is said about the Graph.
  if (!graphOn()) return { handTo: { label: lead.displayName, from: 'fallback' }, couldNotRead: null };
  // Teams are readable only as a person. When the app acts by itself it does not ask.
  if (currentActor() === 'app') return { handTo: { label: lead.displayName, from: 'fallback' }, couldNotRead: null };
  const r = await graphOrFallback<string[]>(
    async () => {
      const data = await teamworkGraph(QUERY, { userId: `ari:cloud:identity::user/${lead.accountId}` });
      return (data?.atlassianUserInTeams?.edges ?? []).map((e: any) => e?.node?.displayName).filter(Boolean);
    },
    async () => [],
    cnr,
    'teams',
  );
  if (r.from === 'graph') return { handTo: { label: `${lead.displayName}, the project lead, in the ${r.data[0]} team`, from: 'graph' }, couldNotRead: null };
  return { handTo: { label: lead.displayName, from: 'fallback' }, couldNotRead: TEAMS_UNREAD };
}
