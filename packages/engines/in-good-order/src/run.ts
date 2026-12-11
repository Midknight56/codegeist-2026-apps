import type { FileReport, RawImage, Seen, Settings, Slot, Status, TestResult } from './types';
import { sniffKind, t10 } from './sniff';
import { readImageSize, testSharp, testSize } from './image';
import { dHash, sha256Hex, testNearPicture, testSameFile } from './hash';
import { testPdf, type PdfTestOptions } from './pdf';
import { proposeSlot } from './slots';
import { numberWord, plural } from './kit-local';

export interface FileInput {
  name: string;
  bytes: Uint8Array;
  /** Set (to the size in bytes) when the file was too large to download. Nothing is tested but its kind from the name. */
  tooLarge?: number;
  /** The file could not be downloaded this time. */
  unread?: boolean;
  /** What an earlier run found in this same file. Then the bytes are not needed. */
  known?: Measured;
}

/** What one file gives on its own: nothing that depends on the other files. It can be kept, so a file is read once. */
export interface Measured {
  kind: FileReport['kind'];
  bytes: number;
  sha256: string;
  phash?: string;
  pages?: number;
  results: TestResult[];
  /** The slot its name and words point to. The words themselves are never kept. */
  guess: string | null;
}

export interface RunContext {
  /** The pdf.js module. */
  pdfjs: any;
  settings: Settings;
  /** Files seen earlier on other requests (with requestKey). Files of this request are added by the run. */
  seen: Seen[];
  /** Picture decoder. The browser passes a canvas one. */
  decode: (bytes: Uint8Array) => Promise<RawImage | null>;
  pdfOptions?: PdfTestOptions;
  /** Told what each file gave on its own, by its place in the list. */
  onMeasured?: (index: number, measured: Measured) => void;
}

export const MAX_FILES_PER_RUN = 20;
/** The largest photo that is opened. 24.5 megapixels passes inside Forge at 1,024 MB; 48 runs it out of memory (10 Dec 2026). */
export const MAX_DECODE_PIXELS = 25_000_000;
const TOO_LARGE = 'Too large to check automatically: open and check this file by hand';
const UNREAD = 'This file could not be downloaded just now. Press "Check now" to try again.';

function verdictOf(results: TestResult[]): Status {
  if (results.some((r) => r.status === 'fail')) return 'fail';
  if (results.some((r) => r.status === 'cannot')) return 'cannot';
  return 'pass';
}

export function tooLargeReport(name: string, size: number, why: string = TOO_LARGE): FileReport {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const kind: FileReport['kind'] = ext === 'pdf' ? 'pdf' : ext === 'jpg' || ext === 'jpeg' ? 'jpeg' : ext === 'png' ? 'png' : ext === 'heic' || ext === 'heif' ? 'heic' : 'other';
  const ids: TestResult['id'][] = kind === 'pdf' ? ['T1', 'T2', 'T3', 'T4', 'T9'] : kind === 'other' ? ['T10'] : ['T5', 'T6', 'T8'];
  const results: TestResult[] = ids.map((id) => ({ id, status: 'cannot' as const, reason: why }));
  return { name, kind, bytes: size, sha256: '', results, verdict: 'cannot', failures: [], infos: [] };
}

