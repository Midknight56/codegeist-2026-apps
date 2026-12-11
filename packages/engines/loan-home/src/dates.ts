import type { Loan } from './types';

const DAY = 86_400_000;

export function toMs(iso: string): number {
  return Date.parse(iso + 'T00:00:00Z');
}
export function addDays(iso: string, n: number): string {
  return new Date(toMs(iso) + n * DAY).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / DAY);
}
export function addYears(iso: string, n: number): string {
  const d = new Date(toMs(iso));
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
/** A real calendar date written as YYYY-MM-DD. */
export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(toMs(s));
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The end date that counts: the new end of an extension once it is a real date, otherwise the loan's own end. */
export function effectiveEnd(loan: Loan): string {
  const n = loan.extension?.newEnd?.trim();
  return n && isIsoDate(n) ? n : loan.end;
}

/**
 * The yearly condition and display checks of a running loan that were not done, by due date. `alertLeadDays` is how
 * far ahead a due date is looked for. `earlyDays` is how many days before the anniversary a check still counts for it.
 */
export function yearlyDue(loan: Loan, today: string, alertLeadDays: number, earlyDays: number = alertLeadDays): string[] {
  if (!loan.start || !isIsoDate(loan.start)) return [];
  const end = effectiveEnd(loan);
  const checks = [...loan.yearlyChecks].sort();
  const used = new Set<number>();
  const out: string[] = [];
  for (let n = 1; ; n++) {
    const due = addYears(loan.start, n);
    if (due > today && daysBetween(today, due) > alertLeadDays) break;
    if (end && due >= end) break;
    const from = addDays(due, -earlyDays);
    const to = addYears(due, 1);
    const i = checks.findIndex((c, k) => !used.has(k) && c >= from && c < to);
    if (i >= 0) used.add(i);
    else out.push(due);
    if (n > 60) break;
  }
  return out;
}

export interface DueItem { kind: 'yearly-check' | 'insurance-renewal' | 'loan-end'; date: string; daysLeft: number; label: string }

const RUNNING = ['sent', 'on-loan', 'extended'];

/** Dates that matter: each opens a work item in time. Negative days left means late. */
export function dueItems(loan: Loan, today: string, leadDays: number): DueItem[] {
  const out: DueItem[] = [];
  const add = (kind: DueItem['kind'], date: string, label: string) => {
    const daysLeft = daysBetween(today, date);
    if (daysLeft <= leadDays) out.push({ kind, date, daysLeft, label });
  };
  if (RUNNING.includes(loan.status)) {
    for (const d of yearlyDue(loan, today, leadDays)) add('yearly-check', d, 'Yearly condition and display check');
    add('loan-end', effectiveEnd(loan), 'The loan ends');
  }
  if (['agreed', 'ready', ...RUNNING].includes(loan.status) && loan.insurance?.renewal) {
    add('insurance-renewal', loan.insurance.renewal, 'Insurance or indemnity renewal');
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
