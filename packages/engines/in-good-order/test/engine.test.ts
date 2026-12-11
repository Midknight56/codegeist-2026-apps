import { describe, expect, it, beforeAll } from 'vitest';
import {
  DEFAULT_SETTINGS,
  sniffKind,
  t10,
  laplacianVariance,
  testSharp,
  testSize,
  readImageSize,
  dHash,
  hamming,
  sha256Hex,
  testSameFile,
  testNearPicture,
  inspectPdfBytes,
  testPdf,
} from '../src/index';
import { decodeImage } from '../src/decode';
import {
  pdfjs, sharpPhoto, blurredPhoto, jpg, png, textPdf, blankMiddlePdf, lockedPdf, savedAgainPdf, scanPdf,
  greyScan, blankScan, crop, resize, brighten,
} from './helpers';
import { drawDocument } from '../fixtures/draw';
import { buildPdf } from '../fixtures/pdfwriter';

const S = DEFAULT_SETTINGS;
let lib: any;
beforeAll(async () => {
  lib = await pdfjs();
});

describe('T10 a kind we can read', () => {
  it('knows PDF, JPEG and PNG by their first bytes, not by name', () => {
    expect(sniffKind(textPdf(1))).toBe('pdf');
    expect(sniffKind(jpg(sharpPhoto()))).toBe('jpeg');
    expect(sniffKind(png(sharpPhoto(1, 200, 150)))).toBe('png');
    expect(sniffKind(new TextEncoder().encode('hello world'))).toBe('other');
  });
  it('fails any other kind with the plain request', () => {
    const r = t10(new TextEncoder().encode('PK\u0003\u0004 zip data'), 'cv.docx');
    expect(r.status).toBe('fail');
    expect(r.reason).toBe('We cannot check this kind of file. Please send a PDF or a photo');
    expect(t10(textPdf(1), 'a.pdf').status).toBe('pass');
  });
});

describe('T1 and T2 the PDF opens and is not locked', () => {
  it('passes a good PDF', async () => {
    const r = await testPdf(lib, textPdf(2), S);
    expect(r.results.find((x) => x.id === 'T1')!.status).toBe('pass');
    expect(r.results.find((x) => x.id === 'T2')!.status).toBe('pass');
  });
  it('fails a broken PDF with "does not open"', async () => {
    const bad = textPdf(1).slice(0, 120);
    const r = await testPdf(lib, bad, S);
    const t1 = r.results.find((x) => x.id === 'T1')!;
    expect(t1.status).toBe('fail');
    expect(t1.reason).toBe('This file does not open');
  });
  it('fails a locked PDF with "Locked with a password" and opens its trailer sign', async () => {
    const bytes = lockedPdf();
    expect(inspectPdfBytes(bytes).hasEncrypt).toBe(true);
    const r = await testPdf(lib, bytes, S);
    const t2 = r.results.find((x) => x.id === 'T2')!;
    expect(t2.status).toBe('fail');
    expect(t2.reason).toBe('Locked with a password');
    expect(r.results.find((x) => x.id === 'T1')!.status).not.toBe('pass');
  });
});

describe('T3 page count', () => {
  it('fails when a slot needs more pages', async () => {
    const r = await testPdf(lib, textPdf(1), S, { minPages: 2 });
    const t3 = r.results.find((x) => x.id === 'T3')!;
    expect(t3.status).toBe('fail');
    expect(t3.reason).toBe('1 page; this document needs 2 or more');
  });
  it('passes when enough pages', async () => {
    const r = await testPdf(lib, textPdf(3), S, { minPages: 2 });
    expect(r.results.find((x) => x.id === 'T3')!.status).toBe('pass');
    expect(r.pages).toBe(3);
  });
});

describe('T4 no blank page', () => {
  it('names the blank page among full ones', async () => {
    const r = await testPdf(lib, blankMiddlePdf(), S);
    const t4 = r.results.filter((x) => x.id === 'T4' && x.status === 'fail');
    expect(t4).toHaveLength(1);
    expect(t4[0].page).toBe(2);
    expect(t4[0].reason).toBe('Page 2 is blank');
  });
  it('does not call a scan with a grey background blank', async () => {
    const r = await testPdf(lib, scanPdf(greyScan()), S);
    expect(r.results.filter((x) => x.id === 'T4' && x.status === 'fail')).toHaveLength(0);
  });
  it('calls an empty scanned page blank', async () => {
    const r = await testPdf(lib, scanPdf(blankScan()), S);
    expect(r.results.filter((x) => x.id === 'T4' && x.status === 'fail')).toHaveLength(1);
  });
});

