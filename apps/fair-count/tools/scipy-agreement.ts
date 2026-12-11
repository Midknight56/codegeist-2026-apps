// The 44 tables of packages/engines/fair-count/test/reference.json hold the answers of scipy 1.18.1 (relative_risk and
// chi2_contingency with the Yates correction). This runs the engine on each table and prints how far apart the two are.
// Usage: npx vite-node apps/fair-count/tools/scipy-agreement.ts
import { readFileSync } from 'node:fs';
import { chiSquaredYates, prr, prrRange } from '../../../packages/engines/fair-count/src';

const ref = JSON.parse(readFileSync(new URL('../../../packages/engines/fair-count/test/reference.json', import.meta.url), 'utf8'));
const worst = { ratio: 0, low: 0, high: 0, chi: 0 };
const rows: string[] = [];
for (const c of ref.cases) {
  const r = prrRange(c, 1.959963984540054)!;
  const d = { ratio: Math.abs(prr(c) - c.ratio), low: Math.abs(r.low - c.low), high: Math.abs(r.high - c.high), chi: Math.abs(chiSquaredYates(c) - c.chi) };
  for (const k of Object.keys(worst) as (keyof typeof worst)[]) worst[k] = Math.max(worst[k], d[k]);
  if (rows.length < 6) rows.push(`| ${c.a} | ${c.b} | ${c.c} | ${c.d} | ${c.ratio.toFixed(4)} | ${prr(c).toFixed(4)} | ${c.chi.toFixed(4)} | ${chiSquaredYates(c).toFixed(4)} |`);
}
console.log(`Tables: ${ref.cases.length}. Largest difference from scipy ${ref.scipy}: ratio ${worst.ratio.toExponential(1)}, range low ${worst.low.toExponential(1)}, range high ${worst.high.toExponential(1)}, chi squared ${worst.chi.toExponential(1)}.`);
console.log('');
console.log('| a | b | c | d | ratio (scipy) | ratio (engine) | chi squared (scipy) | chi squared (engine) |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
console.log(rows.join('\n'));
console.log(`(first 6 of ${ref.cases.length} tables)`);
