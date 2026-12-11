import { describe, it, expect } from 'vitest';
import { countLoan, decideNewMark, decideChanged, DEFAULT_CONFIG, openItems, pendingConservator, setMarkState, unaccounted, type Loan, type NewMark } from '../src/index';
import { loan, mark, obj } from './helpers';

/** 2 objects, 3 marks at departure. Return: 1 as before, 1 changed, 1 not yet seen; 2 new marks. */
function returned(): Loan {
  const l = loan({ status: 'returned' });
  const nm = (id: string): NewMark => ({ ...mark(id, { pictureId: 'pic-r', checkId: 'chk-r' }) });
  l.objects[0].returnCheck = { checker: 'A. Registrar', date: '2026-08-03', entries: { 'HM-001-m1': { state: 'as-before' }, 'HM-001-m2': { state: 'changed' } }, newMarks: [nm('HM-001-n1')] };
  l.objects[1].returnCheck = { checker: 'A. Registrar', date: '2026-08-03', entries: {}, newMarks: [nm('HM-002-n1')] };
  return l;
}

describe('the count', () => {
  it('counts marks at departure, as before, changed, new and not accounted for', () => {
    const c = countLoan(returned());
    expect(c).toMatchObject({ objects: 2, atDeparture: 3, asBefore: 1, changed: 1, notYetSeen: 1, newMarks: 2, unaccounted: 4 });
    expect(c.line).toBe('2 objects. 3 marks at departure. At return: 1 as before, 1 changed, 2 new. 4 are not yet accounted for.');
  });
  it('a mark with no entry is not yet seen', () => {
    expect(countLoan(loan())).toMatchObject({ atDeparture: 3, notYetSeen: 3, unaccounted: 3 });
  });
  it('says so when every mark is accounted for, and uses singular words', () => {
    const l = loan({ objects: [obj('HM-001', [mark('HM-001-m1')])] });
    l.objects[0].returnCheck = { checker: 'A', date: '2026-08-03', entries: { 'HM-001-m1': { state: 'as-before' } }, newMarks: [] };
    expect(countLoan(l).line).toBe('1 object. 1 mark at departure. At return: 1 as before, 0 changed, 0 new. Every mark is accounted for.');
  });
  it('is the same through unaccounted()', () => { expect(unaccounted(returned())).toBe(4); });
});

describe('ticking old marks', () => {
  it('sets the state of a departure mark', () => {
    const l = setMarkState(returned(), 'HM-002', 'HM-002-m1', 'as-before', 'A. Registrar', '2026-08-04');
    expect(countLoan(l)).toMatchObject({ asBefore: 2, notYetSeen: 0, unaccounted: 3 });
  });
  it('refuses a mark that is not on that object', () => {
    expect(() => setMarkState(returned(), 'HM-002', 'HM-001-m1', 'as-before', 'A', '2026-08-04')).toThrow(/not a mark of HM-002/);
  });
  it('a changed mark needs a decision', () => {
    const l = decideChanged(returned(), 'HM-001', 'HM-001-m2', 'happened-on-loan', 'Conservator', '2026-08-05').loan;
    expect(countLoan(l)).toMatchObject({ changed: 1, unaccounted: 3 });
  });
});

describe('a new mark gets one decision', () => {
  it('missed at departure: recorded as old, with who decided, and no follow up', () => {
    const r = decideNewMark(returned(), 'HM-002', 'HM-002-n1', 'missed-at-departure', 'Head of collections', '2026-08-05');
    expect(r.followUp).toEqual([]);
    const m = r.loan.objects[1].returnCheck!.newMarks[0];
    expect(m).toMatchObject({ decision: 'missed-at-departure', decidedBy: 'Head of collections', decidedOn: '2026-08-05' });
    expect(unaccounted(r.loan)).toBe(3);
  });
  it('happened on loan: the borrower is told at once and a work item opens', () => {
    const r = decideNewMark(returned(), 'HM-002', 'HM-002-n1', 'happened-on-loan', 'Head of collections', '2026-08-05');
    expect(r.followUp).toEqual(['tell-the-borrower', 'open-a-work-item']);
  });
  it('ask a conservator: a work item for the conservator, and the loan stays open', () => {
    const r = decideNewMark(returned(), 'HM-002', 'HM-002-n1', 'ask-conservator', 'Head of collections', '2026-08-05');
    expect(r.followUp).toEqual(['open-a-work-item-for-the-conservator']);
    expect(pendingConservator(r.loan)).toBe(1);
  });
  it('refuses a mark that is not there', () => {
    expect(() => decideNewMark(returned(), 'HM-002', 'nope', 'missed-at-departure', 'A', '2026-08-05')).toThrow(/no new mark/);
  });
});

describe('what stops a loan from closing', () => {
  it('lists every open item', () => {
    expect(openItems(returned(), DEFAULT_CONFIG, '2026-08-05')).toContain('4 marks are not accounted for');
  });
  it('lists a mark that waits for a conservator', () => {
    const r = decideNewMark(returned(), 'HM-002', 'HM-002-n1', 'ask-conservator', 'A', '2026-08-05');
    expect(openItems(r.loan, DEFAULT_CONFIG, '2026-08-05')).toContain('1 mark waits for a conservator');
  });
  it('is empty for a loan that can close', () => {
    const l = loan({ status: 'returned', receiptDate: '2026-08-02', costsSettled: true, packetWritten: true });
    l.objects.forEach((o) => { o.returnCheck = { checker: 'A', date: '2026-08-03', entries: Object.fromEntries(o.marks.map((m) => [m.id, { state: 'as-before' as const }])), newMarks: [] }; });
    expect(openItems(l, DEFAULT_CONFIG, '2026-08-05')).toEqual([]);
  });
});
