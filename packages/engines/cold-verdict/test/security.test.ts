import { describe, it, expect } from 'vitest';
import { buildSample, decideHoldAs, removeSampleData, sampleLedger, type CvTicket, type Hold } from '../src/index';

describe('a hold is decided by a person the server knows, never by a name the screen sends', () => {
  const hold: Hold = { id: 'H1', ticket: 'NWD-103', lot: 'L-2291', status: 'waiting' };
  it('an admin or a named person decides, and the name on the record comes from the account', () => {
    for (const role of ['admin', 'delegate'] as const) {
      const r = decideHoldAs(hold, { role, name: 'Quality lead' }, { decision: 'release', reason: 'Maker confirmed in writing.', on: '2026-12-10' });
      expect(r).toMatchObject({ ok: true, hold: { status: 'released', decidedBy: 'Quality lead', reason: 'Maker confirmed in writing.' } });
    }
  });
  it('a caller with no role is refused', () => {
    expect(decideHoldAs(hold, { role: 'none', name: 'Someone' }, { decision: 'release', reason: 'x', on: '2026-12-10' })).toEqual({ ok: false, reason: 'Only an admin or a person an admin named can decide a hold.' });
    expect(decideHoldAs(hold, { role: 'admin', name: ' ' }, { decision: 'reject', reason: 'x', on: '2026-12-10' }).ok).toBe(false);
  });
  it('still needs a reason, and does not decide twice', () => {
    const c = { role: 'admin' as const, name: 'Quality lead' };
    expect(decideHoldAs(hold, c, { decision: 'reject', reason: ' ', on: '2026-12-10' }).ok).toBe(false);
    const first = decideHoldAs(hold, c, { decision: 'reject', reason: 'Not safe.', on: '2026-12-10' });
    if (!first.ok) throw new Error('first');
    expect(decideHoldAs(first.hold, c, { decision: 'release', reason: 'Changed mind.', on: '2026-12-10' }).ok).toBe(false);
  });
});

describe('"Remove the sample" removes only what the sample made', () => {
  const s = buildSample();
  const data = () => ({
    tickets: s.tickets.map((t): CvTicket => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id })),
    profile: s.profile,
  });
  it('lists the tickets and the profile the sample made', () => {
    expect(sampleLedger(data())).toEqual({ tickets: ['NWD-101', 'NWD-102', 'NWD-103'], profileSource: s.profile.source });
  });
  it('keeps a ticket someone made, and removes the three of the sample', () => {
    const d = data();
    const own = { ...d, tickets: [...d.tickets, { id: 'MINE-1', summary: 'My record', lot: 'L-9', fileName: 'mine.csv', fingerprint: 'f' }] };
    const r = removeSampleData(own, sampleLedger(d));
    expect(r.removed).toEqual({ tickets: 3, profile: true });
    expect(r.tickets.map((t) => t.id)).toEqual(['MINE-1']);
    expect(r.profile).toBeNull();
    expect(r.empty).toBe(false);
  });
  it('keeps a profile that a person changed after the sample was loaded', () => {
    const d = data();
    const edited = { ...d, profile: { ...d.profile, version: 2, source: 'My own maker letter' } };
    const r = removeSampleData(edited, sampleLedger(d));
    expect(r.profile?.source).toBe('My own maker letter');
    expect(r.removed.profile).toBe(false);
  });
  it('is empty when nothing of the person\'s own remains', () => {
    const d = data();
    expect(removeSampleData(d, sampleLedger(d)).empty).toBe(true);
  });
});
