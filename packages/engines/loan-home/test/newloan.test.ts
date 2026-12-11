import { describe, it, expect } from 'vitest';
import { addObject, endLine, dueItems, getOpenItems, DEFAULT_CONFIG, gateNeeds, nextSteps, newLoan, returnPacket, travellingReport, countLoan } from '../src/index';

describe('a loan of your own', () => {
  const loan = newLoan('My museum', '2026-12-07');
  it('starts as a request with no objects and no dates', () => {
    expect(loan).toMatchObject({ lender: 'My museum', status: 'requested', statusDate: '2026-12-07', start: '', end: '', objects: [] });
    expect(loan.reference).toBe('LOAN-2026-1');
    expect(nextSteps(loan.status)).toContain('agreed');
  });
  it('gates and counts work on it', () => {
    expect(gateNeeds(loan, 'agreed', DEFAULT_CONFIG, '2026-12-07').length).toBeGreaterThan(0);
    expect(() => countLoan(loan)).not.toThrow();
    expect(JSON.stringify(returnPacket(loan))).not.toMatch(/NaN|undefined/);
  });
  it('takes an object with a drawing for each end of the trip', () => {
    const r = addObject(loan, { number: ' 2026.1 ', description: 'Blue jug', shape: 'jug' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const o = r.loan.objects[0];
    expect(o.number).toBe('2026.1');
    expect(o.pictures.map((p) => p.role)).toEqual(['departure', 'return']);
    expect(o.pictures.every((p) => p.rightsAllow && p.drawing?.shape === 'jug')).toBe(true);
    expect(JSON.stringify(travellingReport(r.loan, '2026.1'))).not.toMatch(/NaN|undefined/);
  });
  it('refuses an object with no number, no description or a number already used', () => {
    expect(addObject(loan, { number: ' ', description: 'x', shape: 'jug' }).ok).toBe(false);
    expect(addObject(loan, { number: '1', description: '', shape: 'jug' }).ok).toBe(false);
    const first = addObject(loan, { number: '1', description: 'x', shape: 'jug' });
    if (first.ok) expect(addObject(first.loan, { number: '1', description: 'y', shape: 'box' }).ok).toBe(false);
  });
});

describe('a loan with no dates yet', () => {
  const loan = newLoan('My museum', '2026-12-07');
  it('says so on the board and has nothing due', () => {
    expect(endLine(loan, '2026-12-07')).toBe('No end date yet');
    expect(JSON.stringify(dueItems(loan, '2026-12-07', 30))).not.toMatch(/NaN|null/);
  });
  it('counts the days when it has an end date', () => {
    expect(endLine({ ...loan, end: '2026-12-10' }, '2026-12-07')).toBe('3 days to the end date');
    expect(endLine({ ...loan, end: '2026-12-06' }, '2026-12-07')).toBe('1 day past the end date');
    expect(endLine({ ...loan, status: 'closed' }, '2026-12-07')).toBe('Since 2026-12-07');
  });
  it('the open items action holds no broken date', async () => {
    const out = await getOpenItems({ loan: async () => loan, config: async () => DEFAULT_CONFIG, summaryText: async () => null, saveSummary: async () => undefined, proposals: async () => [], saveProposals: async () => undefined }, { loan: loan.reference }, '2026-12-07');
    expect(out).not.toMatch(/NaN|Invalid/);
  });
});
