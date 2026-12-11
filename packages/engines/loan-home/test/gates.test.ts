import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG, gateNeeds, moveTo, STEPS, type Loan } from '../src/index';
import { loan, obj } from './helpers';

const needs = (l: Loan, to: Parameters<typeof gateNeeds>[1], today = '2026-03-01') => gateNeeds(l, to, DEFAULT_CONFIG, today);

describe('the steps', () => {
  it('run in order', () => {
    expect(STEPS).toEqual(['requested', 'agreed', 'ready', 'sent', 'on-loan', 'extended', 'returned', 'closed']);
  });
});

describe('Agreed needs the reason, fixed dates, who approved and when', () => {
  it('passes with all of them', () => { expect(needs(loan(), 'agreed')).toEqual([]); });
  it('names each missing piece', () => {
    expect(needs(loan({ reason: '' }), 'agreed')).toEqual(['The reason for the loan']);
    expect(needs(loan({ start: '' }), 'agreed')).toEqual(['A fixed begin date']);
    expect(needs(loan({ end: '' }), 'agreed')).toEqual(['A fixed end date']);
    expect(needs(loan({ approvedBy: undefined }), 'agreed')).toEqual(['Who approved the loan']);
    expect(needs(loan({ approvalDate: undefined }), 'agreed')).toEqual(['When the loan was approved']);
  });
  it('refuses an end before the begin', () => {
    expect(needs(loan({ start: '2026-08-01', end: '2026-02-01' }), 'agreed')).toEqual(['An end date that is not before the begin date']);
    expect(needs(loan({ start: '2026-08-01', end: '2026-08-01' }), 'agreed')).toEqual([]);
  });
});

describe('Ready to send', () => {
  it('passes with the agreement, the insurance proof, the facilities report and a check with pictures', () => {
    expect(needs(loan(), 'ready')).toEqual([]);
  });
  it('needs the agreement signed by both sides', () => {
    expect(needs(loan({ agreementSigned: { lender: '2026-01-20' } }), 'ready')).toEqual(['The agreement signed by the borrower']);
    expect(needs(loan({ agreementSigned: {} }), 'ready')).toEqual(['The agreement signed by the lender', 'The agreement signed by the borrower']);
  });
  it('needs proof of insurance or indemnity', () => {
    expect(needs(loan({ insurance: undefined }), 'ready')).toEqual(['Proof of insurance or indemnity']);
  });
  it('needs the borrower facilities report only when it was asked for', () => {
    expect(needs(loan({ facilities: { asked: true } }), 'ready')).toEqual(['The facilities report from the borrower, received and checked']);
    expect(needs(loan({ facilities: { asked: false } }), 'ready')).toEqual([]);
    expect(needs(loan({ facilities: undefined }), 'ready')).toEqual([]);
  });
  it('needs a condition check with pictures for every object', () => {
    const o = obj('HM-009', [], { checks: [] });
    expect(needs(loan({ objects: [o] }), 'ready')).toEqual(['A condition check with pictures for HM-009']);
    const noPic = obj('HM-010', [], { checks: [{ id: 'c', kind: 'departure', date: '2026-01-10', checker: 'X', reason: 'r', note: '', overall: 'good', pictureIds: [] }] });
    expect(needs(loan({ objects: [noPic] }), 'ready')).toEqual(['A condition check with pictures for HM-010']);
  });
  it('a check with a picture whose rights do not allow its use still counts as a picture on file', () => {
    const o = obj('HM-011');
    o.pictures[0].rightsAllow = false;
    expect(needs(loan({ objects: [o] }), 'ready')).toEqual([]);
  });
});

describe('Sent, On loan, Extended', () => {
  it('Sent needs a dispatch date and the travelling report', () => {
    expect(needs(loan({ dispatchDate: undefined }), 'sent')).toEqual(['A dispatch date']);
    expect(needs(loan({ travellingReportMade: false }), 'sent')).toEqual(['The travelling report']);
  });
  it('On loan is blocked by an overdue yearly check', () => {
    const l = loan({ start: '2024-01-01', end: '2026-12-01', yearlyChecks: [] });
    expect(needs(l, 'on-loan', '2026-03-01')).toEqual(['The yearly condition and display check due on 2025-01-01', 'The yearly condition and display check due on 2026-01-01']);
    expect(needs({ ...l, yearlyChecks: ['2025-01-03', '2026-01-05'] }, 'on-loan', '2026-03-01')).toEqual([]);
  });
  it('Extended needs the request, the answer in writing and the agreement checked', () => {
    expect(needs(loan(), 'extended')).toEqual(['The request to extend, with its date', 'The answer in writing, with its date', 'The new end date', 'The agreement checked as still current']);
    const ext = { requestedOn: '2026-07-01', answeredOn: '2026-07-05', newEnd: '2026-11-01', agreementCurrent: true };
    expect(needs(loan({ extension: ext }), 'extended')).toEqual([]);
  });
});

