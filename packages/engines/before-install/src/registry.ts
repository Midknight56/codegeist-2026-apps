// The registry and list calls (plan 6.1). Only package names and versions leave. Tests read saved answers.
import { readTgz, LIMITS, ArchiveError } from './tar';
import { analyse, type Check, type OsvEntry, type Snapshot, type VersionRecord } from './analyse';

export const REGISTRY = 'https://registry.npmjs.org';
export const OSV_QUERY = 'https://api.osv.dev/v1/query';

export class RegistryError extends Error {
  constructor(public kind: 'invalid' | 'not_found' | 'unreachable' | 'too_large' | 'rate_limited', message: string) {
    super(message);
    this.name = 'RegistryError';
  }
}

export const validName = (n: string) => n.length > 0 && n.length <= 214 && /^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/.test(n);
export const validVersion = (v: string) => /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.test(v);

export function cmpSemver(a: string, b: string): number {
  const pa = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(a);
  const pb = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(b);
  if (!pa || !pb) return a.localeCompare(b);
  for (let i = 1; i <= 3; i++) { const d = Number(pa[i]) - Number(pb[i]); if (d) return d < 0 ? -1 : 1; }
  if (pa[4] && !pb[4]) return -1;
  if (!pa[4] && pb[4]) return 1;
  return (pa[4] ?? '').localeCompare(pb[4] ?? '');
}

/** The newest version older than this one. A release is compared with releases; a pre-release with anything. */
export function previousOf(all: string[], version: string): string | undefined {
  const pre = /-/.test(version);
  return all.filter((v) => (pre || !/-/.test(v)) && cmpSemver(v, version) < 0).sort(cmpSemver).pop();
}

const enc = (name: string) => name.replace('/', '%2F');
const CALL_LIMIT = 9000; // ms: a call that hangs must end while the screen call is still alive

const base64 = (b: ArrayBuffer) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The downloaded bytes are the ones the registry names, or they are not read. Returns a note when it names none. */
async function sameAsPublished(bytes: Uint8Array, dist: VersionRecord['dist']): Promise<string | null> {
  const stop = () => new RegistryError('invalid', 'The package file does not match the fingerprint the registry publishes for it, so it was not read. Try again; if it stays, do not install it.');
  const named = /(?:^|\s)(sha512|sha384|sha256)-([A-Za-z0-9+/=]+)/.exec(dist?.integrity ?? '');
  if (named) {
    const got = base64(await crypto.subtle.digest(named[1].toUpperCase().replace('SHA', 'SHA-'), bytes as BufferSource));
    if (got !== named[2]) throw stop();
    return null;
  }
  if (dist?.shasum) {
    if (hex(await crypto.subtle.digest('SHA-1', bytes as BufferSource)) !== dist.shasum.toLowerCase()) throw stop();
    return null;
  }
  return 'The registry publishes no fingerprint for this file, so the bytes could not be compared.';
}

const STAGES = ['preinstall', 'install', 'postinstall'];
const depNames = (m: Partial<VersionRecord>) => Object.keys({ ...(m.dependencies ?? {}), ...(m.optionalDependencies ?? {}) }).sort().join(' ');

/** What runs at install comes from the package.json inside the file. The registry's record can say otherwise: both are read, and it is said. */
function mergeManifest(record: VersionRecord, text: Uint8Array | undefined, native: boolean): { record: VersionRecord; note: string | null } {
  let inside: Partial<VersionRecord> | null = null;
  try { inside = text ? (JSON.parse(new TextDecoder().decode(text).replace(/^\uFEFF/, '')) as Partial<VersionRecord>) : null; } catch { inside = null; }
  if (!inside || typeof inside !== 'object') return { record, note: 'There is no readable package.json inside the file, so only the registry record was read.' };
  // the registry itself writes "node-gyp rebuild" into the record of a package that has native code
  const listed = (stage: string) => (stage === 'install' && native && record.scripts?.install === 'node-gyp rebuild' ? inside!.scripts?.install : record.scripts?.[stage]);
  const differs = STAGES.some((s) => listed(s) !== inside!.scripts?.[s]) || depNames(record) !== depNames(inside);
  return {
    record: {
      ...record,
      scripts: { ...(record.scripts ?? {}), ...(inside.scripts ?? {}) },
      dependencies: { ...(record.dependencies ?? {}), ...(inside.dependencies ?? {}) },
      optionalDependencies: { ...(record.optionalDependencies ?? {}), ...(inside.optionalDependencies ?? {}) },
    },
    note: differs ? 'The registry record and the package.json inside the file do not say the same about install scripts or dependencies. Both were read.' : null,
  };
}

/**
 * The public list says "malware" two ways: a malicious package entry (MAL-), or an advisory filed as embedded malicious
 * code (CWE-506). Several well known hijacked releases carry only the second.
 */
