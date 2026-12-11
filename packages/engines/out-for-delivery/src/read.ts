// One read, with its failure named. A 404 is "not public", a 403 or 429 about a limit is "limit", anything else "failed".
import { ReadError, type Answer, type Source } from './types';

export function failure(a: Answer, what: string): ReadError {
  const msg = String(a.json?.message ?? '');
  if (a.status === 404 || a.status === 410 || a.status === 451) return new ReadError('private', 'Only public links can be tracked.');
  if (a.status === 429 || (a.status === 403 && /rate limit|abuse|secondary/i.test(msg))) return new ReadError('limit', `Could not read ${what}: the hourly read limit was reached`);
  if (a.status === 403) return new ReadError('private', 'Only public links can be tracked.');
  return new ReadError('failed', `Could not read ${what}: it answered ${a.status || 'nothing'}`);
}

/** The body of a read that must work. Throws a ReadError otherwise. */
export async function need(src: Source, url: string, what: string): Promise<any> {
  let a: Answer;
  try { a = await src.get(url); } catch (e) { throw new ReadError('failed', `Could not read ${what}: ${String((e as Error).message ?? e).slice(0, 120)}`); }
  if (a.status !== 200) throw failure(a, what);
  return a.json;
}

/** The body of a read that may fail; null when it did not answer 200 (a 404 when `missingOk`, or any failure). */
export async function getJson(src: Source, url: string, missingOk: boolean): Promise<any> {
  try {
    const a = await src.get(url);
    if (a.status === 200) return a.json;
    if (a.status === 404 && missingOk) return null;
    return null;
  } catch { return null; }
}

/** A source that keeps each answer's tag and body, sends the tag next time, and turns a 304 into the saved body. */
export interface EtagStore { get(key: string): Promise<{ etag: string; json: unknown } | undefined>; set(key: string, v: { etag: string; json: unknown }): Promise<void> }
export function withEtags(inner: Source, store: EtagStore): Source & { spent(): number; unchanged(): number } {
  let spent = 0;
  let unchanged = 0;
  return {
    async get(url: string) {
      const saved = await store.get(url);
      const a = await inner.get(url, saved?.etag);
      if (a.status === 304 && saved) { unchanged++; return { status: 200, json: saved.json, etag: saved.etag, url }; }
      spent++;
      if (a.status === 200 && a.etag) await store.set(url, { etag: a.etag, json: a.json });
      return a;
    },
    spent: () => spent,
    unchanged: () => unchanged,
  };
}
