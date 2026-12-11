import { describe, expect, it } from 'vitest';
import {
  numbersIn,
  refusal,
  runChecks,
  unknownNumbers,
  type Check,
} from '../src/checked';

describe('checked', () => {
  describe('runChecks', () => {
    const checks: Check<{ title: string; points: number }>[] = [
      (input) => (input.title.trim() ? null : 'Title is required'),
      (input) => (input.points > 0 ? null : 'Points must be positive'),
    ];

    it('returns ok true when all checks pass', () => {
      expect(runChecks({ title: 'Ship kit', points: 3 }, checks)).toEqual({ ok: true });
    });

    it('collects all failing reasons in order', () => {
      expect(runChecks({ title: '  ', points: 0 }, checks)).toEqual({
        ok: false,
        reasons: ['Title is required', 'Points must be positive'],
      });
    });
  });

  describe('refusal', () => {
    it('formats reasons as a clean refusal sentence', () => {
      expect(refusal(['Title is required', 'Points must be positive.'])).toBe(
        'Not saved. Title is required. Points must be positive.',
      );
      expect(refusal([])).toBe('Not saved.');
    });
  });

  describe('numbersIn', () => {
    it('extracts integers, decimals, comma-grouped numbers, and negatives', () => {
      expect(numbersIn('4.1 times, 19 tickets, 1,234')).toEqual([4.1, 19, 1234]);
      expect(numbersIn('Total is $1,234,567.89 and delta is -25.5.')).toEqual([
        1234567.89,
        -25.5,
      ]);
      expect(numbersIn('No numbers here.')).toEqual([]);
    });
  });

  describe('unknownNumbers', () => {
    it('returns numbers not in the allowed list', () => {
      expect(unknownNumbers('4.1 times, 19 tickets, 1,234', [4.1, 1234])).toEqual([19]);
      expect(unknownNumbers('10 and 20', [10, 20])).toEqual([]);
    });

    it('respects tolerance including floating-point boundaries', () => {
      expect(unknownNumbers('4.2 times and 5.5 items', [4.1, 5], 0.1)).toEqual([5.5]);
      expect(unknownNumbers('99.5 and 100.5', [100], 0.5)).toEqual([]);
    });
  });
});
