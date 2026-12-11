// The Harlow Mutual sample pack: files we draw and write ourselves. No real person's data.
import { drawDocument } from './draw';
import { encodeJpeg } from './codec';
import { buildPdf, pdfDate } from './pdfwriter';

export interface SampleFile {
  name: string;
  bytes: Uint8Array;
}

const ID_LINES = ['IDENTITY CARD', 'SURNAME: RIVERA', 'GIVEN NAMES: SAM JORDAN', 'DATE OF BIRTH: 4 MAY 1988', 'CARD NO: X1234567', 'EXPIRES: 2031-05-04'];
const ID_BACK = ['IDENTITY CARD BACK', 'ADDRESS: 12 HARBOUR ROAD', 'HALIFAX NS', 'ISSUED: 2021-05-04', 'AUTHORITY: HARLOW REGISTRY'];
const LETTER = ['HARLOW MUTUAL', 'BANK REFERENCE LETTER', 'WE CONFIRM THAT NORTHBRIDGE TRADING', 'HOLDS AN ACCOUNT IN GOOD STANDING.', 'ACCOUNT OPENED: 3 MARCH 2019'];
const ADDRESS = ['UTILITY BILL', 'NORTHBRIDGE TRADING', '12 HARBOUR ROAD', 'HALIFAX NS', 'AMOUNT DUE: 84.20', 'BILL DATE: 2026-10-14'];
const REG = ['CERTIFICATE OF REGISTRATION', 'NORTHBRIDGE TRADING LTD', 'REGISTRATION NO: NS-445-221', 'REGISTERED: 3 MARCH 2019', 'STATUS: ACTIVE'];
const CONTRACT = ['SERVICE AGREEMENT', 'BETWEEN HARLOW MUTUAL AND NORTHBRIDGE TRADING', 'TERM: 12 MONTHS FROM 1 NOV 2026', 'SIGNED: S RIVERA', 'DATE: 2026-11-01'];

const photo = (lines: string[], blur: number, seed: number) =>
  encodeJpeg(drawDocument({ width: 1200, height: 800, lines, scale: 5, blur, noise: 3, shade: 0.15, seed }), 82);

const info = (extra: Record<string, string> = {}) => ({
  Producer: 'Plain Writer',
  Creator: 'Harlow Forms',
  CreationDate: pdfDate('2026-11-01T10:00:00Z'),
  ModDate: pdfDate('2026-11-01T10:00:00Z'),
  ...extra,
});

/** The six files of the request "Open a business account": three pass, three do not. */
export function harlowFiles(): SampleFile[] {
  return [
    { name: 'id-front.jpg', bytes: photo(ID_LINES, 5, 11) },
    { name: 'id-back.jpg', bytes: photo(ID_BACK, 0.8, 12) },
    {
      name: 'address-proof.pdf',
      bytes: buildPdf({
        pages: [{ lines: ADDRESS }],
        info: info(),
        update: { info: info({ Producer: 'Photo Editor 9', ModDate: pdfDate('2026-11-03T11:00:00Z') }) },
      }),
    },
    { name: 'bank-letter.pdf', bytes: buildPdf({ pages: [{ lines: LETTER }, {}], info: info() }) },
    { name: 'registration.pdf', bytes: buildPdf({ pages: [{ lines: REG }], info: info() }) },
    { name: 'contract.pdf', bytes: buildPdf({ pages: [{ lines: CONTRACT }], info: info(), userPassword: 'sample-lock' }) },
  ];
}

/** The clean copies a judge attaches to turn the three red slots green. */
export function harlowCleanFiles(): SampleFile[] {
  return [
    { name: 'id-front-clean.jpg', bytes: photo(ID_LINES, 0.8, 21) },
    { name: 'bank-letter-complete.pdf', bytes: buildPdf({ pages: [{ lines: LETTER }, { lines: ['PAGE 2', 'SIGNED FOR HARLOW MUTUAL', 'A OKAFOR, ACCOUNT OFFICER'] }], info: info() }) },
    { name: 'contract-unlocked.pdf', bytes: buildPdf({ pages: [{ lines: CONTRACT }], info: info() }) },
  ];
}
