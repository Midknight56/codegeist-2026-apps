// Summary references and lent twice.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkSummary, draftBorrowerLetter, gateNeeds, importObjects, marksForObject, onOtherLoans, recordCheck, setPhoto,
  type Loan, type LhStore, DEFAULT_CONFIG,
} from '../src';

const loan = () => buildSample().loan;
const storeOf = (...loans: Loan[]) => ({ loan: async () => loans[0], all: async () => loans } as unknown as LhStore);

describe('the app’s own references in a summary', () => {
  it('are accepted whatever their shape, and a made up one is not', () => {
    for (const reference of ['L-2026-014', 'LOAN-2026-1']) {
      const l = { ...loan(), reference };
      expect(checkSummary(`Loan ${reference} is checked.`, l)).toEqual({ ok: true });
      expect(checkSummary('Loan L-2026-999 is checked.', l).ok).toBe(false);
    }
  });
  it('an object number with a year in it is not read as a date or a count', () => {
    const l = loan();
    l.objects = [{ ...l.objects[0], number: '1994/12' }];
    expect(checkSummary('Object 1994/12 is checked.', l)).toEqual({ ok: true });
    expect(checkSummary('It came back in 1977.', l).ok).toBe(false);
  });
});

describe('a photo added after the condition check', () => {
  it('stays tied to the check', () => {
    let l = loan();
    const o = l.objects[0];
    l = { ...l, status: 'agreed', objects: [{ ...o, marks: [], returnCheck: undefined, checks: [], pictures: [o.pictures[0]] }] };
    l = recordCheck(l, o.number, 'departure', 'A Checker', '2026-02-20');
    const r = setPhoto(l, o.number, 'departure', { id: 'up-new', width: 600, height: 450 });
    expect(r.ok && r.loan.objects[0].checks[0].pictureIds).toEqual(['up-new']);
    expect(r.ok && gateNeeds(r.loan, 'ready', DEFAULT_CONFIG, '2026-02-21').join()).not.toContain('A condition check');
  });
});

describe('an object lent more than once', () => {
  const first = loan();
  const second = { ...loan(), reference: 'L-2027-001', borrower: 'Other Gallery' };
  it('is asked about by loan', async () => {
    const out = await marksForObject(storeOf(first, second), { object: 'HM-007' });
    expect(out).toMatch(/L-2026-014.*L-2027-001|L-2027-001.*L-2026-014/);
    expect(await marksForObject(storeOf(first, second), { object: 'HM-007', loan: 'L-2027-001' })).toContain('HM-007-m1');
    expect(await draftBorrowerLetter(storeOf(first, second), { mark: 'HM-007-n1' })).toMatch(/Name the loan/);
    expect(await draftBorrowerLetter(storeOf(first, second), { mark: 'HM-007-n1', loan: 'L-2027-001' })).toContain('Other Gallery');
  });
  it('a mark missed at departure is not called undecided', async () => {
    const l = loan();
    const o = l.objects.find((x) => x.number === 'HM-007')!;
    o.returnCheck!.newMarks[0] = { ...o.returnCheck!.newMarks[0], decision: 'missed-at-departure' };
    const out = await draftBorrowerLetter(storeOf(l), { mark: 'HM-007-n1' });
    expect(out).not.toContain('not yet decided');
    expect(out).toContain('already there when it left');
  });
});

describe('the value of an object', () => {
  it('takes a currency from a pasted list', () => {
    const r = importObjects(loan(), 'number,description,value,currency\nHM-100,Test cup,500,cad\nHM-101,Test jar,500,dollars');
    expect(r.loan.objects.find((o) => o.number === 'HM-100')).toMatchObject({ value: 500, currency: 'CAD' });
    expect(r.loan.objects.find((o) => o.number === 'HM-101')?.currency).toBeUndefined();
  });
});

describe('an object seen on another loan', () => {
  it('brings its marks, the ones found at return too', () => {
    const a = loan();
    const b = { ...loan(), reference: 'LOAN-2027-1', objects: [] };
    const seen = onOtherLoans([a, b], 'LOAN-2027-1', 'hm-007');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ reference: 'L-2026-014' });
    expect(seen[0].marks.filter((m) => m.atReturn).map((m) => m.id)).toEqual(['HM-007-n1']);
    expect(onOtherLoans([a], 'L-2026-014', 'HM-007')).toEqual([]);
  });
});
