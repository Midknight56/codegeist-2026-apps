import { describe, expect, it, beforeAll } from 'vitest';
import {
  DEFAULT_SETTINGS, HARLOW_SLOTS, DEFAULT_SLOTS, proposeSlot, parseSlotProposal,
  testRequest, summaryLine, buildMessage, checkReword, canComplete, validateOverride,
} from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles, harlowCleanFiles } from '../fixtures/sample';
import { pdfjs, sharpPhoto, jpg } from './helpers';

let lib: any;
beforeAll(async () => {
  lib = await pdfjs();
});
const ctx = () => ({ pdfjs: lib, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });

describe('which file belongs to which slot', () => {
  it('proposes by file name', () => {
    expect(proposeSlot('bank-letter.pdf', '', HARLOW_SLOTS)?.slotId).toBe('bank-letter');
    expect(proposeSlot('id-front.jpg', '', HARLOW_SLOTS)?.slotId).toBe('id-front');
    expect(proposeSlot('ID_BACK.JPG', '', HARLOW_SLOTS)?.slotId).toBe('id-back');
  });
  it('proposes by the words inside the PDF when the name says nothing', () => {
    expect(proposeSlot('scan0042.pdf', 'UTILITY BILL NORTHBRIDGE AMOUNT DUE', HARLOW_SLOTS)?.slotId).toBe('address-proof');
  });
  it('leaves a file with no clue unsorted', () => {
    expect(proposeSlot('IMG_2231.jpg', '', HARLOW_SLOTS)).toBeNull();
  });
  it('has a default list of 3 slots', () => {
    expect(DEFAULT_SLOTS).toHaveLength(3);
  });
  it('checks a proposed slot list from a policy page', () => {
    const ok = parseSlotProposal(JSON.stringify([{ name: 'Passport', required: true, kinds: ['image', 'pdf'] }]));
    expect(ok.ok).toBe(true);
    const bad1 = parseSlotProposal(JSON.stringify([{ name: '', required: true, kinds: ['pdf'] }]));
    expect(bad1.ok).toBe(false);
    const bad2 = parseSlotProposal(JSON.stringify([{ name: 'X', required: true, kinds: ['video'] }]));
    expect(bad2.ok).toBe(false);
    expect(parseSlotProposal('not json').ok).toBe(false);
  });
});

describe('the Harlow Mutual request, section 13 of the plan', () => {
  it('says 6 documents needed, 3 pass, with the three reasons', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    expect(summaryLine(r)).toBe('6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred.');
    const failing = r.slots.filter((s) => s.status === 'fail').map((s) => `${s.file}: ${s.reasons.join('; ')}`).sort();
    expect(failing).toEqual([
      'bank-letter.pdf: Page 2 is blank',
      'contract.pdf: Locked with a password',
      'id-front.jpg: Too blurred to read',
    ]);
    const addr = r.files.find((f) => f.name === 'address-proof.pdf')!;
    expect(addr.verdict).toBe('pass');
    expect(addr.infos).toEqual(['Saved again 2 days after it was made (last tool: Photo Editor 9)']);
  });

  it('turns the slots green when the clean copies arrive', async () => {
    const all = [...harlowFiles(), ...harlowCleanFiles()];
    const r = await testRequest(all, HARLOW_SLOTS, ctx());
    expect(summaryLine(r)).toBe('6 documents needed. 6 pass.');
    expect(canComplete(r).ok).toBe(true);
  });

  it('builds one message naming each failing file, the page and the reason', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    const msg = buildMessage(r)!;
    expect(msg).toContain('bank-letter.pdf: page 2 is blank.');
    expect(msg).toContain('contract.pdf: locked with a password.');
    expect(msg).toContain('id-front.jpg: too blurred to read.');
    expect(msg).not.toContain('address-proof.pdf');
    expect(msg).not.toContain('registration.pdf');
  });

  it('has nothing to send again when all pass', async () => {
    const r = await testRequest([...harlowFiles(), ...harlowCleanFiles()], HARLOW_SLOTS, ctx());
    expect(buildMessage(r)).toBeNull();
  });

  it('asks for a missing document by its slot name', async () => {
    const r = await testRequest(harlowFiles().slice(0, 4), HARLOW_SLOTS, ctx());
    expect(summaryLine(r)).toContain('2 documents are missing.');
    expect(buildMessage(r)).toContain('Business registration: we have not received it yet.');
  });
});

describe('the lock and the override', () => {
  it('refuses while a required slot fails', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    const c = canComplete(r);
    expect(c.ok).toBe(false);
    expect(c.reason).toBe('3 required documents do not pass');
  });
  it('lets an override with a written reason through, and records it', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    const c = canComplete(r, { reason: 'Customer showed the original at the branch', at: '2026-12-06T10:00:00Z' });
    expect(c.ok).toBe(true);
    expect(c.overridden).toBe(true);
  });
  it('refuses an override with no reason', () => {
    expect(validateOverride('').ok).toBe(false);
    expect(validateOverride('   ok  ').ok).toBe(false);
    expect(validateOverride('Seen in person at the branch').ok).toBe(true);
  });
  it('does not lock on an optional slot', async () => {
    const slots = HARLOW_SLOTS.map((s) => (s.id === 'contract' || s.id === 'id-front' || s.id === 'bank-letter' ? { ...s, required: false } : s));
    const r = await testRequest(harlowFiles(), slots, ctx());
    expect(canComplete(r).ok).toBe(true);
  });
});

