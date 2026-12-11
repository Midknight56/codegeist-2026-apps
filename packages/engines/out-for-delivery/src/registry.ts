// The registry stop: is the version that matches the release published, and was it withdrawn.
// npm: the registry's own version document (exists, deprecated) and deps.dev for its publish time.
// PyPI: the registry's own version document (upload time, yanked).
// Go modules, crates.io and Maven Central: deps.dev's version document (published, publish time, deprecated or yanked).
import type { RegistryStop, RegistrySystem, Source } from './types';
import { compareVersions, tagToVersion } from './tags';
import { getJson } from './read';

export type RegistryAnswer =
  | { state: 'published'; stop: RegistryStop }
  | { state: 'pulled'; stop: RegistryStop; why: string }
  | { state: 'not-yet' }
  | { state: 'failed'; why: string };

const enc = (name: string) => encodeURIComponent(name).replace(/^%40/, '@');

export function registryPage(system: RegistrySystem, name: string, version: string): string {
  if (system === 'go') return `https://pkg.go.dev/${name}@${version}`;
  if (system === 'cargo') return `https://crates.io/crates/${name}/${version}`;
  if (system === 'maven') { const [g, a] = name.split(':'); return `https://central.sonatype.com/artifact/${g}/${a}/${version}`; }
  return system === 'npm' ? `https://www.npmjs.com/package/${name}/v/${version}` : `https://pypi.org/project/${name}/${version}/`;
}

const DEPS = { go: 'go', cargo: 'cargo', maven: 'maven', npm: 'npm', pypi: 'pypi' } as const;
const depsVersion = (system: RegistrySystem, name: string, version: string) =>
  `https://api.deps.dev/v3/systems/${DEPS[system]}/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`;

/** Go, crates.io, Maven Central through deps.dev. Maven: when the release number has no exact version, the first one
 * that adds only a suffix to it ("33.4.0" gives "33.4.0-jre"), a named rule and the card says which it took. */
async function versionThroughDeps(src: Source, system: 'go' | 'cargo' | 'maven', name: string, version: string): Promise<RegistryAnswer> {
  let v = version;
  let a = await src.get(depsVersion(system, name, v));
  if (a.status === 404 && system === 'maven') {
    const list = await getJson(src, `https://api.deps.dev/v3/systems/maven/packages/${encodeURIComponent(name)}`, false);
    const near = ((list?.versions ?? []) as { versionKey: { version: string } }[]).map((x) => x.versionKey.version).filter((x) => x.startsWith(`${version}-`)).sort()[0];
    if (near) { v = near; a = await src.get(depsVersion(system, name, v)); }
  }
  if (a.status === 404) return { state: 'not-yet' };
  if (a.status !== 200 || !a.json) return { state: 'failed', why: `deps.dev answered ${a.status}` };
  const stop: RegistryStop = { system, name, version: v, at: a.json.publishedAt ? String(a.json.publishedAt) : null, url: registryPage(system, name, v) };
  if (a.json.isDeprecated) return { state: 'pulled', stop, why: String(a.json.deprecatedReason || (system === 'cargo' ? 'yanked' : 'marked deprecated')).slice(0, 200) };
  return { state: 'published', stop };
}

