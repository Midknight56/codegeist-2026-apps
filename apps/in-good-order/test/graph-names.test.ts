// Seen in a production copy: Atlassian's gateway refuses a GraphQL operation whose name is not
// `company_operation`, and the raw refusal was printed on the screen. Every query carries `midknight_`, and the line is plain.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const sent: string[] = [];
let answer: () => Promise<unknown> = async () => ({});
let lead: { accountId: string; displayName: string } | null = { accountId: 'lead-1', displayName: 'Priya Nair' };
vi.mock('../src/jira', () => ({
  currentActor: () => 'user',
  projectLead: async () => lead,
  teamworkGraph: async (query: string) => {
    sent.push(query);
    return answer();
  },
}));

import { handTo } from '../src/graph';

const NAMED = /^\s*(query|mutation)\s+midknight_[A-Za-z0-9_]{4,}\s*[({]/;
const REFUSAL = 'You must set an operation name of the shape `[company]_[operation]` with company >= 3 chars and operation >= 4 chars and max length 100';

// The Graph read is off in the shipped app. These tests are for the dormant code, so they switch it on.
afterEach(() => { vi.unstubAllEnvs(); });
beforeEach(() => {
  vi.stubEnv('CG_GRAPH', '1');
  sent.length = 0;
  lead = { accountId: 'lead-1', displayName: 'Priya Nair' };
  answer = async () => ({ atlassianUserInTeams: { edges: [{ node: { id: 't', displayName: 'Service' } }] } });
});

describe('every GraphQL operation is named for the gateway', () => {
  it('every query the app sends has a midknight_ name', async () => {
    await handTo('IGO');
    expect(sent.length).toBeGreaterThan(0);
    for (const q of sent) expect(q).toMatch(NAMED);
  });
  it('and so has every query written anywhere in the server code', () => {
    const dir = new URL('../src/', import.meta.url);
    const written = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/[`'"](\s*(?:query|mutation)\s+\w*\s*[({][^`'"]*)/g)].map((m) => m[1]));
    expect(written.length).toBeGreaterThan(0);
    for (const q of written) expect(q).toMatch(NAMED);
  });
});

describe('the "Could not read" line is plain words', () => {
  const plain = 'Could not read: teams. The app shows the project lead instead.';
  it('never prints what the gateway said', async () => {
    answer = async () => {
      throw new Error(REFUSAL);
    };
    expect(await handTo('IGO')).toEqual({ handTo: { label: 'Priya Nair', from: 'fallback' }, couldNotRead: plain });
  });
  it('says the same when the graph answers with no team', async () => {
    answer = async () => ({ atlassianUserInTeams: { edges: [] } });
    expect((await handTo('IGO')).couldNotRead).toBe(plain);
  });
  it('is plain when the project lead cannot be found either', async () => {
    lead = null;
    expect((await handTo('IGO')).couldNotRead).toBe('Could not read: the project lead.');
  });
});
