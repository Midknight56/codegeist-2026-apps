// The chain: issue or pull request -> the change that fixed it -> the first release that holds the change -> the package
// version on the registry. Every stop needs its own proof. No proof, no claim.
import { ReadError, type RegistrySystem, type ResolveOptions, type Route, type Source, type Target } from './types';
import { parseLink, targetUrl } from './links';
import { need, getJson } from './read';
import { tagToVersion, looksEarly } from './tags';
import { findPackage, findOtherPackage, goVersion, versionOnRegistry, firstVersionAtLeast, type CodeHost } from './registry';
import { fmtDay as day } from './words';

const API = 'https://api.github.com';
const GL = 'https://gitlab.com/api/v4';
const MIN = 60_000;
const near = (a: string, b: string, ms: number) => Math.abs(Date.parse(a) - Date.parse(b)) <= ms;


function blank(asked: string, target: Target, now: Date): Route {
  return {
    asked, url: targetUrl(target), target, kind: target.host === 'github' || target.host === 'gitlab' ? 'issue' : target.host === 'osv' ? 'advisory' : 'package', title: '',
    stop: 'reported', end: null, reopened: false, reportedAt: null, fixed: null, released: null, registry: null, registryNote: null,
    notHeldBy: [], notes: [], readAt: now.toISOString(), couldNotRead: null,
  };
}

/**
 * Reads the route of one upstream item. With the last good route, a check asks only what may have changed, and a failed
 * read keeps that route (its stop and its read time) with what failed. Without one, a failed read throws a ReadError.
 */
export async function resolve(src: Source, target: Target, opts: ResolveOptions, prev?: Route | null): Promise<Route> {
  try {
    if (target.host === 'github') return await resolveGithub(src, target, opts, prev ?? null);
    if (target.host === 'gitlab') return await resolveGitlab(src, target, opts, prev ?? null);
    if (target.host === 'osv') return await resolveAdvisory(src, target, opts);
    return await resolvePackage(src, target, opts);
  } catch (e) {
    if (prev && e instanceof ReadError && e.kind !== 'bad-link') {
      return { ...prev, couldNotRead: e.kind === 'private' ? 'The link is not public any more.' : e.message };
    }
    throw e;
  }
}

async function timeline(src: Source, owner: string, repo: string, n: number): Promise<any[]> {
  const out: any[] = [];
  for (let page = 1; page <= 5; page++) {
    const j = (await need(src, `${API}/repos/${owner}/${repo}/issues/${n}/timeline?per_page=100&page=${page}`, 'the issue history')) as any[];
    const marker = j.find((e) => e?.event === '_page');
    out.push(...j.filter((e) => e?.event !== '_page'));
    if ((marker ? marker.count : j.length) < 100) break;
  }
  return out;
}

