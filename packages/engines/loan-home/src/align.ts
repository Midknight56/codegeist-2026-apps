export interface Point { x: number; y: number }

/**
 * How to lay the return picture over the departure picture so two points the person clicked on each fall together.
 * Points are 0 to 1 on their own picture; an aspect is height over width. The result is for an element as wide as the
 * departure picture: shift is a share of the element's own width and height, then it is turned and sized about its
 * top left corner. No program looks at the picture.
 */
export interface Alignment { shiftX: number; shiftY: number; turn: number; scale: number }

export function alignment(departure: readonly [Point, Point], back: readonly [Point, Point], returnAspect: number, departureAspect: number): Alignment | null {
  const d = departure.map((p) => ({ x: p.x, y: p.y * departureAspect }));
  const r = back.map((p) => ({ x: p.x, y: p.y * returnAspect }));
  const dv = { x: d[1].x - d[0].x, y: d[1].y - d[0].y };
  const rv = { x: r[1].x - r[0].x, y: r[1].y - r[0].y };
  const dl = Math.hypot(dv.x, dv.y);
  const rl = Math.hypot(rv.x, rv.y);
  if (dl < 0.05 || rl < 0.05) return null;
  const scale = dl / rl;
  const turn = Math.atan2(dv.y, dv.x) - Math.atan2(rv.y, rv.x);
  const c = Math.cos(turn) * scale;
  const s = Math.sin(turn) * scale;
  const shiftX = d[0].x - (c * r[0].x - s * r[0].y);
  const shiftY = (d[0].y - (s * r[0].x + c * r[0].y)) / returnAspect;
  return { shiftX, shiftY, turn, scale };
}