interface Advisory { id: string; summary?: string; database_specific?: { cwe_ids?: string[] } }
// Older advisories for malicious packages carry no tag, only a title: "Malicious Package in x", "x is malware".
const MALWARE_TITLE = /^Malicious Package in |\bis malware$|\bcontaining malware\b|^Embedded Malicious Code/;
/** A dependency can be a name for another package ("npm:react-is@^18"): the registry is asked about the package it points to. */
export const lookupName = (key: string, spec: string): string => /^npm:/.test(spec) ? (/^npm:((?:@[^/@]+\/)?[^/@]+)/.exec(spec)?.[1] ?? key) : key;
export const saysMalware = (v: Advisory) => v.id.startsWith('MAL-') || !!v.database_specific?.cwe_ids?.includes('CWE-506') || MALWARE_TITLE.test(v.summary ?? '');

/** Of these exact versions, the ones the list calls malware. The batch answer holds ids only, so advisories are opened. */
export async function listedMalware(f: typeof fetch, entries: { name: string; version: string }[], most = 150): Promise<{ found: { name: string; version: string; id: string }[]; unread: number }> {
  const r = await f(`${OSV_QUERY}batch`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ queries: entries.map((e) => ({ package: { name: e.name, ecosystem: 'npm' }, version: e.version })) }) });
  if (!r.ok) throw new Error(`The public list answered ${r.status}.`);
  const results = ((await r.json()) as { results?: { vulns?: { id: string }[] }[] }).results ?? [];
  const toOpen = [...new Set(results.flatMap((x) => (x.vulns ?? []).some((v) => v.id.startsWith('MAL-')) ? [] : (x.vulns ?? []).map((v) => v.id)))];
  const malware = new Set<string>();
  let unread = Math.max(0, toOpen.length - most);
  for (let i = 0; i < Math.min(toOpen.length, most); i += 10) {
    await Promise.all(toOpen.slice(i, Math.min(i + 10, most)).map(async (id) => {
      try {
        const a = await f(`${OSV_QUERY.replace(/query$/, 'vulns')}/${encodeURIComponent(id)}`);
        if (!a.ok) { unread++; return; }
        if (saysMalware((await a.json()) as Advisory)) malware.add(id);
      } catch { unread++; }
    }));
  }
  const found = results.flatMap((x, i) => { const m = (x.vulns ?? []).find((v) => v.id.startsWith('MAL-') || malware.has(v.id)); return m && entries[i] ? [{ ...entries[i], id: m.id }] : []; });
  return { found, unread };
}