async function resolveGithub(src: Source, asked: Extract<Target, { host: 'github' }>, opts: ResolveOptions, prev: Route | null): Promise<Route> {
  const askedUrl = targetUrl(asked);
  const issue = await need(src, `${API}/repos/${asked.owner}/${asked.repo}/issues/${asked.number}`, 'the issue').catch(async (e) => {
    // rule 88: a 404 means private or missing; when the project itself reads as public, the number is wrong
    if (e instanceof ReadError && e.kind === 'private') {
      const repo = await getJson(src, `${API}/repos/${asked.owner}/${asked.repo}`, true);
      // a 200 to a read with no user key is a public project; an answer saved before the slim kept "private" has no field
      if (repo && repo.private !== true) throw new ReadError('missing', `Not found: ${asked.owner}/${asked.repo} has no issue or pull request ${asked.number}. Check the number.`);
    }
    throw e;
  });
  // a renamed project or a moved issue answers with its new address
  const now = parseLink(String(issue.html_url ?? '')) as Extract<Target, { host: 'github' }> | null;
  const t = now && now.host === 'github' ? now : asked;
  const { owner, repo } = t;
  const r = blank(prev?.asked ?? askedUrl, t, opts.now);
  r.url = String(issue.html_url ?? targetUrl(t));
  r.title = String(issue.title ?? '').slice(0, 300);
  r.reportedAt = issue.created_at ?? null;
  if (t.owner.toLowerCase() !== asked.owner.toLowerCase() || t.repo.toLowerCase() !== asked.repo.toLowerCase() || t.number !== asked.number) {
    r.notes.push(`This moved to ${t.owner}/${t.repo}, number ${t.number}. Out for Delivery follows it there.`);
  }

  if (issue.pull_request) {
    r.kind = 'pull';
    const pr = await need(src, `${API}/repos/${owner}/${repo}/pulls/${t.number}`, 'the pull request');
    if (pr.merged_at) r.fixed = { at: pr.merged_at, commit: pr.merge_commit_sha ?? null, pull: t.number, how: 'merged' };
    else if (pr.state === 'closed') { r.end = 'wontfix'; r.notes.push('The pull request was closed without being merged. Stop waiting for this one.'); return r; }
    else return r;
  } else if (issue.state === 'open') {
    if (issue.state_reason === 'reopened') { r.reopened = true; r.notes.push('This issue was closed and then reopened. It is back at the first stop.'); }
    return r;
  } else if (issue.state_reason === 'not_planned' || issue.state_reason === 'duplicate') {
    r.end = 'wontfix';
    r.notes.push(issue.state_reason === 'duplicate' ? 'It was closed as a duplicate. Follow the issue it duplicates instead.' : 'It was closed as not planned. Stop waiting for this fix.');
    return r;
  } else {
    // closed as done: find the change that closed it
    const closedAt = String(issue.closed_at ?? '');
    if (prev?.fixed && prev.end === null && closedAt && near(prev.fixed.at, closedAt, 10 * MIN)) {
      r.fixed = prev.fixed;
    } else {
      const events = await timeline(src, owner, repo, t.number);
      const closed = events.filter((e) => e.event === 'closed').pop();
      const same = (full: unknown) => String(full ?? '').toLowerCase() === `${owner}/${repo}`.toLowerCase();
      const commitRepo = (u: unknown) => /\/repos\/([^/]+\/[^/]+)\/commits\//.exec(String(u ?? ''))?.[1];
      if (closed?.commit_id && (!closed.commit_url || same(commitRepo(closed.commit_url)))) {
        r.fixed = { at: closed.created_at, commit: closed.commit_id, pull: null, how: 'commit' };
      } else if (closed) {
        const pulls = events.filter((e) => e.event === 'cross-referenced' && e.source?.issue?.pull_request && same(e.source.issue.repository?.full_name))
          .map((e) => Number(e.source.issue.number));
        for (const n of [...new Set(pulls)].reverse().slice(0, 3)) {
          const pr = await getJson(src, `${API}/repos/${owner}/${repo}/pulls/${n}`, true);
          if (pr?.merged_at && near(pr.merged_at, closed.created_at, 10 * MIN)) { r.fixed = { at: pr.merged_at, commit: pr.merge_commit_sha ?? null, pull: n, how: 'pull' }; break; }
        }
      }
      if (!r.fixed) {
        r.end = 'untraced';
        r.notes.push('It was closed as done, but no change that closed it was found. Out for Delivery does not guess a release.');
        return r;
      }
    }
  }

  // Fixed. Now the first release that holds the change.
  r.stop = 'fixed';
  if (!r.fixed?.commit) { r.notes.push('The change has no commit to look for in a release.'); return r; }
  const sameFix = prev?.fixed?.commit === r.fixed.commit;
  const pre = !!opts.prereleases;
  if (sameFix && prev?.released && prev.released.prerelease === false) {
    r.released = prev.released;
  } else {
    const all: any[] = [];
    let any = false;
    // read back until a release is older than the fix; if the list is too long for that, the release found may not be the first
    let reachedFix = false;
    // 100 releases a page; a project with long notes can make the read answer 502 to 504 for that (aiohttp, 9 Dec 2026,
    // from Forge also at 30 a page), then the same releases are read 30, then 10, a page
    const sizes = [100, 30, 10];
    let size = sizes.shift()!;
    const maxReleases = (opts.maxReleasePages ?? 5) * 100;
    for (let page = 1; (page - 1) * size < maxReleases; page++) {
      const url = `${API}/repos/${owner}/${repo}/releases?per_page=${size}&page=${page}`;
      const a = sizes.length ? await src.get(url).catch(() => ({ status: 0, json: null })) : null;
      if (a && a.status >= 502 && a.status <= 504) { size = sizes.shift()!; all.length = 0; page = 0; continue; }
      const list = (a && a.status === 200 ? a.json : await need(src, url, 'the releases')) as any[];
      if (list.length) any = true;
      all.push(...list);
      const oldest = list.map((x) => String(x.published_at ?? x.created_at ?? '')).sort()[0];
      if (list.length < size || (oldest && oldest < r.fixed.at)) { reachedFix = true; break; }
    }
    // a release whose notes name the fix (a fix copied to a release branch has another commit, so ancestry cannot see it)
    const named = new Set([r.fixed.pull, r.kind === 'issue' ? t.number : null].filter((x): x is number => typeof x === 'number'));
    const release = (x: any, how: 'ancestry' | 'notes') => ({ tag: String(x.tag_name), at: String(x.published_at), url: String(x.html_url ?? `https://github.com/${owner}/${repo}/releases/tag/${x.tag_name}`), prerelease: !!x.prerelease, how, first: reachedFix });
    const known = new Set(sameFix ? prev?.notHeldBy ?? [] : []);
    r.notHeldBy = [...known];
    const candidates = all
      .filter((x) => !x.draft && (pre || !x.prerelease) && x.published_at && x.published_at >= r.fixed!.at)
      .sort((a, b) => String(a.published_at).localeCompare(String(b.published_at)));
    let compares = 0;
    let capped = false;
    for (const x of candidates) {
      if (known.has(x.tag_name)) continue;
      if (compares >= (opts.maxCompares ?? 8)) { capped = true; break; }
      compares++;
      const c = await need(src, `${API}/repos/${owner}/${repo}/compare/${encodeURIComponent(x.tag_name)}...${r.fixed.commit}`, 'a release');
      if (c.status === 'behind' || c.status === 'identical') { r.released = release(x, 'ancestry'); break; }
      // the release does not hold the commit; its notes may still name the fix, copied to its branch as another commit
      if (Array.isArray(x.refs) && x.refs.some((n: number) => named.has(n))) { r.released = release(x, 'notes'); break; }
      r.notHeldBy.push(x.tag_name);
    }
    if (!r.released) {
      const n = r.notHeldBy.length;
      r.notes.push(capped
        ? `Fixed on ${day(r.fixed.at)}. It is not in the ${n} ${n === 1 ? 'release' : 'releases'} checked so far. More releases are left to check; the next check goes on from here.`
        : any ? `Fixed on ${day(r.fixed.at)}. Not in a release yet.` : 'This project publishes no releases here, so no release can be named.');
      return r;
    }
  }

  if (r.released?.how === 'notes') r.notes.push(`The notes of ${r.released.tag} name ${r.fixed?.pull ? `pull request ${r.fixed?.pull}` : `issue ${t.number}`}. The fix was copied to that release line.`);
  if (r.released && !r.released.first) r.notes.push(`It is in ${r.released.tag}. An older release may hold it too: the release list is too long to read back to the fix.`);
  return toRegistry(src, r, owner, repo, 'github.com', opts, prev, sameFix);
}

