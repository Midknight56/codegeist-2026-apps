// Writes build.json for the build step check: the example game's build 0.41 (STOP) or 0.42 (CLEAR), from the engine.
// Run from the repo root: node docs/evidence/made-by/make-build-json.mjs <out folder> [0.41|0.42]
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const out = resolve(process.argv[2] ?? '.');
const which = process.argv[3] ?? '0.41';
const work = mkdtempSync(join(tmpdir(), 'build-json-'));
try {
  const bundle = join(work, 'engine.mjs');
  await build({ entryPoints: [resolve('packages/engines/made-by/src/index.ts')], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error' });
  const engine = await import(pathToFileURL(bundle).href);
  const sample = engine.buildSample();
  const b = sample.builds?.find((x) => x.name === which) ?? sample.record.builds.find((x) => x.name === which);
  if (!b) throw new Error(`no build ${which} in the example game`);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'build.json'), JSON.stringify({ game: 'Lanternfall', build: which, files: b.files.join('\n') }));
  console.log(`build.json: game Lanternfall, build ${which}, ${b.files.length} files, in ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
