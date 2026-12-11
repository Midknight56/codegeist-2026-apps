// A logger's PDF report is read in the window and judged; a PDF of pictures is refused in plain words.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

/** A small real PDF: one page per list of lines, in Helvetica. An empty list is a page with no text. */
function pdf(pages) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  const kids = [];
  for (const lines of pages) {
    const body = lines.map((l, i) => `BT /F1 10 Tf 50 ${780 - i * 14} Td (${l.replace(/[()\\]/g, '\\$&')}) Tj ET`).join('\n');
    objects.push(`<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${objects.length} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const here = Buffer.byteLength(out, 'latin1'); out += `${i + 1} 0 obj\n${o}\nendobj\n`; return here; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const stamp = (i) => `2026-04-0${1 + Math.floor(i / 48)} ${String(Math.floor((i % 48) / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}:00`;
const rows = Array.from({ length: 80 }, (_, i) => `${stamp(i)}   ${i === 40 ? '11.4' : '5.0'}   ${i === 40 ? 'ALARM' : 'OK'}`);
const head = ['ColdChain Logger report', 'Serial LT 4411', 'Number of readings: 80', 'Date  Time  Temperature (\xb0C)  Status'];

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 20000 }); console.log(`  ok  ${words}`); };
let failed = false;
try {
  await h.press('Load lot L-2291');
  await h.tab('Records');
  const input = h.f.locator('input[type=file]');

  console.log('1. a two page report is read and judged');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('PDF-1');
  await input.setInputFiles({ name: 'truck_report.pdf', mimeType: 'application/pdf', buffer: pdf([[...head, ...rows.slice(0, 45)], rows.slice(45)]) });
  await has('80 readings were read from the PDF.');
  const saved = (await h.invoke('getState')).tickets.find((t) => t.fileName === 'truck_report.pdf');
  assert.equal(saved?.lot, 'PDF-1');
  console.log('  ok  saved with its lot');
  if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/pdf.png` });

  console.log('2. pages that are pictures are refused');
  await h.tab('Records');
  if (await h.f.getByRole('button', { name: /All records|Back/ }).count()) await h.press(/All records|Back/);
  const before = (await h.invoke('getState')).tickets.length;
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf([[]]) });
  await has('pictures of pages, not text');
  assert.equal((await h.invoke('getState')).tickets.length, before);
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '), h.errors.slice(0, 3).join(' | '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
