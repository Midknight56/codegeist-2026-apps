// The lines for npm (plan 5.10). npm 11.17.0 records which dependencies may run install scripts in the "allowScripts" field
// of package.json: `{ "esbuild@0.25.12": true }` for an entry pinned to the version that was reviewed (receipt: `npm approve-scripts esbuild`
// wrote exactly that on 7 Dec 2026), and `false` for a denial. The app writes those lines for versions a person approved.
import type { Approval } from './approval';

export interface ScriptInfo { name: string; version: string; hasInstallScript: boolean }

/** The pinned entries for approved versions that have an install script. */
export function allowScriptsEntries(approvals: Approval[], info: ScriptInfo[]): Record<string, true> {
  const out: Record<string, true> = {};
  for (const a of approvals) {
    if (a.state !== 'approved') continue;
    const i = info.find((x) => x.name === a.name && x.version === a.version);
    if (i?.hasInstallScript) out[`${a.name}@${a.version}`] = true;
  }
  return out;
}

/** Text ready to copy into package.json. */
export function allowScriptsText(entries: Record<string, true>): string {
  const keys = Object.keys(entries).sort();
  if (!keys.length) return '';
  return `"allowScripts": {\n${keys.map((k) => `  "${k}": true`).join(',\n')}\n}`;
}

export interface AllowProblem { entry: string; problem: string }
/** A dropped package.json is checked the other way: an entry with no approval in Jira is listed. A name only entry allows any version, and is listed too. */
export function checkAllowScripts(packageJson: string, approvals: Approval[]): AllowProblem[] {
  let j: { allowScripts?: Record<string, unknown> };
  try { j = JSON.parse(packageJson); } catch { throw new Error('This is not a package.json we can read.'); }
  const out: AllowProblem[] = [];
  for (const [entry, value] of Object.entries(j.allowScripts ?? {})) {
    if (value !== true) continue; // false is a denial
    const at = entry.lastIndexOf('@');
    const name = at > 0 ? entry.slice(0, at) : entry;
    const version = at > 0 ? entry.slice(at + 1) : '';
    if (!version) { out.push({ entry, problem: 'Allows every version of this package, including ones nobody has reviewed' }); continue; }
    if (/[|<>^~* ]/.test(version)) { out.push({ entry, problem: 'Allows a range of versions, not the one that was reviewed' }); continue; }
    if (!approvals.some((a) => a.state === 'approved' && a.name === name && a.version === version)) out.push({ entry, problem: 'No approval in Jira for this version' });
  }
  return out;
}
