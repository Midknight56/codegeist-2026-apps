import api, { route } from '@forge/api';
import { CouldNotRead, graphOrFallback } from '@cg/kit';

export interface LinkedRead { pages: { id: string; title: string }[]; teams: string[]; from: 'graph' | 'fallback' | 'none'; couldNotRead: string | null }

async function json(res: { ok: boolean; status: number; json(): Promise<any> }): Promise<any> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const LINKED = `query midknight_loanHomeLinked($id: ID!) {
  confluencePageLinkedConfluencePages(id: $id, first: 20) { edges { node { __typename ... on ConfluencePage { id title } } } }
}`;
const TEAMS = `query midknight_loanHomeTeams($userId: ID!) {
  atlassianUserInTeams(userId: $userId, first: 10) { edges { node { __typename ... on AtlassianTeam { id displayName } } } }
}`;

/**
 * The papers linked to the loan's page, and the teams of the person who looks. The Teamwork Graph first. When it
 * answers with nothing (a missing scope gives nothing, not an error), the pages under the loan's page. Everything runs
 * as the person who looks, and what could not be read is said on screen.
 */
export async function readLinked(pageId: string | undefined, cloudId: string | undefined, accountId: string | undefined): Promise<LinkedRead> {
  // These lines are the only words a person reads. What a gateway or a server said is never shown.
  const lines: string[] = [];
  let pages: { id: string; title: string }[] = [];
  let from: LinkedRead['from'] = 'none';
  if (!pageId) lines.push("Could not read: linked papers. Give the loan's page on the Loan file screen first.");
  else {
    const graph = async (): Promise<{ id: string; title: string }[] | null> => {
      if (!cloudId) throw new Error('no site id');
      const res = await api.asUser().requestTeamworkGraph(LINKED, { id: `ari:cloud:confluence:${cloudId}:page/${pageId}` });
      const body: any = await res.json();
      if (body?.errors?.length) throw new Error('graph refused');
      // the graph names a page by its full address inside Atlassian; a link needs the number at its end
      const list = (body?.data?.confluencePageLinkedConfluencePages?.edges ?? []).map((e: any) => ({ id: /(\d+)$/.exec(String(e?.node?.id ?? ''))?.[1] ?? '', title: String(e?.node?.title ?? '') })).filter((p: any) => p.id && p.title);
      return list.length ? list : null;
    };
    const fallback = async () => {
      const r = await json(await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}/children?limit=20`));
      return (r?.results ?? []).map((p: any) => ({ id: String(p.id), title: String(p.title ?? '') }));
    };
    try {
      const r = await graphOrFallback(graph, fallback, new CouldNotRead(), 'linked papers');
      pages = r.data; from = r.from;
      if (r.from === 'fallback') lines.push("Could not read: linked papers. The app shows the pages under the loan's page instead.");
    } catch {
      lines.push('Could not read: linked papers. Check the page, and that Loan Home is added to Confluence.');
    }
  }
  let teams: string[] = [];
  const noTeams = 'Could not read: your teams. The rest of this screen works without them.';
  if (!accountId) lines.push(noTeams);
  else {
    try {
      const res = await api.asUser().requestTeamworkGraph(TEAMS, { userId: `ari:cloud:identity::user/${accountId}` });
      const body: any = await res.json();
      if (body?.errors?.length) throw new Error('graph refused');
      teams = (body?.data?.atlassianUserInTeams?.edges ?? []).map((e: any) => e?.node?.displayName).filter(Boolean);
      if (teams.length === 0) lines.push(noTeams);
    } catch {
      lines.push(noTeams);
    }
  }
  return { pages, teams, from, couldNotRead: lines.length ? lines.join(' ') : null };
}