/** Reads and checks one file by itself. */
async function measure(input: FileInput, ctx: RunContext): Promise<Omit<Measured, 'guess'> & { textSample?: string }> {
  const { bytes, name } = input;
  const s = ctx.settings;
  const kind = sniffKind(bytes);
  const sha256 = await sha256Hex(bytes);
  const results: TestResult[] = [t10(bytes, name)];
  let pages: number | undefined;
  let phash: string | undefined;
  let textSample: string | undefined;

  if (kind === 'pdf') {
    const rep = await testPdf(ctx.pdfjs, bytes, s, {}, ctx.pdfOptions);
    results.push(...rep.results);
    pages = rep.pages;
    textSample = rep.textSample;
  } else if (kind === 'heic') {
    // No decoder for this format runs here. Its size is in the file itself; whether it is sharp is for a person to see.
    const size = readImageSize(bytes);
    results.push(size ? testSize(size.width, size.height, s) : { id: 'T6', status: 'cannot', reason: 'Its size could not be read: open it and look' });
    results.push({ id: 'T5', status: 'cannot', reason: 'An iPhone photo: its sharpness is not measured, so open it and look' });
  } else if (kind === 'jpeg' || kind === 'png') {
    const size = readImageSize(bytes);
    const decode = ctx.decode;
    if (size) results.push(testSize(size.width, size.height, s));
    let img: RawImage | null = null;
    if (bytes.byteLength > s.maxServerBytes || (size && size.width * size.height > MAX_DECODE_PIXELS)) {
      results.push({ id: 'T5', status: 'cannot', reason: TOO_LARGE }, { id: 'T8', status: 'cannot', reason: TOO_LARGE });
      if (!size) results.push({ id: 'T6', status: 'cannot', reason: TOO_LARGE });
    } else {
      img = await decode(bytes);
      if (!img) {
        results.push({ id: 'T1', status: 'fail', reason: 'This file does not open' });
        results.push({ id: 'T5', status: 'cannot', reason: 'The file did not open' });
        if (!size) results.push({ id: 'T6', status: 'cannot', reason: 'The file did not open' });
        results.push({ id: 'T8', status: 'cannot', reason: 'The file did not open' });
      } else {
        if (!size) results.push(testSize(img.width, img.height, s));
        results.push(testSharp(img, s));
        phash = dHash(img);
      }
    }
  }
  return { kind, bytes: bytes.byteLength, sha256, phash, pages, results, textSample };
}

/** Adds what only the other files can say (the same file, nearly the same picture) and gives the verdict. */
function finish(name: string, m: Omit<Measured, 'guess'> & { textSample?: string }, seen: Seen[], s: Settings): FileReport {
  const same = testSameFile(m.sha256, seen);
  const results = [...m.results];
  // The same bytes are one reason (T7). Only a different file is asked whether it is nearly the same picture.
  if (m.phash) results.push(same.status === 'fail' ? { id: 'T8', status: 'pass', reason: 'Checked as the same file' } : testNearPicture(m.phash, seen, s));
  results.push(same);
  results.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const infos = results.map((r) => r.info).filter((x): x is string => !!x);
  return {
    name,
    kind: m.kind,
    bytes: m.bytes,
    sha256: m.sha256,
    phash: m.phash,
    pages: m.pages,
    results,
    verdict: verdictOf(results),
    failures: results.filter((r) => r.status === 'fail'),
    textSample: m.textSample,
    infos,
  };
}

export async function testFile(input: FileInput, ctx: RunContext, priorInRequest: Seen[] = []): Promise<FileReport> {
  if (input.unread) return tooLargeReport(input.name, input.bytes.length, UNREAD);
  if (input.tooLarge !== undefined) return tooLargeReport(input.name, input.tooLarge);
  return finish(input.name, input.known ?? (await measure(input, ctx)), [...ctx.seen, ...priorInRequest], ctx.settings);
}

export interface SlotResult {
  slotId: string;
  slotName: string;
  required: boolean;
  status: Status | 'empty';
  file?: string;
  reasons: string[];
  failures: TestResult[];
}

export interface RequestReport {
  files: FileReport[];
  slots: SlotResult[];
  /** Files with no slot. */
  unsorted: string[];
  notTested: number;
}

