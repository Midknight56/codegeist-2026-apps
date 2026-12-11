// Fair Count's Rovo actions and MCP tools. The agent never computes a number: every one comes from the count the code stored.
import { rulesFor, fieldWords, cellJql, type FieldSpec, analyse, buildTable, cellKey, cellSentence, checkKind, checkNote, newSignals, one, verdictWords, type Cell, type CountTable, type SignalBook } from '@cg/engine-fair-count';
import { sampleTickets } from '@cg/engine-fair-count/fixtures';
import { toolResult } from '@cg/kit';

export interface Counted { table: CountTable; countedAt: string; floor: number; strict?: boolean; kindPrefix: string | null; rowField: string; builtIn?: boolean; row?: FieldSpec; col?: FieldSpec; windowDays?: number; types?: string[]; labels?: { rows?: Record<string, string[]>; cols?: Record<string, string[]> }; unsorted?: string[] }

/** The count the actions answer from: the stored one, or, right after "Load the sample", the same one the screen shows from data inside the app. */
export function countedOf(saved: any, settings: { floor?: number; source?: string; strict?: boolean }): Counted | null {
  const floor = settings.floor ?? 3;
  const strict = settings.strict ? { strict: true } : {};
  // the same order as the screen: while it shows the built in data, so does the agent
  if (saved?.table && settings.source !== 'sample') return { windowDays: saved.windowDays, types: saved.types, labels: saved.labels, unsorted: saved.unsorted, table: saved.table, countedAt: saved.countedAt, floor, ...strict, kindPrefix: saved.col?.kind === 'label' ? saved.col.prefix ?? '' : null, rowField: saved.row?.kind ?? 'fixVersion', row: saved.row, col: saved.col };
  if (settings.source !== 'sample') return null;
  return { table: buildTable(sampleTickets()), countedAt: 'built from the data inside the app', floor, ...strict, kindPrefix: 'kind-', rowField: 'fixVersion', builtIn: true };
}
export interface Deps {
  canSee(projectKey: string): Promise<boolean>;
  /** the project the app was last opened in, or the starter it made */
  lastProject?(): Promise<string | null>;
  canEdit(projectKey: string): Promise<boolean>;
  componentsOf(issueKey: string): Promise<string[] | null>;
  addComponent(issueKey: string, name: string): Promise<void>;
  counted(projectKey: string): Promise<Counted | null>;
  book(projectKey: string): Promise<SignalBook>;
  addComment(issueKey: string, text: string): Promise<void>;
  labelsOf(issueKey: string): Promise<string[] | null>;
  addLabels(issueKey: string, labels: string[]): Promise<void>;
  /** the keys of the tickets of one release with one kind label */
  search(jql: string): Promise<string[]>;
  /** the summary of each of these work items, as the person */
  summaries(keys: string[]): Promise<{ key: string; summary: string }[]>;
}

const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const no = (why: string) => `Not saved. ${why.replace(/\.?$/, '.')}`;
const PROJECT = /^[A-Z][A-Z0-9_]{1,14}$/;
const slug = (kind: string) => kind.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** What a read answers when it had to take another project than the one asked: the same answer, saying which. */
function told(note: string | undefined, project: string, out: string): string {
  if (!note) return out;
  try {
    const o = JSON.parse(out) as Record<string, unknown>;
    return JSON.stringify({ ...o, project, note, ...(typeof o.line === 'string' ? { line: `${note} ${o.line}` } : {}) });
  } catch { return `${note} ${out}`; }
}

/** The project to answer from: the one asked when the person can see it, else the one Fair Count last opened (the agent guesses keys). */
async function pick(d: Deps, key: unknown): Promise<{ p: string; why?: string; last?: boolean } | null> {
  const asked = String(key ?? '').trim().slice(0, 20).toUpperCase();
  if (/^[A-Z][A-Z0-9_]{1,14}$/.test(asked) && (await d.canSee(asked))) return { p: asked };
  const last = (await d.lastProject?.()) ?? null;
  if (!last || !(await d.canSee(last))) return null;
  return { p: last, why: asked ? `There is no project "${asked}" that you can see.` : 'No project was named.', last: true };
}

