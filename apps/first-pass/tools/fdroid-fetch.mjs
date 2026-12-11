// Picks real public Android builds at random from the F-Droid index and downloads each one, checking its SHA-256 against
// the index. The builds are only read, never run. Usage: node tools/fdroid-fetch.mjs <index-v2.json> <cache folder> <how many>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [indexFile, cache, howMany] = process.argv.slice(2);
mkdirSync(join(cache, 'apk'), { recursive: true });
const index = JSON.parse(readFileSync(indexFile, 'utf8'));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

// the newest build of each app, as the index lists it
const latest = Object.entries(index.packages).flatMap(([name, p]) => {
  const best = Object.values(p.versions).sort((a, b) => b.manifest.versionCode - a.manifest.versionCode)[0];
  return best?.file?.name.endsWith('.apk') && best.file.size <= 30_000_000 ? [{ name, file: best.file, manifest: best.manifest }] : [];
});
// a fixed shuffle, so the same draw can be made again
let seed = 20261208;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (let i = latest.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [latest[i], latest[j]] = [latest[j], latest[i]]; }

const picked = [];
for (const app of latest) {
  if (picked.length >= Number(howMany)) break;
  const path = join(cache, 'apk', app.file.name.replace(/^\//, ''));
  if (!existsSync(path)) {
    const r = await fetch(`https://f-droid.org/repo${app.file.name}`, { headers: { 'user-agent': 'build-reading-study' } });
    if (!r.ok) { console.log('skipped', app.name, r.status); continue; }
    const bytes = Buffer.from(await r.arrayBuffer());
    if (sha256(bytes) !== app.file.sha256) { console.log('skipped, the file does not match the index:', app.name); continue; }
    writeFileSync(path, bytes);
    await new Promise((r2) => setTimeout(r2, 400));
  }
  picked.push({ package: app.name, file: app.file.name.replace(/^\//, ''), sha256: app.file.sha256, size: app.file.size, manifest: { versionCode: app.manifest.versionCode, versionName: app.manifest.versionName, minSdk: app.manifest.usesSdk?.minSdkVersion, targetSdk: app.manifest.usesSdk?.targetSdkVersion, permissions: [...(app.manifest.usesPermission ?? []), ...(app.manifest.usesPermissionSdk23 ?? [])].map((x) => x.name), nativecode: app.manifest.nativecode ?? [] } });
  if (picked.length % 10 === 0) console.log(picked.length);
}
writeFileSync(join(cache, 'picked.json'), JSON.stringify(picked));
console.log('picked', picked.length);