function slotChecks(file: FileReport, slot: Slot): TestResult[] {
  const extra: TestResult[] = [];
  const family = file.kind === 'pdf' ? 'pdf' : file.kind === 'jpeg' || file.kind === 'png' || file.kind === 'heic' ? 'image' : null;
  if (family && !slot.kinds.includes(family)) {
    extra.push({ id: 'T10', status: 'fail', reason: family === 'pdf' ? 'This document needs a photo, not a PDF' : 'This document needs a PDF, not a photo' });
  }
  if (slot.minPages && file.pages !== undefined && file.pages < slot.minPages) {
    extra.push({ id: 'T3', status: 'fail', reason: `${plural(file.pages, 'page')}; this document needs ${slot.minPages} or more` });
  }
  return extra;
}

/**
 * Tests the files of one request and sorts them into slots.
 * `assignments` holds moves an agent made by hand: file name to slot id, or null for "unsorted".
 */
export async function testRequest(
  files: FileInput[],
  slots: Slot[],
  ctx: RunContext,
  assignments: Record<string, string | null> = {},
): Promise<RequestReport> {
  const use = files.slice(0, MAX_FILES_PER_RUN);
  const reports: FileReport[] = [];
  const prior: Seen[] = [];
  const guesses: (string | null)[] = [];
  for (const [i, f] of use.entries()) {
    let r: FileReport;
    if (f.unread || f.tooLarge !== undefined) {
      r = await testFile(f, ctx, prior);
      guesses.push(proposeSlot(f.name, '', slots)?.slotId ?? null);
    } else {
      const m = f.known ?? (await measure(f, ctx));
      const guess = f.known ? f.known.guess : (proposeSlot(f.name, (m as { textSample?: string }).textSample ?? '', slots)?.slotId ?? null);
      r = finish(f.name, m, [...ctx.seen, ...prior], ctx.settings);
      guesses.push(guess);
      const { kind, bytes, sha256, phash, pages, results } = m;
      ctx.onMeasured?.(i, { kind, bytes, sha256, phash, pages, results, guess });
    }
    reports.push(r);
    // A file that already failed is not a model to copy: a clean photo of the same page is the right answer to it.
    if (r.verdict !== 'fail') prior.push({ name: r.name, sha256: r.sha256, phash: r.phash });
  }

  const byFile = new Map<string, string | null>();
  for (const [i, r] of reports.entries()) {
    const moved = assignments[r.name];
    byFile.set(r.name, moved !== undefined ? moved : guesses[i]);
  }

  // What the slot asks of a file belongs on the file too, so its own page never shows green for a document that is refused.
  for (const [i, r] of reports.entries()) {
    const slot = slots.find((s) => s.id === byFile.get(r.name));
    const extra = slot ? slotChecks(r, slot) : [];
    if (extra.length === 0) continue;
    const results = [...r.results.filter((x) => !(x.status === 'pass' && extra.some((e) => e.id === x.id))), ...extra].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
    reports[i] = { ...r, results, failures: results.filter((x) => x.status === 'fail'), verdict: 'fail' };
  }

  const slotResults: SlotResult[] = slots.map((slot) => {
    const mine = reports.filter((r) => byFile.get(r.name) === slot.id);
    if (mine.length === 0) {
      return { slotId: slot.id, slotName: slot.name, required: slot.required, status: 'empty', reasons: [], failures: [] };
    }
    // The newest first: a corrected copy speaks for the document, not the one it replaces.
    const evaluated = [...mine].reverse().map((file) => {
      const fails = file.failures;
      const status: Status = fails.length ? 'fail' : file.verdict;
      return { file, fails, status };
    });
    const chosen = evaluated.find((e) => e.status === 'pass') ?? evaluated.find((e) => e.status === 'fail') ?? evaluated[0];
    const reasons = [...new Set(chosen.fails.filter((f) => !(f.id === 'T1' && f.status === 'cannot')).map((f) => (f.page && !/page/i.test(f.reason) ? `${f.reason} (page ${f.page})` : f.reason)))];
    if (chosen.status === 'cannot') {
      const why = chosen.file.results.find((r) => r.status === 'cannot');
      if (why) reasons.push(why.reason);
    }
    return { slotId: slot.id, slotName: slot.name, required: slot.required, status: chosen.status, file: chosen.file.name, reasons, failures: chosen.fails };
  });

  const unsorted = reports.filter((r) => !byFile.get(r.name)).map((r) => r.name);
  return { files: reports, slots: slotResults, unsorted, notTested: files.length - use.length };
}

