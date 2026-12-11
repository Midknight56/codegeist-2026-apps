// Bundles tools/check-pull-request.ts into one file with no packages to install: tools/check-pull-request.mjs.
// A team copies that one file into its pipeline. Run: npm run build:pr-check
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [join(root, 'tools', 'check-pull-request.ts')],
  bundle: true, platform: 'node', format: 'esm', target: 'node20',
  outfile: join(root, 'tools', 'check-pull-request.mjs'),
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
});
