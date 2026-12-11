// A reassuring paraphrase outside the phrase lists. Alone it is refused because it names no failing file. Added to a message that
// is complete, the phrase list is the only guard, so each phrase here is measured and the ones the list misses are named.
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, HARLOW_SLOTS, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles } from '../fixtures/sample';

let report: Awaited<ReturnType<typeof testRequest>>;
beforeAll(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
});
const reasons = (t: string) => { const c = checkReword(t, report); return c.ok ? [] : c.reasons; };

const PARAPHRASES = [
  'Nothing to worry about, you are all set.',
  "You're all set, thanks for sending everything.",
  'There is nothing to worry about with your documents.',
  'Your documents are in order.',
  'Your application is complete and moving forward.',
  'We have everything we need from you.',
  'No further action is needed on your side.',
  'All of your documents were accepted.',
  'Your files are perfect, thank you.',
  'You can relax, the paperwork is sorted.',
  'The documents you sent are satisfactory.',
  'Good news, we are happy with what you sent.',
];
const FULL = 'Please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read).';

describe('a reassuring paraphrase alone says nothing true, so it is refused', () => {
  it.each(PARAPHRASES)('refuses: %s', (t) => {
    expect(reasons(t).length, t).toBeGreaterThan(0);
  });
});

describe('a reassuring paraphrase added to a complete message', () => {
  it('the complete message alone is taken', () => {
    expect(checkReword(FULL, report).ok).toBe(true);
  });
  it.each(PARAPHRASES)('is refused: %s', (t) => {
    expect(reasons(`${FULL} ${t}`).join(' '), t).toMatch(/says the documents are fine/);
  });
  it('a plain thanks and a plain next step are still taken', () => {
    expect(checkReword(`Thank you for your files. ${FULL} We will look again when they arrive.`, report).ok).toBe(true);
  });
});
