// A real listed incident whose files are still on the registry: fsevents 1.0.0 to 1.2.10 downloaded binary programs from a cloud storage
// address that had expired and could be taken over (public list entry MAL-2023-462, advisory GHSA-xv2f-5jw4-v95m, fixed in 1.2.11).
// The same engine as the app reads the files of 1.2.10 and of 1.2.11 in memory, nothing run, and prints what it puts in front of a reviewer: the
// public list entry, the script that runs at install, and what changed in the fix. The 36 older findings of the bundled node_modules are not printed.
// Usage: npx vite-node apps/before-install/tools/real-incident-run.ts
import { analyse, createRegistry, listedMalware } from '../../../packages/engines/before-install/src';

const reg = createRegistry({ fetch });
const name = 'fsevents';
const listed = await listedMalware(fetch, [{ name, version: '1.2.10' }, { name, version: '1.2.11' }]);
console.log(`The public list, asked for ${name} 1.2.10 and 1.2.11: listed ${listed.found.map((f) => `${f.version} (${f.id})`).join(', ') || 'none'}; unread ${listed.unread}.`);
for (const [from, to] of [['1.2.9', '1.2.10'], ['1.2.10', '1.2.11']] as const) {
  const { cur, prev } = await reg.pair(name, to, from);
  const c = analyse(cur, prev);
  console.log(`\n${name} ${from} to ${to}: ${c.line} (${c.counts.found} found, ${c.counts.newFound} new)`);
  for (const f of c.findings.filter((x) => x.severity === 'finding' && !x.file.startsWith('node_modules/') && (x.rule === 'K1' || x.rule === 'I1' || x.atInstall || x.isNew))) console.log(`  ${f.isNew ? 'NEW ' : 'old '} ${f.rule}${f.atInstall ? ' at install' : ''} ${f.file}${f.line ? `:${f.line}` : ''}  ${f.text.slice(0, 100)}`);
}
