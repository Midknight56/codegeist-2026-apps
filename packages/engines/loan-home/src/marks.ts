import { MARK_KINDS, type Mark } from './types';

export interface Place { x: number; y: number }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** A click on a picture of any size becomes two numbers from 0 to 1. A click outside holds on the edge. */
export function placeFromClick(px: number, py: number, width: number, height: number): Place {
  if (!(width > 0) || !(height > 0)) throw new Error('The picture has no size, so a place cannot be worked out');
  return { x: clamp01(px / width), y: clamp01(py / height) };
}

export function placeToPixels(p: Place, width: number, height: number): Place {
  if (!(width > 0) || !(height > 0)) throw new Error('The picture has no size, so a place cannot be worked out');
  return { x: p.x * width, y: p.y * height };
}

/** The faults of a mark. An empty list means the mark may be saved. */
export function checkMark(m: Mark): string[] {
  const out: string[] = [];
  if (!(MARK_KINDS as string[]).includes(m.kind)) out.push(`The kind "${m.kind}" is not on the list`);
  if (!(m.sizeMm >= 0) || Number.isNaN(m.sizeMm)) out.push('The size must be 0 or more millimetres');
  if (!m.checker?.trim()) out.push('A mark needs the checker');
  if (!m.date?.trim()) out.push('A mark needs its date');
  if (!m.reason?.trim()) out.push('A mark needs the reason for the check');
  if (!(m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1)) out.push('The place must be two numbers from 0 to 1');
  return out;
}

export interface Transform { scale: number; rotation: number; tx: number; ty: number }

/**
 * The shift, turn and scale that bring picture B onto picture A, from two points the person clicked in each
 * (the same two places on the object). No program judges the picture. This only lines the two up.
 */
export function alignTransform(a1: Place, a2: Place, b1: Place, b2: Place): Transform | null {
  const va = { x: a2.x - a1.x, y: a2.y - a1.y };
  const vb = { x: b2.x - b1.x, y: b2.y - b1.y };
  const la = Math.hypot(va.x, va.y);
  const lb = Math.hypot(vb.x, vb.y);
  if (la < 1e-9 || lb < 1e-9) return null;
  const scale = la / lb;
  const rotation = Math.atan2(va.y, va.x) - Math.atan2(vb.y, vb.x);
  const c = Math.cos(rotation) * scale;
  const s = Math.sin(rotation) * scale;
  return { scale, rotation, tx: a1.x - (c * b1.x - s * b1.y), ty: a1.y - (s * b1.x + c * b1.y) };
}

export function applyTransform(t: Transform, p: Place): Place {
  const c = Math.cos(t.rotation) * t.scale;
  const s = Math.sin(t.rotation) * t.scale;
  return { x: c * p.x - s * p.y + t.tx, y: s * p.x + c * p.y + t.ty };
}

/** The one name a person reads for a mark: "HM-007, mark 2" for an old mark of the object, "HM-007, N1" for a new one at return. */
export function markLabel(o: { number: string; marks: { id: string }[]; returnCheck?: { newMarks: { id: string }[] } }, id: string): string {
  const old = o.marks.findIndex((m) => m.id === id);
  if (old >= 0) return `${o.number}, mark ${old + 1}`;
  const fresh = (o.returnCheck?.newMarks ?? []).findIndex((m) => m.id === id);
  return fresh >= 0 ? `${o.number}, N${fresh + 1}` : id;
}
