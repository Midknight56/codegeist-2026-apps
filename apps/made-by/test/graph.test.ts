import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The real read code. The site's answers are stood in; every graph query it sends is kept.
const site = vi.hoisted(() => ({ sent: [] as string[], graph: 'refuses' as 'refuses' | 'empty' | 'throws', rest: true, noPages: false }));
const RAW = 'You must set an operation name of the shape `[company]_[operation]` with company >= 3 chars';
vi.mock('@forge/api', () => {
  const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 403, json: async () => body });
  const who = {
    requestTeamworkGraph: async (query: string) => {
      site.sent.push(query);
      if (site.graph === 'throws') throw new Error('socket hang up at stargate');
      return answer(site.graph === 'refuses' ? { errors: [{ message: RAW }] } : { data: {} });
    },
    requestJira: async () => answer({ values: [{ accountId: 'u1', displayName: 'Dana Lee', accountType: 'atlassian' }, { accountId: 'u2', displayName: 'A bot', accountType: 'app' }] }, site.rest),
    requestConfluence: async (url: unknown) => {
      const u = String(url);
      // Atlassian has switched this address off
      if (u.includes('/rest/api/content/')) return answer({ message: 'This deprecated endpoint has been removed' }, false);
      if (u.includes('/spaces?keys=')) return answer({ results: [{ id: '1' }] }, site.rest || !site.noPages);
      if (u.includes('/children')) return answer({ results: [{ id: '2', title: 'Agreement' }] }, site.rest);
      return answer({ results: [{ id: '9', title: 'Design', authorId: 'u1', version: { authorId: 'u2' } }] });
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

import { plain } from '@cg/engine-made-by';
import { readPeople } from '../server/people';

describe('every graph query carries a midknight_ operation name', () => {
  it('as written in the server code', () => {
    expect(written.length).toBe(1);
    for (const q of written) expect(q).toMatch(NAMED);
  });
  it('asks for no more than the gateway allows at once', () => {
    for (const q of written) for (const [, n] of q.matchAll(/first:\s*(\d+)/g)) expect(Number(n)).toBeLessThanOrEqual(25);
  });
  it('as sent', async () => {
    await readPeople('GAME', 'cloud');
    expect(site.sent.length).toBeGreaterThan(0);
    for (const q of site.sent) { expect(q).toMatch(NAMED); expect(q.trim().split(/[\s({]+/)[1].length).toBeLessThan(100); }
  });
});

describe('what a person reads when something cannot be read', () => {
  it('says what is shown instead when the graph refuses or breaks', async () => {
    for (const graph of ['refuses', 'empty', 'throws'] as const) {
      site.graph = graph;
      const r = await readPeople('GAME', 'cloud');
      expect(r.couldNotRead).toBe('Could not read: page contributors. The app shows who wrote or last changed the pages instead.');
      expect(r.people.map((p) => p.name)).toEqual(['Dana Lee']);
      plainWords(r.couldNotRead, plain);
    }
  });
  it('stays plain when the page history fails too', async () => {
    site.rest = false;
    plainWords((await readPeople('GAME', 'cloud')).couldNotRead, plain);
  });
  it('stays plain with no space chosen', async () => {
    plainWords((await readPeople(undefined, 'cloud')).couldNotRead, plain);
  });
});

describe('the app is not added to the pages product', () => {
  it('says so, in words that stay plain in Presentation view', async () => {
    site.rest = false; site.noPages = true;
    const line = (await readPeople('GAME', 'cloud')).couldNotRead!;
    expect(line).toContain('Could not read: pages. Check the space key, and that Made By is added to Confluence.');
    expect(plain(line, true)).toContain('Could not read: pages. Check the space key, and that Made By is added to your pages.');
  });
});
