// A PDF report a person added: read its text here in the window and turn it into the table the app judges.
import { pdfTable } from '@cg/engine-cold-verdict';
import { sha256Hex } from '@cg/kit';

type Read = (data: Uint8Array) => Promise<string[]>;
let loading: Promise<Read> | null = null;

function reader(): Promise<Read> {
  loading ??= new Promise<Read>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = './pdf-reader.js';
    s.onload = () => resolve((window as any).readPdfLines as Read);
    s.onerror = () => { loading = null; reject(new Error('the PDF reader did not load')); };
    document.head.appendChild(s);
  });
  return loading;
}

export async function readPdf(file: File): Promise<{ ok: true; text: string; count: number } | { ok: false; reason: string }> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // the fingerprint of the report itself goes into the saved table, so the record can be traced to the file
    const print = await sha256Hex(bytes);
    const lines = await (await reader())(bytes);
    const t = pdfTable(lines);
    if (!t.ok) return t;
    return { ok: true, count: t.count, text: `Read from the PDF ${file.name.replace(/[,;\t\r\n]/g, ' ')} SHA-256 ${print}\n${t.csv}` };
  } catch {
    return { ok: false, reason: 'This PDF could not be opened. It may be locked with a password or damaged. Export the logger\'s file as CSV and add that instead.' };
  }
}
