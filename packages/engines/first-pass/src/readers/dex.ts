// Dex header: the method count.
export interface DexInfo { ok: boolean; methods: number; reason?: string }

export function readDex(b: Uint8Array): DexInfo {
  if (b.length < 0x70 || b[0] !== 0x64 || b[1] !== 0x65 || b[2] !== 0x78 || b[3] !== 0x0a) {
    return { ok: false, methods: 0, reason: 'Not a dex file' };
  }
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { ok: true, methods: dv.getUint32(0x58, true) };
}

/** Makes a dex-like file with a header and the given method count. For test files. */
export function makeDex(methods: number, extraText = ''): Uint8Array {
  const text = new TextEncoder().encode(extraText);
  const b = new Uint8Array(0x70 + text.length);
  b.set([0x64, 0x65, 0x78, 0x0a, 0x30, 0x33, 0x35, 0x00], 0);
  new DataView(b.buffer).setUint32(0x58, methods, true);
  new DataView(b.buffer).setUint32(0x24, 0x70, true);
  b.set(text, 0x70);
  return b;
}
