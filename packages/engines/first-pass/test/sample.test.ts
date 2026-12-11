import { describe, expect, it } from 'vitest';
import { readApk, readIpa, runPacks, verdict, rejectionMemory, staleAnswers, parseNotes, releaseNotesTruth, noteCount, RULES, type Context } from '../src';
import {
  ipaWithFaults, ipaClean, apkWithAds, sampleAnswers, fixDataFormAds, SAMPLE_LINKS, SAMPLE_REJECTIONS, SAMPLE_ITEMS, SAMPLE_NOTES, SAMPLE_STORES,
} from '../src/fixtures';
import { NOW } from './helpers';

async function ctx(ipa: Uint8Array, answers = sampleAnswers()): Promise<Context> {
  return { now: NOW, ios: await readIpa(ipa), android: await readApk(apkWithAds()), answers, links: SAMPLE_LINKS };
}
const stores = [...SAMPLE_STORES];

describe('Pocket Garden 2.4.0 (plan section 13)', () => {
  it('says: Do not send. 3 things would fail review. 2 warnings.', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores, SAMPLE_REJECTIONS);
    const v = verdict(res);
    expect(v.headline).toBe('Do not send. 3 things would fail review. 2 warnings.');
    expect(res.filter((r) => r.blocks).map((r) => r.ruleId).sort()).toEqual(['A10', 'A5', 'G3']);
  });
  it('blocker 1: the ads kit and the data form', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores);
    expect(res.find((r) => r.ruleId === 'G3')!.message).toBe('The build holds an ads kit. The data form says no ad data.');
  });
  it('blocker 2: two tracking domains while tracking is off', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores);
    expect(res.find((r) => r.ruleId === 'A10')!.message).toBe('The privacy file lists 2 tracking domains but says tracking is off.');
  });
  it('blocker 3: the camera text is a default again, and it failed before on 2.2.0', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores, SAMPLE_REJECTIONS);
    const a5 = res.find((r) => r.ruleId === 'A5' && !r.secondary)!;
    expect(a5.message).toBe('The camera text is a default.');
    expect(a5.failedBefore?.[0]).toMatchObject({ version: '2.2.0', ruleId: 'A5' });
  });
  it('the two warnings are the missing block control and the microphone text that is missing', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores);
    expect(res.filter((r) => r.level === 'WARN' && r.status === 'fail').map((r) => r.ruleId).sort()).toEqual(['A5', 'A8']);
  });
  it('fix the answer, drop the clean build: Send it. 0 blockers. 2 warnings.', async () => {
    const res = runPacks(await ctx(ipaClean(), fixDataFormAds(sampleAnswers(), NOW)), stores, SAMPLE_REJECTIONS);
    expect(verdict(res).headline).toBe('Send it. 0 blockers. 2 warnings.');
    expect(rejectionMemory(SAMPLE_REJECTIONS, res).line).toBe('Rules you failed before: 2 of 2 checked again.');
  });
  it('rejection memory also holds on the failing version, and shows how each rule stands now', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores, SAMPLE_REJECTIONS);
    const mem = rejectionMemory(SAMPLE_REJECTIONS, res);
    expect(mem.line).toBe('Rules you failed before: 2 of 2 checked again.');
    expect(mem.items.map((i) => [i.rejection.ruleId, i.now])).toEqual([['A5', 'fail'], ['A2', 'pass']]);
  });
  it('a rejection of a store that is switched off is not checked again', async () => {
    const res = runPacks(await ctx(ipaClean()), ['google'], SAMPLE_REJECTIONS);
    expect(rejectionMemory(SAMPLE_REJECTIONS, res).line).toBe('Rules you failed before: 0 of 2 checked again.');
  });
  it('with the G3 rule taken out of the packs the sample shows 2 blockers, not 3', async () => {
    const res = runPacks(await ctx(ipaWithFaults()), stores, [], RULES.filter((r) => r.id !== 'G3'));
    expect(verdict(res).headline).toBe('Do not send. 2 things would fail review. 2 warnings.');
  });
});

