// Round 44 follow up (the lead, live still 39 on 8.5.0): "The two queues hold 4 and 6 of the 11 tickets. 1 reach
// neither." One ticket takes the singular; every other count keeps the plural words the pictures and guides quote.
// The saved check line had the same fault ("1 of 4 remembered tickets are"). Both tests failed on main 4b143fa5.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { holdLine } from '../static/page/src/parts';
import { savedCheckLine } from '../server/core';

const app = fs.readFileSync(path.resolve(__dirname, '../static/page/src/App.tsx'), 'utf8');

describe('one ticket takes the singular', () => {
  it('the line under a count of two queues', () => {
    expect(holdLine(4, 6, 11, 1, 0)).toBe('The two queues hold 4 and 6 of the 11 tickets. 1 reaches neither.');
    expect(holdLine(2, 4, 10, 4, 0)).toBe('The two queues hold 2 and 4 of the 10 tickets. 4 reach neither.');
    expect(holdLine(5, 6, 10, 0, 1)).toBe('The two queues hold 5 and 6 of the 10 tickets. 1 reaches both, so both totals count it.');
    expect(holdLine(6, 6, 10, 0, 2)).toBe('The two queues hold 6 and 6 of the 10 tickets. 2 reach both, so both totals count them.');
    expect(holdLine(1, 0, 1, 0, 0)).toBe('The two queues hold 1 and 0 of the 1 ticket.');
  });
  it('the page uses it, and the component and owner lines choose too', () => {
    expect(app).toContain('holdLine(answer.first, answer.second, answer.total, answer.missing.length, answer.twice.length)');
    expect(app).not.toMatch(/reach neither\.` : ''/);
    expect(app).toContain("'The 1 ticket with no component is'");
    expect(app).toContain("'The 1 ticket with no owner is'");
  });
  it('a saved check\'s line', () => {
    expect(savedCheckLine(false, 1, 4, 'BQL-11')).toBe('Failed. 1 of 4 remembered tickets is in the wrong place: BQL-11.');
    expect(savedCheckLine(false, 4, 4, 'BQL-5, BQL-3, BQL-2, BQL-1')).toBe('Failed. 4 of 4 remembered tickets are in the wrong place: BQL-5, BQL-3, BQL-2, BQL-1.');
    expect(savedCheckLine(false, 1, 1, 'BQL-11')).toBe('Failed. 1 of 1 remembered ticket is in the wrong place: BQL-11.');
    expect(savedCheckLine(true, 0, 3, '')).toBe('Passed. All 3 remembered tickets reach one queue each.');
    expect(savedCheckLine(true, 0, 1, '')).toBe('Passed. The 1 remembered ticket reaches one queue.');
  });
});
