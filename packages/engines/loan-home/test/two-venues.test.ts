// A loan that goes to a second venue: the same logic over up to six looks. A loan with one venue says what it said before.
import { describe, expect, it } from 'vitest';
import { appearedWindow, doubtfulLooks, recordHandover, setSince, removeHandover } from '../src';
import { loan, mark, obj } from './helpers';
import type { Loan, NewMark } from '../src/types';

const fresh: NewMark = { ...mark('N1', { kind: 'scratch', checker: 'A. Registrar', date: '2026-11-19' }) };
const home = (): Loan => loan({ status: 'returned', secondVenue: 'Eastport Hall', objects: [obj('OB-1', [mark('m1')], { returnCheck: { checker: 'A. Registrar', date: '2026-11-19', entries: { m1: { state: 'as-before', by: 'A. Registrar', on: '2026-11-19' } }, newMarks: [fresh] } })] });
const look = (l: Loan, at: 'arrival' | 'leaving' | 'arrival2' | 'leaving2', date: string, by = 'B. Technician') => recordHandover(l, 'OB-1', at, date, by);
const all = (): Loan => look(look(look(look(home(), 'arrival', '2026-02-28'), 'leaving', '2026-06-01'), 'arrival2', '2026-06-05'), 'leaving2', '2026-09-30');
const where = (l: Loan) => appearedWindow(l.objects[0], 'N1')!;

describe('a loan with a second venue', () => {
  it('says the way between the venues when the looks before and after it did not agree', () => {
    const l = setSince(all(), 'OB-1', 'N1', 'arrival2');
    expect(where(l).where).toBe('on the way between the venues');
    expect(where(l).words).toBe('Appeared on the way between the venues. Not recorded on 2026-06-01 (before leaving the borrower, B. Technician). First recorded on 2026-06-05 (on arrival at the second venue, B. Technician).');
  });
  it('says the time at the second venue when it was first seen before leaving it', () => {
    expect(where(setSince(all(), 'OB-1', 'N1', 'leaving2')).where).toBe('while the second venue had it');
  });
  it('says the way back when nobody saw it until return', () => {
    expect(where(all()).where).toBe('on the way back');
  });
  it('says the stretches together when looks are missing, and the whole loan when none was made', () => {
    const l = look(look(home(), 'arrival', '2026-02-28'), 'leaving2', '2026-09-30');
    expect(where(setSince(l, 'OB-1', 'N1', 'leaving2')).where).toBe('while the first venue had it, on the way between the venues or while the second venue had it');
    const m = look(look(home(), 'arrival', '2026-02-28'), 'arrival2', '2026-06-05');
    expect(where(setSince(m, 'OB-1', 'N1', 'arrival2')).where).toBe('while the first venue had it or on the way between the venues');
    expect(where(home()).where).toBe('at any time on the loan: nobody recorded a look in between');
  });
  it('keeps the dates of the looks in the order of the journey, with the reason', () => {
    const l = look(look(home(), 'arrival', '2026-02-28'), 'leaving', '2026-06-01');
    expect(() => look(l, 'arrival2', '2026-05-30')).toThrow('That date is before the look before leaving the borrower');
    expect(() => look(l, 'leaving2', '2026-12-31')).toThrow('That date is after the return check');
  });
  it('flags the same person on the same day at the two venues', () => {
    const l = look(look(home(), 'leaving', '2026-06-01', 'C. Courier'), 'arrival2', '2026-06-01', 'C. Courier');
    expect(doubtfulLooks(l.objects[0]).map((d) => d.at)).toEqual(['arrival2']);
  });
  it('takes a look off, and the mark first seen there goes back to return', () => {
    const l = removeHandover(setSince(all(), 'OB-1', 'N1', 'arrival2'), 'OB-1', 'arrival2');
    expect(l.objects[0].returnCheck!.newMarks[0].since).toBeUndefined();
  });
});

describe('a loan with one venue is as before', () => {
  it('uses the words of the three stretches', () => {
    const one = recordHandover(recordHandover({ ...home(), secondVenue: undefined }, 'OB-1', 'arrival', '2026-02-03', 'B. Technician'), 'OB-1', 'leaving', '2026-08-01', 'B. Technician');
    expect(appearedWindow(one.objects[0], 'N1')!.where).toBe('on the way back');
  });
});
