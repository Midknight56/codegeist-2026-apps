// Writes two logger files for the real-site run of Cold Verdict into docs/evidence/cold-verdict/live-files:
// a two page PDF report (readings as text, one 80 minute rise to 11.4) and the same readings as a CSV.
// Run from the repo root: node docs/evidence/cold-verdict/make-live-files.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
const temp = (i) => (i >= 40 && i <= 42 ? '11.4' : '5.0');
const rows = Array.from({ length: 80 }, (_, i) => `${stamp(i)}   ${temp(i)}   ${temp(i) === '11.4' ? 'ALARM' : 'OK'}`);
const head = ['ColdChain Logger report', 'Serial LT 4411', 'Number of readings: 80', 'Date  Time  Temperature (\xb0C)  Status'];
const dir = join(import.meta.dirname, 'live-files');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'truck_report.pdf'), pdf([[...head, ...rows.slice(0, 45)], rows.slice(45)]));
writeFileSync(join(dir, 'truck_7.csv'), ['Date,Time,Temperature C', ...Array.from({ length: 80 }, (_, i) => `${stamp(i).replace(' ', ',')},${temp(i)}`)].join('\n') + '\n');
console.log('written to', dir);