export type Category = 'missing' | 'blank' | 'locked' | 'open' | 'pages' | 'blurred' | 'small' | 'copy' | 'kind' | 'wrongkind' | 'cannot';

export function categoryOf(f: TestResult): Category {
  if (f.status === 'cannot') return 'cannot';
  switch (f.id) {
    case 'T1': return 'open';
    case 'T2': return 'locked';
    case 'T3': return 'pages';
    case 'T4': return 'blank';
    case 'T5': return 'blurred';
    case 'T6': return 'small';
    case 'T7':
    case 'T8': return 'copy';
    default: return f.reason.startsWith('This document needs') ? 'wrongkind' : 'kind';
  }
}

/** The sentence under the slots: "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred." */
export function summaryLine(r: RequestReport): string {
  if (r.slots.length === 0) return 'No document list is set for this request type.';
  const needed = r.slots.filter((s) => s.required);
  const pass = needed.filter((s) => s.status === 'pass').length;
  const parts: string[] = [`${needed.length} ${needed.length === 1 ? 'document' : 'documents'} needed. ${pass} pass${pass === 1 ? 'es' : ''}.`];
  const missing = needed.filter((s) => s.status === 'empty').length;
  if (missing) parts.push(`${missing} ${missing === 1 ? 'document is' : 'documents are'} missing.`);

  const counts: Record<string, number> = {};
  const blankPages: number[] = [];
  // Only the required slots count here, so the line never contradicts the number before it.
  for (const s of needed) {
    if (s.status === 'empty') continue;
    const seenCats = new Set<string>();
    for (const f of s.failures) {
      const c = categoryOf(f);
      if (c === 'blank') {
        if (f.page) blankPages.push(f.page);
        continue;
      }
      if (seenCats.has(c)) continue;
      seenCats.add(c);
      counts[c] = (counts[c] ?? 0) + 1;
    }
    if (s.status === 'cannot' && !seenCats.has('cannot')) counts.cannot = (counts.cannot ?? 0) + 1;
  }
  if (blankPages.length === 1) parts.push(`Page ${blankPages[0]} is blank.`);
  else if (blankPages.length > 1) parts.push(`${blankPages.length} pages are blank.`);
  const phrase = (n: number, one: string, many: string) => `${numberWord(n)} ${n === 1 ? one : many}`;
  if (counts.locked) parts.push(phrase(counts.locked, 'file is locked.', 'files are locked.'));
  if (counts.open) parts.push(phrase(counts.open, 'file does not open.', 'files do not open.'));
  if (counts.pages) parts.push(phrase(counts.pages, 'file has too few pages.', 'files have too few pages.'));
  if (counts.blurred) parts.push(phrase(counts.blurred, 'photo is too blurred.', 'photos are too blurred.'));
  if (counts.small) parts.push(phrase(counts.small, 'photo is too small.', 'photos are too small.'));
  if (counts.copy) parts.push(phrase(counts.copy, 'file is a copy of another.', 'files are copies of others.'));
  if (counts.wrongkind) parts.push(phrase(counts.wrongkind, 'file is the wrong kind for its slot.', 'files are the wrong kind for their slots.'));
  if (counts.kind) parts.push(phrase(counts.kind, 'file is a kind we cannot check.', 'files are a kind we cannot check.'));
  if (counts.cannot) parts.push(phrase(counts.cannot, 'file could not be checked here.', 'files could not be checked here.'));
  if (r.notTested > 0) parts.push(`${r.notTested} ${r.notTested === 1 ? 'file was' : 'files were'} not checked (${MAX_FILES_PER_RUN} files a run).`);
  return parts.join(' ');
}
