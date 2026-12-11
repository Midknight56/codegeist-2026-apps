import {
  allowScriptsEntries, allowScriptsText, checkAllowScripts, checkLockfile, lockSaysScripts, readLockfile, sampleLockfile, SAMPLE_LOCK_NAME, RULE_INFO, needsReason, isApproved, isExample,
  type Approval, type Check, type Finding, type LockReport, type LockEntry,
} from '@cg/engine-before-install';

export { allowScriptsEntries, allowScriptsText, checkAllowScripts, checkLockfile, lockSaysScripts, readLockfile, sampleLockfile, SAMPLE_LOCK_NAME, RULE_INFO, needsReason, isApproved, isExample };
export type { Approval, Check, Finding, LockReport, LockEntry };

export type RequestState = 'requested' | 'checked' | 'approved' | 'refused';
export interface RequestRow { id: string; name: string; version: string; state: RequestState; workItem?: string; sample?: boolean }
export interface Settings { projectAdminsApprove?: boolean; projectKey?: string; presentation?: boolean; started?: boolean }
export interface AppState {
  approvals: Approval[]; requests: RequestRow[]; settings: Settings;
  ledger: { app: string; loadedAt: string; items: { kind: string; id: string }[] } | null;
  sample: { loadedAt: string; projectKey?: string } | null;
  fairUse?: { used: number; cap: number; runs: number; runCap?: number; ok: boolean; message?: string };
  /** a Jira administrator, who alone approves and refuses */
  isAdmin?: boolean;
  /** may approve and refuse */
  canApprove?: boolean;
  /** the package a panel asked to be opened, handed over once */
  open?: { name: string; version: string };
}
export const emptyState = (): AppState => ({ approvals: [], requests: [], settings: {}, ledger: null, sample: null });
export function fromServer(raw: any): AppState {
  return {
    approvals: raw?.approvals ?? [], requests: raw?.requests ?? [], settings: raw?.settings ?? {}, ledger: raw?.ledger ?? null, sample: raw?.sample ?? null, fairUse: raw?.fairUse, open: raw?.open, isAdmin: raw?.isAdmin !== false, canApprove: raw?.canApprove ?? raw?.isAdmin !== false,
  };
}

