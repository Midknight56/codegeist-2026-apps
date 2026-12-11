// Matching what a person typed to a product in the public list: slug, alias, label, then "did you mean".
import type { IndexEntry } from './types';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.+#]+/g, ' ').trim();
const squash = (s: string) => norm(s).replace(/[ .]/g, '');

export interface ProductMatch {
  product?: IndexEntry;
  how?: 'slug' | 'alias' | 'label';
  suggestions: IndexEntry[];
}

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function matchProduct(index: IndexEntry[], typed: string): ProductMatch {
  const q = squash(typed);
  if (!q) return { suggestions: [] };

  for (const p of index) if (squash(p.name) === q) return { product: p, how: 'slug', suggestions: [] };
  for (const p of index) if (p.aliases.some((a) => squash(a) === q)) return { product: p, how: 'alias', suggestions: [] };
  for (const p of index) if (squash(p.label) === q) return { product: p, how: 'label', suggestions: [] };
  const scored = index
    .map((p) => {
      const names = [p.name, p.label, ...p.aliases].map(squash);
      let d = Infinity;
      let lenDiff = Infinity;
      for (const n of names) {
        const prefix = n.startsWith(q) || q.startsWith(n);
        const nd = prefix ? 1 : distance(n, q);
        const ld = Math.abs(n.length - q.length);
        if (nd < d || (nd === d && ld < lenDiff)) { d = nd; lenDiff = ld; }
      }
      return { p, d, lenDiff };
    })
    .filter((x) => x.d <= Math.max(1, Math.floor(q.length / 4)))
    .sort((a, b) => a.d - b.d || a.lenDiff - b.lenDiff || a.p.name.length - b.p.name.length);
  // keep the suggestions that are about as long as the best one, so a long name that only starts the same is dropped
  if (!scored.length) return { suggestions: [] };
  const first = scored[0];
  return { suggestions: scored.filter((x) => x.lenDiff <= first.lenDiff + 1).slice(0, 4).map((x) => x.p) };
}

/** "postgres 13" -> { name: "postgres", version: "13" }. "Node.js 20.11.1" -> { name: "Node.js", version: "20.11.1" }. */
export function parseTyped(text: string): { name: string; version: string } {
  const t = text.trim().replace(/\s+/g, ' ');
  const m = /^(.*?)[\s@:=-]+v?(\d[\w.\-]*)$/.exec(t);
  if (m && m[1]) return { name: m[1].trim(), version: m[2] };
  return { name: t, version: '' };
}
