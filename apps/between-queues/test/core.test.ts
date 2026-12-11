import { describe, expect, it } from 'vitest';
import { readKeys, queueCheck, type Reader } from '../server/core';

const pages = (list: unknown[][]): Reader => {
  let n = 0;
  return {
    search: async () => { const issues = list[n] ?? []; n++; return { status: 200, json: { issues, ...(n < list.length ? { nextPageToken: String(n) } : {}) } }; },
    filter: async () => ({ status: 404, json: {} }),
    queue: async () => ({ status: 404, json: {} }),
  };
};

describe('reading keys', () => {
  it('a page of tickets without keys is a failed read, not zero tickets', async () => {
    const r = await readKeys(pages([[{ id: '1' }, { id: '2' }]]), 'project = X');
    expect(r.read.complete).toBe(false);
  });
  it('reads every page until no token is left', async () => {
    const r = await readKeys(pages([[{ key: 'X-1' }], [], [{ key: 'X-2' }, { key: 'X-3' }]]), 'project = X');
    expect(r.keys).toEqual(['X-1', 'X-2', 'X-3']);
    expect(r.read.complete).toBe(true);
  });
  it('stops at the cap and says so', async () => {
    const r = await readKeys(pages([[{ key: 'X-1' }, { key: 'X-2' }, { key: 'X-3' }]]), 'project = X', 2);
    expect(r.keys).toHaveLength(2);
    expect(r.read.complete).toBe(false);
  });
  it('stops at the time budget and says so', async () => {
    let t = 0;
    const r = await readKeys(pages([[{ key: 'X-1' }], [{ key: 'X-2' }], [{ key: 'X-3' }]]), 'project = X', 5000, 1000, 10, () => (t += 20));
    expect(r.read.complete).toBe(false);
    expect(r.keys.length).toBeLessThan(3);
  });
  it('a check with no scope is not counted', async () => {
    const a = await queueCheck(pages([]), { scope: { source: 'live', jql: '' }, first: { kind: 'typed', jql: 'a is EMPTY' }, second: { kind: 'typed', jql: 'a is not EMPTY' } });
    expect(a.state).toBe('unevaluated');
  });
});
