// Bundles the Custom UI into static/ui/build (one script, one style sheet, one page).
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'ui');
// `--preview <folder>` builds a local copy with a stub in place of the Forge bridge, for screenshots.
const pi = process.argv.indexOf('--preview');
const preview = pi > -1 ? process.argv[pi + 1] : null;
const out = preview ?? join(root, 'build');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [join(root, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  outfile: join(out, 'main.js'),
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: preview ? { '@forge/bridge': join(dirname(fileURLToPath(import.meta.url)), 'bridge-stub.mjs') } : {},
  logLevel: 'info',
});
// the PDF reader is large, so it is a file of its own that loads only when a PDF is added
await build({ entryPoints: [join(root, 'src', 'pdf-entry.ts')], bundle: true, minify: true, format: 'iife', target: 'es2022', outfile: join(out, 'pdf-reader.js'), logLevel: 'info' });
cpSync(join(root, 'index.html'), join(out, 'index.html'));
cpSync(join(root, 'icon.svg'), join(out, 'icon.svg'));
