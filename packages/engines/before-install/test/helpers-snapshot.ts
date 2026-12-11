import { writeTgz, readTgz } from '../src';
import type { Snapshot } from '../src';

/** A snapshot of a package made of these files, as the registry reader would give it. */
export async function snapshotOf(files: Record<string, string>): Promise<Snapshot> {
  const archive = await readTgz(await writeTgz(files));
  const pj = JSON.parse(files['package.json']);
  return { name: pj.name, version: pj.version, record: pj, files: archive.files, notes: [], osv: [], depKnown: {} };
}
