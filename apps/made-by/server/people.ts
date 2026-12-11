import api, { route } from '@forge/api';
import { CouldNotRead, graphOrFallback } from '@cg/kit';
// The lines below are the only words a person reads. What a gateway or a server said is never shown.

export interface PagePerson { name: string; accountId?: string }
export interface PeopleRead { people: PagePerson[]; from: 'graph' | 'fallback' | 'none'; couldNotRead: string | null; pages: number }

async function json(res: { ok: boolean; status: number; json(): Promise<any> }): Promise<any> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

interface Page { id: string; title: string; authors: string[] }

/** The pages of the space, each with the account that wrote it and the account that changed it last. */
async function listPages(spaceKey: string): Promise<Page[]> {
  const sp = await json(await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}&limit=1`));
  const spaceId = sp?.results?.[0]?.id;
  if (!spaceId) throw new Error('space not found');
  const out: Page[] = [];
  let cursor = '';
  // up to 100 pages, 25 at a time
  for (let i = 0; i < 4; i++) {
    const pg = await json(await api.asUser().requestConfluence(cursor
      ? route`/wiki/api/v2/spaces/${spaceId}/pages?limit=25&cursor=${cursor}`
      : route`/wiki/api/v2/spaces/${spaceId}/pages?limit=25`));
    out.push(...(pg?.results ?? []).map((p: any) => ({ id: String(p.id), title: String(p.title ?? ''), authors: [p.authorId, p.version?.authorId].filter(Boolean).map(String) })));
    // the mark arrives already coded for an address; route codes it again, so it is decoded here
    cursor = decodeURIComponent(/[?&]cursor=([^&]+)/.exec(String(pg?._links?.next ?? ''))?.[1] ?? '');
    if (!cursor) break;
  }
  return out;
}

const CONTRIBUTORS = `query midknight_madeByContributors($id: ID!) {
  confluencePageContributors(id: $id, first: 25) { edges { node { __typename ... on AtlassianUser { accountId name } } } }
}`;

/**
 * Who worked on the pages of the game's space. The Teamwork Graph first (page contributors); when it answers with
 * nothing, which a missing scope does, the authors of the pages. What could not be read is said on screen.
 */
export async function readPeople(spaceKey: string | undefined, cloudId: string | undefined): Promise<PeopleRead> {
  const none = (couldNotRead: string): PeopleRead => ({ people: [], from: 'none', couldNotRead, pages: 0 });
  if (!spaceKey) return none('Could not read: pages. Choose a space in Settings first.');
  let pages: Page[] = [];
  try {
    pages = await listPages(spaceKey);
  } catch {
    return none('Could not read: pages. Check the space key, and that Made By is added to Confluence.');
  }
  if (pages.length === 0) return none('Could not read: pages. That space has no pages yet.');

  const byName = (m: Map<string, PagePerson>) => [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  const graph = async (): Promise<PagePerson[] | null> => {
    if (!cloudId) throw new Error('no site id');
    const found = new Map<string, PagePerson>();
    // five pages at a time
    for (let i = 0; i < pages.length; i += 5) {
      const bodies: any[] = await Promise.all(pages.slice(i, i + 5).map(async (p) => (await api.asUser().requestTeamworkGraph(CONTRIBUTORS, { id: `ari:cloud:confluence:${cloudId}:page/${p.id}` })).json()));
      for (const body of bodies) {
        if (body?.errors?.length) throw new Error('graph refused');
        for (const e of body?.data?.confluencePageContributors?.edges ?? []) {
          const n = e?.node;
          if (n?.name) found.set(String(n.accountId ?? n.name), { name: String(n.name), ...(n.accountId ? { accountId: String(n.accountId) } : {}) });
        }
      }
    }
    return found.size ? byName(found) : null;
  };
  let namesFailed = false;
  // the names behind the page authors, asked as the person who looks. Apps are left out.
  const fallback = async (): Promise<PagePerson[]> => {
    const ids = [...new Set(pages.flatMap((p) => p.authors))];
    if (!ids.length) return [];
    try {
      const values: any[] = [];
      // the site answers 100 people at a time
      for (let i = 0; i < ids.length; i += 100) {
        const query = new URLSearchParams([['maxResults', '100'], ...ids.slice(i, i + 100).map((id) => ['accountId', id])]);
        values.push(...((await json(await api.asUser().requestJira(route`/rest/api/3/user/bulk?${query}`)))?.values ?? []));
      }
      const people = values.filter((u: any) => u?.displayName && u.accountType !== 'app' && u.accountType !== 'customer');
      return byName(new Map(people.map((u: any) => [String(u.accountId ?? u.displayName), { name: String(u.displayName), ...(u.accountId ? { accountId: String(u.accountId) } : {}) }])));
    } catch {
      namesFailed = true;
      return [];
    }
  };
  const r = await graphOrFallback(graph, fallback, new CouldNotRead(), 'page contributors');
  let line: string | null = null;
  if (r.from === 'fallback') {
    line = namesFailed
      ? 'Could not read: page contributors or page authors. Check that you may browse people on this site.'
      : 'Could not read: page contributors. The app shows who wrote or last changed the pages instead.';
  }
  return { people: r.data, from: r.from, couldNotRead: line, pages: pages.length };
}
