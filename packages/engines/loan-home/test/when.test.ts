// When did a mark appear? The answer comes only from who looked at the object and when, and says so when nobody did.
import { describe, expect, it } from 'vitest';
import { appearedWindow, buildSample, checkSummary, recordHandover, removeHandover, returnCsv, returnPacket, setSince, stampNames, forgetAccounts, draftBorrowerLetter, marksForObject, DEFAULT_CONFIG } from '../src';
import { loan, mark, obj } from './helpers';
import type { Loan, NewMark } from '../src/types';

const fresh: NewMark = { ...mark('N1', { kind: 'chip', checker: 'A. Registrar', date: '2026-08-05' }) };
const home = (): Loan => loan({ status: 'returned', objects: [obj('OB-1', [mark('m1')], { returnCheck: { checker: 'A. Registrar', date: '2026-08-05', entries: { m1: { state: 'as-before', by: 'A. Registrar', on: '2026-08-05' } }, newMarks: [fresh] } })] });
const looked = (l: Loan, at: 'arrival' | 'leaving', date: string, by = 'B. Technician') => recordHandover(l, 'OB-1', at, date, by);
const where = (l: Loan, id = 'N1') => appearedWindow(l.objects[0], id)!.where;

describe('the window a mark appeared in', () => {
  it('is the whole loan when nobody looked in between', () => {
    expect(where(home())).toBe('at any time on the loan: nobody recorded a look in between');
  });
  it('is the way back when both looks at the borrower recorded nothing', () => {
    const l = looked(looked(home(), 'arrival', '2026-02-03'), 'leaving', '2026-08-01');
    const w = appearedWindow(l.objects[0], 'N1')!;
    expect(w.where).toBe('on the way back');
    expect(w.words).toBe('Appeared on the way back. Not recorded on 2026-08-01 (before leaving the borrower, B. Technician). First recorded on 2026-08-05 (at return, A. Registrar).');
  });
  it('is the time at the borrower when it was first seen before leaving', () => {
    let l = looked(looked(home(), 'arrival', '2026-02-03'), 'leaving', '2026-08-01');
    l = setSince(l, 'OB-1', 'N1', 'leaving');
    expect(where(l)).toBe('while the borrower had it');
  });
  it('is the way out when it was first seen on arrival', () => {
    const l = setSince(looked(home(), 'arrival', '2026-02-03'), 'OB-1', 'N1', 'arrival');
    expect(where(l)).toBe('on the way to the borrower');
  });
  it('says both legs when only one look was made', () => {
    expect(where(looked(home(), 'arrival', '2026-02-03'))).toBe('while the borrower had it or on the way back');
    expect(where(setSince(looked(home(), 'leaving', '2026-08-01'), 'OB-1', 'N1', 'leaving'))).toBe('on the way to the borrower or while the borrower had it');
  });
  it('cannot say when no check before it left is on file', () => {
    const l = home();
    l.objects[0].checks = [];
    expect(where(l)).toBe('at any time: no check before it left is on file');
  });
  it('answers for a changed old mark, and not for one that is as before or was there already', () => {
    const l = home();
    expect(appearedWindow(l.objects[0], 'm1')).toBeNull();
    l.objects[0].returnCheck!.entries.m1 = { state: 'changed', by: 'A. Registrar', on: '2026-08-05' };
    expect(appearedWindow(l.objects[0], 'm1')!.where).toBe('at any time on the loan: nobody recorded a look in between');
    l.objects[0].returnCheck!.newMarks[0] = { ...fresh, decision: 'missed-at-departure' };
    expect(appearedWindow(l.objects[0], 'N1')).toBeNull();
  });
});

