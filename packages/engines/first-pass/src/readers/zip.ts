// Minimal zip reader on bytes. Reads the central directory only, then single entries on demand.
// Kept here on purpose: the 16 KB check needs the compression method and the data start offset,
// which @cg/kit zipEntries does not return.

export interface ZipEntry {
  name: string;
  size: number;
  compressedSize: number;
  method: number; // 0 stored, 8 deflate
  offset: number; // offset of the local header
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

/** A 64 bit number of the file as a plain number; a build is far below the size where that loses anything. */
const u64 = (b: Uint8Array, o: number) => u32(b, o) + u32(b, o + 4) * 2 ** 32;

export class ZipError extends Error {
  constructor(m: string) { super(m); this.name = 'ZipError'; }
}

export function zipEntries(bytes: Uint8Array): ZipEntry[] {
  const min = Math.max(0, bytes.length - 65557 - 1024);
  let eocd = -1;
  // The end record must fit, and its directory must lie before it. This skips an end signature inside a comment.
  for (let i = bytes.length - 22; i >= min; i--) {
    if (u32(bytes, i) !== 0x06054b50) continue;
    const commentLen = u16(bytes, i + 20);
    const cdSize = u32(bytes, i + 12);
    const cdOffset = u32(bytes, i + 16);
    const zip64 = cdOffset === 0xffffffff || cdSize === 0xffffffff || u16(bytes, i + 10) === 0xffff;
    if (i + 22 + commentLen <= bytes.length && (zip64 || cdOffset + cdSize <= i)) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('No zip directory found at the end of the file');
  let count = u16(bytes, eocd + 10);
  let cdSize = u32(bytes, eocd + 12);
  let cdOffset = u32(bytes, eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    // the 64 bit form: a locator just before the end record says where the larger end record is
    const loc = eocd - 20;
    const at = loc >= 0 && u32(bytes, loc) === 0x07064b50 ? u64(bytes, loc + 8) : -1;
    if (at < 0 || at + 56 > bytes.length || u32(bytes, at) !== 0x06064b50) throw new ZipError('The 64 bit zip directory is damaged');
    count = u64(bytes, at + 32);
    cdSize = u64(bytes, at + 40);
    cdOffset = u64(bytes, at + 48);
    if (count > 200_000 || cdOffset + cdSize > bytes.length) throw new ZipError('The 64 bit zip directory is damaged');
  }
  const out: ZipEntry[] = [];
  const dec = new TextDecoder();
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || u32(bytes, p) !== 0x02014b50) throw new ZipError('The zip directory is damaged');
    const method = u16(bytes, p + 10);
    let compressedSize = u32(bytes, p + 20);
    let size = u32(bytes, p + 24);
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    let offset = u32(bytes, p + 42);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    // values too large for their place stand in the extra field with id 1, in this order, and only the ones that need it
    for (let x = p + 46 + nameLen; x + 4 <= p + 46 + nameLen + extraLen; x += 4 + u16(bytes, x + 2)) {
      if (u16(bytes, x) !== 1) continue;
      let v = x + 4;
      if (size === 0xffffffff) { size = u64(bytes, v); v += 8; }
      if (compressedSize === 0xffffffff) { compressedSize = u64(bytes, v); v += 8; }
      if (offset === 0xffffffff) offset = u64(bytes, v);
    }
    out.push({ name, size, compressedSize, method, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** Offset in the file where the entry's data starts (after the local header). */
export function dataOffset(bytes: Uint8Array, e: ZipEntry): number {
  if (e.offset + 30 > bytes.length || u32(bytes, e.offset) !== 0x04034b50) throw new ZipError(`Local header of ${e.name} is damaged`);
  return e.offset + 30 + u16(bytes, e.offset + 26) + u16(bytes, e.offset + 28);
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  try {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) {
    throw new ZipError(`An entry could not be unpacked (${(e as Error).message})`);
  }
}

/** Returns the entry's bytes, or null when the entry is missing or larger than maxBytes. */
export async function zipEntry(
  bytes: Uint8Array,
  entries: ZipEntry[],
  name: string,
  maxBytes = 64 * 1024 * 1024,
): Promise<Uint8Array | null> {
  const e = entries.find((x) => x.name === name);
  if (!e || e.size > maxBytes) return null;
  const start = dataOffset(bytes, e);
  if (start + e.compressedSize > bytes.length) throw new ZipError(`Entry ${name} runs past the end of the file`);
  const raw = bytes.subarray(start, start + e.compressedSize);
  if (e.method === 0) return raw;
  if (e.method === 8) {
    const out = await inflateRaw(raw);
    if (out.length !== e.size) throw new ZipError(`Entry ${name} unpacked to ${out.length} bytes, not ${e.size}`);
    return out;
  }
  throw new ZipError(`Entry ${name} uses compression method ${e.method}, which is not read`);
}

/** The first `n` bytes of an entry, without unpacking the rest. For files whose start holds all we need (an ELF header). */
export async function zipEntryHead(bytes: Uint8Array, entries: ZipEntry[], name: string, n: number): Promise<Uint8Array | null> {
  const e = entries.find((x) => x.name === name);
  if (!e) return null;
  const start = dataOffset(bytes, e);
  if (start + e.compressedSize > bytes.length) throw new ZipError(`Entry ${name} runs past the end of the file`);
  const raw = bytes.subarray(start, start + e.compressedSize);
  if (e.method === 0) return raw.subarray(0, n);
  if (e.method !== 8) throw new ZipError(`Entry ${name} uses compression method ${e.method}, which is not read`);
  try {
    const reader = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    while (got < n) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
    }
    await reader.cancel().catch(() => {});
    const out = new Uint8Array(Math.min(got, n));
    let o = 0;
    for (const c of chunks) {
      const take = Math.min(c.length, out.length - o);
      out.set(c.subarray(0, take), o);
      o += take;
      if (o >= out.length) break;
    }
    return out;
  } catch (err) {
    throw new ZipError(`An entry could not be unpacked (${(err as Error).message})`);
  }
}

// ---- writer (used by the test file maker only) ----
function crc32(data: Uint8Array): number {
  let c: number;
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = (crc ^ data[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipInput {
  name: string;
  data: Uint8Array;
  /** store with the data start aligned to this many bytes (adds an extra field) */
  alignTo?: number;
}

/** Writes a zip with stored entries only. Small and plain: enough for test builds. */
export function writeZip(files: ZipInput[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  const push = (b: Uint8Array) => {
    chunks.push(b);
    pos += b.length;
  };
  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    let extra = 0;
    if (f.alignTo) {
      const base = pos + 30 + nameBytes.length;
      extra = (f.alignTo - (base % f.alignTo)) % f.alignTo;
    }
    const h = new Uint8Array(30 + nameBytes.length + extra);
    const dv = new DataView(h.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(8, 0, true);
    dv.setUint32(14, crc32(f.data), true);
    dv.setUint32(18, f.data.length, true);
    dv.setUint32(22, f.data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, extra, true);
    h.set(nameBytes, 30);
    const localOffset = pos;
    push(h);
    push(f.data);
    const c = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc32(f.data), true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, localOffset, true);
    c.set(nameBytes, 46);
    central.push(c);
  }
  const cdStart = pos;
  for (const c of central) push(c);
  const cdSize = pos - cdStart;
  const e = new Uint8Array(22);
  const ev = new DataView(e.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);
  push(e);
  const out = new Uint8Array(pos);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
