// The app's outside reader: one fetch per address, with the saved tag sent back (an unchanged answer costs nothing), the
// GitHub OAuth app keys when they are set, an hourly cap per install, and the answer slimmed before it is stored.
import { fetch as forgeFetch } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash } from 'node:crypto';
import { slim, withEtags, type Answer, type Source } from '@cg/engine-out-for-delivery';

export const HOSTS = ['api.github.com', 'gitlab.com', 'registry.npmjs.org', 'pypi.org', 'api.deps.dev', 'api.osv.dev'];

/** Outside reads per install per hour. With no keys GitHub allows 60 an hour for each Forge address, shared by every app on it. */
export function hourlyCap(): number {
  return hasGithubKeys() ? 1200 : 40;
}
export function hasGithubKeys(): boolean {
  return !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
}

const hourKey = (d = new Date()) => `od:reads:${d.toISOString().slice(0, 13)}`;
export async function readsThisHour(): Promise<number> {
  return Number((await kvs.get(hourKey())) ?? 0);
}

export class CapReached extends Error {}

export function headersFor(url: string, etag?: string): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'out-for-delivery-forge-app' };
  if (url.startsWith('https://api.github.com/')) {
    h.Accept = 'application/vnd.github+json';
    h['X-GitHub-Api-Version'] = '2022-11-28';
    if (hasGithubKeys()) h.Authorization = `Basic ${Buffer.from(`${process.env.GITHUB_CLIENT_ID}:${process.env.GITHUB_CLIENT_SECRET}`).toString('base64')}`;
  }
  if (etag) h['If-None-Match'] = etag;
  return h;
}

/** A plain reader: no cache. Each read counts against the hourly cap; at the cap it throws CapReached. */
export function rawSource(stats: { reads: number; limited: number }): Source {
  return {
    async get(url: string, etag?: string): Promise<Answer> {
      const host = new URL(url).hostname;
      if (!HOSTS.includes(host)) throw new Error(`Out for Delivery does not read ${host}.`);
      const key = hourKey();
      const used = Number((await kvs.get(key)) ?? 0);
      if (used >= hourlyCap()) throw new CapReached('the hourly read limit of this site was reached');
      const res = await forgeFetch(url, { headers: headersFor(url, etag) });
      if (res.status !== 304) await kvs.set(key, used + 1); // an unchanged answer is free
      stats.reads++;
      if (res.status === 304) return { status: 304, json: null };
      const text = await res.text();
      let json: any = null;
      try { json = text ? JSON.parse(text) : null; } catch { json = null; }
      if (res.status === 403 || res.status === 429) stats.limited++;
      return { status: res.status, json: res.status === 200 ? slim(url, json) : json && typeof json === 'object' ? { message: String(json.message ?? '').slice(0, 200) } : null, etag: res.headers.get('etag') ?? undefined };
    },
  };
}

const tagKey = (url: string) => `od:tag:${createHash('sha256').update(url).digest('hex').slice(0, 40)}`;
/** The reader the app uses: saved tags in app storage, so a repeat read of an unchanged answer is a free 304. */
export function cachedSource(stats = { reads: 0, limited: 0 }) {
  return withEtags(rawSource(stats), {
    get: async (url) => (await kvs.get(tagKey(url))) as { etag: string; json: unknown } | undefined,
    set: async (url, v) => {
      // a value over the storage limit is simply not kept; the next read is then a full read
      try { if (JSON.stringify(v).length < 200_000) await kvs.set(tagKey(url), v); } catch { /* too big */ }
    },
  });
}

/** Development self check only: GitHub's own rate limit answer for this app's reads from Forge (no read is counted). */
export async function githubLimit(): Promise<unknown> {
  const res = await forgeFetch('https://api.github.com/rate_limit', { headers: headersFor('https://api.github.com/rate_limit') });
  const j: any = await res.json().catch(() => null);
  const pick = (r: any) => (r ? { limit: r.limit, remaining: r.remaining, used: r.used, resetAt: new Date(r.reset * 1000).toISOString() } : null);
  return { status: res.status, keysSet: hasGithubKeys(), appCapPerHour: hourlyCap(), core: pick(j?.resources?.core), search: pick(j?.resources?.search) };
}
