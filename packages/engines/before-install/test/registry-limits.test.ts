import { describe, expect, it } from 'vitest';
import { createRegistry } from '../src';

const URL_OK = 'https://registry.npmjs.org/big/-/big-1.0.0.tgz';
/** a download that gives 1 MB at a time, as long as it is asked, and says how many times it was asked */
function endless(total: number, headers: Record<string, string> = {}) {
  const state = { pulls: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(c) { state.pulls++; if (state.pulls * 1048576 > total) { c.close(); return; } c.enqueue(new Uint8Array(1048576)); },
    cancel() { state.cancelled = true; },
  });
  const fetch = (async () => new Response(body, { status: 200, headers })) as unknown as typeof globalThis.fetch;
  return { state, fetch };
}

describe('the package file is read as a stream and cut at the limit', () => {
  it('no Content-Length: stops near 20 MB, never reads the 200 MB', async () => {
    const { state, fetch } = endless(200 * 1048576);
    await expect(createRegistry({ fetch }).tarball(URL_OK)).rejects.toMatchObject({ kind: 'too_large' });
    expect(state.pulls).toBeLessThan(26);
    expect(state.cancelled).toBe(true);
  });
  it('a Content-Length that says 1000 bytes but sends far more is cut the same way', async () => {
    const { state, fetch } = endless(200 * 1048576, { 'content-length': '1000' });
    await expect(createRegistry({ fetch }).tarball(URL_OK)).rejects.toMatchObject({ kind: 'too_large' });
    expect(state.pulls).toBeLessThan(26);
  });
  it('a Content-Length over the limit is refused before the first byte', async () => {
    const { state, fetch } = endless(200 * 1048576, { 'content-length': String(30 * 1048576) });
    await expect(createRegistry({ fetch }).tarball(URL_OK)).rejects.toMatchObject({ kind: 'too_large' });
    expect(state.pulls).toBeLessThanOrEqual(1); // a stream pulls one piece when it is made
  });
  it('a file under the limit is returned whole', async () => {
    const { fetch } = endless(3 * 1048576 - 1);
    const b = await createRegistry({ fetch }).tarball(URL_OK);
    expect(b.length).toBeGreaterThanOrEqual(2 * 1048576);
    expect(b.length).toBeLessThanOrEqual(3 * 1048576);
  });
});
