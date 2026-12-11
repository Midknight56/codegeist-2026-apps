import type { Period, PeriodKind } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The period for a review: the year, the half, the quarter (each to the given day) or since a day. */
export function periodOf(kind: PeriodKind, today: string, since?: string): Period {
  const [y, m] = today.split('-').map(Number);
  switch (kind) {
    case 'year':
      return { start: `${y}-01-01`, end: today };
    case 'half':
      return { start: m <= 6 ? `${y}-01-01` : `${y}-07-01`, end: today };
    case 'quarter':
      return { start: `${y}-${pad(Math.floor((m - 1) / 3) * 3 + 1)}-01`, end: today };
    case '30d':
      return { start: addDays(today, -29), end: today };
    case 'since':
      return { start: since ?? today, end: today };
  }
}

/** "2026-01" to "2026-12", the months a period touches. */
export function monthsOf(p: Period): string[] {
  const out: string[] = [];
  let [y, m] = p.start.split('-').map(Number);
  const [ey, em] = p.end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${pad(m)}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (month: string): string => NAMES[Number(month.slice(5, 7)) - 1];

export const inPeriod = (date: string, p: Period): boolean => date >= p.start && date <= p.end;
