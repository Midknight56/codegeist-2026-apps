// Reader of the public end of life list (https://endoflife.date/api/v1).
// Rules (plan 6.1): one read per product per day at most, send the saved Etag, wait as Retry-After says on 429,
// follow a rename, treat a 404 web page as "no such product", and fail loudly when a field we need is missing.
import type { IndexEntry, Product, Release } from './types';
import { isIsoDate } from './date';

export const BASE_URL = 'https://endoflife.date/api/v1';

export interface CacheEntry {
  etag?: string;
  /** ISO time of the last read that confirmed this copy */
  readAt: string;
  body: unknown;
  /** the product was renamed: the new name, remembered with the copy */
  renamedTo?: string;
}
export interface CacheStore {
  get(key: string): Promise<CacheEntry | undefined>;
  set(key: string, entry: CacheEntry): Promise<void>;
}
export function memoryCache(): CacheStore {
  const m = new Map<string, CacheEntry>();
  return { get: async (k) => m.get(k), set: async (k, e) => void m.set(k, e) };
}

export type EolErrorKind = 'not_found' | 'rate_limited' | 'bad_data' | 'unreachable';
export class EolError extends Error {
  constructor(public kind: EolErrorKind, message: string, public retryAfterSeconds?: number) {
    super(message);
  }
}

export interface Fetched<T> {
  data: T;
  /** ISO time the data was last confirmed by the public list */
  readAt: string;
  from: 'live' | 'cache' | 'not-modified' | 'cache-after-error';
  /** shown on screen, for example "The public list did not answer. Dates shown were read on 2026-12-06." */
  warning?: string;
  /** the page of the product on the list, for the source link */
  url: string;
  /** set when the list answered with a redirect to another product name */
  renamedTo?: string;
}

export interface EolOptions {
  cache: CacheStore;
  fetch?: typeof fetch;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  baseUrl?: string;
  /** a cached copy younger than this is used without any call. Default 24 hours */
  maxAgeHours?: number;
  /** the longest Retry-After we wait for. Default 30 seconds */
  maxWaitSeconds?: number;
  maxRetries?: number;
}

const isDate = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(v) && isIsoDate(v.slice(0, 10)));
const dateOrNull = (v: unknown): string | null => (typeof v === 'string' ? v.slice(0, 10) : null);
const boolOrNull = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

/** Accepts new fields. Fails loudly on a missing one. */
export function validateProduct(json: unknown): Product {
  const root = json as { result?: unknown };
  const p = (root && typeof root === 'object' && 'result' in root ? root.result : json) as Record<string, unknown> | null;
  const bad = (m: string): never => {
    throw new EolError('bad_data', `The public list changed its shape: ${m}`);
  };
  if (!p || typeof p !== 'object') return bad('no product object');
  if (typeof p.name !== 'string') bad('product has no name');
  if (!Array.isArray(p.releases)) bad('product has no releases list');
  const releases = (p.releases as Record<string, unknown>[]).map((r, i): Release => {
    if (typeof r?.name !== 'string') bad(`release ${i} has no name`);
    // eolFrom may be null ("not known") but the key must be there: a dropped or renamed field must not read as "no date published"
    if (!('eolFrom' in r)) bad(`release ${r.name} has no eolFrom`);
    for (const f of ['eolFrom', 'eoesFrom', 'eoasFrom', 'releaseDate']) if (!isDate(r[f])) bad(`release ${r.name} has a ${f} that is not a date`);
    const latest = r.latest as { name?: unknown; date?: unknown } | null | undefined;
    return {
      name: r.name as string,
      codename: typeof r.codename === 'string' ? r.codename : null,
      label: typeof r.label === 'string' ? r.label : (r.name as string),
      releaseDate: dateOrNull(r.releaseDate),
      isLts: boolOrNull(r.isLts),
      isEoas: boolOrNull(r.isEoas),
      eoasFrom: dateOrNull(r.eoasFrom),
      isEol: boolOrNull(r.isEol),
      eolFrom: dateOrNull(r.eolFrom),
      isEoes: boolOrNull(r.isEoes),
      eoesFrom: dateOrNull(r.eoesFrom),
      isMaintained: boolOrNull(r.isMaintained),
      latest: latest ? { name: typeof latest.name === 'string' ? latest.name : null, date: dateOrNull(latest.date) } : null,
    };
  });
  return {
    name: p.name as string,
    label: typeof p.label === 'string' ? p.label : (p.name as string),
    category: typeof p.category === 'string' ? p.category : 'unknown',
    aliases: Array.isArray(p.aliases) ? (p.aliases as unknown[]).filter((a): a is string => typeof a === 'string') : [],
    releases,
  };
}

export function validateIndex(json: unknown): IndexEntry[] {
  const list = (json as { result?: unknown })?.result;
  if (!Array.isArray(list)) throw new EolError('bad_data', 'The public list changed its shape: no product list');
  return list.map((p: Record<string, unknown>, i) => {
    if (typeof p?.name !== 'string') throw new EolError('bad_data', `The public list changed its shape: product ${i} has no name`);
    return {
      name: p.name,
      label: typeof p.label === 'string' ? p.label : p.name,
      category: typeof p.category === 'string' ? p.category : 'unknown',
      aliases: Array.isArray(p.aliases) ? p.aliases.filter((a): a is string => typeof a === 'string') : [],
    };
  });
}

