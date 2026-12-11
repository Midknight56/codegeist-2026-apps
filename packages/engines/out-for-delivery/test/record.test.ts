// Records the saved real answers. Skipped unless RECORD=1. Reads public data only, through the signed in GitHub command
// line tool's token (kept in memory, never written) and the public registries. Writes src/fixtures/saved/<case>.json.
import { describe, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve, parseLink, slim, historyOf, type Answer, type Source } from '../src/index';
import { CASE_LINKS, savedDir } from '../src/fixtures/index';

const on = process.env.RECORD === '1';
const only = process.env.CASES ? process.env.CASES.split(',') : null;
// FILL=1: keep every saved answer as it was read, and read live only the addresses a newer engine asks for
const fill = process.env.FILL === '1';

function live(kept: Record<string, Answer> = {}): Source & { seen: Record<string, Answer>; added: string[] } {
  const token = on ? execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim() : '';
  const seen: Record<string, Answer> = {};
  const added: string[] = [];
  return {
    seen,
    added,
    async get(url: string) {
      if (seen[url]) return seen[url];
      if (kept[url]) { seen[url] = kept[url]; return kept[url]; }
      added.push(url);
      const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'out-for-delivery-recorder' };
      if (url.startsWith('https://api.github.com/')) { headers.Authorization = `Bearer ${token}`; headers.Accept = 'application/vnd.github+json'; }
      const res = await fetch(url, { headers });
      const text = await res.text();
      let json: any = null;
      try { json = text ? JSON.parse(text) : null; } catch { json = null; }
      const a: Answer = { status: res.status, json: res.status === 200 ? slim(url, json) : json && typeof json === 'object' ? { message: json.message } : null };
      seen[url] = a;
      return a;
    },
  };
}

describe.skipIf(!on)('record saved answers', () => {
  for (const [name, asked] of Object.entries(CASE_LINKS)) {
    if (only && !only.includes(name)) continue;
    it(name, async () => {
      const file = join(savedDir, `${name}.json`);
      const old = fill && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
      const src = live(old?.answers ?? {});
      // a filled case is resolved at its first read time, so it asks for what it asked for then
      const now = old ? new Date(old.readAt) : new Date();
      const t = parseLink(asked)!;
      let first: any = null;
      try { first = await resolve(src, t, { now }); } catch { /* the missing link */ }
      if (first) await resolve(src, t, { now }, first);
      // the project's history behind wait or work around, read at the same time
      if (first) await historyOf(src, first, now);
      if (name === 'vite-24146') await resolve(src, t, { now, prereleases: true });
      mkdirSync(savedDir, { recursive: true });
      const answers = old ? { ...old.answers, ...src.seen } : src.seen;
      const filled = old && src.added.length ? { filledAt: new Date().toISOString(), filled: src.added } : old?.filledAt ? { filledAt: old.filledAt, filled: old.filled } : {};
      writeFileSync(file, JSON.stringify({ asked, readAt: now.toISOString(), ...filled, answers }, null, 1));
      console.log(`${name}: ${Object.keys(src.seen).length} answers, ${src.added.length} read now, stop ${first?.stop} end ${first?.end} release ${first?.released?.tag} registry ${first?.registry?.name} ${first?.registry?.version}`);
    }, 120_000);
  }
});
