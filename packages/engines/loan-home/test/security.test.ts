import { describe, it, expect } from 'vitest';
import { buildSample, drawingSvg, isSampleLoan } from '../src/index';

describe('"Remove the sample" removes only the loan the sample made', () => {
  it('knows the sample loan by its reference', () => {
    const s = buildSample().loan;
    expect(isSampleLoan(s, 'L-2026-014')).toBe(true);
    expect(isSampleLoan({ ...s, reference: 'L-2027-001' }, 'L-2026-014')).toBe(false);
    expect(isSampleLoan(s, undefined)).toBe(false);
  });
});

describe('the drawing of an object', () => {
  it('draws a known shape', () => {
    expect(drawingSvg({ shape: 'vase' })).toContain('<svg');
  });
  it('a shape name that is a property of every object is not a shape, and is drawn as the default vase', () => {
    for (const shape of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      const svg = drawingSvg({ shape });
      expect(svg).toBe(drawingSvg({ shape: 'vase' }));
      expect(svg.startsWith('<svg')).toBe(true);
    }
  });
  it('never puts text of the shape name into the picture', () => {
    expect(drawingSvg({ shape: '<script>alert(1)</script>' })).not.toContain('script');
  });
});
