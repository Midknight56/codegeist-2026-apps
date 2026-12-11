import { writeTgz, type Snapshot, type VersionRecord } from '../src';

const enc = (s: string) => new TextEncoder().encode(s);
export function snap(files: Record<string, string | Uint8Array>, record: Partial<VersionRecord> & { name?: string; version?: string } = {}, extra: Partial<Snapshot> = {}): Snapshot {
  const m = new Map<string, Uint8Array>();
  for (const [k, v] of Object.entries(files)) m.set(k, typeof v === 'string' ? enc(v) : v);
  const { name = 'pkg', version = '1.0.0', ...rec } = record;
  const pj = files['package.json'];
  const parsed = typeof pj === 'string' ? JSON.parse(pj) : {};
  return { name, version, record: { scripts: parsed.scripts, dependencies: parsed.dependencies, ...rec }, files: m, notes: [], fingerprint: `sha512-${name}-${version}`, ...extra };
}
export const PJ = (o: Record<string, unknown> = {}) => JSON.stringify({ name: 'pkg', version: '1.0.0', ...o }, null, 2);
export { writeTgz };
