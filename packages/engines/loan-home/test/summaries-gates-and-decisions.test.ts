// Summaries gates and decisions.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkSummary, closeLoan, dueItems, decideChanged, decideNewMark, DEFAULT_CONFIG, effectiveEnd, gateNeeds, moveTo,
  placeFromClick, placeToPixels, returnPacket, setMarkState, STEP_LABEL, summaryFromRecord, travellingReport, checkLoanFields,
  type Loan, type NewMark,
} from '../src/index';
import { loan, mark, obj } from './helpers';

const nm = (id: string, over: Partial<NewMark> = {}): NewMark => ({ ...mark(id, { pictureId: 'pic-r', checkId: 'chk-r' }), ...over });

describe('review 1: each count in a summary must be the count for what it says', () => {
  const s = buildSample();
  it('refuses the right numbers with the wrong labels', () => {
    const r = checkSummary('12 objects. 37 marks at departure. At return: 37 as before, 0 changed, 0 new. 0 are not yet accounted for.', s.loan);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/37 as before/);
  });
  it('accepts the sample line as the code writes it, and the summary from the record', () => {
    expect(checkSummary('12 objects. 37 marks at departure. At return: 34 as before, 1 changed, 2 new. 5 are not yet accounted for.', s.loan)).toEqual({ ok: true });
    expect(checkSummary(summaryFromRecord(s.loan), s.loan)).toEqual({ ok: true });
  });
  it('accepts other words for the same counts', () => {
    expect(checkSummary('34 marks are unchanged and 5 marks are still open. 2 new marks were found.', s.loan)).toEqual({ ok: true });
  });
  it('refuses a size in mm used as a count', () => {
    const l = loan();
    l.objects[0].marks[0].sizeMm = 12;
    const r = checkSummary('12 marks at departure.', l);
    expect(r.ok).toBe(false);
  });
  it('allows a size when it is a size of a mark of the loan, with its unit', () => {
    const l = loan();
    l.objects[0].marks[0].sizeMm = 12;
    expect(checkSummary('The mark HM-001-m1 is 12 mm.', l)).toEqual({ ok: true });
    expect(checkSummary('The mark HM-001-m1 is 13 mm.', l).ok).toBe(false);
  });
  it('allows the size of a new mark too', () => {
    const l = loan();
    l.objects[0].returnCheck = { checker: 'A', date: '2026-08-03', entries: {}, newMarks: [nm('HM-001-n1', { sizeMm: 9 })] };
    expect(checkSummary('The new mark HM-001-n1 is 9 mm.', l)).toEqual({ ok: true });
  });
  it('refuses a number that does not say what it counts', () => {
    const r = checkSummary('There are 5 things to look at.', s.loan);
    expect(r.ok).toBe(false);
  });
  it('refuses "0 changed" and "0 new" when there are changed and new marks', () => {
    expect(checkSummary('At return: 34 as before, 0 changed, 0 new.', s.loan).ok).toBe(false);
  });
});

describe('review 2: a gate date must be a real date', () => {
  const needs = (l: Loan, to: Parameters<typeof gateNeeds>[1]) => gateNeeds(l, to, DEFAULT_CONFIG, '2026-03-01');
  it('Agreed refuses words and calendar dates that do not exist', () => {
    expect(needs(loan({ start: 'next spring' }), 'agreed')).toContain('A fixed begin date');
    expect(needs(loan({ end: 'not a date' }), 'agreed')).toContain('A fixed end date');
    expect(needs(loan({ approvalDate: 'TBD' }), 'agreed')).toEqual(['When the loan was approved']);
    expect(needs(loan({ start: '2026-02-30', end: '2026-01-01' }), 'agreed')).toContain('A fixed begin date');
  });
  it('Ready, Sent and Returned refuse text where a date goes', () => {
    expect(needs(loan({ agreementSigned: { lender: 'soon', borrower: '2026-01-22' } }), 'ready')).toEqual(['The agreement signed by the lender']);
    expect(needs(loan({ dispatchDate: 'Monday' }), 'sent')).toEqual(['A dispatch date']);
    expect(needs(loan({ receiptDate: 'later' }), 'returned')).toContain('The receipt of the objects');
    const o = obj('HM-001');
    o.returnCheck = { checker: 'A', date: 'yesterday', entries: {}, newMarks: [] };
    expect(needs(loan({ receiptDate: '2026-08-02', objects: [o] }), 'returned')).toEqual(['The return check for HM-001']);
  });
  it('Extended needs real dates and a new end after the current end', () => {
    const ext = { requestedOn: 'July', answeredOn: '2026-07-05', newEnd: '2026-11-01', agreementCurrent: true };
    expect(needs(loan({ extension: ext }), 'extended')).toEqual(['The request to extend, with its date']);
    const early = { requestedOn: '2026-07-01', answeredOn: '2026-07-05', newEnd: '2026-07-15', agreementCurrent: true };
    expect(needs(loan({ extension: early }), 'extended')).toEqual(['A new end date after the current end date']);
    const good = { requestedOn: '2026-07-01', answeredOn: '2026-07-05', newEnd: '2026-11-01', agreementCurrent: true };
    expect(needs(loan({ extension: good }), 'extended')).toEqual([]);
  });
});

