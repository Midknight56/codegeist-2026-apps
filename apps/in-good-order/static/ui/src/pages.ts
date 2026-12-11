import type { FileReport } from '@cg/engine-in-good-order';

/** The pages of a file that the check found blank. */
export const blankPages = (file: FileReport): number[] => file.results.flatMap((r) => (r.id === 'T4' && r.status === 'fail' && typeof r.page === 'number' ? [r.page] : []));

/** A card draws a first page only for a PDF small enough to send to the screen, and only for a few of them. */
export const PREVIEW_BYTES = 600_000;
export const PREVIEW_FILES = 8;

/**
 * The files the panel asks pictures for. A saved result of a spent month asks for none: each ask would be refused and
 * would still run the app once.
 */
export const pictureKey = (state: { saved?: boolean; attachments: { id: string }[] } | null | undefined): string =>
  state && !state.saved ? state.attachments.map((a) => a.id).join() : '';

export function previewsToDraw(files: { fileName: string; size: number }[], thumbs: Record<string, string>, checked: FileReport[]): string[] {
  // A file that does not open, or is locked, has no page to draw.
  const shut = new Set(checked.filter((f) => f.results.some((r) => (r.id === 'T1' || r.id === 'T2') && r.status === 'fail')).map((f) => f.name));
  return files.filter((f) => /\.pdf$/i.test(f.fileName) && f.size <= PREVIEW_BYTES && !thumbs[f.fileName] && !shut.has(f.fileName)).slice(0, PREVIEW_FILES).map((f) => f.fileName);
}

/** The part of a drawn page a card shows: from just before the writing, as wide as the writing, never under 45% of the page. */
export function previewCut(rgba: Uint8ClampedArray, width: number, height: number, aspect: number): { x: number; y: number; w: number; h: number } {
  let left = width;
  let top = height;
  let right = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (rgba[i] + rgba[i + 1] + rgba[i + 2] >= 600) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
    }
  }
  if (right < 0) return { x: 0, y: 0, w: width, h: Math.min(height, Math.round(width / aspect)) };
  const pad = Math.round(width * 0.03);
  const w = Math.min(width, Math.max(Math.round(width * 0.45), right - left + 1 + pad * 2));
  const h = Math.min(height, Math.round(w / aspect));
  return { x: Math.max(0, Math.min(left - pad, width - w)), y: Math.max(0, Math.min(top - pad, height - h)), w, h };
}
