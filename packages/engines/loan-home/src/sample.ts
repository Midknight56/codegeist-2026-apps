import { DEFAULT_CONFIG, type GateConfig, type Loan, type LoanObject, type Mark, type NewMark, type ReturnEntry } from './types';
import { SHAPES } from './drawings';

export const SAMPLE_REF = 'L-2026-014';
// the loaded loan shows the stronger gate: closing also waits for the work items opened from its marks
export const SAMPLE_CONFIG: GateConfig = { ...DEFAULT_CONFIG, waitForItems: true };

const DESC = [
  'Blue glazed vase', 'Painted plate', 'Harbour view, oil painting', 'Stoneware bowl', 'Pewter jug', 'Carved figure',
  'Red raku tea bowl', 'Lacquered box', 'Garden vase', 'Fish platter', 'Painted panel', 'Ceremonial bowl',
];
const CHECKER = 'Jordan Reyes';
const BORROWERS = 'Priya Shah';
/** the colour of each drawing, to fit its description */
const TONES = [0, 1, 4, 1, 4, 5, 2, 3, 2, 0, 5, 3];
type Flaw = [kind: Mark['kind'], note: string];
const CERAMIC: Flaw[] = [['chip', 'small chip near the rim'], ['crack', 'fine hairline in the glaze'], ['stain', 'old brown stain']];
/** What can be wrong with each kind of thing. A bottle has no paint and a bowl no gilt. */
const FLAWS: Record<string, Flaw[]> = {
  vase: CERAMIC, plate: CERAMIC, bowl: CERAMIC,
  frame: [['loss', 'small loss to the gilt'], ['scratch', 'scratch on the frame'], ['dent', 'knocked corner']],
  jug: [['dent', 'small dent in the pewter'], ['scratch', 'scratch on the belly'], ['old repair', 'old repair at the handle']],
  figure: [['crack', 'small split in the wood'], ['loss', 'paint rubbed away'], ['old repair', 'old repair at the base']],
  bottle: [['scratch', 'scratch on the neck'], ['chip', 'small chip on the left side'], ['other', 'air bubble from making'], ['scratch', 'rubbed foot']],
  box: [['scratch', 'scratch in the lacquer'], ['loss', 'small loss at a corner'], ['crack', 'hairline in the lacquer']],
};
/** Five places on each drawing, on its surface: three or four old marks, then where fresh damage shows. */
const SPOTS: Record<string, [number, number][]> = {
  vase: [[200, 80], [150, 170], [250, 185], [205, 220], [180, 135]],
  plate: [[120, 135], [200, 195], [285, 150], [170, 105], [235, 130]],
  frame: [[85, 60], [315, 150], [180, 245], [120, 200], [240, 110]],
  bowl: [[100, 145], [200, 228], [300, 140], [160, 195], [235, 160]],
  jug: [[160, 100], [200, 220], [245, 130], [150, 180], [212, 160]],
  figure: [[200, 70], [175, 140], [228, 205], [190, 230], [212, 150]],
  bottle: [[200, 60], [160, 175], [232, 150], [215, 232], [195, 200]],
  box: [[120, 130], [260, 122], [112, 232], [200, 180], [245, 215]],
};
const spot = (shape: string, i: number) => ({ x: SPOTS[shape][i][0] / 400, y: SPOTS[shape][i][1] / 300 });

/**
 * Four objects show real photographs (where they come from is in the app's ASSETS file). Their marks sit on what each
 * photograph shows, written as shares of its width and height. `align` holds the same two spots on both photographs.
 */
