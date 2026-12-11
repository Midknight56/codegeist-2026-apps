// The path of one cell's ratio over the counts that were kept. A plain chart of ticket counts cannot show this: the
// count of a big release only grows, while the ratio says whether the kind is getting crowded there.

export const TREND_RULE = 'Rising: the ratio went up at each of the last two counts and the cell is above its fair share now.';

export interface Trend { state: 'rising' | 'falling' | 'steady'; /** the ratios used, oldest first, the current one last */ points: number[] }

const STEP = 0.1;

/** Needs two earlier counts where the cell had a ratio, and one now. A count where it had too few tickets is left out. */
export function trendOf(earlier: { on: string; ratio: number | null }[], now: number | null, over: boolean): Trend | null {
  if (now === null) return null;
  const points = [...earlier.flatMap((e) => (e.ratio === null ? [] : [e.ratio])), now];
  if (points.length < 3) return null;
  const [a, b, c] = points.slice(-3);
  const state = over && b - a >= STEP && c - b >= STEP ? 'rising' : b - a <= -STEP && c - b <= -STEP ? 'falling' : 'steady';
  return { state, points };
}