describe('review 3: the On loan gate accepts a yearly check done a little early', () => {
  const l = () => loan({ start: '2025-03-10', end: '2026-12-01', yearlyChecks: ['2026-03-08'] });
  it('a check 2 days before the anniversary counts', () => {
    expect(gateNeeds(l(), 'on-loan', { ...DEFAULT_CONFIG, leadDays: 60 }, '2026-03-15')).toEqual([]);
  });
  it('without it the anniversary is overdue', () => {
    expect(gateNeeds({ ...l(), yearlyChecks: [] }, 'on-loan', { ...DEFAULT_CONFIG, leadDays: 60 }, '2026-03-15')).toEqual(['The yearly condition and display check due on 2026-03-10']);
  });
  it('the board and the gate agree', () => {
    expect(dueItems({ ...l(), status: 'on-loan' }, '2026-03-01', 30).filter((i) => i.kind === 'yearly-check')).toEqual([]);
  });
});

describe('review 4: a decision needs a name and a date, and a changed mark gets its follow up too', () => {
  const base = () => {
    const l = loan({ status: 'returned' });
    l.objects[0].returnCheck = { checker: 'A', date: '2026-08-03', entries: { 'HM-001-m2': { state: 'changed' } }, newMarks: [nm('HM-001-n1')] };
    return l;
  };
  it('refuses an empty name or a date that is not a date', () => {
    expect(() => decideNewMark(base(), 'HM-001', 'HM-001-n1', 'missed-at-departure', '', '2026-08-05')).toThrow(/who decides/);
    expect(() => decideNewMark(base(), 'HM-001', 'HM-001-n1', 'missed-at-departure', 'A', 'soon')).toThrow(/date/);
    expect(() => decideChanged(base(), 'HM-001', 'HM-001-m2', 'missed-at-departure', ' ', '2026-08-05')).toThrow(/who decides/);
    expect(() => decideChanged(base(), 'HM-001', 'HM-001-m2', 'missed-at-departure', 'A', '')).toThrow(/date/);
    expect(() => setMarkState(base(), 'HM-001', 'HM-001-m1', 'as-before', '', '2026-08-05')).toThrow(/who/);
  });
  it('a changed mark gives the same follow up as a new mark', () => {
    expect(decideChanged(base(), 'HM-001', 'HM-001-m2', 'happened-on-loan', 'A', '2026-08-05').followUp).toEqual(['tell-the-borrower', 'open-a-work-item']);
    expect(decideChanged(base(), 'HM-001', 'HM-001-m2', 'ask-conservator', 'A', '2026-08-05').followUp).toEqual(['open-a-work-item-for-the-conservator']);
    expect(decideChanged(base(), 'HM-001', 'HM-001-m2', 'missed-at-departure', 'A', '2026-08-05').followUp).toEqual([]);
  });
});

describe('review 5: ids of any shape are known or refused', () => {
  const l = () => {
    const x = loan({ reference: 'ACC-77', objects: [obj('ACC-1042', [mark('ACC-1042-m1'), mark('ACC-1042-m2')])] });
    return x;
  };
  it('accepts a real id with other digits, and does not count its digits as numbers', () => {
    expect(checkSummary('The mark ACC-1042-m1 is unchanged. Loan ACC-77.', l())).toEqual({ ok: true });
  });
  it('refuses an id that is not on the loan, whatever its shape', () => {
    for (const t of ['The mark ACC-1042-m9 is unchanged.', 'The mark ACC-1-m2 is unchanged.', 'See M-12.', 'The mark HM-0001-m9 is unchanged.']) {
      const r = checkSummary(t, l());
      expect(r.ok, t).toBe(false);
    }
  });
});

