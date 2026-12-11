// Reading dropped files (plan 6.5). Plain text rules, in the browser. Each found item is a PROPOSAL the person accepts.
import { parse as parseYaml } from 'yaml';
import { sniffCsv } from '@cg/kit';
import type { IndexEntry } from './types';
import { matchProduct, parseTyped } from './product';
import { matchRelease } from './version';
import type { Product, Release } from './types';

export interface Proposal {
  /** read from an image tag, so a bare number follows the newest release of that number */
  tagged?: boolean;
  /** product slug in the public list, if the reader knows it */
  product?: string;
  /** text to match when the slug is not known */
  productText?: string;
  version: string;
  /** where in which file it was found */
  where: string;
  note?: string;
  name?: string;
  owner?: string;
  matters?: 'high' | 'normal' | 'low';
}

/** Lowest major version a constraint allows: ">=20" -> "20", "^20 || ^22" -> "20", "20.x" -> "20". */
export function lowestVersion(constraint: string): string | undefined {
  const found = [...constraint.matchAll(/(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?/g)].map((m) => m[0].replace(/\.(x|\*)/g, ''));
  if (!found.length) return undefined;
  // compare the whole version part by part: 3.9 is lower than 3.12
  const cmp = (a: string, b: string) => {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] ?? 0) - (pb[i] ?? 0);
      if (d) return d;
    }
    return 0;
  };
  return [...found].sort(cmp)[0];
}

const PKG_PRODUCTS: Record<string, string> = {
  react: 'react', vue: 'vue', '@angular/core': 'angular', next: 'nextjs', express: 'express', electron: 'electron', typescript: 'typescript',
};

export function readPackageJson(text: string): Proposal[] {
  const j = JSON.parse(text) as { engines?: Record<string, string>; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const out: Proposal[] = [];
  const node = j.engines?.node;
  if (node) {
    const v = lowestVersion(node);
    if (v) out.push({ product: 'nodejs', version: v, where: `package.json: engines.node "${node}"`, note: 'The lowest version the range allows.' });
  }
  for (const [section, deps] of [['dependencies', j.dependencies], ['devDependencies', j.devDependencies]] as const) {
    for (const [pkg, range] of Object.entries(deps ?? {})) {
      const slug = PKG_PRODUCTS[pkg];
      const v = slug ? lowestVersion(range) : undefined;
      if (slug && v) out.push({ product: slug, version: v, where: `package.json: ${section}.${pkg} "${range}"` });
    }
  }
  return out;
}

export function readNvmrc(text: string, nodeReleases?: { name: string; codename: string | null }[]): Proposal[] {
  const t = text.trim().split(/\r?\n/)[0]?.trim() ?? '';
  const where = `.nvmrc "${t}"`;
  if (!t) return [];
  const lts = /^lts\/(.+)$/i.exec(t);
  if (lts) {
    if (lts[1] === '*') return [];
    const r = nodeReleases?.find((x) => (x.codename ?? '').toLowerCase() === lts[1].toLowerCase());
    return r
      ? [{ product: 'nodejs', version: r.name, where, note: `The name "${lts[1]}" is release ${r.name}.` }]
      : [{ product: 'nodejs', version: '', where, note: `The name "${lts[1]}" is not in the public list. Pick the release.` }];
  }
  const m = /^v?(\d+(?:\.\d+){0,2})/.exec(t);
  return m ? [{ product: 'nodejs', version: m[1], where }] : [];
}

const IMAGES: Record<string, string> = {
  node: 'nodejs', python: 'python', postgres: 'postgresql', mysql: 'mysql', mariadb: 'mariadb', redis: 'redis', nginx: 'nginx', ubuntu: 'ubuntu',
  debian: 'debian', alpine: 'alpine-linux', php: 'php', ruby: 'ruby', golang: 'go', mongo: 'mongodb', rabbitmq: 'rabbitmq', tomcat: 'tomcat',
  haproxy: 'haproxy', elasticsearch: 'elasticsearch', 'eclipse-temurin': 'eclipse-temurin', amazoncorretto: 'amazon-corretto', 'grafana/grafana': 'grafana',
};

// names matched only in full: a short word like "rust" at the end of somebody's own image says nothing
const EXACT_IMAGES: Record<string, string> = {
  rust: 'rust', httpd: 'apache-http-server', traefik: 'traefik', memcached: 'memcached', fedora: 'fedora', centos: 'centos', almalinux: 'almalinux',
  rockylinux: 'rocky-linux', amazonlinux: 'amazon-linux', caddy: 'caddy', elixir: 'elixir', erlang: 'erlang', perl: 'perl', julia: 'julia', zookeeper: 'zookeeper',
  solr: 'solr', influxdb: 'influxdb', kibana: 'kibana', logstash: 'logstash', wordpress: 'wordpress', nextcloud: 'nextcloud', consul: 'consul',
  'mcr.microsoft.com/dotnet/sdk': 'dotnet', 'mcr.microsoft.com/dotnet/aspnet': 'dotnet', 'mcr.microsoft.com/dotnet/runtime': 'dotnet',
  'valkey/valkey': 'valkey', 'quay.io/keycloak/keycloak': 'keycloak', 'clickhouse/clickhouse-server': 'clickhouse', 'prom/prometheus': 'prometheus',
  'hashicorp/consul': 'consul', 'hashicorp/vault': 'hashicorp-vault', 'oven/bun': 'bun', 'apache/kafka': 'apache-kafka',
};

// Debian and Ubuntu tags usually give the release word, not the number
const WORDS: Record<string, Record<string, string>> = {
  debian: { stretch: '9', buster: '10', bullseye: '11', bookworm: '12', trixie: '13' },
  ubuntu: { trusty: '14.04', xenial: '16.04', bionic: '18.04', focal: '20.04', jammy: '22.04', noble: '24.04' },
};

const VARIABLE = /\$\{(\w+)(?::?-([^}]*))?\}|\$(\w+)/g;

