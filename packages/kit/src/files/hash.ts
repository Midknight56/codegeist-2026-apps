export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const input = new Uint8Array(bytes.byteLength);
  input.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', input);
  const out = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < out.byteLength; i++) {
    hex += out[i].toString(16).padStart(2, '0');
  }
  return hex;
}
