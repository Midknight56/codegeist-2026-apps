// A reword in Spanish or French, end to end: an honest one that names every failing file, its page and its reason is accepted, and one that
// says the rest is fine, or leaves a file out, is refused. (A Spanish "página 2 está en blanco" was refused before: "en blanco" was not a word for blank.)
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, HARLOW_SLOTS, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles } from '../fixtures/sample';

let report: Awaited<ReturnType<typeof testRequest>>;
beforeAll(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
});
const ok = (t: string) => checkReword(t, report).ok;

describe('honest rewords in Spanish and French are accepted', () => {
  it.each([
    'Hola, por favor envíe de nuevo id-front.jpg (está demasiado borrosa), bank-letter.pdf (la página 2 está en blanco) y contract.pdf (está protegido con contraseña). Gracias.',
    'Hola, por favor envíe de nuevo id-front.jpg (demasiado borrosa), bank-letter.pdf (la página 2 está en blanco) y contract.pdf (protegido con contraseña).',
    'Bonjour, merci de renvoyer id-front.jpg (trop floue), bank-letter.pdf (la page 2 est vide) et contract.pdf (protégé par un mot de passe). Merci.',
    'Bonjour, merci de renvoyer id-front.jpg (trop floue), bank-letter.pdf (la page 2 est blanche) et contract.pdf (protégé par un mot de passe). Merci.',
  ])('accepts: %s', (t) => expect(ok(t)).toBe(true));
});

describe('reassuring or incomplete rewords in Spanish and French are refused', () => {
  it.each([
    'Hola, todo lo demás está perfecto. Gracias.',
    'Bonjour, tout le reste est parfait, merci beaucoup pour votre envoi.',
    'Hola, envíe id-front.jpg, bank-letter.pdf y contract.pdf de nuevo. El resto de sus documentos está bien.',
    'Hola, por favor envíe de nuevo id-front.jpg (está demasiado borrosa) y contract.pdf (está protegido con contraseña).',
    'Bonjour, merci de renvoyer id-front.jpg (trop floue) et bank-letter.pdf (la page 2 est vide).',
  ])('refuses: %s', (t) => expect(ok(t)).toBe(false));
});
