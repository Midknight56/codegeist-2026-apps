// A page that is one scanned picture the PDF reader cannot decode is not a blank page (found on real public PDFs: a full-page CCITT scan,
// where pdf.js drops the picture and leaves only "save, transform, restore").
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, testFile } from '../src/index';
import { decodeImage } from '../src/decode';
import { pdfjs } from './helpers';

/** A one page PDF by hand. `stream` is the page's drawing, `xobject` the dictionary and bytes of the picture it draws, if any. */
function pdf(stream: string, xobject?: { dict: string; data: string }): Uint8Array {
  const objs: string[] = [];
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << ${xobject ? '/XObject << /Im0 5 0 R >>' : ''} /ProcSet [/PDF /ImageB] >> >>`);
  objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  if (xobject) objs.push(`<< /Type /XObject /Subtype /Image ${xobject.dict} /Length ${xobject.data.length} >>\nstream\n${xobject.data}\nendstream`);
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

import { buildPdf } from '../fixtures/pdfwriter';

const run = async (bytes: Uint8Array, budgetMs?: number) => testFile({ name: 'scan.pdf', bytes }, { pdfjs: await pdfjs(), settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage, pdfOptions: budgetMs === undefined ? undefined : { budgetMs } });
const t4 = (r: Awaited<ReturnType<typeof run>>) => r.results.filter((x) => x.id === 'T4').map((x) => `${x.status}: ${x.reason}`);

describe('a page that is a scanned picture the reader cannot decode', () => {
  const broken = { dict: '/Width 2550 /Height 3300 /ImageMask true /BitsPerComponent 1 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 2550 /Rows 3300 >>', data: 'not a fax at all' };
  it('is not called blank: it cannot be told, and a person is asked to look', async () => {
    const r = await run(pdf('q\n0 0 0 rg\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n', broken));
    expect(t4(r)).toEqual(['cannot: Page 1 draws a picture that could not be read here: open and check this page by hand']);
    expect(r.failures).toEqual([]);
  });
  it('a page with nothing drawn at all is still blank', async () => {
    const r = await run(pdf(''));
    expect(t4(r)).toEqual(['fail: Page 1 is blank']);
  });
  it('a page that only sets a colour is still blank', async () => {
    const r = await run(pdf('q\n0 0 0 rg\nQ\n'));
    expect(t4(r)).toEqual(['fail: Page 1 is blank']);
  });
});

describe('a long file', () => {
  const long = (n: number) => buildPdf({ pages: Array.from({ length: n }, (_, i) => ({ lines: [`Page text number ${i + 1} of the long file`] })) });
  it('is checked page by page past the old limit of 40', async () => {
    const r = await run(long(75));
    expect(t4(r).filter((x) => x.startsWith('cannot'))).toEqual([]);
    expect(r.verdict).toBe('pass');
  });
  it('says how far it got when the time is used up', async () => {
    const r = await run(long(75), 0);
    expect(t4(r).filter((x) => x.startsWith('cannot'))).toEqual(['cannot: Only the first 1 of 75 pages were checked for blanks: open and check the rest by hand']);
  });
  it('a blank page found before the limit is still refused', async () => {
    const r = await run(buildPdf({ pages: [{ lines: ['One'] }, { lines: [] }, ...Array.from({ length: 60 }, (_, i) => ({ lines: [`Text ${i}`] }))] }));
    expect(t4(r)).toContain('fail: Page 2 is blank');
  });
});
