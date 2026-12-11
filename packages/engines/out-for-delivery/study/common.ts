// Shared parts of the two studies: a GitHub and registry reader with a disk cache (so a stopped run resumes), the
// GitHub limits respected (search 30 a minute, core 5,000 an hour), and small number helpers. Read only.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slim, type Answer, type Source } from '../src/index';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Reader extends Source { raw(url: string): Promise<Answer>; reads: number; cached: number }

export function reader(cacheDir: string, log: (s: string) => void = console.log): Reader {
  mkdirSync(cacheDir, { recursive: true });
  const token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
  let lastSearch = 0;
  const r: Reader = {
    reads: 0,
    cached: 0,
    get: (url) => fetchOne(url, true),
    raw: (url) => fetchOne(url, false),
  };
  async function fetchOne(url: string, doSlim: boolean): Promise<Answer> {
    const file = join(cacheDir, `${createHash('sha256').update(`${doSlim ? 's' : 'r'}:${url}`).digest('hex').slice(0, 40)}.json`);
    if (existsSync(file)) { r.cached++; return JSON.parse(readFileSync(file, 'utf8')); }
    const gh = url.startsWith('https://api.github.com/');
    for (let attempt = 0; attempt < 6; attempt++) {
      if (gh && url.includes('/search/')) { const wait = lastSearch + 2200 - Date.now(); if (wait > 0) await sleep(wait); lastSearch = Date.now(); }
      const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'out-for-delivery-study' };
      if (gh) { headers.Authorization = `Bearer ${token}`; headers.Accept = 'application/vnd.github+json'; }
      let res: Response;
      try { res = await fetch(url, { headers }); } catch (e) { log(`fetch failed ${url}: ${(e as Error).message}`); await sleep(5000); continue; }
      r.reads++;
      if (gh && (res.status === 403 || res.status === 429) && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.get('retry-after'))) {
        const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000;
        const wait = res.headers.get('retry-after') ? Number(res.headers.get('retry-after')) * 1000 : Math.max(5000, reset - Date.now() + 5000);
        log(`limit reached, waiting ${Math.round(wait / 1000)} s`);
        await sleep(Math.min(wait, 3700_000));
        continue;
      }
      if (res.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
      const text = await res.text();
      let json: any = null;
      try { json = text ? JSON.parse(text) : null; } catch { json = null; }
      const a: Answer = { status: res.status, json: res.status === 200 ? (doSlim ? slim(url, json) : json) : json && typeof json === 'object' ? { message: json.message } : null };
      writeFileSync(file, JSON.stringify(a));
      return a;
    }
    return { status: 599, json: { message: 'gave up after retries' } };
  }
  return r;
}

export function quantile(xs: number[], q: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return Math.round((s[lo] + (s[hi] - s[lo]) * (i - lo)) * 10) / 10;
}
export const days = (from: string, to: string | Date) => Math.round(((typeof to === 'string' ? Date.parse(to) : to.getTime()) - Date.parse(from)) / 864e5 * 10) / 10;
export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : 'n/a');
export function writeJson(file: string, data: unknown) { writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`); }
export function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return `${cols.join(',')}\n${rows.map((r) => cols.map((c) => cell(r[c])).join(',')).join('\n')}\n`;
}
