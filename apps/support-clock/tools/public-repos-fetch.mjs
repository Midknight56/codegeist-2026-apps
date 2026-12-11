// Collects the version files at the root of the most starred public repositories, each pinned to one commit.
// Reading only. Run: node tools/public-repos-fetch.mjs <cache folder> [how many]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const cache = process.argv[2];
const want = Number(process.argv[3] ?? 1000);
if (!cache) throw new Error('Give a cache folder.');
mkdirSync(join(cache, 'repos'), { recursive: true });
const token = execFileSync('gh', ['auth', 'token']).toString().trim();
const WANTED = /^(dockerfile(\..+)?|.+\.dockerfile|(docker-)?compose(\.[\w-]+)?\.ya?ml|package\.json|\.nvmrc|\.python-version|\.ruby-version|go\.mod|pyproject\.toml|pom\.xml|gemfile|runtime\.txt)$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path) {
  for (let t = 0; t < 5; t++) {
    const r = await fetch(`https://api.github.com/${path}`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'version-file-study' } });
    if (r.status === 403 || r.status === 429) { await sleep(Math.max(2000, Number(r.headers.get('x-ratelimit-reset')) * 1000 - Date.now() + 2000 || 30000)); continue; }
    if (r.status === 404 || r.status === 409 || r.status === 451) return null;
    if (!r.ok) { await sleep(3000); continue; }
    return r.json();
  }
  return null;
}

// the search API gives 1,000 results at most for one query
const listFile = join(cache, 'list.json');
let list;
if (existsSync(listFile)) list = JSON.parse(readFileSync(listFile, 'utf8'));
else {
  list = { readOn: new Date().toISOString(), query: 'stars:>1000 sort:stars', repos: [] };
  for (let page = 1; page <= Math.ceil(want / 100); page++) {
    const j = await api(`search/repositories?q=stars:%3E1000&sort=stars&order=desc&per_page=100&page=${page}`);
    for (const r of j.items) list.repos.push({ name: r.full_name, stars: r.stargazers_count, branch: r.default_branch, pushed: r.pushed_at.slice(0, 10), archived: r.archived, language: r.language });
    await sleep(2100);
  }
  writeFileSync(listFile, JSON.stringify(list));
}

let done = 0;
async function one(repo) {
  const out = join(cache, 'repos', `${repo.name.replace('/', '__')}.json`);
  if (existsSync(out)) return;
  const head = await api(`repos/${repo.name}/commits?sha=${encodeURIComponent(repo.branch)}&per_page=1`);
  const sha = head?.[0]?.sha;
  if (!sha) { writeFileSync(out, JSON.stringify({ ...repo, gone: true, files: [] })); return; }
  const root = (await api(`repos/${repo.name}/contents?ref=${sha}`)) ?? [];
  const files = [];
  for (const f of root) {
    if (f.type !== 'file' || !WANTED.test(f.name) || f.size > 50000) continue;
    const r = await fetch(`https://raw.githubusercontent.com/${repo.name}/${sha}/${encodeURIComponent(f.name)}`, { headers: { 'user-agent': 'version-file-study' } });
    if (!r.ok) continue;
    const text = await r.text();
    files.push({ name: f.name, sha256: createHash('sha256').update(text).digest('hex'), text });
  }
  writeFileSync(out, JSON.stringify({ ...repo, sha, files }));
}

const queue = list.repos.slice(0, want);
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) {
    try { await one(r); } catch (e) { console.log(r.name, e.message); }
    if (++done % 100 === 0) console.log(done);
  }
}));
console.log('done', done);