describe('review 6: an extension with no new end date does not hide the end date', () => {
  const ext = { requestedOn: '2026-03-01', newEnd: '' };
  it('uses the loan end date', () => {
    const l = loan({ status: 'on-loan', end: '2026-03-20', extension: ext });
    expect(effectiveEnd(l)).toBe('2026-03-20');
    expect(dueItems(l, '2026-03-01', 30).some((i) => i.kind === 'loan-end' && i.date === '2026-03-20')).toBe(true);
    expect(returnPacket(l).sections[0].lines[1]).toBe('From 2026-02-01 to 2026-03-20. Status On loan on 2026-01-05.');
  });
  it('uses the new end date once it is real', () => {
    expect(effectiveEnd(loan({ end: '2026-03-20', extension: { newEnd: '2026-06-01' } }))).toBe('2026-06-01');
    expect(effectiveEnd(loan({ end: '2026-03-20', extension: { newEnd: 'later' } }))).toBe('2026-03-20');
  });
});

describe('review 7: the same date order everywhere, and no picture of no size', () => {
  it('a same day loan passes the field check and the gate', () => {
    expect(checkLoanFields({ start: '2026-08-01', end: '2026-08-01' })).toEqual({ ok: true });
    expect(gateNeeds(loan({ start: '2026-08-01', end: '2026-08-01' }), 'agreed', DEFAULT_CONFIG, '2026-03-01')).toEqual([]);
  });
  it('a picture with no width or height gives an error, not NaN', () => {
    expect(() => placeFromClick(10, 10, 0, 100)).toThrow(/size/);
    expect(() => placeFromClick(10, 10, 100, 0)).toThrow(/size/);
    expect(() => placeToPixels({ x: 0.5, y: 0.5 }, 0, 0)).toThrow(/size/);
  });
});

describe('review 8: the packet, the report and the sent gate', () => {
  it('Sent passes with a dispatch date and the travelling report', () => {
    expect(gateNeeds(loan(), 'sent', DEFAULT_CONFIG, '2026-03-01')).toEqual([]);
  });
  it('an override appears in the return packet', () => {
    const cfg = { ...DEFAULT_CONFIG, overriders: ['Head of collections'] };
    const r = moveTo(loan({ status: 'agreed', insurance: undefined }), 'ready', cfg, '2026-01-30', { by: 'Head of collections', reason: 'Cover is arranged by the courier.' });
    if (!r.ok) throw new Error('not moved');
    const p = returnPacket(r.loan);
    const sec = p.sections.find((x) => x.heading === 'Gates passed with an override')!;
    expect(sec.lines[0]).toBe('Ready to send, passed by Head of collections on 2026-01-30. Reason: Cover is arranged by the courier.');
    expect(p.text).toContain('Cover is arranged by the courier.');
  });
  it('the packet lists what is still open', () => {
    const s = buildSample();
    const p = returnPacket(s.loan);
    expect(p.sections[p.sections.length - 1]).toEqual({ heading: 'Still open', lines: ['5 marks are not accounted for.'] });
  });
  it('the travelling report holds the crate, the marks and the tick boxes', () => {
    const s = buildSample();
    const t = travellingReport(s.loan, 'HM-007');
    expect(t.title).toBe('Travelling report. HM-007. Red raku tea bowl');
    expect(t.text).toContain('Crate: C-4.');
    expect(t.text).toContain('Mark HM-007-m1');
    expect(t.text).toContain('[ ] Arrived at Northgate Gallery');
    expect(() => travellingReport(s.loan, 'HM-999')).toThrow(/not an object/);
  });
  it('nothing the app writes uses a name, step or text of the published museum standard', () => {
    const s = buildSample();
    const closed = closeLoan({ ...s.loan, objects: s.loan.objects.map((o) => ({ ...o, returnCheck: { ...o.returnCheck!, entries: Object.fromEntries(o.marks.map((m) => [m.id, { state: 'as-before' as const }])), newMarks: [] } })) }, s.config, '2026-12-02');
    const text = [
      returnPacket(s.loan).text, travellingReport(s.loan, 'HM-001').text, Object.values(STEP_LABEL).join(' '),
      ...(['agreed', 'ready', 'sent', 'on-loan', 'extended', 'returned', 'closed'] as const).flatMap((g) => gateNeeds(s.loan, g, DEFAULT_CONFIG, '2026-12-01')),
      closed.ok ? closed.packet.text : '',
    ].join('\n').toLowerCase();
    for (const w of ['spectrum', 'collections trust', 'object entry', 'loans in', 'loans out', 'cataloguing', 'condition checking and technical assessment', 'object exit', 'location and movement']) {
      expect(text).not.toContain(w);
    }
  });
});
