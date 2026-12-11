import { describe, it, expect } from 'vitest';
import {
  applyMyCredit, buildSample, computeRoll, erasePeople, redactForViewer, removeSampleRecords, sampleLedger,
  SAMPLE_SPAN, type GameRecord,
} from '../src/index';
import { asset, days, person, record } from './helpers';

const TODAY = '2026-12-10';

function game(): GameRecord {
  return record({
    people: [
      person({ id: 'a', name: 'Ann Owner', accountId: 'acc-a', wantedName: 'Ann O.', left: 'left' }),
      person({ id: 'b', name: 'Bo Private', accountId: 'acc-b', optOut: { on: '2026-11-01', recordedBy: 'Producer', statement: 'Email 30 Oct: please do not list me' }, listed: false }),
      person({ id: 'c', name: 'Cy Other', accountId: 'acc-c', daysByHand: 40, left: 'let-go' }),
    ],
    work: [...days('a', 40), ...days('b', 40), ...days('c', 40)],
    roleList: ['Artist', 'Animator'],
  });
}

describe('one person never learns another person\'s entry', () => {
  it('a viewer who is not the owner does not get opt out statements, departure status or hand set days of others', () => {
    const r = redactForViewer(game(), 'acc-c', false);
    const json = JSON.stringify(r);
    expect(json).not.toContain('please do not list me');
    expect(json).not.toContain('Bo Private');
    const a = r.people.find((p) => p.id === 'a')!;
    expect(a.left).toBeUndefined();
    expect(a.optOut).toBeUndefined();
    expect(a.daysByHand).toBeUndefined();
  });
  it('a person who opted out is not in the list at all, not even as a yes or no, and their work is not either', () => {
    const r = redactForViewer(game(), 'acc-a', false);
    expect(r.people.map((p) => p.id)).toEqual(['a', 'c']);
    expect(r.work.some((w) => w.personId === 'b')).toBe(false);
  });
  it('a viewer keeps their own entry whole, including their own opt out', () => {
    const r = redactForViewer(game(), 'acc-b', false);
    const b = r.people.find((p) => p.id === 'b')!;
    expect(b.optOut?.statement).toMatch(/do not list me/);
    const c = redactForViewer(game(), 'acc-c', false).people.find((p) => p.id === 'c')!;
    expect(c.daysByHand).toBe(40);
    expect(c.left).toBe('let-go');
  });
  it('the owner sees everything', () => {
    expect(redactForViewer(game(), 'acc-a', true)).toEqual(game());
  });
  it('account ids of others are not sent either', () => {
    const r = redactForViewer(game(), 'acc-c', false);
    expect(r.people.find((p) => p.id === 'a')!.accountId).toBeUndefined();
  });
});

describe('a person edits only their own credit', () => {
  it('sets the name and role they want, on the entry linked to their own account', () => {
    const r = applyMyCredit(game(), 'acc-c', { wantedName: 'Cy O.', wantedRole: 'Animator' }, TODAY);
    expect(r.ok && r.record.people.find((p) => p.id === 'c')).toMatchObject({ wantedName: 'Cy O.' });
    // a role the record does not already give the person is asked of the owner
    expect(r.ok && r.ask).toBe('Animator');
    expect(r.ok && r.record.people.find((p) => p.id === 'a')!.wantedName).toBe('Ann O.');
  });
  it('refuses a caller who is linked to no entry, and does not say whose entries exist', () => {
    const r = applyMyCredit(game(), 'acc-z', { wantedName: 'X' }, TODAY);
    expect(r).toEqual({ ok: false, reason: 'Your account is not linked to a person on this record. Ask the owner.' });
  });
  it('refuses a role that is not in the studio list', () => {
    const r = applyMyCredit(game(), 'acc-c', { wantedRole: 'Wizard' }, TODAY);
    expect(r.ok).toBe(false);
  });
  it('records an opt out only with the person\'s own written statement', () => {
    expect(applyMyCredit(game(), 'acc-c', { optOutStatement: '  ' }, TODAY).ok).toBe(false);
    const r = applyMyCredit(game(), 'acc-c', { optOutStatement: 'I do not want to be listed. Written 10 Dec.' }, TODAY);
    expect(r.ok && r.record.people.find((p) => p.id === 'c')!.optOut).toEqual({ on: TODAY, recordedBy: 'Cy Other', statement: 'I do not want to be listed. Written 10 Dec.' });
  });
  it('a person can take their opt out back', () => {
    const r = applyMyCredit(game(), 'acc-b', { removeOptOut: true }, TODAY);
    expect(r.ok && r.record.people.find((p) => p.id === 'b')!.optOut).toBeUndefined();
  });
});

describe('erase the data of a closed account', () => {
  it('removes the credit name, role, opt out and account link, and keeps the work counts', () => {
    const r = erasePeople(game(), ['acc-b', 'acc-a']);
    const a = r.people.find((p) => p.id === 'a')!;
    const b = r.people.find((p) => p.id === 'b')!;
    for (const p of [a, b]) {
      expect(p).toMatchObject({ name: 'Former member', erased: true });
      expect(p.accountId).toBeUndefined();
      expect(p.wantedName).toBeUndefined();
      expect(p.wantedRole).toBeUndefined();
      expect(p.optOut).toBeUndefined();
    }
    expect(r.people.find((p) => p.id === 'c')!.name).toBe('Cy Other');
    expect(computeRoll(r, SAMPLE_SPAN).counts.worked).toBe(3);
  });
  it('does nothing for an account that is not on the record', () => {
    expect(erasePeople(game(), ['acc-zzz'])).toEqual(game());
  });
});

describe('"Remove the sample" removes only what the sample made', () => {
  it('lists the ids of what the sample made', () => {
    const s = buildSample().record;
    const l = sampleLedger(s);
    expect(l.assets).toHaveLength(214);
    expect(l.people).toHaveLength(64);
    expect(l.builds).toEqual(['0.41']);
  });
  it('keeps an asset and a person added by someone\'s own use', () => {
    const s = buildSample().record;
    const ledger = sampleLedger(s);
    const own = { ...s, assets: [...s.assets, asset({ id: 'MINE-1', name: 'My art', file: 'my/art.png', loggedBy: 'art tool' })], people: [...s.people, person({ id: 'MINE-P', name: 'My Person' })] };
    const r = removeSampleRecords(own, ledger);
    expect(r.removed).toEqual({ assets: 214, people: 64 });
    expect(r.record.assets.map((a) => a.id)).toEqual(['MINE-1']);
    expect(r.record.people.map((p) => p.id)).toEqual(['MINE-P']);
    expect(r.empty).toBe(false);
  });
  it('removes the work of the sample people only', () => {
    const s = buildSample().record;
    const ledger = sampleLedger(s);
    const own = { ...s, people: [...s.people, person({ id: 'MINE-P' })], work: [...s.work, ...days('MINE-P', 3)] };
    const r = removeSampleRecords(own, ledger);
    expect(r.record.work.every((w) => w.personId === 'MINE-P')).toBe(true);
    expect(r.record.work).toHaveLength(3);
  });
  it('is empty when nothing of the person\'s own remains, and then the record can go', () => {
    const s = buildSample().record;
    const r = removeSampleRecords(s, sampleLedger(s));
    expect(r.empty).toBe(true);
    expect(r.record.assets).toEqual([]);
  });
  it('keeps a build the sample did not make', () => {
    const s = buildSample().record;
    const own = { ...s, builds: [...s.builds, { name: '9.9', files: ['a.png'] }] };
    expect(removeSampleRecords(own, sampleLedger(s)).record.builds.map((b) => b.name)).toEqual(['9.9']);
  });
});
