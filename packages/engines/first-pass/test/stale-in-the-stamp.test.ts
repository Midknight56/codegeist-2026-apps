// Behaviour held here: an answer that went out of date is on the stamp, so "Send it" cannot sit above it unseen.
import { describe, expect, it } from 'vitest';
import { verdict, type RuleResult } from '../src';

const res = (over: Partial<RuleResult> = {}): RuleResult => ({ ruleId: 'X1', store: 'apple', title: 't', level: 'WARN', status: 'pass', message: '', source: 's', readAt: '2026-12-01', readAgain: false, blocks: false, ...over });

describe('the stamp and the answers that went out of date', () => {
  it('says send it but names the answers to look at again', () => {
    const v = verdict([res()], 2);
    expect(v.send).toBe(true);
    expect(v.stale).toBe(2);
    expect(v.headline).toBe('Send it, check 2 answers first. 0 blockers. 0 warnings.');
  });
  it('says it in the singular for one answer', () => {
    expect(verdict([res()], 1).headline).toBe('Send it, check 1 answer first. 0 blockers. 0 warnings.');
  });
  it('keeps the plain words when every answer is current', () => {
    expect(verdict([res()], 0).headline).toBe('Send it. 0 blockers. 0 warnings.');
    expect(verdict([res()]).headline).toBe('Send it. 0 blockers. 0 warnings.');
  });
  it('does not change the words of a stamp that already says do not send', () => {
    const v = verdict([res({ blocks: true, level: 'MUST', status: 'fail' })], 3);
    expect(v.send).toBe(false);
    expect(v.headline).toBe('Do not send. 1 thing would fail review. 0 warnings.');
    expect(v.stale).toBe(3);
  });
});
