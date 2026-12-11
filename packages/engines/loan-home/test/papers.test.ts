// A loan's papers live in Jira, on a work item. The loan keeps what each is called and where it is.
import { describe, it, expect } from 'vitest';
import { addPaper, buildSample, removePaper, returnPacket } from '../src';

const loan = () => buildSample().loan;
const paper = { kind: 'agreement' as const, name: 'Loan agreement signed.pdf', workItem: 'reg-12', attachmentId: '10001' };

describe('a paper of a loan', () => {
  it('is kept with its work item and shown in the return packet', () => {
    const r = addPaper(loan(), paper, '2026-12-08');
    if (!r.ok) throw new Error(r.problem);
    expect(r.loan.papers).toEqual([{ ...paper, workItem: 'REG-12', on: '2026-12-08' }]);
    expect(returnPacket(r.loan).text).toContain('Signed agreement: Loan agreement signed.pdf, on REG-12');
    expect(removePaper(r.loan, '10001').papers).toEqual([]);
  });
  it('needs a work item key and a name, and a loan holds at most 20', () => {
    expect(addPaper(loan(), { ...paper, workItem: 'nonsense' }, '2026-12-08').ok).toBe(false);
    expect(addPaper(loan(), { ...paper, name: ' ' }, '2026-12-08').ok).toBe(false);
    const full = { ...loan(), papers: Array.from({ length: 20 }, (_, i) => ({ ...paper, attachmentId: String(i), on: '2026-12-08' })) };
    expect(addPaper(full, paper, '2026-12-08').ok).toBe(false);
  });
  it('is not listed when there is none', () => {
    expect(returnPacket(loan()).text).not.toContain('Papers');
  });
});
