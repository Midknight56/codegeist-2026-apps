// The date a new look starts with is one the loan accepts, so nobody types a date to get past the order of the looks.
import { describe, expect, it } from 'vitest';
import { lookDate, recordHandover } from '../src';
import { loan, obj } from './helpers';
import type { Loan } from '../src/types';

const base = (): Loan => loan({ objects: [obj('OB-1')] });

describe('the starting date of a look', () => {
  it('is today when nothing comes after it', () => {
    expect(lookDate(base(), 'OB-1', 'arrival', '2026-03-01')).toBe('2026-03-01');
  });
  it('is not before the look it follows', () => {
    // the check made before it left is on 2026-01-10 in the test loan
    expect(lookDate(base(), 'OB-1', 'arrival', '2026-01-01')).toBe('2026-01-10');
  });
  it('is not after the look that follows it', () => {
    const later = recordHandover(base(), 'OB-1', 'leaving', '2026-02-03', 'B. Technician');
    expect(lookDate(later, 'OB-1', 'arrival', '2026-12-09')).toBe('2026-02-03');
  });
  it('is always a date the loan accepts', () => {
    const later = recordHandover(base(), 'OB-1', 'leaving', '2026-02-03', 'B. Technician');
    for (const today of ['2025-12-31', '2026-01-10', '2026-01-20', '2026-02-03', '2027-01-01']) {
      expect(() => recordHandover(later, 'OB-1', 'arrival', lookDate(later, 'OB-1', 'arrival', today), 'C. Courier')).not.toThrow();
    }
  });
});
