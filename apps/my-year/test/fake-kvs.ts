// An in-memory stand in for @forge/kvs with the key query the apps use.
export function fakeKvs(mem: Map<string, unknown>, ttl: Map<string, unknown> = new Map()) {
  const query = () => {
    let prefix = '';
    let start = 0;
    let size = 100;
    const q = {
      where: (_: string, c: { prefix: string }) => { prefix = c.prefix; return q; },
      limit: (n: number) => { size = n; return q; },
      cursor: (c: string) => { start = Number(c); return q; },
      getMany: async () => {
        const all = [...mem.keys()].filter((k) => k.startsWith(prefix)).sort();
        const results = all.slice(start, start + size).map((key) => ({ key, value: mem.get(key) }));
        return { results, nextCursor: start + size < all.length ? String(start + size) : undefined };
      },
    };
    return q;
  };
  return {
    WhereConditions: { beginsWith: (prefix: string) => ({ prefix }) },
    kvs: {
      get: async (k: string) => mem.get(k),
      set: async (k: string, v: unknown, o?: { ttl?: unknown }) => { mem.set(k, v); if (o?.ttl) ttl.set(k, o.ttl); },
      delete: async (k: string) => void mem.delete(k),
      query,
    },
  };
}
