import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import { previewCut } from './pages';

const SHOWN = 6;
const WIDE = 150;

/** The PDF opened in the browser, or null when the screen is not sent it. */
async function openPdf(name: string): Promise<any | null> {
  const { base64 } = (await invoke('pdfBytes', { fileName: name })) as { base64: string | null };
  if (!base64) return null;
  // Loaded only when a PDF is drawn. The worker is set first, so pdf.js needs no worker of its own.
  (globalThis as any).pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs' as string);
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs' as string);
  return pdfjs.getDocument({ data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), isEvalSupported: false }).promise;
}

async function drawPage(doc: any, number: number, wide: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(number);
  const viewport = page.getViewport({ scale: (wide * 2) / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
  return canvas;
}

/** The card's picture box is a bit more than twice as wide as it is tall. */
const CARD = 2.25;

/** A small picture of page 1, for the document's card. An empty string when it cannot be drawn. */
export async function drawFirstPage(name: string): Promise<string> {
  try {
    const doc = await openPdf(name);
    if (!doc) return '';
    const whole = await drawPage(doc, 1, WIDE * 2);
    const cut = previewCut(whole.getContext('2d')!.getImageData(0, 0, whole.width, whole.height).data, whole.width, whole.height, CARD);
    const part = document.createElement('canvas');
    part.width = cut.w;
    part.height = cut.h;
    part.getContext('2d')!.drawImage(whole, cut.x, cut.y, cut.w, cut.h, 0, 0, cut.w, cut.h);
    return part.toDataURL('image/png');
  } catch {
    return '';
  }
}

/** The first pages of a PDF, drawn in the browser, so the person sees the page the check speaks of. */
export function PdfPages({ name, blank }: { name: string; blank: number[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'reading' | 'drawn' | 'cannot'>('reading');
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const doc = await openPdf(name);
        if (!doc) throw new Error('not sent');
        const drawn: HTMLElement[] = [];
        for (let p = 1; p <= Math.min(doc.numPages, SHOWN); p++) {
          const canvas = await drawPage(doc, p, WIDE);
          const figure = document.createElement('figure');
          if (blank.includes(p)) figure.className = 'blank';
          const caption = document.createElement('figcaption');
          caption.textContent = blank.includes(p) ? `Page ${p}: blank` : `Page ${p}`;
          figure.append(canvas, caption);
          drawn.push(figure);
        }
        if (gone || !box.current) return;
        box.current.replaceChildren(...drawn);
        setTotal(doc.numPages);
        setState('drawn');
      } catch {
        if (!gone) setState('cannot');
      }
    })();
    return () => { gone = true; };
  }, [name]);
  return (
    <div>
      {state === 'reading' && <div className="small muted">Drawing the pages...</div>}
      {state === 'cannot' && <div className="small muted">The pages cannot be drawn here (a locked, damaged or very large file). Press "Open the file".</div>}
      <div className="pages" ref={box} />
      {state === 'drawn' && total > SHOWN && <div className="small muted">The first {SHOWN} of {total} pages.</div>}
    </div>
  );
}
