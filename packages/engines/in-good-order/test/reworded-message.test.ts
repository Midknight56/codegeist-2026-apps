// Every failing page and reason stays in a reworded message, in five languages.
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

describe('every failing page and reason must be in the reworded message', () => {
  const full = 'Please resend three files. bank-letter.pdf has an empty page 2. contract.pdf is locked with a password. id-front.jpg is too blurred to read.';
  it('accepts a message that gives each file with its page and reason', () => {
    expect(checkReword(full, report).ok).toBe(true);
  });
  it('refuses a message with the file names and no reasons and no page', () => {
    const r = reasons('Please resend id-front.jpg, bank-letter.pdf, contract.pdf.');
    expect(r.join(' ')).toMatch(/page 2/);
    expect(r.join(' ')).toMatch(/does not say why/);
  });
  it('refuses a message that leaves out the page of the blank page', () => {
    expect(reasons(full.replace('page 2', 'one page')).join(' ')).toMatch(/page 2/);
  });
  it('refuses a message that leaves out the reason of one file', () => {
    const r = reasons('Please resend bank-letter.pdf (page 2 is blank), contract.pdf and id-front.jpg (too blurred).');
    expect(r.join(' ')).toMatch(/contract\.pdf/);
  });
  it('a reworded message in another language keeps the page numbers and is judged by them', () => {
    expect(checkReword('Hola. bank-letter.pdf página 2 está vacía. contract.pdf está bloqueado con contraseña. id-front.jpg está borroso.', report).ok).toBe(true);
    expect(reasons('Hola. Por favor envíe de nuevo bank-letter.pdf, contract.pdf, id-front.jpg.').join(' ')).toMatch(/page 2/);
  });
});

describe('"all fine" in other languages, and more file kinds', () => {
  it('refuses "everything is fine" in Spanish, French, German and Portuguese', () => {
    for (const t of [
      'Todo está bien, sus documentos están aprobados: id-front.jpg, bank-letter.pdf, contract.pdf. Página 2.',
      'Tout est bon, vos documents sont approuvés : id-front.jpg, bank-letter.pdf, contract.pdf. Page 2.',
      'Alles in Ordnung, Ihre Dokumente sind genehmigt: id-front.jpg, bank-letter.pdf, contract.pdf. Seite 2.',
      'Tudo certo, seus documentos foram aprovados: id-front.jpg, bank-letter.pdf, contract.pdf. Página 2.',
    ]) expect(reasons(t).join(' '), t).toMatch(/says the documents are fine/);
  });
  it('refuses a file of any common kind that was not sent', () => {
    for (const ext of ['heic', 'webp', 'zip', 'csv', 'rtf', 'tiff', 'pptx', 'odt', 'gif', 'bmp']) {
      const r = reasons(`bank-letter.pdf page 2 is blank. contract.pdf is locked. id-front.jpg is blurred. scan.${ext} is blurred.`);
      expect(r.join(' '), ext).toMatch(new RegExp(`scan\\.${ext}`));
    }
  });
});

describe('the refusal a person sees first', () => {
  it('leads with the claim that everything is fine, as the judge guide shows', () => {
    expect(reasons('Everything looks fine, thank you!')[0]).toBe('It says the documents are fine, but some do not pass');
  });
});
