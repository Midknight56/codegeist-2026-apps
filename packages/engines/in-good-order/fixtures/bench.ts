// The threshold bench: more than 60 files that we draw and write ourselves. No real person's data.
import { addNoise, applyShade, brighten, crop, drawDocument, newImage, resize, rng } from './draw';
import { encodeJpeg, encodePng } from './codec';
import { buildPdf, pdfDate } from './pdfwriter';
import type { RawImage } from '../src/types';

export interface Truth {
  /** A photo or scan that a person cannot read (true) or can (false). 'borderline' is not scored. */
  blurred?: boolean | 'borderline';
  small?: boolean;
  /** Pages (from 1) that are blank. */
  blankPages?: number[];
  locked?: boolean;
  corrupt?: boolean;
  /** The server side cannot tell (a page with a little drawing and nothing else); the browser decides. */
  cannotTell?: boolean;
  unknownKind?: boolean;
  savedAgain?: boolean;
  /** Name of a file this one is nearly or exactly the same as. */
  copyOf?: string;
  /** Names of files this one only looks like (same form, other values). */
  differentFrom?: string[];
}

export interface BenchCase {
  name: string;
  bytes: Uint8Array;
  group: string;
  truth: Truth;
}

const WORDS = ['ACCOUNT', 'STATEMENT', 'PAYMENT', 'INVOICE', 'TENANT', 'LANDLORD', 'EMPLOYER', 'POLICY', 'CLAIM', 'REFERENCE', 'SUPPLIER', 'BALANCE', 'ADDRESS', 'PERIOD', 'TOTAL', 'SIGNED', 'DATE', 'AMOUNT', 'NUMBER', 'HOLDER'];
const NAMES = ['NORTHBRIDGE', 'LAKESIDE', 'HARBOUR', 'MAPLE', 'CEDAR', 'RIDGELINE', 'COPPER', 'WILLOW', 'TIDEWATER', 'GRANITE'];

function textLines(seed: number, n = 8): string[] {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const out = [`${pick(NAMES)} ${pick(WORDS)} ${pick(WORDS)}`];
  for (let i = 1; i < n; i++) {
    out.push(`${pick(WORDS)}: ${pick(NAMES)} ${Math.floor(r() * 90000 + 1000)}.${Math.floor(r() * 90 + 10)}`);
  }
  return out;
}

const info = (extra: Record<string, string> = {}) => ({
  Producer: 'Plain Writer',
  CreationDate: pdfDate('2026-11-01T10:00:00Z'),
  ModDate: pdfDate('2026-11-01T10:00:00Z'),
  ...extra,
});

