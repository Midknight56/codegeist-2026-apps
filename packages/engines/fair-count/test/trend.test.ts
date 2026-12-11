import { describe, expect, it } from 'vitest';
import { trendOf, TREND_RULE } from '../src';

const at = (...ratios: (number | null)[]) => ratios.map((ratio, i) => ({ on: `2026-0${i + 1}-01`, ratio }));

describe('the trend of one cell over the counts that were kept', () => {
  it('names the rule it uses, in plain words', () => {
    expect(TREND_RULE).toBe('Rising: the ratio went up at each of the last two counts and the cell is above its fair share now.');
  });
  it('is rising when the last two steps went up and the cell is above its fair share now', () => {
    expect(trendOf(at(1.2, 1.9, 2.6), 3.4, true)).toMatchObject({ state: 'rising' });
  });
  it('is not rising when the cell is not above its fair share, however it moved', () => {
    expect(trendOf(at(0.5, 0.9, 1.4), 1.6, false)?.state).toBe('steady');
  });
  it('a step of less than a tenth is no step', () => {
    expect(trendOf(at(2.0, 2.05, 2.09), 2.1, true)?.state).toBe('steady');
  });
  it('falling when the last two steps went down', () => {
    expect(trendOf(at(4.0, 3.1, 2.5), 2.2, true)?.state).toBe('falling');
  });
  it('says nothing with fewer than two earlier counts, and skips a count where the cell had too few tickets', () => {
    expect(trendOf(at(2.0), 2.5, true)).toBeNull();
    expect(trendOf(at(null, null), 2.5, true)).toBeNull();
    expect(trendOf(at(1.0, null, 1.6), 2.4, true)).toMatchObject({ state: 'rising', points: [1.0, 1.6, 2.4] });
  });
  it('a cell seen only in one release has no ratio, so no trend', () => {
    expect(trendOf(at(1.0, 2.0), null, true)).toBeNull();
  });
});
