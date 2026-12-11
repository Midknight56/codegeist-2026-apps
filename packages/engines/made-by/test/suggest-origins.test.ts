// A pasted file list: the files the record does not know, grouped by folder, with a suggested origin only where the
// record's own files in that folder agree. Nothing is written. The agent proposes per file after a person says so.
import { describe, expect, it } from 'vitest';
import { buildSample, proposeOrigin, emptyRecord, suggestOrigins, type ActionStore, type GameRecord } from '../src/index';
import { asset } from './helpers';

const store = (rec: GameRecord | null): ActionStore => ({
  async record() { return rec; }, async saveRecord() { throw new Error('writes nothing'); }, async proposals() { return []; }, async saveProposals() { throw new Error('writes nothing'); },
  async statements() { return {}; }, async saveStatements() { throw new Error('writes nothing'); },
});
const mk = (id: string, file: string, origin: any) => asset({ id, file, origin });
const many = (dir: string, n: number, origin: any) => Array.from({ length: n }, (_, i) => mk(`${dir}-${origin}-${i}`, `${dir}/${origin}${i}.png`, origin));
const rec = (): GameRecord => ({ ...emptyRecord('G'), assets: [...many('art/ui', 9, 'handmade'), mk('x1', 'art/ui/b.png', 'bought'), ...many('art/world', 4, 'made-ai'), ...many('audio/sfx', 2, 'bought')] });
const list = (...files: string[]) => files.join('\n');
const out = async (r: GameRecord | null, files: string) => JSON.parse(await suggestOrigins(store(r), { files }));

describe('suggestions for the files of a pasted list that the record does not know', () => {
  it('says there is no record when there is none', async () => {
    expect(await suggestOrigins(store(null), { files: 'a.png' })).toMatch(/There is no record yet/);
  });
  it('leaves out the files the record already holds, however they are written', async () => {
    const r = await out(rec(), list('art/ui/handmade0.png', 'Art\\UI\\HANDMADE1.PNG', 'art/ui/new1.png'));
    expect(r.unrecorded).toBe(1);
  });
  it('suggests the origin when 8 in 10 of the recorded files of that folder have it, and says on what it rests', async () => {
    const r = await out(rec(), list('art/ui/n1.png', 'art/ui/n2.png'));
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]).toMatchObject({ pattern: 'art/ui/*', files: 2, suggestion: 'handmade', neighbours: { handmade: 9, bought: 1 } });
    expect(r.groups[0].why).toBe('9 of the 10 files of this folder that the record holds are Handmade.');
  });
  it('suggests nothing where the folder is mixed, has too few files, or is new', async () => {
    const mixed: GameRecord = { ...rec(), assets: [...rec().assets, ...many('art/mix', 3, 'handmade'), ...many('art/mix', 3, 'made-ai')] };
    const r = await out(mixed, list('art/mix/x.png', 'audio/sfx/x.wav', 'music/theme.ogg'));
    for (const g of r.groups) expect(g.suggestion).toBeNull();
    expect(r.groups.find((g: any) => g.pattern === 'music/*').why).toBe('No file of this folder is in the record.');
  });
  it('never suggests from a file name, and never suggests that nothing was made with AI', async () => {
    const r = await out(rec(), list('art/ui/ai_generated_sky.png'));
    expect(r.groups[0].suggestion).toBe('handmade');
    expect(r.note).toMatch(/A person confirms/);
    expect(JSON.stringify(r)).not.toMatch(/no generative AI/i);
  });
  it('groups by the first two folders, counts the rest, and keeps the answer short for a long list', async () => {
    const files = Array.from({ length: 300 }, (_, i) => `d${i % 40}/s${i % 3}/f${i}.png`);
    const r = await out(rec(), list(...files));
    expect(r.unrecorded).toBe(300);
    expect(r.groups.length).toBeLessThanOrEqual(20);
    expect(r.moreGroups).toBeGreaterThan(0);
  });
  it('writes nothing', async () => {
    await expect(suggestOrigins(store(rec()), { files: 'art/ui/n1.png' })).resolves.toBeTypeOf('string');
  });
});

describe('the reply of propose-origin uses the words of the screen (blind round 16)', () => {
  it('says "Edited with AI", not the id of the origin', async () => {
    const r = buildSample().record;
    const st = { ...store(r), async proposals() { return []; }, async saveProposals() {} };
    const out = await proposeOrigin(st, { asset: r.assets[0].name, origin: 'edited-ai' }, 'a');
    expect(out).toContain(' as Edited with AI');
    expect(out).not.toContain('edited-ai');
  });
});