export async function versionOnRegistry(src: Source, system: RegistrySystem, name: string, version: string): Promise<RegistryAnswer> {
  if (system === 'go' || system === 'cargo' || system === 'maven') return versionThroughDeps(src, system, name, version);
  const url = registryPage(system, name, version);
  if (system === 'npm') {
    const a = await src.get(`https://registry.npmjs.org/${enc(name)}/${encodeURIComponent(version)}`);
    if (a.status === 404) return { state: 'not-yet' };
    if (a.status !== 200 || !a.json) return { state: 'failed', why: `the npm registry answered ${a.status}` };
    let at: string | null = null;
    const d = await src.get(`https://api.deps.dev/v3/systems/npm/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`);
    if (d.status === 200 && d.json?.publishedAt) at = String(d.json.publishedAt);
    const stop: RegistryStop = { system, name, version, at, url };
    if (a.json.deprecated) return { state: 'pulled', stop, why: String(a.json.deprecated).slice(0, 200) };
    return { state: 'published', stop };
  }
  const a = await src.get(`https://pypi.org/pypi/${encodeURIComponent(name)}/${encodeURIComponent(version)}/json`);
  if (a.status === 404) return { state: 'not-yet' };
  if (a.status !== 200 || !a.json) return { state: 'failed', why: `the PyPI registry answered ${a.status}` };
  const files = (a.json.urls ?? []) as { upload_time_iso_8601?: string; yanked?: boolean; yanked_reason?: string }[];
  const times = files.map((f) => f.upload_time_iso_8601).filter(Boolean).sort() as string[];
  const stop: RegistryStop = { system, name, version, at: times[0] ?? null, url };
  const yanked = a.json.info?.yanked || (files.length > 0 && files.every((f) => f.yanked));
  if (yanked) return { state: 'pulled', stop, why: String(a.json.info?.yanked_reason || files.find((f) => f.yanked_reason)?.yanked_reason || 'yanked').slice(0, 200) };
  if (!files.length) return { state: 'not-yet' };
  return { state: 'published', stop };
}

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/^git\+/, '').replace(/\.git$/, '').replace(/\/+$/, '');
/** The code host a package's links must point at: GitHub, or GitLab (where the owner is the group path). */
export type CodeHost = 'github.com' | 'gitlab.com';
const reEsc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pointsAt = (url: unknown, owner: string, repo: string, host: CodeHost = 'github.com') => {
  const home = `${host}/${owner.toLowerCase()}/${repo.toLowerCase()}`;
  return norm(url).includes(home) && !new RegExp(`${reEsc(home)}[a-z0-9_.-]`).test(norm(url));
};

/**
 * The package a project publishes, found only when the package itself says it comes from that project.
 * Names tried: one named by a release tag ("pkg@1.2.3"), then the project's own name. Null when none says so.
 */
export async function findPackage(src: Source, owner: string, repo: string, names: string[], host: CodeHost = 'github.com'): Promise<{ system: 'npm' | 'pypi'; name: string } | null> {
  const tried = new Set<string>();
  for (const raw of names) {
    const name = raw.trim();
    if (!name || tried.has(name.toLowerCase())) continue;
    tried.add(name.toLowerCase());
    const n = await getJson(src, `https://registry.npmjs.org/${enc(name.toLowerCase())}/latest`, true);
    if (n && pointsAt(n.repository?.url ?? n.repository, owner, repo, host)) return { system: 'npm', name: name.toLowerCase() };
    if (name.startsWith('@')) continue;
    const p = await getJson(src, `https://pypi.org/pypi/${encodeURIComponent(name)}/json`, true);
    if (p) {
      const urls = [p.info?.home_page, p.info?.project_url, ...Object.values(p.info?.project_urls ?? {})];
      if (urls.some((u) => pointsAt(u, owner, repo, host))) return { system: 'pypi', name: String(p.info?.name ?? name) };
    }
  }
  return null;
}

/** For a package or an advisory: the first published version at or after the one waited for. */
export async function firstVersionAtLeast(src: Source, system: RegistrySystem, name: string, atLeast: string, prereleases: boolean): Promise<{ version: string; at: string | null } | null> {
  const j = await getJson(src, `https://api.deps.dev/v3/systems/${DEPS[system]}/packages/${encodeURIComponent(name)}`, false);
  const versions = ((j?.versions ?? []) as { versionKey: { version: string }; publishedAt?: string }[])
    .map((v) => ({ version: v.versionKey.version, at: v.publishedAt ?? null }))
    // a Go version starts with "v"; that letter is not a prerelease mark
    .filter((v) => compareVersions(v.version, atLeast) >= 0 && (prereleases || !/[-+]|[a-z]/i.test(v.version.replace(/^v/, ''))))
    .sort((a, b) => compareVersions(a.version, b.version));
  return versions[0] ?? null;
}

