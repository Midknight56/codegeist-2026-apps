// A Jira workflow validator: a work item may not move on while its fix version is a build the gate says STOP on.
import { describe, expect, it } from 'vitest';
import { transitionAnswer } from '../src/index';

const found = (state: 'red' | 'amber' | 'green', game = 'Lanternfall', build = '0.41', summary = '2 placeholders are still in this build.') => ({ game, build, state, summary });

describe('the answer of the workflow validator', () => {
  it('lets a work item with no fix version that is a known build move on', () => {
    expect(transitionAnswer([])).toEqual({ result: true });
  });
  it('lets it move on when every build is CLEAR or CHECK', () => {
    expect(transitionAnswer([found('green'), found('amber', 'Other', '1.2')])).toEqual({ result: true });
  });
  it('stops it on STOP and says which game, which build and why, with no person named', () => {
    const r = transitionAnswer([found('red')]);
    expect(r.result).toBe(false);
    expect(r.errorMessage).toBe('Made By says STOP for build 0.41 of Lanternfall. 2 placeholders are still in this build. Open Made By from the Apps menu for the reasons.');
  });
  it('names every game that says STOP, up to three, and counts the rest', () => {
    const many = ['A', 'B', 'C', 'D', 'E'].map((g) => found('red', g));
    const r = transitionAnswer(many);
    expect(r.errorMessage).toMatch(/of A\./);
    expect(r.errorMessage).toMatch(/of C\./);
    expect(r.errorMessage).not.toMatch(/of D\./);
    expect(r.errorMessage).toMatch(/2 more games also say STOP/);
  });
  it('keeps the message short enough for the transition screen', () => {
    const r = transitionAnswer([found('red', 'G', 'v'.repeat(200), 'x'.repeat(2000))]);
    expect((r.errorMessage ?? '').length).toBeLessThanOrEqual(600);
  });
  it('is not stopped by a green build next to a red one of another name', () => {
    expect(transitionAnswer([found('green'), found('red', 'Other', '2.0')]).result).toBe(false);
  });
});
