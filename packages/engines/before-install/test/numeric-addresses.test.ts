// Behaviour held here: numeric addresses.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyse, approvedFile, BUILD_CHECK_SCRIPT, createRegistry, type Approval } from '../src';
import { gardenFetch } from '../src/fixtures';
import { PJ, snap } from './helpers';

describe('an address written as numbers is an outside address too', () => {
  const found = (line: string) => analyse(snap({ 'package.json': PJ(), 'index.js': `${line}\n` }), null).findings.map((f) => f.rule);
  it('flags it in a link and as a host', () => {
    expect(found('fetch("http://198.51.100.7/x");')).toContain('N1');
    expect(found("const o = { hostname: '198.51.100.7' };")).toContain('N1');
  });
  it('leaves this machine and a version number alone', () => {
    expect(found('const u = "http://127.0.0.1:3000/";')).not.toContain('N1');
    expect(found('const v = "10.2.3.4-beta";')).not.toContain('N1');
  });
});

describe('the older version is read for its files only', () => {
  it('asks the list and the dependencies once, for the version being decided', async () => {
    const asked: string[] = [];
    const saved = gardenFetch();
    const f = (async (u: string, i?: unknown) => { asked.push(String(u)); return (saved as any)(u, i); }) as unknown as typeof fetch;
    await createRegistry({ fetch: f }).pair('garden-utils', '2.3.1');
    expect(asked.filter((u) => u.includes('api.osv.dev'))).toHaveLength(1);
  });
  it('gives every call a time limit', async () => {
    const signals: unknown[] = [];
    const saved = gardenFetch();
    const f = (async (u: string, i?: any) => { signals.push(i?.signal); return (saved as any)(u, i); }) as unknown as typeof fetch;
    await createRegistry({ fetch: f }).pair('garden-utils', '2.3.1');
    expect(signals.length).toBeGreaterThan(3);
    expect(signals.every((s) => s instanceof AbortSignal)).toBe(true);
  });
});

describe('a check the build runs by itself', () => {
  const approvals: Approval[] = [
    { name: 'esbuild', version: '0.25.0', fingerprint: 'sha512-good', state: 'approved', reasons: {}, approver: 'A', at: '2026-12-01' },
    { name: 'left-pad', version: '1.3.0', fingerprint: 'sha512-pad', state: 'refused', reasons: {}, approver: 'A', at: '2026-12-01' },
  ];
  const run = (packages: Record<string, object>) => {
    const dir = mkdtempSync(join(tmpdir(), 'bi-ci-'));
    writeFileSync(join(dir, 'check.mjs'), BUILD_CHECK_SCRIPT);
    writeFileSync(join(dir, 'before-install.approved.json'), approvedFile(approvals));
    writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'x' }, ...packages } }));
    try { return { code: 0, out: execFileSync(process.execPath, ['check.mjs'], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e: any) { return { code: e.status, out: String(e.stdout) + String(e.stderr) }; }
  };
  it('passes when every install script is an approved one', () => {
    const r = run({ 'node_modules/esbuild': { version: '0.25.0', integrity: 'sha512-good', hasInstallScript: true }, 'node_modules/tiny': { version: '1.0.0' } });
    expect(r.code).toBe(0);
    expect(r.out).toContain('1 install script, all approved');
  });
  it('fails the build for a script nobody approved, a refused version or other bytes', () => {
    const r = run({
      'node_modules/a/node_modules/esbuild': { version: '0.25.0', integrity: 'sha512-other', hasInstallScript: true },
      'node_modules/new-thing': { version: '2.0.0', hasInstallScript: true },
      'node_modules/left-pad': { version: '1.3.0', integrity: 'sha512-pad' },
    });
    expect(r.code).toBe(1);
    expect(r.out).toContain('esbuild 0.25.0: the file is not the one that was approved');
    expect(r.out).toContain('new-thing 2.0.0: runs a script at install and has no approval');
    expect(r.out).toContain('left-pad 1.3.0: was refused');
  });
});
