// Tideline: a made up phone app. 424 support tickets in three releases and six kinds, with one planted problem:
// the login loop in release 5.2 (plan section 13).
import type { Ticket } from '../table';

export const SAMPLE_APP = 'Tideline';
export const RELEASES = ['5.0', '5.1', '5.2'] as const;
export const KINDS = ['login loop', 'crash on launch', 'slow sync', 'payment error', 'notification bug', 'layout glitch'] as const;

/** tickets by release and kind */
export const SAMPLE_COUNTS: Record<string, Record<string, number>> = {
  '5.0': { 'login loop': 6, 'crash on launch': 41, 'slow sync': 36, 'payment error': 30, 'notification bug': 21, 'layout glitch': 14 },
  '5.1': { 'login loop': 20, 'crash on launch': 55, 'slow sync': 49, 'payment error': 41, 'notification bug': 28, 'layout glitch': 19 },
  '5.2': { 'login loop': 19, 'crash on launch': 15, 'slow sync': 12, 'payment error': 11, 'notification bug': 5, 'layout glitch': 2 },
};

export function sampleTickets(): Ticket[] {
  const out: Ticket[] = [];
  let n = 0;
  for (const r of RELEASES) for (const k of KINDS) for (let i = 0; i < SAMPLE_COUNTS[r][k]; i++) out.push({ key: `TL-${++n}`, rows: [r], cols: [k] });
  return out;
}

/** The sample as Jira work items: summary, affects version, and a label "kind-<kind with dashes>". */
export function sampleIssuePlan() {
  return sampleTickets().map((t, i) => ({
    ref: t.key,
    summary: `${t.cols[0][0].toUpperCase()}${t.cols[0].slice(1)} reported on ${t.rows[0]} (${String(i + 1).padStart(3, '0')})`,
    release: t.rows[0],
    kindLabel: `kind-${t.cols[0].replace(/ /g, '-')}`,
  }));
}
export const SAMPLE_LABEL_PREFIX = 'kind-';

export const SAMPLE_LINE = 'The count blames 5.1: 20 of the 45 login loop tickets are in it. The share blames 5.2: 19 of its 64 tickets, 4.1 times its share.';
