// Asks the app's own code about well known hijacked npm releases, on the public registry and the public list. The registry
// has removed their files, so nothing is downloaded: the answer is what a person would see. Nothing is run.
// Usage: npx vite-node apps/before-install/tools/incidents-check.ts <out.json> name@version [...]
import fs from 'node:fs';
import { createRegistry, removedButListed } from '../../../packages/engines/before-install/src';

const [out, ...wanted] = process.argv.slice(2);
const reg = createRegistry({ fetch });
const rows: { release: string; answer: string; listed: string }[] = [];
for (const w of wanted) {
  const at = w.lastIndexOf('@');
  const name = w.slice(0, at);
  const version = w.slice(at + 1);
  const held = await reg.record(name, version).then(() => true, () => false);
  const c = held ? null : await removedButListed(reg, name, version);
  rows.push({ release: w, answer: c ? c.verdict.words : held ? 'The registry still holds it.' : 'No malware entry.', listed: c ? c.findings.filter((f) => f.rule === 'K1').map((f) => f.text).join('; ') : '' });
  console.log(w, '|', rows[rows.length - 1].answer);
  await new Promise((r) => setTimeout(r, 500));
}
fs.writeFileSync(out, JSON.stringify({ readOn: new Date().toISOString().slice(0, 10), rows }, null, 1) + '\n');