describe('T9 saved again after it was made', () => {
  it('sees the signs in the bytes', () => {
    const a = inspectPdfBytes(savedAgainPdf());
    expect(a.eofCount).toBe(2);
    expect(a.prevCount).toBe(1);
    expect(a.idDiffers).toBe(true);
    const b = inspectPdfBytes(textPdf(1));
    expect(b.eofCount).toBe(1);
    expect(b.prevCount).toBe(0);
    expect(b.idDiffers).toBe(false);
  });
  it('reports days and the last tool, as information, never as a failure', async () => {
    const r = await testPdf(lib, savedAgainPdf(), S);
    const t9 = r.results.find((x) => x.id === 'T9')!;
    expect(t9.status).toBe('pass');
    expect(t9.info).toBe('Saved again 2 days after it was made (last tool: Photo Editor 9)');
  });
  it('says nothing for a file saved once', async () => {
    const r = await testPdf(lib, textPdf(1), S);
    expect(r.results.find((x) => x.id === 'T9')!.info).toBeUndefined();
  });
});

describe('T5 sharp enough and T6 large enough', () => {
  it('a blurred photo has a much lower Laplacian variance than a sharp one of the same page', async () => {
    const sharp = laplacianVariance((await decodeImage(jpg(sharpPhoto(3), 80)))!);
    const blur = laplacianVariance((await decodeImage(jpg(blurredPhoto(3, 5), 80)))!);
    expect(sharp).toBeGreaterThan(blur * 5);
  });
  it('fails the blurred photo and passes the sharp one', async () => {
    expect(testSharp((await decodeImage(jpg(sharpPhoto(3), 80)))!, S).status).toBe('pass');
    const r = testSharp((await decodeImage(jpg(blurredPhoto(3, 5), 80)))!, S);
    expect(r.status).toBe('fail');
    expect(r.reason).toBe('Too blurred to read');
  });
  it('reads the size from the file head and fails a small picture', () => {
    const small = jpg(sharpPhoto(2, 640, 480));
    expect(readImageSize(small)).toEqual({ width: 640, height: 480 });
    expect(readImageSize(png(sharpPhoto(2, 300, 200)))).toEqual({ width: 300, height: 200 });
    const r = testSize(640, 480, S);
    expect(r.status).toBe('fail');
    expect(r.reason).toBe('Too small to read: 640 by 480');
    expect(testSize(1200, 900, S).status).toBe('pass');
    expect(testSize(900, 1200, S).status).toBe('pass');
  });
  it('decodes JPEG and PNG', async () => {
    const a = await decodeImage(jpg(sharpPhoto(1, 400, 300)));
    expect(a && a.width).toBe(400);
    const b = await decodeImage(png(sharpPhoto(1, 200, 100)));
    expect(b && b.height).toBe(100);
  });
});

describe('T7 and T8 the same file, nearly the same picture', () => {
  it('SHA-256 matches known value', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
  it('T7 fails the same bytes under another name', async () => {
    const bytes = jpg(sharpPhoto(4));
    const sha = await sha256Hex(bytes);
    const r = testSameFile(sha, [{ name: 'id-front.jpg', sha256: sha }]);
    expect(r.status).toBe('fail');
    expect(r.reason).toBe("The same file as 'id-front.jpg'");
    expect(testSameFile(sha, [{ name: 'x.jpg', sha256: 'zz' }]).status).toBe('pass');
  });
  it('T7 only notes a file seen on another request', async () => {
    const r = testSameFile('aa', [{ name: 'id.jpg', sha256: 'aa', requestKey: 'HM-3' }]);
    expect(r.status).toBe('pass');
    expect(r.info).toBe("Seen before: 'id.jpg' on HM-3");
  });
  it('T8 fails a cropped, resized, recompressed copy and passes a different page', async () => {
    const base = sharpPhoto(7);
    const copy = brighten(resize(crop(base, 20, 15, 1160, 870), 1000, 750), 1.04);
    const other = drawDocument({
      width: 1200, height: 900, scale: 4, blur: 0.8, noise: 3, shade: 0.2, seed: 7,
      lines: ['PASSPORT', 'SURNAME: OKAFOR', 'GIVEN NAMES: AMARA JANE', 'NATIONALITY: CANADIAN', 'DATE OF BIRTH: 4 MAY 1988', 'DOCUMENT NO: X1234567'],
    });
    const hb = dHash(base);
    expect(hamming(hb, dHash(copy))).toBeLessThanOrEqual(S.nearCopyMaxBits);
    expect(hamming(hb, dHash(other))).toBeGreaterThan(S.nearCopyMaxBits);
    const r = testNearPicture(dHash(copy), [{ name: 'id-front.jpg', sha256: 'a', phash: hb }], S);
    expect(r.status).toBe('fail');
    expect(r.reason).toBe("Almost the same picture as 'id-front.jpg'");
  });
});

describe('a file that is too big for the server side', () => {
  it('is left to the browser and says so', async () => {
    const r = await testPdf(lib, textPdf(1), { ...S, maxServerBytes: 100 });
    expect(r.results.every((x) => x.status === 'cannot')).toBe(true);
    expect(r.results[0].reason).toMatch(/Too large to check automatically/);
  });
});

describe('the same file with no pdf.js (cannot tell)', () => {
  it('returns cannot tell for pages when nothing can draw them', async () => {
    const r = await testPdf(lib, buildPdf({ pages: [{ image: blankScan() }] }), S, {}, { noImages: true });
    const t4 = r.results.find((x) => x.id === 'T4')!;
    expect(t4.status).toBe('cannot');
  });
});
