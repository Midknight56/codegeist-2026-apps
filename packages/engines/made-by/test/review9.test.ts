import { describe, it, expect } from 'vitest';
import {
  buildSample, canActOnProposal, checkStatementText, getGate, proposeRole, saveStatement, visibleProposals, whoIsMissing,
  SAMPLE_TODAY, type ActionStore, type GameRecord, type Proposal, type Statements,
} from '../src/index';
import { asset, record } from './helpers';

function memory(rec: GameRecord): ActionStore {
  let props: Proposal[] = []; let stm: Statements = {};
  return {
    record: async () => rec, saveRecord: async () => undefined, proposals: async () => props, saveProposals: async (p) => { props = p; },
    statements: async () => stm, saveStatements: async (s) => { stm = s; },
  };
}
const s = buildSample().record; // at 0.41: 7 art and 1 sound ship with AI

describe('review 9.1: the numbers of a statement belong to the kinds they sit beside', () => {
  const check = (kind: 'store' | 'itch' | 'award', text: string) => checkStatementText(kind, text, s, '0.41');
  it('refuses zeros, swapped counts and the total beside a kind', () => {
    expect(check('store', 'AI content that ships in this game: 0 art and 0 sound.').ok).toBe(false);
    expect(check('store', 'AI content that ships in this game: 1 art and 7 sound.').ok).toBe(false);
    expect(check('store', 'AI content that ships in this game: 214 art and 4 sound.').ok).toBe(false);
  });
  it('accepts the right counts in other words', () => {
    expect(check('store', 'AI content that ships in this game: 7 art and 1 sound.').ok).toBe(true);
    expect(check('store', 'This game ships with 7 pieces of art and 1 sound made with AI.').ok).toBe(true);
  });
  it('refuses "0" or "none" claims', () => {
    expect(check('store', 'None of the content that ships was made with AI.').ok).toBe(false);
    expect(check('itch', 'Not made with AI: 0 art, 0 sound.').ok).toBe(false);
  });
  it('a zero is allowed only when nothing ships with AI', () => {
    const none = record({ assets: [asset({ id: '1', kind: 'art', origin: 'handmade' })] });
    expect(checkStatementText('store', 'AI content that ships in this game: 0 art.', none, '1').ok).toBe(true);
  });
});

describe('review 9.2: a person accepts the role proposed for them', () => {
  const props: Proposal[] = [
    { id: 'p1', kind: 'role', targetId: 'P05', targetName: 'x', value: 'Animator', by: 'agent', at: 'd' },
    { id: 'p2', kind: 'role', targetId: 'P06', targetName: 'y', value: 'Animator', by: 'agent', at: 'd' },
    { id: 'p3', kind: 'origin', targetId: 'A001', targetName: 'z', value: 'handmade', by: 'agent', at: 'd' },
  ];
  it('the owner sees and acts on all of them', () => {
    expect(visibleProposals(props, { owner: true, linkedPersonId: null }).map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(canActOnProposal(props[2], { owner: true, linkedPersonId: null })).toBe(true);
  });
  it('a person sees and acts on only the role proposed for them', () => {
    const v = { owner: false, linkedPersonId: 'P05' };
    expect(visibleProposals(props, v).map((p) => p.id)).toEqual(['p1']);
    expect(canActOnProposal(props[0], v)).toBe(true);
    expect(canActOnProposal(props[1], v)).toBe(false);
    expect(canActOnProposal(props[2], v)).toBe(false);
  });
  it('a person linked to nobody sees and acts on nothing', () => {
    expect(visibleProposals(props, { owner: false, linkedPersonId: null })).toEqual([]);
    expect(canActOnProposal(props[0], { owner: false, linkedPersonId: null })).toBe(false);
  });
});

describe('review 9.3: the agent can read the counts it must keep', () => {
  it('get_gate returns the shipped AI counts by kind and the statements the code writes', async () => {
    const out = JSON.parse(await getGate(memory(s), { build: '0.41' }, SAMPLE_TODAY));
    expect(out.ships).toEqual({ art: 7, sound: 1, narrative: 0, localization: 0, other: 0 });
    expect(out.storeStatement).toBe('AI content that ships in this game: 7 art, 1 sound.');
    expect(out.indieSentence).toBe('Made with AI: 7 art, 1 sound.');
    expect(Array.isArray(out.awardLines)).toBe(true);
  });
});

describe('review 9.4: an award rewrite leaves nothing out either', () => {
  it('refuses an award text that leaves out shipped kinds, behind the scenes use or placeholders', () => {
    const text = '2 AI placeholders are still in build 0.41.';
    const r = checkStatementText('award', text, s, '0.41');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/art/);
  });
  it('accepts the award statement the code writes', async () => {
    const out = JSON.parse(await getGate(memory(s), { build: '0.41' }, SAMPLE_TODAY));
    expect(checkStatementText('award', out.awardLines.join(' '), s, '0.41')).toEqual({ ok: true });
  });
});

describe('review 9.5, then blind round 4: who_is_missing is about the whole release', () => {
  it('answers for the whole release span and takes no version', async () => {
    const out = JSON.parse(await whoIsMissing(memory(s)));
    expect(out).not.toHaveProperty('version');
    expect(out.missing.length).toBeGreaterThan(0);
  });
});

describe('the agent actions and the skills agree', () => {
  it('save_statement still refuses a false no AI text', async () => {
    expect(await saveStatement(memory(s), { kind: 'award', text: 'No generative AI was used in this game.' })).toMatch(/^Not saved\./);
    expect(await proposeRole(memory(s), { person: 'P05', role: 'Wizard' }, 'a')).toMatch(/^Not saved\./);
  });
});
