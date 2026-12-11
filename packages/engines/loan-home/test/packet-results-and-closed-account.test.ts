// A packet that tells the whole story, results to take back, and a closed admin's name erased.
import { describe, it, expect } from 'vitest';
import { alignment, buildSample, forgetAccounts, inReturnPicture, packetHtml, returnCsv, returnPacket, type Loan } from '../src/index';

const loan = (): Loan => {
  const l = buildSample().loan;
  const o = l.objects.find((x) => x.number === 'HM-007')!;
  Object.assign(o.returnCheck!.newMarks[0], { note: 'fresh chip, sharp edge', decision: 'happened-on-loan', answer: 'New damage.', workItem: 'CON-3' });
  return l;
};

describe('the return packet tells the whole story', () => {
  it('holds notes, the conservator\'s words, the work item and the checked summary', () => {
    const text = returnPacket(loan(), 'Two objects had new marks.').text;
    for (const part of ['fresh chip, sharp edge', 'New damage.', 'CON-3', 'Two objects had new marks.']) expect(text).toContain(part);
    const html = packetHtml(loan(), {}, 'Two objects had new marks.');
    for (const part of ['New damage.', 'CON-3', 'Two objects had new marks.']) expect(html).toContain(part);
  });
});

describe('the results go back to a collections system', () => {
  it('as one line for each mark', () => {
    const lines = returnCsv(loan()).split('\n');
    expect(lines[0]).toBe('Object,Mark,Kind,Size mm,Note,At return,Decision,Conservator,Work item,Appeared');
    expect(lines.length).toBe(1 + 37 + 2);
    expect(lines.find((l) => l.startsWith('HM-007,HM-007-n1'))).toContain('"fresh chip, sharp edge",new,happened on loan,New damage.,CON-3');
  });
  it('does not let a note become a formula', () => {
    const l = loan();
    l.objects[0].marks[0].note = '=1+1';
    expect(returnCsv(l)).toContain("'=1+1");
  });
});

describe('a closed account', () => {
  it('leaves no name on a gate it passed', () => {
    const l = { ...loan(), overrides: [{ to: 'closed' as const, by: 'Sam Gone', byId: 'u-gone', reason: 'r', on: '2026-12-01' }] };
    const out = forgetAccounts({ delegates: [], loan: l }, ['u-gone']).loan!;
    expect(out.overrides[0]).toEqual({ to: 'closed', by: 'Former member', reason: 'r', on: '2026-12-01' });
  });
});

describe('the sample shows a real photograph', () => {
  const o = () => buildSample().loan.objects.find((x) => x.number === 'HM-007')!;
  it('of a tea bowl, before it left and on return', () => {
    expect(o().description).toBe('Red raku tea bowl');
    expect(o().pictures.map((p) => [p.id, p.stored, p.drawing])).toEqual([['up-sample-hm007-d', true, undefined], ['up-sample-hm007-r', true, undefined]]);
    for (const m of o().marks) expect(m.pictureId).toBe('up-sample-hm007-d');
    expect(o().returnCheck!.newMarks[0].pictureId).toBe('up-sample-hm007-r');
  });
  it('already lined up, so an old mark falls on the same spot of the turned photo', () => {
    const a = o().align!;
    const lay = alignment(a.departure, a.back, 0.75, 0.75)!;
    expect(lay.scale).toBeCloseTo(1 / 1.17, 2);
    expect((lay.turn * 180) / Math.PI).toBeCloseTo(-6, 0);
    const there = inReturnPicture(o().marks[2], lay, 0.75, 0.75);
    expect(there.x).toBeCloseTo(a.back[1].x, 2);
    expect(there.y).toBeCloseTo(a.back[1].y, 2);
  });
});
