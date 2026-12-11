// "Proved" is kept for a sentence that says only what the cited work holds. Anything the work cannot show is marked "Check this".
import { describe, expect, it } from 'vitest';
import { checkSection, sampleYear } from '../src';
import type { Ledger } from '../src';

const y = sampleYear();
const work = y.template.find((s) => s.id === 'achievements')!;
const given: Ledger = { ...y.ledger, items: y.ledger.items.map((i) => (i.id === 'SAM-101' ? { ...i, kinds: ['given', 'touched'] } : i)) };
const hint = (s: string, l: Ledger = y.ledger) => checkSection(s, work, l).hints?.[0]?.hint ?? '';
const passes = (s: string, l: Ledger = y.ledger) => checkSection(s, work, l).ok;

describe('a claim to have made something', () => {
  const said = 'The work shows it was yours, not that you built it. Keep it if that is true, or add (my words)';
  it('is not shown as proved for work only given to you', () => {
    expect(passes('I built the supplier onboarding [SAM-101].', given)).toBe(true);
    expect(hint('I built the supplier onboarding [SAM-101].', given)).toBe(said);
  });
  it('nor for finished work whose title does not say it was made', () => {
    expect(hint('I built the supplier onboarding rewrite [SAM-101].')).toBe(said);
  });
  it('is proved when the title itself says so', () => {
    const l: Ledger = { ...y.ledger, items: y.ledger.items.map((i) => (i.id === 'SAM-101' ? { ...i, title: 'build the supplier onboarding form' } : i)) };
    expect(hint('I built the supplier onboarding form [SAM-101].', l)).toBe('');
  });
  it('is left alone when the person says it is their view', () => {
    expect(hint('I built the supplier onboarding rewrite (my words) [SAM-101].')).toBe('');
  });
});

describe('words the work does not hold', () => {
  it('praise is marked, and named', () => {
    expect(hint('I did a lovely job on the supplier onboarding rewrite [SAM-101].')).toBe('The work does not say "lovely". Check that it is yours to say');
  });
  it('an effect is marked', () => {
    expect(hint('The supplier onboarding rewrite cut complaints sharply [SAM-101].')).toBe('The work does not say "complaints", "sharply". Check that it is yours to say');
  });
  it('a plain statement of the work stays proved', () => {
    for (const s of ['I finished the supplier onboarding rewrite [SAM-101].', 'I delivered the travel policy review notes [SAM-106].', 'I saw the customer survey rewrite through to release [SAM-109].', 'The price list rollout is done and in daily use [SAM-116].']) {
      expect(hint(s)).toBe('');
    }
  });
  it('every line of the example year\'s achievements stays proved', () => {
    expect(checkSection(y.draft.sections.achievements, work, y.ledger).hints ?? []).toEqual([]);
  });
});
