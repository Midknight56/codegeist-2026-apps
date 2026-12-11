// Blind round 2: ids, page people with accounts, a clean sample removal, people and roles, big records, outside tools.
import { describe, it, expect } from 'vitest';
import {
  addPagePeople, buildSample, editPerson, emptyRecord, joinBuilds, logAssetOrigin, removeAsset, removePerson, removeSampleRecords,
  sampleLedger, setOrigin, splitBuilds, toPieces, PIECE_BYTES, type ActionStore, type GameRecord,
} from '../src/index';

const bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;
const memory = (start: GameRecord) => {
  let rec = start;
  const store: ActionStore = { record: async () => rec, saveRecord: async (r) => { rec = r; }, proposals: async () => [], saveProposals: async () => {}, statements: async () => ({}), saveStatements: async () => {} };
  return { store, get: () => rec };
};

describe('an outside tool never reuses the id of an asset that stands', () => {
  it('after one was removed', async () => {
    const m = memory(removeAsset(buildSample().record, 'A001'));
    await logAssetOrigin(m.store, { asset: 'art/new_one.png', origin: 'handmade', tool: 'paint' }, '2026-12-07');
    const ids = m.get().assets.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('people found in pages keep their account', () => {
  it('stores it, and adds nobody twice', () => {
    const r = emptyRecord('g');
    const once = addPagePeople(r, [{ name: 'Kai North', accountId: 'u-1' }, 'Ana Bell']);
    expect(once.people.map((p) => p.accountId)).toEqual(['u-1', undefined]);
    expect(addPagePeople(once, [{ name: 'K. North', accountId: 'u-1' }]).people.length).toBe(2);
  });
});

describe('removing the sample takes its dates with it', () => {
  const sample = buildSample().record;
  const mine: GameRecord = { ...sample, assets: [...sample.assets, { id: 'Z1', name: 'Mine', kind: 'art', ships: 'ships' }] };
  it('clears the sample span, launch, review and check dates', () => {
    const r = removeSampleRecords(mine, sampleLedger(sample)).record;
    expect([r.span, r.launchDate, r.reviewStartedOn, r.auditedOn]).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('keeps a date the person set', () => {
    expect(removeSampleRecords({ ...mine, launchDate: '2028-01-01' }, sampleLedger(sample)).record.launchDate).toBe('2028-01-01');
  });
});

describe('a person can be taken off the record, and can hold more than one role', () => {
  const r = buildSample().record;
  const id = r.people[0].id;
  it('removes the person and their work', () => {
    const out = removePerson(r, id);
    expect(out.people.some((p) => p.id === id)).toBe(false);
    expect(out.work.some((w) => w.personId === id)).toBe(false);
  });
  it('keeps the other roles beside the first', () => {
    const e = editPerson(r, id, { role: 'Artist', moreRoles: ['Writer', 'Artist', ' '] });
    expect(e.ok && e.record.people[0].roles).toEqual(['Artist', 'Writer']);
    const one = editPerson(r, id, { role: 'Artist', moreRoles: [] });
    expect(one.ok && one.record.people[0].roles).toBeUndefined();
  });
});

describe('a placeholder stays one until a person unticks it', () => {
  it('keeps the mark when its source is chosen', () => {
    const r: GameRecord = { ...emptyRecord('g'), assets: [{ id: 'A1', name: 'a', kind: 'art', origin: 'placeholder', ships: 'ships' }] };
    const out = setOrigin(r, 'A1', 'made-ai').assets[0];
    expect([out.origin, out.placeholder]).toEqual(['made-ai', true]);
  });
});

describe('a big record is stored in pieces', () => {
  it('splits a long list so each piece fits one stored value, and loses nothing', () => {
    const assets = Array.from({ length: 6000 }, (_, i) => ({ id: `A${i}`, name: `Asset ${i}`, file: `art/some/long/folder/asset_${i}.png`, kind: 'art', ships: 'ships' }));
    const pieces = toPieces(assets);
    expect(pieces.length).toBeGreaterThan(1);
    expect(Math.max(...pieces.map(bytes))).toBeLessThanOrEqual(PIECE_BYTES);
    expect(pieces.flat()).toEqual(assets);
  });
  it('splits one huge build list and puts it back as one build', () => {
    const builds = [{ name: '1', files: ['a.png'] }, { name: '2', files: Array.from({ length: 12000 }, (_, i) => `art/some/long/folder/asset_${i}.png`) }];
    const pieces = toPieces(splitBuilds(builds));
    expect(Math.max(...pieces.map(bytes))).toBeLessThanOrEqual(PIECE_BYTES);
    expect(joinBuilds(pieces.flat())).toEqual(builds);
  });
});
