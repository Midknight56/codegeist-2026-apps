// Summary against object and line up.
import { describe, it, expect } from 'vitest';
import { alignOf, buildSample, checkPhoto, checkSummary, countLoan, PHOTO_PIECE, pageIdOf, photoPieces, setPhoto, summaryFromRecord, withAlign, type Loan, type LoanObject } from '../src';

const loan = () => buildSample().loan;
const refused = (text: string, l: Loan = loan()) => { const r = checkSummary(text, l); return r.ok ? '' : r.reasons.join(' | '); };

describe('a summary is checked against the object it speaks about', () => {
  it('refuses the loan total given to one object', () => {
    // the loan has 2 new marks, HM-007 has 1
    expect(refused('HM-007 has 2 new marks.')).toMatch(/HM-007/);
    expect(refused('HM-007 has 1 new mark.')).toBe('');
    expect(refused('HM-001 has 1 changed mark.')).toMatch(/HM-001/);
  });
  it('reads a number written as a word', () => {
    expect(refused('At return there are five new marks.')).toMatch(/5 new marks/);
    expect(refused('At return there are two new marks.')).toBe('');
    expect(refused('One of the crates is in the store.')).toBe('');
  });
  it('refuses a date that is not on the record', () => {
    expect(refused('The objects came home on 2026-11-18.')).toBe('');
    expect(refused('The objects came home on 2026-12-01.')).toMatch(/2026-12-01/);
    expect(refused('The objects came home on 18 November 2026.')).toBe('');
    expect(refused('The objects came home on 3 January 2026.')).toMatch(/3 January/);
  });
  it('refuses other ways to say there is no damage', () => {
    for (const t of ['Everything came back without damage.', 'All objects returned as they left.', 'There is nothing new to report.']) {
      expect(refused(t), t).toMatch(/no new damage/);
    }
  });
  it('still takes the summary the code itself writes', () => {
    expect(refused(summaryFromRecord(loan()))).toBe('');
  });
});

describe('the count line while a conservator has not answered', () => {
  it('does not say every mark is accounted for', () => {
    const l = loan();
    for (const o of l.objects) {
      const rc = o.returnCheck!;
      for (const m of o.marks) rc.entries[m.id] = { state: 'as-before', by: 'a', on: '2026-11-19' };
      rc.newMarks = rc.newMarks.map((m) => ({ ...m, decision: o.number === 'HM-007' ? 'ask-conservator' : 'happened-on-loan' }));
    }
    expect(countLoan(l).line).not.toMatch(/Every mark is accounted for/);
    expect(countLoan(l).line).toMatch(/1 waits for a conservator\./);
  });
});

describe('the line up is kept for each view', () => {
  const a = { departure: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 }], back: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }] } as NonNullable<LoanObject['align']>;
  it('front as before, other views beside it', () => {
    const o = loan().objects[0];
    const front = withAlign(o, 'Front', a);
    expect(front.align).toEqual(a);
    const both = withAlign(front, 'Back', a);
    expect(alignOf(both, 'Back')).toEqual(a);
    expect(alignOf(both, 'Front')).toEqual(a);
    expect(alignOf(withAlign(both, 'Back', undefined), 'Back')).toBeUndefined();
    const l = { ...loan(), objects: [{ ...both, marks: [], returnCheck: undefined }] };
    const set = setPhoto(l, both.number, 'departure', { id: 'up-new-one', width: 10, height: 10 }, 'Back');
    expect(set.ok && alignOf(set.loan.objects[0], 'Back')).toBeFalsy();
  });
});

describe('a photo keeps more detail', () => {
  const data = '/9j/' + 'A'.repeat(700_000);
  it('may be several stored values long', () => {
    expect(checkPhoto({ id: 'up-abcd', data, width: 2400, height: 1800, rights: true })).toBeNull();
    const pieces = photoPieces(data);
    expect(pieces.length).toBe(4);
    expect(pieces.every((p) => p.length <= PHOTO_PIECE)).toBe(true);
    expect(pieces.join('')).toBe(data);
  });
});

describe("the loan's page", () => {
  it('is read from its address or its number', () => {
    expect(pageIdOf('123456')).toBe('123456');
    expect(pageIdOf('https://x.atlassian.net/wiki/spaces/REG/pages/98765/Loan+papers')).toBe('98765');
    expect(pageIdOf('https://x.atlassian.net/wiki/pages/viewpage.action?pageId=555')).toBe('555');
    expect(pageIdOf('Loan papers')).toBe('');
  });
});
