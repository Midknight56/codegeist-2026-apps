// pdf.js inside a Forge function works only if the worker module is set on globalThis BEFORE pdf.mjs is imported
// (proof P33, 6 Dec 2026). Without it: "Setting up fake worker failed".
let cached: Promise<any> | null = null;
export function loadPdfjs(): Promise<any> {
  if (!cached) {
    cached = (async () => {
      // @ts-ignore no type declarations for the worker module
      (globalThis as any).pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
      return await import('pdfjs-dist/legacy/build/pdf.mjs');
    })();
  }
  return cached;
}
