// "Add to my review" on a work item.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), world: { summary: 'Renew the cleaning contract', seen: true, assignee: 'me' as string | null, category: 'done' } }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return { ...real, jira: async () => ({ ok: world.seen, status: world.seen ? 200 : 404, json: async () => ({ fields: { summary: world.summary, assignee: world.assignee ? { accountId: world.assignee } : null, status: { statusCategory: { key: world.category } } } }) }) };
});

import { handler } from '../src/resolvers';

const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: { extension: { type: 'jira:issueAction', issue: { key: 'OPS-7' } } } } as any, { principal: { accountId: 'me' } } as any) as Promise<any>;
const src = (f: string) => readFileSync(`apps/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const doc = (f: string) => readFileSync(`docs/submission/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const draft = () => (mem.get('draft:me') as any)?.sections;

beforeEach(() => { mem.clear(); Object.assign(world, { summary: 'Renew the cleaning contract', seen: true, assignee: 'me', category: 'done' }); });

describe('"Add to my review" on a work item', () => {
  it('offers a first line that claims no more than is known, with the proof mark', async () => {
    expect(await call('noteInfo')).toEqual({ key: 'OPS-7', section: 'Achievements', text: 'I worked on: Renew the cleaning contract [OPS-7].' });
  });
  it('a title with a number in it is left out, so the line can pass', async () => {
    world.summary = 'Order 40 chairs';
    expect((await call('noteInfo')).text).toBe('I worked on this [OPS-7].');
  });
  it('saves the line into the draft, after what was there, with the mark added if it was taken out', async () => {
    mem.set('draft:me', { sections: { achievements: 'Old line [OPS-1].' } });
    expect(await call('noteWork', { text: 'I got the price down on the cleaning contract.' })).toEqual({ section: 'Achievements' });
    expect(draft().achievements).toBe('Old line [OPS-1]. I got the price down on the cleaning contract [OPS-7].');
  });
  it('keeps nothing for a work item the person cannot see', async () => {
    world.seen = false;
    await expect(call('noteWork', { text: 'x' })).rejects.toThrow('could not be read');
    expect(draft()).toBeUndefined();
  });
  it('refuses an empty line', async () => {
    await expect(call('noteWork', { text: '  ' })).rejects.toThrow('Write a line first');
  });
  it('is a button on the work item, with its own small screen', () => {
    expect(src('manifest.yml')).toMatch(/jira:issueAction:\n    - key: my-year-note\n/);
    expect(src('static/ui/src/main.tsx')).toContain("'jira:issueAction'");
    expect(src('static/ui/src/Note.tsx')).toContain('Add to my review');
  });
  it('the help pages say so', () => {
    for (const f of ['help.md', 'help-listing.md', 'devpost.md']) expect(doc(f), f).toContain('Add to my review');
  });
});

describe('it says at once when the work does not show as yours, or is not done', () => {
  const said = async (assignee: string | null, category: string) => { Object.assign(world, { assignee, category }); return (await call('noteInfo')).note; };
  it('nothing to say for your own finished work', async () => expect(await said('me', 'done')).toBeUndefined());
  it('not assigned to you and not done', async () => {
    expect(await said(null, 'new')).toBe('This is not assigned to you and is not done yet. Your draft accepts a line only where your own work shows, so it may be refused when you open it.');
  });
  it('finished work of another person', async () => {
    expect(await said('other', 'done')).toBe('This is not assigned to you. Your draft accepts a line only where your own work shows, so it may be refused when you open it.');
  });
  it('yours, still open', async () => {
    expect(await said('me', 'indeterminate')).toBe('This is not done yet. The line can stay, but do not say you finished it until it is done.');
  });
  it('never stops the line being added', async () => {
    Object.assign(world, { assignee: null, category: 'new' });
    expect(await call('noteWork', { text: 'I helped scope it.' })).toEqual({ section: 'Achievements' });
  });
  it('the screen shows it', () => expect(src('static/ui/src/Note.tsx')).toContain('{info.note && '));
});

describe('a business team is not shown counts of things it does not have', () => {
  it('pull requests, goals and teams show only when there are some', () => {
    expect(src('static/ui/src/listing.ts')).toContain('shownTiles');
    expect(src('static/ui/src/App.tsx')).toContain('shownTiles(L.counts)');
  });
});
