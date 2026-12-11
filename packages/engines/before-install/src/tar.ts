// The archive reader: a package file (.tgz) is read in memory, as text and bytes. Nothing in it is ever run.
// Limits (plan 6.1): 20 MB packed, 100 MB unpacked, 5,000 files. Over a limit: "too large to read here".

export const LIMITS = { packedBytes: 20 * 1024 * 1024, unpackedBytes: 100 * 1024 * 1024, files: 5000 };

export class ArchiveError extends Error {
  constructor(public kind: 'too_large' | 'broken' | 'not_archive', message: string) {
    super(message);
    this.name = 'ArchiveError';
  }
}

export interface ArchiveFiles {
  /** path inside the package, without the top folder ("package/index.js" becomes "index.js") */
  files: Map<string, Uint8Array>;
  /** what was skipped and why, shown on screen */
  notes: string[];
}

async function gunzip(bytes: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  if (bytes.length < 18 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new ArchiveError('not_archive', 'This is not a package file: it does not start like a gzip file.');
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new ArchiveError('too_large', `Too large to read here: more than ${Math.round(maxBytes / 1048576)} MB once unpacked.`);
      }
      chunks.push(value);
    }
  } catch (e) {
    if (e instanceof ArchiveError) throw e;
    throw new ArchiveError('broken', `The package file is damaged (${(e as Error).message}).`);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  chunks.length = 0; // the pieces are not needed again: one copy of the unpacked bytes stays in memory
  return out;
}

const text = (b: Uint8Array) => new TextDecoder().decode(b).replace(/\0.*$/s, '');
/** A tar number is plain octal digits. Anything else (a sign, letters, a digit over 7) is NaN, so it is refused, never guessed. */
const octal = (b: Uint8Array): number => {
  const t = text(b).trim();
  if (t === '') return 0;
  return /^[0-7]{1,12}$/.test(t) ? parseInt(t, 8) : NaN;
};

const META_MAX = 64 * 1024; // a long name or an extended header is never longer than this
const NOTES_MAX = 50;
const PATH_MAX = 1024;
const cut = (t: string, n = 200) => (t.length > n ? `${t.slice(0, n)}...` : t);
/** The path record of an extended (PAX) header, read one line at a time: "<length> path=<name>". Linear, no backtracking. */
function paxPath(body: Uint8Array): string | null {
  let found: string | null = null;
  for (const line of new TextDecoder().decode(body).split('\n')) {
    const sp = line.indexOf(' ');
    if (sp < 1 || sp > 10 || !/^[0-9]+$/.test(line.slice(0, sp))) continue;
    if (line.startsWith('path=', sp + 1)) found = line.slice(sp + 6);
  }
  return found;
}

export async function readTgz(bytes: Uint8Array, limits = LIMITS): Promise<ArchiveFiles> {
  if (bytes.length > limits.packedBytes) throw new ArchiveError('too_large', `Too large to read here: ${(bytes.length / 1048576).toFixed(1)} MB packed, the limit is ${Math.round(limits.packedBytes / 1048576)} MB.`);
  const tar = await gunzip(bytes, limits.unpackedBytes);
  if (tar.length < 512) throw new ArchiveError('broken', 'The package file is damaged: it is shorter than one header.');
  const files = new Map<string, Uint8Array>();
  const notes: string[] = [];
  let skipped = 0;
  const skip = (t: string) => { if (notes.length < NOTES_MAX) notes.push(cut(t)); else skipped++; };
  let p = 0;
  let longName: string | null = null;
  let extPath: string | null = null;
  let seen = 0; // every folder, link and file counts, so 200,000 empty entries are refused like 200,000 files
  let headers = 0;
  while (p + 512 <= tar.length) {
    const h = tar.subarray(p, p + 512);
    if (h.every((x) => x === 0)) break;
    const sum = h.reduce((s, x, i) => s + (i >= 148 && i < 156 ? 32 : x), 0);
    if (sum !== octal(h.subarray(148, 156))) throw new ArchiveError('broken', 'The package file is damaged: a header does not match its check value.');
    if (++headers > limits.files * 2) throw new ArchiveError('too_large', `Too large to read here: more than ${(limits.files * 2).toLocaleString('en-US')} entries.`);
    const size = octal(h.subarray(124, 136));
    if (!Number.isSafeInteger(size) || size < 0) throw new ArchiveError('broken', 'The package file is damaged: a file size is not a number.');
    const type = String.fromCharCode(h[156] || 48);
    let name = text(h.subarray(0, 100));
    const prefix = text(h.subarray(345, 500));
    if (prefix && text(h.subarray(257, 262)) === 'ustar') name = `${prefix}/${name}`;
    p += 512;
    if (p + size > tar.length) throw new ArchiveError('broken', 'The package file is damaged: it ends inside a file.');
    const body = tar.subarray(p, p + size);
    p += Math.ceil(size / 512) * 512;
    if (type === 'L' || type === 'x') {
      if (size > META_MAX) throw new ArchiveError('broken', 'The package file is damaged: a name header is far too long.');
      if (type === 'L') longName = text(body); else extPath = paxPath(body);
      continue;
    }
    if (type === 'g') continue;
    const full = longName ?? extPath ?? name;
    longName = null;
    extPath = null;
    seen++;
    if (seen > limits.files) throw new ArchiveError('too_large', `Too large to read here: more than ${limits.files.toLocaleString('en-US')} files.`);
    if (type === '5') continue; // a folder
    if (type !== '0') { skip(`Skipped ${cut(full, 120)}: it is a link or a special file, and links are never followed.`); continue; }
    // the path is checked as it was sent, BEFORE the top folder is dropped
    const raw = full.split('/').filter((x) => x && x !== '.');
    if (full.startsWith('/') || full.includes('\\') || raw.includes('..') || raw.length < 2) { skip(`Skipped ${cut(full, 120)}: a path that leaves the package.`); continue; }
    raw.shift(); // the top folder ("package")
    const path = raw.join('/');
    if (path.length > PATH_MAX) { skip(`Skipped ${cut(path, 120)}: the path is far too long.`); continue; }
    files.set(path, body); // a view of the unpacked bytes: no second copy
  }
  if (skipped) notes.push(`${skipped.toLocaleString('en-US')} more skipped.`);
  return { files, notes };
}

// ---- writer (used by the sample and the tests only) ----
function header(name: string, size: number, type = '0'): Uint8Array {
  const h = new Uint8Array(512);
  const put = (s: string, at: number, max: number) => { const b = new TextEncoder().encode(s); h.set(b.subarray(0, max), at); };
  if (new TextEncoder().encode(name).length > 100) throw new Error(`Name too long for this writer: ${name}`);
  put(name, 0, 100);
  put('0000644\0', 100, 8); put('0000000\0', 108, 8); put('0000000\0', 116, 8);
  put(`${size.toString(8).padStart(11, '0')}\0`, 124, 12);
  put('00000000000\0', 136, 12);
  put('        ', 148, 8);
  h[156] = type.charCodeAt(0);
  put('ustar\0', 257, 6); put('00', 263, 2);
  const sum = h.reduce((s, x) => s + x, 0);
  put(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8);
  return h;
}

export async function writeTgz(files: Record<string, string | Uint8Array>, top = 'package'): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  for (const [name, data] of Object.entries(files)) {
    const body = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    parts.push(header(`${top}/${name}`, body.length), body, new Uint8Array((512 - (body.length % 512)) % 512));
  }
  parts.push(new Uint8Array(1024));
  const tar = new Uint8Array(parts.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of parts) { tar.set(b, o); o += b.length; }
  const gz = new Blob([tar]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(gz).arrayBuffer());
}
