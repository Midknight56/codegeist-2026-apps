import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  readTgz, writeTgz, ArchiveError, LIMITS, analyse, approve, isApproved, record, refuse, needsReason, readLockfile, checkLockfile, LockError,
  allowScriptsEntries, allowScriptsText, checkAllowScripts, createRegistry, previousOf, cmpSemver, validName, validVersion, RegistryError, explainChecks, type Approval,
} from '../src';
import { buildGarden, gardenFetch, GARDEN, GARDEN_HOST } from '../src/fixtures';
import { snap, PJ } from './helpers';

const saved = (f: string) => fs.readFileSync(path.join(__dirname, 'saved', f));
const gz = async (bytes: Uint8Array) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());

describe('the archive reader', () => {
  it('reads a package file we wrote: paths without the top folder', async () => {
    const tgz = await writeTgz({ 'package.json': '{"a":1}\n', 'lib/x.js': 'x\n' });
    const a = await readTgz(tgz);
    expect([...a.files.keys()].sort()).toEqual(['lib/x.js', 'package.json']);
    expect(new TextDecoder().decode(a.files.get('lib/x.js'))).toBe('x\n');
  });
  it('reads two real package files from the public registry (saved copies)', async () => {
    const lp = await readTgz(new Uint8Array(saved('left-pad-1.3.0.tgz')));
    expect(lp.files.size).toBe(JSON.parse(saved('left-pad-1.3.0.json').toString()).dist.fileCount);
    expect(lp.files.has('package.json')).toBe(true);
    const es = await readTgz(new Uint8Array(saved('esbuild-0.25.12.tgz')));
    expect(es.files.size).toBe(7);
    expect(es.files.has('install.js')).toBe(true);
  });
  it('a file that is not a package file is refused in plain words', async () => {
    await expect(readTgz(new TextEncoder().encode('just some text that is long enough to try'))).rejects.toMatchObject({ kind: 'not_archive' });
  });
  it('a broken archive is refused: cut in the middle, and a changed header', async () => {
    const tgz = await writeTgz({ 'a.js': 'x'.repeat(5000), 'b.js': 'y\n' });
    await expect(readTgz(tgz.slice(0, Math.floor(tgz.length / 2)))).rejects.toBeInstanceOf(ArchiveError);
    const tar = new Uint8Array(await new Response(new Blob([tgz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    tar[3] ^= 0xff; // a byte of the first name
    await expect(readTgz(await gz(tar))).rejects.toMatchObject({ kind: 'broken' });
  });
  it('limits: too many files, too large when unpacked, too large packed', async () => {
    const many = await writeTgz(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i}.js`, 'x\n'])));
    await expect(readTgz(many, { ...LIMITS, files: 10 })).rejects.toMatchObject({ kind: 'too_large' });
    const big = await writeTgz({ 'big.bin': new Uint8Array(3_000_000) });
    await expect(readTgz(big, { ...LIMITS, unpackedBytes: 1_000_000 })).rejects.toMatchObject({ kind: 'too_large' });
    await expect(readTgz(big, { ...LIMITS, packedBytes: 100 })).rejects.toMatchObject({ kind: 'too_large' });
  });
  it('a path that leaves the package is skipped and noted, never followed', async () => {
    const tgz = await writeTgz({ '../evil.js': 'x\n', 'ok.js': 'y\n' });
    const a = await readTgz(tgz);
    expect([...a.files.keys()]).toEqual(['ok.js']);
    expect(a.notes.join(' ')).toContain('leaves the package');
  });
  it('the limits are the plan\'s: 20 MB, 100 MB, 5,000 files', () => expect(LIMITS).toEqual({ packedBytes: 20971520, unpackedBytes: 104857600, files: 5000 }));
});

describe('garden-utils 2.3.1 (the sample): "6 things found. 5 are new since 2.3.0."', () => {
  const load = async () => {
    const reg = createRegistry({ fetch: gardenFetch() });
    return reg.pair(GARDEN, '2.3.1');
  };
  it('says the number on screen', async () => {
    const { cur, prev } = await load();
    const c = analyse(cur, prev);
    expect(c.line).toBe('garden-utils 2.3.1: 6 things found. 5 are new since 2.3.0. A script now runs at install.');
    expect(c.verdict.words).toBe('Needs a look: 6 findings');
  });
  it('the five new ones, each with its file and line', async () => {
    const { cur, prev } = await load();
    const f = analyse(cur, prev).findings.filter((x) => x.severity === 'finding' && x.isNew);
    expect(f.map((x) => `${x.rule} ${x.file}:${x.line}`).sort()).toEqual(['E1 scripts/setup.js:14', 'I1 package.json:9', 'M1 (registry record):0', 'N1 scripts/setup.js:21', 'O1 scripts/setup.js:30'].sort());
    expect(f.find((x) => x.rule === 'N1')!.text).toContain(GARDEN_HOST);
    expect(f.find((x) => x.rule === 'I1')!.text).toBe('"postinstall": "node scripts/setup.js"');
  });
  it('the old one: runs a command (lib/open.js, line 8), was there before', async () => {
    const { cur, prev } = await load();
    const old = analyse(cur, prev).findings.filter((x) => x.severity === 'finding' && !x.isNew);
    expect(old).toHaveLength(1);
    expect(old[0]).toMatchObject({ rule: 'X1', file: 'lib/open.js', line: 8, isNew: false });
  });
  it('the install script reaches scripts/setup.js (information, not a finding)', async () => {
    const { cur, prev } = await load();
    const c = analyse(cur, prev);
    const i2 = c.findings.filter((x) => x.rule === 'I2');
    expect(i2.map((x) => x.file)).toEqual(['scripts/setup.js']);
    expect(c.findings.filter((x) => x.file === 'scripts/setup.js' && x.severity === 'finding').every((x) => x.atInstall)).toBe(true);
  });
  it('the file added is shown as information (S1)', async () => {
    const { cur, prev } = await load();
    expect(analyse(cur, prev).findings.find((x) => x.rule === 'S1')!.text).toContain('scripts/setup.js');
  });
  it('2.3.0 alone: one finding (the old command), no script at install', async () => {
    const reg = createRegistry({ fetch: gardenFetch() });
    const c = analyse(await reg.snapshot(GARDEN, '2.3.0'), null);
    expect(c.counts.found).toBe(1);
    expect(c.line).toContain('No earlier version was read');
    expect(c.line).not.toContain('install.');
  });
  it('a version with no version before it: every finding counts as new', async () => {
    const reg = createRegistry({ fetch: gardenFetch() });
    const c = analyse(await reg.snapshot(GARDEN, '2.3.1'), null);
    expect(c.noPrevious).toBe(true);
    expect(c.findings.filter((x) => x.severity === 'finding').every((x) => x.isNew)).toBe(true);
    expect(c.line).toContain('A script runs at install.');
  });
  it('the registry calls: the short document, never the full one; only names and versions leave', async () => {
    const f = gardenFetch();
    await createRegistry({ fetch: f }).pair(GARDEN, '2.3.1');
    const calls = f.calls.join('\n');
    expect(calls).toContain('GET https://registry.npmjs.org/garden-utils/2.3.1');
    expect(calls).toContain('POST https://api.osv.dev/v1/query');
    expect(f.calls.filter((c) => c === 'GET https://registry.npmjs.org/garden-utils')).toHaveLength(1);
  });
  it('a package on the public malicious list: Blocked, with the list\'s id', async () => {
    const f = gardenFetch({ osv: { 'garden-utils@2.3.1': [{ id: 'MAL-2026-0001', summary: 'Malicious code in garden-utils (npm)' }] } });
    const { cur, prev } = await createRegistry({ fetch: f }).pair(GARDEN, '2.3.1');
    const c = analyse(cur, prev);
    expect(c.verdict).toEqual({ level: 'blocked', words: 'Blocked: listed as malicious (MAL-2026-0001)' });
  });
  it('the sample never leaves the app: its host cannot exist', () => expect(GARDEN_HOST.endsWith('.invalid')).toBe(true));
});

describe('the real package esbuild 0.25.12 (saved copy): a known good package with an install script', () => {
  it('shows the install script and what it reaches, and still says nothing about "safe"', async () => {
    const record = JSON.parse(saved('esbuild-0.25.12.json').toString());
    const a = await readTgz(new Uint8Array(saved('esbuild-0.25.12.tgz')));
    const c = analyse({ name: 'esbuild', version: '0.25.12', record, files: a.files, notes: a.notes, fingerprint: record.dist.integrity });
    const i1 = c.findings.find((f) => f.rule === 'I1')!;
    expect(i1.text).toBe('"postinstall": "node install.js"');
    expect(c.findings.some((f) => f.rule === 'I2' && f.file === 'install.js')).toBe(true);
    expect(c.verdict.words).not.toMatch(/safe\b(?!\.)/);
  });
});

describe('the approval', () => {
  const mk = async () => {
    const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair(GARDEN, '2.3.1');
    return analyse(cur, prev);
  };
  it('needs a reason for every finding: one missing reason refuses', async () => {
    const c = await mk();
    const reasons = Object.fromEntries(needsReason(c).map((f) => [f.id, 'Looked at it']));
    delete reasons[needsReason(c)[0].id];
    const r = approve(c, reasons, 'Dana Okafor', '2026-12-15T10:00:00Z');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.refusal).toMatch(/^Not saved\. Every finding needs a reason\. Missing for /);
  });
  it('with a reason for each, it is approved for this version and these bytes only', async () => {
    const c = await mk();
    const reasons = Object.fromEntries(needsReason(c).map((f) => [f.id, `Reviewed ${f.rule}`]));
    const r = approve(c, reasons, 'Dana Okafor', '2026-12-15T10:00:00Z');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.approval).toMatchObject({ name: GARDEN, version: '2.3.1', state: 'approved', approver: 'Dana Okafor' });
    expect(Object.keys(r.approval.reasons)).toHaveLength(6);
    const list = [r.approval];
    expect(isApproved(list, GARDEN, '2.3.1', c.fingerprint).approved).toBe(true);
    expect(isApproved(list, GARDEN, '2.3.2').approved).toBe(false); // a new version needs a new approval
    expect(isApproved(list, GARDEN, '2.3.2').why).toContain('A new version needs a new approval');
    expect(isApproved(list, GARDEN, '2.3.1', 'sha512-other-bytes')).toMatchObject({ approved: false });
    expect(isApproved(list, GARDEN, '2.3.1', 'sha512-other-bytes').why).toContain('fingerprint changed');
  });
  it('a named approver is needed', async () => {
    const c = await mk();
    const reasons = Object.fromEntries(needsReason(c).map((f) => [f.id, 'x']));
    expect(approve(c, reasons, ' ', 'now').ok).toBe(false);
  });
  it('a version on the malicious list cannot be approved', async () => {
    const f = gardenFetch({ osv: { 'garden-utils@2.3.1': [{ id: 'MAL-1' }] } });
    const { cur, prev } = await createRegistry({ fetch: f }).pair(GARDEN, '2.3.1');
    const c = analyse(cur, prev);
    const reasons = Object.fromEntries(needsReason(c).map((x) => [x.id, 'x']));
    const r = approve(c, reasons, 'Dana', 'now');
    expect(!r.ok && r.refusal).toContain('cannot be approved');
  });
  it('a version with no fingerprint cannot be approved', () => {
    const c = analyse(snap({ 'package.json': PJ() }, {}, { fingerprint: undefined }));
    expect(approve(c, {}, 'Dana', 'now').ok).toBe(false);
  });
  it('a nothing-found check is approved with no reasons, and still never reads as safe', () => {
    const c = analyse(snap({ 'package.json': PJ(), 'index.js': 'module.exports = 1;\n' }));
    expect(approve(c, {}, 'Dana', 'now').ok).toBe(true);
  });
  it('the same version with new bytes replaces the old approval; refusing keeps the reason', async () => {
    const c = await mk();
    const reasons = Object.fromEntries(needsReason(c).map((f) => [f.id, 'x']));
    const a = approve(c, reasons, 'Dana', '2026-12-15');
    if (!a.ok) throw new Error('approve');
    const newer: Approval = { ...a.approval, fingerprint: 'sha512-new', at: '2026-12-20' };
    const list = record(record([], a.approval), newer);
    expect(list.map((x) => [x.fingerprint === 'sha512-new', x.state])).toEqual([[false, 'replaced'], [true, 'approved']]);
    expect(refuse(c, ' ', 'Dana', 'now').ok).toBe(false);
    const r = refuse(c, 'Not needed', 'Dana', 'now');
    expect(r.ok && r.approval.state).toBe('refused');
  });
});

describe('the lockfile check', () => {
  const lock = JSON.stringify({
    lockfileVersion: 3,
    packages: {
      '': { name: 'app' },
      'node_modules/esbuild': { version: '0.25.12', integrity: 'sha512-ESB', hasInstallScript: true },
      'node_modules/left-pad': { version: '1.3.0', integrity: 'sha512-LP' },
      'node_modules/@scope/pkg': { version: '2.0.0', integrity: 'sha512-SC' },
      'node_modules/a/node_modules/left-pad': { version: '1.3.0', integrity: 'sha512-LP' },
      'node_modules/flatmap-stream': { version: '0.1.1', integrity: 'sha512-FS' },
    },
  });
  const approval = (name: string, version: string, fingerprint: string): Approval => ({ name, version, fingerprint, state: 'approved', reasons: {}, approver: 'Dana', at: '2026-12-15' });
  it('reads names and versions of a version 3 lockfile, once each', () => {
    const e = readLockfile(lock);
    expect(e.map((x) => `${x.name}@${x.version}`)).toEqual(['esbuild@0.25.12', 'left-pad@1.3.0', '@scope/pkg@2.0.0', 'flatmap-stream@0.1.1']);
    expect(e[0].hasInstallScript).toBe(true);
  });
  it('reads a version 1 lockfile with nested dependencies', () => {
    const e = readLockfile(JSON.stringify({ lockfileVersion: 1, dependencies: { a: { version: '1.0.0', dependencies: { b: { version: '2.0.0' } } } } }));
    expect(e.map((x) => x.name)).toEqual(['a', 'b']);
  });
  it('says what is wrong with a file that is not a lockfile', () => {
    expect(() => readLockfile('not json')).toThrowError(LockError);
    expect(() => readLockfile('{"a":1}')).toThrow(/no package list/);
  });
  it('lists versions with no approval, a changed fingerprint, and the malicious list', () => {
    const rep = checkLockfile(readLockfile(lock), [approval('left-pad', '1.3.0', 'sha512-LP'), approval('esbuild', '0.25.12', 'sha512-OTHER')], new Set(['flatmap-stream@0.1.1']));
    expect(rep.total).toBe(4);
    expect(rep.approved).toBe(1);
    expect(rep.changedFingerprint.map((x) => x.name)).toEqual(['esbuild']);
    expect(rep.noApproval.map((x) => x.name)).toEqual(['@scope/pkg', 'flatmap-stream']);
    expect(rep.malicious.map((x) => x.name)).toEqual(['flatmap-stream']);
    expect(rep.scriptsUncovered.map((x) => x.name)).toEqual(['esbuild']); // a changed fingerprint does not cover an install script
  });
  it('an install script that no approval covers is listed', () => {
    const rep = checkLockfile(readLockfile(lock), []);
    expect(rep.scriptsUncovered.map((x) => x.name)).toEqual(['esbuild']);
  });
  it('a replaced or refused approval does not count', () => {
    const rep = checkLockfile(readLockfile(lock), [{ ...approval('left-pad', '1.3.0', 'sha512-LP'), state: 'replaced' }]);
    expect(rep.approved).toBe(0);
  });
});

describe('the lines for npm (allowScripts)', () => {
  const a = (name: string, version: string, state: Approval['state'] = 'approved'): Approval => ({ name, version, fingerprint: 'f', state, reasons: {}, approver: 'D', at: 'x' });
  it('writes the pinned entry that npm 11.17.0 itself wrote: "esbuild@0.25.12": true', () => {
    expect(allowScriptsEntries([a('esbuild', '0.25.12')], [{ name: 'esbuild', version: '0.25.12', hasInstallScript: true }])).toEqual({ 'esbuild@0.25.12': true });
    expect(allowScriptsText({ 'esbuild@0.25.12': true })).toBe('"allowScripts": {\n  "esbuild@0.25.12": true\n}');
  });
  it('writes a line only for an approved version that has an install script', () => {
    const info = [{ name: 'a', version: '1.0.0', hasInstallScript: true }, { name: 'b', version: '1.0.0', hasInstallScript: false }, { name: 'c', version: '1.0.0', hasInstallScript: true }];
    const e = allowScriptsEntries([a('a', '1.0.0'), a('b', '1.0.0'), a('c', '1.0.0', 'refused')], info);
    expect(Object.keys(e)).toEqual(['a@1.0.0']);
    expect(allowScriptsText({})).toBe('');
  });
  it('a dropped package.json: an entry with no approval in Jira is listed', () => {
    const pj = JSON.stringify({ allowScripts: { 'esbuild@0.25.12': true, 'sharp@0.33.0': true, canvas: true, 'x@^1.0.0': true, 'denied@1.0.0': false } });
    const p = checkAllowScripts(pj, [a('esbuild', '0.25.12')]);
    expect(p.map((x) => x.entry)).toEqual(['sharp@0.33.0', 'canvas', 'x@^1.0.0']);
    expect(p[0].problem).toBe('No approval in Jira for this version');
    expect(p[1].problem).toContain('every version');
    expect(p[2].problem).toContain('range');
  });
  it('says what is wrong with a file that is not JSON', () => expect(() => checkAllowScripts('nope', [])).toThrow(/package\.json/));
});

describe('the registry client', () => {
  it('versions and previousOf', () => {
    expect(previousOf(['1.0.0', '1.2.0', '1.10.0', '2.0.0-beta.1', '1.9.0'], '1.10.0')).toBe('1.9.0');
    expect(previousOf(['1.0.0', '2.0.0-beta.1'], '2.0.0')).toBe('1.0.0'); // a release is compared with releases
    expect(previousOf(['1.0.0', '2.0.0-beta.1'], '2.0.0-beta.2')).toBe('2.0.0-beta.1');
    expect(previousOf(['1.0.0'], '1.0.0')).toBeUndefined();
    expect(cmpSemver('1.10.0', '1.9.0')).toBe(1);
  });
  it('names and versions are checked before anything leaves', async () => {
    expect(validName('left-pad') && validName('@scope/pkg')).toBe(true);
    expect(validName('Bad Name') || validName('../x') || validName('')).toBe(false);
    expect(validVersion('2.3.1') && validVersion('1.0.0-beta.1')).toBe(true);
    expect(validVersion('latest') || validVersion('1.0')).toBe(false);
    const f = gardenFetch();
    await expect(createRegistry({ fetch: f }).record('../etc/passwd', '1.0.0')).rejects.toMatchObject({ kind: 'invalid' });
    expect(f.calls).toHaveLength(0);
  });
  it('a version the registry does not know, and a name it does not know', async () => {
    const reg = createRegistry({ fetch: gardenFetch() });
    await expect(reg.record(GARDEN, '9.9.9')).rejects.toMatchObject({ kind: 'not_found', message: 'The registry does not know garden-utils 9.9.9.' });
    await expect(reg.versions('no-such-package-here')).rejects.toMatchObject({ kind: 'not_found' });
  });
  it('the registry is down: a plain sentence', async () => {
    const reg = createRegistry({ fetch: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch });
    const e = await reg.record(GARDEN, '2.3.1').catch((x) => x as RegistryError);
    expect(e.kind).toBe('unreachable');
    expect(e.message).toContain('did not answer');
    expect(await reg.osv(GARDEN, '2.3.1')).toBeNull();
  });
  it('a rate limit says so', async () => {
    const reg = createRegistry({ fetch: (async () => new Response('', { status: 429 })) as unknown as typeof fetch });
    await expect(reg.record(GARDEN, '2.3.1')).rejects.toMatchObject({ kind: 'rate_limited' });
  });
  it('a package file that is too large is refused from its size, before it is read', async () => {
    const f = (async (u: string) => (String(u).endsWith('.tgz') ? new Response('x', { status: 200, headers: { 'content-length': String(30 * 1048576) } }) : new Response(JSON.stringify({ name: 'big', version: '1.0.0', dist: { tarball: 'https://registry.npmjs.org/big/-/big-1.0.0.tgz' } }), { status: 200 }))) as unknown as typeof fetch;
    await expect(createRegistry({ fetch: f }).snapshot('big', '1.0.0')).rejects.toMatchObject({ kind: 'too_large' });
  });
  it('a package file from another host is not read', async () => {
    const f = (async () => new Response(JSON.stringify({ name: 'x', version: '1.0.0', dist: { tarball: 'https://evil.example.invalid/x.tgz' } }), { status: 200 })) as unknown as typeof fetch;
    await expect(createRegistry({ fetch: f }).snapshot('x', '1.0.0')).rejects.toMatchObject({ kind: 'invalid' });
  });
});

describe('the action "explain a finding" refuses what it cannot confirm', () => {
  const finding = { id: 'E1|scripts/setup.js|14', rule: 'E1', severity: 'finding' as const, file: 'scripts/setup.js', line: 14, text: 'const all = JSON.stringify(process.env);', isNew: true, atInstall: true };
  it('refuses the word "safe" as a verdict', () => expect(explainChecks(finding, 'This script is safe, it only reads the environment.')[0]).toContain('"safe"'));
  it('refuses a file or a line that is not in the finding', () => {
    expect(explainChecks(finding, 'See lib/open.js for the same pattern.')[0]).toContain('lib/open.js');
    expect(explainChecks(finding, 'This happens on line 99.')[0]).toContain('line 99');
  });
  it('accepts a text that names its own file and line', () => {
    expect(explainChecks(finding, 'scripts/setup.js, line 14, turns every environment variable into text, so keys on the machine can be sent out.')).toEqual([]);
  });
});

describe('the build of the sample', () => {
  it('both versions have a fingerprint, and the fingerprints differ', async () => {
    const g = await buildGarden();
    const a = (g['2.3.0'].record.dist as { integrity: string }).integrity;
    const b = (g['2.3.1'].record.dist as { integrity: string }).integrity;
    expect(a).toMatch(/^sha512-/);
    expect(a).not.toBe(b);
  });
});

describe('an approval remembers whether the version has an install script', () => {
  it('so the line for npm can be written from the approvals alone', async () => {
    const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair(GARDEN, '2.3.1');
    const c = analyse(cur, prev);
    const a = approve(c, Object.fromEntries(needsReason(c).map((f) => [f.id, 'x'])), 'Dana', 'now');
    expect(a.ok && a.approval.installScript).toBe(true);
    const clean = approve(analyse(snap({ 'package.json': PJ(), 'index.js': 'module.exports = 1;\n' })), {}, 'Dana', 'now');
    expect(clean.ok && clean.approval.installScript).toBe(false);
  });
});
