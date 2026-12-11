// Blank pages, HEIC photos and the reworded message.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_SETTINGS, HARLOW_SLOTS, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles } from '../fixtures/sample';
import { buildPdf } from '../fixtures/pdfwriter';
import { pdfjs } from './helpers';

const run = async (name: string, bytes: Uint8Array) => (await testRequest([{ name, bytes }], HARLOW_SLOTS, { pdfjs: await pdfjs(), settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage })).files[0];

describe('a page that holds only its page number is blank', () => {
  const body = { lines: ['HARLOW MUTUAL', 'BUSINESS ACCOUNT STATEMENT', 'THIS LETTER CONFIRMS THE ACCOUNT IS OPEN.'] };
  for (const only of ['2', '- 2 -', 'Page 2', 'Page 2 of 3', '2 / 3']) {
    it(`"${only}" and nothing else`, async () => {
      const f = await run('letter.pdf', buildPdf({ pages: [body, { lines: [only] }] }));
      expect(f.failures.map((x) => x.reason)).toContain('Page 2 is blank');
    });
  }
  it('but a short page with real words still passes', async () => {
    const f = await run('letter.pdf', buildPdf({ pages: [body, { lines: ['Signed: Jo Bennett'] }] }));
    expect(f.verdict).toBe('pass');
  });
});

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));

describe('an iPhone HEIC photo is taken, not sent back', () => {
  it('its size is read from the file and its sharpness is left to a person', async () => {
    const f = await run('IMG_0001.HEIC', fixture('iphone-photo.heic'));
    expect(f.kind).toBe('heic');
    expect(f.failures).toEqual([]);
    expect(f.verdict).toBe('cannot');
    expect(f.results.find((r) => r.id === 'T6')!.status).toBe('pass');
    expect(f.results.find((r) => r.id === 'T5')!.reason).toBe('An iPhone photo: its sharpness is not measured, so open it and look');
  });
  it('a photo too small is still sent back', async () => {
    const f = await run('IMG_0002.HEIC', fixture('iphone-photo-small.heic'));
    expect(f.verdict).toBe('fail');
    expect(f.failures.map((x) => x.id)).toEqual(['T6']);
  });
  it('a document that asks for a photo takes it', async () => {
    const report = await testRequest([{ name: 'id-front.heic', bytes: fixture('iphone-photo.heic') }], HARLOW_SLOTS, { pdfjs: await pdfjs(), settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
    const slot = report.slots.find((s) => s.file === 'id-front.heic')!;
    expect(slot.status).toBe('cannot');
  });
});

describe('a reworded message', () => {
  let report: Awaited<ReturnType<typeof testRequest>>;
  beforeAll(async () => {
    report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs: await pdfjs(), settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
  }, 60_000); // six files are read and checked: slow when every suite runs at once
  const why = (t: string) => { const c = checkReword(t, report); return c.ok ? '' : c.reasons.join(' | '); };

  it('is refused when two files swap their reasons', () => {
    expect(why('bank-letter.pdf: page 2 is blank. contract.pdf: too blurred to read. id-front.jpg: locked with a password.')).toMatch(/wrong reason.*contract\.pdf/);
    expect(why('Please resend contract.pdf, which is blurred, and id-front.jpg, which is locked. bank-letter.pdf has a blank page 2.')).toMatch(/wrong reason/);
  });
  it('may say how many documents there are', () => {
    expect(why('Please send 3 of your 6 documents again. bank-letter.pdf: page 2 is blank. contract.pdf: locked with a password. id-front.jpg: too blurred to read.')).toBe('');
  });
  it('still refuses a number the check did not find', () => {
    expect(why('Send these in 14 days. bank-letter.pdf: page 2 is blank. contract.pdf: locked with a password. id-front.jpg: too blurred to read.')).toMatch(/14/);
  });
  it('is refused for a reason added in another language', () => {
    expect(why('bank-letter.pdf: la página 2 está vacía y borrosa. contract.pdf: bloqueado con contraseña. id-front.jpg: borroso.')).toMatch(/bank-letter\.pdf|did not find/);
  });
});
