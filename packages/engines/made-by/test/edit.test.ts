// Blind round 1: a real project must be editable, not only the sample.
import { describe, it, expect } from 'vitest';
import {
  addAssets, addPagePeople, computeRoll, defaultRules, editPerson, emptyRecord, gate, isPlaceholder, removeAsset, saveOver,
  setAssetKind, setGameName, setOrigin, setPlaceholder, setRoleList, type GameRecord,
} from '../src/index';

const span = { from: '2000-01-01', to: '2100-12-31' };
const one = (): GameRecord => addAssets(emptyRecord('g'), [{ file: 'art/hero.png' }]).record;
const asset = (r: GameRecord) => r.assets[0];

describe('a placeholder can always be cleared', () => {
  it('stays when its source is named, and goes when a person unticks it', () => {
    let r = setOrigin(one(), 'A001', 'placeholder');
    expect(isPlaceholder(asset(r))).toBe(true);
    r = setOrigin(r, 'A001', 'handmade');
    expect(isPlaceholder(asset(r))).toBe(true);
    expect(isPlaceholder(asset(setPlaceholder(r, 'A001', false)))).toBe(false);
    expect(asset(r).history).toEqual(['placeholder']);
  });
  it('is a switch of its own, so an AI picture can be marked and unmarked', () => {
    let r = setPlaceholder(setOrigin(one(), 'A001', 'made-ai'), 'A001', true);
    expect(isPlaceholder(asset(r))).toBe(true);
    r = setPlaceholder(r, 'A001', false);
    expect(isPlaceholder(asset(r))).toBe(false);
    expect(asset(r).origin).toBe('made-ai');
  });
  it('an asset can change its kind, or leave the record', () => {
    expect(asset(setAssetKind(one(), 'A001', 'sound')).kind).toBe('sound');
    expect(removeAsset(one(), 'A001').assets).toEqual([]);
  });
});

describe('the game, the people and the roles can be edited', () => {
  const withPerson = (): GameRecord => ({ ...emptyRecord('g'), people: [{ id: 'P1', name: 'Ana Ito', role: 'Team member', discipline: 'Other', group: 'creative-technical', listed: true }] });
  it('names the game, and keeps the old name when given nothing', () => {
    expect(setGameName(emptyRecord('My game'), ' Lanternfall ').game).toBe('Lanternfall');
    expect(setGameName(emptyRecord('My game'), '  ').game).toBe('My game');
  });
  it('sets days by hand, discipline, group, leaving and lead share, and clears them again', () => {
    let r = editPerson(withPerson(), 'P1', { days: 42, discipline: 'Art', group: 'outside', left: 'left', leadFraction: 0.4, role: 'Artist', specialThanks: true });
    expect(r.ok && r.record.people[0]).toMatchObject({ daysByHand: 42, discipline: 'Art', group: 'outside', left: 'left', leadFraction: 0.4, role: 'Artist', specialThanks: true });
    r = editPerson((r as { record: GameRecord }).record, 'P1', { days: null, left: null, leadFraction: null, specialThanks: false });
    const p = (r as { record: GameRecord }).record.people[0];
    expect(p.daysByHand).toBeUndefined();
    expect(p.left).toBeUndefined();
    expect(p.leadFraction).toBeUndefined();
  });
  it('refuses days that are not a whole number and a share outside 0 to 1', () => {
    expect(editPerson(withPerson(), 'P1', { days: -1 }).ok).toBe(false);
    expect(editPerson(withPerson(), 'P1', { leadFraction: 2 }).ok).toBe(false);
  });
  it('takes the studio role list, one per line, with no repeats', () => {
    expect(setRoleList(emptyRecord('g'), 'Artist\n\n Writer \nArtist').roleList).toEqual(['Artist', 'Writer']);
  });
  it('adds people found on pages to the credits, once, without a false warning', () => {
    const r = addPagePeople(withPerson(), ['Kai North', 'ana ito', 'Kai North']);
    expect(r.people.map((p) => p.name)).toEqual(['Ana Ito', 'Kai North']);
    expect(computeRoll(r, span).namesWithoutWork.map((n) => n.name)).not.toContain('Kai North');
  });
});

describe('the roll check before launch is live', () => {
  const r = (): GameRecord => ({ ...emptyRecord('g'), rules: { ...defaultRules(), review: { on: false, days: 14 } }, launchDate: '2027-03-01' });
  const codes = (rec: GameRecord, today: string) => gate(rec, undefined, today, span).reasons.map((x) => x.code);
  it('warns from three months before launch until the check is marked done', () => {
    expect(codes(r(), '2026-11-30')).not.toContain('audit');
    expect(codes(r(), '2026-12-01')).toContain('audit');
    expect(codes({ ...r(), auditedOn: '2026-12-02' }, '2026-12-07')).not.toContain('audit');
  });
});

describe('two people never wipe each other', () => {
  it('saves over the copy it was made from, and refuses an older one', () => {
    const stored = { ...emptyRecord('g'), rev: 3 };
    const ok = saveOver(stored, { ...stored, game: 'new' }, 3);
    expect(ok.ok && ok.record.rev).toBe(4);
    expect(saveOver(stored, { ...stored, game: 'stale' }, 2).ok).toBe(false);
    expect(saveOver(null, emptyRecord('g'), undefined).ok).toBe(true);
  });
});
