/** Rows of a published spreadsheet: CSV, XLSX (read with Node's own zlib) or an HTML table. Only for the benches here. */
import { inflateRawSync } from 'node:zlib';

export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const unxml = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function unzip(file: Buffer): Map<string, () => string> {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = file.readUInt16LE(end + 10);
  let at = file.readUInt32LE(end + 16);
  const out = new Map<string, () => string>();
  for (let i = 0; i < count; i++) {
    const method = file.readUInt16LE(at + 10);
    const size = file.readUInt32LE(at + 20);
    const nameLength = file.readUInt16LE(at + 28);
    const skip = nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
    const local = file.readUInt32LE(at + 42);
    const name = file.toString('utf8', at + 46, at + 46 + nameLength);
    out.set(name, () => {
      const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
      const data = file.subarray(start, start + size);
      return (method === 0 ? data : inflateRawSync(data)).toString('utf8');
    });
    at += 46 + skip;
  }
  return out;
}

/** The rows of every sheet in the workbook. */
export function xlsxRows(file: Buffer): string[][] {
  const zip = unzip(file);
  const shared = [...(zip.get('xl/sharedStrings.xml')?.() ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => unxml(t[1])).join(''));
  const rows: string[][] = [];
  for (const [name, read] of zip) {
    if (!/^xl\/worksheets\/[^/]+\.xml$/.test(name)) continue;
    for (const [, body] of read().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const row: string[] = [];
      for (const [, attrs, inner] of body.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const letters = attrs.match(/r="([A-Z]+)/)?.[1] ?? '';
        const column = [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const value = inner?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const text = /t="s"/.test(attrs) ? shared[Number(value)] ?? '' : /t="inlineStr"/.test(attrs) ? unxml(inner?.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? '') : unxml(value ?? '');
        if (column >= 0) row[column] = text;
      }
      rows.push(Array.from(row, (x) => x ?? ''));
    }
  }
  return rows;
}

export function htmlRows(page: string): string[][] {
  return [...page.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, body]) =>
    [...body.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) => unxml(cell.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')).replace(/\s+/g, ' ').trim()));
}

/** The values under every heading that says "supplier" (a number or code column is not one). */
export function suppliersIn(rows: string[][]): string[] {
  const out: string[] = [];
  let column = -1;
  for (const row of rows) {
    const heading = row.findIndex((x) => /supplier|vendor/i.test(x) && !/number|code|type|id\b|ref|postcode|vat/i.test(x));
    if (heading >= 0 && row[heading].trim().length < 40) { column = heading; continue; }
    // Some pages print the column's name inside each cell: "Supplier Acme Ltd".
    const name = column >= 0 ? (row[column] ?? '').trim().replace(/^supplier\s+/i, '') : '';
    if (name && /[a-z]{3}/i.test(name) && !/^(grand )?total\b|redacted/i.test(name)) out.push(name);
  }
  return out;
}
