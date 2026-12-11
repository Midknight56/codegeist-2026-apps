// Adds or removes the self test web trigger in manifest.yml. The committed manifest has none: a production deploy must not hold one
// (tools/check-release.sh fails it). A development run does:   node scripts/dev-manifest.mjs on <key>   ...deploy...   node scripts/dev-manifest.mjs off <key>
// Usage: node scripts/dev-manifest.mjs on|off <webtrigger key>
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const manifest = join(dirname(fileURLToPath(import.meta.url)), '../manifest.yml');
const [mode, key] = process.argv.slice(2);
if (!['on', 'off'].includes(mode) || !key) throw new Error('Usage: dev-manifest.mjs on|off <webtrigger key>');
let lines = readFileSync(manifest, 'utf8').replace(/\r\n/g, '\n').split('\n');
// Remove every block between the markers, whole lines, markers included.
const kept = [];
let skipping = false;
for (const line of lines) {
  if (/^\s*# SELFTEST-BEGIN\s*$/.test(line)) { skipping = true; continue; }
  if (/^\s*# SELFTEST-END\s*$/.test(line)) { skipping = false; continue; }
  if (!skipping) kept.push(line);
}
lines = kept;
if (mode === 'on') {
  const at = lines.indexOf('  function:');
  if (at < 0) throw new Error('No "  function:" line in the manifest');
  lines.splice(at + 1, 0, '    # SELFTEST-BEGIN', '    - key: selftest', '      handler: server.selftest', '    # SELFTEST-END');
  lines.splice(at, 0, '  # SELFTEST-BEGIN', '  webtrigger:', `    - key: ${key}`, '      function: selftest', '  # SELFTEST-END');
}
writeFileSync(manifest, lines.join('\n'));
console.log(`self test ${mode}`);
