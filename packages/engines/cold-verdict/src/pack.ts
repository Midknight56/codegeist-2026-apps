// One stored value holds about 240 KiB. A longer logger file is squeezed (gzip) and kept whole, so it still counts
// toward its lot. A small file is kept as it is.
export const PACK_FROM = 200_000;
/** The longest squeezed file that is kept. */
export const PACKED_MAX = 220_000;
const TAG = 'gz1:';

async function through(bytes: Uint8Array, stream: unknown): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as unknown as ArrayBuffer]).stream().pipeThrough(stream as any));
  return new Uint8Array(await out.arrayBuffer());
}

export async function packText(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length <= PACK_FROM) return text;
  const z = await through(bytes, new CompressionStream('gzip'));
  let s = '';
  for (let i = 0; i < z.length; i += 0x8000) s += String.fromCharCode(...z.subarray(i, i + 0x8000));
  return TAG + btoa(s);
}

export async function unpackText(kept: string): Promise<string> {
  if (!kept.startsWith(TAG)) return kept;
  const bytes = Uint8Array.from(atob(kept.slice(TAG.length)), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')));
}
