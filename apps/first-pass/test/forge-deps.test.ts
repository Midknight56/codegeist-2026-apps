// Behaviour held here: forge deps.
import { describe, expect, it, vi } from 'vitest';

const pages: any[] = [];
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => {} } }));
vi.mock('@forge/api', () => ({
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), ''),
  default: { asUser: () => ({ requestJira: async (_p: string, init: { body?: string }) => {
    const body = init.body ? JSON.parse(init.body) : {};
    pages.push(body.nextPageToken ?? 'first');
    const page = body.nextPageToken ? Number(body.nextPageToken) : 0;
    const issues = Array.from({ length: 100 }, (_, i) => ({ key: `AB-${page * 100 + i + 1}`, fields: { summary: 's', labels: [], status: { statusCategory: { key: 'done' } }, fixVersions: [{ name: '1.0' }] } }));
    return { ok: true, status: 200, text: async () => JSON.stringify({ issues, nextPageToken: page < 2 ? String(page + 1) : undefined }) };
  } }) },
}));

describe('the work items of the actions', () => {
  it('300 items on three pages are all read', async () => {
    const { deps } = await import('../server/rovo-forge');
    const items = await deps.items('AB');
    expect(items).toHaveLength(300);
    expect(items.some((i) => i.key === 'AB-150')).toBe(true);
    expect(pages).toEqual(['first', '1', '2']);
  });
});
