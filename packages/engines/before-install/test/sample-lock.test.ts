// The built in lockfile: one click shows the lockfile report with no file to pick.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLockfile, readLockfile, sampleLockfile, type Approval } from '../src';

const approved: Approval = { name: 'garden-utils', version: '2.3.0', fingerprint: 'sha512-abc', state: 'approved', reasons: {}, approver: 'A', at: '2026-12-01' };

describe('the built in lockfile', () => {
  it('holds garden-utils 2.3.1 with its install script, and only names of our own', () => {
    const entries = readLockfile(sampleLockfile([approved]));
    expect(entries.map((e) => e.name).every((n) => n.startsWith('garden-'))).toBe(true);
    expect(entries.find((e) => e.name === 'garden-utils' && e.version === '2.3.1')).toMatchObject({ hasInstallScript: true });
    expect(entries.length).toBeGreaterThanOrEqual(4);
  });
  it('shows the approved version as approved and the new one with no approval', () => {
    const r = checkLockfile(readLockfile(sampleLockfile([approved])), [approved]);
    expect(r).toMatchObject({ approved: 1, changedFingerprint: [], malicious: [] });
    expect(r.scriptsUncovered.map((e) => `${e.name} ${e.version}`)).toEqual(['garden-utils 2.3.1', 'garden-seed-index 1.0.1']);
  });
  it('after the new version is approved too, it reads as approved, with no false alarm about a fingerprint', () => {
    const both = [approved, { ...approved, version: '2.3.1', fingerprint: 'sha512-def' }, { ...approved, name: 'garden-seed-index', version: '1.0.1', fingerprint: 'sha512-seed' }];
    const r = checkLockfile(readLockfile(sampleLockfile(both)), both);
    expect(r).toMatchObject({ approved: 3, changedFingerprint: [], scriptsUncovered: [] });
  });
  it('reads with nothing approved too', () => {
    const r = checkLockfile(readLockfile(sampleLockfile([])), []);
    expect(r.approved).toBe(0);
    expect(r.changedFingerprint).toEqual([]);
  });
  it('the screen offers it, and reading it sends nothing anywhere', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'apps', 'before-install', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('Or use a sample lockfile:');
    const body = /const useSampleLock = \(\) => \{([\s\S]*?)\r?\n {2}\};/.exec(app);
    expect(body, 'no handler for the sample lockfile').not.toBeNull();
    expect(body![1]).not.toMatch(/call[<(]/);
  });
});
