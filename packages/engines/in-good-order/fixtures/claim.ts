// A second sample request, of a different kind from the Harlow Mutual account opening: "Report a car accident". Files we draw and write
// ourselves. No real person's data. Different documents, different slots, and different ways to fail.
import { drawDocument } from './draw';
import { encodeJpeg } from './codec';
import { buildPdf, pdfDate } from './pdfwriter';
import type { SampleFile } from './sample';

const FORM_P1 = ['CLAIM FORM, PAGE 1', 'POLICY NO: HM-90-4417', 'DATE OF LOSS: 2026-11-09', 'CLAIMANT: S RIVERA', 'LOCATION: HIGHWAY 102, HALIFAX NS'];
const FORM_P2 = ['CLAIM FORM, PAGE 2', 'DESCRIBE WHAT HAPPENED:', 'REAR ENDED AT A RED LIGHT', 'SIGNED: S RIVERA', 'DATE: 2026-11-10'];
const ESTIMATE = ['REPAIR ESTIMATE', 'HARBOUR BODY SHOP', 'VEHICLE: 2019 HATCHBACK', 'REAR BUMPER AND TAILGATE', 'TOTAL: 3,420.00'];
const POLICE = ['POLICE COLLISION REPORT', 'REPORT NO: HRM-26-118842', 'OFFICER: K ANDRE', 'ONE VEHICLE DAMAGED, NO INJURIES', 'DATE: 2026-11-09'];
const DAMAGE = ['REAR OF THE CAR', 'TAILGATE PUSHED IN', 'BUMPER CRACKED', 'PHOTO TAKEN 2026-11-09'];

const info = () => ({ Producer: 'Plain Writer', Creator: 'Harlow Claims', CreationDate: pdfDate('2026-11-10T10:00:00Z'), ModDate: pdfDate('2026-11-10T10:00:00Z') });
const photo = (width: number, height: number, blur: number, seed: number) => encodeJpeg(drawDocument({ width, height, lines: DAMAGE, scale: width >= 1000 ? 5 : 3, blur, noise: 3, shade: 0.15, seed }), 82);

/** Four files for "Report a car accident": the claim form has one page of two, the photo is too small, and the police report is a copy of the estimate. */
export function claimFiles(): SampleFile[] {
  const estimate = buildPdf({ pages: [{ lines: ESTIMATE }], info: info() });
  return [
    { name: 'claim-form.pdf', bytes: buildPdf({ pages: [{ lines: FORM_P1 }], info: info() }) },
    { name: 'damage-photo.jpg', bytes: photo(600, 400, 0.8, 31) },
    { name: 'repair-estimate.pdf', bytes: estimate },
    { name: 'police-report.pdf', bytes: estimate },
  ];
}

/** The copies that put it right. */
export function claimCleanFiles(): SampleFile[] {
  return [
    { name: 'claim-form-complete.pdf', bytes: buildPdf({ pages: [{ lines: FORM_P1 }, { lines: FORM_P2 }], info: info() }) },
    { name: 'damage-photo-large.jpg', bytes: photo(1200, 800, 0.8, 32) },
    { name: 'police-report-own.pdf', bytes: buildPdf({ pages: [{ lines: POLICE }], info: info() }) },
  ];
}
