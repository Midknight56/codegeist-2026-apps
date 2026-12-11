// A look recorded too soon after the one before it to be believable. Dates only: no times are kept, so the one rule is
// the one a date can show: the same person, on the same day, at two different points of the journey.
import { describe, expect, it } from 'vitest';
import { doubtfulLooks, recordHandover } from '../src';
import { loan, obj } from './helpers';
import type { Loan } from '../src/types';

const base = (): Loan => loan({ objects: [obj('OB-1')] });
const at = (l: Loan, leg: 'arrival' | 'leaving', date: string, by: string) => recordHandover(l, 'OB-1', leg, date, by);

describe('looks that follow too closely', () => {
  it('flags the arrival look when the person who made the departure check made it on the same day', () => {
    const l = at(base(), 'arrival', '2026-01-10', 'A. Registrar');
    const d = doubtfulLooks(l.objects[0]);
    expect(d).toHaveLength(1);
    expect(d[0].at).toBe('arrival');
    expect(d[0].words).toBe('A. Registrar made this look and the one before it left, both on 2026-01-10. Check the date.');
  });
  it('does not flag two different people on one day', () => {
    expect(doubtfulLooks(at(base(), 'arrival', '2026-01-10', 'B. Technician').objects[0])).toEqual([]);
  });
  it('does not flag the same person on different days', () => {
    expect(doubtfulLooks(at(base(), 'arrival', '2026-02-03', 'A. Registrar').objects[0])).toEqual([]);
  });
  it('compares a name without caring for capitals or spaces at the ends', () => {
    expect(doubtfulLooks(at(base(), 'arrival', '2026-01-10', '  a. registrar ').objects[0])).toHaveLength(1);
  });
  it('compares each look with the one before it, in the order of the journey', () => {
    let l = at(base(), 'arrival', '2026-02-03', 'B. Technician');
    l = at(l, 'leaving', '2026-02-03', 'B. Technician');
    const d = doubtfulLooks(l.objects[0]);
    expect(d.map((x) => x.at)).toEqual(['leaving']);
    expect(d[0].words).toBe('B. Technician made this look and the one on arrival at the borrower, both on 2026-02-03. Check the date.');
  });
  it('flags the return check made the same day by the person who made the look before leaving the borrower', () => {
    let l = at(base(), 'leaving', '2026-08-01', 'C. Courier');
    l = { ...l, objects: [{ ...l.objects[0], returnCheck: { checker: 'C. Courier', date: '2026-08-01', entries: {}, newMarks: [] } }] };
    expect(doubtfulLooks(l.objects[0]).map((x) => x.at)).toEqual(['return']);
  });
  it('is only advice: recording the look is still allowed', () => {
    expect(() => at(base(), 'arrival', '2026-01-10', 'A. Registrar')).not.toThrow();
  });
});
