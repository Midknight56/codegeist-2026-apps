import { checkSection, checkSentence, splitSentences } from './check';
import type { Ledger, Section } from './types';

export type Strengthened = { ok: true; sentence: string } | { ok: false; reason: string };

const MAX_WORDS = 240;
const trimEnd = (s: string) => s.replace(/[.!?]+\s*$/, '').trim();

/**
 * "Say it stronger": a line the ledger supports, with the person's own words added after it and marked "(my words)".
 * The line keeps its proof mark and is not changed. The words are the person's, so every reader sees the mark and the check does not
 * vouch for them. Only a person can use this: the assistant may not write "(my words)" (actions.ts refuses it).
 */
export function strengthen(base: string, ownWords: string, section: Section, ledger: Ledger): Strengthened {
  const sentences = splitSentences(base);
  if (sentences.length !== 1) return { ok: false, reason: 'Start from one sentence' };
  const why = checkSentence(sentences[0], section, ledger);
  if (why) return { ok: false, reason: why };
  const first = checkSection(sentences[0], section, ledger);
  if (first.hints?.length) return { ok: false, reason: `Start from a line that is proved. ${first.hints[0].hint}` };

  const words = ownWords.trim();
  if (words.length < 3) return { ok: false, reason: 'Write what it changed, in your own words' };
  if (words.length > MAX_WORDS) return { ok: false, reason: `Keep your words to ${MAX_WORDS} characters` };
  if (/\[[^\]]*\]/.test(words)) return { ok: false, reason: 'Take the proof mark out of your words. The line already has its own' };
  if (/\(my words\)/i.test(words)) return { ok: false, reason: 'Leave out (my words). It is added for you' };
  if (/[.!?]\s+\S/.test(words)) return { ok: false, reason: 'Write one sentence' };

  const sentence = `${trimEnd(sentences[0])}: ${trimEnd(words)} (my words).`;
  const after = checkSection(sentence, section, ledger);
  if (!after.ok) {
    const reason = after.failures[0].reason;
    return { ok: false, reason: reason.startsWith('The number ') && !/my figure/.test(reason) ? `${reason}. If it is your own figure, write (my figure) after it` : reason };
  }
  return { ok: true, sentence };
}
