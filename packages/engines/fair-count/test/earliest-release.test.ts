// A ticket that names several releases is counted in each by default, so releases share tickets and the test sees
// them as separate. With "earliest only" a ticket is counted once, in the earliest release it names.
import { describe, expect, it } from 'vitest';
import { buildTable } from '../src';

const tickets = [
  { key: 'A-1', rows: ['5.1', '5.2'], cols: ['login loop'] },
  { key: 'A-2', rows: ['5.2'], cols: ['login loop'] },
  { key: 'A-3', rows: ['5.10', '5.9'], cols: ['crash'] },
];

describe('counting a ticket once, in its earliest release', () => {
  it('by default a ticket with two releases counts in both', () => {
    const t = buildTable(tickets);
    expect(t.counts['5.1']['login loop']).toBe(1);
    expect(t.counts['5.2']['login loop']).toBe(2);
  });
  it('with earliest only it counts in the earliest, and not in the later one', () => {
    const t = buildTable(tickets, { earliestRow: true });
    expect(t.counts['5.1']['login loop']).toBe(1);
    expect(t.counts['5.2']['login loop']).toBe(1);
    expect(t.used).toBe(3);
  });
  it('the earliest is found by release order, so 5.9 comes before 5.10', () => {
    const t = buildTable(tickets, { earliestRow: true });
    expect(t.counts['5.9']?.crash).toBe(1);
    expect(t.counts['5.10']).toBeUndefined();
  });
  it('the total of all cells is then the number of tickets used', () => {
    const t = buildTable(tickets, { earliestRow: true });
    const sum = Object.values(t.counts).flatMap((r) => Object.values(r)).reduce((x, y) => x + y, 0);
    expect(sum).toBe(t.used);
  });
});
