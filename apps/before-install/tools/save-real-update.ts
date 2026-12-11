// Saves the registry record and the package file of two real versions, so a picture of a real update can be made with no
// network (the same kind of saved copy the engine's tests read). Usage: npx vite-node tools/save-real-update.ts <name> <version> [<cache folder>]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRegistry } from '../../../packages/engines/before-install/src';

const [name, version, cache] = process.argv.slice(2);
const kept: typeof fetch = async (input, init) => {
  if (!cache) return fetch(input, init);
  const key = createHash('sha256').update(`${String(input)} ${(init?.headers as Record<string, string> | undefined)?.Accept ?? ''} ${String(init?.body ?? '')}`).digest('hex');
  const meta = JSON.parse(fs.readFileSync(path.join(cache, `${key}.meta`), 'utf8'));
  return new Response(fs.readFileSync(path.join(cache, key)), { status: meta.status, headers: { 'content-type': meta.type ?? '' } });
};
const reg = createRegistry({ fetch: kept });
const record = await reg.record(name, version);
const folder = path.join(__dirname, '../../../packages/engines/before-install/test/saved');
const base = `${name.replace('/', '__')}-${version}`;
fs.writeFileSync(path.join(folder, `${base}.json`), JSON.stringify(record));
fs.writeFileSync(path.join(folder, `${base}.tgz`), await reg.tarball(record.dist!.tarball!));
console.log(base, fs.statSync(path.join(folder, `${base}.tgz`)).size);
