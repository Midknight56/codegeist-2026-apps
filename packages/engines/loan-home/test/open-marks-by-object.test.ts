// Open marks by object.
import { describe, expect, it } from 'vitest';
import { buildSample, checkSummary, openByObject, openLine } from '../src';

const loan = () => buildSample().loan;

describe('which objects hold the open marks', () => {
  it('names each one with its number of open marks', () => {
    const open = openByObject(loan());
    expect(open.reduce((n, o) => n + o.open, 0)).toBe(5);
    expect(open.map((o) => o.number)).toEqual(['HM-003', 'HM-007']);
  });
  it('is one plain line', () => {
    expect(openLine(loan())).toBe(openByObject(loan()).map((o) => `${o.number}: ${o.open}`).join(', '));
    expect(openLine(loan())).toMatch(/^HM-003: \d, HM-007: \d$/);
  });
});

describe('other ways of saying nothing happened are refused too', () => {
  for (const text of [
    'The objects came home in the condition they left in.',
    'Everything arrived back in good order.',
    'There is no change in condition.',
    'The condition is unchanged.',
    'All works returned in excellent condition.',
    'Nothing was harmed on the way.',
    'Damage was not found on any object.',
    'Everything is fine.',
  ]) {
    it(`"${text}"`, () => {
      const r = checkSummary(text, loan());
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reasons.join(' ')).toMatch(/no new damage/);
    });
  }
  it('does not refuse an honest sentence about damage', () => {
    expect(checkSummary('The bowl has a new chip and the painting a new scratch.', loan())).toEqual({ ok: true });
  });
  it('cannot catch every wording, which is why a person reads it', () => {
    expect(checkSummary('The bowl looks lovely.', loan())).toEqual({ ok: true });
  });
});
