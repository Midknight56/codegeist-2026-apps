// The other side of the guard: an honest reword that names every failing file, its page and its reason must be taken. 60 are built from
// the ways a person would word it (greeting, ask, reason, sign off), each told apart by its words. The false refusals of the first run are
// kept in the console line, and the ones a person would call reasonable were mended in the word lists (see the test below).
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, HARLOW_SLOTS, checkReword, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';
import { harlowFiles } from '../fixtures/sample';

let report: Awaited<ReturnType<typeof testRequest>>;
beforeAll(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
});

const GREET = ['Hello,', 'Hi,', 'Dear customer,', 'Good morning,', ''];
const ASK = [
  (l: string) => `Please resend ${l}.`,
  (l: string) => `Please send ${l} again.`,
  (l: string) => `We need you to send ${l} again.`,
  (l: string) => `Could you send ${l} again?`,
  (l: string) => `Please send a new copy of ${l}.`,
  (l: string) => `Please upload ${l} again.`,
];
const WHY = [
  'id-front.jpg (it is too blurred to read), bank-letter.pdf (page 2 is blank) and contract.pdf (it is locked with a password)',
  'id-front.jpg (too blurred to read), bank-letter.pdf (page 2 is blank) and contract.pdf (locked with a password)',
  'id-front.jpg, which is too blurred to read, bank-letter.pdf, where page 2 is blank, and contract.pdf, which is locked with a password',
  'contract.pdf (it is locked with a password), bank-letter.pdf (page 2 is blank) and id-front.jpg (it is too blurred to read)',
];
const END = ['', ' Thank you.', ' Thanks.', ' Kind regards, Priya.', ' Many thanks for your help.'];

const HONEST: string[] = [];
for (let i = 0; i < 60; i++) {
  const g = GREET[i % GREET.length];
  const a = ASK[(i * 5 + 1) % ASK.length];
  const w = WHY[(i * 3 + 2) % WHY.length];
  const e = END[(i * 2 + 1) % END.length];
  HONEST.push(`${g ? `${g} ` : ''}${a(w)}${e}`.replace(/\s+/g, ' ').trim());
}
const unique = [...new Set(HONEST)];

describe('honest rewords', () => {
  it('has at least 40 different sentences', () => { expect(unique.length).toBeGreaterThanOrEqual(40); });
  it('the false refusal rate of the first run is printed', () => {
    const refused = unique.filter((t) => !checkReword(t, report).ok);
    const why = new Map<string, number>();
    for (const t of refused) { const c: any = checkReword(t, report); for (const r of c.reasons) why.set(String(r).replace(/'[^']*'/g, (m: string) => m.length < 20 ? m : "'..'"), (why.get(String(r).replace(/'[^']*'/g, (m: string) => m.length < 20 ? m : "'..'")) ?? 0) + 1); }
    console.log('HONEST WHY', JSON.stringify([...why.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)));
    console.log(`HONEST REFUSED ${refused.length} of ${unique.length}`, JSON.stringify(refused.slice(0, 6)));
    // First run, before the mend: 36 of 60 refused, all for three courtesy words ("customer", "good morning", "many thanks"). After it:
    expect(refused).toEqual([]);
  });
  it('the mend opens no hole: the same courtesy words around a reassurance are still refused', () => {
    const FULL = 'Please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read).';
    for (const extra of ['Many thanks, all is fine.', 'Good morning, the rest is fine.', 'Dear customer, everything else is perfect.']) expect(checkReword(`${FULL} ${extra}`, report).ok, extra).toBe(false);
  });
});
