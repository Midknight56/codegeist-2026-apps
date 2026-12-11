import { drawDocument, crop, resize, brighten } from '../fixtures/draw';
import { encodeJpeg, encodePng } from '../fixtures/codec';
import { buildPdf, pdfDate } from '../fixtures/pdfwriter';
import type { RawImage } from '../src/types';

export async function pdfjs(): Promise<any> {
  return await import('pdfjs-dist/legacy/build/pdf.mjs');
}

export const LINES = [
  'HARLOW MUTUAL',
  'BUSINESS ACCOUNT STATEMENT',
  'ACCOUNT HOLDER: NORTHBRIDGE TRADING',
  'PERIOD: 1 OCT TO 31 OCT 2026',
  'OPENING BALANCE 12,400.00',
  'CLOSING BALANCE 15,982.50',
  'THIS LETTER CONFIRMS THE ACCOUNT IS OPEN.',
];

export function sharpPhoto(seed = 1, w = 1200, h = 900): RawImage {
  return drawDocument({ width: w, height: h, lines: LINES, scale: 4, blur: 0.8, noise: 3, shade: 0.2, seed });
}

export function blurredPhoto(seed = 1, sigma = 5, w = 1200, h = 900): RawImage {
  return drawDocument({ width: w, height: h, lines: LINES, scale: 4, blur: sigma, noise: 3, shade: 0.2, seed });
}

export const jpg = (img: RawImage, q = 88) => encodeJpeg(img, q);
export const png = (img: RawImage) => encodePng(img);

export const textPdf = (pages = 2, extra: Record<string, unknown> = {}) =>
  buildPdf({
    pages: Array.from({ length: pages }, (_, i) => ({ lines: [`PAGE ${i + 1}`, ...LINES] })),
    info: { Producer: 'Plain Writer', Creator: 'Test Suite', CreationDate: pdfDate('2026-11-01T10:00:00Z'), ModDate: pdfDate('2026-11-01T10:00:00Z') },
    ...extra,
  });

export const blankMiddlePdf = () =>
  buildPdf({ pages: [{ lines: LINES }, {}, { lines: LINES }], info: { Producer: 'Plain Writer' } });

export const lockedPdf = () => buildPdf({ pages: [{ lines: LINES }], userPassword: 'secret-pass', info: { Producer: 'Plain Writer' } });

export const savedAgainPdf = () =>
  buildPdf({
    pages: [{ lines: LINES }],
    info: { Producer: 'Plain Writer', Creator: 'Test Suite', CreationDate: pdfDate('2026-11-01T10:00:00Z'), ModDate: pdfDate('2026-11-01T10:00:00Z') },
    update: { info: { Producer: 'Photo Editor 9', Creator: 'Test Suite', CreationDate: pdfDate('2026-11-01T10:00:00Z'), ModDate: pdfDate('2026-11-03T11:00:00Z') } },
  });

export const scanPdf = (img: RawImage, extra: Record<string, unknown> = {}) =>
  buildPdf({ pages: [{ image: img }], info: { Producer: 'Scanner' }, ...extra });

export const greyScan = () =>
  drawDocument({ width: 600, height: 850, lines: LINES, scale: 3, bg: [200, 200, 198], blur: 0.8, noise: 3, seed: 5 });

export const blankScan = () =>
  drawDocument({ width: 600, height: 850, lines: [], bg: [235, 235, 233], noise: 5, shade: 0.1, seed: 9 });

export { crop, resize, brighten };
