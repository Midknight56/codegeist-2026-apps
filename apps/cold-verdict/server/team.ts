import api, { route } from '@forge/api';
import { CouldNotRead, graphOrFallback } from '@cg/kit';

export interface TeamRead { teams: string[]; from: 'graph' | 'fallback' | 'none'; couldNotRead: string | null; more?: number }

// A site admin is in dozens of groups that only give access to a product. Those are not a team and are not shown.
const SHOWN = 6;
const givesAccess = (name: string): boolean => name === 'administrators' || (/^[a-z0-9_.:-]+$/.test(name) && /(^|-)(admin|admins|users|customers|guests)(-|$)/.test(name));

const TEAMS = `query midknight_coldVerdictTeams($userId: ID!) {
  atlassianUserInTeams(userId: $userId, first: 10) { edges { node { __typename ... on AtlassianTeam { id displayName } } } }
}`;

/**
 * The teams of the quality person, so a hold can go to the team when that person is away. The Teamwork Graph first;
 * when it answers with no team, or cannot be read, the groups of the person in Jira that people made.
 */
export async function readQualityTeam(accountId: string | undefined): Promise<TeamRead> {
  // These lines are the only words a person reads. What a gateway or a server said is never shown.
  if (!accountId) return { teams: [], from: 'none', couldNotRead: 'Could not read: teams. Sign in and open the app again.' };
  let answeredNone = false;
  const graph = async (): Promise<string[] | null> => {
    const res = await api.asUser().requestTeamworkGraph(TEAMS, { userId: `ari:cloud:identity::user/${accountId}` });
    const body: any = await res.json();
    if (body?.errors?.length) throw new Error('graph refused');
    const names = (body?.data?.atlassianUserInTeams?.edges ?? []).map((e: any) => e?.node?.displayName).filter(Boolean) as string[];
    answeredNone = names.length === 0;
    return names.length ? names : null;
  };
  const fallback = async (): Promise<string[]> => {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself?expand=groups`);
    if (!res.ok) throw new Error('groups refused');
    const me: any = await res.json();
    return (me?.groups?.items ?? []).map((g: any) => g.name).filter(Boolean);
  };
  try {
    const r = await graphOrFallback(graph, fallback, new CouldNotRead(), 'teams');
    const names = r.from === 'graph' ? r.data : r.data.filter((n) => !givesAccess(n));
    // an answer with no team is a fact about the person, not a read that failed
    const what = answeredNone ? 'No team is on record for you.' : 'Could not read: teams.';
    const line = r.from === 'graph' ? null : !names.length ? `${what} A hold works the same without one.` : answeredNone ? what : `${what} The app shows the Jira groups instead.`;
    const more = names.length - SHOWN;
    return { teams: names.slice(0, SHOWN), from: r.from, couldNotRead: line, ...(more > 0 ? { more } : {}) };
  } catch {
    return { teams: [], from: 'none', couldNotRead: 'Could not read: teams or groups. Holds work the same without them.' };
  }
}
