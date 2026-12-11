import { describe, it, expect } from 'vitest';
import { addAssets, addPerson, buildSample, computeRoll, emptyRecord, gate, linkAccount, mergeWork, setLicence, workFromIssues } from '../src/index';

const span = { from: '2026-01-01', to: '2026-12-31' };
const rec = emptyRecord('My game');

describe('your own game: assets', () => {
  it('adds the files of a list once, with a kind from the file name and no origin', () => {
    const r = addAssets(rec, [{ file: 'art/hero.png' }, { file: 'sfx/jump.wav' }, { file: 'text/lines.json' }, { file: 'src/jump.cs' }, { file: 'art/hero.png' }]);
    expect(r.added).toBe(4);
    expect(r.skipped).toBe(1);
    expect(r.record.assets.map((a) => [a.name, a.kind, a.origin, a.ships])).toEqual([
      ['Hero', 'art', undefined, 'ships'], ['Jump', 'sound', undefined, 'ships'], ['Lines', 'narrative', undefined, 'ships'], ['Jump', 'code', undefined, 'ships'],
    ]);
    expect(new Set(r.record.assets.map((a) => a.id)).size).toBe(4);
  });
  it('keeps the origin a picture mark suggested', () => {
    expect(addAssets(rec, [{ file: 'a.png', origin: 'made-ai' }]).record.assets[0].origin).toBe('made-ai');
  });
  it('a bought asset gets its licence line', () => {
    const r = addAssets(rec, [{ file: 'a.png', origin: 'bought' }]).record;
    const next = setLicence(r, r.assets[0].id, { text: 'Pack licence', creditLine: 'Art by North Studio' });
    expect(next.assets[0].licence).toEqual({ text: 'Pack licence', creditLine: 'Art by North Studio', requiresCredit: true });
    expect(setLicence(r, r.assets[0].id, { text: ' ', creditLine: '' }).assets[0].licence).toBeUndefined();
  });
});

describe('your own game: people', () => {
  it('a person added by hand with days is missing from the credits until listed', () => {
    const r = addPerson(rec, { name: ' Sam Reed ', role: 'Animator', days: 40 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(computeRoll(r.record, span).missing).toEqual([{ id: r.record.people[0].id, name: 'Sam Reed', left: false, days: 40 }]);
    expect(addPerson(r.record, { name: 'sam reed', role: 'x', days: 1 }).ok).toBe(false);
    expect(addPerson(rec, { name: '', role: 'x', days: 1 }).ok).toBe(false);
    expect(addPerson(rec, { name: 'A', role: 'x', days: -1 }).ok).toBe(false);
  });
  it('links an account to one person only', () => {
    const a = addPerson(rec, { name: 'A B', role: 'Animator', days: 1 });
    const two = a.ok ? addPerson(a.record, { name: 'C D', role: 'Animator', days: 1 }) : a;
    if (!two.ok) throw new Error('no record');
    const first = linkAccount(two.record, two.record.people[0].id, ' 712020:abc-123 ');
    expect(first.ok && first.record.people[0].accountId).toBe('712020:abc-123');
    if (!first.ok) return;
    expect(linkAccount(first.record, first.record.people[1].id, '712020:abc-123').ok).toBe(false);
    expect(linkAccount(first.record, first.record.people[1].id, 'has spaces').ok).toBe(false);
  });
});

const issues = [
  { fields: { assignee: { accountId: 'u1', displayName: 'Ana Ito' }, resolutiondate: '2026-03-04T10:00:00.000+0000',
    comment: { comments: [{ author: { accountId: 'u2', displayName: 'Bo Lind' }, created: '2026-03-02T09:00:00.000+0000' }, { author: { accountId: 'u1', displayName: 'Ana Ito' }, created: '2026-03-04T12:00:00.000+0000' }] },
    worklog: { worklogs: [{ author: { accountId: 'u2', displayName: 'Bo Lind' }, started: '2026-03-03T09:00:00.000+0000' }] } } },
  { fields: { assignee: { accountId: 'u3', displayName: 'Cy Park' }, resolutiondate: null, comment: { comments: [] }, worklog: { worklogs: [] } } },
  { fields: { assignee: { accountId: 'app', displayName: 'Bot', accountType: 'app' }, resolutiondate: '2026-03-05T10:00:00.000+0000' } },
];

describe('your own game: the roll from the work items', () => {
  it('counts the days with a finished item, a comment or logged time, each day once', () => {
    expect(workFromIssues(issues)).toEqual([
      { accountId: 'u1', name: 'Ana Ito', dates: ['2026-03-04'] },
      { accountId: 'u2', name: 'Bo Lind', dates: ['2026-03-02', '2026-03-03'] },
    ]);
  });
  it('adds new people linked to their account, and reading twice changes nothing', () => {
    const r = mergeWork(rec, workFromIssues(issues));
    expect(r.added).toBe(2);
    expect(r.record.people.map((p) => [p.name, p.accountId, p.listed])).toEqual([['Ana Ito', 'u1', false], ['Bo Lind', 'u2', false]]);
    expect(computeRoll(r.record, span).missing.map((m) => m.days)).toEqual([1, 2]);
    const again = mergeWork(r.record, workFromIssues(issues));
    expect(again.added).toBe(0);
    expect(again.record.work).toEqual(r.record.work);
  });
  it('gives work to a person already on the record by name', () => {
    const a = addPerson(rec, { name: 'Ana Ito', role: 'Animator', days: undefined });
    if (!a.ok) throw new Error('no record');
    const r = mergeWork(a.record, workFromIssues(issues));
    expect(r.added).toBe(1);
    expect(r.record.people[0]).toMatchObject({ name: 'Ana Ito', accountId: 'u1', role: 'Animator' });
  });
  it('an own record can reach green', () => {
    let r = addAssets(rec, [{ file: 'a.png', origin: 'handmade' }]).record;
    r = mergeWork(r, workFromIssues(issues)).record;
    r = { ...r, people: r.people.map((p) => ({ ...p, listed: true })), reviewStartedOn: '2026-03-10' };
    expect(gate(r, undefined, '2026-04-01', span).state).toBe('green');
  });
  it('leaves the sample as it is', () => {
    expect(buildSample().record.people.length).toBe(64);
  });
});
