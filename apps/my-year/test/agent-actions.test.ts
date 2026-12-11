// The agent actions check and save by the same rules as the screen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleYear } from '@cg/engine-my-year';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));

import { checkDraftText } from '@cg/engine-my-year';
import { checkMyDraft, myCounts, myForgottenWork, myLedger, saveSectionAction } from '../src/actions';
import { handler } from '../src/resolvers';

const sam = sampleYear();
const ctx = { principal: { accountId: sam.ledger.person } };
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, ctx as any);

beforeEach(() => { mem.clear(); readLedger.mockReset(); readLedger.mockResolvedValue({ ledger: sam.ledger, notes: { ms: 1 } }); });

describe('the check tool refuses what the save refuses', () => {
  it('an unknown section', () => {
    const r = checkDraftText('I led it [SAM-101].', sam.template, 'q9', sam.ledger, sam.ledger.person);
    expect(r.ok).toBe(false);
    expect((r as any).reasons[0]).toBe('There is no section "q9" in your form');
  });
  it('a text over the limit', () => {
    const r = checkDraftText('a'.repeat(20001), sam.template, 'achievements', sam.ledger, sam.ledger.person);
    expect((r as any).reasons[0]).toMatch(/too long/);
  });
});

describe('the agent can read the form it drafts', () => {
  it('counts come with the section ids, titles and kinds', async () => {
    const out = JSON.parse(await myCounts({}, ctx));
    const sections = (out.data ?? out).sections;
    expect(sections[0]).toEqual({ id: 'achievements', title: sam.template[0].title, type: 'work' });
    expect(sections.length).toBe(sam.template.length);
  });
});

describe('reads answer cleanly', () => {
  it('a failed read is a sentence, not a crash', async () => {
    readLedger.mockRejectedValue(new Error('HTTP 500'));
    for (const fn of [myLedger, myCounts, myForgottenWork]) expect(await fn({}, ctx)).toMatch(/^Could not answer\. Your work could not be read/);
    expect(await saveSectionAction({ section: 'achievements', text: 'x [SAM-101].' }, ctx)).toMatch(/^Not saved\. Your work could not be read/);
  });
  it('refuses a period or a kind it does not know, instead of guessing', async () => {
    expect(await myCounts({ period: 'since' }, ctx)).toMatch(/^Could not answer\. The period must be/);
    expect(await myLedger({ kind: 'everything' }, ctx)).toMatch(/^Could not answer\. The kind must be/);
    expect(readLedger).not.toHaveBeenCalled();
  });
  it('a read never says "Not saved"', async () => {
    for (const fn of [myLedger, myCounts, myForgottenWork, checkMyDraft]) expect(await fn({ text: '' }, {})).toMatch(/^Could not answer\./);
    expect(await checkMyDraft({ text: ' ' }, ctx)).toMatch(/^Could not answer\./);
    expect(await saveSectionAction({}, {})).toMatch(/^Not saved\./);
  });
  it('links to the work items it lists', async () => {
    const out = await myLedger({ kind: 'finished' }, ctx);
    expect(out).toMatch(/\/browse\/SAM-\d+/);
  });
  it('hands the assistant one finished line per finished item, with its own mark', async () => {
    const out = await myLedger({ kind: 'finished', order: 'largest' }, ctx);
    expect(out).toContain('"line":"I finished the supplier onboarding rewrite [SAM-101]."');
  });
});

describe('the screen and the agent share one count', () => {
  it('counting on screen leaves the copy the agent reads, so a second run is not spent', async () => {
    await call('countMine', { kind: 'year' });
    await myCounts({}, ctx);
    expect(readLedger).toHaveBeenCalledTimes(1);
  });
  it('has no resolver that checks against the made up year', async () => {
    await expect(call('check', { sectionId: 'achievements', text: 'x' })).rejects.toThrow(/no definition/);
  });
});
