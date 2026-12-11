// Seen in a production copy: Atlassian's gateway refuses a GraphQL operation whose name is not
// `company_operation`, and a raw refusal must never reach a person. Every query carries `midknight_`, and the line is plain.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const sent: string[] = [];
let fail = false;
vi.mock('../src/jira', () => ({
  currentActor: () => 'user',
  teamworkGraph: async (query: string) => {
    sent.push(query);
    if (fail) throw new Error('You must set an operation name of the shape `[company]_[operation]` with company >= 3 chars');
    return { atlassianUserInTeams: { edges: [{ node: { id: 'team-1' } }] }, atlassianTeamMembers: { edges: [{ node: { accountId: 'mate-1' } }] } };
  },
}));

import { TEAMS_UNREAD, teamMates } from '../src/graph';

const NAMED = /^\s*(query|mutation)\s+midknight_[A-Za-z0-9_]{4,}\s*[({]/;

// The Graph read is off in the shipped app. These tests are for the dormant code, so they switch it on.
afterEach(() => { vi.unstubAllEnvs(); });
beforeEach(() => { vi.stubEnv('CG_GRAPH', '1'); sent.length = 0; fail = false; });

describe('every GraphQL operation is named for the gateway', () => {
  it('every query the app sends has a midknight_ name', async () => {
    await teamMates(['a']);
    expect(sent.length).toBe(2);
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
  it('is not there when the teams were read, and never prints what the gateway said when they were not', async () => {
    expect((await teamMates(['a'])).couldNotRead).toBeNull();
    fail = true;
    const out = await teamMates(['a']);
    expect(out.couldNotRead).toBe('Could not read: teams. The app uses the named deputy or the register keeper instead.');
    expect(out.couldNotRead).toBe(TEAMS_UNREAD);
  });
});
