// A second request type: "Report a car accident", with other documents and other ways to fail. The same checks, the same message guard.
import { beforeAll, describe, expect, it } from 'vitest';
import { CLAIM_SLOTS, DEFAULT_SETTINGS, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { claimCleanFiles, claimFiles } from '../fixtures/claim';
import { pdfjs } from './helpers';

const run = async (files: { name: string; bytes: Uint8Array }[]) => testRequest(files, CLAIM_SLOTS, { pdfjs: await pdfjs(), settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
const state = (r: Awaited<ReturnType<typeof run>>) => Object.fromEntries(r.slots.map((s) => [s.slotName, `${s.status}${s.reasons.length ? `: ${s.reasons.join('; ')}` : ''}`]));

describe('Report a car accident', () => {
  let report: Awaited<ReturnType<typeof run>>;
  beforeAll(async () => { report = await run(claimFiles()); }, 60_000);

  it('has its own four documents, each placed from its file name', () => {
    expect(report.slots.map((s) => [s.slotName, s.file])).toEqual([
      ['Claim form', 'claim-form.pdf'],
      ['Photo of the damage', 'damage-photo.jpg'],
      ['Repair estimate', 'repair-estimate.pdf'],
      ['Police report', 'police-report.pdf'],
    ]);
  });
  it('sends back what cannot be used, for reasons the Harlow account never meets', () => {
    expect(state(report)).toEqual({
      'Claim form': 'fail: 1 page; this document needs 2 or more',
      'Photo of the damage': expect.stringMatching(/^fail: Too small to read: 600 by 400/),
      'Repair estimate': 'pass',
      'Police report': expect.stringMatching(/^fail: .*(copy of another file|same file)/i),
    });
  });
  it('takes the copies that put it right', async () => {
    const files = [...claimFiles().filter((f) => f.name === 'repair-estimate.pdf'), ...claimCleanFiles()];
    expect(Object.values(state(await run(files)))).toEqual(['pass', 'pass', 'pass', 'pass']);
  });
  it('holds a reworded message to this request too', () => {
    const swapped = checkReword('Please resend claim-form.pdf: it is too small. The photo damage-photo.jpg has one page.', report);
    expect(swapped.ok).toBe(false);
    const faithful = checkReword('Please send again: claim-form.pdf has 1 page and needs 2 or more, damage-photo.jpg is too small to read (600 by 400), and police-report.pdf is a copy of another file.', report);
    expect(faithful).toEqual({ ok: true });
  });
});
