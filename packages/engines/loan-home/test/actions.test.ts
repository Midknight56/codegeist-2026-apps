import { describe, it, expect } from 'vitest';
import {
  acceptLoanProposal, buildSample, draftBorrowerLetter, getOpenItems, leaks, loanStatus, marksForObject, proposeLoanFields, returnPacketTool,
  saveSummary, strings, summaryFromRecord, DEFAULT_CONFIG, type Loan, type LhStore, type LoanProposal, OUTSIDE_NAMES, SAMPLE_WORDS,
} from '../src/index';

function memory(loan: Loan | null): LhStore & { l: Loan | null; summary: string | null; props: LoanProposal[] } {
  const s = {
    l: loan, summary: null as string | null, props: [] as LoanProposal[],
    async loan() { return s.l; },
    async config() { return DEFAULT_CONFIG; },
    async summaryText() { return s.summary; },
    async saveSummary(t: string) { s.summary = t; },
    async proposals() { return s.props; },
    async saveProposals(p: LoanProposal[]) { s.props = p; },
  };
  return s;
}
const sample = () => buildSample().loan;
const TODAY = '2026-12-01';

describe('with no loan', () => {
  it('every action says so and changes nothing', async () => {
    const st = memory(null);
    expect(await saveSummary(st, { loan: 'x', text: 'x' })).toMatch(/^Not saved\. There is no loan yet/);
    expect(await proposeLoanFields(st, { loan: 'x', start: '2026-01-01' }, 'agent')).toMatch(/^Not saved\. There is no loan yet/);
    expect(await getOpenItems(st, { loan: 'x' }, TODAY)).toMatch(/There is no loan yet/);
    expect(await draftBorrowerLetter(st, { mark: 'x' })).toMatch(/There is no loan yet/);
  });
});

describe('save_summary', () => {
  it('saves the summary the code writes', async () => {
    const st = memory(sample());
    const r = await saveSummary(st, { loan: 'L-2026-014', text: summaryFromRecord(sample()) });
    expect(r).toBe('Saved. The summary is saved on loan L-2026-014.');
    expect(st.summary).toMatch(/^12 objects\./);
  });
  it('refuses "no new damage" while a new or changed mark is open, and says why', async () => {
    const st = memory(sample());
    const r = await saveSummary(st, { loan: 'L-2026-014', text: 'All 12 objects came back with no new damage.' });
    expect(r).toMatch(/^Not saved\. .*new or changed marks/);
    expect(st.summary).toBeNull();
  });
  it('refuses a wrong count and a mark that does not exist', async () => {
    const st = memory(sample());
    expect(await saveSummary(st, { loan: 'L-2026-014', text: 'At return: 37 as before, 0 changed, 0 new.' })).toMatch(/^Not saved\. .*37 as before/);
    expect(await saveSummary(st, { loan: 'L-2026-014', text: 'The mark HM-007-m9 is unchanged.' })).toMatch(/HM-007-m9/);
  });
  it('refuses a loan that is not this one, and an empty text', async () => {
    const st = memory(sample());
    expect(await saveSummary(st, { loan: 'L-0000', text: 'x' })).toMatch(/No loan named "L-0000"/);
    expect(await saveSummary(st, { loan: 'L-2026-014', text: '  ' })).toMatch(/no text/);
  });
});

describe('draft_borrower_letter', () => {
  it('drafts text only for a new mark, with the facts of the record, and never sends it', async () => {
    const out = await draftBorrowerLetter(memory(sample()), { mark: 'HM-007-n1' });
    expect(out).toContain('L-2026-014');
    expect(out).toContain('Red raku tea bowl');
    expect(out).toMatch(/chip/);
    expect(out).toMatch(/You send this letter yourself\. The app does not send it\./);
  });
  it('refuses a mark that does not exist, and a mark that is as before', async () => {
    expect(await draftBorrowerLetter(memory(sample()), { mark: 'HM-007-n9' })).toMatch(/No mark named "HM-007-n9"/);
    expect(await draftBorrowerLetter(memory(sample()), { mark: 'HM-001-m1' })).toMatch(/not a new or changed mark/);
  });
  it('drafts for a changed mark', async () => {
    const l = sample();
    const o7 = l.objects.find((o) => o.number === 'HM-007')!;
    const changed = Object.entries(o7.returnCheck!.entries).find(([, e]) => e.state === 'changed')![0];
    expect(await draftBorrowerLetter(memory(l), { mark: changed })).toContain(changed);
  });
});

