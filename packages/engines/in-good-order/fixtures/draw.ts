import { glyph, GLYPH_H, GLYPH_W } from './font';
import type { RawImage } from '../src/types';

/** A small seeded random number generator, so every test file is the same on every run. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newImage(width: number, height: number, rgb: [number, number, number]): RawImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = rgb[0];
    data[i * 4 + 1] = rgb[1];
    data[i * 4 + 2] = rgb[2];
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

export interface DocSpec {
  width: number;
  height: number;
  lines: string[];
  bg?: [number, number, number];
  ink?: [number, number, number];
  /** Pixel size of one font dot. The text is 7 dots tall. */
  scale?: number;
  margin?: number;
  /** Seed for noise and lighting. */
  seed?: number;
  /** Camera softness (Gaussian sigma in pixels). A phone photo is never perfectly sharp. */
  blur?: number;
  /** Noise strength, 0 to 40. */
  noise?: number;
  /** Lighting gradient strength, 0 to 0.5 (a shadow over one side). */
  shade?: number;
}

export function drawDocument(spec: DocSpec): RawImage {
  const { width, height } = spec;
  const bg = spec.bg ?? [250, 250, 248];
  const ink = spec.ink ?? [25, 25, 30];
  const s = spec.scale ?? 3;
  const margin = spec.margin ?? Math.round(width * 0.08);
  const img = newImage(width, height, bg);
  let y = margin;
  for (const line of spec.lines) {
    let x = margin;
    for (const ch of line) {
      const rows = glyph(ch);
      for (let r = 0; r < GLYPH_H; r++) {
        for (let c = 0; c < GLYPH_W; c++) {
          if (rows[r] & (1 << (GLYPH_W - 1 - c))) fillRect(img, x + c * s, y + r * s, s, s, ink);
        }
      }
      x += (GLYPH_W + 1) * s;
      if (x > width - margin) break;
    }
    y += Math.round(GLYPH_H * s * 1.9);
    if (y > height - margin) break;
  }
  let out = img;
  if (spec.blur && spec.blur > 0) out = gaussianBlur(out, spec.blur);
  const rnd = rng(spec.seed ?? 1);
  if (spec.shade) applyShade(out, spec.shade);
  if (spec.noise) addNoise(out, spec.noise, rnd);
  return out;
}

function fillRect(img: RawImage, x: number, y: number, w: number, h: number, rgb: [number, number, number]): void {
  for (let yy = Math.max(0, y); yy < Math.min(img.height, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(img.width, x + w); xx++) {
      const i = (yy * img.width + xx) * 4;
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
    }
  }
}

export function gaussianBlur(src: RawImage, sigma: number): RawImage {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel: number[] = [];
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(v);
    sum += v;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  const { width, height } = src;
  const tmp = new Float32Array(width * height * 3);
  const out: RawImage = { width, height, data: new Uint8ClampedArray(src.data.length) };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let ch = 0; ch < 3; ch++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const xx = Math.min(width - 1, Math.max(0, x + k));
          acc += src.data[(y * width + xx) * 4 + ch] * kernel[k + radius];
        }
        tmp[(y * width + x) * 3 + ch] = acc;
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let ch = 0; ch < 3; ch++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const yy = Math.min(height - 1, Math.max(0, y + k));
          acc += tmp[(yy * width + x) * 3 + ch] * kernel[k + radius];
        }
        out.data[(y * width + x) * 4 + ch] = acc;
      }
      out.data[(y * width + x) * 4 + 3] = 255;
    }
  }
  return out;
}

function gauss(rnd: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rnd();
  while (v === 0) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function addNoise(img: RawImage, strength: number, rnd: () => number): void {
  for (let i = 0; i < img.width * img.height; i++) {
    const n = gauss(rnd) * strength;
    img.data[i * 4] += n;
    img.data[i * 4 + 1] += n;
    img.data[i * 4 + 2] += n;
  }
}

export function applyShade(img: RawImage, strength: number): void {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const f = 1 - strength * (x / img.width);
      const i = (y * img.width + x) * 4;
      img.data[i] *= f;
      img.data[i + 1] *= f;
      img.data[i + 2] *= f;
    }
  }
}

export function crop(img: RawImage, x: number, y: number, w: number, h: number): RawImage {
  const out: RawImage = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const si = ((y + yy) * img.width + (x + xx)) * 4;
      const di = (yy * w + xx) * 4;
      for (let k = 0; k < 4; k++) out.data[di + k] = img.data[si + k];
    }
  }
  return out;
}

/** Bilinear resize, for making near copies. */
export function resize(img: RawImage, w: number, h: number): RawImage {
  const out: RawImage = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  for (let y = 0; y < h; y++) {
    const sy = Math.min(img.height - 1, (y + 0.5) * (img.height / h) - 0.5);
    const y0 = Math.max(0, Math.floor(sy));
    const y1 = Math.min(img.height - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < w; x++) {
      const sx = Math.min(img.width - 1, (x + 0.5) * (img.width / w) - 0.5);
      const x0 = Math.max(0, Math.floor(sx));
      const x1 = Math.min(img.width - 1, x0 + 1);
      const fx = sx - x0;
      for (let k = 0; k < 4; k++) {
        const a = img.data[(y0 * img.width + x0) * 4 + k] * (1 - fx) + img.data[(y0 * img.width + x1) * 4 + k] * fx;
        const b = img.data[(y1 * img.width + x0) * 4 + k] * (1 - fx) + img.data[(y1 * img.width + x1) * 4 + k] * fx;
        out.data[(y * w + x) * 4 + k] = a * (1 - fy) + b * fy;
      }
    }
  }
  return out;
}

export function brighten(img: RawImage, factor: number): RawImage {
  const out: RawImage = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
  for (let i = 0; i < img.width * img.height; i++) {
    for (let k = 0; k < 3; k++) out.data[i * 4 + k] = img.data[i * 4 + k] * factor;
  }
  return out;
}
