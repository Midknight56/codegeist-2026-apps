import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The real read code. The site's answers are stood in; every graph query it sends is kept.
const site = vi.hoisted(() => ({ sent: [] as string[], graph: 'refuses' as 'refuses' | 'empty' | 'throws', rest: true, groups: ['quality'] }));
const RAW = 'You must set an operation name of the shape `[company]_[operation]` with company >= 3 chars';
vi.mock('@forge/api', () => {
  const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 403, json: async () => body });
  const who = {
    requestTeamworkGraph: async (query: string) => {
      site.sent.push(query);
      if (site.graph === 'throws') throw new Error('socket hang up at stargate');
      return answer(site.graph === 'refuses' ? { errors: [{ message: RAW }] } : { data: {} });
    },
    requestJira: async () => answer({ groups: { items: site.groups.map((name) => ({ name })) } }, site.rest),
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

beforeEach(() => { site.sent = []; site.graph = 'refuses'; site.rest = true; site.groups = ['quality']; });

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

import { plain } from '@cg/engine-cold-verdict';
import { readQualityTeam } from '../server/team';

describe('every graph query carries a midknight_ operation name', () => {
  it('as written in the server code', () => {
    expect(written.length).toBe(1);
    for (const q of written) expect(q).toMatch(NAMED);
  });
  it('asks for no more than the gateway allows at once', () => {
    for (const q of written) for (const [, n] of q.matchAll(/first:\s*(\d+)/g)) expect(Number(n)).toBeLessThanOrEqual(25);
  });
  it('as sent', async () => {
    await readQualityTeam('u1');
    expect(site.sent.length).toBeGreaterThan(0);
    for (const q of site.sent) { expect(q).toMatch(NAMED); expect(q.trim().split(/[\s({]+/)[1].length).toBeLessThan(100); }
  });
});

describe('what a person reads when something cannot be read', () => {
  it('says what is shown instead when the graph refuses or breaks', async () => {
    for (const graph of ['refuses', 'throws'] as const) {
      site.graph = graph;
      const r = await readQualityTeam('u1');
      expect(r.couldNotRead).toBe('Could not read: teams. The app shows the Jira groups instead.');
      expect(r.teams).toEqual(['quality']);
      plainWords(r.couldNotRead, plain);
    }
  });
  it('an answer with no team is not a failed read', async () => {
    site.graph = 'empty';
    const r = await readQualityTeam('u1');
    expect(r.couldNotRead).toBe('No team is on record for you.');
    expect(r.teams).toEqual(['quality']);
    plainWords(r.couldNotRead, plain);
  });
  it('shows no group that only gives access to a product', async () => {
    site.graph = 'empty';
    site.groups = ['analytics-admins-acme-dev', 'confluence-users-acme-dev', 'site-admins', 'administrators'];
    const r = await readQualityTeam('u1');
    expect(r.teams).toEqual([]);
    expect(r.more).toBeUndefined();
    expect(r.couldNotRead).toBe('No team is on record for you. A hold works the same without one.');
  });
  it('stays plain when the groups fail too', async () => {
    site.rest = false;
    const r = await readQualityTeam('u1');
    expect(r.from).toBe('none');
    plainWords(r.couldNotRead, plain);
  });
});

describe('a person in many groups', () => {
  it('sees the groups people named, a few of them, and how many more', async () => {
    site.groups = [...Array.from({ length: 40 }, (_, i) => `jira-users-site-${i}`), 'administrators', 'Mobile Dev', 'Web Services', 'quality-leads', 'Cold Room', 'Night Shift', 'Depot East', 'Depot West'];
    const r = await readQualityTeam('u1');
    expect(r.teams).toEqual(['Mobile Dev', 'Web Services', 'quality-leads', 'Cold Room', 'Night Shift', 'Depot East']);
    expect(r.more).toBe(1);
  });
});
