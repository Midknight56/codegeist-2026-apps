// The lockfile check (plan 5.7). Only names and versions are read. Nothing leaves the browser.
import type { Approval } from './approval';

export interface LockEntry { name: string; version: string; integrity?: string; resolved?: string; hasInstallScript: boolean }
export class LockError extends Error {
  constructor(m: string) { super(m); this.name = 'LockError'; }
}

export function readLockfile(text: string): LockEntry[] {
  let j: any;
  try { j = JSON.parse(text); } catch {
    if (/^# yarn lockfile|^__metadata:/m.test(text)) return once(yarnEntries(text));
    if (/^lockfileVersion:/m.test(text)) return once(pnpmEntries(text));
    throw new LockError('This is not a lockfile we can read: it is not JSON, a yarn.lock or a pnpm-lock.yaml.');
  }
  const out: LockEntry[] = [];
  if (j && typeof j.packages === 'object') {
    for (const [path, p] of Object.entries<any>(j.packages)) {
      if (!path.includes('node_modules/') || !p?.version) continue;
      const name = p.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
      out.push({ name, version: String(p.version), integrity: p.integrity, resolved: p.resolved, hasInstallScript: !!p.hasInstallScript });
    }
  } else if (j && typeof j.dependencies === 'object') {
    const walk = (deps: Record<string, any>) => {
      for (const [name, d] of Object.entries<any>(deps)) {
        if (d?.version) out.push({ name, version: String(d.version), integrity: d.integrity, resolved: d.resolved, hasInstallScript: !!d.hasInstallScript });
        if (d?.dependencies) walk(d.dependencies);
      }
    };
    walk(j.dependencies);
  } else throw new LockError('This is not a lockfile we can read: no package list was found.');
  return once(out);
}

/** The same name and version can sit in many folders: one entry each. */
function once(out: LockEntry[]): LockEntry[] {
  const seen = new Set<string>();
  return out.filter((e) => { const k = `${e.name}@${e.version}|${e.integrity ?? ''}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** yarn.lock: a block per package, headed by the ranges it answers. It does not say which packages run a script at install. */
function yarnEntries(text: string): LockEntry[] {
  const out: LockEntry[] = [];
  let cur: LockEntry | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (line && !/^[\s#]/.test(line) && line.endsWith(':')) {
      const first = line.slice(0, -1).split(',')[0].trim().replace(/^"|"$/g, '');
      const at = first.indexOf('@', 1);
      cur = at > 0 && !first.includes('@workspace:') ? { name: first.slice(0, at), version: '', hasInstallScript: false } : null;
      if (cur) out.push(cur);
      continue;
    }
    const m = cur && /^ {2}(version|resolved|integrity):? "?([^"]+?)"?$/.exec(line);
    if (cur && m) cur[m[1] as 'version' | 'resolved' | 'integrity'] = m[2];
  }
  return out.filter((e) => e.version);
}

/**
 * Whether the lock file records which packages run a script at install. An npm file of version 2 or later does. A pnpm file
 * does up to its version 6; pnpm 9 and later write no such field (read from files pnpm 9.15.9 and 11.29.0 made). yarn never does.
 */
export function lockSaysScripts(text: string): boolean {
  if (/^\s*\{/.test(text)) { try { return typeof JSON.parse(text).packages === 'object'; } catch { return false; } }
  const pnpm = /^lockfileVersion: *'?(\d+)/m.exec(text)?.[1];
  return !!pnpm && Number(pnpm) < 9;
}

/** pnpm-lock.yaml: only the "packages" section is read. */
function pnpmEntries(text: string): LockEntry[] {
  const out: LockEntry[] = [];
  let inPackages = false;
  let cur: LockEntry | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^\S/.test(line)) { inPackages = line.startsWith('packages:'); cur = null; continue; }
    if (!inPackages) continue;
    if (/^ {2}\S/.test(line)) {
      const m = /^ {2}'?\/?((?:@[^/@']+\/)?[^/@'(\s]+)[@/](\d+\.\d+\.\d+[0-9A-Za-z.+-]*)(?:[(_].*)?'?:\s*$/.exec(line);
      cur = m ? { name: m[1], version: m[2], hasInstallScript: false } : null;
      if (cur) out.push(cur);
      continue;
    }
    if (!cur) continue;
    const integrity = /\bintegrity: ([A-Za-z0-9+/=-]+)/.exec(line)?.[1];
    if (integrity) cur.integrity = integrity;
    if (/^ {4}requiresBuild: true/.test(line)) cur.hasInstallScript = true;
  }
  return out;
}

export interface LockReport {
  total: number;
  noApproval: LockEntry[];
  changedFingerprint: (LockEntry & { approvedFingerprint: string })[];
  /** approved name and version, but the lockfile holds no fingerprint for it, so its bytes cannot be tied to the approval */
  noIntegrity: LockEntry[];
  malicious: LockEntry[];
  approved: number;
  /** the entries with an install script that no approval covers */
  scriptsUncovered: LockEntry[];
}

/** `malicious` holds "name@version" strings found on the public list. */
export function checkLockfile(entries: LockEntry[], approvals: Approval[], malicious: Set<string> = new Set()): LockReport {
  const good = approvals.filter((a) => a.state === 'approved');
  const report: LockReport = { total: entries.length, noApproval: [], changedFingerprint: [], malicious: [], approved: 0, scriptsUncovered: [], noIntegrity: [] };
  for (const e of entries) {
    if (malicious.has(`${e.name}@${e.version}`)) report.malicious.push(e);
    const same = good.filter((a) => a.name === e.name && a.version === e.version);
    if (!same.length) { report.noApproval.push(e); if (e.hasInstallScript) report.scriptsUncovered.push(e); continue; }
    if (!e.integrity) { report.noIntegrity.push(e); if (e.hasInstallScript) report.scriptsUncovered.push(e); }
    else if (!same.some((a) => a.fingerprint === e.integrity)) { report.changedFingerprint.push({ ...e, approvedFingerprint: same[0].fingerprint }); if (e.hasInstallScript) report.scriptsUncovered.push(e); }
    else report.approved++;
  }
  return report;
}
