// Behaviour held here: the script a build runs reads package-lock.json, pnpm-lock.yaml and yarn.lock, and says what each can and cannot tell.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPROVED_FILE, BUILD_CHECK_SCRIPT, lockSaysScripts, readLockfile } from '../src';

// as pnpm 8 writes it: the older form is the one that says which packages run a script
const PNPM = `lockfileVersion: '6.0'

packages:

  /esbuild@0.25.11:
    resolution: {integrity: sha512-AAAA}
    engines: {node: '>=18'}
    hasBin: true
    requiresBuild: true

  left-pad@1.3.0:
    resolution: {integrity: sha512-BBBB}

  /@scope/tool@2.0.0:
    resolution: {integrity: sha512-CCCC}
`;
// as pnpm 9 and later write it: no word about scripts at all, also not for esbuild, which has one
const PNPM9 = `lockfileVersion: '9.0'

packages:

  esbuild@0.25.11:
    resolution: {integrity: sha512-AAAA}
    engines: {node: '>=18'}
    hasBin: true
`;
const YARN = `# yarn lockfile v1

left-pad@^1.3.0:
  version "1.3.0"
  resolved "https://registry.yarnpkg.com/left-pad/-/left-pad-1.3.0.tgz#abc"
  integrity sha512-BBBB

"@scope/tool@^2.0.0":
  version "2.0.0"
  resolved "https://registry.yarnpkg.com/@scope/tool/-/tool-2.0.0.tgz#def"
  integrity sha512-CCCC
`;

function run(lockName: string, lock: string, approvals: object, extra: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'bi-guard-'));
  writeFileSync(join(dir, 'check.mjs'), BUILD_CHECK_SCRIPT);
  writeFileSync(join(dir, APPROVED_FILE), JSON.stringify(approvals));
  writeFileSync(join(dir, lockName), lock);
  try { return { code: 0, out: execFileSync(process.execPath, ['check.mjs', ...extra], { cwd: dir, encoding: 'utf8' }) }; } catch (e: any) { return { code: e.status as number, out: String(e.stdout) }; }
}
const none = { approved: [], refused: [] };

describe('the build script reads pnpm-lock.yaml', () => {
  it('fails on a version that runs a script at install and has no approval', () => {
    const r = run('pnpm-lock.yaml', PNPM, none);
    expect(r.code).toBe(1);
    expect(r.out).toContain('esbuild 0.25.11: runs a script at install and has no approval');
  });
  it('passes when that version is approved with its bytes', () => {
    const r = run('pnpm-lock.yaml', PNPM, { approved: [{ name: 'esbuild', version: '0.25.11', integrity: 'sha512-AAAA' }], refused: [] });
    expect(r.code).toBe(0);
    expect(r.out).toContain('1 install script, all approved');
  });
  it('fails when the bytes are not the approved ones', () => {
    const r = run('pnpm-lock.yaml', PNPM, { approved: [{ name: 'esbuild', version: '0.25.11', integrity: 'sha512-ZZZZ' }], refused: [] });
    expect(r.code).toBe(1);
    expect(r.out).toContain('the file is not the one that was approved');
  });
  it('fails on a refused version, scoped names too', () => {
    const r = run('pnpm-lock.yaml', PNPM, { approved: [], refused: [{ name: '@scope/tool', version: '2.0.0' }] });
    expect(r.code).toBe(1);
    expect(r.out).toContain('@scope/tool 2.0.0: was refused');
  });
});

describe('a lock file of pnpm 9 or later does not say which packages run a script', () => {
  it('passes, but never claims that the scripts are all approved', () => {
    const r = run('pnpm-lock.yaml', PNPM9, none);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('all approved');
    expect(r.out).toContain('this pnpm lock file does not say which packages run an install script');
  });
  it('still fails on a refused version', () => {
    const r = run('pnpm-lock.yaml', PNPM9, { approved: [], refused: [{ name: 'esbuild', version: '0.25.11' }] });
    expect(r.code).toBe(1);
  });
  it('is told apart from the forms that do say, in the Lockfile tab too', () => {
    expect(lockSaysScripts(PNPM9)).toBe(false);
    expect(lockSaysScripts(YARN)).toBe(false);
    expect(lockSaysScripts(PNPM)).toBe(true);
    expect(lockSaysScripts(JSON.stringify({ lockfileVersion: 3, packages: {} }))).toBe(true);
    expect(lockSaysScripts(JSON.stringify({ lockfileVersion: 1, dependencies: {} }))).toBe(false);
  });
});

describe('the build script reads yarn.lock, which does not say which packages run a script', () => {
  it('fails on a refused version', () => {
    const r = run('yarn.lock', YARN, { approved: [], refused: [{ name: 'left-pad', version: '1.3.0' }] });
    expect(r.code).toBe(1);
    expect(r.out).toContain('left-pad 1.3.0: was refused');
  });
  it('fails on other bytes than the approved ones', () => {
    const r = run('yarn.lock', YARN, { approved: [{ name: 'left-pad', version: '1.3.0', integrity: 'sha512-XXXX' }], refused: [] });
    expect(r.code).toBe(1);
    expect(r.out).toContain('left-pad 1.3.0: the file is not the one that was approved');
  });
  it('passes, and says plainly what it could not check', () => {
    const r = run('yarn.lock', YARN, none);
    expect(r.code).toBe(0);
    expect(r.out).toContain('yarn.lock does not say which packages run an install script');
    expect(r.out).not.toContain('all approved');
  });
});

describe('the script and the Lockfile tab read a lock file the same way', () => {
  it('list the same name, version and bytes for each of the two formats', () => {
    for (const [name, text] of [['pnpm-lock.yaml', PNPM], ['pnpm-lock.yaml', PNPM9], ['yarn.lock', YARN]] as const) {
      const r = run(name, text, none, ['--list']);
      const listed = JSON.parse(r.out) as { name: string; version: string; integrity?: string; hasInstallScript: boolean }[];
      const engine = readLockfile(text).map((e) => ({ name: e.name, version: e.version, integrity: e.integrity, hasInstallScript: e.hasInstallScript }));
      expect(listed.map((e) => `${e.name}@${e.version}|${e.integrity ?? ''}|${e.hasInstallScript}`).sort()).toEqual(engine.map((e) => `${e.name}@${e.version}|${e.integrity ?? ''}|${e.hasInstallScript}`).sort());
    }
  });
});
