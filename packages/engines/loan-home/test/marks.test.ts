import { describe, it, expect } from 'vitest';
import { alignTransform, applyTransform, checkMark, MARK_KINDS, placeFromClick, placeToPixels } from '../src/index';
import { mark } from './helpers';

describe('a mark keeps its place at any picture size', () => {
  it('turns a click into two numbers from 0 to 1 and back at three sizes', () => {
    const p = placeFromClick(200, 100, 400, 200);
    expect(p).toEqual({ x: 0.5, y: 0.5 });
    for (const [w, h] of [[400, 200], [800, 400], [1000, 500]]) {
      const px = placeToPixels(p, w, h);
      expect(px).toEqual({ x: w / 2, y: h / 2 });
      expect(placeFromClick(px.x, px.y, w, h)).toEqual(p);
    }
  });
  it('keeps the same relative place when the window changes size', () => {
    const p = placeFromClick(120, 45, 300, 150);
    const a = placeToPixels(p, 300, 150);
    const b = placeToPixels(p, 600, 300);
    expect(b.x / 600).toBeCloseTo(a.x / 300, 10);
    expect(b.y / 300).toBeCloseTo(a.y / 150, 10);
  });
  it('holds a click outside the picture on its edge', () => {
    expect(placeFromClick(-10, 500, 400, 200)).toEqual({ x: 0, y: 1 });
  });
});

describe('a mark needs its kind, size, note, checker, date and reason', () => {
  it('accepts a full mark', () => { expect(checkMark(mark('m'))).toEqual([]); });
  it('names each fault', () => {
    expect(checkMark(mark('m', { kind: 'burn' as never }))[0]).toMatch(/kind/);
    expect(checkMark(mark('m', { sizeMm: -1 }))[0]).toMatch(/size/);
    expect(checkMark(mark('m', { checker: ' ' }))[0]).toMatch(/checker/);
    expect(checkMark(mark('m', { date: '' }))[0]).toMatch(/date/);
    expect(checkMark(mark('m', { reason: '' }))[0]).toMatch(/reason/);
    expect(checkMark(mark('m', { x: 1.2 }))[0]).toMatch(/place/);
  });
  it('lists nine kinds', () => {
    expect(MARK_KINDS).toEqual(['scratch', 'chip', 'crack', 'loss', 'stain', 'dent', 'lifting', 'old repair', 'other']);
  });
});

describe('lining two pictures up from two clicked points', () => {
  it('finds the scale, turn and shift that bring the second picture onto the first', () => {
    const t = alignTransform({ x: 0.2, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.3, y: 0.35 }, { x: 0.9, y: 0.35 });
    if (!t) throw new Error('no transform');
    const a1 = applyTransform(t, { x: 0.3, y: 0.35 });
    const a2 = applyTransform(t, { x: 0.9, y: 0.35 });
    expect(a1.x).toBeCloseTo(0.2, 9); expect(a1.y).toBeCloseTo(0.3, 9);
    expect(a2.x).toBeCloseTo(0.6, 9); expect(a2.y).toBeCloseTo(0.3, 9);
    expect(t.scale).toBeCloseTo(1 / 1.5, 9);
  });
  it('handles a turn', () => {
    const t = alignTransform({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 });
    if (!t) throw new Error('no transform');
    const p = applyTransform(t, { x: 0, y: 1 });
    expect(p.x).toBeCloseTo(1, 9); expect(p.y).toBeCloseTo(0, 9);
  });
  it('gives no transform when the two clicked points are the same', () => {
    expect(alignTransform({ x: 0.1, y: 0.1 }, { x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }, { x: 0.3, y: 0.3 })).toBeNull();
  });
});
