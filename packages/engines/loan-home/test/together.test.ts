import { describe, it, expect } from 'vitest';
import { alignment, newLoan, saveOver, type Loan } from '../src/index';

describe('two people ticking the same loan', () => {
  const stored: Loan = { ...newLoan('My museum', '2026-12-07'), rev: 4 };
  it('a save made on the copy that is stored is kept, with the next number', () => {
    const r = saveOver(stored, { ...stored, reason: 'mine' }, 4);
    expect(r.ok && r.loan.rev).toBe(5);
    expect(r.ok && r.loan.reason).toBe('mine');
  });
  it('a save made on an older copy is refused, so it wipes nothing', () => {
    expect(saveOver(stored, { ...stored, reason: 'theirs' }, 3).ok).toBe(false);
    expect(saveOver(stored, { ...stored, rev: 4 }, undefined).ok).toBe(false);
  });
  it('the first save of a loan has no number to match', () => {
    const r = saveOver(null, newLoan('m', '2026-12-07'), undefined);
    expect(r.ok && r.loan.rev).toBe(1);
  });
});

// where a point of the return picture lands on the departure picture, both given as 0 to 1
function land(a: NonNullable<ReturnType<typeof alignment>>, p: { x: number; y: number }, returnAspect: number, departureAspect: number) {
  const x = p.x;
  const y = p.y * returnAspect; // height over width
  const c = Math.cos(a.turn) * a.scale;
  const s = Math.sin(a.turn) * a.scale;
  return { x: a.shiftX + c * x - s * y, y: (a.shiftY * returnAspect + s * x + c * y) / departureAspect };
}

describe('lining two pictures up from two points each', () => {
  const d = [{ x: 0.2, y: 0.3 }, { x: 0.8, y: 0.6 }] as const;
  it('the same points on pictures of the same shape move nothing', () => {
    const a = alignment(d, d, 0.75, 0.75)!;
    expect(a.scale).toBeCloseTo(1);
    expect(a.turn).toBeCloseTo(0);
    expect(a.shiftX).toBeCloseTo(0);
    expect(a.shiftY).toBeCloseTo(0);
  });
  it('lands both return points on the departure points, with shift, size and turn', () => {
    const r = [{ x: 0.4, y: 0.7 }, { x: 0.55, y: 0.2 }] as const;
    const a = alignment(d, r, 1.5, 0.75)!;
    for (const i of [0, 1]) {
      const p = land(a, r[i], 1.5, 0.75);
      expect(p.x).toBeCloseTo(d[i].x);
      expect(p.y).toBeCloseTo(d[i].y);
    }
  });
  it('is not made from two points that are almost one', () => {
    expect(alignment([d[0], { x: 0.21, y: 0.3 }], d, 0.75, 0.75)).toBeNull();
    expect(alignment(d, [d[0], d[0]], 0.75, 0.75)).toBeNull();
  });
});
