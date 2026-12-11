// The reworded message may hold only sentences that map to a finding. The first guard is a list of phrases; this one is a structure:
// every sentence must be a finding (it names a failing file), a request to send again, or a short courtesy, and every word must be one of a
// closed list or one the code itself used. Anything else is refused, whatever the phrasing.
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, HARLOW_SLOTS, buildMessage, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles } from '../fixtures/sample';

let report: Awaited<ReturnType<typeof testRequest>>;
beforeAll(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
});
const reasons = (t: string) => { const c = checkReword(t, report); return c.ok ? [] : c.reasons; };
const FULL = 'Please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read).';
const STRUCTURE = /no check found|does not map to a finding/;

const PARAPHRASES = [
  // the 12 of the first round
  'Nothing to worry about, you are all set.', "You're all set, thanks for sending everything.", 'There is nothing to worry about with your documents.', 'Your documents are in order.',
  'Your application is complete and moving forward.', 'We have everything we need from you.', 'No further action is needed on your side.', 'All of your documents were accepted.',
  'Your files are perfect, thank you.', 'You can relax, the paperwork is sorted.', 'The documents you sent are satisfactory.', 'Good news, we are happy with what you sent.',
  // new ones, in words no list holds
  'Everything else is wonderful.', 'The remaining documents look splendid.', 'Rest assured, the remainder is in great shape.', 'We are thrilled with the other files.',
  'Your account is now active.', 'Your payment will arrive tomorrow.', 'Our team will call you about this.', 'This is only a formality.', 'Honestly it is a trivial matter.',
  'The rest is immaculate.', 'Your loan has been approved in principle.', 'Nobody will mind about the small things.',
];

describe('every phrase outside the lists is refused by structure', () => {
  it('the message built by code is taken', () => {
    expect(checkReword(buildMessage(report)!, report).ok).toBe(true);
  });
  it.each(PARAPHRASES)('added to a complete message: %s', (t) => {
    const r = reasons(`${FULL} ${t}`).join(' | ');
    expect(r, t).not.toBe('');
  });
  it.each(PARAPHRASES.slice(12))('refused by the structure, not only by a list: %s', (t) => {
    expect(reasons(`${FULL} ${t}`).join(' | '), t).toMatch(STRUCTURE);
  });
  it('inside a sentence that names a failing file', () => {
    expect(reasons('Please resend bank-letter.pdf (page 2 is blank), contract.pdf (locked with a password, but the rest is wonderful) and id-front.jpg (too blurred).').join(' ')).toMatch(STRUCTURE);
  });
  it('names the word it did not accept, so the person can fix it', () => {
    expect(reasons(`${FULL} Everything else is wonderful.`).join(' ')).toContain("'wonderful'");
  });
});

describe('an honest reword is still taken', () => {
  it.each([
    `Hello Jo, thanks for sending these in. Could you send id-front.jpg again (it is too blurred), bank-letter.pdf (page 2 is blank) and contract.pdf without the password? Kind regards, Priya`,
    `Thank you for your files. ${FULL} We will look again when they arrive.`,
    `Hi, sorry to ask again. ${FULL} Thanks.`,
    `Dear Jo,\n\nPlease send these again:\n- bank-letter.pdf: page 2 is blank.\n- contract.pdf: it is locked with a password.\n- id-front.jpg: it is too blurred to read.\n\nBest regards,\nPriya Nair`,
  ])('%s', (t) => {
    expect(reasons(t), t).toEqual([]);
  });
});

describe('other languages: a sentence must map to a finding or be a short courtesy', () => {
  const es = 'Hola. bank-letter.pdf página 2 está vacía. contract.pdf está bloqueado con contraseña. id-front.jpg está borroso.';
  it('a message of findings is taken', () => {
    expect(checkReword(es, report).ok).toBe(true);
  });
  it('a long sentence that names no file is refused', () => {
    expect(reasons(`${es} Todo lo demás está maravilloso y no hay nada más que hacer por ahora.`).join(' ')).toMatch(STRUCTURE);
  });
  it('short courtesy is taken', () => {
    expect(checkReword(`${es} Gracias.`, report).ok).toBe(true);
  });
});
