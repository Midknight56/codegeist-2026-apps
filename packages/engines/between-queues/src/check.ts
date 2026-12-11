// A saved check: the tickets that once went wrong, each with the one queue it should reach.
// Run it again after any edit to the rules: a remembered ticket in neither queue, in both, or no longer
// in the scope fails the check, by name.
import { groupOf, type Split, type Group } from './split';

export interface CheckCase { key: string; expect: 'first' | 'second'; was: 'both' | 'neither' }
export interface SavedCheck {
  name: string;
  scope: string;
  first: string;
  second: string;
  keep: 'first' | 'second';
  cases: CheckCase[];
  createdAt?: string;
}
export interface CheckRun {
  pass: boolean;
  failing: { key: string; expect: 'first' | 'second'; got: Group | 'gone' }[];
  /** tickets not remembered by the check that are now missing or counted twice */
  newProblems: { key: string; got: 'both' | 'neither' }[];
  line: string;
}

/**
 * The intent decides where each problem ticket belongs. Keep the first queue: a ticket in both stays in the first,
 * a ticket in neither goes to the second. Keep the second: the other way round.
 */
export function makeCheck(spec: Omit<SavedCheck, 'cases'>, s: Split): SavedCheck {
  const kept = spec.keep;
  const other: 'first' | 'second' = kept === 'first' ? 'second' : 'first';
  const cases: CheckCase[] = [
    ...s.both.map((key) => ({ key, expect: kept, was: 'both' as const })),
    ...s.neither.map((key) => ({ key, expect: other, was: 'neither' as const })),
  ];
  return { ...spec, cases };
}

export function runCheck(c: SavedCheck, s: Split): CheckRun {
  const failing: CheckRun['failing'] = [];
  for (const cs of c.cases) {
    const got = groupOf(s, cs.key);
    if (got !== cs.expect) failing.push({ key: cs.key, expect: cs.expect, got });
  }
  const known = new Set(c.cases.map((x) => x.key));
  const newProblems = [
    ...s.neither.filter((k) => !known.has(k)).map((key) => ({ key, got: 'neither' as const })),
    ...s.both.filter((k) => !known.has(k)).map((key) => ({ key, got: 'both' as const })),
  ];
  const pass = failing.length === 0 && newProblems.length === 0;
  const word = (g: Group | 'gone') => (g === 'neither' ? 'in neither queue' : g === 'both' ? 'in both queues' : g === 'gone' ? 'no longer in the scope' : `in the ${g} queue`);
  const line = pass
    ? `Passed. All ${c.cases.length} remembered tickets reach one queue each.`
    : `Failed. ${[...failing.map((f) => `${f.key} is ${word(f.got)}, it should be in the ${f.expect} queue`), ...newProblems.map((p) => `${p.key} is new and ${word(p.got)}`)].join('. ')}.`;
  return { pass, failing, newProblems, line };
}
