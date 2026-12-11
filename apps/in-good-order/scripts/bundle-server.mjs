// Bundles the server code (src/index.ts and everything it imports from our packages) into one plain JavaScript file,
// so Forge's own bundler only sees JavaScript. The @forge packages stay outside: Forge adds them itself.
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
await build({
  // SELFTEST=1 builds the development entry that also exports the self test. The default build does not contain it.
  entryPoints: [join(here, process.env.SELFTEST === '1' ? '../src/index.selftest.ts' : '../src/index.ts')],
  outfile: join(here, '../src/server.js'),
  bundle: true,
  platform: 'node',
  target: 'es2020',
  format: 'cjs',
  external: ['pdfjs-dist/*'],
  logLevel: 'info',
});
