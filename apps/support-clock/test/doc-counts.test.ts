// Behaviour held here: the numbers a write-up states are the numbers of the code and of the last test run.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentCounts, claimed, lastRunFiles, lastRunPassed, manifestScopes, repeats } from '../../../docs/reports/doc-counts-lib';


const root = path.join(__dirname, '..', '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const devpost = read('docs', 'submission', 'support-clock', 'devpost.md');
const judges = read('apps', 'support-clock', 'JUDGES.md');
const said = claimed(devpost);
const saidInJudges = claimed(judges);
const saidInProof = claimed(read('docs', 'submission', 'support-clock', 'PROOF.md'));

describe('the numbers in the write-up are the numbers of the code', () => {
  it('names the actions and skills the agent has', () => {
    const real = agentCounts(read('apps', 'support-clock', 'manifest.yml'));
    expect(said.actionsAndSkills).toEqual([[real.actions, real.skills]]);
  });
  it('states the test count of the last test run', () => {
    expect(said.tests.length).toBeGreaterThan(0);
    for (const n of said.tests) expect(n).toBe(lastRunPassed(read('docs', 'submission', 'support-clock', 'TEST-RUN.md')));
    for (const n of [...saidInJudges.tests, ...saidInProof.tests]) expect(n).toBe(lastRunPassed(read('docs', 'submission', 'support-clock', 'TEST-RUN.md')));
  });
  it('states the number of test files of the last test run', () => {
    const run = lastRunFiles(read('docs', 'submission', 'support-clock', 'TEST-RUN.md'));
    for (const n of [...said.files, ...saidInJudges.files, ...saidInProof.files]) expect(n).toBe(run);
  });

  it('says nothing twice: no heading and no long paragraph of the write-up or its long form is repeated', () => {
    expect(repeats(devpost)).toEqual([]);
    expect(repeats(read('docs', 'submission', 'support-clock', 'PROOF.md'))).toEqual([]);
  });
  it('names, in the help page, every permission the manifest asks for', () => {
    const help = read('docs', 'submission', 'support-clock', 'help.md');
    const scopes = manifestScopes(read('apps', 'support-clock', 'manifest.yml'));
    expect(scopes.length).toBeGreaterThan(0);
    for (const s of scopes) expect(help, s).toContain(s);
  });
});

// "Clears the entries" reads as "deletes them". Switching the daily run on approves what is listed; nothing is removed.
describe('what switching the daily run on does is said so nobody reads it as deleting', () => {
  const places = [
    ['docs', 'submission', 'support-clock', 'help.md'], ['docs', 'submission', 'support-clock', 'devpost.md'], ['docs', 'submission', 'support-clock', 'devpost-paste.md'],
    ['docs', 'submission', 'support-clock', 'TEST-RUN.md'], ['apps', 'support-clock', 'README.md'], ['apps', 'support-clock', 'static', 'desk', 'src', 'App.tsx'],
  ];
  it('never says that anything on the list is cleared', () => {
    for (const p of places) expect(read(...p).match(/\bclear(s|ed|ing)?\b[^.\n]{0,40}\b(entries|entry|list)\b/i)?.[0] ?? null, p.join('/')).toBeNull();
  });
  it('says on the screen and on the help page that it approves what is already listed', () => {
    for (const p of [places[0], places[5]]) expect(read(...p), p.join('/')).toContain('approves, in your name, the entries already on the list');
  });
});