export function buildBench(): BenchCase[] {
  const cases: BenchCase[] = [];
  const add = (c: BenchCase) => cases.push(c);
  const r = rng(2026);

  // 1. Photos that can be read: varied text size, shade, noise, size and JPEG quality.
  const readable: [number, number, number, number, number][] = [
    // scale, blur, w, h, quality
    [3, 0.8, 1000, 750, 80], [4, 0.8, 1200, 900, 85], [5, 1.0, 1600, 1200, 85], [6, 1.2, 2000, 1500, 80],
    [4, 1.5, 1200, 900, 75], [3, 1.0, 1100, 800, 70], [5, 0.8, 1400, 1000, 90], [4, 1.2, 900, 1200, 85],
    [6, 1.5, 1800, 1300, 75], [3, 0.8, 1300, 1000, 65], [4, 1.0, 1200, 900, 60], [5, 1.5, 1500, 1100, 80],
  ];
  readable.forEach(([scale, blur, w, h, q], i) => {
    const img = drawDocument({ width: w, height: h, lines: textLines(100 + i), scale, blur, noise: 3, shade: 0.1 + (i % 4) * 0.08, seed: 100 + i,
      bg: i % 3 === 0 ? [236, 232, 220] : [250, 250, 248] });
    add({ name: `photo-sharp-${String(i + 1).padStart(2, '0')}.jpg`, bytes: encodeJpeg(img, q), group: 'photo readable', truth: { blurred: false } });
  });
  // PNG screenshots, sharp.
  for (let i = 0; i < 3; i++) {
    const img = drawDocument({ width: 1000, height: 1300, lines: textLines(150 + i), scale: 4, noise: 0, seed: 150 + i });
    add({ name: `screenshot-${i + 1}.png`, bytes: encodePng(img), group: 'photo readable', truth: { blurred: false } });
  }
  // 2. Photos that cannot be read.
  const sigmas = [3.5, 4, 4.5, 5, 6, 7, 5, 4, 6];
  sigmas.forEach((sg, i) => {
    const img = drawDocument({ width: i % 2 ? 1600 : 1200, height: i % 2 ? 1200 : 900, lines: textLines(200 + i), scale: i % 2 ? 5 : 4, blur: sg * (i % 2 ? 1.3 : 1), noise: 3, shade: 0.15, seed: 200 + i });
    add({ name: `photo-blurred-${String(i + 1).padStart(2, '0')}.jpg`, bytes: encodeJpeg(img, 80), group: 'photo blurred', truth: { blurred: true } });
  });
  // Borderline: reported, not scored.
  for (let i = 0; i < 3; i++) {
    const img = drawDocument({ width: 1200, height: 900, lines: textLines(250 + i), scale: 4, blur: 2.4 + i * 0.1, noise: 3, shade: 0.15, seed: 250 + i });
    add({ name: `photo-borderline-${i + 1}.jpg`, bytes: encodeJpeg(img, 80), group: 'photo borderline', truth: { blurred: 'borderline' } });
  }
  // 3. Small photos.
  for (const [w, h] of [[640, 480], [480, 640], [320, 240], [700, 500]] as const) {
    const img = drawDocument({ width: w, height: h, lines: textLines(w + h, 5), scale: 2, blur: 0.5, noise: 3, seed: w });
    add({ name: `photo-small-${w}x${h}.jpg`, bytes: encodeJpeg(img, 85), group: 'photo small', truth: { blurred: false, small: true } });
  }

  // 4. PDFs with text.
  for (let i = 0; i < 8; i++) {
    const pages = 1 + (i % 3);
    add({ name: `text-${i + 1}.pdf`, bytes: buildPdf({ pages: Array.from({ length: pages }, (_, p) => ({ lines: textLines(300 + i * 10 + p) })), info: info() }), group: 'pdf text', truth: {} });
  }
  // 5. PDFs with a blank page among full ones.
  [[1], [2], [3], [2, 4], [4], [1, 3]].forEach((blank, i) => {
    const total = Math.max(...blank) + 1 + (i % 2);
    const pages = Array.from({ length: total }, (_, p) => (blank.includes(p + 1) ? {} : { lines: textLines(400 + i * 10 + p) }));
    add({ name: `blank-page-${i + 1}.pdf`, bytes: buildPdf({ pages, info: info() }), group: 'pdf blank page', truth: { blankPages: blank } });
  });
  // 6. Scanned PDF pages: grey and white backgrounds, sharp.
  const scanBg: [number, number, number][] = [[200, 200, 198], [180, 178, 170], [255, 255, 255], [225, 225, 222], [150, 150, 150], [245, 243, 235]];
  scanBg.forEach((bg, i) => {
    const img = drawDocument({ width: 600, height: 850, lines: textLines(500 + i, 7), scale: 3, bg, ink: bg[0] < 160 ? [10, 10, 10] : [30, 30, 30], blur: 0.8, noise: 3, shade: i % 2 ? 0.1 : 0, seed: 500 + i });
    add({ name: `scan-content-${i + 1}.pdf`, bytes: buildPdf({ pages: [{ image: img }], info: info({ Producer: 'Scanner' }) }), group: 'pdf scan', truth: { blurred: false } });
  });
  // Blurred scanned pages (must fail T5), and one with a white scanner margin around grey paper that is blank.
  [3, 4, 5, 6].forEach((blur, i) => {
    const img = drawDocument({ width: 600, height: 850, lines: textLines(540 + i, 7), scale: 3, bg: scanBg[i % scanBg.length], blur, noise: 3, seed: 540 + i });
    add({ name: `scan-blurred-${i + 1}.pdf`, bytes: buildPdf({ pages: [{ image: img }], info: info({ Producer: 'Scanner' }) }), group: 'pdf scan blurred', truth: { blurred: true } });
  });
  // A light page: a single short line on a scan (must not read as blank).
  add({ name: 'scan-one-line.pdf', bytes: buildPdf({ pages: [{ image: drawDocument({ width: 600, height: 850, lines: ['SIGNED: S RIVERA 2026-11-01'], scale: 3, bg: [230, 230, 228], noise: 3, seed: 560 }) }], info: info({ Producer: 'Scanner' }) }), group: 'pdf scan', truth: {} });
  // 7. Blank scanned pages with noise, shade, a hand mark of dust.
  [[235, 235, 233, 5, 0.1], [255, 255, 255, 2, 0], [210, 210, 208, 6, 0.2], [190, 188, 180, 4, 0.15], [245, 245, 240, 7, 0.05], [225, 225, 225, 3, 0]].forEach(([a, b, c, noise, shade], i) => {
    const img = newImage(600, 850, [a, b, c]);
    const rnd = rng(600 + i);
    applyShade(img, shade);
    addNoise(img, noise, rnd);
    add({ name: `scan-blank-${i + 1}.pdf`, bytes: buildPdf({ pages: [{ image: img }], info: info({ Producer: 'Scanner' }) }), group: 'pdf blank scan', truth: { blankPages: [1] } });
  });
  // A blank grey scan inside a pure white margin.
  {
    const img = newImage(600, 850, [255, 255, 255]);
    for (let y = 40; y < 810; y++) for (let x = 40; x < 560; x++) {
      const i = (y * 600 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 200;
    }
    addNoise(img, 3, rng(650));
    add({ name: 'scan-blank-margin.pdf', bytes: buildPdf({ pages: [{ image: img }], info: info({ Producer: 'Scanner' }) }), group: 'pdf blank scan', truth: { blankPages: [1] } });
  }
  // A page with only a white background fill (blank), and a page of drawn boxes with no text (content).
  add({ name: 'blank-background-fill.pdf', bytes: buildPdf({ pages: [{ greyBackground: true }], info: info() }), group: 'pdf blank page', truth: { blankPages: [1], cannotTell: true } });
  add({ name: 'boxes-form.pdf', bytes: buildPdf({ pages: [{ boxes: 30 }], info: info() }), group: 'pdf text', truth: {} });
  // 8. Locked PDFs.
  for (let i = 0; i < 4; i++) {
    add({ name: `locked-${i + 1}.pdf`, bytes: buildPdf({ pages: [{ lines: textLines(700 + i) }], userPassword: `pass-${i}-word`, info: info() }), group: 'pdf locked', truth: { locked: true } });
  }
  // 9. Broken PDFs.
  const good = buildPdf({ pages: [{ lines: textLines(800) }, { lines: textLines(801) }], info: info() });
  add({ name: 'broken-cut-1.pdf', bytes: good.slice(0, Math.floor(good.length * 0.35)), group: 'pdf broken', truth: { corrupt: true } });
  add({ name: 'broken-cut-2.pdf', bytes: good.slice(0, 160), group: 'pdf broken', truth: { corrupt: true } });
  add({ name: 'broken-garbage.pdf', bytes: new TextEncoder().encode('%PDF-1.4\n' + 'garbage '.repeat(200)), group: 'pdf broken', truth: { corrupt: true } });
  const brokenJpg = encodeJpeg(drawDocument({ width: 1200, height: 900, lines: textLines(810), scale: 4, blur: 0.8, noise: 3, seed: 810 }), 85);
  add({ name: 'broken-cut.jpg', bytes: brokenJpg.slice(0, 400), group: 'photo broken', truth: { corrupt: true } });
  // 10. Saved again, and saved once.
  for (let i = 0; i < 3; i++) {
    add({ name: `saved-again-${i + 1}.pdf`, bytes: buildPdf({ pages: [{ lines: textLines(900 + i) }], info: info(), update: { info: info({ Producer: `Editor ${i + 3}`, ModDate: pdfDate(`2026-11-0${3 + i}T09:00:00Z`) }) } }), group: 'pdf saved again', truth: { savedAgain: true } });
  }
  for (let i = 0; i < 3; i++) {
    add({ name: `saved-once-${i + 1}.pdf`, bytes: buildPdf({ pages: [{ lines: textLines(950 + i) }], info: info() }), group: 'pdf saved once', truth: { savedAgain: false } });
  }
  // 11. Other kinds.
  add({ name: 'notes.txt', bytes: new TextEncoder().encode('just some text'), group: 'other kind', truth: { unknownKind: true } });
  add({ name: 'letter.docx', bytes: new Uint8Array([0x50, 0x4b, 3, 4, ...Array.from({ length: 200 }, () => Math.floor(r() * 256))]), group: 'other kind', truth: { unknownKind: true } });
  add({ name: 'empty.pdf', bytes: new Uint8Array(0), group: 'other kind', truth: { unknownKind: true } });

  // 12. Copies and look-alikes of one page.
  const baseImg = drawDocument({ width: 1200, height: 900, lines: textLines(1000), scale: 4, blur: 0.8, noise: 3, shade: 0.2, seed: 1000 });
  add({ name: 'original-front.jpg', bytes: encodeJpeg(baseImg, 85), group: 'copy base', truth: {} });
  add({ name: 'copy-exact.jpg', bytes: encodeJpeg(baseImg, 85), group: 'copy', truth: { copyOf: 'original-front.jpg' } });
  add({ name: 'copy-recompressed.jpg', bytes: encodeJpeg(baseImg, 45), group: 'copy', truth: { copyOf: 'original-front.jpg' } });
  add({ name: 'copy-cropped.jpg', bytes: encodeJpeg(crop(baseImg, 24, 18, 1152, 864), 85), group: 'copy', truth: { copyOf: 'original-front.jpg' } });
  add({ name: 'copy-resized.jpg', bytes: encodeJpeg(resize(baseImg, 900, 675), 85), group: 'copy', truth: { copyOf: 'original-front.jpg' } });
  add({ name: 'copy-brighter.jpg', bytes: encodeJpeg(brighten(baseImg, 1.06), 85), group: 'copy', truth: { copyOf: 'original-front.jpg' } });
  add({ name: 'copy-new-photo.jpg', bytes: encodeJpeg(drawDocument({ width: 1200, height: 900, lines: textLines(1000), scale: 4, blur: 1.0, noise: 3, shade: 0.25, seed: 1001 }), 85), group: 'copy', truth: { copyOf: 'original-front.jpg' } });
  // Other pages: the same kind of form with other values, and a different form.
  for (let i = 0; i < 4; i++) {
    add({ name: `other-page-${i + 1}.jpg`, bytes: encodeJpeg(drawDocument({ width: 1200, height: 900, lines: textLines(1100 + i), scale: 4, blur: 0.8, noise: 3, shade: 0.2, seed: 1100 + i }), 85), group: 'look-alike', truth: { differentFrom: ['original-front.jpg'] } });
  }
  return cases;
}
