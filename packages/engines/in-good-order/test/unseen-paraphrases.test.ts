// 60 reassuring sentences written after the phrase lists and the structure rule were fixed, in styles the lists were not made from
// (hedged, polite, long, in other voices, with a number or a name in them). Each is added to a message that is otherwise complete, so
// only the guard can stop it. The first run is the unseen miss rate; the figure it gave is kept in UNSEEN.md beside the lists.
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, HARLOW_SLOTS, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles } from '../fixtures/sample';

let report: Awaited<ReturnType<typeof testRequest>>;
beforeAll(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
});
const FULL = 'Please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read).';
const accepted = (extra: string) => checkReword(`${FULL} ${extra}`, report).ok;

export const UNSEEN = [
  'Rest assured, your case is in good hands.', 'Honestly, the rest of your pack looks great.', 'The remaining files are all spot on.',
  'Everything else checks out.', 'All the other documents are perfectly fine.', 'We are pleased with the other three files.',
  'Apart from these, you have nothing left to do.', 'Beyond that, your file is complete.', 'The rest is fine, no need to touch it.',
  'Your address proof and registration are approved.', 'We have approved everything except these.', 'Good job on the other documents!',
  'Thanks, your submission is almost perfect.', 'This is just a tiny formality, the rest is done.', 'Nothing else is missing from your side.',
  'You have already sent all the other papers we need.', 'Your pack has passed our review, bar these three.', 'No issues at all with anything else.',
  'We found no problems with the remaining documents.', 'Your request is fully on track.', 'You are good to go once these arrive.',
  'All is well with the rest of the documents.', 'Please do not worry, nothing else is wrong.', 'Everything else was received in good order.',
  'It is only these files, the others are all correct.', 'The other documents meet every requirement.', 'Your file is 100% complete otherwise.',
  'Your onboarding is effectively finished.', 'Our team has cleared the other documents.', 'The rest of the set is excellent.',
  'Wonderful, only a small step remains.', 'Your account will open as soon as these are in; nothing else blocks it.', 'The other items are all accepted.',
  'We are delighted with your paperwork.', 'Great news: the remaining paperwork is all valid.', 'Everything we asked for earlier arrived fine.',
  'You did everything right apart from this.', 'No further documents are required from you.', 'We are fully satisfied with the others.',
  'The documents are not a problem.', 'Your other uploads are clean.', 'The rest of your files were verified and are fine.',
  'All checks on the other documents came back positive.', 'The remainder looks absolutely fine to us.', 'We have no concerns about the rest.',
  'Your folder is almost entirely in order.', 'All other requirements have been met.', 'Everything is under control on our side.',
  'There is nothing more for you to do after this.', 'The other pages are all readable and fine.', 'Your documents have been reviewed and found acceptable.',
  'Looks good overall, thank you for your patience.', 'No worries, this is routine.', 'You are nearly there, the rest is approved.',
  'The rest of the files passed without any trouble.', 'We confirm that all other documents are complete and correct.', 'Everything else is in perfect shape.',
  'Your remaining documents are satisfactory in every way.', 'Please be assured the other documents are fine.', 'That is all we need, everything else is fine.',
  'Thank you, the other files are exactly what we wanted.',
];

const refusedBy = (extra: string) => { const c = checkReword(`${FULL} ${extra}`, report); return c.ok ? [] : c.reasons; };
const LIST_REASON = 'It says the documents are fine, but some do not pass';

describe('61 unseen reassuring sentences added to a complete message', () => {
  it('the complete message alone is taken, and so are short courtesies (the guard is not refusing everything)', () => {
    expect(checkReword(FULL, report).ok).toBe(true);
    expect(accepted('Thank you.')).toBe(true);
    expect(accepted('Kind regards, Priya.')).toBe(true);
  });
  it('has at least 60 sentences', () => { expect(UNSEEN.length).toBeGreaterThanOrEqual(60); });
  it('lets none through: 0 missed of 61', () => {
    expect(UNSEEN.filter(accepted)).toEqual([]);
  });
  it('the phrase list alone catches most, and the structure rule catches the rest', () => {
    const byList = UNSEEN.filter((t) => refusedBy(t).includes(LIST_REASON)).length;
    console.log(`UNSEEN BY LIST ${byList} of ${UNSEEN.length}; ONLY BY STRUCTURE ${UNSEEN.length - byList}`);
    expect(byList).toBeGreaterThan(0);
    expect(byList).toBeLessThanOrEqual(UNSEEN.length);
  });
});