describe('recording a look on the way', () => {
  it('needs a name and a date in the right order', () => {
    expect(() => recordHandover(home(), 'OB-1', 'arrival', '2026-02-03', ' ')).toThrow(/Name/);
    expect(() => recordHandover(home(), 'OB-1', 'arrival', 'soon', 'B')).toThrow(/not a date/);
    expect(() => recordHandover(home(), 'OB-1', 'arrival', '2026-01-09', 'B')).toThrow(/before the check/);
    expect(() => recordHandover(looked(home(), 'arrival', '2026-02-03'), 'OB-1', 'leaving', '2026-02-02', 'B')).toThrow(/before the arrival/);
    expect(() => recordHandover(home(), 'OB-1', 'leaving', '2026-08-06', 'B')).toThrow(/after the return/);
  });
  it('only a recorded look can be the first sight of a mark', () => {
    expect(() => setSince(home(), 'OB-1', 'N1', 'leaving')).toThrow(/no check/i);
  });
  it('taking a look off takes the first sight with it', () => {
    let l = setSince(looked(home(), 'leaving', '2026-08-01'), 'OB-1', 'N1', 'leaving');
    l = removeHandover(l, 'OB-1', 'leaving');
    expect(l.objects[0].returnCheck!.newMarks[0].since).toBeUndefined();
    expect(l.objects[0].handovers).toEqual([]);
  });
});

describe('the window goes out with the papers and the personal data rules', () => {
  const l = () => setSince(looked(looked(home(), 'arrival', '2026-02-03'), 'leaving', '2026-08-01'), 'OB-1', 'N1', 'leaving');
  it('is in the return packet and the result lines', () => {
    const text = returnPacket(l()).text;
    expect(text).toContain('Appeared while the borrower had it.');
    expect(text).toContain('Looked at on arrival at the borrower on 2026-02-03 by B. Technician (a name typed in, no account).');
    expect(returnCsv(l()).split('\n')[0]).toMatch(/,Appeared$/);
    expect(returnCsv(l())).toContain('while the borrower had it');
  });
  it('erases the name of a closed account from a look', () => {
    const named = stampNames(l(), { accountId: 'u9', name: 'B. Technician' });
    const out = forgetAccounts({ delegates: [], loan: named }, ['u9']).loan!;
    expect(out.objects[0].handovers!.map((h) => h.checker)).toEqual(['Former member', 'Former member']);
  });
});

describe('the agent cannot move damage to another leg', () => {
  const sample = () => buildSample().loan;
  it('the loaded loan tells two different stories', () => {
    const [bowl, painting] = ['HM-007', 'HM-003'].map((n) => sample().objects.find((o) => o.number === n)!);
    expect(appearedWindow(bowl, bowl.returnCheck!.newMarks[0].id)!.where).toBe('while the borrower had it');
    expect(appearedWindow(painting, painting.returnCheck!.newMarks[0].id)!.where).toBe('on the way back');
  });
  it('keeps a true sentence', () => {
    expect(checkSummary('The new mark on HM-003 appeared on the way back.', sample())).toEqual({ ok: true });
    expect(checkSummary('The damage to HM-007 happened while the borrower had it.', sample())).toEqual({ ok: true });
  });
  for (const text of [
    'The new mark on HM-007 appeared on the way back.',
    'HM-003 was damaged while on display at the borrower.',
    'The scratch on HM-003 happened on the way to the borrower.',
    'All the damage happened in transit.',
  ]) {
    it(`refuses "${text}"`, () => {
      const r = checkSummary(text, sample());
      expect(r.ok).toBe(false);
      expect(!r.ok && r.reasons.join(' ')).toMatch(/places (it|damage)|record places/i);
    });
  }
});

describe('the agent is told the same answer', () => {
  const store = () => {
    const l = buildSample().loan;
    return { loan: async () => l, config: async () => DEFAULT_CONFIG, summaryText: async () => null, saveSummary: async () => {}, proposals: async () => [], saveProposals: async () => {} };
  };
  it('the letter to the borrower says when it appeared, by who looked first', async () => {
    const letter = await draftBorrowerLetter(store(), { mark: 'HM-007-n1' });
    expect(letter).toContain('Appeared while the borrower had it.');
    expect(letter).toContain('First recorded on 2026-11-12 (before leaving the borrower, Priya Shah).');
    expect(letter).not.toContain('It was recorded by');
  });
  it('the marks of an object carry it', async () => {
    const said = await marksForObject(store(), { object: 'HM-003' });
    expect(said).toContain('on the way back');
  });
});
