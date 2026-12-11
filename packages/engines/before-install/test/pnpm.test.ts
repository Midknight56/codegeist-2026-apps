// The decisions written for pnpm's allowBuilds map (pnpm.io/settings/build, read 8 Dec 2026).
import { describe, expect, it } from 'vitest';
import { pnpmAllowBuilds, type Approval } from '../src';

const a = (name: string, version: string, state: Approval['state'], installScript = true): Approval => ({ name, version, state, installScript, fingerprint: 'f', reasons: {}, approver: 'A', at: '2026-12-01' });

describe('the allowBuilds lines for pnpm-workspace.yaml', () => {
  it('allows each approved version with a script, and denies each refused one', () => {
    expect(pnpmAllowBuilds([a('esbuild', '0.25.0', 'approved'), a('@scope/tool', '1.0.0', 'approved'), a('garden-utils', '2.3.1', 'refused')]))
      .toBe("allowBuilds:\n  '@scope/tool@1.0.0': true\n  esbuild@0.25.0: true\n  garden-utils@2.3.1: false\n");
  });
  it('leaves out versions with no script at install and replaced decisions', () => {
    expect(pnpmAllowBuilds([a('tiny', '1.0.0', 'approved', false), a('old', '1.0.0', 'replaced')])).toBe('');
  });
});
