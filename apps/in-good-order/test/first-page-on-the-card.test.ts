// A card for a PDF shows its first page, drawn in the browser. Only small ones, a few of them, and never a locked one.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { previewCut, PREVIEW_BYTES, PREVIEW_FILES, previewsToDraw } from '../static/ui/src/pages';

const file = (fileName: string, size = 1000) => ({ fileName, size });
const report = (name: string, kind: string, locked = false) => ({ name, kind, results: locked ? [{ id: 'T2', status: 'fail', reason: 'Locked with a password' }] : [] });

describe('which files get a drawn first page', () => {
  it('a PDF that Jira made no small picture for', () => {
    expect(previewsToDraw([file('a.pdf'), file('b.jpg')], {}, [])).toEqual(['a.pdf']);
  });
  it('not one that already has a picture', () => {
    expect(previewsToDraw([file('a.pdf')], { 'a.pdf': 'data:image/png;base64,x' }, [])).toEqual([]);
  });
  it('not a large one', () => {
    expect(previewsToDraw([file('a.pdf', PREVIEW_BYTES + 1), file('b.pdf', PREVIEW_BYTES)], {}, [])).toEqual(['b.pdf']);
  });
  it('not a locked one, which cannot be opened', () => {
    expect(previewsToDraw([file('a.pdf')], {}, [report('a.pdf', 'pdf', true)] as any)).toEqual([]);
  });
  it('a few at most', () => {
    const many = Array.from({ length: PREVIEW_FILES + 4 }, (_, i) => file(`f${i}.pdf`));
    expect(previewsToDraw(many, {}, [])).toHaveLength(PREVIEW_FILES);
  });
});

/** A white page, w by h, with one dark block of writing. */
const page = (w: number, h: number, ink?: { x: number; y: number; w: number; h: number }) => {
  const d = new Uint8ClampedArray(w * h * 4).fill(255);
  if (ink) for (let y = ink.y; y < ink.y + ink.h; y++) for (let x = ink.x; x < ink.x + ink.w; x++) d.set([0, 0, 0, 255], (y * w + x) * 4);
  return d;
};

describe('the part of the page a card shows', () => {
  it('begins just before the writing, so the words are large enough to read', () => {
    const c = previewCut(page(200, 300, { x: 40, y: 30, w: 100, h: 20 }), 200, 300, 2);
    expect(c.x).toBeGreaterThan(30);
    expect(c.x).toBeLessThanOrEqual(40);
    expect(c.y).toBeGreaterThan(20);
    expect(c.w).toBeGreaterThanOrEqual(100);
    expect(c.w).toBeLessThan(130);
    expect(c.h).toBe(Math.round(c.w / 2));
  });
  it('never magnifies a few marks to fill the card', () => {
    expect(previewCut(page(200, 300, { x: 40, y: 30, w: 6, h: 6 }), 200, 300, 2).w).toBe(90);
  });
  it('stays on the page', () => {
    const c = previewCut(page(200, 300, { x: 190, y: 292, w: 10, h: 8 }), 200, 300, 2);
    expect(c.x + c.w).toBeLessThanOrEqual(200);
    expect(c.y + c.h).toBeLessThanOrEqual(300);
  });
  it('shows the top of a page with nothing on it', () => {
    expect(previewCut(page(200, 300), 200, 300, 2)).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });
});

describe('the panel', () => {
  const panel = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
  it('draws them after Jira has answered about its own pictures', () => {
    expect(panel).toContain('previewsToDraw(');
    expect(panel).toContain('drawFirstPage(');
  });
});
