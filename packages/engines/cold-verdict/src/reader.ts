import { sniffCsv } from '@cg/kit';
import type { Mapping, Reading, Unit } from './types';

export interface ReadOptions {
  /** for slash dates that could be read two ways */
  dayFirst?: boolean;
  unit?: Unit;
  /** said by a person: a row with a time and an empty temperature is left out, not a reason to stop */
  leaveBlanksOut?: boolean;
  mapping?: Partial<Mapping>;
  /** a saved layout of a logger model */
  layout?: Layout;
}

export interface Layout { delimiter: ',' | ';' | '\t'; headerRow: number; mapping: Mapping; unit: Unit; /** said by a person for dates that read two ways */ dayFirst?: boolean; /** said by a person: empty temperature rows are left out */ leaveBlanksOut?: boolean }

export type FailCode =
  | 'date-order' | 'no-table' | 'no-temperature' | 'no-date' | 'unit' | 'mixed-dates' | 'not-rising' | 'range' | 'empty' | 'too-big'
  | 'duplicate-times' | 'bad-readings';

export type ReadResult =
  | {
      ok: true;
      readings: Reading[];
      unit: Unit;
      mapping: Mapping;
      delimiter: ',' | ';' | '\t';
      headerRow: number;
      columns: string[];
      notes: string[];
      skipped: number;
      /** a person chose to leave empty temperature rows out of this file */
      leftBlanksOut?: boolean;
      dayFirst?: boolean;
    }
  | { ok: false; code: FailCode; reason: string; needs?: 'unit' | 'mapping'; found: string; guess?: Partial<Mapping>; /** every unreadable row is a time with an empty temperature */ blankRows?: number };

const MAX_LINES = 1_000_000;
const fail = (code: FailCode, reason: string, found: string, extra: Partial<Extract<ReadResult, { ok: false }>> = {}): ReadResult =>
  ({ ok: false, code, reason: `Cannot judge: ${reason}`, found, ...extra });

type Delim = ',' | ';' | '\t';
const DELIMS: Delim[] = [',', ';', '\t'];

function splitRow(line: string, d: string): string[] {
  if (!line.includes('"')) return line.split(d).map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"' && cur.length === 0) q = true;
    else if (ch === d) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const RE_ISO = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/;
const RE_DOT = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/;
const RE_SLASH = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/;
/** 02-Mar-2026, 2 March 26: the month is an English word, so nothing is left to guess. */
const RE_NAMED = /^(\d{1,2})[- ]([A-Za-z]{3,9})[- ](\d{4}|\d{2})$/;
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthOf = (word: string): number => MONTH_NAMES.findIndex((m) => m.startsWith(word.toLowerCase())) + 1;
const fullYear = (y: string): number => (y.length === 2 ? 2000 + Number(y) : Number(y));
const RE_TIME = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([AaPp][Mm])?$/;
const RE_DT = /^(.+?)[T ]+(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*[AaPp][Mm])?)\s*(Z|[+-]\d{2}:?\d{2})?$/;

type DateForm = 'iso' | 'dot' | 'slash' | 'named';
function dateForm(s: string): DateForm | null {
  if (RE_ISO.test(s)) return 'iso';
  if (RE_DOT.test(s)) return 'dot';
  if (RE_SLASH.test(s)) return 'slash';
  const named = RE_NAMED.exec(s);
  if (named && monthOf(named[2])) return 'named';
  return null;
}
const isTime = (s: string) => RE_TIME.test(s);

/** [date, time, offset in minutes east of UTC] */
function splitDateTime(s: string): [string, string, number] | null {
  const m = RE_DT.exec(s);
  if (!m || !dateForm(m[1])) return null;
  let off = 0;
  const z = m[3];
  if (z && z !== 'Z') {
    const sign = z[0] === '-' ? -1 : 1;
    const digits = z.slice(1).replace(':', '');
    off = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2)));
  }
  return [m[1], m[2], off];
}

/** A number written with a decimal point or a decimal comma, with or without its unit after it. */
function parseTemp(s: string): number {
  const m = /^(-?\d+(?:[.,]\d+)?)\s*(?:°|º|deg)?\s*[cCfF]?$/.exec(s.trim());
  return m ? Number(m[1].replace(',', '.')) : NaN;
}
function num(s: string): number {
  if (s === '') return NaN;
  return Number(s.includes(',') && !s.includes('.') ? s.replace(',', '.') : s);
}

