// Behaviour held here: the figure on the write up, computed again from the saved counts of five public Apache trackers
// (issues.apache.org/jira, bugs created 8 Dec 2022 to 7 Dec 2026; version against component, counts only).
// apps/fair-count/tools/real-data-check.ts reads them again from the trackers.
import { describe, expect, it } from 'vitest';
import { analyse, blame, type CountTable } from '@cg/engine-fair-count';
import { PUBLIC_TABLES as tables } from '@cg/engine-fair-count/fixtures';

describe('five public Apache trackers', () => {
  const perProject = Object.fromEntries(Object.entries(tables as unknown as Record<string, CountTable>).map(([project, table]) => {
    const flagged = [...new Set(analyse(table).filter((c) => c.state === 'hot' || c.state === 'only_here').map((c) => c.col))];
    const differ = flagged.filter((col) => { const b = blame(table, col); return b.byCount && b.byShare && b.byCount.row !== b.byShare.row; });
    return [project, [flagged.length, differ.length]];
  }));
  it('has 80 components with a release above its fair share, and in 33 of them the count names another release', () => {
    expect(perProject).toEqual({ KAFKA: [16, 5], SPARK: [23, 15], FLINK: [38, 13], HBASE: [3, 0], HIVE: [0, 0] });
  });
});
