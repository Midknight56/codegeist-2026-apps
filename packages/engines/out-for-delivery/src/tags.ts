// A release tag to a registry version. No match is null, never a guess (rule 5).
const VERSION = /^\d+\.\d+(\.\d+){0,2}([-.+]?[0-9A-Za-z][0-9A-Za-z.-]{0,40})?$/;
const WORDS = ['v', 'version-', 'version', 'release-', 'release', 'rel-'];

export function tagToVersion(tag: string, pkg: string): string | null {
  const t = String(tag ?? '').trim();
  const name = String(pkg ?? '').trim();
  if (!t) return null;
  // "pkg@1.2.3" and "@scope/pkg@1.2.3" name their package: only that package matches
  const at = t.lastIndexOf('@');
  if (at > 0) {
    const tagPkg = t.slice(0, at);
    const v = t.slice(at + 1).replace(/^v/, '');
    return tagPkg.toLowerCase() === name.toLowerCase() && VERSION.test(v) ? v : null;
  }
  if (VERSION.test(t)) return t;
  const lower = t.toLowerCase();
  const n = name.toLowerCase().replace(/^@[^/]+\//, '');
  const fronts = [...(n ? [`${n}-v`, `${n}-`, `${n}_v`, `${n}_`, `${n}/v`, `${n}/`] : []), ...WORDS];
  for (const f of fronts) {
    if (lower.startsWith(f)) {
      const v = t.slice(f.length);
      if (VERSION.test(v)) return v;
    }
  }
  return null;
}

/** Compares two dotted versions by their numbers (1.10.0 is after 1.9.2). A prerelease sorts before its release. */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => {
    const [main, ...pre] = v.replace(/^v/, '').split(/[-+]/);
    return { nums: main.split('.').map((x) => Number.parseInt(x, 10) || 0), pre: pre.join('-') };
  };
  const x = split(a);
  const y = split(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d;
  }
  if (x.pre && !y.pre) return -1;
  if (!x.pre && y.pre) return 1;
  return x.pre.localeCompare(y.pre, 'en', { numeric: true });
}

/** A tag that marks an early version (alpha, beta, rc, pre, dev, or 3.30.0b1): not a full release. */
export const looksEarly = (tag: string) => /(?:^|[\d.-])(?:alpha|beta|rc|pre|dev)\d*|\d(?:a|b)\d+$/i.test(tag);
