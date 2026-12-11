// The saved copy of the public list (read 6 Dec 2026). Tests and the sample read this, never the live list.
import saved from './eol-2026-12-06.json';
import type { IndexEntry, Product } from '../types';

export const SAVED = saved as unknown as {
  savedAt: string; source: string; generatedAt: string; etag: string; index: IndexEntry[]; products: Record<string, Product>;
};
export const SAVED_INDEX: IndexEntry[] = SAVED.index;
export const savedProduct = (slug: string): Product | undefined => SAVED.products[slug];

const json = (body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', ...extra } });

/** A fetch that answers like the public list, from the saved copy. Counts its calls. */
export function savedFetch() {
  const calls: string[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    const path = url.replace(/^https:\/\/endoflife\.date\/api\/v1/, '');
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (path === '/products') {
      if (headers['If-None-Match'] === 'saved-index') return new Response(null, { status: 304 });
      return json({ schema_version: '1.2.1', generated_at: SAVED.generatedAt, total: SAVED.index.length, result: SAVED.index }, { etag: 'saved-index' });
    }
    const slug = /^\/products\/([^/]+)$/.exec(path)?.[1];
    const p = slug ? SAVED.products[slug] : undefined;
    if (p) {
      if (headers['If-None-Match'] === `saved-${slug}`) return new Response(null, { status: 304 });
      return json({ schema_version: '1.2.1', generated_at: SAVED.generatedAt, last_modified: SAVED.generatedAt, result: p }, { etag: `saved-${slug}` });
    }
    return new Response('<html><body>Not found</body></html>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }) as typeof fetch;
  return Object.assign(fn, { calls });
}
