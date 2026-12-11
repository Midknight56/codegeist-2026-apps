// Reads real public Android builds (picked and downloaded by fdroid-fetch.mjs) with the app's own reader and rules, and
// holds what the reader found against what the F-Droid index says about the same file. Nothing is run.
// Usage: npx vite-node tools/fdroid-read.ts <cache folder> <out folder>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RULES, readApk } from '../../../packages/engines/first-pass/src';
import { emptyState, evaluate } from '../static/desk/src/model';

const [cache, out] = process.argv.slice(2);
interface Picked { package: string; file: string; sha256: string; size: number; manifest: { versionCode: number; versionName: string; minSdk?: number; targetSdk?: number; permissions: string[]; nativecode: string[] } }
const picked: Picked[] = JSON.parse(readFileSync(join(cache, 'picked.json'), 'utf8'));

const FIELDS = ['package', 'versionCode', 'versionName', 'minSdk', 'targetSdk', 'permissions', 'abis'] as const;
const same: Record<string, number> = Object.fromEntries(FIELDS.map((f) => [f, 0]));
const checked: Record<string, number> = Object.fromEntries(FIELDS.map((f) => [f, 0]));
const differences: { package: string; field: string; reader: unknown; index: unknown }[] = [];
const unread: { package: string; why: string }[] = [];
const byRule: Record<string, { pass: number; fail: number; cannot: number; skip: number; example?: string }> = {};
const rows: Record<string, unknown>[] = [];

for (const p of picked) {
  let facts;
  try { facts = await readApk(new Uint8Array(readFileSync(join(cache, 'apk', p.file)))); } catch (e) { unread.push({ package: p.package, why: (e as Error).message }); continue; }
  const compare = (field: (typeof FIELDS)[number], reader: unknown, index: unknown) => {
    if (index === undefined) return;
    checked[field]++;
    const a = Array.isArray(reader) ? [...new Set(reader as string[])].sort() : reader;
    const b = Array.isArray(index) ? [...new Set(index as string[])].sort() : index;
    if (JSON.stringify(a) === JSON.stringify(b)) same[field]++; else differences.push({ package: p.package, field, reader: a, index: b });
  };
  compare('package', facts.packageName, p.package);
  compare('versionCode', facts.versionCode, p.manifest.versionCode);
  compare('versionName', facts.versionName, p.manifest.versionName);
  compare('minSdk', facts.minSdk, p.manifest.minSdk);
  compare('targetSdk', facts.targetSdk, p.manifest.targetSdk);
  compare('permissions', facts.permissions, p.manifest.permissions);
  compare('abis', facts.abis, p.manifest.nativecode);
  const base = emptyState();
  const state = { ...base, facts: { fileNames: [p.file], android: facts }, settings: { ...base.settings, stores: ['google', 'amazon'] } } as any;
  const said = evaluate(state, []).results.filter((r) => !(r.status === 'cannot_tell' && /Answer needed/.test(r.message)));
  const row: Record<string, unknown> = { package: p.package, size: p.size, target: facts.targetSdk, libs: facts.libs.length, dex: facts.dexFiles.map((d) => d.methods), kits: facts.kits.map((k: any) => k.name ?? String(k)) };
  for (const r of said) {
    const t = (byRule[r.ruleId] ??= { pass: 0, fail: 0, cannot: 0, skip: 0 });
    if (r.status === 'pass') t.pass++; else if (r.status === 'fail') { t.fail++; t.example ??= `${p.package}: ${r.message.slice(0, 140)}`; } else if (r.status === 'skip') t.skip++; else t.cannot++;
    row[r.ruleId] = r.status;
  }
  rows.push(row);
}

const titles = Object.fromEntries(RULES.map((r) => [r.id, r.title]));
const withLibs = rows.filter((r) => (r.libs as number) > 0).length;
const kitCount: Record<string, number> = {};
for (const r of rows) for (const k of r.kits as string[]) kitCount[k] = (kitCount[k] ?? 0) + 1;
const summary = { read: rows.length, withNativeLibraries: withLibs, kits: kitCount, notRead: unread.length, compared: Object.fromEntries(FIELDS.map((f) => [f, { checked: checked[f], same: same[f] }])), differences: differences.length };
console.log(JSON.stringify(summary), JSON.stringify(byRule, null, 0));
writeFileSync(join(out, 'play-builds.json'), `${JSON.stringify({ readOn: new Date().toISOString().slice(0, 10), summary, byRule, titles, differences, unread, rows })}\n`);
