// Scanned pages, grey blanks, background fills and the wording check.
import { describe, expect, it, beforeAll } from 'vitest';
import {
  DEFAULT_SETTINGS, HARLOW_SLOTS, testPdf, inkShare, proposeSlot, testRequest, summaryLine, buildMessage, checkReword,
  tooLargeReport, dHash,
} from '../src/index';
import { decodeImage } from '../src/decode';
import { pdfjs, sharpPhoto, blurredPhoto, jpg, textPdf, scanPdf, greyScan, blankScan, crop, LINES } from './helpers';
import { buildPdf, pdfDate } from '../fixtures/pdfwriter';
import { drawDocument, newImage, addNoise, rng } from '../fixtures/draw';

const S = DEFAULT_SETTINGS;
let lib: any;
beforeAll(async () => {
  lib = await pdfjs();
});
const ctx = () => ({ pdfjs: lib, settings: S, seen: [], decode: decodeImage });
const t = (r: any, id: string) => r.results.filter((x: any) => x.id === id);

describe('T5 on a scanned PDF page', () => {
  it('fails a blurred scan and passes a sharp one', async () => {
    const sharp = await testPdf(lib, scanPdf(greyScan()), S);
    expect(t(sharp, 'T5')).toHaveLength(1);
    expect(t(sharp, 'T5')[0].status).toBe('pass');
    const blurred = drawDocument({ width: 600, height: 850, lines: LINES, scale: 3, bg: [200, 200, 198], blur: 4, noise: 3, seed: 5 });
    const r = await testPdf(lib, scanPdf(blurred), S);
    const t5 = t(r, 'T5');
    expect(t5).toHaveLength(1);
    expect(t5[0].status).toBe('fail');
    expect(t5[0].page).toBe(1);
    expect(t5[0].reason).toBe('Too blurred to read');
  });
  it('says "Page 1 is too blurred" in the message when it is one of several pages', async () => {
    const blurred = drawDocument({ width: 600, height: 850, lines: LINES, scale: 3, blur: 4, noise: 3, seed: 6 });
    const r = await testRequest([{ name: 'bank-letter.pdf', bytes: scanPdf(blurred) }], HARLOW_SLOTS, ctx());
    expect(summaryLine(r)).toContain('One photo is too blurred.');
  });
});