export function parseRetryAfter(h: string | null, now: Date): number | undefined {
  if (!h) return undefined;
  if (/^\d+$/.test(h.trim())) return Number(h.trim());
  const t = Date.parse(h);
  return Number.isNaN(t) ? undefined : Math.max(0, Math.ceil((t - now.getTime()) / 1000));
}

export function createEolClient(o: EolOptions) {
  const f = o.fetch ?? fetch;
  const now = o.now ?? (() => new Date());
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = o.baseUrl ?? BASE_URL;
  const maxAgeMs = (o.maxAgeHours ?? 24) * 3_600_000;
  const maxWait = o.maxWaitSeconds ?? 30;
  const maxRetries = o.maxRetries ?? 2;

  async function read<T>(key: string, path: string, parse: (j: unknown) => T, pageUrl: string): Promise<Fetched<T>> {
    const cached = await o.cache.get(key);
    const renameInfo = (c: CacheEntry | undefined): { url: string; renamedTo?: string; warning?: string } =>
      c?.renamedTo ? { url: `https://endoflife.date/${encodeURIComponent(c.renamedTo)}`, renamedTo: c.renamedTo, warning: `The list renamed "${path.split('/').pop()}" to "${c.renamedTo}".` } : { url: pageUrl };
    if (cached && now().getTime() - new Date(cached.readAt).getTime() < maxAgeMs) {
      return { data: parse(cached.body), readAt: cached.readAt, from: 'cache', ...renameInfo(cached) };
    }
    const fallback = (why: string): Fetched<T> | null =>
      cached ? { data: parse(cached.body), readAt: cached.readAt, from: 'cache-after-error', ...renameInfo(cached), warning: `${why} Dates shown were read on ${cached.readAt.slice(0, 10)}.` } : null;

    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await f(`${base}${path}`, { headers: { Accept: 'application/json', ...(cached?.etag ? { 'If-None-Match': cached.etag } : {}) } });
      } catch (e) {
        const fb = fallback('The public list did not answer.');
        if (fb) return fb;
        throw new EolError('unreachable', `The public list did not answer: ${(e as Error).message}`);
      }
      if (res.status === 304 && cached) {
        const readAt = now().toISOString();
        await o.cache.set(key, { ...cached, readAt });
        return { data: parse(cached.body), readAt, from: 'not-modified', ...renameInfo(cached) };
      }
      if (res.status === 429) {
        const wait = parseRetryAfter(res.headers.get('retry-after'), now());
        if (attempt < maxRetries && wait !== undefined && wait <= maxWait) {
          await sleep(wait * 1000);
          continue;
        }
        const fb = fallback('The public list asked us to slow down.');
        if (fb) return fb;
        throw new EolError('rate_limited', `The public list asked us to slow down${wait !== undefined ? ` (try again in ${wait} seconds)` : ''}.`, wait);
      }
      if (res.status === 404) {
        const ct = res.headers.get('content-type') ?? '';
        throw new EolError('not_found', ct.includes('json') ? `No such product in the public list (${path}).` : `No such product in the public list (${path}). The list answered with a web page, not data.`);
      }
      if (!res.ok) {
        const fb = fallback(`The public list answered ${res.status}.`);
        if (fb) return fb;
        throw new EolError('unreachable', `The public list answered ${res.status}.`);
      }
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('json')) throw new EolError('bad_data', `The public list answered with ${ct || 'no content type'}, not data.`);
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw new EolError('bad_data', 'The public list answered with data that is not complete.');
      }
      const data = parse(body); // loud on a missing field, before anything is saved
      const readAt = now().toISOString();
      let renamedTo: string | undefined;
      if (res.redirected && res.url) {
        const slug = res.url.split('/').filter(Boolean).pop();
        const asked = path.split('/').filter(Boolean).pop();
        if (slug && slug !== asked) renamedTo = slug;
      }
      await o.cache.set(key, { etag: res.headers.get('etag') ?? undefined, readAt, body, ...(renamedTo ? { renamedTo } : {}) });
      return { data, readAt, from: 'live', ...(renamedTo ? { renamedTo, url: `https://endoflife.date/${encodeURIComponent(renamedTo)}`, warning: `The list renamed "${path.split('/').pop()}" to "${renamedTo}".` } : { url: pageUrl }) };
    }
  }

  return {
    products: () => read<IndexEntry[]>('index', '/products', validateIndex, 'https://endoflife.date/'),
    product: (slug: string) => read<Product>(`product:${slug}`, `/products/${encodeURIComponent(slug)}`, validateProduct, `https://endoflife.date/${encodeURIComponent(slug)}`),
  };
}
export type EolClient = ReturnType<typeof createEolClient>;