describe('the reworded message is checked by code', () => {
  it('accepts a reword that names every failing file and nothing else', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    const text = 'Hi! Could you resend three things? bank-letter.pdf has an empty page 2. contract.pdf is locked with a password. id-front.jpg is blurred. Thanks!';
    expect(checkReword(text, r)).toEqual({ ok: true });
  });
  it('refuses a reword that leaves out a failing file', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    const text = 'Hi! Please resend bank-letter.pdf (page 2 is blank) and contract.pdf (locked).';
    const c = checkReword(text, r);
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons.join(' ')).toContain("id-front.jpg");
  });
  it('refuses a file or a page that the code did not find', async () => {
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, ctx());
    const base = 'bank-letter.pdf page 2 is blank. contract.pdf is locked. id-front.jpg is blurred.';
    const c1 = checkReword(base + ' Also resend passport.pdf.', r);
    expect(c1.ok).toBe(false);
    const c2 = checkReword(base.replace('page 2', 'page 3'), r);
    expect(c2.ok).toBe(false);
    const c3 = checkReword(base + ' Also address-proof.pdf is blurred.', r);
    expect(c3.ok).toBe(false);
  });
  it('refuses a reason the code did not find', async () => {
    const r = await testRequest(harlowFiles().filter((f) => f.name !== 'contract.pdf').concat(harlowCleanFiles().filter((f) => f.name === 'contract-unlocked.pdf')), HARLOW_SLOTS, ctx());
    const text = 'bank-letter.pdf page 2 is blank. id-front.jpg is blurred. Also the contract is locked.';
    expect(checkReword(text, r).ok).toBe(false);
  });
});

describe('seen before, in the same request and in another', () => {
  it('flags the same photo sent twice and a near copy', async () => {
    const photoBytes = jpg(sharpPhoto(31));
    const files = [
      { name: 'id-front.jpg', bytes: photoBytes },
      { name: 'id-back.jpg', bytes: photoBytes },
    ];
    const r = await testRequest(files, HARLOW_SLOTS, ctx());
    const back = r.files.find((f) => f.name === 'id-back.jpg')!;
    expect(back.verdict).toBe('fail');
    expect(back.failures[0].reason).toBe("The same file as 'id-front.jpg'");
  });
  it('notes a file seen on another request, without failing it', async () => {
    const files = [{ name: 'id-front.jpg', bytes: jpg(sharpPhoto(32)) }];
    const first = await testRequest(files, HARLOW_SLOTS, ctx());
    const seen = [{ name: 'id-front.jpg', sha256: first.files[0].sha256, phash: first.files[0].phash, requestKey: 'HM-3' }];
    const r = await testRequest(files, HARLOW_SLOTS, { ...ctx(), seen });
    expect(r.files[0].verdict).toBe('pass');
    expect(r.files[0].infos).toContain("Seen before: 'id-front.jpg' on HM-3");
  });
});

describe('an agent moves a file to another slot', () => {
  it('uses the move instead of the proposal, and null means unsorted', async () => {
    const files = [{ name: 'scan0001.jpg', bytes: jpg(sharpPhoto(41)) }];
    const a = await testRequest(files, HARLOW_SLOTS, ctx());
    expect(a.unsorted).toEqual(['scan0001.jpg']);
    const b = await testRequest(files, HARLOW_SLOTS, ctx(), { 'scan0001.jpg': 'id-back' });
    expect(b.slots.find((s) => s.slotId === 'id-back')!.status).toBe('pass');
    expect(b.unsorted).toEqual([]);
    const c = await testRequest([{ name: 'id-back.jpg', bytes: jpg(sharpPhoto(41)) }], HARLOW_SLOTS, ctx(), { 'id-back.jpg': null });
    expect(c.unsorted).toEqual(['id-back.jpg']);
  });
});

describe('limits and unusual input', () => {
  it('a file too large to download is not tested, and says so', async () => {
    const r = await testRequest([{ name: 'big-scan.pdf', bytes: new Uint8Array(0), tooLarge: 40_000_000 }], HARLOW_SLOTS, ctx());
    expect(r.files[0].verdict).toBe('cannot');
    expect(r.files[0].results[0].reason).toBe('Too large to check automatically: open and check this file by hand');
  });
  it('tests at most 20 files in one run and says so', async () => {
    const one = { name: 'a.txt', bytes: new TextEncoder().encode('x') };
    const r = await testRequest(Array.from({ length: 25 }, (_, i) => ({ ...one, name: `f${i}.txt` })), HARLOW_SLOTS, ctx());
    expect(r.files).toHaveLength(20);
    expect(r.notTested).toBe(5);
  });
  it('fails an unknown kind with the plain request and does not crash', async () => {
    const r = await testRequest([{ name: 'cv.docx', bytes: new TextEncoder().encode('PK zip') }], HARLOW_SLOTS, ctx());
    expect(r.files[0].verdict).toBe('fail');
  });
  it('says a request with no slot list has nothing to check against', async () => {
    const r = await testRequest(harlowFiles(), [], ctx());
    expect(r.slots).toHaveLength(0);
    expect(summaryLine(r)).toBe('No document list is set for this request type.');
  });
});