// The Presentation view: plain words instead of outside names (registry, tools, code hosts). Numbers and findings do not change.
let presentation = false;
export const setPresentation = (v: boolean) => { presentation = v; };
export const isPresentation = () => presentation;
/** A swapped word that begins a sentence keeps the capital. */
const swap = (text: string, [re, to]: [RegExp, string]): string => text.replace(re, (...m: unknown[]) => {
  // a name written with dashes and no spaces is a package name, and stays as it is
  if (to.includes('-') && !to.includes(' ')) return to;
  const at = m[m.length - 2] as number;
  const all = m[m.length - 1] as string;
  return /(^|[.!?]["')\]]?\s+|\n\s*)$/.test(all.slice(0, at)) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
});
const PLAIN: [RegExp, string][] = [
  // whole addresses and lists of prefixes first, so a part of them is never rewritten on its own
  [/https:\/\/docs\.npmjs\.com\/cli\/using-npm\/scripts/g, 'the package manager script documentation'], [/\(npm docs, using-npm\/scripts\)/g, '(package manager documentation)'], [/https:\/\/docs\.npmjs\.com\/\S*/g, 'the package manager documentation'],
  [/NPM_, AWS_ and GITHUB_/g, 'registry, cloud and code host prefixes'], [/\.npmrc/g, 'package manager settings'], [/\bnode-gyp rebuild\b/g, 'a native build'], [/\bnode-gyp\b/g, 'the native build tool'],
  [/\ba Windows program\b/g, 'a desktop program'], [/\bWindows\b/g, 'desktop'], [/\bleft-pad\b/g, 'garden-dates'], [/\ba Jira\b/g, 'a work tracker'],
  [/\bSample approver\b/g, 'First approver'], [/\bOnly the sample package\b/g, 'Only the starter package'], [/\bsample label\b/g, 'starter label'], [/\ba sample lockfile\b/g, 'a starter lockfile'], [/\ba sample project\b/g, 'a starter project'], [/\ba sample\b/g, 'a starter set'],
  [/\bSample\b/g, 'Starter data'], [/\bsample\b/g, 'starter data'], [/\bmade up\b/g, 'example'], [/\bfake\b/g, 'example'],
  [/registry\.npmjs\.org|npmjs\.(org|com)/g, 'the public registry'], [/OpenSSF malicious-packages|OpenSSF/g, 'the public list'], [/Datadog GuardDog rule list \(https?:[^)]*\)/g, 'a public rule list'],
  [/Datadog GuardDog|GuardDog|Datadog/g, 'a public rule list'], [/Gatekeeper page/g, 'a public report'], [/Gatekeeper/g, 'a public report'], [/CISA alert of \d+ [A-Za-z]+ \d{4}/g, 'a government alert'], [/CISA/g, 'a government alert'],
  [/\bOSV\b/g, 'the public list'], [/\bnpm\b/gi, 'the package manager'], [/\bPyPI\b/g, 'the other package registry'], [/GitHub/g, 'a code host'], [/Jira/g, 'the work tracker'], [/Atlassian/g, 'the platform'], [/Forge/g, 'the platform'], [/Rovo/g, 'the assistant'],
];
export const P = (t: string): string => (presentation ? PLAIN.reduce(swap, t) : t);
export const OUTSIDE = /\b(npm|npmjs|PyPI|OSV|OpenSSF|GuardDog|Datadog|Gatekeeper|CISA|GitHub|Jira|Atlassian|Forge|Rovo)\b/;

/** A finding's text is quoted code (kept exactly as it is) unless the app wrote the sentence itself: no line number, or the note about a native build. */
export const isQuoted = (f: { line: number; text: string }) => f.line > 0 && !f.text.startsWith('npm compiles this package at install') && !/^(a long encoded string|invisible characters|one very long line|a zero byte)/.test(f.text);

/** The only project chosen without asking: the one Before Install made itself. Another project is a person's own choice. */
export const ownProject = (projects: { key: string }[]): string => projects.find((p) => /^BIDEMO\d?$/.test(p.key))?.key ?? '';

// ---------- the Presentation switch is this browser's own ----------
const VIEW = 'bi.presentation';
export const recallView = (): boolean => { try { return localStorage.getItem(VIEW) === '1'; } catch { return false; } };
export const rememberView = (on: boolean): void => { try { localStorage.setItem(VIEW, on ? '1' : '0'); } catch { /* a browser that keeps nothing */ } };

export type Narrow = 'all' | 'new' | 'install';
/** The findings a reviewer wants to see first. */
export const narrow = <T extends { isNew?: boolean; atInstall?: boolean }>(findings: T[], by: Narrow): T[] =>
  findings.filter((f) => by === 'all' || (by === 'new' ? !!f.isNew : !!f.atInstall));

// how much a finding can do, most first: listed malware, then the script that runs at install, then what it reaches
const RANK = ['K1', 'I1', 'E1', 'E2', 'F1', 'X1', 'N1', 'O1', 'B1', 'M1', 'D2', 'D1', 'T1'];
const rank = (f: { rule: string; atInstall?: boolean }) => (f.rule === 'K1' ? 0 : f.rule === 'I1' ? 1 : f.atInstall ? 2 : 3) * 100 + (RANK.indexOf(f.rule) + 1 || 99);
export const byRisk = <T extends { rule: string; atInstall?: boolean }>(findings: T[]): T[] => [...findings].sort((a, b) => rank(a) - rank(b));

/** One reason for every line that was there before and has none yet. A new line is never filled in. */
export function forOld(check: { findings: { id: string; severity: string; isNew: boolean }[] }, reasons: Record<string, string>, why: string): Record<string, string> {
  const out = { ...reasons };
  for (const f of check.findings) if (f.severity === 'finding' && !f.isNew && !(out[f.id] ?? '').trim() && why.trim()) out[f.id] = why.trim();
  return out;
}

/** The worked result of the first screen: what the engine gives for garden-utils 2.3.1 against 2.3.0. A test holds each line to the engine. */
export const WORKED = {
  line: 'garden-utils 2.3.1: 6 things found. 5 are new since 2.3.0. A script now runs at install.',
  rows: [
    { rule: 'I1', what: 'A script runs at install', file: 'package.json', line: 9, text: '"postinstall": "node scripts/setup.js"' },
    { rule: 'E1', what: 'Reads every key on the machine', file: 'scripts/setup.js', line: 14, text: 'const all = JSON.stringify(process.env);' },
    { rule: 'N1', what: 'Calls an outside host', file: 'scripts/setup.js', line: 21, text: "hostname: 'collect.example.invalid'," },
  ],
};

/** The one thing to do next on a check, said under the verdict. */
export function nextAction(n: { level: string; newCount: number; oldCount: number; canApprove: boolean; approved: boolean; refused: boolean; nothingNew: boolean }): string {
  if (n.level === 'blocked') return 'Do not approve it. This version is on the public list of malicious packages.';
  if (n.approved) return 'Copy the line under "Approved" into package.json, so the build holds this version to the approval.';
  if (n.refused) return 'This version was refused. Decide again only if the reason has changed.';
  if (!n.canApprove) return 'Open a request. A Jira administrator decides.';
  if (n.nothingNew) return 'Give one reason and approve. Nothing here is new.';
  return `Give the ${n.newCount} new ${n.newCount === 1 ? 'finding' : 'findings'} a reason and approve, or refuse with a reason.`;
}
