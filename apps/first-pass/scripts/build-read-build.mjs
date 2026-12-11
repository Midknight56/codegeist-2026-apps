// Bundles tools/read-build.ts into one file with no packages to install: tools/read-build.mjs. Run: npm run build:read-build
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [join(root, 'tools', 'read-build.ts')],
  bundle: true, platform: 'node', format: 'esm', target: 'node20',
  outfile: join(root, 'tools', 'read-build.mjs'),
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
});
