import type { RawImage, Settings, TestResult } from './types';
import { sniffKind } from './sniff';

/** Grey values 0 to 255 from RGBA. */
export function toGray(img: RawImage): Float32Array {
  const n = img.width * img.height;
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    g[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2];
  }
  return g;
}

/** Box average down to at most `longSide` pixels on the long side, so scores do not depend on the camera. */
export function grayFit(img: RawImage, longSide: number): { g: Float32Array; w: number; h: number } {
  const g = toGray(img);
  const long = Math.max(img.width, img.height);
  if (long <= longSide) return { g, w: img.width, h: img.height };
  const scale = longSide / long;
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  return { g: boxResize(g, img.width, img.height, w, h), w, h };
}

export function boxResize(g: Float32Array, sw: number, sh: number, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * sh) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * sh) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * sw) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * sw) / w));
      let sum = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          sum += g[yy * sw + xx];
          n++;
        }
      }
      out[y * w + x] = sum / n;
    }
  }
  return out;
}

/**
 * Variance of a 3 by 3 Laplacian (Pech-Pacheco and others, 2000), after one 3 by 3 box smoothing.
 * The smoothing is our own addition: sensor and scanner noise raises the Laplacian of a blurred picture as much as a sharp edge
 * does (a blurred raw scan scored 183 against 588 for a sharp one; after smoothing it scores 4 against 149). Low means blurred.
 */
export function laplacianVariance(img: RawImage): number {
  const fit = grayFit(img, 1000);
  const { w, h } = fit;
  if (w < 5 || h < 5) return 0;
  const sm = new Float32Array(fit.g.length);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += fit.g[(y + dy) * w + x + dx];
      sm[y * w + x] = sum / 9;
    }
  }
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      const v = sm[i - w] + sm[i + w] + sm[i - 1] + sm[i + 1] - 4 * sm[i];
      sum += v;
      sumSq += v * v;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** T5. */
export function testSharp(img: RawImage, s: Settings): TestResult {
  const v = laplacianVariance(img);
  const data = { variance: Math.round(v * 10) / 10, threshold: s.blurMinVariance };
  if (v < s.blurMinVariance) return { id: 'T5', status: 'fail', reason: 'Too blurred to read', data };
  if (v < s.blurLookBelow) return { id: 'T5', status: 'cannot', reason: `Close to the limit: open it and look. Sharpness ${data.variance} against a limit of ${s.blurMinVariance}`, data };
  return { id: 'T5', status: 'pass', reason: 'Sharp enough to read', data };
}

/** T6. Long side against the least long side, short side against the least short side. */
export function testSize(width: number, height: number, s: Settings): TestResult {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const data = { width, height };
  if (long < s.minLongSide || short < s.minShortSide) {
    return { id: 'T6', status: 'fail', reason: `Too small to read: ${width} by ${height}`, data };
  }
  return { id: 'T6', status: 'pass', reason: `${width} by ${height} pixels`, data };
}

/** Pixel size from the head of the file, with no decoding (C15). */
export function readImageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const kind = sniffKind(bytes);
  if (kind === 'png' && bytes.length >= 24) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (kind === 'heic') {
    // An iPhone photo says its size in "ispe" boxes: one for the picture and others for its tiles and small copies. The largest is the picture.
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let best: { width: number; height: number } | null = null;
    for (let i = 4; i + 16 <= bytes.length; i++) {
      if (bytes[i] !== 0x69 || bytes[i + 1] !== 0x73 || bytes[i + 2] !== 0x70 || bytes[i + 3] !== 0x65) continue;
      const width = dv.getUint32(i + 8);
      const height = dv.getUint32(i + 12);
      if (width > 0 && height > 0 && width < 100000 && height < 100000 && (!best || width * height > best.width * best.height)) best = { width, height };
    }
    return best;
  }
  if (kind === 'jpeg') {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        i += 2;
        continue;
      }
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
      }
      i += 2 + len;
    }
  }
  return null;
}

/**
 * The share of pixels that are marked against the page's own background (its most common grey): darker than it by more than 40,
 * or lighter when the background is dark.
 * A grey scanner background is the page's own background, so it does not count as ink.
 * This test is our own design (C4). No source gives a threshold.
 */
export function inkShare(img: RawImage): number {
  const { g } = grayFit(img, 600);
  const hist = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.max(0, Math.min(255, Math.round(g[i])))]++;
  // The background is the grey with the most pixels, taken over a 9 level window to ignore noise.
  let best = 0;
  let bestSum = -1;
  for (let c = 0; c < 256; c++) {
    let sum = 0;
    for (let k = -4; k <= 4; k++) {
      const j = c + k;
      if (j >= 0 && j <= 255) sum += hist[j];
    }
    if (sum > bestSum) {
      bestSum = sum;
      best = c;
    }
  }
  // Ink is darker than light paper, and lighter than a dark background. A pure white scanner margin around grey paper is
  // neither, so it is not counted.
  let ink = 0;
  const darkBackground = best < 128;
  for (let i = 0; i < g.length; i++) if (darkBackground ? g[i] - best > 40 : best - g[i] > 40) ink++;
  return ink / g.length;
}

export function testBlankImage(img: RawImage, s: Settings, page: number): TestResult {
  const share = inkShare(img);
  const data = { inkShare: Math.round(share * 100000) / 100000, threshold: s.blankInkShare };
  if (share < s.blankInkShare) return { id: 'T4', status: 'fail', reason: `Page ${page} is blank`, page, data };
  return { id: 'T4', status: 'pass', reason: `Page ${page} has content`, page, data };
}
