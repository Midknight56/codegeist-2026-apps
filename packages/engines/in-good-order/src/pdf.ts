import type { RawImage, Settings, TestResult } from './types';
import { testBlankImage, testSharp } from './image';

export interface PdfByteSigns {
  eofCount: number;
  prevCount: number;
  hasEncrypt: boolean;
  /** The two parts of the trailer ID differ in the last trailer. Read, but not used as a sign (not reliable). */
  idDiffers: boolean;
}

/** Signs read straight from the bytes (C5 to C7). */
export function inspectPdfBytes(bytes: Uint8Array): PdfByteSigns {
  const text = new TextDecoder('latin1').decode(bytes);
  const eofCount = (text.match(/%%EOF/g) ?? []).length;
  const prevCount = (text.match(/\/Prev\s+\d+/g) ?? []).length;
  const hasEncrypt = /\/Encrypt\s*(\d+\s+\d+\s+R|<<)/.test(text);
  let idDiffers = false;
  const ids = [...text.matchAll(/\/ID\s*\[\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\]/g)];
  if (ids.length) {
    const last = ids[ids.length - 1];
    idDiffers = last[1].toLowerCase() !== last[2].toLowerCase();
  }
  return { eofCount, prevCount, hasEncrypt, idDiffers };
}

export interface PdfTestOptions {
  /** Pretend image data cannot be read (used to test "cannot tell"). */
  noImages?: boolean;
  /** The browser draws a page to pixels (a real canvas). Used for pages with no text. */
  renderer?: (page: any, pageNumber: number) => Promise<RawImage | null>;
  /** The time a file may use for its blank page check. The pages not reached are said to need a person. */
  budgetMs?: number;
}

export interface PdfReport {
  results: TestResult[];
  pages?: number;
  /** Text of the first two pages, in memory only, for slot proposal. */
  textSample?: string;
}

const TOO_LARGE = 'Too large to check automatically: open and check this file by hand';

/**
 * Pages looked at for blanks, and the time they may take. A longer or slower file is said to need a person for the rest, so one huge file
 * cannot use up the time. On 484 real public PDFs a page took 4.7 ms on average; 79 of them (16%) had more than the old limit of 40 pages.
 */
export const MAX_PAGES_CHECKED = 200;
export const CHECK_TIME_MS = 10_000;

/** A page with at least this many paint operations and no text counts as drawn content (a form with boxes, a chart). */
export const DRAWING_OPS_FOR_CONTENT = 10;

/** T4 for a page we have pixels for, and T5 (blur) for the same pixels when the page is not blank. */
function pushImagePage(results: TestResult[], img: RawImage | null, s: Settings, p: number, missing: string): void {
  if (!img) {
    results.push({ id: 'T4', status: 'cannot', reason: missing, page: p });
    return;
  }
  const blank = testBlankImage(img, s, p);
  results.push(blank);
  if (blank.status === 'pass') results.push({ ...testSharp(img, s), page: p });
}

function parsePdfDate(s: unknown): number | null {
  if (typeof s !== 'string') return null;
  const m = s.match(/^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(Z|[+-]\d{2}'?\d{2}'?)?/);
  if (!m) return null;
  const [, y, mo = '01', d = '01', h = '00', mi = '00', se = '00', tz] = m;
  let t = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
  if (tz && tz !== 'Z') {
    const sign = tz[0] === '-' ? -1 : 1;
    const digits = tz.replace(/\D/g, '');
    t -= sign * (+digits.slice(0, 2) * 60 + +digits.slice(2, 4)) * 60000;
  }
  return t;
}

function fail(id: TestResult['id'], reason: string, page?: number): TestResult {
  return { id, status: 'fail', reason, ...(page ? { page } : {}) };
}
const cannot = (id: TestResult['id'], reason: string): TestResult => ({ id, status: 'cannot', reason });

