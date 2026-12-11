import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * The gate of a self test web trigger. A web trigger address is public and Forge checks nobody, so the caller must send the secret in a
 * request header (never in the address, where logs keep it). The secret is an encrypted environment variable. Both sides are hashed first so
 * the two buffers have one length, and compared in constant time. With no secret set, or a short one, nobody gets in.
 */
export function selftestAllowed(headers: Record<string, string[] | string | undefined> | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 16) return false;
  const raw = headers?.['x-selftest-key'] ?? headers?.['X-Selftest-Key'];
  const given = Array.isArray(raw) ? raw[0] : raw;
  if (typeof given !== 'string' || given.length === 0) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(secret).digest();
  return timingSafeEqual(a, b);
}

/** The projects a self test may touch: the comma list in SELFTEST_PROJECTS, nothing by default. */
export function selftestProject(requested: string | undefined, allowed: string | undefined): string | null {
  const list = (allowed ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
  const want = (requested ?? list[0] ?? '').trim().toUpperCase();
  return want && list.includes(want) ? want : null;
}
