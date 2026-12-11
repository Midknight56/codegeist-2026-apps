// DEV ONLY proof of the outside reads: GitHub, the registries, deps.dev and OSV answer as the engine expects.
// Behind a secret header (docs/BUILD.md security rule 1). It reads public data only and writes nothing anywhere.
import { fetch as forgeFetch } from '@forge/api';
import { createHash, timingSafeEqual } from 'node:crypto';

const sha = (s: string) => createHash('sha256').update(s).digest();
export function secretOk(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  return timingSafeEqual(sha(provided), sha(expected));
}
export const header = (event: any, name: string): string | undefined => {
  const h = event?.headers ?? {};
  for (const k of Object.keys(h)) if (k.toLowerCase() === name) return Array.isArray(h[k]) ? h[k][0] : String(h[k]);
  return undefined;
};

function ghHeaders(etag?: string): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'out-for-delivery-forge-app', 'X-GitHub-Api-Version': '2022-11-28' };
  const id = process.env.GITHUB_CLIENT_ID;
  const secret = process.env.GITHUB_CLIENT_SECRET;
  if (id && secret) h.Authorization = `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
  if (etag) h['If-None-Match'] = etag;
  return h;
}

async function gh(path: string, etag?: string) {
  const t0 = Date.now();
  const res = await forgeFetch(`https://api.github.com${path}`, { headers: ghHeaders(etag) });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return {
    status: res.status,
    ms: Date.now() - t0,
    etag: res.headers.get('etag') ?? undefined,
    limit: res.headers.get('x-ratelimit-limit'),
    remaining: res.headers.get('x-ratelimit-remaining'),
    json,
  };
}

async function plain(url: string) {
  const t0 = Date.now();
  const res = await forgeFetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'out-for-delivery-forge-app' } });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { status: res.status, ms: Date.now() - t0, json };
}

async function firstReleaseHolding(repo: string, sha1: string, after: string) {
  const rel = await gh(`/repos/${repo}/releases?per_page=30`);
  if (rel.status !== 200) return { status: rel.status, tag: null as string | null, compares: [] as string[] };
  const list = (rel.json as any[])
    .filter((r) => !r.draft && !r.prerelease && r.published_at >= after)
    .sort((a, b) => String(a.published_at).localeCompare(String(b.published_at)));
  const compares: string[] = [];
  for (const r of list.slice(0, 8)) {
    const c = await gh(`/repos/${repo}/compare/${encodeURIComponent(r.tag_name)}...${sha1}`);
    compares.push(`${r.tag_name}:${c.status}:${c.json?.status}`);
    if (c.status === 200 && (c.json?.status === 'behind' || c.json?.status === 'identical')) return { status: 200, tag: r.tag_name as string, published: r.published_at as string, compares };
  }
  return { status: 200, tag: null, compares };
}

export async function runProofs() {
  const out: Record<string, unknown> = { credentials: process.env.GITHUB_CLIENT_ID ? 'oauth app' : 'none' };

  // Q1: an issue read, then the same read with the saved tag
  const a = await gh('/repos/mikedh/trimesh/issues/2488');
  const b = await gh('/repos/mikedh/trimesh/issues/2488', a.etag);
  out.q1 = { first: { status: a.status, ms: a.ms, limit: a.limit, remaining: a.remaining, state: a.json?.state, reason: a.json?.state_reason, etag: !!a.etag }, repeat: { status: b.status, remaining: b.remaining } };

  // Q2a: a merged pull request and the first full release that holds its merge commit (pilot: SDL 10202 in release-3.4.22?)
  const pr = await gh('/repos/libsdl-org/SDL/pulls/10202');
  const sdl = pr.json?.merge_commit_sha ? await firstReleaseHolding('libsdl-org/SDL', pr.json.merge_commit_sha, pr.json.merged_at) : null;
  out.q2a = { pr: { status: pr.status, merged: pr.json?.merged, mergedAt: pr.json?.merged_at, sha: String(pr.json?.merge_commit_sha ?? '').slice(0, 10) }, release: sdl };

  // Q2b: a merged fix that the newest release does not hold (pilot: rails 58875 against v8.1.4.1)
  const rp = await gh('/repos/rails/rails/pulls/58875');
  const latest = await gh('/repos/rails/rails/releases/latest');
  const cmp = rp.json?.merge_commit_sha && latest.json?.tag_name ? await gh(`/repos/rails/rails/compare/${encodeURIComponent(latest.json.tag_name)}...${rp.json.merge_commit_sha}`) : null;
  out.q2b = { pr: { status: rp.status, merged: rp.json?.merged, mergedAt: rp.json?.merged_at }, latest: latest.json?.tag_name, compare: cmp ? { status: cmp.status, ancestry: cmp.json?.status, aheadBy: cmp.json?.ahead_by } : null };

  // Q2c: an issue closed by a commit: the closing event names the commit (pilot: trimesh 2488)
  const ev = await gh('/repos/mikedh/trimesh/issues/2488/timeline?per_page=100');
  const closed = Array.isArray(ev.json) ? ev.json.filter((e: any) => e.event === 'closed').pop() : null;
  const xref = Array.isArray(ev.json) ? ev.json.filter((e: any) => e.event === 'cross-referenced' && e.source?.issue?.pull_request?.merged_at).map((e: any) => e.source.issue.number) : [];
  const tri = closed?.commit_id ? await firstReleaseHolding('mikedh/trimesh', closed.commit_id, closed.created_at) : null;
  out.q2c = { timeline: ev.status, closedBy: closed?.commit_id ? String(closed.commit_id).slice(0, 10) : null, closedAt: closed?.created_at, mergedPullsNamed: xref.slice(0, 5), release: tri };

  // Q8: package registries and the two public data sources, with no key
  const npm = await plain('https://registry.npmjs.org/trimesh');
  const npmSdl = await plain('https://registry.npmjs.org/react');
  const pypi = await plain('https://pypi.org/pypi/trimesh/json');
  const deps = await plain('https://api.deps.dev/v3/projects/github.com%2Fmikedh%2Ftrimesh');
  const osvRes = await forgeFetch('https://api.osv.dev/v1/query', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ package: { name: 'lodash', ecosystem: 'npm' }, version: '4.17.20' }) });
  const osv = await osvRes.json().catch(() => null) as any;
  out.q8 = {
    npm: { status: npmSdl.status, ms: npmSdl.ms, latest: npmSdl.json?.['dist-tags']?.latest, time: npmSdl.json?.time?.[npmSdl.json?.['dist-tags']?.latest] },
    npmMissing: npm.status,
    pypi: { status: pypi.status, ms: pypi.ms, version: pypi.json?.info?.version, uploaded: pypi.json?.urls?.[0]?.upload_time_iso_8601, yanked: pypi.json?.urls?.[0]?.yanked },
    depsdev: { status: deps.status, ms: deps.ms, keys: deps.json ? Object.keys(deps.json).slice(0, 6) : null },
    osv: { status: osvRes.status, vulns: Array.isArray(osv?.vulns) ? osv.vulns.length : null },
  };
  const rl = await gh('/rate_limit');
  out.rateAfter = { status: rl.status, core: rl.json?.resources?.core };
  return out;
}
