import { describe, expect, it } from 'vitest';
import { analyse, approve, refuse, record, isApproved, needsReason, readLockfile, checkLockfile, type Approval } from '../src';
import { snap, PJ } from './helpers';

const mk = () => analyse(snap({ 'package.json': PJ(), 'a.js': 'eval(1);\n' }, { name: 'p', version: '1.0.0' }, { fingerprint: 'sha512-AAA' }));
const approved = (c = mk()) => {
  const r = approve(c, Object.fromEntries(needsReason(c).map((f) => [f.id, 'ok'])), 'Dana', '2026-12-15');
  if (!r.ok) throw new Error('approve');
  return r.approval;
};

describe('a refusal ends the approval of the same version', () => {
  it('approve, then refuse the same bytes: nothing is approved any more', () => {
    const c = mk();
    const a = approved(c);
    const r = refuse(c, 'Changed my mind', 'Dana', '2026-12-16');
    if (!r.ok) throw new Error('refuse');
    const list = record(record([], a), r.approval);
    expect(isApproved(list, 'p', '1.0.0', 'sha512-AAA').approved).toBe(false);
    expect(isApproved(list, 'p', '1.0.0').approved).toBe(false);
    expect(list.map((x) => x.state).sort()).toEqual(['refused', 'replaced']);
    expect(checkLockfile(readLockfile(JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/p': { version: '1.0.0', integrity: 'sha512-AAA' } } })), list).approved).toBe(0);
  });
  it('refuse, then approve later: the new approval stands and the refusal stays in the history', () => {
    const c = mk();
    const r = refuse(c, 'no', 'Dana', '1');
    if (!r.ok) throw new Error('refuse');
    const list = record(record([], r.approval), approved(c));
    expect(isApproved(list, 'p', '1.0.0', 'sha512-AAA').approved).toBe(true);
    // the refusal is still listed, marked replaced: it must not stand beside the approval
    expect(list.map((x) => x.state).sort()).toEqual(['approved', 'replaced']);
    expect(list[0].reasons).toEqual({ all: 'no' });
  });
});

describe('a fingerprint that is empty never matches', () => {
  const list = [approved()];
  it('"" is not "no fingerprint given"', () => {
    expect(isApproved(list, 'p', '1.0.0', '').approved).toBe(false);
  });
  it('none given: approved, and the answer says the bytes were not compared and returns the pinned fingerprint', () => {
    const r = isApproved(list, 'p', '1.0.0');
    expect(r.approved).toBe(true);
    expect(r.why).toContain('not compared');
    expect(r.approval?.fingerprint).toBe('sha512-AAA');
  });
  it('given and equal: approved with no warning', () => {
    const r = isApproved(list, 'p', '1.0.0', 'sha512-AAA');
    expect(r.approved).toBe(true);
    expect(r.why).not.toContain('not compared');
  });
});

describe('a lockfile entry with no fingerprint is not approved', () => {
  const a = approved();
  const lock = (pkg: Record<string, unknown>) => readLockfile(JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/p': { version: '1.0.0', ...pkg } } }));
  it.each([{}, { integrity: '' }])('entry %j', (pkg) => {
    const rep = checkLockfile(lock(pkg), [a]);
    expect(rep.approved).toBe(0);
    expect(rep.noIntegrity.map((e) => e.name)).toEqual(['p']);
  });
  it('with an install script it is also listed as uncovered', () => {
    expect(checkLockfile(lock({ hasInstallScript: true }), [a]).scriptsUncovered.map((e) => e.name)).toEqual(['p']);
  });
  it('a changed fingerprint with an install script is uncovered too', () => {
    expect(checkLockfile(lock({ integrity: 'sha512-OTHER', hasInstallScript: true }), [a]).scriptsUncovered.map((e) => e.name)).toEqual(['p']);
  });
  it('the right fingerprint is approved', () => {
    const rep = checkLockfile(lock({ integrity: 'sha512-AAA' }), [a]);
    expect(rep.approved).toBe(1);
    expect(rep.noIntegrity).toEqual([]);
  });
});
