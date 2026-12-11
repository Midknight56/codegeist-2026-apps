// Checks a real update from the saved registry copies, with the app's own engine, and prints what it found: yargs 17.7.3
// to 18.0.0 and esbuild 0.25.11 to 0.25.12. Nothing is run; the package files are only read.
// Usage: npx vite-node apps/before-install/tools/real-update-run.ts
import { readFileSync } from 'node:fs';
import { analyse, readTgz } from '../../../packages/engines/before-install/src';

const dir = new URL('../../../packages/engines/before-install/test/saved/', import.meta.url);
const load = async (name: string, version: string) => {
  const record = JSON.parse(readFileSync(new URL(`${name}-${version}.json`, dir), 'utf8'));
  const a = await readTgz(new Uint8Array(readFileSync(new URL(`${name}-${version}.tgz`, dir))));
  return { name, version, record, files: a.files, notes: a.notes, fingerprint: record.dist.integrity as string };
};
for (const [name, from, to] of [['yargs', '17.7.3', '18.0.0'], ['esbuild', '0.25.11', '0.25.12']] as const) {
  const [cur, prev] = [await load(name, to), await load(name, from)];
  const c = analyse(cur as any, prev as any);
  const code = [...(cur.files as Map<string, Uint8Array>).entries()].filter(([path]) => /\.(js|cjs|mjs|json|ts)$/.test(path));
  const lines = code.reduce((n, [, bytes]) => n + new TextDecoder().decode(bytes).split('\n').length - 1, 0);
  console.log(`${c.line} (${c.counts.found} found, ${c.counts.newFound} new, ${c.counts.info} file-list notes not counted). The package holds ${code.length} code and data files with ${lines} lines.`);
  for (const f of c.findings) console.log(`  ${f.isNew ? 'NEW ' : 'old '} ${f.rule} ${f.file}${f.line ? `:${f.line}` : ''}  ${f.text.slice(0, 90)}`);
}
