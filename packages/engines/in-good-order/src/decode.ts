// Pure JavaScript picture decoder for the server side and for tests. Not exported from index.ts: the browser
// passes its own canvas decoder, and these libraries should not enter the browser bundle.
import * as jpegNs from 'jpeg-js';
import * as pngNs from 'pngjs';
import type { RawImage } from './types';
import { sniffKind } from './sniff';

const jpeg: any = (jpegNs as any).default ?? jpegNs;
const PNG: any = (pngNs as any).PNG ?? (pngNs as any).default?.PNG;

/** Decode a JPEG or PNG to pixels. Null when the file cannot be decoded. */
export async function decodeImage(bytes: Uint8Array): Promise<RawImage | null> {
  try {
    const kind = sniffKind(bytes);
    if (kind === 'jpeg') {
      const out = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 700 });
      return { width: out.width, height: out.height, data: new Uint8ClampedArray(out.data.buffer, out.data.byteOffset, out.data.byteLength) };
    }
    if (kind === 'png') {
      const out = PNG.sync.read(Buffer.from(bytes));
      return { width: out.width, height: out.height, data: new Uint8ClampedArray(out.data.buffer, out.data.byteOffset, out.data.byteLength) };
    }
  } catch {
    return null;
  }
  return null;
}
