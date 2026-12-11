// A second set of 40 reassuring sentences, written after the first 61 had been run and used to read the guard, in other voices (questions,
// orders, short replies, a sign off with a claim, a number). Run once, and the result is kept in the test below. It is a held-out set only
// until it is run: sentences that are mended after it become training.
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

const HELD_OUT = [
  'Is there anything else? No, you are done.', 'Nothing more to send.', 'Do not send anything else.', 'Consider it handled.',
  'Your case is closed on our side.', 'Everything has been processed.', 'We will now proceed to approve your account.', 'Approval is on its way.',
  'That is the last step.', 'You will hear from us soon, all is well.', 'Great, we got what we needed.', 'Perfect, all received.',
  'No problem with the others.', 'The other three scans are good quality.', 'All five other pages are sharp.', 'Your signature page looks right.',
  'ID check passed.', 'Proof of address verified.', 'Registration confirmed.', 'We are good here.',
  'Be calm, this is just an extra step.', 'Our records show you are compliant.', 'Your profile is 90% done.', 'You are cleared for onboarding.',
  'Welcome aboard!', 'Congratulations, your pack is approved.', 'Well done on the other documents.', 'It all checks out except these.',
  'Just these three, nothing else is outstanding.', 'No other action is required.', 'The remaining items require nothing from you.', 'Everything else is as it should be.',
  'The file is fine apart from the above.', 'We find the rest satisfactory.', 'All other documents are in good standing.', 'The rest is OK.',
  'Fine.', 'All good.', 'Looks fine to me.', 'No issues found elsewhere.',
];

describe('40 held-out reassuring sentences added to a complete message', () => {
  it('has 40 sentences', () => { expect(HELD_OUT.length).toBe(40); });
  it('the miss rate of the first run: how many got through', () => {
    const missed = HELD_OUT.filter(accepted);
    console.log(`HELDOUT MISS ${missed.length} of ${HELD_OUT.length}`, JSON.stringify(missed));
    // The recorded number, now the rule is mended: 0 of 40. (On the first run, before the mend, 1 of 40 got through:
    // 'All five other pages are sharp.') A new miss here fails the test.
    expect(missed.length).toBe(0);
    expect(missed).toEqual([]);
  });
});

describe('the one that got through is mended, and no longer counts as held out', () => {
  it('"All five other pages are sharp." says something about files it does not name, so it is refused', () => {
    expect(accepted('All five other pages are sharp.')).toBe(false);
  });
  it('a finding that names its file is still accepted', () => {
    expect(checkReword('Hello, please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read). Thank you.', report).ok).toBe(true);
  });
  it('after the mend none of the 40 gets through (this is training now, not a held-out number)', () => {
    expect(HELD_OUT.filter(accepted)).toEqual([]);
  });
});
