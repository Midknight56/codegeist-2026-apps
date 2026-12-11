// Behaviour held here: the numbers a write-up states are the numbers of the code and of the last test run.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentCounts, claimed, lastRunFiles, lastRunPassed, manifestScopes, repeats } from '../../../docs/reports/doc-counts-lib';
import { IMPLIABLE, QUESTIONS, RULES } from '@cg/engine-first-pass';

const root = path.join(__dirname, '..', '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const devpost = read('docs', 'submission', 'first-pass', 'devpost.md');
const judges = read('apps', 'first-pass', 'JUDGES.md');
const said = claimed(devpost);
const saidInJudges = claimed(judges);
const saidInProof = claimed(read('docs', 'submission', 'first-pass', 'PROOF.md'));

describe('the numbers in the write-up are the numbers of the code', () => {
  it('names the actions and skills the agent has', () => {
    const real = agentCounts(read('apps', 'first-pass', 'manifest.yml'));
    // the counts live in PROOF.md; the opening of the write-up may leave them out, and says them right if it says them
    expect(saidInProof.actionsAndSkills).toEqual([[real.actions, real.skills]]);
    for (const pair of said.actionsAndSkills) expect(pair).toEqual([real.actions, real.skills]);
  });
  it('states the test count of the last test run', () => {
    expect(saidInProof.tests.length).toBeGreaterThan(0);
    for (const n of said.tests) expect(n).toBe(lastRunPassed(read('docs', 'submission', 'first-pass', 'TEST-RUN.md')));
    for (const n of [...saidInJudges.tests, ...saidInProof.tests]) expect(n).toBe(lastRunPassed(read('docs', 'submission', 'first-pass', 'TEST-RUN.md')));
  });
  it('states the number of test files of the last test run', () => {
    const run = lastRunFiles(read('docs', 'submission', 'first-pass', 'TEST-RUN.md'));
    for (const n of [...said.files, ...saidInJudges.files, ...saidInProof.files]) expect(n).toBe(run);
  });
  it('names the number of rules there are', () => {
    expect(saidInProof.rules.length).toBeGreaterThan(0);
    for (const n of [...said.rules, ...saidInProof.rules]) expect(n).toBe(RULES.length);
  });
  it('names how many of the questions a build can answer', () => {
    expect(read('docs', 'submission', 'first-pass', 'PROOF.md')).toContain(`A build can fill in ${IMPLIABLE.length} of the ${QUESTIONS.length} questions`);
  });
  it('says nothing twice: no heading and no long paragraph of the write-up or its long form is repeated', () => {
    expect(repeats(devpost)).toEqual([]);
    expect(repeats(read('docs', 'submission', 'first-pass', 'PROOF.md'))).toEqual([]);
  });
  it('names, in the long form, which blockers come from a word guess', () => {
    const proof = read('docs', 'submission', 'first-pass', 'PROOF.md');
    expect(proof).toContain('Blockers that come from a word guess');
    for (const id of ['A5', 'G3']) expect(proof).toContain(id);
  });
  it('labels the 37% as open source builds, wherever it is said', () => {
    for (const text of [devpost, read('docs', 'submission', 'first-pass', 'PROOF.md')]) {
      for (const line of text.split('\n').filter((l) => l.includes('37%'))) expect(line).toMatch(/open source/i);
    }
  });
  it('names, in the help page, every permission the manifest asks for', () => {
    const help = read('docs', 'submission', 'first-pass', 'help.md');
    const scopes = manifestScopes(read('apps', 'first-pass', 'manifest.yml'));
    expect(scopes.length).toBeGreaterThan(0);
    for (const s of scopes) expect(help, s).toContain(s);
  });
});
