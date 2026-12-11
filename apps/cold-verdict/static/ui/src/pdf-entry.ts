// Built on its own into pdf-reader.js, and loaded only when a person adds a PDF. The PDF is read in this window: no
// worker thread, no font files and nothing fetched.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
// @ts-expect-error the worker part ships without types
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';

(globalThis as any).pdfjsWorker = worker;

const MAX_PAGES = 500;

/** The lines of text of every page, top to bottom and left to right, with a form feed between pages. */
async function readPdfLines(data: Uint8Array): Promise<string[]> {
  const doc = await getDocument({ data, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false }).promise;
  if (doc.numPages > MAX_PAGES) throw new Error('too many pages');
  const lines: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
    for (const item of content.items as { str?: string; transform: number[] }[]) {
      if (!item.str?.trim()) continue;
      const [x, y] = [item.transform[4], item.transform[5]];
      // text on one printed line can sit a point or two apart
      const row = rows.find((r) => Math.abs(r.y - y) < 3);
      if (row) row.parts.push({ x, s: item.str });
      else rows.push({ y, parts: [{ x, s: item.str }] });
    }
    rows.sort((a, b) => b.y - a.y);
    if (n > 1) lines.push('\f');
    for (const r of rows) lines.push(r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' '));
  }
  return lines;
}

(window as any).readPdfLines = readPdfLines;
