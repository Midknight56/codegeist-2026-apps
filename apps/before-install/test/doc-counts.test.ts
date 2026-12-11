// Behaviour held here: the numbers a write-up states are the numbers of the code and of the last test run.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentCounts, claimed, lastRunFiles, lastRunPassed, manifestScopes, repeats } from '../../../docs/reports/doc-counts-lib';
import { RULE_INFO } from '@cg/engine-before-install';

const root = path.join(__dirname, '..', '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const devpost = read('docs', 'submission', 'before-install', 'devpost.md');
const judges = read('apps', 'before-install', 'JUDGES.md');
const said = claimed(devpost);
const saidInJudges = claimed(judges);
const saidInProof = claimed(read('docs', 'submission', 'before-install', 'PROOF.md'));

describe('the numbers in the write-up are the numbers of the code', () => {
  it('names the actions and skills the agent has', () => {
    const real = agentCounts(read('apps', 'before-install', 'manifest.yml'));
    expect(said.actionsAndSkills).toEqual([[real.actions, real.skills]]);
  });
  it('states the test count of the last test run', () => {
    expect(said.tests.length).toBeGreaterThan(0);
    for (const n of said.tests) expect(n).toBe(lastRunPassed(read('docs', 'submission', 'before-install', 'TEST-RUN.md')));
    for (const n of [...saidInJudges.tests, ...saidInProof.tests]) expect(n).toBe(lastRunPassed(read('docs', 'submission', 'before-install', 'TEST-RUN.md')));
  });
  it('states the number of test files of the last test run', () => {
    const run = lastRunFiles(read('docs', 'submission', 'before-install', 'TEST-RUN.md'));
    for (const n of [...said.files, ...saidInJudges.files, ...saidInProof.files]) expect(n).toBe(run);
  });
  it('names the number of rules there are', () => {
    expect(said.rules.length).toBeGreaterThan(0);
    for (const n of said.rules) expect(n).toBe(Object.keys(RULE_INFO).length);
  });
  it('says nothing twice: no heading and no long paragraph of the write-up or its long form is repeated', () => {
    expect(repeats(devpost)).toEqual([]);
    expect(repeats(read('docs', 'submission', 'before-install', 'PROOF.md'))).toEqual([]);
  });
  it('names, in the help page, every permission the manifest asks for', () => {
    const help = read('docs', 'submission', 'before-install', 'help.md');
    const scopes = manifestScopes(read('apps', 'before-install', 'manifest.yml'));
    expect(scopes.length).toBeGreaterThan(0);
    for (const s of scopes) expect(help, s).toContain(s);
  });
});
