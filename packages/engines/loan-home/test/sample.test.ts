import { describe, it, expect } from 'vitest';
import { buildSample, countLoan, closeLoan, decideChanged, decideNewMark, DEFAULT_CONFIG, gateNeeds, moveTo, openItems, setMarkState, STEP_LABEL, MARK_KINDS } from '../src/index';

describe('Harbour Museum lends 12 objects to Northgate Gallery (plan section 13)', () => {
  const s = buildSample();
  it('is loan L-2026-014 at the step Returned with 12 objects', () => {
    expect(s.loan.reference).toBe('L-2026-014');
    expect(s.loan.lender).toBe('Harbour Museum');
    expect(s.loan.borrower).toBe('Northgate Gallery');
    expect(s.loan.status).toBe('returned');
    expect(s.loan.objects).toHaveLength(12);
  });
  it('the count: 12 objects, 37 marks at departure, 34 as before, 1 changed, 2 new, 5 not yet accounted for', () => {
    const c = countLoan(s.loan);
    expect(c).toMatchObject({ objects: 12, atDeparture: 37, asBefore: 34, changed: 1, notYetSeen: 2, newMarks: 2, unaccounted: 5 });
    expect(c.line).toBe('12 objects. 37 marks at departure. At return: 34 as before, 1 changed, 2 new. 5 are not yet accounted for.');
  });
  it('object 7 has 4 old marks and 1 new mark', () => {
    const o = s.loan.objects.find((x) => x.number === 'HM-007')!;
    expect(o.marks).toHaveLength(4);
    expect(o.returnCheck!.newMarks).toHaveLength(1);
  });
  it('try to close the loan: refused with "5 marks are not accounted for"', () => {
    expect(gateNeeds(s.loan, 'closed', DEFAULT_CONFIG, '2026-12-01')).toEqual(['5 marks are not accounted for']);
    const r = closeLoan(s.loan, DEFAULT_CONFIG, '2026-12-01');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toEqual(['5 marks are not accounted for']);
    expect(moveTo(s.loan, 'closed', DEFAULT_CONFIG, '2026-12-01').ok).toBe(false);
  });
  it('tick the 2, decide the 3: the loan closes and the packet is written', () => {
    let l = s.loan;
    const o7 = l.objects.find((x) => x.number === 'HM-007')!;
    const unseen = o7.marks.filter((m) => !o7.returnCheck!.entries[m.id] || o7.returnCheck!.entries[m.id].state === 'not-yet-seen');
    expect(unseen).toHaveLength(2);
    for (const m of unseen) l = setMarkState(l, 'HM-007', m.id, 'as-before', 'A. Registrar', '2026-12-02');
    const changed = Object.entries(o7.returnCheck!.entries).find(([, e]) => e.state === 'changed')![0];
    l = decideChanged(l, 'HM-007', changed, 'happened-on-loan', 'Head of collections', '2026-12-02').loan;
    l = decideNewMark(l, 'HM-007', o7.returnCheck!.newMarks[0].id, 'missed-at-departure', 'Head of collections', '2026-12-02').loan;
    const other = l.objects.find((x) => x.number !== 'HM-007' && x.returnCheck!.newMarks.length)!;
    l = decideNewMark(l, other.number, other.returnCheck!.newMarks[0].id, 'missed-at-departure', 'Head of collections', '2026-12-02').loan;
    expect(countLoan(l).unaccounted).toBe(0);
    expect(openItems(l, DEFAULT_CONFIG, '2026-12-02')).toEqual([]);
    const r = closeLoan(l, DEFAULT_CONFIG, '2026-12-02');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.loan.status).toBe('closed');
      expect(r.loan.packetWritten).toBe(true);
      expect(r.packet.title).toBe('Return packet. L-2026-014. Harbour Museum to Northgate Gallery');
    }
  });
  it('uses none of the names, steps or text of the published museum standard', () => {
    const text = JSON.stringify(s.loan) + Object.values(STEP_LABEL).join(' ') + MARK_KINDS.join(' ');
    for (const w of ['spectrum', 'collections trust', 'object entry', 'loans in', 'loans out', 'cataloguing', 'condition checking and technical assessment']) {
      expect(text.toLowerCase()).not.toContain(w);
    }
  });
  it('four objects have photographs, the rest simple drawings, all with their rights allowing use', () => {
    for (const o of s.loan.objects) for (const p of o.pictures) { expect(['HM-001', 'HM-002', 'HM-003', 'HM-007'].includes(o.number) ? p.stored : p.drawing).toBeTruthy(); expect(p.rightsAllow).toBe(true); }
  });
  it('every mark has a checker, a date and a reason', () => {
    for (const o of s.loan.objects) for (const m of o.marks) { expect(m.checker && m.date && m.reason).toBeTruthy(); }
  });
});
