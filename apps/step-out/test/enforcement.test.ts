// The one press puts BOTH rules on the step into Done: the one that reads who stepped out, and the function validator that looks up the
// acting person's own declarations. So a conflicted approver who never presses Hand over is stopped too. The same read says whether
// the project is enforced, and the panel says so in red when it is not. (Live, 9 Dec 2026: Jira's workflow API takes the function
// validator with the same rule key as the expression validator, and reads it back the same way.)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isEnforced, ruleAris, withRule } from '../src/workflow';

const APP = 'dd522e3b-fd42-40af-ae11-3e955b67ae2e';
const ENV = 'ca59f982-5976-46e8-8c3d-25e743c72e39';
const { expression, conflict } = ruleAris(APP, ENV)!;
const answer = (validators: any[] = []) => ({
  statuses: [{ statusReference: '1', statusCategory: 'TODO' }, { statusReference: '10002', statusCategory: 'DONE' }],
  workflows: [{ id: 'w-1', name: 'STO: x', description: '', version: { id: 'v', versionNumber: 0 }, statuses: [], transitions: [
    { id: '11', name: 'To Do', toStatusReference: '1', validators: [] },
    { id: '31', name: 'Mark as done', toStatusReference: '10002', validators },
  ] }],
});
const keys = (body: any) => body.workflows[0].transitions[1].validators.map((v: any) => v.parameters.key);

describe('the two rules', () => {
  it('have their own names, from the app and the environment', () => {
    expect(expression).toBe(`ari:cloud:ecosystem::extension/${APP}/${ENV}/static/step-out-not-decide`);
    expect(conflict).toBe(`ari:cloud:ecosystem::extension/${APP}/${ENV}/static/step-out-conflict-check`);
    expect(ruleAris('', ENV)).toBeNull();
  });
  it('both go on the step into Done, with the rule key Jira reads back for each', () => {
    const body = withRule(answer(), [expression, conflict], true, () => 'n')!;
    expect(keys(body)).toEqual([expression, conflict]);
    expect(body.workflows[0].transitions[1].validators.every((v: any) => v.ruleKey === 'forge:expression-validator')).toBe(true);
    expect(body.workflows[0].transitions[0].validators).toEqual([]);
  });
  it('a project that has only the first one gets the second, and nothing is added twice', () => {
    const once = withRule(answer(), [expression], true, () => 'n')!;
    const both = withRule(once, [expression, conflict], true, () => 'm')!;
    expect(keys(both)).toEqual([expression, conflict]);
    expect(withRule(both, [expression, conflict], true, () => 'k')).toBeNull();
  });
  it('both come off again, leaving what was there', () => {
    const other = { ruleKey: 'system:other', parameters: {} };
    const on = withRule(answer([other]), [expression, conflict], true, () => 'n')!;
    const off = withRule(on, [expression, conflict], false, () => 'n')!;
    expect(off.workflows[0].transitions[1].validators).toEqual([other]);
  });
});

describe('is this project enforced', () => {
  const withBoth = (a = answer()) => withRule(a, [expression, conflict], true, () => 'n')!;
  it('yes when every step into Done holds the function validator', () => {
    expect(isEnforced(withBoth(), conflict)).toBe(true);
  });
  it('no when a step into Done lacks it, even if the other rule is there', () => {
    expect(isEnforced(withRule(answer(), [expression], true, () => 'n')!, conflict)).toBe(false);
    expect(isEnforced(answer(), conflict)).toBe(false);
  });
  it('no when one of two steps into Done lacks it', () => {
    const a = withBoth();
    a.workflows[0].transitions.push({ id: '41', name: 'Cancel', toStatusReference: '10002', validators: [] } as any);
    expect(isEnforced(a, conflict)).toBe(false);
  });
  it('no when the workflow has no step into Done to hold it', () => {
    const a = answer(); a.workflows[0].transitions = [a.workflows[0].transitions[0]];
    expect(isEnforced(a, conflict)).toBe(false);
  });
});

describe('the app says so', () => {
  const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  it('the one press uses both names', () => {
    const r = src('src/rulesetup.ts');
    expect(r).toContain('ruleAris(');
    expect(r).toContain('[aris.expression, aris.conflict]');
  });
  it('a resolver answers whether a project is enforced, to the keeper or a site admin, as the app', () => {
    const res = src('src/resolvers.ts');
    const body = res.split("resolver.define('ruleStatus'")[1].split('resolver.define(')[0];
    expect(body).toContain('isSiteAdmin');
    expect(body).toContain('isKeeper');
    expect(body).toContain('ruleStatusOf(');
  });
  it('the work item panel shows the keeper a red "not enforced" line until the rule is there', () => {
    const p = src('static/ui/src/Panel.tsx');
    expect(p).toContain("invoke('ruleStatus'");
    expect(p).toContain('Not enforced:');
    expect(p).toContain('data-testid="not-enforced"');
  });
  it('the setup step shows the status of the project picked', () => {
    const p = src('static/ui/src/Page.tsx');
    expect(p).toContain("invoke('ruleStatus'");
    expect(p).toContain('Enforced');
  });
});

describe('the empty state has a next action', () => {
  it('says what to do when no approver has a declared interest', () => {
    const p = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
    expect(p).toContain("v.line.startsWith('No approver here has a declared interest')");
    expect(p).toContain('Nothing to do. If an approver is missing or the vendor is wrong, press "Change vendor or approvers".');
  });
});
