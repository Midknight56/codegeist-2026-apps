// Trust and text: no self given titles, marks read from a dropped picture, credit lines, one path form, statements
// worded to get past the check, builds sent by a pipeline, and text for a store form.
import { describe, it, expect } from 'vitest';
import {
  addAssets, applyMarks, applyMyCredit, buildSample, canActOnProposal, checkStatementText, computeRoll, licensedLines,
  logAssetOrigin, normalizePath, saveStatement, setOrigin, steamText, submitBuild, awardStatement, storeStatement,
  type ActionStore, type GameRecord, type Proposal,
} from '../src';

const span = { from: '2000-01-01', to: '2100-12-31' };
const s = buildSample();
function mem(start: GameRecord) {
  let record = start;
  const refused: { kind: string; text: string; answer: string }[] = [];
  const store: ActionStore = { record: async () => record, saveRecord: async (r) => { record = r; }, proposals: async () => [], saveProposals: async () => {}, statements: async () => ({}), saveStatements: async () => {}, saveRefusal: async (kind, r) => { refused.push({ kind, ...r }); } };
  return { store, record: () => record, refused };
}
const linked = (): GameRecord => ({ ...s.record, people: s.record.people.map((p, i) => (i === 0 ? { ...p, accountId: 'a1', role: 'Designer', roles: ['Designer', 'Writer'], leadFraction: 0.2 } : p)), roleList: ['Designer', 'Writer', 'Lead Designer'] });

describe('a person cannot give themselves a title', () => {
  it('a role they do not hold is asked of the owner', () => {
    const r = applyMyCredit(linked(), 'a1', { wantedRole: 'Lead Designer' }, '2026-12-08');
    expect(r.ok && r.ask).toBe('Lead Designer');
    expect(r.ok && r.record.people[0].wantedRole).toBeUndefined();
    const own = applyMyCredit(linked(), 'a1', { wantedRole: 'Writer' }, '2026-12-08');
    expect(own.ok && own.record.people[0].wantedRole).toBe('Writer');
    const p: Proposal = { id: 'x', kind: 'role', targetId: s.record.people[0].id, targetName: 'n', value: 'Lead Designer', by: 'a1', at: 'now', askedBy: 'self' };
    expect(canActOnProposal(p, { owner: false, linkedPersonId: s.record.people[0].id })).toBe(false);
    expect(canActOnProposal(p, { owner: true, linkedPersonId: null })).toBe(true);
  });
  it('the lead rule holds for a wanted title too', () => {
    const rec = linked();
    rec.people[0] = { ...rec.people[0], wantedRole: 'Lead Designer', listed: true };
    expect(computeRoll(rec, span).entries.find((e) => e.id === rec.people[0].id)?.role).toBe('Designer');
  });
});

describe('a mark read from a dropped picture', () => {
  it('sets the origin of the asset already there, found by its file name', () => {
    const a = s.record.assets.find((x) => x.origin === 'handmade' && x.file?.includes('/'))!;
    const name = a.file!.split('/').pop()!;
    const r = applyMarks(s.record, [{ name, origin: 'made-ai' }, { name: 'brand_new.png', origin: 'edited-ai' }]);
    expect(r).toMatchObject({ added: 1, updated: 1, kept: 0 });
    expect(r.record.assets.find((x) => x.id === a.id)?.origin).toBe('made-ai');
    expect(r.record.assets).toHaveLength(s.record.assets.length + 1);
    expect(applyMarks(s.record, [{ name }])).toMatchObject({ added: 0, updated: 0, kept: 1 });
  });
});

describe('a credit line goes with the bought origin', () => {
  it('is gone when the asset is no longer bought', () => {
    const a = s.record.assets.find((x) => x.origin === 'bought' && x.licence?.creditLine)!;
    const only: GameRecord = { ...s.record, assets: [a] };
    expect(licensedLines(only)).toEqual([a.licence!.creditLine]);
    expect(licensedLines(setOrigin(only, a.id, 'handmade'))).toEqual([]);
  });
});

describe('one way to write a path', () => {
  it('for tools, pasted lists and builds', async () => {
    expect(normalizePath('.\\art\\hero.png')).toBe('art/hero.png');
    const m = mem(s.record);
    await logAssetOrigin(m.store, { asset: '.\\art\\hero_new.png', origin: 'made-ai', tool: 't' }, '2026-12-08');
    expect(m.record().assets.some((a) => a.file === 'art/hero_new.png')).toBe(true);
    expect(addAssets(s.record, [{ file: './x\\y.png' }]).record.assets.at(-1)?.file).toBe('x/y.png');
  });
});

describe('statements a model might word to get past', () => {
  const rec = s.record;
  const ok = (t: string) => checkStatementText('store', t, rec, '0.41').ok;
  it('swapped counts in brackets or after a dash', () => {
    expect(ok('AI content: art (1), sound (7).')).toBe(false);
    expect(ok('AI content: art - 1, sound - 7.')).toBe(false);
  });
  it('a claim of hand work with no number', () => {
    expect(ok('All art and sound are purely handmade.')).toBe(false);
  });
  it('an award text that leaves out what was removed', () => {
    const r = submittedNext();
    const full = awardStatement(r, '0.42').text;
    expect(checkStatementText('award', full, r, '0.42').ok).toBe(true);
    expect(checkStatementText('award', full.replace(/[^.]*removed in build 0\.42\./, ''), r, '0.42').ok).toBe(false);
  });
  function submittedNext(): GameRecord {
    const files = new Set(s.builds[1].files);
    return { ...rec, builds: s.builds, assets: rec.assets.map((a) => (a.file && s.builds[0].files.includes(a.file) && !files.has(a.file) ? { ...a, removedInBuild: '0.42' } : a)) };
  }
  it('is kept with the answer when refused', async () => {
    const m = mem(rec);
    const out = await saveStatement(m.store, { kind: 'store', text: 'No generative AI was used.' });
    expect(out).toMatch(/^Not saved\./);
    expect(m.refused).toEqual([{ kind: 'store', text: 'No generative AI was used.', answer: out }]);
  });
});

describe('a build sent by a pipeline', () => {
  it('goes into the record and answers with the gate', async () => {
    const m = mem(s.record);
    const r = await submitBuild(m.store, { build: '0.43', files: [...s.builds[1].files, 'ui/temp.png'] }, '2026-12-08');
    expect(r).toMatchObject({ ok: true, build: '0.43', state: 'red' });
    expect(r.ok && r.reasons.join(' ')).toMatch(/not in the record/);
    expect(m.record().builds.some((b) => b.name === '0.43')).toBe(true);
  });
  it('refuses a list that is not a list of this game, or too long', async () => {
    const m = mem(s.record);
    expect(await submitBuild(m.store, { build: '1', files: ['nothing/known.txt'] }, '2026-12-08')).toMatchObject({ ok: false });
    expect(await submitBuild(m.store, { build: '', files: s.builds[1].files }, '2026-12-08')).toMatchObject({ ok: false });
    expect(await submitBuild(m.store, { build: '1', files: Array.from({ length: 30_001 }, (_, i) => `f${i}`) }, '2026-12-08')).toMatchObject({ ok: false });
  });
});

describe('text for a store form', () => {
  it('says what was made before release and what is made while the game runs', () => {
    const t = steamText(s.record, '0.41');
    expect(t).toContain('Pre-generated AI content:');
    expect(t).toContain('Live-generated AI content: none.');
    expect(storeStatement(s.record, { build: '0.41' }).text).toMatch(/AI content that ships/);
  });
});
