// The approvals as a file the team commits, and the few lines a build runs against its own lock file. No address of this
// app is needed: the build reads the two files that are already in the repository.
import type { Approval } from './approval';

export const APPROVED_FILE = 'before-install.approved.json';

export function approvedFile(approvals: Approval[]): string {
  const pick = (state: Approval['state']) => approvals.filter((a) => a.state === state).map((a) => ({ name: a.name, version: a.version, ...(a.fingerprint ? { integrity: a.fingerprint } : {}) }));
  return `${JSON.stringify({ from: 'Before Install', approved: pick('approved'), refused: pick('refused') }, null, 2)}\n`;
}

export const BUILD_CHECK_SCRIPT = String.raw`// Fails the build when the lock file holds a refused version, other bytes than the approved ones, or an install script
// nobody approved (npm lock files and pnpm lock files before version 9 say which packages have one; others do not). Reads package-lock.json, pnpm-lock.yaml or yarn.lock. Run in the folder that holds the files: node check-approved.mjs
import { readFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2).filter((a) => a !== '--list');
const approvals = JSON.parse(readFileSync(args[0] ?? '${APPROVED_FILE}', 'utf8'));
const lockName = args[1] ?? ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'].find((f) => existsSync(f));
if (!lockName) { console.error('Before Install: no package-lock.json, pnpm-lock.yaml or yarn.lock was found in this folder.'); process.exit(1); }
const text = readFileSync(lockName, 'utf8');

// the same reading as the Lockfile tab: name, version, bytes, and whether the package runs a script at install
function npmEntries(j) {
  if (!j.packages) { console.error('Before Install: this lock file is an old form (version 1). Make it again with a current package manager.'); process.exit(1); }
  const out = [];
  for (const [path, p] of Object.entries(j.packages)) {
    if (!path.includes('node_modules/') || p.link || !p.version) continue;
    out.push({ name: p.name ?? path.slice(path.lastIndexOf('node_modules/') + 13), version: String(p.version), integrity: p.integrity, hasInstallScript: !!p.hasInstallScript });
  }
  return out;
}
function yarnEntries(t) {
  const out = [];
  let cur = null;
  for (const line of t.split(/\r?\n/)) {
    if (line && !/^[\s#]/.test(line) && line.endsWith(':')) {
      const first = line.slice(0, -1).split(',')[0].trim().replace(/^"|"$/g, '');
      const at = first.indexOf('@', 1);
      cur = at > 0 && !first.includes('@workspace:') ? { name: first.slice(0, at), version: '', hasInstallScript: false } : null;
      if (cur) out.push(cur);
      continue;
    }
    const m = cur && /^ {2}(version|resolved|integrity):? "?([^"]+?)"?$/.exec(line);
    if (cur && m) cur[m[1]] = m[2];
  }
  return out.filter((e) => e.version);
}
function pnpmEntries(t) {
  const out = [];
  let inPackages = false;
  let cur = null;
  for (const line of t.split(/\r?\n/)) {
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
let parsed = null;
try { parsed = JSON.parse(text); } catch { /* not JSON: a yarn or pnpm file */ }
const kind = parsed ? 'npm' : /^# yarn lockfile|^__metadata:/m.test(text) ? 'yarn' : /^lockfileVersion:/m.test(text) ? 'pnpm' : '';
if (!kind) { console.error('Before Install: ' + lockName + ' is not a lock file this script reads (package-lock.json, pnpm-lock.yaml or yarn.lock).'); process.exit(1); }
const seen = new Set();
const entries = (kind === 'npm' ? npmEntries(parsed) : kind === 'yarn' ? yarnEntries(text) : pnpmEntries(text)).filter((e) => { const k = e.name + '@' + e.version + '|' + (e.integrity ?? ''); if (seen.has(k)) return false; seen.add(k); return true; });
if (process.argv.includes('--list')) { console.log(JSON.stringify(entries)); process.exit(0); }

const same = (list, name, version) => list.find((a) => a.name === name && a.version === version);
const bad = [];
let scripts = 0;
for (const e of entries) {
  const id = e.name + ' ' + e.version;
  if (same(approvals.refused ?? [], e.name, e.version)) { bad.push(id + ': was refused'); continue; }
  const a = same(approvals.approved ?? [], e.name, e.version);
  if (a && a.integrity && e.integrity && a.integrity.startsWith('sha') && e.integrity.startsWith('sha') && a.integrity !== e.integrity) { bad.push(id + ': the file is not the one that was approved'); continue; }
  if (!e.hasInstallScript) continue;
  scripts += 1;
  if (!a) bad.push(id + ': runs a script at install and has no approval');
}
if (bad.length) { console.log('Before Install: ' + bad.length + ' to decide.\n' + bad.join('\n')); process.exit(1); }
// pnpm 9 and later and yarn write nothing about install scripts, so a count of them would be a false pass
const says = kind === 'npm' || (kind === 'pnpm' && Number(/^lockfileVersion: *'?(\d+)/m.exec(text)?.[1]) < 9);
if (says) console.log('Before Install: ' + scripts + ' install script' + (scripts === 1 ? '' : 's') + ', all approved.');
else console.log('Before Install: no refused version and no changed bytes.\nNote: ' + (kind === 'yarn' ? 'yarn.lock' : 'this pnpm lock file') + ' does not say which packages run an install script, so only refused versions and changed bytes were checked.');
`;

/**
 * The same decisions for pnpm: the allowBuilds map of pnpm-workspace.yaml, one exact version a line
 * (https://pnpm.io/settings/build). Only versions that run a script at install need a line.
 */
export function pnpmAllowBuilds(approvals: Approval[]): string {
  const lines = approvals
    .filter((a) => (a.state === 'approved' || a.state === 'refused') && (a.installScript || a.state === 'refused'))
    .map((a) => { const key = `${a.name}@${a.version}`; return `  ${key.startsWith('@') ? `'${key}'` : key}: ${a.state === 'approved'}`; })
    .sort((x, y) => x.replace(/'/g, '').localeCompare(y.replace(/'/g, '')));
  return lines.length ? `allowBuilds:\n${lines.join('\n')}\n` : '';
}
