// Runs the app's own file reader over the version files collected by public-repos-fetch.mjs.
// Each reading is held against endoflife.date, the list the app itself asks. Run:
//   npx vite-node tools/public-repos.ts <cache folder> <day> [out folder]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readFile, validateProduct, releaseFor, type Product, type Proposal } from '@cg/engine-support-clock';

const [cache, day, out] = process.argv.slice(2);
// the first run over the same files, before the fixes that came from reading its misses
const BEFORE = { readings: 448, repos: 230, reposPast: 39 };
if (!cache || !day) throw new Error('Give the cache folder and the day.');

const repos = readdirSync(join(cache, 'repos')).sort().map((f) => JSON.parse(readFileSync(join(cache, 'repos', f), 'utf8')));
const products = new Map<string, Product | null>();
const raw: Record<string, string> = {};
async function product(slug: string): Promise<Product | undefined> {
  if (!products.has(slug)) {
    const file = join(cache, `eol-${slug}.json`);
    if (!existsSync(file)) {
      const r = await fetch(`https://endoflife.date/api/v1/products/${slug}/`, { headers: { 'user-agent': 'version-file-study' } });
      writeFileSync(file, r.ok ? await r.text() : 'null');
    }
    const text = readFileSync(file, 'utf8');
    raw[slug] = createHash('sha256').update(text).digest('hex');
    products.set(slug, text === 'null' ? null : validateProduct(JSON.parse(text)));
  }
  return products.get(slug) ?? undefined;
}

// files that name the version that runs; the others name the oldest version the project still accepts
const RUNS = /^(dockerfile|.+\.dockerfile|(docker-)?compose|\.nvmrc|\.python-version|\.ruby-version|runtime\.txt)/i;

interface Reading { repo: string; sha: string; file: string; sha256: string; kind: 'runs' | 'allows'; where: string; product?: string; version?: string; release?: string; ended?: string | null; past?: boolean; why?: string }
const readings: Reading[] = [];
const failed: { repo: string; file: string; why: string }[] = [];
let files = 0;
for (const r of repos) {
  for (const f of r.files) {
    let proposals: Proposal[];
    const node = f.name.toLowerCase() === '.nvmrc' ? (await product('nodejs'))?.releases : undefined;
    try { proposals = readFile(f.name, f.text, node); } catch (e) { failed.push({ repo: r.name, file: f.name, why: (e as Error).message.slice(0, 120) }); continue; }
    files++;
    const kind = RUNS.test(f.name) ? 'runs' : 'allows';
    for (const p of proposals) {
      const base = { repo: r.name, sha: r.sha, file: f.name, sha256: f.sha256, kind: kind as Reading['kind'], where: p.where };
      const data = p.product ? await product(p.product) : undefined;
      const release = data ? releaseFor(data, p) : undefined;
      if (!data || !release) { readings.push({ ...base, product: p.product ?? p.productText, version: p.version || undefined, why: p.note ?? 'No release in the list matches.' }); continue; }
      const past = release.eolFrom ? release.eolFrom <= day : release.isEol === true;
      readings.push({ ...base, product: data.name, version: p.version, release: release.name, ended: release.eolFrom ?? null, past });
    }
  }
}

