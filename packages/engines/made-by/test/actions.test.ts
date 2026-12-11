import { describe, it, expect } from 'vitest';
import {
  acceptProposal, assetOrigin, buildSample, getGate, logAssetOrigin, proposeOrigin, proposeRole, releaseGate, saveStatement,
  whoIsMissing, SAMPLE_TODAY, type ActionStore, type GameRecord, type Proposal, type Statements,
} from '../src/index';
import { asset, record } from './helpers';

function memory(rec: GameRecord | null): ActionStore & { rec: GameRecord | null; props: Proposal[]; stm: Statements } {
  const s = {
    rec, props: [] as Proposal[], stm: {} as Statements,
    async record() { return s.rec; },
    async saveRecord(r: GameRecord) { s.rec = r; },
    async proposals() { return s.props; },
    async saveProposals(p: Proposal[]) { s.props = p; },
    async statements() { return s.stm; },
    async saveStatements(x: Statements) { s.stm = x; },
  };
  return s;
}
const sample = () => buildSample().record;

describe('with no record', () => {
  it('every action says so and changes nothing', async () => {
    const st = memory(null);
    expect(await proposeOrigin(st, { asset: 'x', origin: 'made-ai' }, 'a')).toMatch(/^Not saved\. There is no record yet/);
    expect(await saveStatement(st, { kind: 'store', text: 'x' })).toMatch(/^Not saved\. There is no record yet/);
    expect(await proposeRole(st, { person: 'x', role: 'Artist' }, 'a')).toMatch(/^Not saved\. There is no record yet/);
    expect(await getGate(st, {}, SAMPLE_TODAY)).toMatch(/There is no record yet/);
  });
});

describe('propose_origin', () => {
  it('refuses an origin it does not know', async () => {
    const st = memory(sample());
    const r = await proposeOrigin(st, { asset: 'ui/menu_bg_temp.png', origin: 'ai-ish' }, 'agent');
    expect(r).toMatch(/^Not saved\. .*not an origin the record knows/);
    expect(st.props).toEqual([]);
  });
  it('refuses an asset that is not in the record', async () => {
    const st = memory(sample());
    expect(await proposeOrigin(st, { asset: 'nope.png', origin: 'made-ai' }, 'agent')).toMatch(/No asset named "nope.png"/);
  });
  it('keeps a proposal for a person to accept, and does not change the record', async () => {
    const st = memory(sample());
    const r = await proposeOrigin(st, { asset: 'ui/menu_bg_temp.png', origin: 'handmade' }, 'agent');
    expect(r).toMatch(/^Proposed\./);
    expect(st.props).toHaveLength(1);
    expect(st.rec!.assets.find((a) => a.file === 'ui/menu_bg_temp.png')!.origin).toBe('made-ai');
  });
  it('a person accepts it: the origin changes and the old one goes to the history', () => {
    const rec = sample();
    const a = rec.assets.find((x) => x.file === 'chars/crowd_skin_01.png')!;
    const p: Proposal = { id: 'p1', kind: 'origin', targetId: a.id, targetName: a.name, value: 'handmade', by: 'agent', at: '2026-12-10' };
    const next = acceptProposal(rec, p);
    const b = next.assets.find((x) => x.id === a.id)!;
    expect(b.origin).toBe('handmade');
    expect(b.history).toEqual(['edited-ai']);
  });
});

describe('save_statement', () => {
  it('refuses "no generative AI" while the record holds AI, and says why', async () => {
    const st = memory(sample());
    const r = await saveStatement(st, { kind: 'award', text: 'No generative AI was used in this game.' });
    expect(r).toMatch(/^Not saved\. .*record holds AI content/);
    expect(st.stm.award).toBeUndefined();
  });
  it('refuses a count that differs from the record', async () => {
    const st = memory(sample());
    const r = await saveStatement(st, { kind: 'store', text: 'This game ships with 12 pieces of art made with AI and 1 sound.' });
    expect(r).toMatch(/^Not saved\. .*12/);
  });
  it('refuses a store statement that leaves out a kind that ships', async () => {
    const st = memory(sample());
    expect(await saveStatement(st, { kind: 'store', text: 'This game ships with 5 pieces of art made with AI.' })).toMatch(/leaves out sound/);
  });
  it('saves a rewrite with the right counts', async () => {
    const st = memory(sample());
    const r = await saveStatement(st, { kind: 'store', text: 'This game ships with 7 pieces of art and 1 sound made with AI.' });
    expect(r).toBe('Saved. The store statement is saved.');
    expect(st.stm.store).toMatch(/7 pieces of art/);
  });
  it('refuses an unknown kind', async () => {
    const st = memory(sample());
    expect(await saveStatement(st, { kind: 'poster', text: 'x' })).toMatch(/^Not saved\. .*kind/);
  });
  it('saves a no AI text only when the record never held AI', async () => {
    const st = memory(record({ assets: [asset({ id: 'x' })] }));
    expect(await saveStatement(st, { kind: 'award', text: 'No generative AI was used.' })).toMatch(/^Saved\./);
  });
});

