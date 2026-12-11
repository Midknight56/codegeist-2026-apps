import { judge, EVANS_2001, type Cell, type Rules } from './stats';

/** A ticket as the engine sees it: the values of the row field (more than one is allowed) and of the column field. */
export interface Ticket {
  key: string;
  rows: string[];
  cols: string[];
}

export interface CountTable {
  rows: string[];
  cols: string[];
  /** counts[row][col] */
  counts: Record<string, Record<string, number>>;
  /** tickets used, and tickets left out with the reason */
  used: number;
  leftOut: { noRow: number; noCol: number };
}

/** A ticket with two releases counts once in each. A ticket with no row value or no column value is left out and counted. */
/** With `earliestRow`, a ticket that names several releases is counted once, in the earliest by release order. */
export function buildTable(tickets: Ticket[], opts: { earliestRow?: boolean } = {}): CountTable {
  // no prototype: a field value such as "toString" or "constructor" is only a value
  const counts: Record<string, Record<string, number>> = Object.create(null);
  let used = 0;
  let noRow = 0;
  let noCol = 0;
  for (const t of tickets) {
    let rows = [...new Set(t.rows.filter((x) => x !== ''))];
    if (opts.earliestRow && rows.length > 1) rows = [rows.sort(naturalCompare)[0]];
    const cols = [...new Set(t.cols.filter((x) => x !== ''))];
    if (!rows.length) { noRow++; continue; }
    if (!cols.length) { noCol++; continue; }
    used++;
    for (const r of rows) for (const c of cols) {
      counts[r] ??= Object.create(null);
      counts[r][c] = (counts[r][c] ?? 0) + 1;
    }
  }
  const rowSet = Object.keys(counts);
  const colSet = [...new Set(rowSet.flatMap((r) => Object.keys(counts[r])))];
  return { rows: rowSet.sort(naturalCompare), cols: colSet.sort(naturalCompare), counts, used, leftOut: { noRow, noCol } };
}

export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}

/** The four counts for one cell, over the whole table. */
export function fourCounts(t: CountTable, row: string, col: string) {
  let a = 0, b = 0, c = 0, d = 0;
  for (const r of t.rows) for (const k of t.cols) {
    const n = t.counts[r]?.[k] ?? 0;
    if (r === row && k === col) a += n;
    else if (r === row) c += n;
    else if (k === col) b += n;
    else d += n;
  }
  return { a, b, c, d };
}

export function analyse(t: CountTable, rules: Rules = EVANS_2001): Cell[] {
  const out: Cell[] = [];
  for (const row of t.rows) for (const col of t.cols) {
    const k = fourCounts(t, row, col);
    out.push({ row, col, ...k, ...judge(k, rules), rowTotal: k.a + k.c, otherTotal: k.b + k.d });
  }
  return out;
}

export const cellKey = (row: string, col: string) => `${row}␟${col}`;
