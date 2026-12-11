/**
 * Two NHS bodies that were NOT used to tune the near name step: The Christie (register thechristieft) and Chelsea and Westminster
 * (register chelwest). Downloads their published payments, keeps each file, and writes down its address, size and SHA-256 and the supplier
 * names found in it, in the same spend.json shape as spend-read.ts.
 *
 * Run: npx vite-node packages/engines/step-out/bench/heldout-spend-read.ts -- <folder to keep the files in>
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { csvRows, suppliersIn } from './sheets';

const folder = process.argv[process.argv.length - 1];
if (!folder || folder.endsWith('.ts')) throw new Error('Name a folder to keep the files in');
mkdirSync(folder, { recursive: true });
const AGENT = { 'User-Agent': 'Mozilla/5.0 (register reader)' };
const get = async (url: string) => {
  const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BODIES: { register: string; name: string; page: string; files: () => Promise<string[]> }[] = [
  {
    register: 'thechristieft', name: 'The Christie NHS Foundation Trust',
    page: 'https://ckan.publishing.service.gov.uk/dataset/spend-over-25000-in-the-christie-nhs-foundation-trust',
    // The dataset's own list of monthly returns, April 2024 on.
    files: async () => {
      const pkg: any = JSON.parse((await get('https://ckan.publishing.service.gov.uk/api/3/action/package_show?id=spend-over-25000-in-the-christie-nhs-foundation-trust')).toString('utf8'));
      return pkg.result.resources
        .filter((r: any) => /christie\.nhs\.uk\/media\/.*\.csv$/i.test(r.url) && String(r.created ?? '') >= '2024-05-01')
        .map((r: any) => r.url as string);
    },
  },
  {
    register: 'chelwest', name: 'Chelsea and Westminster Hospital',
    page: 'https://www.chelwest.nhs.uk/about-us/organisation/our-way-of-working/foi/expenditure',
    // The newest three years it publishes: January 2021 to April 2023.
    files: async () => {
      const out: string[] = [];
      for (const y of [2021, 2022, 2023]) for (const m of MONTHS) {
        if (y === 2023 && !['Jan', 'Feb', 'Mar', 'Apr'].includes(m)) continue;
        out.push(`https://www.chelwest.nhs.uk/about-us/organisation/our-way-of-working/foi/expenditure/Expenditure-${m}-${y}.csv`);
      }
      return out;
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
    const found = suppliersIn(csvRows(bytes.toString('latin1')));
    for (const s of found) entry.suppliers[s] = (entry.suppliers[s] ?? 0) + 1;
    entry.files.push({ url, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), rows: found.length });
  }
  out.push(entry);
  console.log(`${body.register}: ${entry.files.length} files, ${entry.files.reduce((n, f) => n + f.rows, 0)} payment rows, ${Object.keys(entry.suppliers).length} supplier names`);
}
writeFileSync(join(folder, 'spend.json'), JSON.stringify(out));
