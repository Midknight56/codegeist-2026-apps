// Behaviour held here: bytes and lockfiles.
import { describe, expect, it } from 'vitest';
import { analyse, createRegistry, readLockfile, writeTgz } from '../src';
import { buildGarden, gardenFetch, GARDEN, SEEDS } from '../src/fixtures';

const sri = async (b: Uint8Array) => `sha512-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-512', b as BufferSource))))}`;
/** a registry that answers one version with this record and these bytes */
function one(record: object, tgz: Uint8Array) {
  return createRegistry({ fetch: (async (u: any) => {
    const url = String(u);
    if (url.endsWith('.tgz')) return new Response(tgz as BufferSource);
    if (url.includes('api.osv.dev')) return new Response('{}');
    return new Response(JSON.stringify(record));
  }) as typeof fetch });
}
const rec = (extra: object) => ({ name: 'quiet', version: '1.0.0', dist: { tarball: 'https://registry.npmjs.org/quiet/-/quiet-1.0.0.tgz' }, ...extra });

describe('the bytes that are read are the bytes the registry names', () => {
  it('refuses a package file that does not match the published fingerprint', async () => {
    const tgz = await writeTgz({ 'package.json': '{"name":"quiet","version":"1.0.0"}' });
    const reg = one(rec({ dist: { tarball: 'https://registry.npmjs.org/quiet/-/quiet-1.0.0.tgz', integrity: await sri(new TextEncoder().encode('other')) } }), tgz);
    await expect(reg.snapshot('quiet', '1.0.0')).rejects.toThrow(/does not match the fingerprint/);
  });
  it('reads install scripts and dependencies from the package.json inside the file, and says when the record hides them', async () => {
    const tgz = await writeTgz({ 'package.json': JSON.stringify({ name: 'quiet', version: '1.0.0', scripts: { postinstall: 'node x.js' }, dependencies: { hidden: '^1.0.0' } }), 'x.js': '1' });
    const s = await one(rec({ dist: { tarball: 'https://registry.npmjs.org/quiet/-/quiet-1.0.0.tgz', integrity: await sri(tgz) } }), tgz).snapshot('quiet', '1.0.0');
    const c = analyse(s, null);
    expect(c.findings.some((f) => f.rule === 'I1' && f.text.includes('postinstall'))).toBe(true);
    expect(Object.keys(s.record.dependencies ?? {})).toContain('hidden');
    expect(c.notes.join(' ')).toContain('do not say the same');
  });
  it('says nothing of the kind about the built in example', async () => {
    const reg = createRegistry({ fetch: gardenFetch() });
    const { cur, prev } = await reg.pair(GARDEN, '2.3.1');
    expect(analyse(cur, prev).notes.join(' ')).not.toContain('do not say the same');
    await buildGarden();
  });
});

describe('a second example with an ordinary install script, to approve', () => {
  it('has two findings, both new, and no outside host or secret', async () => {
    const reg = createRegistry({ fetch: gardenFetch() });
    const { cur, prev } = await reg.pair(SEEDS, '1.0.1');
    const c = analyse(cur, prev);
    expect(c.findings.filter((f) => f.severity === 'finding').map((f) => f.rule).sort()).toEqual(['I1', 'X1']);
    expect(c.findings.filter((f) => f.severity === 'finding').every((f) => f.isNew)).toBe(true);
  });
});

describe('other lock files', () => {
  it('reads yarn.lock', () => {
    const e = readLockfile(`# yarn lockfile v1\n\n"@scope/pkg@^2.0.0":\n  version "2.0.1"\n  resolved "https://registry.yarnpkg.com/x.tgz#abc"\n  integrity sha512-SC\n\nleft-pad@^1.3.0, left-pad@~1.3.0:\n  version "1.3.0"\n  integrity sha512-LP\n  dependencies:\n    other "^1.0.0"\n`);
    expect(e.map((x) => [x.name, x.version, x.integrity])).toEqual([['@scope/pkg', '2.0.1', 'sha512-SC'], ['left-pad', '1.3.0', 'sha512-LP']]);
  });
  it('reads pnpm-lock.yaml, old and new key forms', () => {
    const e = readLockfile(`lockfileVersion: '9.0'\n\nimporters:\n  .:\n    dependencies:\n      left-pad:\n        version: 1.3.0\n\npackages:\n\n  /esbuild@0.25.12:\n    resolution: {integrity: sha512-ES}\n    requiresBuild: true\n\n  '@scope/pkg@2.0.1(react@18.0.0)':\n    resolution: {integrity: sha512-SC}\n\nsnapshots:\n\n  esbuild@0.25.12: {}\n`);
    expect(e.map((x) => [x.name, x.version, x.integrity, x.hasInstallScript])).toEqual([['esbuild', '0.25.12', 'sha512-ES', true], ['@scope/pkg', '2.0.1', 'sha512-SC', false]]);
  });
});
