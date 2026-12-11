/**
 * The example lot L-2291, three shipments, judged two ways: each file on its own (what a trip alarm or a one trip report does)
 * and as the lot (what Cold Verdict does). Writes sample-lot-run.json beside this file.
 *   npx esbuild docs/evidence/cold-verdict/run-sample-lot.ts --bundle --platform=node --format=esm --target=node20 --outfile=docs/evidence/cold-verdict/.run-sample-lot.mjs
 *   node docs/evidence/cold-verdict/.run-sample-lot.mjs
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSample, judge, judgeLot, readLogger } from '../../../packages/engines/cold-verdict/src';

const s = buildSample();
const read = s.tickets.map((t) => ({ t, r: readLogger(t.text) }));
const alone = read.map(({ t, r }) => {
  if (!r.ok) return { id: t.id, error: 'unreadable' };
  const j = judge({ read: r, profile: s.profile });
  return { id: t.id, file: t.fileName, verdict: j.verdict.verdict, headline: j.verdict.headline, rule: j.verdict.ruleLabel ?? String(j.verdict.ruleNo) };
});
const lot = judgeLot(s.profile, read.map(({ t, r }) => ({ id: t.id, fingerprint: t.id, read: r as never })));
const out = { lot: s.lot, alone, lot_result: lot.tickets.map((x: any) => ({ id: x.id, verdict: x.verdict.verdict, headline: x.verdict.headline, rule: x.verdict.ruleLabel ?? String(x.verdict.ruleNo) })) };
writeFileSync(join(import.meta.dirname, 'sample-lot-run.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
