// Behaviour held here: the one file a team copies into its pipeline is built from the code as it is now.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

const app = path.join(__dirname, '..');

describe('tools/check-pull-request.mjs', () => {
  it('is what a build of the code gives now (npm run build:pr-check)', async () => {
    const out = await build({
      entryPoints: [path.join(app, 'tools', 'check-pull-request.ts')],
      absWorkingDir: app,
      bundle: true, platform: 'node', format: 'esm', target: 'node20', write: false,
      outfile: path.join(app, 'tools', 'check-pull-request.mjs'),
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
      logLevel: 'silent',
    });
    const flat = (text: string) => text.replace(/\r\n/g, '\n').replace(/^\s*\/\/ .*\n/gm, '');
    expect(flat(fs.readFileSync(path.join(app, 'tools', 'check-pull-request.mjs'), 'utf8'))).toBe(flat(out.outputFiles[0].text));
  });
});
