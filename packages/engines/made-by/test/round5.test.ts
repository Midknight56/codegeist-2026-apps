// Origins: a file the record does not know, the first line counting every asset with AI in it, a logged placeholder,
// and the name a person asked for.
import { describe, it, expect } from 'vitest';
import {
  acceptProposal, applyMyCredit, buildSample, gate, headline, logAssetOrigin, proposeOrigin, isPlaceholder, effectiveOrigin,
  type ActionStore, type GameRecord, type Proposal,
} from '../src';

const span = { from: '2000-01-01', to: '2100-12-31' };
const s = buildSample();
function mem(start: GameRecord) {
  let record = start;
  let proposals: Proposal[] = [];
  const store: ActionStore = { record: async () => record, saveRecord: async (r) => { record = r; }, proposals: async () => proposals, saveProposals: async (p) => { proposals = p; }, statements: async () => ({}), saveStatements: async () => {} };
  return { store, record: () => record, proposals: () => proposals };
}

describe('a file the record does not know', () => {
  it('stops a build from being called clear', () => {
    const clean = s.builds[1];
    const listed = { ...s.record, people: s.record.people.map((p) => ({ ...p, listed: true })), builds: [clean] };
    const before = gate(listed, clean, '2026-12-08', span);
    const after = gate(listed, { name: '0.43', files: [...clean.files, 'ui/temp_button.png'] }, '2026-12-08', span);
    expect(before.reasons.some((r) => r.code === 'untracked')).toBe(false);
    expect(after.state).not.toBe('green');
    expect(after.reasons.find((r) => r.code === 'untracked')).toMatchObject({ level: 'amber', text: '1 file in this build is not in the record.' });
    expect(after.unknownFiles).toEqual(['ui/temp_button.png']);
  });
});

describe('the first line counts every asset with AI in it', () => {
  it('made, edited and bought with AI', () => {
    expect(headline(s.record, s.builds[0], span).assets).toBe('214 assets. 12 made or edited with AI. 2 placeholders are still in build 0.41.');
  });
});

describe('a tool can log a placeholder and keep what made it', () => {
  it('with its own switch', async () => {
    const m = mem(s.record);
    await logAssetOrigin(m.store, { asset: 'art/temp_sky.png', origin: 'made-ai', tool: 'paint', placeholder: 'true' }, '2026-12-08');
    const a = m.record().assets.find((x) => x.file === 'art/temp_sky.png')!;
    expect(isPlaceholder(a)).toBe(true);
    expect(effectiveOrigin(a)).toBe('made-ai');
  });
  it('the agent can propose one, and a person accepting it gets both', async () => {
    const m = mem(s.record);
    const target = s.record.assets.find((a) => a.origin === 'handmade')!;
    const out = await proposeOrigin(m.store, { asset: target.id, origin: 'made-ai', placeholder: true }, 'a');
    expect(out).toMatch(/placeholder/);
    const after = acceptProposal(s.record, m.proposals()[0]).assets.find((a) => a.id === target.id)!;
    expect(isPlaceholder(after)).toBe(true);
    expect(after.origin).toBe('made-ai');
  });
  it('and the answer to a wrong origin names the five', async () => {
    const m = mem(s.record);
    expect(await proposeOrigin(m.store, { asset: 'A005', origin: 'robot' }, 'a')).toMatch(/handmade, bought, edited-ai, made-ai or algorithm/);
  });
});

describe('the name a person asked for', () => {
  it('can be taken back to the account name', () => {
    const rec = { ...s.record, people: s.record.people.map((p, i) => (i === 0 ? { ...p, accountId: 'a1', wantedName: 'Ace' } : p)) };
    const r = applyMyCredit(rec, 'a1', { wantedName: '' }, '2026-12-08');
    expect(r.ok && r.record.people[0].wantedName).toBeUndefined();
    const kept = applyMyCredit(rec, 'a1', { wantedRole: '' }, '2026-12-08');
    expect(kept.ok && kept.record.people[0].wantedName).toBe('Ace');
  });
});
