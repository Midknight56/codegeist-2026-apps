import type { RawImage, Seen, Settings, TestResult } from './types';
import { boxResize, toGray } from './image';

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A 256 bit difference hash: the picture shrunk to 17 by 16 grey cells, each cell against its right neighbour. */
export function dHash(img: RawImage): string {
  const g = toGray(img);
  const small = boxResize(g, img.width, img.height, 17, 16);
  let bits = '';
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) bits += small[y * 17 + x] > small[y * 17 + x + 1] ? '1' : '0';
  }
  let hex = '';
  for (let i = 0; i < 256; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "7 Dec 2026" for an ISO time. */
export const dayOf = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

/** T7. The same bytes in the same request fail. The same bytes on another request are only noted. */
export function testSameFile(sha: string, seen: Seen[]): TestResult {
  const same = seen.find((s) => s.sha256 === sha && !s.requestKey);
  if (same) return { id: 'T7', status: 'fail', reason: `The same file as '${same.name}'` };
  const other = seen.find((s) => s.sha256 === sha && s.requestKey);
  if (other) {
    return { id: 'T7', status: 'pass', reason: 'Not a copy in this request', info: `Seen before: '${other.name}' on ${other.requestKey}${other.at ? `, checked ${dayOf(other.at)}` : ''}` };
  }
  return { id: 'T7', status: 'pass', reason: 'Not a copy of another file' };
}

/** T8. */
export function testNearPicture(hash: string, seen: Seen[], s: Settings): TestResult {
  let best: { name: string; d: number } | null = null;
  for (const o of seen) {
    if (!o.phash || o.requestKey) continue;
    const d = hamming(hash, o.phash);
    if (!best || d < best.d) best = { name: o.name, d };
  }
  if (best && best.d <= s.nearCopyMaxBits) {
    return { id: 'T8', status: 'fail', reason: `Almost the same picture as '${best.name}'`, data: { bits: best.d } };
  }
  return { id: 'T8', status: 'pass', reason: 'Not nearly the same as another picture', data: { bits: best ? best.d : -1 } };
}
