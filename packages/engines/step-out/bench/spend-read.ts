/**
 * Downloads five NHS bodies' published payments to suppliers (April 2024 on), keeps each file, and writes down its address, size and
 * SHA-256 so the same bytes can be checked later, plus the supplier names found in it.
 *
 * Run: npx vite-node packages/engines/step-out/bench/spend-read.ts -- <folder to keep the files in>
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { csvRows, htmlRows, suppliersIn, xlsxRows } from './sheets';

const folder = process.argv[process.argv.length - 1];
if (!folder || folder.endsWith('.ts')) throw new Error('Name a folder to keep the files in');
mkdirSync(folder, { recursive: true });

const AGENT = { 'User-Agent': 'Mozilla/5.0 (register reader)' };
const get = async (url: string) => {
  const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
};
const links = async (page: string, match: RegExp) => {
  const html = (await get(page)).toString('utf8');
  return [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => match.test(h)).map((h) => new URL(h.replace(/&amp;/g, '&'), page).href))];
};
const MONTHS = 'january february march april may june july august september october november december'.split(' ');

/** The register's subdomain, the body, and where its payment files are. */
const BODIES: { register: string; name: string; page: string; files: () => Promise<string[]> }[] = [
  {
    register: 'wyicb', name: 'NHS West Yorkshire Integrated Care Board',
    page: 'https://www.westyorkshire.icb.nhs.uk/documents/publication-scheme/what-we-spend-and-how-we-spend-it',
    // 2024/25, 2025/26 and 2026/27 so far.
    files: async function () { return (await links(this.page, /\.csv$/i)).filter((u) => /_24\.csv$|_25\.csv$|_26\.csv$|_-_(December|January|February|March)\.csv$/i.test(u)).filter((u) => !/(Jan|Feb|Mar)_24\.csv$/i.test(u)); },
  },
  {
    register: 'whhft', name: 'Warrington and Halton Teaching Hospitals',
    page: 'https://northcheshireandmersey.nhs.uk/about-us/statutory-information/spend-by-supplier',
    files: async function () { return (await links(this.page, /\.xlsx$/i)).filter((u) => /2024-to|2025-to|2026-to/i.test(u)); },
  },
  {
    register: 'wuth', name: 'Wirral University Teaching Hospital',
    page: 'https://www.wuth.nhs.uk/about-us/key-documents-and-information/what-we-spend-and-how-we-spend-it/',
    files: async function () { return (await links(this.page, /\.xlsx$/i)).filter((u) => /apr-24|apr-25|apr-26/i.test(u)); },
  },
  {
    register: 'cht', name: 'Calderdale and Huddersfield',
    page: 'https://www.cht.nhs.uk/publications/spend-over-25k',
    files: async function () { return (await links(this.page, /Spend_Over_25k\/202[456]\/.*\.csv$/i)).filter((u) => !/(January|February|March)[._]*2024/i.test(u)); },
  },
  {
    register: 'cuh', name: 'Cambridge University Hospitals',
    page: 'https://www.cuh.nhs.uk/about-us/reports-and-publications/spending-reports/',
    files: async function () {
      const out: string[] = [];
      for (const year of [2024, 2025, 2026]) {
        const month = new RegExp(`spending-reports-${year}/(${MONTHS.join('|')})-${year}/?$`, 'i');
        out.push(...await links(`${this.page}spending-reports-${year}/`, month).catch(() => []));
      }
      return out.filter((u) => !/(january|february|march)-2024/i.test(u));
    },
  },
];

const out: { register: string; name: string; page: string; files: { url: string; bytes: number; sha256: string; rows: number }[]; suppliers: Record<string, number> }[] = [];
for (const body of BODIES) {
  const entry = { register: body.register, name: body.name, page: body.page, files: [] as { url: string; bytes: number; sha256: string; rows: number }[], suppliers: {} as Record<string, number> };
  for (const url of await body.files()) {
    const at = join(folder, `${body.register}-${createHash('sha1').update(url).digest('hex').slice(0, 12)}`);
    if (!existsSync(at)) {
      try { writeFileSync(at, await get(url)); } catch (e) { console.log(`not read: ${(e as Error).message}`); continue; }
    }
    const bytes = readFileSync(at);
    const rows = bytes.subarray(0, 2).toString() === 'PK' ? xlsxRows(bytes) : /<html|<!doctype/i.test(bytes.subarray(0, 600).toString()) ? htmlRows(bytes.toString('utf8')) : csvRows(bytes.toString('latin1'));
    const found = suppliersIn(rows);
    for (const s of found) entry.suppliers[s] = (entry.suppliers[s] ?? 0) + 1;
    entry.files.push({ url, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), rows: found.length });
  }
  out.push(entry);
  console.log(`${body.register}: ${entry.files.length} files, ${entry.files.reduce((n, f) => n + f.rows, 0)} payment rows, ${Object.keys(entry.suppliers).length} supplier names, files with no rows: ${entry.files.filter((f) => !f.rows).length}`);
}
writeFileSync(join(folder, 'spend.json'), JSON.stringify(out));