/** The lines of a container file with the text written inside it (a heredoc, or a command that runs on) left out. */
function instructions(text: string): { line: string; at: number }[] {
  const out: { line: string; at: number }[] = [];
  const open: string[] = [];
  let runsOn = false;
  text.split(/\r?\n/).forEach((line, i) => {
    if (open.length) { if (line.trim() === open[0]) open.shift(); return; }
    if (!runsOn) out.push({ line, at: i + 1 });
    if (/^\s*(RUN|COPY|ADD)\s/i.test(line) || runsOn) for (const m of line.matchAll(/<<-?\s*["']?([A-Za-z_]\w*)["']?/g)) open.push(m[1]);
    // a comment line inside a command that runs on does not end it
    if (!/^\s*#/.test(line)) runsOn = /\\\s*$/.test(line);
  });
  return out;
}

export function readDockerfile(text: string): Proposal[] {
  const out: Proposal[] = [];
  const stages = new Set<string>();
  const args = new Map<string, string>();
  let before = true;
  for (const { line, at } of instructions(text)) {
    // only an ARG written before the first FROM can be used in a FROM line
    const arg = before ? /^\s*ARG\s+(\w+)=(\S+)\s*$/i.exec(line) : null;
    if (arg) { args.set(arg[1], arg[2].replace(/^["']|["']$/g, '')); continue; }
    const m = /^\s*FROM\s+(?:--\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?\s*$/i.exec(line);
    if (!m) continue;
    before = false;
    const written = m[1];
    const used: string[] = [];
    const image = written.replace(VARIABLE, (all, braced: string | undefined, inline: string | undefined, bare: string | undefined) => {
      const name = (braced ?? bare)!;
      const set = args.get(name);
      if (set !== undefined) used.push(name);
      return set ?? inline ?? all;
    });
    // an image that is an earlier stage is not a product; the stage's own name is added only after this check
    const isStage = stages.has(image.toLowerCase());
    if (m[2]) stages.add(m[2].toLowerCase());
    if (image.toLowerCase() === 'scratch' || isStage) continue;
    out.push(readImage(image, `Dockerfile line ${at}: FROM ${written}`, used));
  }
  return out;
}

function readImage(image: string, where: string, used: string[]): Proposal {
  const [ref] = image.split('@');
  const colon = ref.lastIndexOf(':');
  const name = (colon > ref.lastIndexOf('/') ? ref.slice(0, colon) : ref).replace(/^(docker\.io\/)?(library\/)?/, '');
  const tag = colon > ref.lastIndexOf('/') ? ref.slice(colon + 1) : '';
  const from = used.length ? { note: `The version comes from ARG ${used[0]} in this file.` } : {};
  const distroless = /^gcr\.io\/distroless\/[\w-]+-debian(\d+)$/.exec(name);
  if (distroless) return { product: 'debian', version: distroless[1], where };
  const pg = name === 'pgvector/pgvector' ? /^(?:[\d.]+-)?pg(\d+)/.exec(tag) : null;
  if (pg) return { product: 'postgresql', version: pg[1], where };
  const uv = name === 'ghcr.io/astral-sh/uv' ? /python(\d+\.\d+)/.exec(tag) : null;
  if (uv) return { product: 'python', version: uv[1], where };
  const slug = EXACT_IMAGES[name] ?? IMAGES[name] ?? IMAGES[name.split('/').pop() as string];
  if (!slug) return { productText: name, version: '', where, note: 'This image is not one we know. Pick the product.' };
  if (tag.includes('$')) return { product: slug, version: '', where, note: 'The tag is set by a variable, so no version can be read.' };
  const v = /^v?(\d+(?:\.\d+){0,2})/.exec(tag);
  if (v) return { product: slug, version: v[1], where, tagged: true, ...from };
  const word = WORDS[slug]?.[tag.split('-')[0]];
  if (word) return { product: slug, version: word, where, ...from };
  return { product: slug, version: '', where, note: tag ? `The tag "${tag}" is not a fixed version.` : 'No tag, so no fixed version.' };
}

/** The release a proposal names. An image tag with one number only, as redis:7, follows the newest release of that number. */
export function releaseFor(product: Product, p: Proposal): Release | undefined {
  if (!p.version) return undefined;
  const found = matchRelease(product, p.version).release;
  if (found || !p.tagged || !/^\d+$/.test(p.version)) return found;
  return product.releases.find((r) => r.name.startsWith(`${p.version}.`));
}

export function readRuntimeTxt(text: string): Proposal[] {
  const t = text.trim().split(/\r?\n/)[0] ?? '';
  const m = /^(python|ruby|node|nodejs|php)[-=@ ]v?(\d+(?:\.\d+){0,2})/i.exec(t);
  if (!m) return [];
  const slug = { python: 'python', ruby: 'ruby', node: 'nodejs', nodejs: 'nodejs', php: 'php' }[m[1].toLowerCase() as 'python'];
  return [{ product: slug, version: m[2], where: `runtime.txt "${t}"` }];
}

export function readForgeManifestRuntime(text: string): Proposal[] {
  const doc = parseYaml(text) as { app?: { runtime?: { name?: string } } } | null;
  const name = doc?.app?.runtime?.name;
  const m = name ? /^nodejs(\d+)\.x$/.exec(name) : null;
  return m ? [{ product: 'nodejs', version: m[1], where: `manifest.yml: app.runtime.name "${name}"` }] : [];
}

export function readVersionFile(product: string, file: string, text: string): Proposal[] {
  const t = text.trim().split(/\r?\n/)[0]?.trim() ?? '';
  const m = /^(?:[a-z]+-)?v?(\d+(?:\.\d+){0,2})/i.exec(t);
  return m ? [{ product, version: m[1], where: `${file} "${t}"` }] : [];
}

export function readGoMod(text: string): Proposal[] {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => /^go\s+\d+\.\d+/.test(l));
  return i < 0 ? [] : [{ product: 'go', version: /^go\s+(\d+\.\d+)/.exec(lines[i])![1], where: `go.mod line ${i + 1}: ${lines[i].trim()}` }];
}

/** Each image of a compose file, read as a container file line would be. A service that is built from source names none. */
export function readCompose(file: string, text: string): Proposal[] {
  const doc = parseYaml(text) as { services?: Record<string, { image?: unknown }> } | null;
  return Object.entries(doc?.services ?? {}).flatMap(([service, s]) => (typeof s?.image === 'string' ? readDockerfile(`FROM ${s.image}`).map((p) => ({ ...p, where: `${file}: service ${service}, image ${s.image}` })) : []));
}

/** The runtimes and frameworks in a CycloneDX component list that the public list covers. The rest are left out. */
export function readCycloneDx(file: string, text: string): Proposal[] {
  const doc = JSON.parse(text) as { bomFormat?: string; components?: { name?: string; group?: string; version?: string }[] };
  if (doc.bomFormat !== 'CycloneDX') throw new Error(`"${file}" is not a CycloneDX component list.`);
  const out: Proposal[] = [];
  for (const c of (doc.components ?? []).slice(0, 2000)) {
    const name = c.group?.startsWith('@') ? `${c.group}/${c.name}` : String(c.name ?? '');
    const slug = IMAGES[name.toLowerCase()] ?? PKG_PRODUCTS[name];
    const v = /^v?(\d+(?:\.\d+){0,2})/.exec(String(c.version ?? ''));
    if (slug && v) out.push({ product: slug, version: v[1], where: `${file}: component ${name} ${c.version}` });
    if (out.length >= 40) break;
  }
  return out;
}

/** The first line that names a version, read as the lowest version its range allows. */
function readLine(text: string, pattern: RegExp, product: string, file: string, note?: string): Proposal[] {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => pattern.test(l));
  const version = i < 0 ? undefined : lowestVersion(pattern.exec(lines[i])![1]);
  return version ? [{ product, version, where: `${file} line ${i + 1}: ${lines[i].trim().slice(0, 80)}`, ...(note ? { note } : {}) }] : [];
}

export function readSpdx(file: string, text: string): Proposal[] {
  const doc = JSON.parse(text) as { spdxVersion?: string; packages?: { name?: string; versionInfo?: string }[] };
  if (!doc.spdxVersion) throw new Error(`"${file}" is not an SPDX component list.`);
  return readCycloneDx(file, JSON.stringify({ bomFormat: 'CycloneDX', components: (doc.packages ?? []).map((p) => ({ name: p.name, version: p.versionInfo })) }));
}

/** Picks the reader by file name. Throws a plain sentence for a file it cannot read. */
export function readFile(fileName: string, text: string, nodeReleases?: { name: string; codename: string | null }[]): Proposal[] {
  const n = fileName.toLowerCase().split(/[\\/]/).pop() ?? '';
  if (n === 'package.json') return readPackageJson(text);
  if (n === '.nvmrc') return readNvmrc(text, nodeReleases);
  if (n === 'dockerfile' || n.startsWith('dockerfile.') || n.endsWith('.dockerfile')) return readDockerfile(text);
  if (n === 'runtime.txt') return readRuntimeTxt(text);
  if (n === 'manifest.yml' || n === 'manifest.yaml') return readForgeManifestRuntime(text);
  if (n === '.python-version' || n === '.ruby-version') return readVersionFile(n === '.python-version' ? 'python' : 'ruby', n, text);
  if (n === 'go.mod') return readGoMod(text);
  if (/^(docker-)?compose(\.[\w-]+)?\.ya?ml$/.test(n)) return readCompose(n, text);
  if (n === 'bom.json' || n.endsWith('.cdx.json')) return readCycloneDx(n, text);
  if (n.endsWith('.spdx.json')) return readSpdx(n, text);
  if (n === 'pyproject.toml') return readLine(text, /^\s*(?:requires-python|python)\s*=\s*"([^"]+)"/, 'python', 'pyproject.toml');
  if (n === 'pom.xml') return readLine(text, /<(?:java\.version|maven\.compiler\.(?:release|source|target))>\s*(?:1\.)?(\d+)\s*</, 'eclipse-temurin', 'pom.xml', 'The Java release. Pick your own build of Java if it is another one.');
  if (n.endsWith('.csproj')) return readLine(text, /<TargetFrameworks?>\s*net(\d+)\.0/, 'dotnet', n);
  if (n === 'gemfile') return [...readLine(text, /^\s*ruby\s+['"]([^'"]+)['"]/, 'ruby', 'Gemfile'), ...readLine(text, /^\s*gem\s+['"]rails['"]\s*,\s*['"]([^'"]+)['"]/, 'rails', 'Gemfile')];
  throw new Error(`Cannot read "${fileName}". We read package.json, .nvmrc, .python-version, .ruby-version, go.mod, pyproject.toml, pom.xml, a .csproj, Gemfile, Dockerfile, docker-compose.yml, runtime.txt, manifest.yml and a CycloneDX or SPDX component list.`);
}

// ---------- pasted table ----------
const COLS: Record<string, string[]> = {
  name: ['component', 'name', 'service', 'system', 'asset'],
  product: ['product', 'software', 'technology', 'runtime', 'what', 'stack'],
  version: ['version', 'release', 'ver'],
  owner: ['owner', 'team', 'responsible', 'lead'],
  where: ['where', 'location', 'environment', 'env', 'host'],
  matters: ['matters', 'importance', 'criticality', 'priority', 'tier'],
};
const mattersOf = (s: string): 'high' | 'normal' | 'low' | undefined => (/^(high|critical|1|p1|tier ?1)/i.test(s) ? 'high' : /^(low|3|p3|tier ?3)/i.test(s) ? 'low' : /^(normal|medium|2|p2|tier ?2)/i.test(s) ? 'normal' : undefined);

/** Splits one row of a table, keeping a quoted cell (with commas in it) whole. */
function splitRow(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseComponentTable(raw: string): { proposals: Proposal[]; problems: string[] } {
  const text = raw.replace(/^\uFEFF/, '');
  const { delimiter, headerRow, columns } = sniffCsv(text);
  // headerRow counts every line of the text, blank ones too, so rows are cut from the unfiltered lines
  const rows = text.split(/\r?\n/).slice(headerRow + 1).filter((l) => l.trim() !== '');
  const idx: Record<string, number> = {};
  columns.forEach((c, i) => {
    for (const [k, names] of Object.entries(COLS)) if (names.includes(c.toLowerCase().trim()) && idx[k] === undefined) idx[k] = i;
  });
  const problems: string[] = [];
  if (idx.product === undefined && idx.name === undefined) return { proposals: [], problems: ['No column says what the software is. Name one "Product" or "Component".'] };
  const proposals: Proposal[] = [];
  for (const line of rows) {
    const c = splitRow(line, delimiter);
    const get = (k: string) => (idx[k] === undefined ? '' : (c[idx[k]] ?? ''));
    let productText = get('product');
    let version = get('version');
    if (!productText) productText = get('name');
    if (!version) {
      const t = parseTyped(productText);
      if (t.version) { productText = t.name; version = t.version; }
    }
    if (!productText) { problems.push(`Skipped a row with no product: "${line.slice(0, 40)}"`); continue; }
    proposals.push({ productText, version, where: `pasted table: ${line.slice(0, 60)}`, name: get('name') || undefined, owner: get('owner') || undefined, matters: mattersOf(get('matters')) });
  }
  return { proposals, problems };
}

/** Matches a proposal to the public list. A product that is not in the list is refused. */
export function resolveProposal(p: Proposal, index: IndexEntry[]): { ok: true; product: IndexEntry } | { ok: false; reason: string; suggestions: IndexEntry[] } {
  const text = p.product ?? p.productText ?? '';
  const m = matchProduct(index, text);
  if (m.product) return { ok: true, product: m.product };
  return {
    ok: false,
    suggestions: m.suggestions,
    reason: m.suggestions.length ? `No product matches "${text}". Did you mean ${m.suggestions.map((s) => s.label).join(' or ')}?` : `No product matches "${text}" in the public list.`,
  };
}

/** The action "propose a component": the product must be in the public list AND the version must match one of its releases. */
export function proposeComponent(
  input: { product: string; version: string; name: string },
  index: IndexEntry[],
  getProduct: (slug: string) => Product | undefined,
): { ok: true; product: IndexEntry; release: Release } | { ok: false; reason: string; candidates: Release[]; suggestions: IndexEntry[] } {
  const no = (reason: string, candidates: Release[] = [], suggestions: IndexEntry[] = []) => ({ ok: false as const, reason, candidates, suggestions });
  if (!input.name.trim()) return no('A name is needed.');
  const res = resolveProposal({ productText: input.product, version: input.version, where: 'proposed' }, index);
  if (!res.ok) return no(res.reason, [], res.suggestions);
  if (!input.version.trim()) return no(`A version of ${res.product.label} is needed.`);
  const data = getProduct(res.product.name);
  if (!data) return no(`The releases of ${res.product.label} could not be read from the public list.`);
  const m = matchRelease(data, input.version);
  if (!m.release) return no(`No release of ${res.product.label} matches "${input.version}". Pick one: ${m.candidates.slice(0, 5).map((r) => r.name).join(', ')}.`, m.candidates);
  return { ok: true, product: res.product, release: m.release };
}
