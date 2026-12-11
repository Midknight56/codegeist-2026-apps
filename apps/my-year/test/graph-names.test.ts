// Seen in a production copy: Atlassian's gateway refuses a GraphQL operation whose name is not
// `company_operation`. Every query this app sends carries `midknight_`.
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const sent: string[] = [];
vi.mock('../src/jira', () => ({
  teamworkGraph: async (query: string) => {
    sent.push(query);
    return {};
  },
}));

import { readGraph } from '../src/graph';

const NAMED = /^\s*(query|mutation)\s+midknight_[A-Za-z0-9_]{4,}\s*[({]/;

describe('every GraphQL operation is named for the gateway', () => {
  it('every query the app sends has a midknight_ name', async () => {
    await readGraph('me-1', 365);
    expect(sent.length).toBe(3);
    for (const q of sent) expect(q).toMatch(NAMED);
    expect(new Set(sent.map((q) => q.match(/midknight_\w+/)?.[0])).size).toBe(3);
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
