import { plural } from '@cg/kit';
import type { Cell } from './stats';
import type { CountTable } from './table';
import { analyse, fourCounts } from './table';
import { EVANS_2001, type Rules } from './stats';

export const one = (x: number | null | undefined): string => (x === null || x === undefined || !Number.isFinite(x) ? '' : (Math.round(x * 10) / 10).toFixed(1));

/** The cell in plain words: "19 of 64 tickets in 5.2 are login loop. In the other releases, 26 of 360. Ratio 4.1 (range 2.4 to 7.0)." */
export function cellSentence(c: Cell, labels: { row: string; col: string } = { row: 'releases', col: '' }, floor: number = EVANS_2001.floor): string {
  const others = labels.row.endsWith('s') ? labels.row : `${labels.row}s`;
  const head = `${c.a} of ${c.rowTotal} tickets in ${c.row} are ${c.col}. In the other ${others}, ${c.b} of ${c.otherTotal}.`;
  switch (c.state) {
    case 'not_over':
      if (c.ratio === null) return `${head} Seen only in ${c.row} (${plural(c.a, 'ticket')}), too few to rule out chance. No ratio is shown.`;
    // falls through
    case 'hot':
      return `${head} Ratio ${one(c.ratio)}${c.range ? ` (range ${one(c.range.low)} to ${one(c.range.high)})` : ''}.`;
    case 'too_few':
      return `${head} Too few to tell: under ${Math.max(floor, EVANS_2001.floor)} tickets.`;
    case 'only_here':
      return `${head} Seen only in ${c.row} (${plural(c.a, 'ticket')}). No ratio is shown.`;
    default:
      return `${head} Nothing outside ${c.row} to compare with.`;
  }
}

export function verdictWords(c: Cell): string {
  if (c.state === 'hot') return `${one(c.ratio)} times its share. Above its fair share.`;
  if (c.state === 'only_here') return `Seen only here (${plural(c.a, 'ticket')}). Above its fair share.`;
  if (c.state === 'not_over') return c.ratio === null ? `Seen only here (${plural(c.a, 'ticket')}). Not over: this could be chance.` : `${one(c.ratio)} times its share. Not over.`;
  if (c.state === 'too_few') return 'Too few to tell.';
  return 'Nothing to compare with.';
}

export interface Blame { byCount: Cell | null; byShare: Cell | null; totalOfKind: number }

/** For one kind of problem: the row with the most tickets, and the row with the highest ratio. They often differ. */
export function blame(t: CountTable, col: string, rules: Rules = EVANS_2001): Blame {
  const cells = analyse(t, rules).filter((c) => c.col === col);
  const byCount = [...cells].sort((x, y) => y.a - x.a)[0] ?? null;
  // only a release that the test holds above its fair share is blamed by share
  const ranked = cells.filter((c) => c.state === 'hot').sort((x, y) => (y.ratio as number) - (x.ratio as number));
  const byShare = ranked[0] ?? cells.find((c) => c.state === 'only_here') ?? null;
  return { byCount, byShare, totalOfKind: cells.reduce((s, c) => s + c.a, 0) };
}

/** "The count blames 5.1: 20 of the 45 login loop tickets are in it. The share blames 5.2: 19 of its 64 tickets, 4.1 times its share." */
export function blameSentence(t: CountTable, col: string, rules: Rules = EVANS_2001, rowLabel = 'release'): string {
  const b = blame(t, col, rules);
  if (!b.byCount || b.totalOfKind === 0) return `No ${col} tickets in this window.`;
  const count = `The count blames ${b.byCount.row}: ${b.byCount.a} of the ${b.totalOfKind} ${col} tickets ${b.byCount.a === 1 ? 'is' : 'are'} in it.`;
  if (!b.byShare) {
    return t.rows.length < 2
      ? `${count} Only one ${rowLabel} in this window, nothing to compare with.`
      : analyse(t, rules).some((c) => c.col === col && c.state === 'not_over')
        ? `${count} No ${rowLabel} has more ${col} than its share.`
        : `${count} No ${rowLabel} has enough ${col} tickets to judge by share.`;
  }
  const share = b.byShare.ratio === null ? 'seen only there' : `${one(b.byShare.ratio)} times its share`;
  if (b.byShare.row === b.byCount.row) return `${count} The share blames the same one: ${b.byShare.a} of its ${b.byShare.rowTotal} tickets, ${share}.`;
  return `${count} The share blames ${b.byShare.row}: ${b.byShare.a} of its ${b.byShare.rowTotal} tickets, ${share}.`;
}

export { fourCounts };
