// Behaviour held here: the agent never gets stuck on a project key it made up. Found on the live site, 9 Dec 2026: the
// first conversation starter made the agent call with projectKey "FCOUNT", and the answer was an apology.
// A read answers from the project Fair Count last opened and says so. A write never changes project.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as A from '../server/rovo';

let writes: string[] = [];
const deps = {
  canSee: async (p: string) => p === 'FCDEMO',
  canEdit: async () => true,
  lastProject: async () => 'FCDEMO',
  counted: async () => A.countedOf(undefined, { source: 'sample' }),
  book: async () => ({}),
  addComment: async () => { writes.push('comment'); },
  addLabels: async () => { writes.push('labels'); },
  labelsOf: async () => [],
  componentsOf: async () => [],
  addComponent: async () => { writes.push('component'); },
  search: async () => [],
  summaries: async () => [],
} as unknown as A.Deps;
const ask = { release: '5.2', kind: 'login loop' };

describe('a project key that does not exist', () => {
  it('answers from the project last opened, and says which', async () => {
    const r = JSON.parse(await A.getShare(deps, { projectKey: 'FCOUNT', ...ask }));
    expect(r.line).toContain('There is no project "FCOUNT" that you can see. This is from FCDEMO, the project Fair Count last opened.');
    expect(r.line).toContain('5.2');
    expect(r.overItsShare).toBe(true);
    expect(r.project).toBe('FCDEMO');
  });
  it('does the same when no key is given', async () => {
    const r = JSON.parse(await A.getShare(deps, ask));
    expect(r.line).toContain('No project was named. This is from FCDEMO, the project Fair Count last opened.');
  });
  it('says which project in a list answer too', async () => {
    const r = JSON.parse(await A.signals(deps, { projectKey: 'FCOUNT' }));
    expect(r.note).toContain('This is from FCDEMO');
  });
  it('adds nothing when the key is right', async () => {
    const r = JSON.parse(await A.getShare(deps, { projectKey: 'FCDEMO', ...ask }));
    expect(r.line).not.toContain('This is from');
  });
  it('never writes into another project', async () => {
    writes = [];
    const r = await A.writeSignalNote(deps, { projectKey: 'FCOUNT', ...ask, text: '19 of 64.' });
    expect(r).toBe('Not saved. There is no project "FCOUNT" that you can see. Fair Count last opened FCDEMO: say if you mean that one.');
    const k = await A.proposeKind(deps, { projectKey: 'FCOUNT', issueKey: 'FCDEMO-1', kind: 'login loop' });
    expect(k).toMatch(/^Not saved\. There is no project "FCOUNT"/);
    expect(writes).toEqual([]);
  });
  it('keeps the old answer when no project is known either', async () => {
    const none = { ...deps, lastProject: async () => null } as A.Deps;
    expect(await A.getShare(none, { projectKey: 'FCOUNT', ...ask })).toBe('You cannot see a project with the key "FCOUNT".');
  });
});

describe('what the agent is told', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8').replace(/\r/g, '');
  it('says never to invent a key', () => {
    expect(manifest).toContain('Never invent a project key.');
  });
  it('does not force a key on a read action', () => {
    const block = manifest.slice(manifest.indexOf('\n    - key: get-share\n      name'));
    const one = block.slice(0, block.indexOf('\n    - key: ', 10));
    expect(one).toMatch(/projectKey:\n(          .*\n)*?          required: false/);
  });
});