describe('get_open_items and the outside tools', () => {
  it('get_open_items: what stops the loan from closing', async () => {
    const out = JSON.parse(await getOpenItems(memory(sample()), { loan: 'L-2026-014' }, TODAY));
    expect(out.items).toEqual(['5 marks are not accounted for']);
    expect(out.sources[0].label).toBeTruthy();
  });
  it('loan_status: the step, the count line and the number not accounted for', async () => {
    const out = JSON.parse(await loanStatus(memory(sample()), { loan: 'L-2026-014' }));
    expect(out).toMatchObject({ reference: 'L-2026-014', step: 'Returned', unaccounted: 5, line: '12 objects. 37 marks at departure. At return: 34 as before, 1 changed, 2 new. 5 are not yet accounted for.' });
  });
  it('marks_for_object: the marks of an object and how each stands at return', async () => {
    const out = JSON.parse(await marksForObject(memory(sample()), { object: 'HM-007' }));
    expect(out.marks).toHaveLength(4);
    expect(out.marks.map((m: { atReturn: string }) => m.atReturn)).toEqual(['as before', 'changed', 'not yet seen', 'not yet seen']);
    expect(out.newMarks).toHaveLength(1);
    expect(JSON.parse(await marksForObject(memory(sample()), { object: 'HM-999' }))).toMatchObject({ found: false });
  });
  it('return_packet: the title and the lines of the packet', async () => {
    const out = JSON.parse(await returnPacketTool(memory(sample()), { loan: 'L-2026-014' }));
    expect(out.title).toBe('Return packet. L-2026-014. Harbour Museum to Northgate Gallery');
    expect(out.text).toContain('5 marks are not accounted for.');
  });
  it('every tool says when the loan is not this one', async () => {
    expect(await loanStatus(memory(sample()), { loan: 'L-0000' })).toMatch(/No loan named "L-0000"/);
    expect(await returnPacketTool(memory(sample()), { loan: 'L-0000' })).toMatch(/No loan named "L-0000"/);
  });
});

describe('propose_loan_fields', () => {
  it('keeps a proposal for a person to accept and changes nothing', async () => {
    const st = memory(sample());
    const r = await proposeLoanFields(st, { loan: 'L-2026-014', start: '2026-03-02', end: '2026-11-01', borrower: 'Northgate Gallery Trust' }, 'agent', '2026-12-01');
    expect(r).toMatch(/^Proposed\./);
    expect(st.props).toHaveLength(1);
    expect(st.l!.start).toBe('2026-03-01');
  });
  it('a person accepts it: the fields change', () => {
    const p: LoanProposal = { id: 'p1', fields: { start: '2026-03-02', borrower: 'North Trust' }, by: 'agent', at: '2026-12-01' };
    const next = acceptLoanProposal(sample(), p);
    expect(next).toMatchObject({ start: '2026-03-02', borrower: 'North Trust', end: '2026-10-31' });
  });
  it('refuses a date that is not a date, an end before the begin, and no fields at all', async () => {
    const st = memory(sample());
    expect(await proposeLoanFields(st, { loan: 'L-2026-014', start: 'next spring' }, 'agent')).toMatch(/^Not saved\. .*start date "next spring" is not a date/);
    expect(await proposeLoanFields(st, { loan: 'L-2026-014', start: '2026-08-01', end: '2026-02-01' }, 'agent')).toMatch(/end is before the start/);
    expect(await proposeLoanFields(st, { loan: 'L-2026-014' }, 'agent')).toMatch(/^Not saved\. .*no fields/);
    expect(st.props).toEqual([]);
  });
  it('checks the end against the loan\'s own start when only the end comes', async () => {
    const st = memory(sample());
    expect(await proposeLoanFields(st, { loan: 'L-2026-014', end: '2026-01-01' }, 'agent')).toMatch(/end is before the start/);
  });
});

describe('Presentation view', () => {
  it('lists outside names and sample words, and the strings are clean with it on', () => {
    expect(OUTSIDE_NAMES).toEqual(expect.arrayContaining(['Spectrum', 'Collections Trust', 'CIDOC', 'Jira', 'Confluence', 'Rovo']));
    expect(SAMPLE_WORDS).toEqual(expect.arrayContaining(['sample', 'made up']));
    for (const [k, v] of Object.entries(strings(true))) expect(leaks(String(v)), `strings(true).${k}`).toEqual([]);
    expect(strings(false).loadSample).toBe('Load loan L-2026-014');
    expect(strings(true).removeButton).not.toBe(strings(false).removeButton);
  });
  it('nothing the engine writes from the sample holds an outside name or a sample word', async () => {
    const st = memory(sample());
    const all = [
      await getOpenItems(st, { loan: 'L-2026-014' }, TODAY), await loanStatus(st, { loan: 'L-2026-014' }), await marksForObject(st, { object: 'HM-007' }),
      await returnPacketTool(st, { loan: 'L-2026-014' }), await draftBorrowerLetter(st, { mark: 'HM-007-n1' }), summaryFromRecord(sample()),
      JSON.stringify(sample().objects.map((o) => [o.number, o.description, o.needs])), sample().reason, sample().lender, sample().borrower,
    ].join('\n');
    expect(leaks(all)).toEqual([]);
  });
});
