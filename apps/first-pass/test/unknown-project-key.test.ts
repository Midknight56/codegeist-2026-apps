// Behaviour held here: the agent never gets stuck on a project key it made up or left out (the first conversation
// starter names none). A read answers from the project First Pass last opened and says so. A write never changes project.
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../server/rovo';
import { sampleState, type AppState } from '../static/desk/src/model';
import { SAMPLE_ITEMS } from '../../../packages/engines/first-pass/src/fixtures/sample';

let state: AppState;
let writes: string[] = [];
const deps = {
  canSee: async (p: string) => p === 'FPDEMO',
  canEdit: async () => true,
  lastProject: async () => 'FPDEMO',
  state: async () => state,
  items: async () => SAMPLE_ITEMS,
  saveRejections: async () => { writes.push('rejections'); },
  today: () => '2026-12-15',
} as unknown as A.Deps;
beforeEach(async () => { state = await sampleState({}, '2026-12-15T10:00:00Z', { app: 'first-pass', loadedAt: '2026-12-15T10:00:00Z', items: [] }); writes = []; });

describe('a project key that does not exist', () => {
  it('answers whether the release can be sent from the project last opened, and says which', async () => {
    for (const input of [{ projectKey: 'FPASS' }, {}]) {
      const r = JSON.parse(await A.releaseReadiness(deps, input));
      expect(r.line).toContain('This is from FPDEMO, the project First Pass last opened.');
      expect(r.project).toBe('FPDEMO');
      expect(r.blockers.length).toBeGreaterThan(0);
    }
  });
  it('adds nothing when the key is right', async () => {
    expect(JSON.parse(await A.releaseReadiness(deps, { projectKey: 'FPDEMO' })).line).not.toContain('This is from');
  });
  it('never writes into another project', async () => {
    const r = await A.fileRejection(deps, { projectKey: 'FPASS', store: 'apple', ruleId: 'A1', version: '2.4.0', quote: 'the demo account did not work', pastedText: 'We could not sign in: the demo account did not work (Guideline 2.1).' });
    expect(r).toBe('Not saved. There is no project "FPASS" that you can see. First Pass last opened FPDEMO: say if you mean that one.');
    expect(writes).toEqual([]);
  });
});

describe('what the agent is told', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8').replace(/\r/g, '');
  it('says never to invent a key', () => {
    expect(manifest).toContain('Never invent a project key.');
  });
});
