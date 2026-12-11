import { buildTable, analyse, blame, blameSentence, cellSentence, verdictWords, one, cellKey, newSignals, updateBook, markWorkItem, dismiss, EVANS_2001,
  type CountTable, type Cell, type FieldSpec, type SignalBook } from '@cg/engine-fair-count';
import { sampleTickets, SAMPLE_APP } from '@cg/engine-fair-count/fixtures';

export { buildTable, analyse, blame, blameSentence, cellSentence, verdictWords, one, cellKey, newSignals, updateBook, markWorkItem, dismiss, EVANS_2001, SAMPLE_APP };
export type { CountTable, Cell, FieldSpec, SignalBook };

export interface Settings {
  /** the stricter rule: the lower end of the range must be above 1 */
  strict?: boolean;
  /** a ticket that names several releases counts once, in the earliest */
  earliest?: boolean;
  row: FieldSpec; col: FieldSpec; windowDays: number; floor: number; types?: string;
  source: 'sample' | 'jira'; started?: boolean; kind?: string; presentation?: boolean;
}
export interface Counted { table: CountTable; row: FieldSpec; col: FieldSpec; windowDays: number; countedAt: string; read: number; capped: boolean; unsorted: string[]; labels?: { rows?: Record<string, string[]>; cols?: Record<string, string[]> }; types?: string[]; history?: { countedAt: string; ratios: Record<string, number> }[] }
export interface Ledger { app: string; loadedAt: string; items: { kind: string; id: string }[] }
export interface AppState {
  settings: Settings; book: SignalBook; counted: Counted | null; ledger: Ledger | null; sample: { loadedAt: string } | null;
  project: { key: string; id: string } | null; canAdmin?: boolean; fairUse?: { used: number; cap: number; ok: boolean; message?: string };
}

export const DEFAULT_SETTINGS: Settings = { row: { kind: 'fixVersion' }, col: { kind: 'label', prefix: 'kind-' }, windowDays: 90, floor: 3, source: 'sample' };

export function fromServer(raw: any): AppState {
  return {
    settings: { ...DEFAULT_SETTINGS, ...(raw?.settings ?? {}) },
    book: raw?.book ?? {},
    counted: raw?.table ?? null,
    ledger: raw?.ledger ?? null,
    sample: raw?.sample ?? null,
    project: raw?.project ?? null,
    canAdmin: raw?.canAdmin !== false,
    fairUse: raw?.fairUse,
  };
}

export function tableOf(s: AppState): CountTable | null {
  if (s.settings.source === 'sample') return buildTable(sampleTickets());
  return s.counted?.table ?? null;
}

