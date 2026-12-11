// The starter year plus rows as a read of the work graph would add them, for the tests of the checker. The app itself shows none.
import type { LedgerItem } from '../src/types';
import type { sampleYear } from '../src/index';

export function withGraph<T extends ReturnType<typeof sampleYear>>(y: T): T {
  const row = (id: string, kind: 'review' | 'goal' | 'team', date: string, title: string): LedgerItem => ({ id, kinds: [kind], date, title, source: 'graph', size: 0, sizeKnown: false });
  const pad = (n: number) => String(n).padStart(2, '0');
  const rows = [
    ...Array.from({ length: 18 }, (_, k) => row(`graph:review-${k + 1}`, 'review', `2026-${pad(1 + (k % 11))}-05`, 'A review of a teammate\'s change')),
    ...['Cut late payments', 'Faster supplier set up', 'Fewer repeat questions', 'Clear the backlog'].map((t, k) => row(`graph:goal-${k + 1}`, 'goal', `2026-${pad(2 + k * 2)}-01`, t)),
    ...['Operations', 'Finance'].map((t) => row(`graph:team:${t}`, 'team', y.ledger.period.start, t)),
  ];
  const items = [...y.ledger.items, ...rows].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
  return { ...y, ledger: { ...y.ledger, items, counts: { ...y.ledger.counts, reviews: 18, goals: 4, teams: 2 } } };
}
