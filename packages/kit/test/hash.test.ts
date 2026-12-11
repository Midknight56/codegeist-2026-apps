import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/files/hash';

describe('sha256Hex', () => {
  it('matches known NIST SHA-256 test vectors', async () => {
    expect(await sha256Hex(new Uint8Array(0))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );

    const abc = new TextEncoder().encode('abc');
    expect(await sha256Hex(abc)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('hashes only the subarray slice when given a Uint8Array view', async () => {
    const full = new TextEncoder().encode('XXabcYY');
    const slice = full.subarray(2, 5);
    expect(await sha256Hex(slice)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
