// The self test's web trigger is not part of the app: manifest.yml does not hold it. This adds it to the manifest for a
// DEVELOPMENT deploy only. Keep a copy of manifest.yml first and put it back after the deploy.
//   node scripts/add-selftest.mjs [path to manifest.yml]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';

export function addSelftest(text) {
  const doc = parse(text);
  doc.modules.webtrigger = [...(doc.modules.webtrigger ?? []), { key: 'selfcheck', function: 'selfcheck-fn' }];
  doc.modules.function = [...(doc.modules.function ?? []), { key: 'selfcheck-fn', handler: 'index.selfcheck' }];
  return stringify(doc, { lineWidth: 0 });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2] ?? 'manifest.yml';
  fs.writeFileSync(file, addSelftest(fs.readFileSync(file, 'utf8')));
  console.log(`self test trigger added to ${file} (development only)`);
}
