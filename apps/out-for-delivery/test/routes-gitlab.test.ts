// Rule 57 on the app's side: a stored record for a gitlab.com fix holds the project's history (release rhythm for a
// merged fix, odds for an open issue), so the card, the panel and Rovo give the same advice as for GitHub.
import { describe, it, expect, vi } from 'vitest';
import { parseLink } from '@cg/engine-out-for-delivery';
import { savedCase } from '@cg/engine-out-for-delivery/fixtures';

const store = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => { store.set(k, v); }, delete: async (k: string) => { store.delete(k); } } }));
const { refresh } = await import('../server/routes');
const NOW = new Date('2026-12-09T16:00:00Z');

describe('rule 57: the stored record of a GitLab fix holds its history', () => {
  it('merge request 4378 (merged, no release): the record has the release rhythm', async () => {
    const c = savedCase('gitlab-ase-mr-4378');
    const rec = await refresh(parseLink(c.asked)!, { now: NOW, src: c.source, force: true });
    expect(rec.route.stop).toBe('fixed');
    expect(rec.rhythm).not.toBeNull();
    expect(rec.rhythm!.tooFew).toBe(false);
  });
  it('issue 2073 (open): the record has the odds', async () => {
    const c = savedCase('gitlab-ase-2073');
    const rec = await refresh(parseLink(c.asked)!, { now: NOW, src: c.source, force: true });
    expect(rec.route.stop).toBe('reported');
    expect(rec.odds).not.toBeNull();
  });
});
