/**
 * The lines of text of a logger's PDF report, turned into the table the reader already reads. It refuses rather than
 * guesses: a row it cannot read, two numbers in a row or a count that differs from the report stops the whole file,
 * so no reading is ever left out in silence. A page break is a line holding only the form feed character.
 */
export const PAGE_BREAK = '\f';

export type PdfTable = { ok: true; csv: string; count: number; unit: 'C' | 'F' | null } | { ok: false; reason: string };

const DATE = '(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}|\\d{1,2}[- ][A-Za-z]{3,9}[- ]\\d{2,4})';
const TIME = '\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s?[AaPp][Mm]\\b)?';
// some reports put a comma between the date and the time
const STAMP = new RegExp(`(${DATE}),?[ T]+(${TIME})`, 'g');
const ROW = new RegExp(`^(?:\\d{1,6}\\s+)?${DATE},?[ T]+${TIME}`);
/** a temperature is written with a decimal, or with its unit */
const TEMP = /(?<![\d.,:])-?\d+(?:[.,]\d+(?:\s*[°º˚]\s*[CF]\b)?|\s*[°º˚]\s*[CF]\b)(?![\d.,:])/g;
const SAYS_C = /[°º˚]\s*C\b|\bdeg\.?\s*C\b|\bcelsius\b/i;
const SAYS_F = /[°º˚]\s*F\b|\bdeg\.?\s*F\b|\bfahrenheit\b/i;
const COUNT = /(?:number of (?:readings|samples|points|records|measurements)|(?:total )?(?:readings|samples|data points))\s*[:=]\s*(\d+)/i;
const AS_CSV = 'Export the logger\'s file as CSV and add that instead';

const no = (reason: string): PdfTable => ({ ok: false, reason: `${reason}. ${AS_CSV}.` });

export function pdfTable(lines: string[]): PdfTable {
  const text = lines.map((l) => (l === PAGE_BREAK ? l : l.replace(/\s+/g, ' ').trim())).filter(Boolean);
  if (!text.some((l) => l !== PAGE_BREAK)) return no('This PDF holds pictures of pages, not text, so it cannot be read');

  const c = text.some((l) => SAYS_C.test(l));
  const f = text.some((l) => SAYS_F.test(l));
  if (c && f) return no('The report names both °C and °F, so the unit of the readings is not certain');

  const rows: string[] = [];
  // a page may print its table in columns side by side, read down one and then the next
  let columns: string[][] = [];
  const endPage = () => { for (const col of columns) rows.push(...col); columns = []; };
  let says: number | null = null;
  for (const line of text) {
    if (line === PAGE_BREAK) { endPage(); continue; }
    const count = COUNT.exec(line);
    if (count) says = Number(count[1]);
    if (!ROW.test(line)) continue;
    const stamps = [...line.matchAll(STAMP)];
    for (let k = 0; k < stamps.length; k++) {
      const m = stamps[k];
      const rest = line.slice((m.index ?? 0) + m[0].length, stamps[k + 1]?.index ?? line.length);
      const temps = rest.match(TEMP) ?? [];
      if (temps.length === 0 && /\bpage\b/i.test(rest)) continue;
      if (temps.length === 0) return no(`This row of the report could not be read: "${line}"`);
      if (temps.length > 1) return no(`A row holds more than one number, so it is not certain which is the temperature: "${line}"`);
      (columns[k] ??= []).push(`${m[1]},${m[2]},${temps[0]!.replace(/\s*[°º˚]\s*[CF]$/, '').replace(',', '.')}`);
    }
  }
  endPage();

  if (rows.length === 0) return no('No table of readings was found in this PDF');
  if (says !== null && says !== rows.length) return no(`The report says ${says} readings but ${rows.length} could be read from its pages`);
  const unit = c ? 'C' : f ? 'F' : null;
  return { ok: true, count: rows.length, unit, csv: [`Date,Time,Temperature${unit ? ` (°${unit})` : ''}`, ...rows].join('\n') };
}
