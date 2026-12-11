// Saves the part of the endoflife.date list the tests and the sample need, from a full copy of /products/full.
// Usage: node save-fixture.mjs <full.json> <etag> <out.json>
import fs from 'node:fs';
const [, , fullPath, etag, out] = process.argv;
const full = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
const keep = new Set([
  'nodejs', 'python', 'postgresql', 'mysql', 'ubuntu', 'windows', 'windows-server', 'kubernetes', 'android', 'ios', 'macos', 'angular', 'react', 'vue',
  'django', 'spring-boot', 'redis', 'mongodb', 'php', 'ruby', 'go', 'dotnet', 'nginx', 'debian', 'rhel', 'amazon-linux', 'laravel', 'rails', 'mariadb',
  'openssl', 'alpine-linux', 'tomcat', 'rabbitmq', 'symfony', 'grafana', 'oracle-jdk', 'amazon-corretto', 'eclipse-temurin', 'electron', 'nextjs', 'express',
  'terraform', 'docker-engine', 'elasticsearch', 'gitlab', 'mssqlserver', 'haproxy', 'apache-kafka',
]);
const rel = (r) => ({
  name: r.name, codename: r.codename ?? null, label: r.label, releaseDate: r.releaseDate ?? null,
  isLts: r.isLts ?? null, isEoas: r.isEoas ?? null, eoasFrom: r.eoasFrom ?? null, isEol: r.isEol ?? null, eolFrom: r.eolFrom ?? null,
  isEoes: r.isEoes ?? null, eoesFrom: r.eoesFrom ?? null, isMaintained: r.isMaintained ?? null,
});
const fixture = {
  savedAt: '2026-12-06',
  source: 'https://endoflife.date/api/v1/products/full',
  generatedAt: full.generated_at,
  etag,
  index: full.result.map((p) => ({ name: p.name, aliases: p.aliases ?? [], label: p.label, category: p.category })),
  products: Object.fromEntries(
    full.result.filter((p) => keep.has(p.name)).map((p) => [p.name, { name: p.name, label: p.label, category: p.category, aliases: p.aliases ?? [], releases: p.releases.map(rel) }]),
  ),
};
fs.writeFileSync(out, JSON.stringify(fixture));
console.log('index', fixture.index.length, 'products', Object.keys(fixture.products).length, 'bytes', fs.statSync(out).size);