describe('Returned and Closed', () => {
  it('Returned needs the receipt and a return check for every object', () => {
    expect(needs(loan({ receiptDate: undefined }), 'returned')).toContain('The receipt of the objects');
    expect(needs(loan({ receiptDate: '2026-08-02' }), 'returned')).toEqual(['The return check for HM-001', 'The return check for HM-002']);
    const done = loan({ receiptDate: '2026-08-02' });
    done.objects.forEach((o) => { o.returnCheck = { checker: 'A. Registrar', date: '2026-08-03', entries: {}, newMarks: [] }; });
    expect(needs(done, 'returned')).toEqual([]);
  });
  it('Closed needs every mark accounted for, costs settled and the packet', () => {
    const l = loan({ receiptDate: '2026-08-02', costsSettled: false, packetWritten: false });
    l.objects.forEach((o) => { o.returnCheck = { checker: 'A', date: '2026-08-03', entries: Object.fromEntries(o.marks.map((m) => [m.id, { state: 'as-before' as const }])), newMarks: [] }; });
    expect(needs(l, 'closed')).toEqual(['The costs settled']);
    expect(needs({ ...l, costsSettled: true, packetWritten: true }, 'closed')).toEqual([]);
  });
  it('Closed is refused while a mark is not accounted for, and says how many', () => {
    const l = loan({ receiptDate: '2026-08-02', costsSettled: true, packetWritten: true });
    l.objects.forEach((o) => { o.returnCheck = { checker: 'A', date: '2026-08-03', entries: {}, newMarks: [] }; });
    expect(needs(l, 'closed')).toEqual(['3 marks are not accounted for']);
  });
});

describe('moving a loan', () => {
  it('moves one step at a time and records the date', () => {
    const r = moveTo(loan(), 'agreed', DEFAULT_CONFIG, '2026-01-12');
    expect(r.ok && r.loan.status).toBe('agreed');
    expect(r.ok && r.loan.statusDate).toBe('2026-01-12');
  });
  it('refuses to skip a step', () => {
    const r = moveTo(loan(), 'sent', DEFAULT_CONFIG, '2026-01-12');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toEqual(['A loan moves one step at a time. The next step is Agreed.']);
  });
  it('can skip Extended on the way to Returned', () => {
    const o = obj('HM-001');
    o.returnCheck = { checker: 'A', date: '2026-08-03', entries: {}, newMarks: [] };
    const r = moveTo(loan({ status: 'on-loan', receiptDate: '2026-08-02', objects: [o] }), 'returned', DEFAULT_CONFIG, '2026-08-03');
    expect(r.ok).toBe(true);
  });
  it('lists what a step still needs', () => {
    const r = moveTo(loan({ status: 'agreed', insurance: undefined, agreementSigned: {} }), 'ready', DEFAULT_CONFIG, '2026-01-30');
    expect(!r.ok && r.problems).toEqual(['The agreement signed by the lender', 'The agreement signed by the borrower', 'Proof of insurance or indemnity']);
    expect(!r.ok && r.title).toBe('The loan cannot move to Ready to send yet: 3 things to settle.');
  });
});

describe('overrides', () => {
  const cfg = { ...DEFAULT_CONFIG, overriders: ['Head of collections'] };
  const short = () => loan({ status: 'agreed', insurance: undefined });
  it('passes a gate with a written reason by a named person, and records it', () => {
    const r = moveTo(short(), 'ready', cfg, '2026-01-30', { by: 'Head of collections', reason: 'Cover is arranged by the courier and the proof comes Monday.' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.loan.overrides).toEqual([{ to: 'ready', by: 'Head of collections', reason: 'Cover is arranged by the courier and the proof comes Monday.', on: '2026-01-30' }]);
  });
  it('refuses an override with no reason, or by a person who is not named', () => {
    expect(moveTo(short(), 'ready', cfg, '2026-01-30', { by: 'Head of collections', reason: '  ' }).ok).toBe(false);
    const r = moveTo(short(), 'ready', cfg, '2026-01-30', { by: 'Someone', reason: 'Because.' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.title).toMatch(/not named to pass a gate/);
  });
  it('an override does not hide a gate that was already met', () => {
    const r = moveTo(loan({ status: 'agreed' }), 'ready', cfg, '2026-01-30', { by: 'Head of collections', reason: 'Not needed.' });
    expect(r.ok && r.loan.overrides).toEqual([]);
  });
});

describe('each museum can switch a gate off or add its own', () => {
  it('a gate switched off needs nothing', () => {
    expect(gateNeeds(loan({ insurance: undefined }), 'ready', { ...DEFAULT_CONFIG, off: ['ready'] }, '2026-03-01')).toEqual([]);
  });
  it('a gate added by the museum needs its yes', () => {
    const cfg = { ...DEFAULT_CONFIG, custom: [{ id: 'courier', to: 'sent' as const, need: 'The courier is booked' }] };
    expect(gateNeeds(loan(), 'sent', cfg, '2026-03-01')).toEqual(['The courier is booked']);
    expect(gateNeeds(loan({ customDone: { courier: true } }), 'sent', cfg, '2026-03-01')).toEqual([]);
  });
});