interface Shot {
  key: string; width: number; height: number; flaws: Flaw[]; spots: { x: number; y: number }[];
  sizeMm: LoanObject['sizeMm']; align: NonNullable<LoanObject['align']>;
  /** the new damage on the return photograph */
  fresh?: { x: number; y: number; kind: Mark['kind']; sizeMm: number; note: string };
}
const xy = (x: number, y: number) => ({ x, y });
const SHOTS: Record<number, Shot> = {
  1: {
    key: 'hm001', width: 600, height: 450, sizeMm: { h: 390, w: 215, d: 215 },
    flaws: [['other', 'dark line in the glaze round the neck'], ['loss', 'bare foot rim where the glaze stops'], ['stain', 'dark firing spot on the belly']],
    spots: [xy(0.4943, 0.248), xy(0.4488, 0.888), xy(0.4867, 0.719)],
    align: { departure: [xy(0.4539, 0.135), xy(0.4867, 0.719)], back: [xy(0.4698, 0.0853), xy(0.4891, 0.729)] },
  },
  2: {
    key: 'hm002', width: 600, height: 450, sizeMm: { h: 265, w: 265, d: 45 },
    flaws: [['other', 'metal mount at the top of the rim'], ['loss', 'glaze worn from the left rim'], ['stain', 'dark spot in the yellow centre']],
    spots: [xy(0.5204, 0.19), xy(0.2923, 0.34), xy(0.5594, 0.568)],
    align: { departure: [xy(0.5204, 0.19), xy(0.4994, 0.51)], back: [xy(0.4996, 0.1714), xy(0.488, 0.5244)] },
  },
  3: {
    key: 'hm003', width: 600, height: 359, sizeMm: { h: 600, w: 990, d: 75 },
    flaws: [['loss', 'paint worn at the lower left edge'], ['stain', 'darkened varnish in the top left corner'], ['other', 'rubbing along the top edge']],
    spots: [xy(0.018, 0.93), xy(0.045, 0.055), xy(0.55, 0.04)],
    align: { departure: [xy(0.27, 0.555), xy(0.633, 0.62)], back: [xy(0.2891, 0.5538), xy(0.6329, 0.6306)] },
    fresh: { x: 0.7198, y: 0.3588, kind: 'scratch', sizeMm: 80, note: 'fresh scratch through the paint in the sky' },
  },
  7: {
    key: 'hm007', width: 600, height: 450, sizeMm: { h: 85, w: 125, d: 125 },
    flaws: [['old repair', 'gold lacquer repair across the front'], ['crack', 'hairline running down from the repair'], ['old repair', 'filled patch near the foot'], ['stain', 'dark patch below the rim, left side']],
    spots: [xy(0.5, 0.4711), xy(0.5967, 0.5289), xy(0.455, 0.7356), xy(0.2883, 0.3667)],
    align: { departure: [xy(0.2883, 0.3667), xy(0.455, 0.7356)], back: [xy(0.2759, 0.3192), xy(0.436, 0.7756)] },
    fresh: { x: 0.7601, y: 0.3453, kind: 'chip', sizeMm: 6, note: 'fresh chip, sharp edge' },
  },
};
const photoId = (shot: Shot, role: 'd' | 'r') => `up-sample-${shot.key}-${role}`;

function marks(number: string, n: number, shape: string, shot?: Shot): Mark[] {
  return (shot ? shot.flaws : FLAWS[shape].concat(FLAWS[shape])).slice(0, n).map(([kind, note], i) => ({
    id: `${number}-m${i + 1}`, pictureId: shot ? photoId(shot, 'd') : `${number}-d`, ...(shot ? shot.spots[i] : spot(shape, i)), kind, sizeMm: 4 + ((i + 1) * 7 + number.length) % 30, note,
    checker: CHECKER, date: '2026-02-20', reason: 'Check before it leaves', checkId: `${number}-cd`,
  }));
}

function newMark(number: string, shape: string): NewMark {
  return {
    id: `${number}-n1`, pictureId: `${number}-r`, ...spot(shape, 4),
    kind: 'chip', sizeMm: 6, note: 'fresh chip, sharp edge', checker: CHECKER, date: '2026-11-19', reason: 'Check at return', checkId: `${number}-cr`,
  };
}