/**
 * The unit from an explicit mark in the header: a degree sign, "deg", the word, or a letter in brackets or at the end.
 * A letter anywhere else ("Probe F", "Channel C") is not a unit. Both units in one header: no answer.
 */
function unitOfHeader(h: string): Unit | null {
  const s = h.toLowerCase();
  const c = /(?:°|º|\bdeg\s*)\s*c\b|degc|celsius|[(\[]\s*c\s*[)\]]|(?:^|\s)c\s*$/.test(s);
  const f = /(?:°|º|\bdeg\s*)\s*f\b|degf|fahrenheit|[(\[]\s*f\s*[)\]]|(?:^|\s)f\s*$/.test(s);
  if (c && f) return null;
  return c ? 'C' : f ? 'F' : null;
}

const isDateish = (s: string) => dateForm(s) !== null || splitDateTime(s) !== null;
const isNumeric = (s: string) => (!Number.isNaN(parseTemp(s)) || !Number.isNaN(num(s))) && !isDateish(s) && !isTime(s);

export interface TablePeek { delimiter: Delim; headerRow: number; columns: string[] }

/**
 * Finds the table of readings among a summary block and footers. A block of rows counts when its rows hold a date or
 * time and a number. Of the blocks, the one with the most such rows wins, so a long block of key and value lines does
 * not hide the table, and a semicolon file with decimal commas is not read as a comma file.
 */
export function peekTable(text: string): TablePeek {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/, 400);
  let best: { score: [number, number, number]; peek: TablePeek } | null = null;
  for (const d of DELIMS) {
    let start = -1, width = 0, len = 0, valid = 0;
    const flush = () => {
      if (start !== -1 && width >= 2) {
        const score: [number, number, number] = [valid, len, width];
        if (!best || score[0] > best.score[0] || (score[0] === best.score[0] && (score[1] > best.score[1] || (score[1] === best.score[1] && score[2] > best.score[2])))) {
          best = { score, peek: { delimiter: d, headerRow: start, columns: splitRow(lines[start], d) } };
        }
      }
      start = -1; width = 0; len = 0; valid = 0;
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim().length === 0) { flush(); continue; }
      const cells = splitRow(line, d);
      if (cells.length < 2) { flush(); continue; }
      if (start !== -1 && cells.length === width) {
        len++;
      } else { flush(); start = i; width = cells.length; len = 1; valid = 0; }
      if (len <= 80 && cells.some(isDateish) && cells.some((c, k) => isNumeric(c) && !isDateish(cells[k]))) valid++;
    }
    flush();
  }
  if (best && (best as { score: number[] }).score[0] > 0) return (best as { peek: TablePeek }).peek;
  const k = sniffCsv(text);
  return { delimiter: k.delimiter, headerRow: k.headerRow, columns: k.columns };
}

