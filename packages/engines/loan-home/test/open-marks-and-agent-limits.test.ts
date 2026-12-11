// Open marks and agent limits.
import { describe, it, expect } from 'vitest';
import {
  accountsStored, buildSample, checkSummary, forgetAccounts, getOpenItems, proposeLoanFields, saveSummary, stampFacilities, stampNames, travellingHtml,
  type LhStore, type Loan, type LoanProposal,
} from '../src';

const loan = () => buildSample().loan;
const store = (l: Loan) => {
  let summary: string | null = null;
  let proposals: LoanProposal[] = [];
  const s: LhStore = { loan: async () => l, config: async () => buildSample().config, summaryText: async () => summary, saveSummary: async (t) => { summary = t; }, proposals: async () => proposals, saveProposals: async (p) => { proposals = p; } };
  return { s, summary: () => summary, proposals: () => proposals };
};
const refused = (text: string, l: Loan = loan()) => { const r = checkSummary(text, l); return r.ok ? '' : r.reasons.join(' | '); };

describe('what is still open, mark by mark', () => {
  it('names each mark and why it is open', async () => {
    const out = await getOpenItems(store(loan()).s, { loan: 'L-2026-014' }, '2026-12-08');
    expect(out).toContain('HM-007-m3');
    expect(out).toContain('notYetSeen');
    expect(out).toContain('HM-007-n1');
    expect(out).toContain('newWithNoDecision');
  });
});

describe('a closed loan takes nothing from the agent', () => {
  const closed = { ...loan(), status: 'closed' as const };
  it('no summary and no suggestion', async () => {
    const t = store(closed);
    expect(await saveSummary(t.s, { loan: 'L-2026-014', text: 'Two new marks.' })).toMatch(/closed/);
    expect(t.summary()).toBeNull();
    expect(await proposeLoanFields(t.s, { loan: 'L-2026-014', reason: 'x' }, 'a')).toMatch(/closed/);
    expect(t.proposals()).toHaveLength(0);
  });
});

describe('a summary may say true things it was refused for', () => {
  it('names the work item of a mark', () => {
    const l = loan();
    l.objects[6].returnCheck!.newMarks[0].workItem = 'QA-14';
    expect(refused('The new mark on HM-007 has work item QA-14.', l)).toBe('');
    expect(refused('See work item QA-99.', l)).toMatch(/QA-99/);
  });
  it('counts the objects it speaks about', () => {
    // 12 objects, 2 of them with a new or changed mark
    expect(refused('10 objects had no new marks.')).toBe('');
    expect(refused('10 objects came back unchanged.')).toBe('');
    expect(refused('9 objects had no new marks.')).toMatch(/9/);
    expect(refused('There is no new damage.')).toMatch(/no new damage/);
  });
});

describe('the check of a facilities report', () => {
  const who = { accountId: 'a1', name: 'Dana Lee' };
  it('keeps who had checked it when the tick is taken off', () => {
    const first = stampFacilities(loan(), { ...loan(), facilities: { asked: true, received: '2026-12-01', checkedBy: 'x' } }, who);
    const was = { ...loan(), facilities: { asked: true, received: '2026-12-01', checkedBy: 'Sam', checkedById: 'a9' } };
    const off = stampFacilities(was, { ...was, facilities: { asked: true } }, who, '2026-12-08');
    expect(off.facilities?.earlier).toEqual([{ checkedBy: 'Sam', checkedById: 'a9', received: '2026-12-01', undoneBy: 'Dana Lee', undoneById: 'a1', undoneOn: '2026-12-08' }]);
    expect(first.facilities?.checkedBy).toBeDefined();
    expect(accountsStored({ delegates: [], loan: off })).toEqual(expect.arrayContaining(['a9', 'a1']));
    expect(JSON.stringify(forgetAccounts({ delegates: [], loan: off }, ['a9', 'a1']).loan)).not.toMatch(/Sam|Dana Lee/);
  });
});

describe('a name the app filled in from an account', () => {
  it('is erased wherever it stands when the account closes', () => {
    const l = loan();
    l.objects[0].marks[0].checker = 'Dana Lee';
    l.objects[0].returnCheck!.checker = 'Dana Lee';
    const stamped = stampNames(l, { accountId: 'a1', name: 'Dana Lee' });
    expect(accountsStored({ delegates: [], loan: stamped })).toContain('a1');
    const after = forgetAccounts({ delegates: [], loan: stamped }, ['a1']).loan!;
    expect(JSON.stringify(after)).not.toContain('Dana Lee');
    expect(after.objects[0].marks[0].checker).toBe('Former member');
    expect(after.objects[0].marks[1].checker).toBe('Jordan Reyes');
  });
});

describe('the travelling report as a page for the courier', () => {
  it('shows the object with its numbered marks and the boxes to tick', () => {
    const html = travellingHtml(loan(), 'HM-007', { 'up-sample-hm007-d': 'data:image/jpeg;base64,AAAA' });
    expect(html).toContain('<img');
    expect((html.match(/class="mk old"/g) ?? []).length).toBe(4);
    expect(html).toContain('Left Harbour Museum');
    expect(travellingHtml(loan(), 'HM-004', {})).toContain('<svg');
  });
});
