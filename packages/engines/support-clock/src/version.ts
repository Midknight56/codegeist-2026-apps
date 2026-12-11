// Matching a typed version to a release name by its leading parts (plan 6.3):
// "20.11.1" to "20", "22.04.3" to "22.04", "3.9.18" to "3.9". The longest match wins.
import type { Product, Release } from './types';

const tokens = (s: string): string[] => s.trim().replace(/^v/i, '').split(/[.\-_ ]+/).filter(Boolean);
const same = (a: string, b: string) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? Number(a) === Number(b) : a.toLowerCase() === b.toLowerCase());

export interface VersionMatch {
  release?: Release;
  /** "exact" for the same name, "prefix" for leading parts */
  how?: 'exact' | 'prefix' | 'label';
  /** releases the person may pick from when nothing matched: the ones that share the first part */
  candidates: Release[];
}

export function matchRelease(product: Product, typed: string): VersionMatch {
  const t = tokens(typed);
  if (!t.length) return { candidates: product.releases.slice(0, 8) };
  const exact = product.releases.find((r) => r.name.toLowerCase() === typed.trim().replace(/^v/i, '').toLowerCase());
  if (exact) return { release: exact, how: 'exact', candidates: [] };
  let best: Release | undefined;
  let bestLen = 0;
  for (const r of product.releases) {
    const rt = tokens(r.name);
    if (!rt.length || rt.length > t.length) continue;
    if (rt.every((x, i) => same(x, t[i])) && rt.length > bestLen) {
      best = r;
      bestLen = rt.length;
    }
  }
  if (best) return { release: best, how: 'prefix', candidates: [] };
  const byLabel = product.releases.find((r) => r.label.toLowerCase() === typed.trim().toLowerCase() || (r.codename ?? '').toLowerCase() === typed.trim().toLowerCase());
  if (byLabel) return { release: byLabel, how: 'label', candidates: [] };
  const near = product.releases.filter((r) => tokens(r.name)[0] !== undefined && same(tokens(r.name)[0], t[0]));
  return { candidates: (near.length ? near : product.releases).slice(0, 8) };
}
