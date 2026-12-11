// Run on a build machine: reads a build with the same readers as the desk and writes only its facts, as a file the Build check accepts.
//   node read-build.mjs app-release.apk > first-pass-facts.json
// The build file is read in memory and never leaves the machine. Bundle it with: npm run build:read-build
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { readApk, readIpa, readForgeManifest } from '../../../packages/engines/first-pass/src';
import { factsFileText } from '../static/desk/src/model';

const path = process.argv[2];
if (!path) { console.error('Use: node read-build.mjs <file.ipa | file.apk | file.aab | manifest.yml> > first-pass-facts.json'); process.exit(2); }
const name = basename(path);
const lower = name.toLowerCase();
try {
  const bytes = new Uint8Array(readFileSync(path));
  const facts = lower.endsWith('.ipa') ? { ios: await readIpa(bytes) }
    : lower.endsWith('.apk') || lower.endsWith('.aab') ? { android: await readApk(bytes) }
      : lower.endsWith('.yml') || lower.endsWith('.yaml') ? { forge: readForgeManifest(new TextDecoder().decode(bytes)) }
        : null;
  if (!facts) throw new Error('This file is not a build we can read: we read .ipa, .apk, .aab and manifest.yml.');
  process.stdout.write(factsFileText(name, facts));
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