/** Reads a logger file: skips a summary block, tries comma, semicolon and tab, guesses the columns. */
export function readLogger(text: string, opts: ReadOptions = {}): ReadResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  if (lines.length > MAX_LINES) return fail('too-big', `the file has more than ${MAX_LINES.toLocaleString('en-US')} lines.`, 'too big');

  const sniff: TablePeek = opts.layout
    ? { delimiter: opts.layout.delimiter, headerRow: opts.layout.headerRow, columns: splitRow(lines[opts.layout.headerRow] ?? '', opts.layout.delimiter) }
    : peekTable(text);
  const { delimiter, headerRow } = sniff;
  if (sniff.columns.length < 2) return fail('no-table', 'no table of readings found.', 'no table');

  const head = splitRow(lines[headerRow] ?? '', delimiter);
  const hasHeader = head.some((c) => /[a-z]/i.test(c) && !isDateish(c) && !isTime(c));
  const dataStart = hasHeader ? headerRow + 1 : headerRow;
  const columns = hasHeader ? head : head.map((_, i) => `Column ${i + 1}`);

  const rows: string[][] = [];
  for (let i = dataStart; i < lines.length; i++) {
    const l = lines[i];
    if (l.length === 0 || l.trim().length === 0) continue;
    const cells = splitRow(l, delimiter);
    if (cells.length < 2) continue;
    rows.push(cells);
  }
  if (rows.length === 0) return fail('empty', 'fewer than 2 readings found.', '0 rows');

  // ---- columns ----
  // only rows as wide as the table are used to guess the columns, so a footer line does not count against a column
  const sample = rows.filter((r) => r.length === columns.length).slice(0, 50);
  if (sample.length === 0) return fail('no-table', 'no table of readings found.', 'no rows as wide as the header');
  const frac = (idx: number, test: (s: string) => boolean) => sample.filter((r) => r[idx] !== undefined && test(r[idx])).length / sample.length;
  const mapping = { ...(opts.layout?.mapping ?? {}), ...(opts.mapping ?? {}) } as Partial<Mapping>;
  const colCount = columns.length;
  if (mapping.temperature === undefined) {
    const numeric: number[] = [];
    for (let c = 0; c < colCount; c++) if (frac(c, isNumeric) >= 0.8) numeric.push(c);
    const named = (c: string) => /temp|celsius|fahrenheit|deg|°/i.test(c);
    // a column named for temperature counts when half of it is numbers, so one bad cell is reported, not hidden
    const byNameAt = columns.findIndex((c, k) => named(c) && frac(k, isNumeric) >= 0.5 && !isDateish(sample[0][k] ?? ''));
    const byName = numeric.find((c) => named(columns[c])) ?? (byNameAt >= 0 ? byNameAt : undefined);
    const isIndex = (c: number) => sample.every((r, i) => Number(r[c]) === Number(sample[0][c]) + i && Number.isInteger(Number(r[c])));
    const byShape = numeric.find((c) => !isIndex(c) && !/humid|rh|battery|index|no\.?$/i.test(columns[c]));
    const pick = byName !== undefined && byName >= 0 ? byName : byShape;
    if (pick === undefined) return fail('no-temperature', 'no temperature column found.', columns.join(', '), { needs: 'mapping' });
    mapping.temperature = pick;
  }
  if (mapping.date === undefined && mapping.time === undefined) {
    let dt = -1, d = -1, t = -1;
    for (let c = 0; c < colCount; c++) {
      if (c === mapping.temperature) continue;
      if (dt < 0 && frac(c, (s) => splitDateTime(s) !== null) >= 0.8) dt = c;
      else if (d < 0 && frac(c, (s) => dateForm(s) !== null) >= 0.8) d = c;
      else if (t < 0 && frac(c, isTime) >= 0.8) t = c;
    }
    if (dt >= 0) { mapping.date = dt; mapping.time = null; }
    else if (d >= 0) { mapping.date = d; mapping.time = t >= 0 ? t : null; }
    else return fail('no-date', 'no date column found.', columns.join(', '), { needs: 'mapping', guess: { temperature: mapping.temperature } });
  }
  const map: Mapping = { date: mapping.date ?? null, time: mapping.time ?? null, temperature: mapping.temperature };

  // ---- unit ----
  let unit: Unit | null = opts.unit ?? opts.layout?.unit ?? unitOfHeader(columns[map.temperature] ?? '');
  if (!unit) {
    const summary = lines.slice(0, headerRow).join(' ').toLowerCase();
    if (/fahrenheit/.test(summary) && !/celsius/.test(summary)) unit = 'F';
    else if (/celsius/.test(summary) && !/fahrenheit/.test(summary)) unit = 'C';
  }
  if (!unit) return fail('unit', 'the file does not say Celsius or Fahrenheit. Choose one.', columns[map.temperature] ?? '', { needs: 'unit', guess: map });

  // ---- dates ----
  const dateCell = (r: string[]): string | undefined => {
    const raw = map.date === null ? undefined : r[map.date];
    if (raw === undefined) return undefined;
    return map.time === null ? (splitDateTime(raw)?.[0] ?? raw) : raw;
  };
  const forms = new Set<DateForm>();
  let firstOver12 = false, secondOver12 = false;
  const datesSeen = new Set<string>();
  let repeated = false;
  let hasTimeInDate = false;
  let twoWays = false;
  for (const r of rows) {
    const c = dateCell(r);
    if (c === undefined) continue;
    const f = dateForm(c);
    if (f) forms.add(f);
    if (f === 'slash') { const m = RE_SLASH.exec(c)!; if (+m[1] > 12) firstOver12 = true; if (+m[2] > 12) secondOver12 = true; if (+m[1] !== +m[2]) twoWays = true; }
    if (map.time === null && map.date !== null) {
      if (splitDateTime(r[map.date] ?? '') !== null) hasTimeInDate = true;
      if (datesSeen.has(c)) repeated = true;
      datesSeen.add(c);
    }
  }
  // a short year read in the wrong place gives years that jump: such a file is not judged
  const shortYears = new Set<string>();
  for (const r of rows) { const c = dateCell(r); const m = c === undefined ? null : RE_SLASH.exec(c) ?? RE_DOT.exec(c) ?? RE_NAMED.exec(c); if (m && m[3].length === 2) shortYears.add(m[3]); }
  const years = [...shortYears].map(Number);
  if (years.length && Math.max(...years) - Math.min(...years) > 1) return fail('mixed-dates', 'the two digit years do not follow on from each other. Export the file with four digit years.', 'two digit years');
  if (forms.size > 1) return fail('mixed-dates', 'dates are written in more than one form.', [...forms].join(', '));
  if (firstOver12 && secondOver12) return fail('mixed-dates', 'dates are written day first in some rows and month first in others.', 'slash dates');
  if (map.time === null && !hasTimeInDate && repeated) {
    return fail('no-date', 'no time column found, and the same date comes more than once.', columns.join(', '), { needs: 'mapping' });
  }
  const notes: string[] = [];
  // a date such as 03/04 is never guessed: a person says which number is the day
  const ambiguous = forms.has('slash') && twoWays && !firstOver12 && !secondOver12;
  const said = opts.dayFirst ?? opts.layout?.dayFirst;
  if (ambiguous && said === undefined) return fail('date-order', 'the dates could be day first or month first. Say which.', 'slash dates', { needs: 'mapping' });
  const monthFirst = (secondOver12 && !firstOver12) || (ambiguous && said === false);
  if (ambiguous) notes.push(`Dates read ${said ? 'day' : 'month'} first, as chosen.`);

  /** Milliseconds since 1970 for a date and a time, or NaN when either is not real. */
  const toUtc = (dateStr: string, timeStr: string | undefined, offsetMin: number): number => {
    let y: number, m: number, d: number;
    let mt: RegExpExecArray | null;
    if ((mt = RE_ISO.exec(dateStr))) { y = +mt[1]; m = +mt[2]; d = +mt[3]; }
    else if ((mt = RE_DOT.exec(dateStr))) { d = +mt[1]; m = +mt[2]; y = fullYear(mt[3]); }
    else if ((mt = RE_SLASH.exec(dateStr))) { if (monthFirst) { m = +mt[1]; d = +mt[2]; } else { d = +mt[1]; m = +mt[2]; } y = fullYear(mt[3]); }
    else if ((mt = RE_NAMED.exec(dateStr))) { d = +mt[1]; m = monthOf(mt[2]); y = fullYear(mt[3]); }
    else return NaN;
    if (m < 1 || m > 12 || d < 1 || d > 31) return NaN;
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return NaN;
    let hh = 0, mi = 0, ss = 0;
    if (timeStr) {
      const tm = RE_TIME.exec(timeStr);
      if (!tm) return NaN;
      hh = +tm[1]; mi = +tm[2]; ss = tm[3] ? +tm[3] : 0;
      const ap = tm[4]?.toLowerCase();
      if (ap) { if (hh < 1 || hh > 12) return NaN; hh = (hh % 12) + (ap === 'pm' ? 12 : 0); }
      if (hh > 23 || mi > 59 || ss > 59) return NaN;
    }
    return Date.UTC(y, m - 1, d, hh, mi, ss) - offsetMin * 60_000;
  };

  const leaveOut = opts.leaveBlanksOut ?? opts.layout?.leaveBlanksOut ?? false;
  const readings: Reading[] = [];
  let skipped = 0;
  let badRows = 0;
  let blanks = 0;
  for (const r of rows) {
    const dc = map.date === null ? undefined : r[map.date];
    // a line that is not a reading at all (a footer, a note) has no date in its date column
    if (dc === undefined || (dateForm(dc) === null && splitDateTime(dc) === null)) { skipped++; continue; }
    let t: number;
    if (map.time === null) {
      const dt = splitDateTime(dc);
      t = dt ? toUtc(dt[0], dt[1], dt[2]) : toUtc(dc, undefined, 0);
    } else {
      const dt = splitDateTime(dc);
      t = toUtc(dt ? dt[0] : dc, r[map.time], 0);
    }
    const rawTemp = r[map.temperature];
    const v = rawTemp === undefined ? NaN : parseTemp(rawTemp);
    const blank = !Number.isNaN(t) && (rawTemp ?? '').trim() === '';
    if (blank) blanks++;
    if (blank && leaveOut) continue;
    if (Number.isNaN(t) || Number.isNaN(v)) { badRows++; continue; }
    readings.push({ t, temp: unit === 'F' ? ((v - 32) * 5) / 9 : v });
  }
  if (badRows > 0) {
    return fail('bad-readings', `${badRows} ${badRows === 1 ? 'row has' : 'rows have'} a date but no readable time or temperature. Fix the file or choose the columns.`, `${badRows} rows`, { needs: 'mapping', ...(blanks === badRows && !leaveOut ? { blankRows: blanks } : {}) });
  }
  if (readings.length < 2) return fail('empty', 'fewer than 2 readings found.', `${readings.length} readings`);
  for (const x of readings) {
    if (x.temp < -100 || x.temp > 100) return fail('range', 'a temperature is outside -100 to 100 degrees. Check the column and the unit.', String(x.temp), { needs: 'mapping' });
  }

  // ---- order ----
  let up = true, down = true;
  for (let i = 1; i < readings.length; i++) {
    if (readings[i].t < readings[i - 1].t) up = false;
    if (readings[i].t > readings[i - 1].t) down = false;
  }
  let out = readings;
  if (!up) {
    if (down) { out = readings.slice().reverse(); notes.push('The file was in falling time order and was turned around.'); }
    else return fail('not-rising', 'the times do not rise from one row to the next.', 'not rising', { needs: 'mapping' });
  }
  // two readings at one time: an exact repeat is dropped. Different temperatures are never merged, so no reading is lost.
  const dedup: Reading[] = [];
  for (const x of out) {
    const last = dedup[dedup.length - 1];
    if (last && last.t === x.t) {
      if (last.temp !== x.temp) return fail('duplicate-times', 'two readings have the same time and different temperatures.', new Date(x.t).toISOString(), { needs: 'mapping' });
      continue;
    }
    dedup.push(x);
  }
  if (dedup.length < out.length) notes.push(`${out.length - dedup.length} readings with the same time and temperature were dropped.`);
  if (dedup.length < 2) return fail('empty', 'fewer than 2 readings found.', `${dedup.length} readings`);
  if (skipped) notes.push(`${skipped} lines were not readings and were skipped.`);
  if (leaveOut && blanks) notes.push(`${blanks} ${blanks === 1 ? 'row had' : 'rows had'} a time and no temperature. ${blanks === 1 ? 'It was' : 'They were'} left out, as chosen.`);

  return { ok: true, readings: dedup, unit, mapping: map, delimiter, headerRow, columns, notes, skipped, ...(ambiguous ? { dayFirst: said } : {}), ...(leaveOut && blanks ? { leftBlanksOut: true } : {}) };
}

/** The layout to save per logger model, so the person confirms the columns once. */
export function layoutOf(r: Extract<ReadResult, { ok: true }>): Layout {
  return { delimiter: r.delimiter, headerRow: r.headerRow, mapping: r.mapping, unit: r.unit, ...(r.dayFirst === undefined ? {} : { dayFirst: r.dayFirst }), ...(r.leftBlanksOut ? { leaveBlanksOut: true } : {}) };
}

/** Could this text file be a temperature record? A file the reader takes, or asks one thing about, or that names temperature. */
export function looksLikeLogger(text: string): boolean {
  const r = readLogger(text);
  if (r.ok || r.code === 'unit' || r.code === 'date-order') return true;
  return peekTable(text).columns.some((c) => /temp|celsius|fahrenheit|°/i.test(c));
}
