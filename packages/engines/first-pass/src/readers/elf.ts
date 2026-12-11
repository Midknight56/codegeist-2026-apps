// ELF program header reader: the alignment of each LOAD segment (16 KB page rule).

export interface ElfInfo {
  ok: boolean;
  reason?: string;
  bits?: 32 | 64;
  machine?: 'arm64' | 'x86_64' | 'arm' | 'x86' | 'other';
  loads: { align: number; vaddr: number; memsz: number; offset: number }[];
  /** true when every LOAD segment has an alignment of at least 16 KB */
  aligned16k: boolean;
}

export const PAGE_16K = 0x4000;

export function readElf(b: Uint8Array): ElfInfo {
  const bad = (reason: string): ElfInfo => ({ ok: false, reason, loads: [], aligned16k: false });
  if (b.length < 64 || b[0] !== 0x7f || b[1] !== 0x45 || b[2] !== 0x4c || b[3] !== 0x46) return bad('Not an ELF file');
  if (b[5] !== 1) return bad('Big endian ELF is not read');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const bits = b[4] === 2 ? 64 : b[4] === 1 ? 32 : 0;
  if (!bits) return bad('Unknown ELF class');
  const m = dv.getUint16(0x12, true);
  const machine = m === 183 ? 'arm64' : m === 62 ? 'x86_64' : m === 40 ? 'arm' : m === 3 ? 'x86' : 'other';
  const phoff = bits === 64 ? Number(dv.getBigUint64(0x20, true)) : dv.getUint32(0x1c, true);
  const phentsize = dv.getUint16(bits === 64 ? 0x36 : 0x2a, true);
  const phnum = dv.getUint16(bits === 64 ? 0x38 : 0x2c, true);
  const minPh = bits === 64 ? 56 : 32;
  if (phentsize < minPh || phoff + phnum * phentsize > b.length) return bad('Invalid program header table');
  const loads: ElfInfo['loads'] = [];
  for (let i = 0; i < phnum; i++) {
    const p = phoff + i * phentsize;
    if (p + phentsize > b.length) return bad('Program headers run past the end of the file');
    if (dv.getUint32(p, true) !== 1) continue;
    if (bits === 64) {
      loads.push({
        offset: Number(dv.getBigUint64(p + 8, true)),
        vaddr: Number(dv.getBigUint64(p + 16, true)),
        memsz: Number(dv.getBigUint64(p + 40, true)),
        align: Number(dv.getBigUint64(p + 48, true)),
      });
    } else {
      loads.push({
        offset: dv.getUint32(p + 4, true),
        vaddr: dv.getUint32(p + 8, true),
        memsz: dv.getUint32(p + 20, true),
        align: dv.getUint32(p + 28, true),
      });
    }
  }
  return { ok: true, bits, machine, loads, aligned16k: loads.length > 0 && loads.every((l) => l.align >= PAGE_16K) };
}

/** Builds a tiny ELF64 file with the given LOAD alignments. For test files. */
export function makeElf(opts: { machine?: 'arm64' | 'x86_64'; aligns: number[]; pad?: number }): Uint8Array {
  const n = opts.aligns.length;
  const size = 64 + n * 56 + (opts.pad ?? 64);
  const b = new Uint8Array(size);
  const dv = new DataView(b.buffer);
  b.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1], 0);
  dv.setUint16(0x10, 3, true);
  dv.setUint16(0x12, opts.machine === 'x86_64' ? 62 : 183, true);
  dv.setUint32(0x14, 1, true);
  dv.setBigUint64(0x20, 64n, true);
  dv.setUint16(0x34, 64, true);
  dv.setUint16(0x36, 56, true);
  dv.setUint16(0x38, n, true);
  opts.aligns.forEach((a, i) => {
    const p = 64 + i * 56;
    dv.setUint32(p, 1, true);
    dv.setUint32(p + 4, 5, true);
    dv.setBigUint64(p + 8, BigInt(i * 0x1000), true);
    dv.setBigUint64(p + 16, BigInt(i * 0x4000), true);
    dv.setBigUint64(p + 32, 0x100n, true);
    dv.setBigUint64(p + 40, 0x100n, true);
    dv.setBigUint64(p + 48, BigInt(a), true);
  });
  return b;
}