/** Pixels of the biggest picture on a page, from pdf.js's own decoded objects. Null when it cannot be read. */
async function pagePicture(lib: any, page: any, ops: { fn: number[]; args: any[] }): Promise<{ img: RawImage | null; found: boolean }> {
  const OPS = lib.OPS;
  // A picture is kept under a name, or written into the page itself.
  const names: any[] = [];
  ops.fn.forEach((fn, i) => {
    if (fn === OPS.paintImageXObject || fn === OPS.paintJpegXObject || fn === OPS.paintInlineImageXObject) names.push(ops.args[i][0]);
  });
  if (names.length === 0) return { img: null, found: false };
  let best: RawImage | null = null;
  for (const name of names) {
    const obj: any = typeof name !== 'string' ? name : await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 4000);
      try {
        const store = name.startsWith('g_') ? page.commonObjs : page.objs;
        store.get(name, (o: any) => {
          clearTimeout(timer);
          resolve(o);
        });
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
    if (!obj || !obj.data) continue;
    const { width, height, data } = obj;
    const rgba = new Uint8ClampedArray(width * height * 4);
    const kind = obj.kind; // 1 grey 1 bit, 2 RGB 24 bit, 3 RGBA 32 bit
    if (kind === 3) rgba.set(data.subarray(0, rgba.length));
    else if (kind === 2) {
      for (let i = 0; i < width * height; i++) {
        rgba[i * 4] = data[i * 3];
        rgba[i * 4 + 1] = data[i * 3 + 1];
        rgba[i * 4 + 2] = data[i * 3 + 2];
        rgba[i * 4 + 3] = 255;
      }
    } else if (kind === 1) {
      const rowBytes = (width + 7) >> 3;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const bit = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
          const v = bit ? 255 : 0;
          const i = (y * width + x) * 4;
          rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
          rgba[i + 3] = 255;
        }
      }
    } else continue;
    const cand = { width, height, data: rgba };
    if (!best || cand.width * cand.height > best.width * best.height) best = cand;
  }
  return { img: best, found: true };
}

/**
 * T1 to T4 and T9 for a PDF, with pdf.js (Apache-2.0). `lib` is the pdf.js module, passed in so the same
 * code runs in the browser, in Node and in a Forge function.
 */
/** Text that is only a page number: "2", "- 2 -", "Page 2 of 3", "2 / 3". */
const PAGE_NUMBER_ONLY = /^[-–—|.\s]*(?:(?:page|pg\.?|p\.|seite|página|pagina)\s*)?\d{1,4}(?:\s*(?:of|\/|von|de|sur)\s*\d{1,4})?[-–—|.\s]*$/i;

