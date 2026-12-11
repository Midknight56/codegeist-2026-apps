// Runs the real A5 rule on each usage text of docs/submission/first-pass/a5-labelled.json, one text at a time, and
// compares what the rule says with the hand label. Usage: npx vite-node apps/first-pass/tools/a5-labelled.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { readIpa, runPacks } from '../../../packages/engines/first-pass/src';
import { ipaClean } from '../../../packages/engines/first-pass/src/fixtures';

// the set to run: the one the rule was mended on, or the held out one (argument: heldout)
const held = process.argv.includes('heldout');
const file = new URL(`../../../docs/submission/first-pass/a5-${held ? 'heldout' : 'labelled'}.json`, import.meta.url);
const set = JSON.parse(readFileSync(file, 'utf8'));
const base = await readIpa(ipaClean());
let blockWeak = 0, blockOk = 0, passWeak = 0, passOk = 0, hints = 0, hintsWeak = 0;
const wrong: string[] = [];
for (const it of set.items) {
  const ios = { ...base, usageStrings: { [it.key]: it.text }, signals: { ...base.signals, permissionApis: [] } };
  const rs = runPacks({ ios, answers: {}, links: {}, now: new Date('2026-12-09T00:00:00Z') } as any, ['apple']).filter((r: any) => r.ruleId === 'A5');
  const top = rs.find((r: any) => !r.secondary)!;
  const weak = it.label === 'weak';
  const blocker = top.status === 'fail' && top.level === 'MUST';
  const hint = top.status === 'fail' && top.level === 'INFO';
  if (blocker) {
    if (weak) blockWeak++; else { blockOk++; wrong.push(`blocker, labelled ok: ${it.text.slice(0, 90)}`); }
  } else if (weak) { passWeak++; wrong.push(`not a blocker, labelled weak: ${it.text.slice(0, 90)}`); } else passOk++;
  if (hint) { hints++; if (weak) hintsWeak++; }
}
const out = {
  texts: set.items.length, labelledWeak: blockWeak + passWeak,
  blockers: blockWeak + blockOk, blockersLabelledWeak: blockWeak,
  blockerPrecision: +(blockWeak / (blockWeak + blockOk || 1)).toFixed(2), blockerRecall: +(blockWeak / (blockWeak + passWeak || 1)).toFixed(2),
  hints, hintsLabelledWeak: hintsWeak,
};
console.log(JSON.stringify(out));
console.log(wrong.join('\n'));
writeFileSync(new URL(`../../../docs/submission/first-pass/a5-${held ? 'heldout-' : ''}result.json`, import.meta.url), `${JSON.stringify({ ...out, disagreements: wrong }, null, 1)}\n`);
