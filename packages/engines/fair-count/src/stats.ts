// The 2 by 2 table and the three numbers of the published test (Evans, Waller, Davis, 2001): the ratio (PRR),
// chi-squared with the Yates correction, and the range of the ratio.
//   a = tickets in R of kind K          c = tickets in R of other kinds
//   b = tickets of kind K elsewhere     d = tickets of other kinds elsewhere

export interface Counts { a: number; b: number; c: number; d: number }

/** (a / (a + c)) / (b / (b + d)). Infinity when b is 0 and a is more than 0. NaN when a share has no tickets under it. */
export function prr({ a, b, c, d }: Counts): number {
  const inR = a + c;
  const out = b + d;
  if (inR === 0 || out === 0) return NaN;
  if (b === 0) return a === 0 ? NaN : Infinity;
  return a / inR / (b / out);
}

/** N x (|ad - bc| - N/2)^2 / ((a+b)(c+d)(a+c)(b+d)), the Yates correction, kept at 0 when |ad - bc| is under N/2. */
export function chiSquaredYates({ a, b, c, d }: Counts): number {
  const n = a + b + c + d;
  const den = (a + b) * (c + d) * (a + c) * (b + d);
  if (den === 0) return 0;
  const diff = Math.max(0, Math.abs(a * d - b * c) - n / 2);
  return (n * diff * diff) / den;
}

export interface Range { low: number; high: number }
/**
 * 95% range: exp(ln(PRR) +/- 1.96 x s), with s = sqrt(1/a - 1/(a+c) + 1/b - 1/(b+d)).
 * This is the subtraction form (the usual error of a ratio of two shares). Another form adds the last term;
 * on small counts the two differ, so the method page says which one is used. Null when a or b is 0.
 */
export function prrRange(k: Counts, z = 1.96): Range | null {
  const { a, b, c, d } = k;
  if (a === 0 || b === 0 || a + c === 0 || b + d === 0) return null;
  const s = Math.sqrt(1 / a - 1 / (a + c) + 1 / b - 1 / (b + d));
  const l = Math.log(prr(k));
  return { low: Math.exp(l - z * s), high: Math.exp(l + z * s) };
}

export interface Rules {
  /** the fewest tickets in the cell (a) before a ratio is shown. Evans 2001: 3. May be raised */
  floor: number;
  /** the ratio at which a cell is above its fair share. Evans 2001: 2 */
  minRatio: number;
  /** the chi-squared value at which a cell is above its fair share. Evans 2001: 4 */
  minChi: number;
  /** stricter, off unless chosen: the lower end of the 95% range must reach this */
  minLow?: number;
}
export const EVANS_2001: Rules = { floor: 3, minRatio: 2, minChi: 4 };

export type CellState =
  | 'hot' // a >= floor and PRR >= 2 and chi-squared >= 4
  | 'not_over' // enough tickets, not above its fair share
  | 'too_few' // under the floor
  | 'only_here' // b = 0 and a >= floor: seen only in this row
  | 'no_comparison'; // nothing outside this row to compare with

export interface Cell extends Counts {
  row: string;
  col: string;
  ratio: number | null; // null when none is shown
  range: Range | null;
  chi: number | null;
  state: CellState;
  /** a ticket count of the whole row and of the whole column, for the words */
  rowTotal: number;
  otherTotal: number;
}

export function judge(k: Counts, rules: Rules = EVANS_2001): Pick<Cell, 'ratio' | 'range' | 'chi' | 'state'> {
  if (k.b + k.d === 0 || k.a + k.c === 0) return { ratio: null, range: null, chi: null, state: 'no_comparison' };
  const floor = Math.max(EVANS_2001.floor, rules.floor); // the floor can be raised in settings, never lowered under 3
  if (k.a < floor) return { ratio: null, range: null, chi: null, state: 'too_few' };
  if (k.b === 0) {
    // seen only here still has to pass the test against chance
    const alone = chiSquaredYates(k);
    return { ratio: null, range: null, chi: alone, state: alone >= rules.minChi ? 'only_here' : 'not_over' };
  }
  const ratio = prr(k);
  const chi = chiSquaredYates(k);
  const range = prrRange(k);
  const hot = ratio >= rules.minRatio && chi >= rules.minChi && (rules.minLow === undefined || (!!range && range.low > rules.minLow));
  return { ratio, range, chi, state: hot ? 'hot' : 'not_over' };
}

/** The chance of a chi squared this large or larger with one degree of freedom, when nothing is going on. */
export function pValue(chi: number): number {
  // erfc by the Chebyshev fit of Numerical Recipes: relative error under 1.2e-7
  const x = Math.sqrt(Math.max(0, chi) / 2);
  const t = 1 / (1 + 0.5 * x);
  const series = [1.00002368, 0.37409196, 0.09678418, -0.18628806, 0.27886807, -1.13520398, 1.48851587, -0.82215223, 0.17087277];
  const poly = series.reduceRight((sum, c) => c + t * sum, 0);
  return t * Math.exp(-x * x - 1.26551223 + t * poly);
}

/**
 * Does the cell still stand when every cell tested with it is allowed for? Benjamini and Hochberg (1995): sort the chances,
 * take the largest one that is under its place's part of 5%, and keep what is at or under it. It changes no verdict.
 */
export function standsAfterMany(cells: { chi: number | null; state: string }[], cell: { chi: number | null }, rate = 0.05): boolean {
  if (cell.chi === null) return false;
  const chances = cells.filter((c) => c.chi !== null && (c.state === 'hot' || c.state === 'not_over' || c.state === 'only_here')).map((c) => pValue(c.chi as number)).sort((a, b) => a - b);
  let limit = 0;
  chances.forEach((p, i) => { if (p <= ((i + 1) / chances.length) * rate) limit = p; });
  return pValue(cell.chi) <= limit;
}

/** The rule a project counts by: the published one, with its floor, and the stricter lower end when the team chose it. */
export const rulesFor = (s: { floor?: number; strict?: boolean }): Rules => ({ ...EVANS_2001, floor: s.floor ?? EVANS_2001.floor, ...(s.strict ? { minLow: 1 } : {}) });
