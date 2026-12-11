// The period that was counted, saving beside the assistant, and reads that stop early.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { sampleYear } from '@cg/engine-my-year';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));
vi.mock('../src/exportpage', () => ({ exportToPage: async () => ({ title: 't', url: '/x' }), listSpaces: async () => [] }));

import { handler } from '../src/resolvers';

const sam = sampleYear();
const ctx = { principal: { accountId: sam.ledger.person } };
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, ctx as any) as Promise<any>;
const src = (f: string) => readFileSync(`apps/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const mark = sam.ledger.items.find((i) => i.kinds.includes('finished'))!.id;

beforeEach(() => { mem.clear(); readLedger.mockReset(); readLedger.mockResolvedValue({ ledger: sam.ledger, notes: { ms: 1 } }); });

describe('writing the page checks the period that was counted', () => {
  it('a count since a date is checked against the same count, with no second run', async () => {
    await call('countMine', { kind: 'since', since: '2026-03-01', sizeMode: 'points' });
    await call('exportPage', { spaceKey: 'S', kind: 'since', since: '2026-03-01', sizeMode: 'points', sections: { achievements: `I delivered it [${mark}].` } });
    expect(readLedger.mock.calls.length).toBe(1);
  });
  it('with nothing cached it reads that same period', async () => {
    await call('exportPage', { spaceKey: 'S', kind: 'since', since: '2026-03-01', sizeMode: 'points', sections: { achievements: `I delivered it [${mark}].` } });
    expect(readLedger.mock.calls[0][1].start).toBe('2026-03-01');
    expect(readLedger.mock.calls[0][3]).toBe('points');
  });
  it('the screen sends both', () => expect(src('static/ui/src/Tabs.tsx')).toMatch(/invoke\('exportPage', \{[^}]*since: data\.since, sizeMode: data\.ledger\.sizeMode/));
});

describe('saving never wipes what the assistant saved meanwhile', () => {
  it('keeps the assistant\'s section when the person did not touch it', async () => {
    await call('saveDraft', { sections: { achievements: 'a', skills: 's' } });
    mem.set(`draft:${sam.ledger.person}`, { sections: { achievements: 'a', skills: 'from the assistant' } });
    const out = await call('saveDraft', { sections: { achievements: 'a, edited', skills: 's' }, base: { achievements: 'a', skills: 's' } });
    expect(out.sections).toEqual({ achievements: 'a, edited', skills: 'from the assistant' });
    expect(out.clashed).toEqual([]);
  });
  it('says so when both changed the same section, and keeps the person\'s words', async () => {
    mem.set(`draft:${sam.ledger.person}`, { sections: { skills: 'from the assistant' } });
    const out = await call('saveDraft', { sections: { skills: 'mine' }, base: { skills: 's' } });
    expect(out.sections.skills).toBe('mine');
    expect(out.clashed).toEqual(['skills']);
  });
});

describe('reads that stop early say so', () => {
  it('history pages, long comment threads and refused reads', () => {
    const read = src('src/read.ts');
    for (const words of ['only the first pages were read', 'only the newest 100 comments', 'could not be read for']) expect(read).toContain(words);
  });
});

describe('the screens', () => {
  it('pick a start date in the header without losing the draft', () => {
    const app = src('static/ui/src/App.tsx');
    expect(app).toContain('Count from this date');
    expect(app).not.toContain("setPeriod('since'); setLeaving(false); setData(null)");
  });
  it('put a forgotten page under the documents question', () => expect(src('static/ui/src/App.tsx')).toContain('sectionFor('));
  it('open the form with its questions in it', () => expect(src('static/ui/src/Tabs.tsx')).toContain('useState(() => questionsOf(data.template))'));
  it('open the assistant on the section being written', () => {
    const tabs = src('static/ui/src/Tabs.tsx');
    expect(tabs).toContain("rovo.open({ type: 'forge', agentKey: 'my-year-agent'");
    expect(src('manifest.yml')).toContain('- key: my-year-agent');
  });
  it('show a refused export as an error block', () => expect(src('static/ui/src/Tabs.tsx')).toMatch(/\{failed && <div className="banner error" role="alert">/));
});

describe('the guides', () => {
  const doc = (f: string) => readFileSync(`docs/submission/my-year/${f}`, 'utf8');
  it('the help page covers the pages the app counts and writes; the listing has its own', () => {
    expect(doc('help.md')).toContain('Confluence');
    expect(doc('help-listing.md')).not.toMatch(/Confluence|wiki/);
  });
  it('say what the two write permissions are for', () => expect(doc('devpost.md')).toContain('only to make and remove the starter project'));
});
