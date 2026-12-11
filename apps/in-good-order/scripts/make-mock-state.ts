// Builds the states the mock screens show, from the real engine on the real sample files.
// Run: npx vite-node apps/in-good-order/scripts/make-mock-state.ts
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildMessage, canComplete, DEFAULT_SETTINGS, HARLOW_SLOTS, summaryLine, testRequest } from '../../../packages/engines/in-good-order/src/index';
import { decodeImage } from '../../../packages/engines/in-good-order/src/decode';
import { harlowCleanFiles, harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage };
const fair = { ok: true, usedGbSeconds: 6.4, usedRuns: 9, capGbSeconds: 500, capRuns: 300 };

function slim(r: any) {
  return { ...r, files: r.files.map((f: any) => ({ ...f, textSample: undefined })) };
}

function stateFor(files: { name: string; bytes: Uint8Array }[], report: any, extra: any = {}) {
  const attachments = files.map((f, i) => ({ id: String(100 + i), fileName: f.name, size: f.bytes.length, mimeType: '', created: '2026-12-06T10:00:00Z' }));
  return {
    issueKey: 'PLAT-1', summary: 'Open a business account (Harlow Mutual)', projectKey: 'PLAT', isSample: true,
    slots: HARLOW_SLOTS, slotSource: 'sample', settings: DEFAULT_SETTINGS, attachments, stale: false,
    testedAt: report ? '2026-12-06T22:41:00Z' : null, report: report ? slim(report) : null,
    summaryLine: report ? summaryLine(report) : null, message: report ? buildMessage(report) : null,
    lock: report ? canComplete(report) : null, override: null, completed: null, fairUse: fair, ...extra,
  };
}

async function main() {
  const files = harlowFiles();
  const red = await testRequest(files, HARLOW_SLOTS, ctx);
  const allFiles = [...files, ...harlowCleanFiles()];
  const green = await testRequest(allFiles, HARLOW_SLOTS, ctx);
  const out = {
    sample: stateFor(files, red),
    green: stateFor(allFiles, green),
    empty: stateFor([], null, { isSample: false, slots: HARLOW_SLOTS.slice(0, 3), slotSource: 'default' }),
    home: {
      projects: [{ key: 'PLAT', name: 'Platform' }, { key: 'OPS', name: 'Onboarding desk' }],
      items: [{ key: 'PLAT-1', summary: 'Open a business account (Harlow Mutual)', attachments: 6, sample: true, summaryLine: summaryLine(red) }],
      fairUse: { ok: true },
    },
    admin: {
      settings: DEFAULT_SETTINGS, defaults: DEFAULT_SETTINGS,
      projects: [{ key: 'PLAT', name: 'Platform' }, { key: 'OPS', name: 'Onboarding desk' }],
      slots: HARLOW_SLOTS, fairUse: { ...fair, month: '2026-12' },
    },
  };
  writeFileSync(join(here, '../static/ui/src/mock-state.json'), JSON.stringify(out));
  console.log('mock state written');
  console.log(summaryLine(red));
}
main();
