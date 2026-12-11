import { describe, it, expect } from 'vitest';
import { addObject, buildSample, checkPhoto, fitSize, newLoan, PHOTO_MAX_CHARS, setPhoto, stampFacilities, storedPictureIds, type Loan } from '../src/index';

const who = { accountId: 'acc-1', name: 'Dana Lee' };
const base = newLoan('My museum', '2026-12-07');
const asked: Loan = { ...base, facilities: { asked: true } };
const ticked: Loan = { ...base, facilities: { asked: true, received: '2026-12-07', checkedBy: 'Registrar' } };

describe('the facilities report records the signed in person', () => {
  it('a new tick gets the name and account of the caller, not what the screen sent', () => {
    expect(stampFacilities(asked, ticked, who).facilities).toEqual({ asked: true, received: '2026-12-07', checkedBy: 'Dana Lee', checkedById: 'acc-1' });
  });
  it('a later save by another person does not change who checked', () => {
    const first = stampFacilities(asked, ticked, who);
    const forged: Loan = { ...first, reason: 'edit', facilities: { ...first.facilities!, checkedBy: 'Someone', checkedById: 'acc-9', received: '2020-01-01' } };
    expect(stampFacilities(first, forged, { accountId: 'acc-2', name: 'Sam' }).facilities).toEqual(first.facilities);
  });
  it('an untick removes the name', () => {
    const first = stampFacilities(asked, ticked, who);
    const off: Loan = { ...first, facilities: { ...first.facilities!, received: undefined, checkedBy: undefined } };
    const out = stampFacilities(first, off, who).facilities!;
    expect(out.checkedBy).toBeUndefined();
    expect(out.checkedById).toBeUndefined();
  });
  it('leaves a loan with no facilities report alone', () => {
    expect(stampFacilities(null, base, who)).toEqual(base);
  });
});

const JPEG = '/9j/' + 'A'.repeat(200);
const photo = { id: 'up-abc123', data: JPEG, width: 1600, height: 1200, rights: true };

describe('a photo of your own', () => {
  const added = addObject(base, { number: '1994/12', description: 'Jug', shape: 'jug' });
  const loan = added.ok ? added.loan : base;

  it('is checked before it is kept', () => {
    expect(checkPhoto(photo)).toBeNull();
    expect(checkPhoto({ ...photo, rights: false })).toMatch(/may use/);
    expect(checkPhoto({ ...photo, data: 'iVBORw0KGgo' })).toMatch(/JPEG/);
    expect(checkPhoto({ ...photo, data: JPEG + '<' })).toMatch(/JPEG/);
    expect(checkPhoto({ ...photo, data: '/9j/' + 'A'.repeat(PHOTO_MAX_CHARS) })).toMatch(/too large/);
    expect(checkPhoto({ ...photo, id: '../loan' })).not.toBeNull();
    expect(checkPhoto({ ...photo, width: 0 })).not.toBeNull();
    expect(checkPhoto({ ...photo, height: Number.NaN })).not.toBeNull();
  });
  it('takes the place of the drawing, with its own size', () => {
    const r = setPhoto(loan, '1994/12', 'departure', photo);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.loan.objects[0].pictures.find((x) => x.role === 'departure')!;
    expect(p).toMatchObject({ id: 'up-abc123', stored: true, width: 1600, height: 1200, rightsAllow: true });
    expect(p.drawing).toBeUndefined();
    expect(r.replaced).toBeUndefined();
    expect(storedPictureIds(r.loan)).toEqual(['up-abc123']);
    const again = setPhoto(r.loan, '1994/12', 'departure', { ...photo, id: 'up-def456' });
    expect(again.ok && again.replaced).toBe('up-abc123');
  });
  it('is refused for a picture that already has marks, and for an unknown object', () => {
    const sample = buildSample().loan;
    const marked = sample.objects.find((o) => o.marks.length > 0)!;
    const r = setPhoto(sample, marked.number, 'departure', photo);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problem).toMatch(/marks/);
    expect(setPhoto(loan, 'nope', 'departure', photo).ok).toBe(false);
  });
  it('a large photo is scaled down to fit, a small one is left', () => {
    expect(fitSize(6000, 4000, 1600)).toEqual({ width: 1600, height: 1067 });
    expect(fitSize(3000, 6000, 1600)).toEqual({ width: 800, height: 1600 });
    expect(fitSize(640, 480, 1600)).toEqual({ width: 640, height: 480 });
  });
});
