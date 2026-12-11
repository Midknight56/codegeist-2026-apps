import type { Loan, Picture } from './types';
import { withAlign } from './views';

/**
 * One value in app storage may hold about 240 thousand characters. A photo is kept as up to 4 values, so fine lines in a
 * condition photograph are not lost to heavy squeezing.
 */
export const PHOTO_PIECE = 200_000;
export const PHOTO_MAX_CHARS = 4 * PHOTO_PIECE;

export function photoPieces(data: string): string[] {
  return Array.from({ length: Math.max(1, Math.ceil(data.length / PHOTO_PIECE)) }, (_, i) => data.slice(i * PHOTO_PIECE, (i + 1) * PHOTO_PIECE));
}
const ID = /^up-[a-z0-9-]{4,40}$/;

export interface Photo { id: string; data: string; width: number; height: number; rights: boolean }

export const isPhotoId = (id: unknown): id is string => typeof id === 'string' && ID.test(id);

/** Why this photo cannot be kept, or null. `data` is a JPEG written as base64. */
export function checkPhoto(p: Photo): string | null {
  if (p.rights !== true) return 'Tick that you may use this picture';
  if (!isPhotoId(p.id)) return 'The picture could not be named';
  if (typeof p.data !== 'string' || !p.data.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.data)) return 'The picture is not a JPEG';
  if (p.data.length > PHOTO_MAX_CHARS) return 'The picture is too large to keep';
  const ok = (n: number) => Number.isInteger(n) && n > 0 && n <= 10_000;
  return ok(p.width) && ok(p.height) ? null : 'The size of the picture is not known';
}

export type SetPhotoResult = { ok: true; loan: Loan; replaced?: string } | { ok: false; problem: string };

/** Puts a photo in the place of one picture of an object. A picture with marks stays: the marks would move. */
export function setPhoto(loan: Loan, number: string, role: Picture['role'], photo: Pick<Photo, 'id' | 'width' | 'height'>, view = 'Front'): SetPhotoResult {
  const object = loan.objects.find((o) => o.number === number);
  if (!object || (role !== 'departure' && role !== 'return')) return { ok: false, problem: 'That object or picture is not on the loan' };
  const old = object.pictures.find((p) => p.role === role && (p.view ?? 'Front') === view);
  const marks = [...object.marks, ...(object.returnCheck?.newMarks ?? [])];
  if (old && marks.some((m) => m.pictureId === old.id)) return { ok: false, problem: 'This picture has marks. A new photo would move them' };
  const next: Picture = {
    id: photo.id, role, label: `${view}, ${role === 'departure' ? 'before it left' : 'on return'}`, ...(view === 'Front' ? {} : { view }),
    rightsAllow: true, width: photo.width, height: photo.height, stored: true,
  };
  const pictures = old ? object.pictures.map((p) => (p === old ? next : p)) : [...object.pictures, next];
  // a condition check that named the old picture names the new one
  const checks = old ? object.checks.map((c) => ({ ...c, pictureIds: c.pictureIds.map((id) => (id === old.id ? photo.id : id)) })) : object.checks;
  return { ok: true, loan: { ...loan, objects: loan.objects.map((o) => (o === object ? { ...withAlign(o, view, undefined), pictures, checks } : o)) }, ...(old?.stored ? { replaced: old.id } : {}) };
}

/** The photos kept in app storage for this loan, so they go when the loan goes. */
export const storedPictureIds = (loan: Loan | null): string[] => (loan?.objects ?? []).flatMap((o) => o.pictures.filter((p) => p.stored).map((p) => p.id));

/** The size of a picture scaled so its longer side is at most `max`. */
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
  const f = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * f)), height: Math.max(1, Math.round(height * f)) };
}

/**
 * Who checked the facilities report is written by the server: the signed in person. A tick that was already there keeps
 * its name and date, whatever the screen sends. An untick removes them.
 */
export function stampFacilities(prev: Loan | null, next: Loan, who: { accountId: string; name: string }, on = new Date().toISOString().slice(0, 10)): Loan {
  const f = next.facilities;
  const before = prev && prev.reference === next.reference ? prev.facilities : undefined;
  if (!f) return next;
  const { checkedBy, checkedById: _id, earlier: _sent, ...rest } = f;
  const history = before?.earlier ?? [];
  if (!(f.received && checkedBy)) {
    const undone = before?.received && before.checkedBy
      ? [{ checkedBy: before.checkedBy, ...(before.checkedById ? { checkedById: before.checkedById } : {}), received: before.received, undoneBy: who.name, undoneById: who.accountId, undoneOn: on }]
      : [];
    const earlier = [...history, ...undone];
    return { ...next, facilities: { ...rest, ...(earlier.length ? { earlier } : {}) } };
  }
  const facilities = before?.received && before.checkedBy
    ? { ...rest, received: before.received, checkedBy: before.checkedBy, ...(before.checkedById ? { checkedById: before.checkedById } : {}) }
    : { ...rest, checkedBy: who.name, checkedById: who.accountId };
  return { ...next, facilities: { ...facilities, ...(history.length ? { earlier: history } : {}) } };
}