/** The module, crate or artifact a project publishes outside npm and PyPI, found only when the project or the package
 * says so. A Go module needs the project's own go.mod (its first "module" line names it). A crate is looked up by the
 * project's or the release tag's name at the release's version, and counts only when that version's own metadata links
 * back to the project (deps.dev SOURCE_REPO). A Maven artifact needs deps.dev to list it as built from the project, with
 * the project's or the tag's name, or "<project>-core", "-bom", "-api" or "-parent", the first that has the release's
 * version (deps.dev's project list stops at 1,500 entries, so a big project
 * can be missed: then the route ends at Released and says so). Null when none qualifies. */
export async function findOtherPackage(src: Source, owner: string, repo: string, names: string[], tag: string, host: CodeHost = 'github.com'): Promise<{ system: 'go' | 'cargo' | 'maven'; name: string } | null> {
  // a Go module is found from the project's go.mod, read on GitHub only for now
  if (host === 'github.com') {
    const gomod = await src.get(`https://api.github.com/repos/${owner}/${repo}/contents/go.mod`);
    const module = gomod.status === 200 ? String(gomod.json?.module ?? '') : '';
    if (module) return { system: 'go', name: module };
  }
  const tried = new Set<string>();
  for (const raw of names) {
    const name = raw.trim().toLowerCase();
    if (!name || tried.has(name) || name.startsWith('@')) continue;
    tried.add(name);
    const v = tagToVersion(tag, name);
    if (!v) continue;
    const d = await src.get(depsVersion('cargo', name, v));
    const links = (d.status === 200 ? d.json?.links ?? [] : []) as { label?: string; url?: string }[];
    if (links.some((l) => l.label === 'SOURCE_REPO' && pointsAt(l.url, owner, repo, host))) return { system: 'cargo', name };
  }
  const key = encodeURIComponent(`${host}/${owner}/${repo}`.toLowerCase());
  const j = await getJson(src, `https://api.deps.dev/v3/projects/${key}:packageversions`, false);
  const built = ((j?.versions ?? []) as { versionKey: { system: string; name: string }; relationType?: string }[])
    .filter((v) => v.relationType === 'SOURCE_REPO').map((v) => ({ system: v.versionKey.system, name: v.versionKey.name }));
  const want = new Set(names.map((n) => n.toLowerCase()).filter(Boolean));
  const art = (b: { name: string }) => b.name.split(':')[1]?.toLowerCase() ?? '';
  const mavens = built.filter((b) => b.system === 'MAVEN');
  // the project's own artifact names, best first; an artifact that has no version at this release (kroxylicious stopped
  // publishing "kroxylicious" in 2023) gives way to the next one that has it, so the route does not wait on a dead name
  const order = [...want].flatMap((w) => [w, `${w}-core`, `${w}-bom`, `${w}-api`, `${w}-parent`]);
  const cands = order.map((n) => mavens.find((b) => art(b) === n)).filter((b): b is { system: string; name: string } => !!b);
  for (const c of cands) {
    const v = tagToVersion(tag, art(c));
    if (!v) continue;
    const d = await src.get(depsVersion('maven', c.name, v));
    if (d.status === 200) return { system: 'maven', name: c.name };
  }
  if (cands[0]) return { system: 'maven', name: cands[0].name };
  return null;
}

/** The registry version a release tag names, for a Go module: the tag itself ("v1.10.0"), when its major number fits the
 * module path (a "/v2" module takes v2 tags; a module with no suffix takes v0 and v1, and later ones as "+incompatible"). */
export function goVersion(tag: string, module: string): string | null {
  const m = /^v(\d+)\.\d+\.\d+(?:-[\w.]+)?$/.exec(tag.trim());
  if (!m) return null;
  const major = Number(m[1]);
  const suffix = /\/v(\d+)$/.exec(module);
  if (suffix) return Number(suffix[1]) === major ? tag : null;
  return major <= 1 ? tag : `${tag}+incompatible`;
}
