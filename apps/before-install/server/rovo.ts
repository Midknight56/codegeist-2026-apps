// Before Install's Rovo actions and MCP tools. Package text is not trusted: the agent gets findings as data (lines cut at 200
// characters), never a whole file, and no action changes a verdict. A refusal is a plain sentence.
import { RULE_INFO, explainChecks, isApproved, isExample, validName, validVersion, type Approval, type Check, type Finding } from '@cg/engine-before-install';
import { toolResult } from '@cg/kit';

export interface Deps {
  runCheck(name: string, version: string): Promise<Check>;
  /** the same check, against a version the person named instead of the one before */
  compare(name: string, from: string, to: string): Promise<Check>;
  storedCheck(name: string, version: string): Promise<Check | null>;
  saveExplanation(name: string, version: string, findingId: string, text: string): Promise<void>;
  approvals(): Promise<Approval[]>;
  /** the project that holds requests, or null when none is chosen */
  projectKey(): Promise<string | null>;
  existingRequest(name: string, version: string): Promise<string | null>;
  openRequest(projectKey: string, name: string, version: string, reason: string): Promise<string>;
  sampleLoaded(): Promise<boolean>;
  /** the published integrity string of a version on the public registry, or null when it could not be asked */
  integrityOf(name: string, version: string): Promise<string | null>;
  /** counts one check for the person; false when the day's number is used up */
  withinDailyCap(): Promise<boolean>;
}

// The built in example is answered only from the app's own files. Its name is free on the public registry, so it is never asked
// there: a stranger could publish under it.
const BUILT_IN = (name: string) => `${name} is a built in example of Before Install, not a package on the registry.`;
const LOAD_FIRST = (name: string) => `${name} is a built in example. Load the starter data in Before Install first.`;
const notLoaded = async (d: Deps, name: string) => isExample(name) && !(await d.sampleLoaded());
const about = (name: string) => (isExample(name) ? { about: BUILT_IN(name) } : {});

const str = (v: unknown, max = 220) => String(v ?? '').trim().slice(0, max);
const no = (why: string, word = 'Not saved') => `${word}. ${why.replace(/\.?$/, '.')}`;
const bad = (name: string, version: string) => (!validName(name) ? `"${name.slice(0, 60)}" is not a package name` : !validVersion(version) ? `"${version.slice(0, 30)}" is not a version like 2.3.1` : null);
// a finding about the registry record or the public list has no line: none is given, so none is repeated as "line 0"
export const data = (f: Finding) => ({ id: f.id, rule: f.rule, found: RULE_INFO[f.rule].title, file: f.file.replace(/^\((.*)\)$/, '$1'), ...(f.line ? { line: f.line } : {}), text: f.text, new: f.isNew, runsAtInstall: f.atInstall });
const SOURCE = [{ label: 'Before Install, rules read as text; nothing in a package is run' }];

export async function checkVersion(d: Deps, input: { ecosystem?: unknown; name?: unknown; version?: unknown }): Promise<string> {
  const ecosystem = str(input.ecosystem, 12).toLowerCase() || 'npm';
  const name = str(input.name);
  const version = str(input.version, 60);
  if (ecosystem !== 'npm') return no(`Only npm packages are read for now, not "${ecosystem}"`, 'Not checked');
  const why = bad(name, version);
  if (why) return no(why, 'Not checked');
  if (await notLoaded(d, name)) return LOAD_FIRST(name);
  if (!(await d.withinDailyCap())) return no('You reached the number of checks for today', 'Not checked');
  const c = await d.runCheck(name, version);
  const approved = isApproved(await d.approvals(), name, version, c.fingerprint).approved;
  return toolResult({ ...about(name), line: c.line, verdict: c.verdict.words, approved, findings: c.findings.filter((f) => f.severity === 'finding').slice(0, 40).map(data), notes: c.notes.slice(0, 5) }, SOURCE);
}

