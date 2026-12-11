const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_EOCD_SEARCH = 22 + 65535;
const STREAM_CHUNK_SIZE = 65536;

interface InternalZipEntry {
  name: string;
  size: number;
  compressedSize: number;
  offset: number;
  method: number;
}

function fileSize(file: Blob | Uint8Array): number {
  return file instanceof Uint8Array ? file.byteLength : file.size;
}

async function readRange(
  file: Blob | Uint8Array,
  start: number,
  end: number,
): Promise<Uint8Array> {
  if (file instanceof Uint8Array) {
    return file.subarray(start, end);
  }
  const buffer = await file.slice(start, end).arrayBuffer();
  return new Uint8Array(buffer);
}

function streamRange(
  file: Blob | Uint8Array,
  start: number,
  end: number,
): ReadableStream<Uint8Array<ArrayBuffer>> {
  if (!(file instanceof Uint8Array)) {
    return file.slice(start, end).stream() as ReadableStream<Uint8Array<ArrayBuffer>>;
  }

  let cursor = start;
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (cursor >= end) {
        controller.close();
        return;
      }
      const next = Math.min(cursor + STREAM_CHUNK_SIZE, end);
      const copy = new Uint8Array(next - cursor);
      copy.set(file.subarray(cursor, next));
      cursor = next;
      controller.enqueue(copy);
    },
  });
}

async function readCentralDirectory(
  file: Blob | Uint8Array,
): Promise<InternalZipEntry[]> {
  const totalLen = fileSize(file);
  if (totalLen < 22) {
    throw new Error('Invalid ZIP: file is too small');
  }

  const tailLen = Math.min(totalLen, MAX_EOCD_SEARCH);
  const tail = await readRange(file, totalLen - tailLen, totalLen);
  const tailView = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);

  let eocdPos = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tailView.getUint32(i, true) === EOCD_SIGNATURE) {
      const commentLen = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLen === tail.byteLength) {
        eocdPos = i;
        break;
      }
    }
  }

  if (eocdPos === -1) {
    throw new Error('Invalid ZIP: end of central directory not found');
  }

  const entryCount = tailView.getUint16(eocdPos + 10, true);
  const cdSize = tailView.getUint32(eocdPos + 12, true);
  const cdOffset = tailView.getUint32(eocdPos + 16, true);

  if (cdOffset + cdSize > totalLen) {
    throw new Error('Invalid ZIP: central directory exceeds file length');
  }

  const cd = await readRange(file, cdOffset, cdOffset + cdSize);
  const cdView = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const decoder = new TextDecoder('utf-8');

  const entries: InternalZipEntry[] = [];
  let pos = 0;

  for (let i = 0; i < entryCount && pos + 46 <= cd.byteLength; i++) {
    if (cdView.getUint32(pos, true) !== CD_SIGNATURE) {
      throw new Error('Invalid ZIP: bad central directory entry signature');
    }
    const method = cdView.getUint16(pos + 10, true);
    const compressedSize = cdView.getUint32(pos + 20, true);
    const size = cdView.getUint32(pos + 24, true);
    const nameLen = cdView.getUint16(pos + 28, true);
    const extraLen = cdView.getUint16(pos + 30, true);
    const commentLen = cdView.getUint16(pos + 32, true);
    const offset = cdView.getUint32(pos + 42, true);

    const name = decoder.decode(cd.subarray(pos + 46, pos + 46 + nameLen));
    entries.push({ name, size, compressedSize, offset, method });

    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

export async function zipEntries(
  file: Blob | Uint8Array,
): Promise<{ name: string; size: number; compressedSize: number; offset: number }[]> {
  const entries = await readCentralDirectory(file);
  return entries.map(({ name, size, compressedSize, offset }) => ({
    name,
    size,
    compressedSize,
    offset,
  }));
}

async function inflateBounded(
  compressedStream: ReadableStream<Uint8Array<ArrayBuffer>>,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const ds = new DecompressionStream('deflate-raw');
  const reader = compressedStream.pipeThrough(ds).getReader();

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

export async function zipEntry(
  file: Blob | Uint8Array,
  name: string,
  maxBytes: number,
): Promise<Uint8Array | null> {
  if (maxBytes < 0) return null;

  const entries = await readCentralDirectory(file);
  const target = entries.find((entry) => entry.name === name);
  if (!target) return null;

  if (target.size > maxBytes) return null;

  const localHeader = await readRange(file, target.offset, target.offset + 30);
  if (localHeader.byteLength < 30) return null;

  const lv = new DataView(
    localHeader.buffer,
    localHeader.byteOffset,
    localHeader.byteLength,
  );
  if (lv.getUint32(0, true) !== LOCAL_SIGNATURE) return null;

  const localNameLen = lv.getUint16(26, true);
  const localExtraLen = lv.getUint16(28, true);
  const dataStart = target.offset + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + target.compressedSize;

  if (dataEnd > fileSize(file)) return null;

  if (target.method === 0) {
    if (target.compressedSize > maxBytes) return null;
    const raw = await readRange(file, dataStart, dataEnd);
    const out = new Uint8Array(raw.byteLength);
    out.set(raw);
    return out;
  }

  if (target.method === 8) {
    const stream = streamRange(file, dataStart, dataEnd);
    return inflateBounded(stream, maxBytes);
  }

  return null;
}
