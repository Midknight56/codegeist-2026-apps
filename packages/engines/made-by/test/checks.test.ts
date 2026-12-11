import { describe, it, expect } from 'vitest';
import { checkStatementText, checkOrigin, checkRole } from '../src/index';
import { asset, record } from './helpers';

const rec = record({ assets: [
  asset({ id: '1', kind: 'art', origin: 'made-ai' }), asset({ id: '2', kind: 'art', origin: 'made-ai' }),
  asset({ id: '3', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' }),
] });

describe('save_statement checks', () => {
  it('refuses "no AI" while the record holds AI content', () => {
    const r = checkStatementText('award', 'No generative AI was used in this game.', rec, '0.42');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/record holds AI/);
  });
  it('refuses other ways to say no AI', () => {
    for (const t of ['This game is AI-free.', 'We did not use any AI.', 'Made without AI.', 'No gen AI used.', 'Handmade, no AI content.', '0 AI art ships in this game.', 'Zero AI was used.']) {
      const r = checkStatementText('award', t, rec, '0.42');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reasons.join(' ')).toMatch(/record holds AI/);
    }
  });
  it('refuses a count that differs from the record', () => {
    const r = checkStatementText('store', 'AI content that ships in this game: 5 art.', rec, '0.42');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/5/);
  });
  it('accepts a rewrite with the right counts', () => {
    expect(checkStatementText('store', 'This game ships with 2 pieces of art made with AI.', rec, '0.42').ok).toBe(true);
  });
  it('refuses a store statement that leaves out a kind that ships', () => {
    const r = checkStatementText('store', 'This game ships with AI content.', rec, '0.42');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/art/);
  });
  it('accepts a no AI text when the record never held AI', () => {
    expect(checkStatementText('award', 'No generative AI was used.', record({ assets: [asset({ id: 'x' })] }), '1').ok).toBe(true);
  });
});

describe('propose_origin and propose_role checks', () => {
  it('refuses an origin it does not know', () => {
    expect(checkOrigin('ai-ish')).toMatch(/not an origin the record knows/);
    expect(checkOrigin('made-ai')).toBeNull();
    expect(checkOrigin('algorithm')).toBeNull();
  });
  it('refuses a role that is not in the studio list', () => {
    expect(checkRole('Wizard', ['Artist', 'Designer'])).toMatch(/not in the studio's role list/);
    expect(checkRole('artist', ['Artist', 'Designer'])).toBeNull();
  });
});