describe('stale answers', () => {
  it('the data form ads answer is stale because of PG-212, and the subscription answer because of PG-211', () => {
    const s = staleAnswers(sampleAnswers(), SAMPLE_ITEMS);
    expect(s).toHaveLength(2);
    expect(s.find((x) => x.questionId === 'google.dataFormAds')).toMatchObject({ because: { key: 'PG-212', tag: 'ads' } });
    expect(s.find((x) => x.questionId === 'apple.hasSubscriptions')).toMatchObject({ because: { key: 'PG-211', tag: 'purchases' } });
  });
  it('answering the subscription question again clears that one and leaves the other', () => {
    const answers = { ...sampleAnswers(), 'apple.hasSubscriptions': { value: true, answeredAt: '2026-12-01T00:00:00Z', version: '2.4.0' } };
    expect(staleAnswers(answers, SAMPLE_ITEMS).map((x) => x.questionId)).toEqual(['google.dataFormAds']);
  });
  it('a tag that is newer than the answer makes it stale, a tag that is older does not', () => {
    const answers = { 'apple.hasLogin': { value: true, answeredAt: '2026-11-01T00:00:00Z', version: '2.4.0' } };
    const item = (resolvedAt: string) => [{ key: 'X-1', summary: 's', tags: ['sign-in'], done: true, resolvedAt, version: '2.4.0' }];
    expect(staleAnswers(answers, item('2026-11-02T00:00:00Z'))).toHaveLength(1);
    expect(staleAnswers(answers, item('2026-10-30T00:00:00Z'))).toHaveLength(0);
  });
  it('an item that is not Done, or is in an older version, does not count', () => {
    const answers = { 'apple.hasLogin': { value: true, answeredAt: '2026-11-01T00:00:00Z', version: '2.4.0' } };
    const base = { key: 'X-1', summary: 's', tags: ['sign-in'], resolvedAt: '2026-11-05T00:00:00Z' };
    expect(staleAnswers(answers, [{ ...base, done: false, version: '2.4.0' }])).toHaveLength(0);
    expect(staleAnswers(answers, [{ ...base, done: true, version: '2.3.0' }])).toHaveLength(0);
    expect(staleAnswers(answers, [{ ...base, done: true, version: '2.10.0' }])).toHaveLength(1);
  });
  it('after the fix the answer is no longer stale', () => {
    expect(staleAnswers(fixDataFormAds(sampleAnswers(), new Date('2026-12-06T00:00:00Z')), SAMPLE_ITEMS).map((x) => x.questionId)).toEqual(['apple.hasSubscriptions']);
  });
});

describe('release notes truth', () => {
  it('flags the line with no work item and passes the lines that link to Done items of this version', () => {
    const p = releaseNotesTruth(parseNotes(SAMPLE_NOTES), SAMPLE_ITEMS, '2.4.0');
    expect(p).toEqual([{ line: 'Smoother watering animation', problem: 'No work item is named on this line.' }]);
  });
  it('flags an item that is open, in another version, or unknown', () => {
    const p = releaseNotesTruth(parseNotes('- Dark mode (PG-230)\n- Gnomes (PG-101)\n- Ghost (PG-999)'), SAMPLE_ITEMS, '2.4.0');
    expect(p.map((x) => x.problem)).toEqual(['PG-230 is not Done.', 'PG-101 is in version 2.3.0, not 2.4.0.', 'PG-999 was not found.']);
  });
  it('counts characters against the limit of each store', () => {
    expect(noteCount('x'.repeat(501), 'google')).toMatchObject({ count: 501, limit: 500, over: true });
    expect(noteCount('x'.repeat(500), 'google').over).toBe(false);
    expect(noteCount('hello', 'amazon')).toMatchObject({ limit: undefined, over: false });
  });
});

describe('the sample data', () => {
  it('has about 30 work items in two versions', () => {
    expect(SAMPLE_ITEMS.length).toBeGreaterThanOrEqual(28);
    expect(new Set(SAMPLE_ITEMS.map((i) => i.version))).toEqual(new Set(['2.3.0', '2.4.0']));
  });
  it('every sample file is small', () => {
    expect(ipaWithFaults().length).toBeLessThan(300_000);
    expect(apkWithAds().length).toBeLessThan(300_000);
  });
});
