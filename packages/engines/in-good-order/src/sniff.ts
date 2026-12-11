import type { FileKind, TestResult } from './types';

/** The kind of a file, from its first bytes. The name is never trusted. */
export function sniffKind(bytes: Uint8Array): FileKind {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(1024, bytes.length)));
  if (head.includes('%PDF-')) return 'pdf';
  if (isHeic(bytes)) return 'heic';
  return 'other';
}

/** HEIC or HEIF, the photo format an iPhone uses by default: an "ftyp" box with one of its brands. */
const isHeic = (b: Uint8Array) => b.length > 12 && /^ftyp(heic|heix|hevc|hevx|heif|mif1|msf1)$/.test(new TextDecoder('latin1').decode(b.subarray(4, 12)));

/** T10: a kind we can read. */
export function t10(bytes: Uint8Array, _name: string): TestResult {
  const kind = sniffKind(bytes);
  if (kind === 'other') {
    return { id: 'T10', status: 'fail', reason: 'We cannot check this kind of file. Please send a PDF or a photo' };
  }
  return { id: 'T10', status: 'pass', reason: kind === 'pdf' ? 'A PDF' : kind === 'heic' ? 'An iPhone photo' : 'A photo', data: { kind } };
}
