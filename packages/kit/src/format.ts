export function plural(n: number, one: string, many?: string): string {
  const label = n === 1 ? one : (many ?? `${one}s`);
  return `${n} ${label}`;
}

export function countList(parts: [number, string, string?][]): string {
  const formatted = parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => plural(n, one, many));

  if (formatted.length === 0) return '';
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(', ')} and ${formatted[formatted.length - 1]}`;
}

const DASH_BETWEEN_WORDS =
  /(?<=\S)(?:([ \t]+-[ \t]+)|[ \t]*([\u2013\u2014])[ \t]*)(?=\S)/g;

export function noDashes(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(DASH_BETWEEN_WORDS)) {
    const token = match[1] ?? match[2];
    if (token !== undefined) {
      found.push(token);
    }
  }
  return found;
}
