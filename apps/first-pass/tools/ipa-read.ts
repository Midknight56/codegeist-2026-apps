// Reads real public iPhone archives (downloaded by ipa-fetch.mjs) with the app's own reader and Apple rules. Nothing is run.
// Usage: npx vite-node tools/ipa-read.ts <cache folder> <out file>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUESSES, readIpa } from '../../../packages/engines/first-pass/src';
import { emptyState, evaluate } from '../static/desk/src/model';

const [cache, out] = process.argv.slice(2);
interface Picked { repo: string; release: string; asset: string; url: string; size: number; file: string }
const picked: Picked[] = JSON.parse(readFileSync(join(cache, 'picked-ipa.json'), 'utf8'));
const rows: Record<string, unknown>[] = [];
const byRule: Record<string, { pass: number; fail: number; cannot: number; example?: string }> = {};
for (const p of picked) {
  let facts;
  try { facts = await readIpa(new Uint8Array(readFileSync(join(cache, 'ipa', p.file)))); } catch (e) { rows.push({ repo: p.repo, notRead: (e as Error).message }); continue; }
  const base = emptyState();
  const state = { ...base, facts: { fileNames: [p.file], ios: facts }, settings: { ...base.settings, stores: ['apple'] } } as any;
  const said = evaluate(state, []).results.filter((r) => !(r.status === 'cannot_tell' && /Answer needed/.test(r.message)));
  const row: Record<string, unknown> = { repo: p.repo, release: p.release, asset: p.asset, bundleId: facts.bundleId, version: facts.version, build: facts.build, usage: Object.keys(facts.usageStrings).sort(), modes: [...facts.backgroundModes].sort(), privacyFile: facts.privacy.found, frameworks: facts.frameworks.length };
  for (const r of said) {
    const t = (byRule[r.ruleId] ??= { pass: 0, fail: 0, cannot: 0 });
    if (r.status === 'pass') t.pass++; else if (r.status === 'fail') { t.fail++; t.example ??= `${p.repo}: ${r.message.slice(0, 150)}`; } else if (r.status === 'cannot_tell') t.cannot++;
    row[r.ruleId] = r.status;
  }
  rows.push(row);
}
const read = rows.filter((r) => !r.notRead);
console.log(JSON.stringify({ files: rows.length, read: read.length, byRule, guesses: [...GUESSES] }));
writeFileSync(out, `${JSON.stringify({ readOn: new Date().toISOString().slice(0, 10), picked, byRule, guesses: [...GUESSES], rows })}\n`);
