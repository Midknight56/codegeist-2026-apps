// The headline says what the draft leaves out; the assistant can be held to one project; what a site does not have reads as a plain note.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { draftMarks, forgottenWork, headline, onlyProject, sampleYear } from '@cg/engine-my-year';
import { projectNamed } from '../src/project';
import { readNotes } from '../static/ui/src/words';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const y = sampleYear();

describe('the headline', () => {
  it('says how many of the largest pieces the draft leaves out, and from when', () => {
    expect(headline(y.ledger, y.draft, y.template, 'year')).toBe('You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June.');
  });
  it('says so when there is no draft', () => {
    expect(headline(y.ledger, { sections: {} }, y.template, 'year')).toBe('You finished 143 things this year. Your draft names none of your work yet.');
  });
  it('says nothing about a draft when nothing was finished', () => {
    expect(headline({ ...y.ledger, items: [], counts: { ...y.ledger.counts, finished: 0 } }, y.draft, y.template, 'year')).toBe('You finished nothing this year.');
  });
  it('counts what is left out of all finished work when no size is known', () => {
    const items = y.ledger.items.map((i) => ({ ...i, size: 0, sizeKnown: false }));
    const named = new Set(items.filter((i) => i.kinds.includes('finished')).slice(0, 3).map((i) => i.id));
    expect(forgottenWork({ ...y.ledger, items }, named).line).toBe('Your draft leaves out 140 of the 143 things you finished. No size is known, so the oldest come first.');
  });
});

describe('one project', () => {
  const mixed = { ...y.ledger, items: [...y.ledger.items, { ...y.ledger.items.find((i) => i.source === 'jira' && i.kinds.includes('finished'))!, id: 'FPD-1', project: 'FPD', title: 'other work' }] };

  it('keeps only that project and counts it afresh', () => {
    const only = onlyProject(mixed, 'FPD');
    expect(only.items.map((i) => i.id)).toEqual(['FPD-1']);
    expect(only.counts.finished).toBe(1);
    expect(forgottenWork(only, draftMarks(y.draft, y.template, only)).largest).toHaveLength(1);
  });
  it('is found by its key or by the name a person says', async () => {
    const names = async (key: string) => ({ SAM: 'Sam Rivera work', FPD: 'First Pass demo' })[key] ?? null;
    expect(await projectNamed(mixed, 'FPD', names)).toEqual({ key: 'FPD' });
    expect(await projectNamed(mixed, 'the first pass demo project', names)).toEqual({ key: 'FPD' });
    expect(await projectNamed(mixed, 'Payroll', names)).toEqual({ reason: 'None of your work is in a project called "Payroll". Your work is in: Sam Rivera work (SAM), First Pass demo (FPD)' });
  });
  it('is asked for by the agent, on every action that reads', () => {
    const manifest = read('../manifest.yml');
    for (const key of ['my-counts', 'my-ledger', 'my-forgotten-work']) {
      const action = manifest.split(`\n    - key: ${key}\n`).pop()!.split('\n    - key: ')[0];
      expect(action).toContain('\n        project:\n');
    }
    expect(manifest).toContain('If the person names a project, pass it as project');
  });
});

describe('what a site does not have', () => {
  const list = [
    { source: 'Confluence pages', reason: 'My Year may not read Confluence here, counted Jira only', usual: true },
    { source: 'reviews, goals and teams', reason: 'the Teamwork Graph gave no answer', usual: true },
    { source: 'comments', reason: 'time ran out after 3 of 9 items' },
  ];
  it('is a quiet note, apart from a read that failed', () => {
    const n = readNotes(list);
    expect(n.usual).toBe('Not counted here: Confluence pages (My Year may not read Confluence here, counted Jira only); reviews, goals and teams (the Teamwork Graph gave no answer). That is usual where these are not set up. Everything else is counted.');
    expect(n.failed).toBe('Could not read: comments (time ran out after 3 of 9 items).');
  });
  it('is nothing when all was read', () => {
    expect(readNotes([])).toEqual({ usual: '', failed: '' });
  });
});
