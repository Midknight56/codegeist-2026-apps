// Find pairs of a person's saved filters and queues that look like two queues splitting one scope.
// The scope is the part both filters share at the top level (it must name a project); the rest is each queue's rule.
// A pair is kept only when its two rules are meant to split (every ticket with a value reaches exactly one), so
// queues that were never meant to cover a project are left out. Jira then runs both filters for real.
import { parseJql, printJql, type Node } from './jql';
import { relate } from './possible';
import { inScope } from './split';

export interface FilterRef { id: string; name: string; jql: string }
export interface FilterPair {
  first: FilterRef;
  second: FilterRef;
  scope: string;
  why: string;
  score: number;
  /** kinds of ticket the pair leaves out or takes twice, predicted from the rules alone */
  leaks: number;
  /** the whole repaired filter text, and which filter it replaces */
  repair?: string;
  changed?: 'first' | 'second';
  /** other scopes where the same two rules are used */
  more: string[];
}

const conjuncts = (n: Node): Node[] => (n.t === 'and' ? [...conjuncts(n.a), ...conjuncts(n.b)] : [n]);
const joinAnd = (parts: Node[]): Node => parts.reduce((acc, x) => ({ t: 'and', a: acc, b: x }));
const isProject = (n: Node) => n.t === 'clause' && n.field === 'project' && (n.op === '=' || n.op === 'in');

export const PAIR_CAP = 6;

export function filterPairs(filters: FilterRef[], cap = PAIR_CAP): FilterPair[] {
  const read = filters
    .map((f) => ({ f, p: parseJql(f.jql) }))
    .filter((x): x is { f: FilterRef; p: { ok: true; node: Node } } => x.p.ok)
    .map(({ f, p }) => ({ f, parts: conjuncts(p.node).map((n) => ({ n, text: printJql(n) })) }));
  const byRules = new Map<string, FilterPair>();
  for (let i = 0; i < read.length; i++) {
    for (let j = i + 1; j < read.length; j++) {
      const a = read[i];
      const b = read[j];
      const shared = a.parts.filter((x) => b.parts.some((y) => y.text === x.text));
      if (!shared.some((x) => isProject(x.n))) continue;
      const restA = a.parts.filter((x) => !shared.some((s) => s.text === x.text));
      const restB = b.parts.filter((x) => !shared.some((s) => s.text === x.text));
      if (!restA.length || !restB.length) continue;
      const ruleA = printJql(joinAnd(restA.map((x) => x.n)));
      const ruleB = printJql(joinAnd(restB.map((x) => x.n)));
      const scope = shared.map((s) => s.text).join(' AND ');
      const key = [ruleA, ruleB].sort().join('\n');
      const seen = byRules.get(key);
      if (seen) { if (seen.scope !== scope && !seen.more.includes(scope)) seen.more.push(scope); continue; }
      const r = relate(ruleA, ruleB);
      if (r.kind !== 'split') continue;
      const leak = r.leaks[0];
      const empty = leak ? leak.empty.map((f) => (f === 'assignee' ? 'assignee' : f)).join(' and ') : '';
      const why = leak
        ? `Meant to split: every ticket with a value reaches exactly one. A ticket where ${empty} is empty reaches ${leak.group === 'neither' ? 'neither' : 'both'}.`
        : 'Meant to split, and every kind of ticket reaches exactly one, empty values included.';
      byRules.set(key, {
        first: a.f, second: b.f, scope, why, score: r.leaks.length ? 10 + r.leaks.length : 0, leaks: r.leaks.length,
        ...(r.repair ? { repair: inScope(scope, r.repair), changed: r.changed } : {}), more: [],
      });
    }
  }
  return [...byRules.values()].sort((x, y) => y.score - x.score).slice(0, cap);
}
