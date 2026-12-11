// "Add sample tickets": the public week of tickets the app opens with, added to an EMPTY project the person made in
// Jira, each with its real components as labels, and two saved filters: one label, and every other label. The app asks
// for no project or component scope. Everything it makes goes in the ledger and carries the mark; "Remove the sample"
// deletes what is in the ledger and still carries the mark, and nothing else. The project stays.
import { summarizeRemoval, type SampleLedger } from '@cg/kit';
import { HADOOP_WEEK } from '@cg/engine-between-queues/fixtures';

export type Path =
  | { kind: 'myself' } | { kind: 'projectGet'; key: string } | { kind: 'createmeta'; key: string } | { kind: 'bulk' }
  | { kind: 'issueOne'; id: string } | { kind: 'filter' } | { kind: 'filterOne'; id: string } | { kind: 'search' };
export interface Jira { call(method: string, path: Path, body?: unknown): Promise<{ status: number; json: any }> }
export interface Store { get(k: string): Promise<unknown>; set(k: string, v: unknown): Promise<unknown>; delete(k: string): Promise<unknown> }

export interface Ledger extends SampleLedger {
  projectKey: string;
  projectId: string;
  filters: { id: string; role: 'first' | 'second'; name: string; jql: string }[];
  loadedAt: string;
}
export const MARK = 'Made by the Between Queues sample.';
/** Version 6 added its label name in brackets after this. Both marks start with this. */
const MARK_STEM = 'Made by the Between Queues sample';
/** Each sample ticket's summary starts with this; a ticket someone renamed is not removed. */
export const TITLE = 'Public ticket ';
export const WEEK = HADOOP_WEEK;
/** The two rules of the sample: one label, and every other label. A ticket with no label is in neither. */
export const SAMPLE_RULES = { first: 'labels = common', second: 'labels != common' };
const LKEY = (ns: string) => `${ns}bq:sample`;

export const ledgerOf = async (store: Store, ns: string) => ((await store.get(LKEY(ns))) ?? null) as Ledger | null;

const ok = (a: { status: number; json: any }, what: string) => {
  if (a.status >= 300) {
    const msg = a.json?.errorMessages?.join(' ') || (a.json?.errors && Object.values(a.json.errors).join(' ')) || `status ${a.status}`;
    throw new Error(`${what} failed: ${msg}`);
  }
  return a.json;
};
/** The ids of the tickets in a project, read as the person (at most 100: more than the sample ever holds). */
async function idsIn(j: Jira, key: string): Promise<string[]> {
  const r = ok(await j.call('POST', { kind: 'search' }, { jql: `project = ${key}`, maxResults: 100, fields: ['key'] }), 'Reading the project');
  return (r?.issues ?? []).map((i: any) => String(i.id));
}

export async function create(j: Jira, ns: string, store: Store, projectKey: string) {
  const key = String(projectKey ?? '').toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 20);
  if (!key) throw new Error('Choose the empty project to add the sample tickets to.');
  let ledger = (await store.get(LKEY(ns))) as Ledger | undefined;
  if (ledger && ledger.projectKey !== key) throw new Error(`The sample is already in project ${ledger.projectKey}. Remove it in Settings first.`);
  const p = await j.call('GET', { kind: 'projectGet', key });
  if (p.status !== 200) throw new Error(`Project ${key} was not found, or you may not see it.`);
  const projectId = String(p.json?.id);
  // only an empty project, or one holding nothing but this sample's own tickets: never a team's real project
  const there = await idsIn(j, key);
  const ours = new Set((ledger?.items ?? []).filter((i) => i.kind === 'issue').map((i) => i.id));
  if (there.some((id) => !ours.has(id))) throw new Error(`Project ${key} is not empty. Make an empty project in Jira (Spaces, Create space; Projects, Create project on some sites), then choose it here.`);
  if (!ledger) {
    ledger = { app: 'between-queues', projectKey: key, projectId, items: [], filters: [], loadedAt: new Date().toISOString() };
    await store.set(LKEY(ns), ledger);
  }
  const types = ok(await j.call('GET', { kind: 'createmeta', key }), 'Reading the work item types');
  const typeList: any[] = types?.issueTypes ?? types?.values ?? [];
  const kind = typeList.find((t) => /^task$/i.test(t.name)) ?? typeList.find((t) => /^story$/i.test(t.name)) ?? typeList.find((t) => !t.subtask);
  if (!kind) throw new Error(`Project ${key} has no work item type you may create.`);

  const made = ledger.items.filter((i) => i.kind === 'issue');
  if (made.length < WEEK.tickets.length) {
    const rest = WEEK.tickets.slice(made.length);
    // a label holds no space; Jira's labels field takes each component name as it is
    const issueUpdates = rest.map((t) => ({ fields: { project: { key }, issuetype: { id: String(kind.id) }, summary: `${TITLE}${t.key}`, labels: t.components.map((c) => c.replace(/\s+/g, '-')) } }));
    const bulk = await j.call('POST', { kind: 'bulk' }, { issueUpdates });
    (bulk.json?.issues ?? []).forEach((m: any) => ledger!.items.push({ kind: 'issue', id: String(m.id) }));
    await store.set(LKEY(ns), ledger);
    const errors = bulk.json?.errors ?? [];
    if (errors.length) throw new Error(`${errors.length} of ${rest.length} tickets were refused: ${JSON.stringify(errors[0]?.elementErrors?.errors ?? errors[0]).slice(0, 200)}`);
  }
  const plan = [
    ['first', SAMPLE_RULES.first, `${key} common`],
    ['second', SAMPLE_RULES.second, `${key} every other label`],
  ] as const;
  for (const [role, rule, name] of plan) {
    if (ledger.filters.some((f) => f.role === role)) continue;
    const jql = `project = ${key} AND ${rule}`;
    const f = ok(await j.call('POST', { kind: 'filter' }, { name, jql, description: MARK }), `Saving the ${role} filter`);
    ledger.filters.push({ id: String(f.id), role, name, jql });
    ledger.items.push({ kind: 'other', id: `filter:${f.id}` });
    await store.set(LKEY(ns), ledger);
  }
  return { projectKey: key, made: true, filters: ledger.filters };
}

