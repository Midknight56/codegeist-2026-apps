// The Teamwork Graph read is off in the shipped app: no query is sent, no screen says anything about it, and the manifest asks for no Graph permission.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const sent: string[] = [];
vi.mock('../src/jira', () => ({ currentActor: () => 'user', teamworkGraph: async (q: string) => { sent.push(q); return {}; } }));
import { teamMates } from '../src/graph';

describe('the Graph is off', () => {
  it('sends no query and says nothing about teams', async () => {
    expect(process.env.CG_GRAPH).toBeUndefined();
    expect(await teamMates(['a', 'b'])).toEqual({ ids: [], from: 'fallback', couldNotRead: null });
    expect(sent).toEqual([]);
  });
  it('the manifest asks for no Graph permission', () => {
    expect(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')).not.toMatch(/graph/i);
  });
});
