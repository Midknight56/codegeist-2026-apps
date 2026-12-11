// Behaviour held here: asked about a work item by its key, the store impact action reads that work item (its words and
// its store impact tags) and does not read the key itself as the words of a change. Found on the live site, 9 Dec 2026:
// the agent passed {"text":"FPDEMO-24"} and was told no store words were found.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as A from '../server/rovo';

const item = { summary: 'Backup to the cloud', description: '', labels: ['cg-sample', 'si-sign-in'] };
const deps = { workItem: async (k: string) => (k === 'FPDEMO-24' ? item : k === 'FPDEMO-9' ? { summary: 'Voice note on a plant', description: 'Add a rewarded video ad to it.', labels: [] } : null) } as unknown as A.Deps;
const ask = async (input: object) => A.storeImpactForChange(deps, input as any);

describe('a work item named by its key', () => {
  for (const input of [{ text: 'FPDEMO-24' }, { issueKey: 'FPDEMO-24' }, { text: 'fpdemo-24' }, { text: 'What does FPDEMO-24 change for the store answers?' }]) {
    it(`reads the work item for ${JSON.stringify(input)}`, async () => {
      const r = JSON.parse(await ask(input));
      expect(r.tags).toEqual(['sign-in']);
      expect(r.questions.length).toBeGreaterThan(0);
      expect(r.line).toContain('FPDEMO-24 "Backup to the cloud"');
      expect(r.line).toContain('Tagged on the work item: sign-in.');
    });
  }
  it('reads the words of the work item when it has no tag, and says so', async () => {
    const r = JSON.parse(await ask({ issueKey: 'FPDEMO-9' }));
    expect(r.tags).toContain('ads');
    expect(r.line).toContain('No tag is on the work item: read from its words.');
  });
  it('says when the person cannot see it', async () => {
    expect(await ask({ issueKey: 'ABC-1' })).toBe('You cannot see a work item with the key "ABC-1".');
  });
  it('still reads a described change as words, even one that names a work item', async () => {
    const r = JSON.parse(await ask({ text: 'Add Google sign in, see ABC-1' }));
    expect(r.tags).toContain('sign-in');
  });
});

describe('the action the agent sees', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8').replace(/\r/g, '');
  const action = manifest.slice(manifest.indexOf('- key: store-impact-for-change\n      name'), manifest.indexOf('- key: release-readiness\n      name'));
  it('takes a work item key as its own input, and does not demand a text', () => {
    expect(action).toContain('issueKey:');
    expect(action).toContain('A work item key such as ABC-12');
    expect(action).not.toContain('required: true');
  });
});
