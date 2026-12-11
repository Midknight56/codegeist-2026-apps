// Words that make the work sound bigger than a ticket can show, what the checker cannot catch, and one mark to a sentence for the assistant.
import { describe, expect, it } from 'vitest';
import { checkDraftText, checkSection, sampleYear, saveSection } from '../src';

const y = sampleYear();
const ledger = y.ledger;
const work = y.template.find((s) => s.id === 'achievements')!;
const opinion = y.template.find((s) => s.type === 'reflection')!;
const why = (s: string, section = work) => checkSection(s, section, ledger).failures[0]?.reason ?? '';

describe('words that make the work sound bigger', () => {
  for (const [word, sentence] of [
    ['single-handedly', 'I single-handedly finished the supplier onboarding rewrite [SAM-101].'],
    ['massive', 'I finished a massive supplier onboarding rewrite [SAM-101].'],
    ['company-wide', 'I finished the company-wide supplier onboarding rewrite [SAM-101].'],
    ['significantly', 'The supplier onboarding rewrite significantly helped [SAM-101].'],
    ['by myself', 'I finished the supplier onboarding rewrite by myself [SAM-101].'],
  ]) {
    it(`refuses "${word}" when the work does not say it`, () => {
      expect(why(sentence)).toBe(`The work cannot show "${word}". Take it out, or add (my words) to show it is your view`);
    });
  }
  it('takes it as the person\'s own view when they say so', () => {
    expect(why('I single-handedly finished the supplier onboarding rewrite (my words) [SAM-101].')).toBe('');
  });
  it('takes it when the title of the cited work says it', () => {
    const l = { ...ledger, items: ledger.items.map((i) => (i.id === 'SAM-101' ? { ...i, title: 'critical supplier onboarding rewrite' } : i)) };
    expect(checkSection('I finished the critical supplier onboarding rewrite [SAM-101].', work, l).ok).toBe(true);
  });
  it('leaves a question of opinion alone', () => {
    expect(why('I think I made a huge difference to the team.', opinion)).toBe('');
  });
});

describe('leading is not something a work item can show', () => {
  const said = 'A work item cannot show that you led it. Say what you did with it, or add (my words) to show the claim is yours';
  for (const s of ['I led the supplier onboarding rewrite [SAM-101].', 'I also managed the supplier onboarding rewrite [SAM-101].', 'Spearheaded the supplier onboarding rewrite [SAM-101].', 'I drove the supplier onboarding rewrite [SAM-101].']) {
    it(`refuses: ${s}`, () => expect(why(s)).toBe(said));
  }
  it("takes it as the person's own words", () => expect(why('I led the supplier onboarding rewrite (my words) [SAM-101].')).toBe(''));
  it('leaves "managed to" alone: that is not leading', () => expect(why('I managed to finish the supplier onboarding rewrite [SAM-101].')).toBe(''));
});

describe('what it cannot catch: it reads words, not meaning', () => {
  it('passes "I built" for work you were given when a word of the title is repeated, whatever your part really was', () => {
    expect(why('I built the supplier onboarding [SAM-101].')).toBe('');
  });
  it('passes praise with no listed word', () => {
    expect(why('I did a lovely job on the supplier onboarding rewrite [SAM-101].')).toBe('');
  });
});

describe('what the assistant checks and saves: one mark to a sentence', () => {
  const joined = 'I finished the supplier onboarding rewrite and the invoice approvals fix [SAM-101] [SAM-102].';
  const said = 'Write one claim in each sentence, with one proof mark';

  it('a sentence with two marks is not saved', () => {
    const out = saveSection({ sections: {} }, y.template, 'achievements', joined, ledger, ledger.person);
    expect(out.ok).toBe(false);
    expect(!out.ok && out.reasons.join(' ')).toContain(said);
  });
  it('and the check says so before the save', () => {
    const c = checkDraftText(joined, y.template, 'achievements', ledger, ledger.person);
    expect(!c.ok && c.reasons).toContain(said);
  });
  it('a sentence the person wrote that way stays, when the assistant saves around it', () => {
    const out = saveSection({ sections: { achievements: joined } }, y.template, 'achievements', `${joined}\nI finished the benefits sign up handover [SAM-103].`, ledger, ledger.person);
    expect(out.ok).toBe(true);
  });
  it('on screen the person may still mark two', () => {
    expect(checkSection(joined, work, ledger).ok).toBe(true);
  });
});
