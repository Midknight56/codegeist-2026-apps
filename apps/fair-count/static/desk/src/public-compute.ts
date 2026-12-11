// The sums behind the public trackers tab. They take seconds, so no screen runs them: tools/make-public-cases.ts runs
// them once and writes public-cases.json, and a test holds that file to what these give.
import { PUBLIC_TABLES } from '@cg/engine-fair-count/fixtures';
import { analyse, blame, EVANS_2001 } from './model';

/** The components of a public tracker where the release with the most bugs is not the one with more than its share. */
export function computePublicKinds(project: string): string[] {
  const table = PUBLIC_TABLES[project];
  const over = [...new Set(analyse(table, EVANS_2001).filter((c) => c.state === 'hot' || c.state === 'only_here').map((c) => c.col))];
  return over
    .map((col) => ({ col, b: blame(table, col, EVANS_2001) }))
    .filter((x) => x.b.byCount && x.b.byShare && x.b.byCount.row !== x.b.byShare.row)
    .sort((a, b) => b.b.byShare!.a - a.b.byShare!.a)
    .map((x) => x.col);
}

/** Every case behind the figure on the page: tracker by tracker, component by component, with what the table shows. */
export function computePublicCases() {
  return Object.keys(PUBLIC_TABLES).flatMap((project) => computePublicKinds(project).map((col) => {
    const b = blame(PUBLIC_TABLES[project], col, EVANS_2001);
    return {
      project,
      col,
      b: {
        totalOfKind: b.totalOfKind,
        byCount: { row: b.byCount!.row, a: b.byCount!.a },
        byShare: { row: b.byShare!.row, a: b.byShare!.a, rowTotal: b.byShare!.rowTotal, ratio: b.byShare!.ratio },
      },
    };
  }));
}
