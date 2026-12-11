// Writes the three Pocket Garden sample build files. Made by our own code. No real app is used.
// Run: npx esbuild packages/engines/first-pass/tools/make-sample-builds.ts --bundle --platform=node --format=esm --outfile=.tmp-msb.mjs && node .tmp-msb.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';
import { ipaWithFaults, ipaClean, apkWithAds } from '../src/fixtures';

const dir = path.resolve(process.argv[2] ?? 'samples');
fs.mkdirSync(dir, { recursive: true });
const files: [string, Uint8Array][] = [
  ['pocket-garden-2.4.0.ipa', ipaWithFaults()],
  ['pocket-garden-2.4.0-clean.ipa', ipaClean()],
  ['pocket-garden-2.4.0.apk', apkWithAds()],
];
for (const [n, b] of files) {
  fs.writeFileSync(path.join(dir, n), b);
  console.log(n, b.length, 'bytes');
}