/** Deletes the sample's tickets and filters from its ledger, each only if it still carries the mark. The project stays. */
export async function remove(j: Jira, ns: string, store: Store): Promise<{ line: string; gone: boolean; canRelease: boolean }> {
  const ledger = (await store.get(LKEY(ns))) as Ledger | undefined;
  if (!ledger) throw new Error('No sample was made on this site.');
  const removed: string[] = [];
  const failed: string[] = [];
  const refused: string[] = [];
  for (const f of ledger.filters) {
    const g = await j.call('GET', { kind: 'filterOne', id: f.id });
    if (g.status === 404) { removed.push(`filter:${f.id}`); continue; }
    if (!String(g.json?.description ?? '').includes(MARK_STEM)) { failed.push(`filter:${f.id}`); continue; }
    const d = await j.call('DELETE', { kind: 'filterOne', id: f.id });
    (d.status < 300 || d.status === 404 ? removed : failed).push(`filter:${f.id}`);
  }
  for (const i of ledger.items.filter((x) => x.kind === 'issue')) {
    const g = await j.call('GET', { kind: 'issueOne', id: i.id });
    if (g.status === 404) { removed.push(i.id); continue; }
    if (!String(g.json?.fields?.summary ?? '').startsWith(TITLE) || g.json?.fields?.project?.key !== ledger.projectKey) { failed.push(i.id); continue; }
    const d = await j.call('DELETE', { kind: 'issueOne', id: i.id });
    if (d.status === 401 || d.status === 403) { refused.push(i.id); continue; }
    (d.status < 300 || d.status === 404 ? removed : failed).push(i.id);
  }
  const gone = !failed.length && !refused.length;
  if (gone) await store.delete(LKEY(ns));
  const line = summarizeRemoval(ledger, removed, [...failed, ...refused]);
  if (!refused.length) return { line, gone, canRelease: false };
  // Jira gives "Delete work items" to project administrators by default, often not to the person who made the project
  const key = ledger.projectKey;
  return { gone, canRelease: true, line: `${line} Jira does not let you delete work items in project ${key}. To finish, move the project to the trash in Jira: Spaces (Projects on some sites), the ... menu beside ${key}, Move to trash. Then press this button again.` };
}

/**
 * When Jira will not let the person delete the sample's tickets, and they cannot trash the project either, the sample
 * list would block every new sample. Letting go forgets the list and nothing else: no delete, no write, no role change.
 * It names each ticket that stays and a search that finds them, so nothing is hidden.
 */
export async function release(j: Jira, ns: string, store: Store): Promise<string> {
  const ledger = (await store.get(LKEY(ns))) as Ledger | undefined;
  if (!ledger) throw new Error('No sample was made on this site.');
  const key = ledger.projectKey;
  const keys: string[] = [];
  for (const i of ledger.items.filter((x) => x.kind === 'issue')) {
    const g = await j.call('GET', { kind: 'issueOne', id: i.id });
    if (g.status === 200 && g.json?.fields?.project?.key === key) keys.push(String(g.json.key));
  }
  const filters: string[] = [];
  for (const f of ledger.filters) {
    const g = await j.call('GET', { kind: 'filterOne', id: f.id });
    if (g.status === 200) filters.push(`"${String(g.json?.name ?? f.name)}"`);
  }
  await store.delete(LKEY(ns));
  const head = `The app no longer tracks the sample in project ${key}.`;
  const kept = keys.length ? ` Its ${keys.length} tickets stay in Jira: ${keys.join(', ')}. Find them with: project = ${key} AND summary ~ "Public ticket".` : ' None of its tickets is left.';
  const filterLine = filters.length ? ` Its saved filters stay too: ${filters.join(', ')}.` : '';
  return `${head}${kept}${filterLine} A new sample can go into another empty project.`;
}
