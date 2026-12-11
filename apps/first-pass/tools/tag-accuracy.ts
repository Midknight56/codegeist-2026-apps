// How well the words of a work item name its store impact tags: the agent action that reads a change (storeImpactForChange) is run
// on the summary of each work item of the starter data, and its tags are held against the tags the starter data gives that item.
// The labels are ours, and the summaries are ours: this measures the word reader on 31 short lines, not on a team's real work items.
// Usage: npx vite-node apps/first-pass/tools/tag-accuracy.ts
import { SAMPLE_ITEMS } from '../../../packages/engines/first-pass/src/fixtures';
import * as A from '../server/rovo';

let tp = 0, fp = 0, fn = 0, exact = 0;
const misses: string[] = [];
for (const it of SAMPLE_ITEMS) {
  const out = JSON.parse(await A.storeImpactForChange({} as A.Deps, { text: it.summary }));
  const got: string[] = (out.structuredContent ?? out).tags ?? [];
  const want = it.tags ?? [];
  const a = got.filter((t) => want.includes(t)).length;
  tp += a; fp += got.length - a; fn += want.length - a;
  if (got.length === want.length && a === want.length) exact++; else misses.push(`${it.key} "${it.summary}": tags ${want.join(', ') || 'none'}; read ${got.join(', ') || 'none'}`);
}
const n = SAMPLE_ITEMS.length;
console.log(`Work items: ${n}. Exactly the right tags: ${exact}. Tags found: ${tp + fp}, right ${tp}, wrong ${fp}. Tags missed: ${fn}.`);
console.log(`Precision ${(tp / (tp + fp || 1)).toFixed(2)}, recall ${(tp / (tp + fn || 1)).toFixed(2)}.`);
console.log(misses.join('\n'));