type Ready = { p: string; c: Counted; cells: Cell[]; note?: string };
async function ready(d: Deps, key: unknown, write = false): Promise<Ready | string> {
  const found = await pick(d, key);
  if (!found) return `You cannot see a project with the key "${str(key, 20).toUpperCase()}".`;
  // a write never moves to another project: it says which one is known and stops
  if (write && found.last) return `${found.why} Fair Count last opened ${found.p}: say if you mean that one.`;
  const p = found.p;
  const note = found.last ? `${found.why} This is from ${p}, the project Fair Count last opened.` : undefined;
  const c = await d.counted(p);
  if (!c || !c.table.rows.length) return `Fair Count has not counted anything in ${p} yet. Open Fair Count there and count, or load the sample.`;
  return { p, c, cells: analyse(c.table, rulesFor(c)), note };
}
/** A read: ready, then the answer, with the note when the project was not the one asked. */
async function reading(d: Deps, key: unknown, body: (r: Ready) => string | Promise<string>): Promise<string> {
  const r = await ready(d, key);
  return typeof r === 'string' ? r : told(r.note, r.p, await body(r));
}
function findCell(r: Ready, release: unknown, kind: unknown): Cell | string {
  const row = r.c.table.rows.find((x) => x.toLowerCase() === str(release, 60).toLowerCase());
  const col = r.c.table.cols.find((x) => x.toLowerCase() === str(kind, 80).toLowerCase());
  const rows = fieldWords(rowOf(r.c));
  const cols = fieldWords(r.c.col ?? { kind: 'label', prefix: r.c.kindPrefix ?? 'kind-' });
  if (!row) return `There is no ${rows.one} "${str(release, 60)}" in the count. The ${rows.many}: ${r.c.table.rows.join(', ')}.`;
  if (!col) return `There is no ${cols.one} "${str(kind, 80)}" in the count. The ${cols.many}: ${r.c.table.cols.join(', ')}.`;
  return r.cells.find((x) => x.row === row && x.col === col)!;
}
const rowOf = (c: Counted): FieldSpec => c.row ?? { kind: (c.rowField as FieldSpec['kind']) ?? 'fixVersion' };
const over = (c: Cell) => c.state === 'hot' || c.state === 'only_here';
const two = (x: number | null) => (x === null || !Number.isFinite(x) ? null : Number(x.toFixed(2)));
const SOURCE = [{ label: 'Fair Count, the stored count' }];

// ---------- the agent's four actions ----------
export async function getShare(d: Deps, input: { projectKey?: unknown; release?: unknown; kind?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (r) => {
    const c = findCell(r, input.release, input.kind);
    if (typeof c === 'string') return c;
    // asked about one that is not over, the person usually wants the one that is: it goes in the same line, so it is not left out
    const instead = over(c) ? [] : r.cells.filter((x) => x.col === c.col && over(x));
    const also = instead.length ? ` Above its fair share instead: ${instead.map((x) => `${x.row} (${x.a} of ${x.rowTotal}, ${x.ratio === null ? 'seen only there' : `${one(x.ratio)} times its share`})`).join('; ')}.` : '';
    return toolResult({ line: cellSentence(c, { row: fieldWords(rowOf(r.c)).many, col: c.col }, r.c.floor) + also, words: verdictWords(c), overItsShare: over(c), ratio: two(c.ratio), range: c.range ? [two(c.range.low), two(c.range.high)] : null, countedAt: r.c.countedAt }, SOURCE);
  });
}

export async function writeSignalNote(d: Deps, input: { projectKey?: unknown; release?: unknown; kind?: unknown; text?: unknown }): Promise<string> {
  const r = await ready(d, input.projectKey, true);
  if (typeof r === 'string') return no(r);
  const c = findCell(r, input.release, input.kind);
  if (typeof c === 'string') return no(c);
  const text = str(input.text, 2000);
  const check = checkNote(c, text, r.c.table.rows.filter((x) => x !== c.row));
  if (!check.ok) return check.refusal;
  if (!(await d.canEdit(r.p))) return no(`You need the right to edit work items in ${r.p}`);
  const item = (await d.book(r.p))[cellKey(c.row, c.col)]?.workItem;
  if (!item) return no(`There is no work item for ${c.col} in ${c.row} yet. Open the work item for this cell in Fair Count first`);
  if (!item.startsWith(`${r.p}-`)) return no(`The work item of this cell (${item.slice(0, 30)}) is not in ${r.p}, so nothing is written`);
  await d.addComment(item, text);
  return `Saved. The note is a comment on ${item}.`;
}

