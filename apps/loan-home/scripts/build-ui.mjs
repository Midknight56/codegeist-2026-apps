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
  // VITE_LISTING=1 builds the Marketplace listing copy, which works in Jira only (tools/deploy-listing-bz.sh).
  define: { 'process.env.NODE_ENV': '"production"', __LISTING__: String(process.env.VITE_LISTING === '1') },
  alias: preview ? { '@forge/bridge': join(dirname(fileURLToPath(import.meta.url)), 'bridge-stub.mjs') } : {},
  logLevel: 'info',
});
cpSync(join(root, 'index.html'), join(out, 'index.html'));
cpSync(join(root, 'icon.svg'), join(out, 'icon.svg'));
