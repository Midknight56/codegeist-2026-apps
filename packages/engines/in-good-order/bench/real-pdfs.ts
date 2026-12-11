/**
 * The app's own PDF checks on real government documents: every PDF in two blocks of GovDocs1 (Garfinkel, Farrell, Roussev and
 * Dinolt, DFRWS 2009; files collected from .gov web sites; https://digitalcorpora.org/corpora/file-corpora/files/).
 * Server side, as inside Forge: no page renderer. Each result is written to results.json beside the files.
 *
 * Run: npx vite-node packages/engines/in-good-order/bench/real-pdfs.ts -- <folder that holds the PDFs>
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, testFile } from '../src/index';
import { decodeImage } from '../src/decode';

const folder = process.argv[process.argv.length - 1];
if (!folder || folder.endsWith('.ts')) throw new Error('Name the folder that holds the PDFs');

(globalThis as any).pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs' as string);
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs' as string);

const rows: { file: string; bytes: number; pages?: number; verdict: string; ms: number; failures: { id: string; reason: string; page?: number }[]; cannot: { id: string; reason: string; page?: number }[]; crashed?: string }[] = [];
const names = readdirSync(folder).filter((n) => n.toLowerCase().endsWith('.pdf')).sort();
for (const name of names) {
  const bytes = new Uint8Array(readFileSync(join(folder, name)));
  const size = statSync(join(folder, name)).size;
  const started = Date.now();
  try {
    const report = await testFile(size > DEFAULT_SETTINGS.maxServerBytes ? { name, bytes: new Uint8Array(), tooLarge: size } : { name, bytes }, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
    const pick = (status: string) => report.results.filter((r) => r.status === status).map((r) => ({ id: r.id, reason: r.reason, page: r.page }));
    rows.push({ file: name, bytes: size, pages: report.pages, verdict: report.verdict, ms: Date.now() - started, failures: pick('fail'), cannot: pick('cannot') });
  } catch (e) {
    rows.push({ file: name, bytes: size, verdict: 'crashed', ms: Date.now() - started, failures: [], cannot: [], crashed: (e as Error).message });
  }
  if (rows.length % 50 === 0) { writeFileSync(join(folder, 'results.json'), JSON.stringify(rows)); console.error(`${rows.length} of ${names.length}`); }
}
writeFileSync(join(folder, 'results.json'), JSON.stringify(rows));

const count = <T>(xs: T[], key: (x: T) => string) => xs.reduce((a, x) => ({ ...a, [key(x)]: (a[key(x)] ?? 0) + 1 }), {} as Record<string, number>);
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
console.log(JSON.stringify({
  files: rows.length,
  verdicts: count(rows, (r) => r.verdict),
  refusedFilesByCheck: count(rows.flatMap((r) => [...new Set(r.failures.map((f) => f.id))]), (id) => id),
  cannotTellByCheck: count(rows.flatMap((r) => [...new Set(r.cannot.map((f) => f.id))]), (id) => id),
  pages: rows.reduce((n, r) => n + (r.pages ?? 0), 0),
  medianMs: ms[ms.length >> 1], p95Ms: ms[Math.floor(ms.length * 0.95)], slowestMs: ms[ms.length - 1],
}, null, 1));