/** Released: now the package on its registry, found only when the package says it comes from this project. */
async function toRegistry(src: Source, r: Route, owner: string, repo: string, host: CodeHost, opts: ResolveOptions, prev: Route | null, sameFix: boolean): Promise<Route> {
  if (!r.released) return r;
  r.stop = 'released';
  const tagPkg = r.released.tag.includes('@') && r.released.tag.lastIndexOf('@') > 0 ? r.released.tag.slice(0, r.released.tag.lastIndexOf('@')) : null;
  const pkg = opts.pkg ?? (prev?.registry && sameFix ? { system: prev.registry.system, name: prev.registry.name } : null)
    ?? (await findPackage(src, owner, repo, [...(tagPkg ? [tagPkg] : []), repo], host))
    ?? (await findOtherPackage(src, owner, repo, [...(tagPkg ? [tagPkg] : []), repo], r.released.tag, host));
  if (!pkg) { r.registryNote = `Registry not checked: no package on npm, PyPI, crates.io or Maven Central says it comes from this project${host === 'github.com' ? ', and it has no Go module' : ''}.`; return r; }
  const version = pkg.system === 'go' ? goVersion(r.released.tag, pkg.name) : tagToVersion(r.released.tag, pkg.system === 'maven' ? pkg.name.split(':')[1] : pkg.name);
  if (!version) { r.registryNote = `Registry not checked: the release name ${r.released.tag} does not give a version of ${pkg.name}.`; return r; }
  const reg = await versionOnRegistry(src, pkg.system, pkg.name, version);
  if (reg.state === 'not-yet') { r.notes.push(`Released as ${r.released.tag}. ${pkg.name} ${version} is not on the registry yet.`); return r; }
  if (reg.state === 'failed') { r.registryNote = `Registry not read: ${reg.why}.`; return r; }
  if (reg.state === 'pulled') { r.end = 'pulled'; r.notes.push(`${pkg.name} ${version} was withdrawn from the registry: ${reg.why}`); return r; }
  r.registry = reg.stop;
  r.stop = 'registry';
  return r;
}

