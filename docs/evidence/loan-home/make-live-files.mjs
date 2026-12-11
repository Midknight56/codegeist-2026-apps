// Writes the paper for the real-site run of Loan Home into docs/evidence/loan-home/live-files:
// a one page facilities report (a PDF, 4 lines of text). Run from the repo root: node docs/evidence/loan-home/make-live-files.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function pdf(lines) {
  const body = lines.map((l, i) => `BT /F1 11 Tf 50 ${780 - i * 18} Td (${l.replace(/[()\\]/g, '\\$&')}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const here = Buffer.byteLength(out, 'latin1'); out += `${i + 1} 0 obj\n${o}\nendobj\n`; return here; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const dir = join(import.meta.dirname, 'live-files');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'facilities-report-L-2026-014.pdf'), pdf([
  'Facilities report', 'Loan L-2026-014', 'Gallery 3: temperature 20 C, relative humidity 50 percent, no direct daylight.', 'Case locked, alarm on, a guard in the room during opening hours.',
]));
console.log('written to', dir);
