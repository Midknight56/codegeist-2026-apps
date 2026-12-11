// Removes the self test web trigger and its function from manifest.yml. Run before any production deploy:
//   node scripts/strip-selftest.mjs [path to manifest.yml]
// The lead's release check fails a production manifest that still holds one (docs/BUILD.md, security rule 1).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';

const SELFTEST_FUNCTIONS = ['selfcheck-fn', 'selftest-fn'];

export function stripSelftest(text) {
  const doc = parse(text);
  const functions = doc.modules?.function ?? [];
  const gone = new Set(functions.filter((f) => SELFTEST_FUNCTIONS.includes(f.key)).map((f) => f.key));
  if (doc.modules?.webtrigger) {
    doc.modules.webtrigger = doc.modules.webtrigger.filter((w) => !gone.has(w.function) && !SELFTEST_FUNCTIONS.includes(w.function));
    if (!doc.modules.webtrigger.length) delete doc.modules.webtrigger;
  }
  if (doc.modules?.function) doc.modules.function = functions.filter((f) => !gone.has(f.key));
  return stringify(doc, { lineWidth: 0 });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2] ?? 'manifest.yml';
  fs.writeFileSync(file, stripSelftest(fs.readFileSync(file, 'utf8')));
  console.log(`self test trigger removed from ${file}`);
}