function object(i: number): LoanObject {
  const number = `HM-${String(i).padStart(3, '0')}`;
  const own = i === 7 ? 4 : 3;
  const shape = SHAPES[(i - 1) % SHAPES.length];
  const shot = SHOTS[i];
  const m = marks(number, own, shape, shot);
  // the new damage of an object, on its return photograph
  const harm = (): NewMark => ({ ...newMark(number, shape), pictureId: photoId(shot, 'r'), ...shot.fresh! });
  const entries: Record<string, ReturnEntry> = {};
  let newMarks: NewMark[] = [];
  if (i === 7) {
    // 4 old marks: one as before, one changed, two not yet seen. One new mark.
    entries[m[0].id] = { state: 'as-before', by: CHECKER, on: '2026-11-19' };
    // seen by the borrower's technician before it left them, so both happened there
    entries[m[1].id] = { state: 'changed', by: CHECKER, on: '2026-11-19', since: 'leaving' };
    newMarks = [{ ...harm(), since: 'leaving' }];
  } else {
    for (const x of m) entries[x.id] = { state: 'as-before', by: CHECKER, on: '2026-11-19' };
    if (i === 3) newMarks = [harm()];
  }
  return {
    number, description: DESC[i - 1], value: 4000 + i * 750,
    sizeMm: shot ? shot.sizeMm : { h: 180 + i * 12, w: 120 + i * 9, d: 90 + i * 5 },
    needs: { display: 'Under glass, away from direct light', environment: 'Steady, 50% humidity', handling: i % 2 ? 'Two people, gloves' : 'Two people, support from below' },
    crate: `C-${(i + 1) >> 1}`,
    ...(shot ? { align: shot.align } : {}),
    pictures: shot ? [
      { id: photoId(shot, 'd'), role: 'departure', label: 'Front, before it left', rightsAllow: true, width: shot.width, height: shot.height, stored: true },
      { id: photoId(shot, 'r'), role: 'return', label: 'Front, on return', rightsAllow: true, width: shot.width, height: shot.height, stored: true },
    ] : [
      { id: `${number}-d`, role: 'departure', label: 'Front, before it left', rightsAllow: true, width: 800, height: 600, drawing: { shape, tone: TONES[i - 1], flaws: m.map((x) => ({ x: x.x, y: x.y })) } },
      { id: `${number}-r`, role: 'return', label: 'Front, on return', rightsAllow: true, width: 800, height: 600, drawing: { shape, tone: TONES[i - 1], flaws: m.map((x) => ({ x: x.x, y: x.y })), ...(newMarks.length ? { damage: newMarks.map((x) => ({ x: x.x, y: x.y })) } : {}) } },
    ],
    checks: [
      { id: `${number}-cd`, kind: 'departure', date: '2026-02-20', checker: CHECKER, reason: 'Check before it leaves', note: '', overall: i % 4 === 0 ? 'fair' : 'good', pictureIds: [shot ? photoId(shot, 'd') : `${number}-d`] },
    ],
    marks: m,
    returnCheck: { checker: CHECKER, date: '2026-11-19', entries, newMarks },
    // the two objects with damage were also looked at by the borrower's technician
    ...(i === 3 || i === 7 ? { handovers: [{ at: 'arrival' as const, date: '2026-02-28', checker: BORROWERS }, { at: 'leaving' as const, date: '2026-11-12', checker: BORROWERS }] } : {}),
  };
}

/** Harbour Museum lends 12 objects to Northgate Gallery. Both are made up. Four objects have real photographs; the others are simple drawings made by the app. */
export function buildSample(): { loan: Loan; config: GateConfig; conservators: string[] } {
  const loan: Loan = {
    reference: SAMPLE_REF,
    lender: 'Harbour Museum',
    borrower: 'Northgate Gallery',
    contact: 'registrar@northgate.example',
    address: '14 Quay Street, Northgate',
    reason: 'Exhibition: Salt, Sea and Sail',
    start: '2026-03-01',
    end: '2026-10-31',
    specialConditions: 'Display under glass. No flash. Lend as a group.',
    status: 'returned',
    statusDate: '2026-11-18',
    approvedBy: 'Head of collections',
    approvalDate: '2026-01-15',
    agreementSigned: { lender: '2026-02-02', borrower: '2026-02-04' },
    insurance: { kind: 'insurance', ref: 'NG-POL-5521', date: '2026-02-10', renewal: '2027-02-28' },
    facilities: { asked: true, received: '2026-01-30', checkedBy: CHECKER, openPoints: 'None' },
    dispatchDate: '2026-02-27',
    travellingReportMade: true,
    yearlyChecks: [],
    receiptDate: '2026-11-18',
    costsSettled: true,
    packetWritten: false,
    overrides: [],
    customDone: {},
    objects: Array.from({ length: 12 }, (_, k) => object(k + 1)),
  };
  return { loan, config: SAMPLE_CONFIG, conservators: ['Priya Nair'] };
}