/** A version that a GitLab release or tag marks as early: "-rc1", "b2", "alpha" and the like. */

/**
 * GitLab (gitlab.com, read with no account): an issue is fixed by the merged merge request that closed it (GitLab's
 * "closed by" list); a merge request by its merge. The first release is the earliest release or tag whose history holds
 * the merge commit (GitLab's list of the tags that contain a commit), dated by its release, else by its tag.
 */
async function resolveGitlab(src: Source, asked: Extract<Target, { host: 'gitlab' }>, opts: ResolveOptions, prev: Route | null): Promise<Route> {
  const pid = (path: string) => encodeURIComponent(path);
  const item = await need(src, `${GL}/projects/${pid(asked.project)}/${asked.mr ? 'merge_requests' : 'issues'}/${asked.number}`, asked.mr ? 'the merge request' : 'the issue');
  // a moved or renamed project answers with its new address
  const now = parseLink(String(item.web_url ?? '')) as Extract<Target, { host: 'gitlab' }> | null;
  const t = now && now.host === 'gitlab' && now.mr === asked.mr ? now : asked;
  const r = blank(prev?.asked ?? targetUrl(asked), t, opts.now);
  r.url = String(item.web_url ?? targetUrl(t));
  r.title = String(item.title ?? '').slice(0, 300);
  r.reportedAt = item.created_at ?? null;
  if (t.project.toLowerCase() !== asked.project.toLowerCase() || t.number !== asked.number) r.notes.push(`This moved to ${t.project}, number ${t.number}. Out for Delivery follows it there.`);
  const commitOf = (m: any) => (m?.merge_commit_sha ?? m?.squash_commit_sha ?? m?.sha ?? null) as string | null;

  if (t.mr) {
    r.kind = 'pull';
    if (item.state === 'merged' && item.merged_at) r.fixed = { at: item.merged_at, commit: commitOf(item), pull: t.number, how: 'merged' };
    else if (item.state === 'closed') { r.end = 'wontfix'; r.notes.push('The merge request was closed without being merged. Stop waiting for this one.'); return r; }
    else return r;
  } else if (item.state !== 'closed') {
    return r;
  } else {
    const by = ((await need(src, `${GL}/projects/${pid(t.project)}/issues/${t.number}/closed_by`, 'the issue history')) as any[])
      .filter((m) => m?.state === 'merged' && m.merged_at).sort((a, b) => String(a.merged_at).localeCompare(String(b.merged_at)));
    const m = by.pop();
    if (!m) {
      r.end = 'untraced';
      r.notes.push('It was closed, but no merge request that closed it was found. Out for Delivery does not guess a release.');
      return r;
    }
    r.fixed = { at: m.merged_at, commit: commitOf(m), pull: Number(m.iid), how: 'pull' };
  }

  r.stop = 'fixed';
  if (!r.fixed?.commit) { r.notes.push('The change has no commit to look for in a release.'); return r; }
  const sameFix = prev?.fixed?.commit === r.fixed.commit;
  if (sameFix && prev?.released && prev.released.prerelease === false) { r.released = prev.released; return toRegistry(src, r, ...ownerRepo(t.project), 'gitlab.com', opts, prev, sameFix); }
  const holding: string[] = [];
  let every = false;
  for (let page = 1; page <= (opts.maxReleasePages ?? 5); page++) {
    const list = (await need(src, `${GL}/projects/${pid(t.project)}/repository/commits/${r.fixed.commit}/refs?type=tag&per_page=100&page=${page}`, 'the tags')) as any[];
    holding.push(...list.filter((x) => x?.type !== 'branch').map((x) => String(x.name)));
    if (list.length < 100) { every = true; break; }
  }
  if (!holding.length) { r.notes.push(`Fixed on ${day(r.fixed.at)}. Not in a release yet.`); return r; }
  const releases = new Map(((await need(src, `${GL}/projects/${pid(t.project)}/releases?per_page=100`, 'the releases')) as any[]).map((x) => [String(x.tag_name), x]));
  const tags = new Map(((await need(src, `${GL}/projects/${pid(t.project)}/repository/tags?per_page=100`, 'the tags')) as any[]).map((x) => [String(x.name), x]));
  const pre = !!opts.prereleases;
  const found = [];
  for (const name of holding) {
    const rel = releases.get(name);
    let tag = tags.get(name);
    if (!rel && !tag && found.length < 3) tag = await getJson(src, `${GL}/projects/${pid(t.project)}/repository/tags/${encodeURIComponent(name)}`, true);
    const at = String(rel?.released_at ?? tag?.created_at ?? tag?.commit?.created_at ?? '');
    if (!at || Date.parse(at) < Date.parse(r.fixed.at) - 10 * MIN) continue;
    const early = !!rel?.upcoming_release || looksEarly(name);
    if (early && !pre) continue;
    found.push({ name, at: new Date(at).toISOString(), rel: !!rel, early });
  }
  found.sort((a, b) => a.at.localeCompare(b.at));
  const first = found[0];
  if (!first) { r.notes.push(`Fixed on ${day(r.fixed.at)}. Not in a release yet.`); return r; }
  r.released = { tag: first.name, at: first.at, url: `https://gitlab.com/${t.project}/-/${first.rel ? 'releases' : 'tags'}/${encodeURIComponent(first.name)}`, prerelease: first.early, how: 'ancestry', first: every };
  if (!every) r.notes.push(`It is in ${first.name}. An older tag may hold it too: the list of tags is too long to read in full.`);
  return toRegistry(src, r, ...ownerRepo(t.project), 'gitlab.com', opts, prev, sameFix);
}
/** A GitLab path as an owner (the group path) and a project name, for the registry's links back. */
const ownerRepo = (path: string): [string, string] => { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };

