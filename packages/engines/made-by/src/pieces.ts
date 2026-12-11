// App storage holds about 240 KiB in one value, so a long list is kept as several pieces.
import type { Build } from './types';

export const PIECE_BYTES = 180_000;
const size = (x: unknown): number => new TextEncoder().encode(JSON.stringify(x)).length;

/** Cuts a list into pieces that each fit. An empty list is one empty piece. */
export function toPieces<T>(items: T[]): T[][] {
  const out: T[][] = [[]];
  let used = 2;
  for (const item of items) {
    const n = size(item) + 1;
    if (used + n > PIECE_BYTES && out[out.length - 1].length) { out.push([]); used = 2; }
    out[out.length - 1].push(item);
    used += n;
  }
  return out;
}

/** A build with a very long file list becomes several entries of the same name. */
export function splitBuilds(builds: Build[]): Build[] {
  return builds.flatMap((b) => {
    if (size(b) <= PIECE_BYTES / 2) return [b];
    const out: Build[] = [];
    let files: string[] = [];
    let used = 0;
    for (const f of b.files) {
      const n = size(f) + 1;
      if (used + n > PIECE_BYTES / 2 && files.length) { out.push({ name: b.name, files }); files = []; used = 0; }
      files.push(f);
      used += n;
    }
    out.push({ name: b.name, files });
    return out;
  });
}

export function joinBuilds(parts: Build[]): Build[] {
  const out: Build[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.name === p.name) out[out.length - 1] = { name: p.name, files: [...last.files, ...p.files] };
    else out.push(p);
  }
  return out;
}