export function createRegistry(o: { fetch?: typeof fetch } = {}) {
  const f = o.fetch ?? fetch;
  const get = async (url: string, accept = 'application/json'): Promise<Response> => {
    try {
      const r = await f(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(CALL_LIMIT) });
      if (r.status === 429) throw new RegistryError('rate_limited', 'The registry asked us to slow down. Try again in a minute.');
      return r;
    } catch (e) {
      if (e instanceof RegistryError) throw e;
      throw new RegistryError('unreachable', `The registry did not answer (${(e as Error).message}).`);
    }
  };
  const check = (name: string, version?: string) => {
    if (!validName(name)) throw new RegistryError('invalid', `"${name}" is not a package name.`);
    if (version !== undefined && !validVersion(version)) throw new RegistryError('invalid', `"${version}" is not a version like 2.3.1.`);
  };

  const api = {
    async record(name: string, version: string): Promise<VersionRecord> {
      check(name, version);
      const r = await get(`${REGISTRY}/${enc(name)}/${version}`);
      if (r.status === 404) throw new RegistryError('not_found', `The registry does not know ${name} ${version}.`);
      if (!r.ok) throw new RegistryError('unreachable', `The registry answered ${r.status}.`);
      return (await r.json()) as VersionRecord;
    },
    /** The short document: every version, without the large full document (which can pass 10 MB). */
    async versions(name: string): Promise<string[]> {
      check(name);
      const r = await get(`${REGISTRY}/${enc(name)}`, 'application/vnd.npm.install-v1+json');
      if (r.status === 404) throw new RegistryError('not_found', `The registry does not know a package called ${name}.`);
      if (!r.ok) throw new RegistryError('unreachable', `The registry answered ${r.status}.`);
      const j = (await r.json()) as { versions?: Record<string, unknown> };
      return Object.keys(j.versions ?? {});
    },
    async tarball(url: string): Promise<Uint8Array> {
      if (!url.startsWith(`${REGISTRY}/`)) throw new RegistryError('invalid', 'The package file is not on the public registry, so it is not read.');
      const r = await get(url, 'application/octet-stream');
      if (!r.ok) throw new RegistryError('unreachable', `The registry answered ${r.status} for the package file.`);
      const len = Number(r.headers.get('content-length') ?? 0);
      if (len > LIMITS.packedBytes) throw new RegistryError('too_large', `Too large to read here: ${(len / 1048576).toFixed(1)} MB packed, the limit is ${LIMITS.packedBytes / 1048576} MB.`);
      const tooLarge = (n: number) => new RegistryError('too_large', `Too large to read here: more than ${LIMITS.packedBytes / 1048576} MB packed${n ? ` (${(n / 1048576).toFixed(1)} MB read when it was stopped)` : ''}.`);
      // The size said in the header can be missing or false, so the bytes are counted as they arrive and the download stops at the limit.
      if (!r.body?.getReader) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length > LIMITS.packedBytes) throw tooLarge(bytes.length);
        return bytes;
      }
      const reader = r.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > LIMITS.packedBytes) { await reader.cancel().catch(() => {}); throw tooLarge(total); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(total);
      let o = 0;
      for (const c of chunks) { bytes.set(c, o); o += c.length; }
      return bytes;
    },
    /** The public list of malicious packages and known flaws, for this exact version. null when it did not answer. */
    async osv(name: string, version: string): Promise<OsvEntry[] | null> {
      check(name, version);
      try {
        const r = await f(OSV_QUERY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ package: { name, ecosystem: 'npm' }, version }), signal: AbortSignal.timeout(CALL_LIMIT) });
        if (!r.ok) return null;
        const j = (await r.json()) as { vulns?: Advisory[] };
        return (j.vulns ?? []).map((v) => ({ id: v.id, summary: v.summary, ...(saysMalware(v) ? { malware: true } : {}) }));
      } catch {
        return null;
      }
    },
    /** Does the public registry know this name? undefined when it could not be asked. */
    async known(name: string): Promise<boolean | undefined> {
      if (!validName(name)) return false;
      try {
        const r = await f(`${REGISTRY}/${enc(name)}/latest`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(CALL_LIMIT) });
        return r.status === 404 ? false : r.ok ? true : undefined;
      } catch {
        return undefined;
      }
    },
    /** One version as the rules read it. */
    async snapshot(name: string, version: string, filesOnly = false): Promise<Snapshot> {
      const record = await api.record(name, version);
      const url = record.dist?.tarball;
      if (!url) throw new RegistryError('not_found', `${name} ${version} has no package file.`);
      const bytes = await api.tarball(url);
      const unnamed = await sameAsPublished(bytes, record.dist);
      let archive;
      try {
        archive = await readTgz(bytes);
      } catch (e) {
        if (e instanceof ArchiveError) throw new RegistryError(e.kind === 'too_large' ? 'too_large' : 'invalid', e.message);
        throw e;
      }
      const read = mergeManifest(record, archive.files.get('package.json'), archive.files.has('binding.gyp'));
      const specs = { ...(read.record.dependencies ?? {}), ...(read.record.optionalDependencies ?? {}) };
      const deps = Object.keys(specs);
      const depKnown: Record<string, boolean> = {};
      // the first 40 are looked up at the same time, so a check stays inside the 25 second limit of a screen
      if (!filesOnly) await Promise.all(deps.slice(0, 40).map(async (d) => { const k = await api.known(lookupName(d, specs[d])); if (k !== undefined) depKnown[d] = k; }));
      return { name, version, record: read.record, files: archive.files, notes: [...archive.notes, ...[unnamed, read.note].filter((x): x is string => !!x)], osv: filesOnly ? [] : await api.osv(name, version), depKnown, depsUnchecked: Math.max(0, deps.length - 40), fingerprint: record.dist?.integrity ?? record.dist?.shasum };
    },
    /** The version, and the one to compare it with: the one asked for, else the one before it (null when there is none). */
    async pair(name: string, version: string, from?: string): Promise<{ cur: Snapshot; prev: Snapshot | null }> {
      // both versions are read side by side, to stay well inside the time of a screen call
      const [cur, prev] = await Promise.allSettled([
        api.snapshot(name, version),
        (async () => {
          const before = from ?? previousOf(await api.versions(name), version);
          return before ? api.snapshot(name, before, true) : null;
        })(),
      ]);
      if (cur.status === 'rejected') throw cur.reason;
      if (prev.status === 'rejected') throw prev.reason;
      // what is known about a dependency name holds for both versions
      if (prev.value) prev.value.depKnown = cur.value.depKnown;
      return { cur: cur.value, prev: prev.value };
    },
  };
  return api;
}

/**
 * A version the registry no longer holds may be gone because it was malicious: the public list is still asked. null when the
 * list names nothing malicious, so the plain "does not know" stands.
 */
export async function removedButListed(reg: ReturnType<typeof createRegistry>, name: string, version: string): Promise<Check | null> {
  const osv = await reg.osv(name, version);
  if (!osv?.some((e) => e.malware || e.id.startsWith('MAL-'))) return null;
  const c = analyse({ name, version, record: {}, files: new Map(), notes: ['The registry no longer holds this version, so no file was read.'], osv }, null);
  return { ...c, line: `${name} ${version}: on the public list of malicious packages. The registry no longer holds this version, so no file was read.` };
}