export async function explainFinding(d: Deps, input: { name?: unknown; version?: unknown; findingId?: unknown; text?: unknown }): Promise<string> {
  const name = str(input.name);
  const version = str(input.version, 60);
  const why = bad(name, version);
  if (why) return no(why);
  const c = await d.storedCheck(name, version);
  if (!c) return no(`${name} ${version} has not been checked yet`);
  const id = str(input.findingId, 600);
  const f = c.findings.find((x) => x.id === id);
  if (!f) return no(`There is no finding "${id.slice(0, 80)}" in ${name} ${version}`);
  const text = str(input.text, 1200);
  if (!text) return no('The explanation is empty');
  const reasons = explainChecks(f, text);
  if (reasons.length) return no(reasons.join('. '));
  await d.saveExplanation(name, version, id, text);
  return `Saved. The explanation is shown with finding ${f.rule} of ${name} ${version}. It changes no verdict.`;
}

export async function isApprovedTool(d: Deps, input: { name?: unknown; version?: unknown }): Promise<string> {
  const name = str(input.name);
  const version = str(input.version, 60);
  const why = bad(name, version);
  if (why) return `${why}.`;
  if (await notLoaded(d, name)) return LOAD_FIRST(name);
  // the bytes published now are compared with the approved ones
  const list = await d.approvals();
  const published = isExample(name) ? undefined : await d.integrityOf(name, version);
  let r = isApproved(list, name, version, published ?? undefined);
  // an approval of bytes that cannot be compared is not an answer to "may I install this now"
  if (published === null && r.approved) r = { ...r, approved: false, why: `${name} ${version} has an approval, but the registry did not answer, so the published bytes could not be compared with the approved ones. Ask again before you install it.` };
  return toolResult({ ...about(name), approved: r.approved, why: r.why, workItem: r.approval?.workItem ?? (await d.existingRequest(name, version)), fingerprint: r.approval?.fingerprint ?? null }, SOURCE);
}

export async function requestApproval(d: Deps, input: { name?: unknown; version?: unknown; reason?: unknown }): Promise<string> {
  const name = str(input.name);
  const version = str(input.version, 60);
  const reason = str(input.reason, 600);
  const why = bad(name, version);
  if (why) return no(why);
  if (!reason) return no('Say why the package is needed');
  if (await notLoaded(d, name)) return no(LOAD_FIRST(name));
  if (isApproved(await d.approvals(), name, version).approved) return no(`${name} ${version} is already approved`);
  const open = await d.existingRequest(name, version);
  if (open) return no(`There is already a request for ${name} ${version}: ${open}`);
  const projectKey = await d.projectKey();
  if (!projectKey) return no('No project for requests is chosen. Choose it in the settings of Before Install');
  const key = await d.openRequest(projectKey, name, version, reason);
  return `Saved. The request for ${name} ${version} is ${key}. Do not install it until it is approved.`;
}

export async function diffVersions(d: Deps, input: { name?: unknown; from?: unknown; to?: unknown }): Promise<string> {
  const name = str(input.name);
  const to = str(input.to, 60);
  const from = str(input.from, 60);
  const why = bad(name, to) ?? (from ? bad(name, from) : null);
  if (why) return `${why}.`;
  if (await notLoaded(d, name)) return LOAD_FIRST(name);
  if (!(await d.withinDailyCap())) return no('You reached the number of checks for today', 'Not checked');
  // with no "from", a version is compared with the one released before it
  const c = from ? await d.compare(name, from, to) : await d.runCheck(name, to);
  const counted = c.findings.filter((f) => f.severity === 'finding');
  return toolResult({
    ...about(name), from: c.previousVersion ?? null, to,
    line: c.line, newFindings: counted.filter((f) => f.isNew).slice(0, 40).map(data), wasThereBefore: counted.filter((f) => !f.isNew).slice(0, 40).map(data),
  }, SOURCE);
}