export async function testPdf(
  lib: any,
  bytes: Uint8Array,
  s: Settings,
  slot: { minPages?: number } = {},
  opts: PdfTestOptions = {},
): Promise<PdfReport> {
  if (bytes.byteLength > s.maxServerBytes) {
    return {
      results: [cannot('T1', TOO_LARGE), cannot('T2', TOO_LARGE), cannot('T3', TOO_LARGE), cannot('T4', TOO_LARGE), cannot('T9', TOO_LARGE)],
    };
  }
  const signs = inspectPdfBytes(bytes);
  const results: TestResult[] = [];
  let doc: any;
  try {
    // pdf.js takes ownership of the buffer, so it gets a copy.
    const task = lib.getDocument({
      data: new Uint8Array(bytes),
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true,
      verbosity: 0,
    });
    doc = await task.promise;
  } catch (e: any) {
    const locked = e && (e.name === 'PasswordException' || /password/i.test(String(e.message)));
    if (locked) {
      results.push(cannot('T1', 'It is locked, so it could not be opened'));
      results.push(fail('T2', 'Locked with a password'));
    } else {
      results.push(fail('T1', 'This file does not open'));
      results.push(cannot('T2', 'The file did not open'));
    }
    results.push(cannot('T3', 'The file did not open'));
    results.push(cannot('T4', 'The file did not open'));
    results.push(signsOnly(signs));
    return { results };
  }

  results.push({ id: 'T1', status: 'pass', reason: 'Opens' });
  results.push({
    id: 'T2',
    status: 'pass',
    reason: signs.hasEncrypt ? 'Protected, but opens with no password' : 'Not locked',
  });

  const pages: number = doc.numPages;
  const least = slot.minPages ?? 1;
  results.push(
    pages < least
      ? fail('T3', `${pages} ${pages === 1 ? 'page' : 'pages'}; this document needs ${least} or more`)
      : { id: 'T3', status: 'pass', reason: `${pages} ${pages === 1 ? 'page' : 'pages'}`, data: { pages } },
  );

  // T4 page by page, and the text sample for slot proposal.
  let sample = '';
  const started = Date.now();
  const budget = opts.budgetMs ?? CHECK_TIME_MS;
  let reached = 0;
  for (let p = 1; p <= Math.min(pages, MAX_PAGES_CHECKED); p++) {
    if (p > 1 && Date.now() - started >= budget) break;
    reached = p;
    let page: any;
    try {
      page = await doc.getPage(p);
    } catch {
      results.push(cannot('T4', `Page ${p} could not be read`));
      continue;
    }
    try {
      const tc = await page.getTextContent();
      const text = tc.items.map((i: any) => i.str ?? '').join(' ').trim();
      if (p <= 2) sample += ' ' + text;
      // A page number is not content: a blank page of a numbered letter must still be seen as blank.
      if (text.length > 0 && !PAGE_NUMBER_ONLY.test(text.replace(/\s+/g, ' '))) {
        results.push({ id: 'T4', status: 'pass', reason: `Page ${p} has text`, page: p });
        continue;
      }
      if (opts.renderer) {
        const img = await opts.renderer(page, p);
        pushImagePage(results, img, s, p, `Page ${p} could not be drawn`);
        continue;
      }
      const opList = await page.getOperatorList();
      // pdf.js 6 folds every fill and stroke into one constructPath operation. One such operation can be a white background,
      // so a page with only a few of them cannot be told apart from a blank one without pixels.
      const OPS = lib.OPS;
      const paintOps = opList.fnArray.filter((fn: number) => fn === OPS.constructPath || fn === OPS.fill || fn === OPS.stroke || fn === OPS.eoFill || fn === OPS.fillStroke || fn === OPS.eoFillStroke).length;
      const pic = opts.noImages ? { img: null, found: true } : await pagePicture(lib, page, { fn: opList.fnArray, args: opList.argsArray });
      if (pic.found) {
        pushImagePage(results, pic.img, s, p, `Page ${p} is a picture that could not be read here`);
      } else if (paintOps >= DRAWING_OPS_FOR_CONTENT) {
        results.push({ id: 'T4', status: 'pass', reason: `Page ${p} has drawing`, page: p });
      } else if (paintOps > 0) {
        results.push({ ...cannot('T4', `Page ${p} has only a little drawing and no text: open and check this page by hand`), page: p });
      } else if (opList.fnArray.includes(OPS.transform)) {
        // The page moves and scales something into place, and pdf.js then drops it: a scanned picture it cannot decode (found on real
        // public PDFs: a full page CCITT scan). That is not a blank page, so a person is asked to look.
        results.push({ ...cannot('T4', `Page ${p} draws a picture that could not be read here: open and check this page by hand`), page: p });
      } else {
        results.push(fail('T4', `Page ${p} is blank`, p));
      }
    } finally {
      page.cleanup?.();
    }
  }

  if (reached < pages) results.push(cannot('T4', `Only the first ${reached} of ${pages} pages were checked for blanks: open and check the rest by hand`));

  // T9
  let meta: any = null;
  try {
    meta = await doc.getMetadata();
  } catch {
    meta = null;
  }
  const info = meta?.info ?? {};
  const created = parsePdfDate(info.CreationDate);
  const modified = parsePdfDate(info.ModDate);
  const days = created !== null && modified !== null ? Math.floor((modified - created) / 86400000) : null;
  // The second part of the trailer ID is not a reliable sign (proved on 6 Dec: files written once had it set). Only an
  // extra end of file mark with a Prev entry, or a later change date, count.
  const structural = signs.eofCount > 1 && signs.prevCount > 0;
  const later = days !== null && days >= s.savedAgainMinDays;
  const tool: string | undefined = info.Producer || info.Creator || undefined;
  const t9: TestResult = { id: 'T9', status: 'pass', reason: structural || later ? 'Saved again' : 'Saved once' };
  if (structural || later) {
    t9.info = `Saved again${later ? ` ${days} ${days === 1 ? 'day' : 'days'} after it was made` : ' after it was made'}${tool ? ` (last tool: ${tool})` : ''}`;
  }
  t9.data = { eofCount: signs.eofCount, prevCount: signs.prevCount };
  results.push(t9);
  try {
    await doc.destroy();
  } catch {
    /* ignore */
  }
  return { results, pages, textSample: sample.trim().slice(0, 2000) };
}

function signsOnly(signs: PdfByteSigns): TestResult {
  const structural = signs.eofCount > 1 && signs.prevCount > 0;
  return structural
    ? { id: 'T9', status: 'pass', reason: 'Saved again', info: 'Saved again after it was made' }
    : { id: 'T9', status: 'pass', reason: 'No signs read' };
}
