// Finds real public iPhone archives (.ipa) attached to the newest release of well starred iOS projects on GitHub, and
// downloads them. They are only read, never run. Usage: node tools/ipa-fetch.mjs <cache folder> <how many>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [cache, howMany] = process.argv.slice(2);
mkdirSync(join(cache, 'ipa'), { recursive: true });
const token = execFileSync('gh', ['auth', 'token']).toString().trim();
const api = async (path) => {
  const r = await fetch(`https://api.github.com/${path}`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'build-reading-study' } });
  return r.ok ? r.json() : null;
};
const repos = [];
for (const q of ['topic:ios+stars:>300', 'topic:ios-app+stars:>100', 'topic:swift+topic:ios+stars:>500', 'topic:sideload+stars:>100']) {
  for (let page = 1; page <= 3; page++) {
    const j = await api(`search/repositories?q=${q}&sort=stars&order=desc&per_page=100&page=${page}`);
    for (const r of j?.items ?? []) if (!repos.some((x) => x.full_name === r.full_name)) repos.push(r);
    await new Promise((r) => setTimeout(r, 2200));
  }
}
const picked = [];
for (const r of repos) {
  if (picked.length >= Number(howMany)) break;
  const rel = await api(`repos/${r.full_name}/releases/latest`);
  const asset = rel?.assets?.find((a) => /\.ipa$/i.test(a.name) && a.size <= 80_000_000);
  if (!asset) continue;
  const file = `${r.full_name.replace('/', '__')}__${asset.name}`;
  const path = join(cache, 'ipa', file);
  if (!existsSync(path)) {
    const d = await fetch(asset.browser_download_url, { headers: { 'user-agent': 'build-reading-study' } });
    if (!d.ok) continue;
    writeFileSync(path, Buffer.from(await d.arrayBuffer()));
  }
  picked.push({ repo: r.full_name, release: rel.tag_name, publishedAt: rel.published_at, asset: asset.name, url: asset.browser_download_url, size: asset.size, file });
  console.log(picked.length, r.full_name, asset.name, asset.size);
}
writeFileSync(join(cache, 'picked-ipa.json'), JSON.stringify(picked));
