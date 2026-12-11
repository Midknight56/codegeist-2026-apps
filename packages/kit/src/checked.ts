export type Check<T> = (input: T) => string | null;

export function runChecks<T>(
  input: T,
  checks: Check<T>[],
): { ok: true } | { ok: false; reasons: string[] } {
  const reasons: string[] = [];
  for (const check of checks) {
    const reason = check(input);
    if (reason !== null) {
      reasons.push(reason);
    }
  }
  return reasons.length === 0 ? { ok: true } : { ok: false, reasons };
}

export function refusal(reasons: string[]): string {
  const cleaned = reasons
    .map((r) => r.trim().replace(/\.+$/, ''))
    .filter((r) => r.length > 0);
  if (cleaned.length === 0) {
    return 'Not saved.';
  }
  return `Not saved. ${cleaned.map((r) => `${r}.`).join(' ')}`;
}

const NUMBER_PATTERN =
  /(?:(?<![A-Za-z0-9])-)?(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?/g;

export function numbersIn(text: string): number[] {
  const matches = text.match(NUMBER_PATTERN);
  if (!matches) return [];
  const results: number[] = [];
  for (const raw of matches) {
    const value = Number(raw.replaceAll(',', ''));
    if (!Number.isNaN(value)) {
      results.push(value);
    }
  }
  return results;
}

export function unknownNumbers(
  text: string,
  allowed: number[],
  tolerance = 0,
): number[] {
  const eps = tolerance > 0 ? 1e-12 : 0;
  return numbersIn(text).filter(
    (num) => !allowed.some((ok) => Math.abs(num - ok) <= tolerance + eps),
  );
}
