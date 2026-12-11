// Lines on screen.
import { describe, it, expect } from 'vitest';
import { gateNeeds, getOpenItems, leaks, plain, DEFAULT_CONFIG, buildSample, type LhStore } from '../src/index';

const empty: LhStore = { loan: async () => null, config: async () => DEFAULT_CONFIG, summaryText: async () => null, saveSummary: async () => undefined, proposals: async () => [], saveProposals: async () => undefined };

describe('review 12: lines on screen', () => {
  it('an outside name in a server line is swapped when Presentation view is on', () => {
    const line = 'Could not read: Teamwork Graph linked papers (x), Confluence pages (y), Teamwork Graph teams (z).';
    expect(leaks(line)).toContain('Teamwork Graph');
    expect(leaks(plain(line, true))).toEqual([]);
    expect(plain(line, false)).toBe(line);
  });
  it('no action reply on an empty app says sample', async () => {
    expect(leaks(await getOpenItems(empty, { loan: 'x' }, '2026-12-01'))).toEqual([]);
  });
  it('the receipt gate claims no safety', () => {
    const l = { ...buildSample().loan, receiptDate: undefined };
    expect(gateNeeds(l, 'returned', DEFAULT_CONFIG, '2026-12-01')).toContain('The receipt of the objects');
  });
});
