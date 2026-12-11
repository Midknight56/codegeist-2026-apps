// A brand new game is not stopped by a review nobody has had time to hold: it is told, and can choose to stop on it.
import { describe, expect, it } from 'vitest';
import { buildSample, DEFAULT_SPAN, emptyRecord, gate } from '../src';

const today = '2026-12-08';
const review = (r: ReturnType<typeof emptyRecord>) => gate(r, undefined, today, DEFAULT_SPAN).reasons.find((x) => x.code === 'review')!;

describe('the review rule on a new game', () => {
  it('warns, and says how to make it stop', () => {
    const r = review(emptyRecord('Tide Clock'));
    expect(r.level).toBe('amber');
    expect(r.text).toContain('has not started');
    expect(r.text).toContain('It does not stop a build yet');
    expect(gate(emptyRecord('Tide Clock'), undefined, today, DEFAULT_SPAN).state).toBe('amber');
  });
  it('warns while it runs, too', () => {
    expect(review({ ...emptyRecord('x'), reviewStartedOn: today }).level).toBe('amber');
  });
  it('stops once the studio chooses so', () => {
    const r = emptyRecord('x');
    const strict = { ...r, rules: { ...r.rules, review: { ...r.rules.review, warnOnly: false } } };
    expect(review(strict).level).toBe('red');
    expect(review(strict).text).not.toContain('does not stop');
  });
  it('stays a stop for a record that never had the choice, and for the loaded game', () => {
    expect(buildSample().record.rules.review.warnOnly).toBeUndefined();
    const old = emptyRecord('x');
    delete old.rules.review.warnOnly;
    expect(review(old).level).toBe('red');
  });
});
