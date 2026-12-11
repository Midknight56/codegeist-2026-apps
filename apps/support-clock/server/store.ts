// One stored value may hold at most 240 KB. A long list is kept in pieces; a short one stays as one plain list, as before.
interface Kv { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<unknown>; delete(key: string): Promise<unknown> }

const MAX_PIECE = 100_000; // characters of JSON: well under the limit, also with letters that take several bytes

function pieces<T>(list: T[]): T[][] {
  const out: T[][] = [[]];
  let size = 0;
  for (const row of list) {
    const n = JSON.stringify(row).length;
    if (size + n > MAX_PIECE && out[out.length - 1].length) { out.push([]); size = 0; }
    out[out.length - 1].push(row);
    size += n;
  }
  return out;
}

export function listStore(kv: Kv) {
  const countOf = (v: unknown) => (v && !Array.isArray(v) ? (v as { pieces: number }).pieces : 0);
  const read = async <T = unknown>(key: string): Promise<T[]> => {
    const head = await kv.get(key);
    if (Array.isArray(head)) return head as T[];
    const out: T[] = [];
    for (let i = 0; i < countOf(head); i++) out.push(...(((await kv.get(`${key}:${i}`)) as T[] | undefined) ?? []));
    return out;
  };
  const write = async (key: string, list: unknown[]): Promise<void> => {
    const before = countOf(await kv.get(key));
    const parts = pieces(list);
    const used = parts.length > 1 ? parts.length : 0;
    for (let i = 0; i < used; i++) await kv.set(`${key}:${i}`, parts[i]);
    if (!list.length) await kv.delete(key);
    else await kv.set(key, used ? { pieces: used } : list);
    for (let i = used; i < before; i++) await kv.delete(`${key}:${i}`);
  };
  return { read, write };
}
