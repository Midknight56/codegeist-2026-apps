/**
 * Peak memory of the checks on the files named, taken one after another in one process, as one run of the app does.
 * Run: npx vite-node packages/engines/in-good-order/bench/memory.ts -- <file> [<file> ...]
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { DEFAULT_SETTINGS, testFile } from '../src/index';
import { decodeImage } from '../src/decode';

(globalThis as any).pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs' as string);
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs' as string);
const files = process.argv.slice(process.argv.indexOf('--') + 1);
const peak = () => Math.round(process.resourceUsage().maxRSS / 1024);
const before = peak();
for (const path of files) {
  const bytes = new Uint8Array(readFileSync(path));
  const started = Date.now();
  const r = await testFile({ name: basename(path), bytes }, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
  console.log(`${basename(path)}: ${r.verdict}, ${Date.now() - started} ms, peak so far ${peak()} MB`);
}
console.log(`peak ${peak()} MB, ${before} MB before any file`);