describe('a grey blank scan with a white margin is still blank', () => {
  it('inkShare ignores the edges of the histogram', () => {
    const img = newImage(600, 850, [255, 255, 255]);
    // A grey page (200) inside a pure white margin of 40 pixels on every side: the margin is about 25% of the pixels.
    for (let y = 40; y < 810; y++) for (let x = 40; x < 560; x++) {
      const i = (y * 600 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 200;
    }
    addNoise(img, 3, rng(3));
    expect(inkShare(img)).toBeLessThan(S.blankInkShare);
  });
  it('fails T4 for that scan inside a PDF', async () => {
    const img = newImage(600, 850, [255, 255, 255]);
    for (let y = 40; y < 810; y++) for (let x = 40; x < 560; x++) {
      const i = (y * 600 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 200;
    }
    addNoise(img, 3, rng(4));
    const r = await testPdf(lib, scanPdf(img), S);
    expect(t(r, 'T4').filter((x: any) => x.status === 'fail')).toHaveLength(1);
  });
});

describe('one background fill is not content', () => {
  it('does not pass a page with only a full page grey rectangle', async () => {
    const r = await testPdf(lib, buildPdf({ pages: [{ greyBackground: true }] }), S);
    const t4 = t(r, 'T4')[0];
    expect(t4.status).not.toBe('pass');
    expect(t4.reason).toMatch(/blank|by hand/);
  });
  it('still passes a page with a lot of vector drawing', async () => {
    // 30 rectangles drawn: a form with boxes and no text.
    const lines = Array.from({ length: 30 }, () => 'x');
    void lines;
    const r = await testPdf(lib, buildPdf({ pages: [{ boxes: 30 } as any] }), S);
    expect(t(r, 'T4')[0].status).toBe('pass');
  });
});

describe('the reword check', () => {
  const run = async (files = ['full']) => {
    void files;
    return testRequest([{ name: 'id-front.jpg', bytes: jpg(blurredPhoto(5, 5)) }, { name: 'id-back.jpg', bytes: jpg(sharpPhoto(6)) }], HARLOW_SLOTS, ctx());
  };
  const ALL = 'Business registration, Bank letter, Signed contract and Proof of address we have not received yet.';
  it('refuses "everything is fine" even when it names every file and slot', async () => {
    const r = await run();
    expect(checkReword(`id-front.jpg is blurred. ${ALL}`, r).ok).toBe(true);
    expect(checkReword(`Everything looks fine! id-front.jpg. ${ALL}`, r).ok).toBe(false);
    expect(checkReword(`All good, id-front.jpg is approved. ${ALL}`, r).ok).toBe(false);
    expect(checkReword(`No problems with id-front.jpg. ${ALL}`, r).ok).toBe(false);
  });
  it('refuses a reason of any of the nine kinds that the code did not find', async () => {
    const r = await run();
    const base = 'id-front.jpg is blurred. Business registration, Bank letter, Signed contract and Proof of address we have not received yet.';
    expect(checkReword(base, r).ok).toBe(true);
    for (const extra of ['Also it is too small.', 'Also it does not open.', 'Also it has too few pages.', 'Also it is the wrong kind of file.', 'Also it is locked.', 'Also page 1 is blank.', 'Also it is a copy.']) {
      expect(checkReword(base + ' ' + extra, r).ok, extra).toBe(false);
    }
  });
  it('refuses a reason "missing" when nothing is missing', async () => {
    const r = await testRequest([{ name: 'id-front.jpg', bytes: jpg(blurredPhoto(5, 5)) }], [HARLOW_SLOTS[0]], ctx());
    expect(checkReword('id-front.jpg is blurred. We are also missing a document.', r).ok).toBe(false);
  });
  it('refuses any reword when there is nothing to send again', async () => {
    const r = await testRequest([{ name: 'id-back.jpg', bytes: jpg(sharpPhoto(6)) }], [HARLOW_SLOTS[1]], ctx());
    expect(buildMessage(r)).toBeNull();
    expect(checkReword('Thanks, everything is done.', r).ok).toBe(false);
    expect(checkReword('Please send id-back.jpg again.', r).ok).toBe(false);
  });
});

describe('a single word is enough when it is the only clue', () => {
  it('matches "passport" in the text', () => {
    expect(proposeSlot('scan0042.pdf', 'PASSPORT SURNAME: OKAFOR', HARLOW_SLOTS)?.slotId).toBe('id-front');
  });
  it('matches "contract" in the text', () => {
    expect(proposeSlot('scan0043.pdf', 'THIS CONTRACT IS BETWEEN', HARLOW_SLOTS)?.slotId).toBe('contract');
  });
  it('does not double count overlapping keywords of one slot', () => {
    const slots = [
      { id: 'a', name: 'A', required: true, kinds: ['pdf' as const], keywords: ['utility bill', 'utility'] },
      { id: 'b', name: 'B', required: true, kinds: ['pdf' as const], keywords: ['statement', 'account'] },
    ];
    // A has one clue (a phrase and its own word). B has two real clues. B must win.
    expect(proposeSlot('x.pdf', 'utility bill statement account', slots)?.slotId).toBe('b');
  });
  it('still leaves a tie unsorted', () => {
    const slots = [
      { id: 'a', name: 'A', required: true, kinds: ['pdf' as const], keywords: ['alpha'] },
      { id: 'b', name: 'B', required: true, kinds: ['pdf' as const], keywords: ['beta'] },
    ];
    expect(proposeSlot('x.pdf', 'alpha beta', slots)).toBeNull();
  });
});

describe('the grey scan test asserts that T4 ran and passed', () => {
  it('has exactly one T4 and it passes', async () => {
    const r = await testPdf(lib, scanPdf(greyScan()), S);
    expect(t(r, 'T4')).toHaveLength(1);
    expect(t(r, 'T4')[0].status).toBe('pass');
  });
});

describe('each sign of "saved again" on its own', () => {
  const same = pdfDate('2026-11-01T10:00:00Z');
  it('an extra end of file mark with a Prev entry, with the same dates', async () => {
    const bytes = buildPdf({ pages: [{ lines: LINES }], info: { Producer: 'A', CreationDate: same, ModDate: same }, update: { info: { Producer: 'B', CreationDate: same, ModDate: same } } });
    const r = await testPdf(lib, bytes, S);
    expect(t(r, 'T9')[0].info).toBe('Saved again after it was made (last tool: B)');
  });
  it('a later change date, with a single end of file mark', async () => {
    const bytes = buildPdf({ pages: [{ lines: LINES }], info: { Producer: 'A', CreationDate: same, ModDate: pdfDate('2026-11-03T10:30:00Z') } });
    const r = await testPdf(lib, bytes, S);
    expect(t(r, 'T9')[0].info).toBe('Saved again 2 days after it was made (last tool: A)');
  });
});

describe('a file too large for the server keeps its own kind and tests', () => {
  it('lists the PDF tests for a PDF, the photo tests for a photo, T10 for the rest', () => {
    const ids = (n: string) => tooLargeReport(n, 40_000_000).results.map((r) => r.id);
    expect(ids('big.pdf')).toEqual(['T1', 'T2', 'T3', 'T4', 'T9']);
    expect(ids('big.jpg')).toEqual(['T5', 'T6', 'T8']);
    expect(ids('big.PNG')).toEqual(['T5', 'T6', 'T8']);
    expect(ids('big.zip')).toEqual(['T10']);
    expect(tooLargeReport('big.pdf', 40_000_000).kind).toBe('pdf');
    expect(tooLargeReport('big.jpg', 40_000_000).kind).toBe('jpeg');
  });
});

describe('the same photo twice gives one reason, and a near copy is caught in a request', () => {
  it('fails only T7 for exact bytes', async () => {
    const b = jpg(sharpPhoto(31));
    const r = await testRequest([{ name: 'id-front.jpg', bytes: b }, { name: 'id-back.jpg', bytes: b }], HARLOW_SLOTS, ctx());
    const back = r.files.find((f) => f.name === 'id-back.jpg')!;
    expect(back.failures.map((f) => f.id)).toEqual(['T7']);
    expect(buildMessage(r)!.match(/id-back\.jpg:/g)).toHaveLength(1);
    expect(buildMessage(r)).not.toContain('Almost the same');
  });
  it('catches a cropped, recompressed copy as T8', async () => {
    const base = sharpPhoto(32);
    const copy = crop(base, 24, 18, 1152, 864);
    const r = await testRequest([{ name: 'id-front.jpg', bytes: jpg(base) }, { name: 'id-back.jpg', bytes: jpg(copy, 60) }], HARLOW_SLOTS, ctx());
    const back = r.files.find((f) => f.name === 'id-back.jpg')!;
    expect(back.failures.map((f) => f.id)).toEqual(['T8']);
    void dHash;
  });
});

describe('the number line counts required slots only and says what was not tested', () => {
  it('leaves out the failures of an optional slot', async () => {
    const slots = HARLOW_SLOTS.map((s) => (s.id === 'contract' ? { ...s, required: false } : s));
    const files = [{ name: 'contract.pdf', bytes: buildPdf({ pages: [{ lines: LINES }], userPassword: 'x' }) }];
    const r = await testRequest(files, slots, ctx());
    expect(summaryLine(r)).not.toContain('locked');
    expect(summaryLine(r)).toBe('5 documents needed. 0 pass. 5 documents are missing.');
  });
  it('says how many files were not tested', async () => {
    const files = Array.from({ length: 23 }, (_, i) => ({ name: `f${i}.txt`, bytes: new TextEncoder().encode('x') }));
    const r = await testRequest(files, HARLOW_SLOTS, ctx());
    expect(summaryLine(r)).toContain('3 files were not checked (20 files a run).');
  });
  it('says "1 passes" correctly', async () => {
    const r = await testRequest([{ name: 'id-back.jpg', bytes: jpg(sharpPhoto(6)) }], HARLOW_SLOTS, ctx());
    expect(summaryLine(r)).toMatch(/^6 documents needed\. 1 passes\./);
  });
});

describe('slot limits are tested and a wrong kind has its own words', () => {
  it('fails a PDF with too few pages for its slot', async () => {
    const slots = [{ id: 'bank', name: 'Bank letter', required: true, kinds: ['pdf' as const], minPages: 2, keywords: ['bank'] }];
    const r = await testRequest([{ name: 'bank.pdf', bytes: textPdf(1) }], slots, ctx());
    expect(r.slots[0].status).toBe('fail');
    expect(r.slots[0].reasons).toEqual(['1 page; this document needs 2 or more']);
    expect(summaryLine(r)).toContain('One file has too few pages.');
  });
  it('fails a photo in a PDF only slot, in plain words', async () => {
    const slots = [{ id: 'contract', name: 'Contract', required: true, kinds: ['pdf' as const], keywords: ['contract'] }];
    const r = await testRequest([{ name: 'contract.jpg', bytes: jpg(sharpPhoto(7)) }], slots, ctx());
    expect(r.slots[0].status).toBe('fail');
    expect(r.slots[0].reasons).toEqual(['This document needs a PDF, not a photo']);
    expect(summaryLine(r)).toContain('One file is the wrong kind for its slot.');
    expect(summaryLine(r)).not.toContain('a kind we cannot test');
  });
});

describe('pdf.js page memory is released on every path', () => {
  it('calls cleanup for a text page too', async () => {
    let cleaned = 0;
    const real = lib;
    const wrapped = {
      ...real,
      getDocument: (o: any) => {
        const task = real.getDocument(o);
        const p = task.promise.then((doc: any) => {
          const getPage = doc.getPage.bind(doc);
          doc.getPage = async (n: number) => {
            const page = await getPage(n);
            const cleanup = page.cleanup.bind(page);
            page.cleanup = () => { cleaned++; return cleanup(); };
            return page;
          };
          return doc;
        });
        return { promise: p };
      },
    };
    await testPdf(wrapped, textPdf(3), S);
    expect(cleaned).toBe(3);
  });
});
void blankScan;
