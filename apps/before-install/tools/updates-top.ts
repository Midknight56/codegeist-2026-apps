// The app's own check over the last updates of the most downloaded npm packages. Nothing is run. A release the public
// list calls malicious is never fetched. Every answer from the network is kept in the cache folder, so a second run
// reads the same bytes. Usage: npx vite-node tools/updates-top.ts <cache folder> <names.json> <updates each> <out.json>
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { analyse, cmpSemver, createRegistry, listedMalware } from '../../../packages/engines/before-install/src';

const [cache, namesFile, each, out] = process.argv.slice(2);
fs.mkdirSync(cache, { recursive: true });
const kept: typeof fetch = async (input, init) => {
  const key = createHash('sha256').update(`${String(input)} ${(init?.headers as Record<string, string> | undefined)?.Accept ?? ''} ${String(init?.body ?? '')}`).digest('hex');
  const file = path.join(cache, key);
  if (!fs.existsSync(file)) {
    const r = await fetch(input, init);
    if (r.status >= 500 || r.status === 429) return r;
    const bytes = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(`${file}.meta`, JSON.stringify({ url: String(input), status: r.status, type: r.headers.get('content-type') }));
    fs.writeFileSync(file, bytes);
  }
  const meta = JSON.parse(fs.readFileSync(`${file}.meta`, 'utf8'));
  const bytes = fs.readFileSync(file);
  return new Response(bytes, { status: meta.status, headers: { 'content-type': meta.type ?? '', 'content-length': String(bytes.length) } });
};

const reg = createRegistry({ fetch: kept });
const names: string[] = JSON.parse(fs.readFileSync(namesFile, 'utf8'));

interface Row { name: string; from: string; to: string; findings: number; fresh: number; newRules: string[]; newAtInstall: number; installScript: boolean }
const rows: Row[] = [];
const fresh: { name: string; to: string; rule: string; file: string; line: number; text: string }[] = [];
const notRead: { name: string; to: string; why: string }[] = [];
const skipped: { name: string; version: string; id: string }[] = [];

for (const name of names) {
  let stable: string[];
  try { stable = (await reg.versions(name)).filter((v) => !v.includes('-')).sort(cmpSemver); } catch (e) { notRead.push({ name, to: '', why: (e as Error).message }); continue; }
  const last = stable.slice(-(Number(each) + 1));
  const bad = await listedMalware(kept, last.map((version) => ({ name, version })));
  if (bad.unread) throw new Error(`${name}: the public list could not be read for every release, so nothing of it is fetched.`);
  skipped.push(...bad.found);
  const clean = last.filter((v) => !bad.found.some((b) => b.version === v));
  for (let i = 1; i < clean.length; i++) {
    const to = clean[i];
    try {
      const { cur, prev } = await reg.pair(name, to, clean[i - 1]);
      const found = analyse(cur, prev).findings.filter((f) => f.severity === 'finding');
      const news = found.filter((f) => f.isNew);
      rows.push({ name, from: clean[i - 1], to, findings: found.length, fresh: news.length, newRules: [...new Set(news.map((f) => f.rule))].sort(), newAtInstall: news.filter((f) => f.atInstall).length, installScript: found.some((f) => f.rule === 'I1') });
      fresh.push(...news.map((f) => ({ name, to, rule: f.rule, file: f.file, line: f.line, text: f.text })));
    } catch (e) {
      notRead.push({ name, to, why: (e as Error).message });
    }
  }
  console.log(name, rows.filter((r) => r.name === name).map((r) => r.fresh).join(' '));
}

const sum = (list: Row[], key: 'findings' | 'fresh') => list.reduce((n, r) => n + r[key], 0);
const byRule = fresh.reduce<Record<string, number>>((m, f) => { m[f.rule] = (m[f.rule] ?? 0) + 1; return m; }, {});
const summary = {
  readOn: new Date().toISOString().slice(0, 10), packages: new Set(rows.map((r) => r.name)).size, updates: rows.length,
  findings: sum(rows, 'findings'), fresh: sum(rows, 'fresh'), withNothingNew: rows.filter((r) => !r.fresh).length,
  withAtMostThreeNew: rows.filter((r) => r.fresh <= 3).length, withNewAtInstall: rows.filter((r) => r.newAtInstall).length, withInstallScript: rows.filter((r) => r.installScript).length, packagesWithInstallScript: new Set(rows.filter((r) => r.installScript).map((r) => r.name)).size, byRule,
};
fs.writeFileSync(out, JSON.stringify({ summary, rows, fresh, notRead, skipped }) + '\n');
console.log(summary, notRead.length, 'not read', skipped.length, 'skipped as listed');
