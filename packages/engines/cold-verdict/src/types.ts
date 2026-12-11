/** One reading. `t` is milliseconds, `temp` is always degrees Celsius. */
export interface Reading { t: number; temp: number }
export type Unit = 'C' | 'F';

export interface Mapping { date: number | null; time: number | null; temperature: number }

/**
 * A band of temperature outside the label range, with the time the maker allows in it over the life of a lot.
 * `lo` is the lower edge and `hi` the upper edge. A null edge is open. `hours` is null for a band that is not allowed.
 */
export interface Band {
  id: string;
  name: string;
  lo: number | null;
  loIncl: boolean;
  hi: number | null;
  hiIncl: boolean;
  hours: number | null;
  notAllowed?: boolean;
  /** the longest one stretch in this band may last, where the maker gives such a limit */
  maxStretchHours?: number;
}

export type Kind = 'fridge' | 'frozen' | 'biologic' | 'room' | 'other';

/** What a maker says about handling, beside the hours. Time out of the range means time above its upper edge. */
export interface Handling {
  /** the lot may leave the range one time only */
  oneTime?: boolean;
  /** once out, it may not go back into the range ("do not return to the refrigerator") */
  noReturn?: boolean;
  /** the hours it may be kept after it first left the range, whatever the temperature after that */
  useWithinHours?: number;
  /** a stretch shorter than this is not counted as taken out (default 60) */
  outMinutes?: number;
}

export interface Profile {
  handling?: Handling;
  product: string;
  kind: Kind;
  labelRange: { min: number; max: number };
  bands: Band[];
  /** a reading beyond an edge means discard */
  discard?: { below?: number; above?: number } | null;
  /** the most hours outside the range in all, over every band together, in the life of a lot */
  totalHours?: number;
  /** the most time with no readings that still allows Release (default 30) */
  maxNoDataMinutes?: number;
  /** the team that takes this product's holds; named on the work item of a hold */
  team?: string;
  /** the maker's own document that gives these limits */
  source: string;
  version: number;
  /** a profile that nobody accepted is not used */
  acceptedBy?: string;
  /** the account of the person who accepted, so the name can be erased when the account closes */
  acceptedById?: string;
}

/** Hours used so far in each band, over all the tickets of a lot. */
export type Ledger = Record<string, number>;

/** The handling rules in words, each led by a comma, for a one-line summary of an allowance. */
export function handlingWords(h: Handling | undefined): string {
  return [
    h?.oneTime ? ', one time out only' : '',
    h?.noReturn ? ', not back in the range once out' : '',
    h?.useWithinHours !== undefined ? `, use within ${h.useWithinHours >= 48 ? `${Math.round(h.useWithinHours / 24)} days` : `${h.useWithinHours} hours`} of first leaving the range` : '',
  ].join('');
}
