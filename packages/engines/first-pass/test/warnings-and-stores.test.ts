// Behaviour held here: warnings and stores.
import { describe, expect, it } from 'vitest';
import { MANUAL_CHECKS, manualChecksFor, rejectionMemory, releaseNotesTruth, parseNotes, staleAnswers, type RuleResult, type Rejection, type WorkItem } from '../src';
import { writeBinaryPlist, parsePlist } from '../src/readers/plist';

const rejection: Rejection = { id: 'r1', store: 'apple', date: '2026-08-14', version: '2.2.0', ruleId: 'A5', reviewerWords: 'x' };

describe('a warning is not a failure', () => {
  it('a rule that only warns now reads as a warning in the memory', () => {
    const results = [{ ruleId: 'A5', status: 'fail', level: 'WARN', message: 'short text' }] as unknown as RuleResult[];
    expect(rejectionMemory([rejection], results).items[0].now).toBe('warn');
    const must = [{ ruleId: 'A5', status: 'fail', level: 'MUST', message: 'default text' }] as unknown as RuleResult[];
    expect(rejectionMemory([rejection], must).items[0].now).toBe('fail');
  });
});

describe('manual checks follow the stores that are on', () => {
  it('shows no headset check on a phone project', () => {
    const phone = manualChecksFor(['apple', 'google']);
    expect(phone.length).toBeGreaterThan(1);
    expect(phone.join(' ')).not.toContain('headset');
    expect(manualChecksFor(['headset']).join(' ')).toContain('headset');
    expect(manualChecksFor(['pc'])).toEqual([]);
    expect(manualChecksFor(['apple', 'google', 'amazon', 'headset'])).toEqual(MANUAL_CHECKS.map((c) => c.text));
  });
});

describe('a work item in two versions counts for both', () => {
  const item = { key: 'AB-1', summary: 's', tags: ['ads'], done: true, resolvedAt: '2026-11-01T00:00:00.000Z', version: '2.5.0', versions: ['2.3.0', '2.5.0'] } as WorkItem;
  it('release notes accept it in either version', () => {
    for (const v of ['2.3.0', '2.5.0']) expect(releaseNotesTruth(parseNotes('- new ads (AB-1)'), [item], v)).toEqual([]);
    expect(releaseNotesTruth(parseNotes('- new ads (AB-1)'), [item], '2.4.0')[0].problem).toContain('2.3.0 and 2.5.0');
  });
  it('an answer given for a version between them is still made stale by it', () => {
    const answers = { 'google.dataFormAds': { value: false, answeredAt: '2026-10-01T00:00:00.000Z', version: '2.4.0' } };
    expect(staleAnswers(answers, [item]).map((s) => s.questionId)).toContain('google.dataFormAds');
  });
});

describe('a binary plist', () => {
  it('reads a negative whole number back', () => {
    expect(parsePlist(writeBinaryPlist({ n: -1 }))).toEqual({ n: -1 });
  });
});
