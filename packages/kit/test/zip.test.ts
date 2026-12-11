import { describe, expect, it } from 'vitest';
import { zipEntries, zipEntry } from '../src/files/zip';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  await writer.write(copy);
  await writer.close();
  const chunks: Uint8Array[] = [];
  const reader = cs.readable.getReader();
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

interface ZipSpecEntry {
  name: string;
  data: Uint8Array;
  method: 0 | 8;
  fakeUncompressedSize?: number;
}

async function buildZip(entries: ZipSpecEntry[]): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const compressed =
      entry.method === 8 ? await deflateRaw(entry.data) : entry.data;
    const crc = crc32(entry.data);
    const declaredSize = entry.fakeUncompressedSize ?? entry.data.byteLength;

    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, entry.method, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, compressed.byteLength, true);
    lv.setUint32(22, declaredSize, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const cdHeader = new Uint8Array(46 + nameBytes.byteLength);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, entry.method, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, compressed.byteLength, true);
    cv.setUint32(24, declaredSize, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint32(42, offset, true);
    cdHeader.set(nameBytes, 46);

    localParts.push(localHeader, compressed);
    cdParts.push(cdHeader);
    offset += localHeader.byteLength + compressed.byteLength;
  }

  const cdSize = cdParts.reduce((sum, p) => sum + p.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const all = [...localParts, ...cdParts, eocd];
  const totalLen = all.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of all) {
    out.set(part, pos);
    pos += part.byteLength;
  }
  return out;
}

describe('zip', () => {
  it('lists entries from central directory for Uint8Array and Blob', async () => {
    const enc = new TextEncoder();
    const hello = enc.encode('Hello stored world!');
    const repeated = enc.encode('deflate me '.repeat(100));

    const zipBytes = await buildZip([
      { name: 'hello.txt', data: hello, method: 0 },
      { name: 'dir/repeated.txt', data: repeated, method: 8 },
    ]);

    const fromBytes = await zipEntries(zipBytes);
    expect(fromBytes).toHaveLength(2);
    expect(fromBytes[0]).toMatchObject({
      name: 'hello.txt',
      size: hello.byteLength,
      compressedSize: hello.byteLength,
      offset: 0,
    });
    expect(fromBytes[1]).toMatchObject({
      name: 'dir/repeated.txt',
      size: repeated.byteLength,
    });
    expect(fromBytes[1].compressedSize).toBeLessThan(repeated.byteLength);
    expect(fromBytes[1].offset).toBeGreaterThan(0);

    const fromBlob = await zipEntries(new Blob([zipBytes]));
    expect(fromBlob).toEqual(fromBytes);
  });

  it('extracts stored and deflated entries and returns null when missing', async () => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const storedText = 'Plain stored payload';
    const deflatedText = 'Compressed payload '.repeat(50);

    const zipBytes = await buildZip([
      { name: 'a.txt', data: enc.encode(storedText), method: 0 },
      { name: 'b.txt', data: enc.encode(deflatedText), method: 8 },
    ]);

    const a = await zipEntry(zipBytes, 'a.txt', 1024);
    expect(a).not.toBeNull();
    expect(dec.decode(a!)).toBe(storedText);

    const b = await zipEntry(new Blob([zipBytes]), 'b.txt', 2048);
    expect(b).not.toBeNull();
    expect(dec.decode(b!)).toBe(deflatedText);

    expect(await zipEntry(zipBytes, 'missing.txt', 1024)).toBeNull();
  });

  it('enforces maxBytes on declared and actual inflated sizes', async () => {
    const enc = new TextEncoder();
    const big = enc.encode('A'.repeat(2000));

    const zipBytes = await buildZip([
      { name: 'honest.txt', data: big, method: 8 },
      { name: 'lying.txt', data: big, method: 8, fakeUncompressedSize: 10 },
    ]);

    expect(await zipEntry(zipBytes, 'honest.txt', 500)).toBeNull();
    expect(await zipEntry(zipBytes, 'lying.txt', 500)).toBeNull();

    const exact = await zipEntry(zipBytes, 'honest.txt', 2000);
    expect(exact?.byteLength).toBe(2000);
  });
});
