import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import type { RawImage } from '../src/types';

export function encodePng(img: RawImage): Uint8Array {
  const png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
  return new Uint8Array(PNG.sync.write(png));
}

export function encodeJpeg(img: RawImage, quality = 85): Uint8Array {
  const raw = { width: img.width, height: img.height, data: Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength) };
  return new Uint8Array(jpeg.encode(raw, quality).data);
}
