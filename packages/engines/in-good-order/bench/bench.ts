// Run: npx vite-node packages/engines/in-good-order/bench/bench.ts [--write]
// Prints the wrong calls for each default and for other values, and writes docs/reports/in-good-order/bench.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildBench } from '../fixtures/bench';
import { DEFAULT_SETTINGS, dHash, hamming, testFile } from '../src/index';
import { decodeImage } from '../src/decode';
import type { FileReport, Seen } from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const write = process.argv.includes('--write');

const cases = buildBench();
const lines: string[] = [];
const out = (s = '') => {
  lines.push(s);
  console.log(s);
};

async function main() {
  if (write) {
    const dir = join(here, 'files');
    mkdirSync(dir, { recursive: true });
    for (const c of cases) writeFileSync(join(dir, c.name), c.bytes);
  }
  const ctx = { pdfjs, settings: DEFAULT_SETTINGS, seen: [] as Seen[], decode: decodeImage };
  const reports = new Map<string, FileReport>();
  for (const c of cases) reports.set(c.name, await testFile({ name: c.name, bytes: c.bytes }, ctx));

  const groups = new Map<string, number>();
  for (const c of cases) groups.set(c.group, (groups.get(c.group) ?? 0) + 1);
  out('# In Good Order: the threshold bench');
  out();
  out(`Files: ${cases.length}. All drawn or written by our own script. No real person's data.`);
  out();
  out('| Group | Files |');
  out('| --- | --- |');
  for (const [g, n] of groups) out(`| ${g} | ${n} |`);
  out();

  const res = (n: string, id: string) => reports.get(n)!.results.filter((r) => r.id === id);

  // T5: blur
  const scoredPhotos = cases.filter((c) => c.truth.blurred !== undefined && c.truth.blurred !== 'borderline' && !c.truth.corrupt);
  const variance = (n: string) => Number(res(n, 'T5')[0]?.data?.variance);
  out('## T5 blur (Laplacian variance, picture scaled to 1000 px on its long side)');
  out();
  const sharpV = scoredPhotos.filter((c) => c.truth.blurred === false).map((c) => variance(c.name)).sort((a, b) => a - b);
  const blurV = scoredPhotos.filter((c) => c.truth.blurred === true).map((c) => variance(c.name)).sort((a, b) => a - b);
  out(`Readable photos: ${sharpV.length}, variance from ${sharpV[0]} to ${sharpV[sharpV.length - 1]}.  `);
  out(`Unreadable photos: ${blurV.length}, variance from ${blurV[0]} to ${blurV[blurV.length - 1]}.`);
  out();
  out('| Threshold | Good photos called blurred | Blurred photos let through | Wrong calls |');
  out('| --- | --- | --- | --- |');
  for (const t of [5, 10, 15, 20, 25, 30, 40, 60, 80, 100, 150]) {
    const fp = sharpV.filter((v) => v < t).length;
    const fn = blurV.filter((v) => v >= t).length;
    out(`| ${t}${t === DEFAULT_SETTINGS.blurMinVariance ? ' (default)' : ''} | ${fp} | ${fn} | ${fp + fn} |`);
  }
  out();
  const border = cases.filter((c) => c.truth.blurred === 'borderline').map((c) => variance(c.name));
  out(`Borderline photos (not scored): variance ${border.join(', ')}.`);
  out();

  // T4: blank
  out('## T4 blank page (share of pixels that differ from the page background)');
  out();
  const pageResults = cases.filter((c) => c.truth.blankPages !== undefined || c.group === 'pdf scan' || c.group === 'pdf text' || c.group === 'pdf saved again' || c.group === 'pdf saved once');
  const blankShares: number[] = [];
  const fullShares: number[] = [];
  let textCalls = 0;
  let textWrong = 0;
  for (const c of pageResults) {
    const truth = c.truth.blankPages ?? [];
    for (const r of res(c.name, 'T4')) {
      const isBlank = truth.includes(r.page ?? 0);
      const share = r.data?.inkShare;
      if (typeof share === 'number') (isBlank ? blankShares : fullShares).push(share);
      else {
        textCalls++;
        if ((r.status === 'fail') !== isBlank) textWrong++;
      }
    }
  }
  // Blank pages without ink share are those of no-image PDFs: judged by "no text, no drawing".
  const emptyPageFails = cases.filter((c) => c.truth.blankPages && c.group === 'pdf blank page').flatMap((c) => res(c.name, 'T4').filter((r) => (c.truth.blankPages ?? []).includes(r.page ?? 0)));
  const emptyCaught = emptyPageFails.filter((r) => r.status === 'fail').length;
  out(`Pages with text or no picture: ${textCalls} judged, ${textWrong} wrong. Blank pages with no content at all: ${emptyCaught} of ${emptyPageFails.length} caught.`);
  out();
  blankShares.sort((a, b) => a - b);
  fullShares.sort((a, b) => a - b);
  out(`Blank scans: ${blankShares.length}, ink share from ${blankShares[0]} to ${blankShares[blankShares.length - 1]}.  `);
  out(`Scans with content: ${fullShares.length}, ink share from ${fullShares[0]} to ${fullShares[fullShares.length - 1]}.`);
  out();
  out('| Threshold | Full scans called blank | Blank scans let through | Wrong calls |');
  out('| --- | --- | --- | --- |');
  for (const t of [0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02]) {
    const fp = fullShares.filter((v) => v < t).length;
    const fn = blankShares.filter((v) => v >= t).length;
    out(`| ${t}${t === DEFAULT_SETTINGS.blankInkShare ? ' (default)' : ''} | ${fp} | ${fn} | ${fp + fn} |`);
  }
  out();

  // T8: near copy
  out('## T8 nearly the same picture (bits that differ, of 256)');
  out();
  const base = cases.find((c) => c.name === 'original-front.jpg')!;
  const baseHash = dHash((await decodeImage(base.bytes))!);
  const copyD: number[] = [];
  const otherD: number[] = [];
  for (const c of cases) {
    if (c.truth.copyOf === 'original-front.jpg') copyD.push(hamming(baseHash, dHash((await decodeImage(c.bytes))!)));
    if (c.truth.differentFrom?.includes('original-front.jpg')) otherD.push(hamming(baseHash, dHash((await decodeImage(c.bytes))!)));
  }
  copyD.sort((a, b) => a - b);
  otherD.sort((a, b) => a - b);
  out(`Copies (${copyD.length}): ${copyD.join(', ')} bits.  `);
  out(`Other pages of the same kind of form (${otherD.length}): ${otherD.join(', ')} bits.`);
  out();
  out('| Threshold (bits) | Copies missed | Other pages called copies | Wrong calls |');
  out('| --- | --- | --- | --- |');
  for (const t of [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]) {
    const fn = copyD.filter((d) => d > t).length;
    const fp = otherD.filter((d) => d <= t).length;
    out(`| ${t}${t === DEFAULT_SETTINGS.nearCopyMaxBits ? ' (default)' : ''} | ${fn} | ${fp} | ${fn + fp} |`);
  }
  out();

  // Everything else, end to end with the defaults
  out('## All the tests together, with the defaults');
  out();
  const wrong: string[] = [];
  const status = (n: string, id: string) => res(n, id).map((r) => r.status);
  let judged = 0;
  const check = (name: string, label: string, ok: boolean) => {
    judged++;
    if (!ok) wrong.push(`${name}: ${label}`);
  };
  for (const c of cases) {
    const t = c.truth;
    if (t.locked !== undefined) check(c.name, 'locked', status(c.name, 'T2').includes('fail') === t.locked);
    if (t.corrupt) check(c.name, 'broken file fails to open', status(c.name, 'T1').includes('fail'));
    else if (c.group.startsWith('pdf') || c.group.startsWith('photo') || c.group.startsWith('copy') || c.group.startsWith('look')) {
      if (!t.locked) check(c.name, 'opens', !status(c.name, 'T1').includes('fail'));
    }
    if (t.small !== undefined) check(c.name, 'small', status(c.name, 'T6').includes('fail') === t.small);
    else if (c.group.startsWith('photo') && !t.corrupt) check(c.name, 'size ok', !status(c.name, 'T6').includes('fail'));
    if (t.blurred !== undefined && t.blurred !== 'borderline' && (c.group.startsWith('photo') || c.group.startsWith('pdf scan')) && !t.small) check(c.name, 'blur', status(c.name, 'T5').includes('fail') === t.blurred);
    if (t.cannotTell) check(c.name, 'a page with only a background fill is not called content', !status(c.name, 'T4').includes('pass'));
    if (t.unknownKind) check(c.name, 'unknown kind', status(c.name, 'T10').includes('fail'));
    else check(c.name, 'known kind', !status(c.name, 'T10').includes('fail'));
    if (t.savedAgain !== undefined) check(c.name, 'saved again sign', !!reports.get(c.name)!.infos.length === t.savedAgain);
    if (t.blankPages !== undefined && !t.cannotTell) {
      const failedPages = res(c.name, 'T4').filter((r) => r.status === 'fail').map((r) => r.page);
      check(c.name, 'blank pages found', JSON.stringify(failedPages) === JSON.stringify(t.blankPages));
    }
  }
  out(`Calls judged: ${judged}. Wrong: ${wrong.length}.`);
  for (const w of wrong) out(`- wrong: ${w}`);
  out();
  out('Limits of this bench: the files are drawn by script. A real phone photo has glare, folds, a hand and a table. The thresholds are settings, and the admin page shows each score so a firm can move them.');
  if (write || process.argv.includes('--report')) {
    const summary = {
      files: cases.length, judged, wrong: wrong.length,
      readableMin: sharpV[0], readableMax: Math.round(sharpV[sharpV.length - 1]),
      blurredMin: blurV[0], blurredMax: blurV[blurV.length - 1],
      blankMax: blankShares[blankShares.length - 1], contentMin: fullShares[0],
      copyMax: copyD[copyD.length - 1], otherMin: otherD[0],
    };
    const uiDir = join(repo, 'apps/in-good-order/static/ui/src');
    mkdirSync(uiDir, { recursive: true });
    writeFileSync(join(uiDir, 'bench-summary.json'), JSON.stringify(summary, null, 2) + '\n');
    const dir = join(repo, 'docs/reports/in-good-order');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'bench.md'), lines.join('\n') + '\n');
  }
}
main();