export async function proposeKind(d: Deps, input: { projectKey?: unknown; issueKey?: unknown; kind?: unknown }): Promise<string> {
  const r = await ready(d, input.projectKey, true);
  if (typeof r === 'string') return no(r);
  // components can be written too: only a name the count knows, and only on a work item that has none
  if (r.c.col?.kind === 'component') {
    const name = r.c.table.cols.find((x) => x.toLowerCase() === str(input.kind, 80).toLowerCase());
    if (!name) return no(`"${str(input.kind, 80)}" is not a component in the count. The components: ${r.c.table.cols.join(', ')}.`);
    const item = str(input.issueKey, 30).toUpperCase();
    if (!item.startsWith(`${r.p}-`) || !/^[A-Z0-9_]+-\d+$/.test(item)) return no(`"${item.slice(0, 30)}" is not a work item of ${r.p}`);
    if (!(await d.canEdit(r.p))) return no(`You need the right to edit work items in ${r.p}`);
    const has = await d.componentsOf(item);
    if (!has) return no(`You cannot see a work item with the key "${item}"`);
    if (has.length) return no(`${item} already has the component ${has[0]}`);
    await d.addComponent(item, name);
    return `Saved. ${item} is now in ${name}. The next count includes it.`;
  }
  if (r.c.kindPrefix === null) return no('The kinds here come from a field that Fair Count does not write');
  const kind = str(input.kind, 80);
  const refused = checkKind(kind, r.c.table.cols);
  if (refused) return no(refused);
  const key = str(input.issueKey, 30).toUpperCase();
  if (!key.startsWith(`${r.p}-`) || !/^[A-Z0-9_]+-\d+$/.test(key)) return no(`"${key.slice(0, 30)}" is not a work item of ${r.p}`);
  if (!(await d.canEdit(r.p))) return no(`You need the right to edit work items in ${r.p}`);
  const have = await d.labelsOf(key);
  if (!have) return no(`You cannot see a work item with the key "${key}"`);
  // with no prefix, a kind label is a label that is one of the kinds
  const kinds = r.c.table.cols.map(slug);
  const has = have.find((l) => (r.c.kindPrefix ? l.startsWith(r.c.kindPrefix) : kinds.includes(l)));
  if (has) return no(`${key} already has the kind label ${has}`);
  await d.addLabels(key, [`${r.c.kindPrefix}${slug(kind)}`]);
  return `Saved. ${key} is now ${kind.toLowerCase()}. The next count includes it.`;
}

const signalRows = (list: Cell[]) => list.map((c) => ({ release: c.row, kind: c.col, tickets: c.a, of: c.rowTotal, ratio: two(c.ratio), words: verdictWords(c) }));
export async function listNewSignals(d: Deps, input: { projectKey?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (r) => {
    return toolResult({ signals: signalRows(newSignals(await d.book(r.p), r.cells)), countedAt: r.c.countedAt }, SOURCE);
  });
}

// ---------- the four MCP tools ----------
export async function signals(d: Deps, input: { projectKey?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (r) => {
    return toolResult({ signals: signalRows(r.cells.filter(over)), countedAt: r.c.countedAt }, SOURCE);
  });
}
export async function shareTable(d: Deps, input: { projectKey?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (r) => {
    return toolResult({ releases: r.c.table.rows, kinds: r.c.table.cols, cells: r.cells.slice(0, 400).map((c) => ({ release: c.row, kind: c.col, tickets: c.a, of: c.rowTotal, ratio: one(c.ratio) || null, overItsShare: over(c) })), countedAt: r.c.countedAt }, SOURCE);
  });
}
export async function isItOverItsShare(d: Deps, input: { projectKey?: unknown; release?: unknown; kind?: unknown }): Promise<string> {
  return getShare(d, input);
}
export async function ticketsBehind(d: Deps, input: { projectKey?: unknown; release?: unknown; kind?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (r) => {
    const c = findCell(r, input.release, input.kind);
    if (typeof c === 'string') return c;
    if (r.c.builtIn) return 'The sample is shown from data inside the app, so there are no tickets to list. Write the sample tickets into the project in Fair Count to see them.';
    const tickets = await d.search(cellJql(r.p, r.c.row ?? { kind: 'fixVersion' }, c.row, r.c.col ?? { kind: 'label', prefix: r.c.kindPrefix ?? '' }, c.col, { types: r.c.types, windowDays: r.c.windowDays, rowLabels: r.c.labels?.rows?.[c.row], colLabels: r.c.labels?.cols?.[c.col] }));
    return toolResult({ release: c.row, kind: c.col, count: c.a, tickets: tickets.slice(0, 50) }, SOURCE);
  });
}

/** The work items that have a release and no kind, for the sorting skill. Their keys go only to a person who may edit. */
export async function listUnsorted(d: Deps, input: { projectKey?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (r) => {
    if (!(await d.canEdit(r.p))) return no(`You need the right to edit work items in ${r.p}`);
    return toolResult({ unsorted: await d.summaries((r.c.unsorted ?? []).slice(0, 50)), kinds: r.c.table.cols }, SOURCE);
  });
}