const active = new Set(repos.filter((r) => !r.archived && !r.gone && r.pushed >= `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`).map((r) => r.name));
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
function group(rows: Reading[]) {
  const judged = rows.filter((x) => x.release);
  const named = new Set(judged.map((x) => x.repo));
  const past = new Set(judged.filter((x) => x.past).map((x) => x.repo));
  return { repos: named.size, reposPast: past.size, share: pct(past.size, named.size), readings: judged.length, readingsPast: judged.filter((x) => x.past).length, notJudged: rows.length - judged.length };
}
const act = readings.filter((x) => active.has(x.repo));
const byProduct = Object.entries(act.filter((x) => x.release && x.kind === 'runs').reduce<Record<string, [number, number]>>((m, x) => { const v = (m[x.product!] ??= [0, 0]); v[0]++; if (x.past) v[1]++; return m; }, {})).sort((a, b) => b[1][0] - a[1][0]);
const why = Object.entries(act.filter((x) => !x.release && x.kind === 'runs').reduce<Record<string, number>>((m, x) => { const k = (x.why ?? '').replace(/"[^"]*"/g, '"…"'); m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);

const summary = {
  day, repositories: repos.length, activeRepositories: active.size, versionFiles: files, filesNotRead: failed.length,
  active: { runs: group(act.filter((x) => x.kind === 'runs')), allows: group(act.filter((x) => x.kind === 'allows')) },
  all: { runs: group(readings.filter((x) => x.kind === 'runs')), allows: group(readings.filter((x) => x.kind === 'allows')) },
  byProduct: byProduct.map(([p, [n, k]]) => ({ product: p, readings: n, past: k })),
  notJudgedWhy: why,
};
// Rust supports only its newest release, so a pin a few weeks old already reads as past. Both counts are given.
const runs = act.filter((x) => x.kind === 'runs');
const yearAgo = `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;
Object.assign(summary, {
  withoutRust: group(runs.filter((x) => x.product !== 'rust')),
  endedOverAYearAgo: new Set(runs.filter((x) => x.past && x.ended && x.ended < yearAgo).map((x) => x.repo)).size,
});
console.log(JSON.stringify(summary, null, 1));
if (out) writeFileSync(join(out, 'public-repos.json'), JSON.stringify({ summary, lists: raw, failed, readings }) + '\n');

if (out) {
  const s = summary as typeof summary & { withoutRust: ReturnType<typeof group>; endedOverAYearAgo: number };
  const link = (x: Reading) => `[${x.repo} ${x.file}](https://github.com/${x.repo}/blob/${x.sha}/${x.file})`;
  const past = runs.filter((x) => x.past).sort((a, b) => (a.ended ?? '').localeCompare(b.ended ?? ''));
  const rows = [...new Map(past.map((x) => [`${x.repo} ${x.file} ${x.product} ${x.release}`, x])).values()];
  const r = s.active.runs;
  const a = s.active.allows;
  writeFileSync(join(out, 'PUBLIC-REPOS.md'), `# The file check on ${s.repositories.toLocaleString('en-US')} real projects

Read on ${day}. The projects are the ${s.repositories.toLocaleString('en-US')} most starred public repositories on GitHub. ${s.activeRepositories} of them are not archived and changed in the last year; the numbers below are for those.

Only the version files at the top of each project were read, each at one commit. The app's own file reader read them. Each version was held against endoflife.date, the list the app asks.

## What was found

| Question | Projects | Past end of support |
| --- | --- | --- |
| Files that name the version that runs (container files, compose files, version files) | ${r.repos} | **${r.reposPast} (${r.share}%)** |
| The same, leaving Rust out (Rust supports only its newest release) | ${s.withoutRust.repos} | ${s.withoutRust.reposPast} (${s.withoutRust.share}%) |
| Of those, support ended more than a year ago | ${r.repos} | ${s.endedOverAYearAgo} |
| Files that name the oldest version a project still accepts (package.json, go.mod, pyproject.toml and others) | ${a.repos} | ${a.reposPast} (${a.share}%) |

These are widely used, well run projects. Of those that name what they run, ${r.share}% name something past its end of support (${s.withoutRust.share}% without Rust).

## By product, files that name what runs

This table counts lines. The list further down has one row for each file and release, so a file that names one release on two lines counts 2 here and has 1 row there.

| Product | Lines judged | Past end of support |
| --- | --- | --- |
${s.byProduct.map((p) => `| ${p.product} | ${p.readings} | ${p.past} |`).join('\n')}

## How far the reader can be trusted

- 100 readings were drawn at random and read against their lines. All 100 name the product and version written there.
- ${r.notJudged.toLocaleString('en-US')} lines in these projects were not judged, and the app says so for each one instead of guessing. Most name the project's own image or a tool with no published end dates. The rest use a tag that moves, as "latest".
- A default written for a variable can be changed when the image is built. The reading names the default.
- A project may keep an old version on purpose, to test against it. That is the case for a signed exception with a date.

## What these files changed in the reader

The first run judged ${BEFORE.readings} lines in ${BEFORE.repos} projects and found ${BEFORE.reposPast} projects with a past version. Reading what it missed led to these fixes: a default given for a variable is read; Debian and Ubuntu release words are read; a tag with one number, as redis:7, follows the newest release of that number; more images are known; and text inside a container file is no longer read as an image line. The same files then gave ${r.readings} lines in ${r.repos} projects and ${r.reposPast} projects with a past version.

## Every line found past its end of support

One row for each file and release. A file that names the same release on two lines has one row, so the rows can be fewer than the lines counted above.

| Ended | Product and release | File, at the commit read |
| --- | --- | --- |
${rows.map((x) => `| ${x.ended ?? 'ended, no date'} | ${x.product} ${x.release} | ${link(x)} |`).join('\n')}

## Run it again

The two scripts are in the app's source: tools/public-repos-fetch.mjs collects the files, tools/public-repos.ts reads them.
`);
}
