// Bundles the resolver (server/index.ts) with the engine, the kit and the Forge packages into src/index.js (one CommonJS file).
// Forge's own bundler then packs src/index.js. No "type": "module" in this app, on purpose.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [join(root, 'server', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  outfile: join(root, 'src', 'index.js'),
  logLevel: 'info',
});
