import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The real read code. The site's answers are stood in; every graph query it sends is kept.
const site = vi.hoisted(() => ({ sent: [] as string[], graph: 'refuses' as 'refuses' | 'empty' | 'throws' | 'answers', rest: true, noPages: false }));
const RAW = 'You must set an operation name of the shape `[company]_[operation]` with company >= 3 chars';
vi.mock('@forge/api', () => {
  const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 403, json: async () => body });
  const who = {
    requestTeamworkGraph: async (query: string) => {
      site.sent.push(query);
      if (site.graph === 'throws') throw new Error('socket hang up at stargate');
      if (site.graph === 'answers' && query.includes('LinkedConfluencePages')) return answer({ data: { confluencePageLinkedConfluencePages: { edges: [{ node: { id: 'ari:cloud:confluence:cloud:page/501', title: 'Signed agreement' } }] } } });
      return answer(site.graph === 'refuses' ? { errors: [{ message: RAW }] } : { data: {} });
    },
    requestJira: async () => answer({ groups: { items: [{ name: 'quality' }] } }, site.rest),
    requestConfluence: async (url: unknown) => {
      const u = String(url);
      if (u.includes('/history')) return answer({ createdBy: { displayName: 'Dana Lee' } }, site.rest);
      if (u.includes('/spaces?keys=')) return answer({ results: [{ id: '1' }] });
      if (u.includes('/children')) return answer({ results: [{ id: '2', title: 'Agreement' }] }, site.rest);
      return answer({ results: [{ id: '9', title: 'Design' }] });
    },
  };
  return { default: { asUser: () => who }, route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), '') };
});

beforeEach(() => { site.sent = []; site.graph = 'refuses'; site.rest = true; site.noPages = false; });

const NAMED = /^\s*(query|mutation)\s+midknight_[A-Za-z0-9]{4,}\s*[({]/;
const server = join(dirname(fileURLToPath(import.meta.url)), '..', 'server');
const written = readdirSync(server).flatMap((f) => [...readFileSync(join(server, f), 'utf8').matchAll(/`(\s*(?:query|mutation)\b[^`]*)`/g)].map((m) => m[1]));

/** Never a gateway's own words, and never a bracket of detail. */
function plainWords(line: string | null, plain: (t: string, on: boolean) => string) {
  expect(line).toBeTruthy();
  expect(line).not.toMatch(/operation name|stargate|socket|HTTP|\(|\)|\[|_/);
  for (const s of line!.split(/(?<=\.)\s+/)) expect(s.endsWith('.')).toBe(true);
  expect(plain(line!, true)).not.toMatch(/Jira|Confluence|Teamwork|Atlassian/);
}

import { plain } from '@cg/engine-loan-home';
import { readLinked } from '../server/linked';

describe('every graph query carries a midknight_ operation name', () => {
  it('as written in the server code', () => {
    expect(written.length).toBe(2);
    for (const q of written) expect(q).toMatch(NAMED);
  });
  it('asks for no more than the gateway allows at once', () => {
    for (const q of written) for (const [, n] of q.matchAll(/first:\s*(\d+)/g)) expect(Number(n)).toBeLessThanOrEqual(25);
  });
  it('as sent', async () => {
    await readLinked('77', 'cloud', 'u1');
    expect(site.sent.length).toBeGreaterThan(0);
    for (const q of site.sent) { expect(q).toMatch(NAMED); expect(q.trim().split(/[\s({]+/)[1].length).toBeLessThan(100); }
  });
});

describe('what a person reads when something cannot be read', () => {
  it('says what is shown instead when the graph refuses or breaks', async () => {
    for (const graph of ['refuses', 'empty', 'throws'] as const) {
      site.graph = graph;
      const r = await readLinked('77', 'cloud', 'u1');
      expect(r.couldNotRead).toBe("Could not read: linked papers. The app shows the pages under the loan's page instead. Could not read: your teams. The rest of this screen works without them.");
      expect(r.pages.map((p) => p.title)).toEqual(['Agreement']);
      plainWords(r.couldNotRead, plain);
    }
  });
  it('stays plain when the pages fail too, and with no page chosen', async () => {
    site.rest = false;
    plainWords((await readLinked('77', 'cloud', 'u1')).couldNotRead, plain);
    plainWords((await readLinked(undefined, 'cloud', 'u1')).couldNotRead, plain);
  });
});

describe('the app is not added to the pages product', () => {
  it('says so, in words that stay plain in Presentation view', async () => {
    site.rest = false;
    const line = (await readLinked('77', 'cloud', 'u1')).couldNotRead!;
    expect(line).toContain('Could not read: linked papers. Check the page, and that Loan Home is added to Confluence.');
    expect(plain(line, true)).toContain('Could not read: linked papers. Check the page, and that Loan Home is added to your pages.');
  });
});

describe('a graph that answers', () => {
  it('gives page numbers a link can open', async () => {
    site.graph = 'answers';
    const r = await readLinked('77', 'cloud', 'u1');
    expect(r.pages).toEqual([{ id: '501', title: 'Signed agreement' }]);
  });
});
