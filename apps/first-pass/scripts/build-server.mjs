// Bundles the Rovo actions (server/rovo-forge.ts) with the engine and the kit into src/rovo.js (one CommonJS file).
// The screens' resolver stays in src/index.js.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [join(root, 'server', 'rovo-forge.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  outfile: join(root, 'src', 'rovo.js'),
  logLevel: 'info',
});
