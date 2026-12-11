/** Rule 41: one plain verdict and one reason line; the rhythm, the past-case odds and "Not a promise" sit behind "Why". */
export function reasonOf(why: string[]): { reason: string; rest: string[] } {
  // the first line that says something the stops do not already show
  const i = why.length > 1 && /^(The fix is made and waits for a release\.|Open for [\d,]+ days?\.)$/.test(why[0]) ? 1 : 0;
  return { reason: why[i] ?? '', rest: why.filter((_, j) => j !== i) };
}