// The Presentation view: plain words instead of outside names. Numbers do not change.
let presentation = false;
export const setPresentation = (v: boolean) => { presentation = v; };
// Plain words for the Presentation view: no outside names, and no words about practice data. Applying it twice changes nothing.
/** A swapped word that begins a sentence keeps the capital. */
const swap = (text: string, [re, to]: [RegExp, string]): string => text.replace(re, (...m: unknown[]) => {
  const at = m[m.length - 2] as number;
  const all = m[m.length - 1] as string;
  return /(^|[.!?]["')\]]?\s+|\n\s*)$/.test(all.slice(0, at)) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
});
const PLAIN: [RegExp, string][] = [
  [/\ba Jira\b/g, 'a work tracker'], [/\bJira\b/g, 'the work tracker'], [/\bAtlassian\b/g, 'the platform'], [/\bForge\b/g, 'the platform'], [/\bRovo\b/g, 'the assistant'], [/\bGitHub\b/g, 'the code host'],
  [/\bsample label\b/g, 'starter label'], [/\bsample tickets\b/g, 'starter tickets'], [/\ba sample\b/g, 'a starter set'], [/\bSample\b/g, 'Starter data'], [/\bsample\b/g, 'starter data'], [/\bcg-starter data\b/g, 'starter'],
  [/\bmade up\b/g, 'example'], [/\bfake\b/g, 'example'],
  // the app's own sentences about its statistics, phrase by phrase: a lone "test" can be a real name, such as the
  // component "system tests", and a name is never changed
  [/\bcells are tested\b/g, 'cells are checked'], [/\bcells tested\b/g, 'cells checked'], [/\bcell tested\b/g, 'cell checked'], [/\bThe test\b/g, 'The check'], [/\bthe test\b/g, 'the check'], [/\bpublished test\b/g, 'published check'], [/\bStricter test\b/g, 'Stricter check'],
];
export const P = (t: string) => (presentation ? PLAIN.reduce(swap, t) : t);
/** The line while the starter tickets are written: the numbers the server gave, never more than the total. */
export const writingLine = (made: number, total: number) => P(`Writing the sample tickets into this project (${Math.min(made, total)} of ${total}).`);
export const isPresentation = () => presentation;

// ---------- this browser's own view: the kind on screen and the Presentation switch ----------
const VIEW = 'fc.view';
export const recallView = (): { presentation?: boolean; kind?: string; source?: 'sample' | 'jira' } => { try { return JSON.parse(localStorage.getItem(VIEW) ?? '{}'); } catch { return {}; } };
export const rememberView = (patch: { presentation?: boolean; kind?: string; source?: 'sample' | 'jira' }): void => { try { localStorage.setItem(VIEW, JSON.stringify({ ...recallView(), ...patch })); } catch { /* a browser that keeps nothing */ } };

/** A count a day old or older is made again by itself when someone opens the app. */
export const isOld = (countedAt: string | undefined, now = Date.now()): boolean => !countedAt || now - new Date(countedAt).getTime() > 86_400_000;

/** Why these settings cannot be counted, or null. */
export function settingsProblem(row: FieldSpec, col: FieldSpec): string | null {
  for (const f of [row, col]) {
    if (f.kind === 'custom' && !f.id) return 'Choose which custom field to count.';
    if (f.kind === 'label' && !f.prefix) return 'Say what the labels start with.';
  }
  const same = row.kind === col.kind && (row.prefix ?? '') === (col.prefix ?? '') && (row.id ?? '') === (col.id ?? '');
  return same ? 'The rows and the columns are the same field. Choose two.' : null;
}

/** What this cell's ratio was at the earlier counts, oldest first. */
export const earlierOf = (counted: Counted | null | undefined, cell: { row: string; col: string }): { on: string; ratio: number }[] =>
  (counted?.history ?? []).flatMap((h) => { const r = h.ratios[cellKey(cell.row, cell.col)]; return r === undefined ? [] : [{ on: h.countedAt.slice(0, 10), ratio: r }]; });

/** The rows and kinds that hold a cell above its fair share. */
export const overOnly = (rows: string[], cols: string[], cells: { row: string; col: string; state: string }[]) => {
  const over = cells.filter((c) => c.state === 'hot' || c.state === 'only_here');
  return { rows: rows.filter((r) => over.some((c) => c.row === r)), cols: cols.filter((c) => over.some((x) => x.col === c)) };
};

/** What to do next for one cell, from the counts of every cell: how big the kind is inside the release, what else is big
 * there, and whether other releases stand out for the same kind. */
export function nextStepLines(cell: Cell, cells: Cell[]): string[] {
  const size = cell.a + cell.c;
  const pct = (n: number, of: number) => `${Math.round((100 * n) / (of || 1))}%`;
  const second = cells.filter((c) => c.row === cell.row && c.col !== cell.col).sort((x, y) => y.a - x.a)[0];
  const first = `${cell.col} is ${pct(cell.a, size)} of the tickets in ${cell.row} (${cell.a} of ${size})${second && second.a > 0 ? `; the next biggest kind there is ${second.col}, ${second.a} tickets (${pct(second.a, size)})` : ''}.`;
  const others = cells.filter((c) => c.col === cell.col && c.row !== cell.row && (c.state === 'hot' || c.state === 'only_here')).map((c) => c.row);
  const second2 = others.length
    ? `${cell.col} also stands out in ${others.slice(0, 4).join(', ')}${others.length > 4 ? ` and ${others.length - 4} more` : ''}, so look for what these releases share.`
    : `${cell.col} stands out in no other release, so look for what changed in ${cell.row}.`;
  return [first, second2];
}
