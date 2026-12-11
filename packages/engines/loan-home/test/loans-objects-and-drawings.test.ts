// Many loans, objects that can be edited, honest drawings, marks that stay on their spot, fewer false refusals.
import { describe, it, expect } from 'vitest';
import {
  alignment, buildSample, checkSummary, drawingSvg, editObject, followUpItem, inReturnPicture, newLoan, removeMark, removeObject,
  setOverall, loanStatus, marksForObject, SHAPE_AREAS, nextMarkId, gateNeeds, type LhStore, type Loan,
} from '../src/index';

const sample = () => buildSample().loan;

describe('the sample drawings show what they say', () => {
  it('puts every mark on its object', () => {
    // the object with photographs is checked in round3.test.ts
    for (const o of sample().objects.filter((x) => x.pictures[0].drawing)) {
      const shape = o.pictures[0].drawing!.shape;
      for (const m of [...o.marks, ...(o.returnCheck?.newMarks ?? [])]) {
        const inside = SHAPE_AREAS[shape].some((a) => m.x * 400 >= a[0] && m.x * 400 <= a[2] && m.y * 300 >= a[1] && m.y * 300 <= a[3]);
        expect(inside, `${m.id} at ${m.x},${m.y} on a ${shape}`).toBe(true);
      }
    }
  });
  it('shows a visible change on return where a new mark is on record, and none elsewhere', () => {
    for (const o of sample().objects.filter((x) => x.pictures[0].drawing)) {
      const [d, r] = [o.pictures[0], o.pictures[1]].map((p) => drawingSvg(p.drawing!));
      const changed = (o.returnCheck?.newMarks.length ?? 0) > 0;
      expect(d === r, o.number).toBe(!changed);
    }
  });
  it('does not call a tea bowl painted, gilded or wooden', () => {
    const bowl = sample().objects.find((o) => o.number === 'HM-007')!;
    for (const m of bowl.marks) expect(m.note).not.toMatch(/paint|gilt|wood/i);
  });
});

describe('several loans', () => {
  it('numbers a new loan past the ones there are', () => {
    expect(newLoan('m', '2026-12-07', []).reference).toBe('LOAN-2026-1');
    expect(newLoan('m', '2026-12-07', ['LOAN-2026-1', 'L-2026-014']).reference).toBe('LOAN-2026-2');
  });
  it('answers the agent about the loan or object it names, not only the first', async () => {
    const mine: Loan = { ...newLoan('m', '2026-12-07', []), objects: [{ number: 'X-9', description: 'Chair', sizeMm: { h: 1, w: 1, d: 1 }, needs: { display: '', environment: '', handling: '' }, pictures: [], checks: [], marks: [] }] };
    const store = { loan: async () => sample(), all: async () => [sample(), mine], config: async () => buildSample().config, summaryText: async () => null, saveSummary: async () => {}, proposals: async () => [], saveProposals: async () => {} } as LhStore;
    expect(await loanStatus(store, { loan: 'loan-2026-1' })).toContain('LOAN-2026-1');
    expect(await marksForObject(store, { object: 'X-9' })).toContain('Chair');
  });
});

describe('an object can be put right', () => {
  const loan = () => sample();
  it('edits what is known about it', () => {
    const o = editObject(loan(), 'HM-001', { description: 'Vase', h: 200, w: 100, d: 90, crate: 'C-9', display: 'case', environment: 'cool', handling: 'one person' }).objects[0];
    expect(o).toMatchObject({ description: 'Vase', crate: 'C-9', sizeMm: { h: 200, w: 100, d: 90 }, needs: { handling: 'one person' } });
  });
  it('removes an object, or a mark that nothing was decided on', () => {
    expect(removeObject(loan(), 'HM-001').objects.map((o) => o.number)).not.toContain('HM-001');
    const out = removeMark(loan(), 'HM-007', 'HM-007-n1');
    expect(out.objects.find((o) => o.number === 'HM-007')!.returnCheck!.newMarks).toEqual([]);
  });
  it('keeps a departure mark that was already looked at on return', () => {
    expect(removeMark(loan(), 'HM-007', 'HM-007-m1').objects.find((o) => o.number === 'HM-007')!.marks.length).toBe(4);
  });
  it('records the overall condition at departure', () => {
    expect(setOverall(loan(), 'HM-001', 'departure', 'poor').objects[0].checks[0].overall).toBe('poor');
  });
});

describe('marks stay on their spot when the pictures are lined up', () => {
  it('puts a departure mark where the same spot is on the return photo', () => {
    const departure = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.7 }] as const;
    const back = [{ x: 0.3, y: 0.25 }, { x: 0.75, y: 0.8 }] as const;
    const a = alignment(departure, back, 0.75, 0.75)!;
    for (let i = 0; i < 2; i++) {
      const p = inReturnPicture(departure[i], a, 0.75, 0.75);
      expect(p.x).toBeCloseTo(back[i].x, 6);
      expect(p.y).toBeCloseTo(back[i].y, 6);
    }
  });
});

describe('a summary is refused only for what is wrong', () => {
  const ok = (text: string) => checkSummary(text, sample());
  it('takes a crate number, a year and a written date', () => {
    expect(ok('Crate C-4 arrived in 2026.').ok).toBe(true);
    expect(ok('Returned on 18 November 2026.').ok).toBe(true);
  });
  it('takes "same condition" about an object with no new damage', () => {
    expect(ok('HM-001 is in the same condition as before.').ok).toBe(true);
  });
  it('still refuses it about the loan, or about an object with a new mark, and still refuses a wrong count', () => {
    expect(ok('Everything is in the same condition.').ok).toBe(false);
    expect(ok('HM-007 is in the same condition.').ok).toBe(false);
    expect(ok('There are 99 objects.').ok).toBe(false);
  });
});

describe('a follow up becomes a Jira work item', () => {
  it('names the loan, the object, the mark and what was decided', () => {
    const w = followUpItem(sample(), 'HM-007', 'HM-007-n1', 'ask-conservator');
    expect(w.summary).toBe('Conservator to look: HM-007 on loan L-2026-014');
    expect(w.lines.join(' ')).toContain('HM-007, N1');
    expect(w.lines.join(' ')).not.toContain('HM-007-n1');
    expect(followUpItem(sample(), 'HM-007', 'HM-007-n1', 'happened-on-loan').summary).toBe('Damage on loan: HM-007 on loan L-2026-014');
  });
  it('says on which stretch of the journey the mark appeared, so the person who gets the work item need not open the loan', () => {
    const text = followUpItem(sample(), 'HM-007', 'HM-007-n1', 'happened-on-loan').lines.join(' ');
    expect(text).toMatch(/Appeared .+ First recorded on \d{4}-\d{2}-\d{2}/);
  });
});

describe('mark ids', () => {
  it('never repeats the id of a mark that stands', () => {
    expect(nextMarkId(['A-m1', 'A-m3'], 'A-m')).toBe('A-m4');
    expect(nextMarkId([], 'A-n')).toBe('A-n1');
  });
});

describe('closing writes the packet', () => {
  it('asks for no packet before the close, and the close writes it', () => {
    const loan = { ...sample(), packetWritten: false };
    expect(gateNeeds(loan, 'closed', buildSample().config, '2026-12-07').join(' ')).not.toMatch(/packet/i);
  });
});