/** A package version waited for: the first version at or after it that is published and not withdrawn. */
async function resolvePackage(src: Source, t: Extract<Target, { host: 'npm' | 'pypi' }>, opts: ResolveOptions): Promise<Route> {
  const r = blank(targetUrl(t), t, opts.now);
  r.title = `${t.name} ${t.atLeast} or later`;
  const first = await firstVersionAtLeast(src, t.host, t.name, t.atLeast, !!opts.prereleases);
  if (!first) { r.notes.push(`No version of ${t.name} at ${t.atLeast} or later is published yet.`); return r; }
  return onRegistry(src, r, t.host, t.name, first.version);
}

async function onRegistry(src: Source, r: Route, system: RegistrySystem, name: string, version: string): Promise<Route> {
  const reg = await versionOnRegistry(src, system, name, version);
  if (reg.state === 'published') { r.registry = reg.stop; r.stop = 'registry'; }
  else if (reg.state === 'pulled') { r.end = 'pulled'; r.notes.push(`${name} ${version} was withdrawn from the registry: ${reg.why}`); }
  else if (reg.state === 'failed') r.registryNote = `Registry not read: ${reg.why}.`;
  else r.notes.push(`${name} ${version} is not on the registry yet.`);
  return r;
}

/** A security advisory: the fixed version it names, then that version on the registry. */
async function resolveAdvisory(src: Source, t: Extract<Target, { host: 'osv' }>, opts: ResolveOptions): Promise<Route> {
  const r = blank(targetUrl(t), t, opts.now);
  const v = await need(src, `https://api.osv.dev/v1/vulns/${encodeURIComponent(t.id)}`, 'the advisory');
  r.title = String(v.summary ?? t.id).slice(0, 300);
  r.reportedAt = v.published ?? null;
  if (v.withdrawn) { r.end = 'wontfix'; r.notes.push('The advisory was withdrawn.'); return r; }
  for (const a of v.affected ?? []) {
    const eco = String(a.package?.ecosystem ?? '');
    const system: RegistrySystem | null = eco === 'npm' ? 'npm' : eco === 'PyPI' ? 'pypi' : eco === 'Go' ? 'go' : eco === 'crates.io' ? 'cargo' : null;
    if (!system) continue;
    const fixed = (a.ranges ?? []).flatMap((x: any) => x.events ?? []).map((e: any) => e.fixed).filter(Boolean).pop();
    if (!fixed) { r.notes.push(`No fixed version of ${a.package.name} is named yet.`); return r; }
    r.fixed = { at: v.modified ?? v.published ?? opts.now.toISOString(), commit: null, pull: null, how: 'version' };
    r.stop = 'fixed';
    r.title = r.title || `${a.package.name} ${fixed}`;
    await onRegistry(src, r, system, String(a.package.name), String(fixed));
    // an advisory names no fix date; its own dates can come years after the fixed version shipped, so a fix is never
    // dated after the day that version reached the registry
    if (r.registry?.at && Date.parse(r.registry.at) < Date.parse(r.fixed.at)) r.fixed.at = r.registry.at;
    return r;
  }
  r.notes.push('The advisory names no npm or PyPI package. Only those are read for now.');
  return r;
}