describe('propose_role', () => {
  it('refuses a role that is not in the studio list', async () => {
    const st = memory(sample());
    expect(await proposeRole(st, { person: 'P05', role: 'Wizard' }, 'agent')).toMatch(/^Not saved\. .*not in the studio's role list/);
  });
  it('refuses a person who is not in the record', async () => {
    const st = memory(sample());
    expect(await proposeRole(st, { person: 'Nobody', role: 'Animator' }, 'agent')).toMatch(/No person named "Nobody"/);
  });
  it('keeps a proposal for the person to accept', async () => {
    const st = memory(sample());
    expect(await proposeRole(st, { person: 'P05', role: 'Animator' }, 'agent')).toMatch(/^Proposed\./);
    const next = acceptProposal(st.rec!, st.props[0]);
    expect(next.people.find((p) => p.id === 'P05')!.wantedRole).toBe('Animator');
  });
});

describe('the gate, as the agent and as an outside tool see it', () => {
  it('get_gate: red for build 0.41 with the two reasons', async () => {
    const st = memory(sample());
    const out = JSON.parse(await getGate(st, { build: '0.41' }, SAMPLE_TODAY));
    expect(out.state).toBe('red');
    expect(out.summary).toBe('2 placeholders are still in this build. 7 people are missing from the credits.');
    expect(out.sources[0].label).toBeTruthy();
  });
  it('release_gate: the same answer with the numbers', async () => {
    const st = memory(sample());
    const out = JSON.parse(await releaseGate(st, { build: '0.41' }, SAMPLE_TODAY));
    expect(out).toMatchObject({ state: 'red', assets: '214 assets. 12 made or edited with AI. 2 placeholders are still in build 0.41.' });
  });
  it('says when the build is not known', async () => {
    const st = memory(sample());
    expect(await getGate(st, { build: '9.9' }, SAMPLE_TODAY)).toMatch(/No build named "9.9"/);
  });
  it('who_is_missing: 7 people, 3 of them left', async () => {
    const st = memory(sample());
    const out = JSON.parse(await whoIsMissing(st, {}));
    expect(out.missing).toHaveLength(7);
    expect(out.left).toBe(3);
    expect(out.line).toBe('64 people worked on it. The credits list 57. 7 are missing. 3 of them left the studio.');
  });
});

describe('log_asset_origin and asset_origin (an outside tool fills the record)', () => {
  it('logs the origin of a new asset the moment a tool makes it', async () => {
    const st = memory(sample());
    const before = st.rec!.assets.length;
    const r = JSON.parse(await logAssetOrigin(st, { asset: 'env/new_mural.png', origin: 'made-ai', tool: 'art agent' }, SAMPLE_TODAY));
    expect(r).toMatchObject({ logged: true, created: true, origin: 'made-ai' });
    expect(st.rec!.assets).toHaveLength(before + 1);
    const a = st.rec!.assets.find((x) => x.file === 'env/new_mural.png')!;
    expect(a).toMatchObject({ origin: 'made-ai', ships: 'ships', loggedBy: 'art agent' });
  });
  it('logs the origin of an asset that exists and keeps the old one in the history', async () => {
    const st = memory(sample());
    const a = st.rec!.assets.find((x) => x.file === 'chars/crowd_skin_01.png')!;
    await logAssetOrigin(st, { asset: a.id, origin: 'handmade', tool: 'paint tool' }, SAMPLE_TODAY);
    const b = st.rec!.assets.find((x) => x.id === a.id)!;
    expect(b.origin).toBe('handmade');
    expect(b.history).toEqual(['edited-ai']);
  });
  it('refuses an origin it does not know', async () => {
    const st = memory(sample());
    expect(await logAssetOrigin(st, { asset: 'x.png', origin: 'ai', tool: 't' }, SAMPLE_TODAY)).toMatch(/^Not saved\. .*not an origin the record knows/);
  });
  it('refuses a log with no asset or no tool', async () => {
    const st = memory(sample());
    expect(await logAssetOrigin(st, { asset: '', origin: 'made-ai', tool: 't' }, SAMPLE_TODAY)).toMatch(/^Not saved\./);
    expect(await logAssetOrigin(st, { asset: 'a.png', origin: 'made-ai', tool: ' ' }, SAMPLE_TODAY)).toMatch(/^Not saved\. .*tool/);
  });
  it('asset_origin answers from the record, or says it has none', async () => {
    const st = memory(sample());
    const out = JSON.parse(await assetOrigin(st, { asset: 'ui/menu_bg_temp.png' }));
    expect(out).toMatchObject({ found: true, origin: 'made-ai', placeholder: true, ships: 'ships' });
    expect(JSON.parse(await assetOrigin(st, { asset: 'zzz.png' }))).toMatchObject({ found: false });
  });
});
