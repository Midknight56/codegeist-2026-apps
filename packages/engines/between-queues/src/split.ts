// Which queue each ticket of the scope reaches: first only, second only, both, or neither.
import { parseJql, evaluate, complement, printJql, fieldsOf, dropOrder, type FieldTicket, type Node } from './jql';

export interface Split {
  /** every ticket key in the scope, in order */
  keys: string[];
  total: number;
  /** the first queue's total, as a queue screen shows it (both included) */
  first: number;
  second: number;
  onlyFirst: string[];
  onlySecond: string[];
  both: string[];
  neither: string[];
}
export type Group = 'first' | 'second' | 'both' | 'neither';

/** Keys a rule returns from outside the scope are not counted: the scope is the question. */
export function split(scope: Iterable<string>, first: Iterable<string>, second: Iterable<string>): Split {
  const keys = [...new Set(scope)];
  const a = new Set(first);
  const b = new Set(second);
  const s: Split = { keys, total: keys.length, first: 0, second: 0, onlyFirst: [], onlySecond: [], both: [], neither: [] };
  for (const k of keys) {
    const inA = a.has(k);
    const inB = b.has(k);
    if (inA) s.first++;
    if (inB) s.second++;
    (inA && inB ? s.both : inA ? s.onlyFirst : inB ? s.onlySecond : s.neither).push(k);
  }
  return s;
}

export function groupOf(s: Split, key: string): Group | 'gone' {
  if (s.both.includes(key)) return 'both';
  if (s.neither.includes(key)) return 'neither';
  if (s.onlyFirst.includes(key)) return 'first';
  if (s.onlySecond.includes(key)) return 'second';
  return 'gone';
}

const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
/** "12 tickets. 4 missing. 4 in both queues." */
export function headline(s: Split): string {
  return `${n(s.total, 'ticket', 'tickets')}. ${s.neither.length} missing. ${s.both.length} in both queues.`;
}

export type RunResult = { ok: true; split: Split } | { ok: false; reason: string; which: 'first' | 'second' };
/** Runs both rules on tickets held in the app (the public sprint). */
export function runRules(tickets: FieldTicket[], first: string, second: string, ctx: { viewer?: string } = {}): RunResult {
  const sets: string[][] = [];
  for (const [which, rule] of [['first', first], ['second', second]] as const) {
    const p = parseJql(rule);
    if (!p.ok) return { ok: false, which, reason: `The ${which} rule: ${p.reason}` };
    const keys: string[] = [];
    for (const t of tickets) {
      const r = evaluate(p.node, t, ctx);
      if (!r.ok) return { ok: false, which, reason: `The ${which} rule: ${r.reason}` };
      if (r.match) keys.push(t.key);
    }
    sets.push(keys);
  }
  return { ok: true, split: split(tickets.map((t) => t.key), sets[0], sets[1]) };
}

export type Repair = { ok: true; first: string; second: string; firstFull: string; secondFull: string; keep: 'first' | 'second'; changed: 'first' | 'second' } | { ok: false; reason: string };
const conjuncts = (n: Node): Node[] => (n.t === 'and' ? [...conjuncts(n.a), ...conjuncts(n.b)] : [n]);
const joinAnd = (parts: Node[]): Node | null => parts.reduce<Node | null>((acc, x) => (acc ? { t: 'and', a: acc, b: x } : x), null);
/** "scope AND rule", with brackets only where the rule needs them. */
export function inScope(scope: string | undefined, rule: string): string {
  const sc = dropOrder(scope ?? '');
  if (!sc) return rule;
  const p = parseJql(rule);
  const wrap = !p.ok || p.node.t === 'or';
  const sp = parseJql(sc);
  const scWrap = !sp.ok || sp.node.t === 'or';
  return `${scWrap ? `(${sc})` : sc} AND ${wrap ? `(${rule})` : rule}`;
}
/**
 * Keep one rule as it is; the other becomes "everything the kept rule leaves out", empty values included.
 * Parts of the kept rule that the scope already fixes (the same clause joined by AND in both) are left out first,
 * so the proposed rule does not reach outside the scope only to be cut back by it.
 */
export function repairFor(first: string, second: string, keep: 'first' | 'second', scope?: string): Repair {
  const kept = keep === 'first' ? first : second;
  const p = parseJql(kept);
  if (!p.ok) return { ok: false, reason: `The ${keep} rule cannot be read: ${p.reason}` };
  let node = p.node;
  const sp = scope ? parseJql(dropOrder(scope)) : null;
  if (sp?.ok) {
    const fixed = new Set(conjuncts(sp.node).map(printJql));
    const rest = conjuncts(node).filter((c) => !fixed.has(printJql(c)));
    const joined = joinAnd(rest);
    if (!joined) return { ok: false, reason: `The ${keep} rule only repeats the scope, so it takes every ticket; the other queue would be empty.` };
    node = joined;
  }
  const other = printJql(complement(node));
  const full = inScope(scope, other);
  return keep === 'first'
    ? { ok: true, first, second: other, firstFull: first, secondFull: full, keep, changed: 'second' }
    : { ok: true, first: other, second, firstFull: full, secondFull: second, keep, changed: 'first' };
}

export type ReadStatus = { complete: true } | { complete: false; status: 'denied' | 'filter-deleted' | 'page-failed' | 'capped' | 'unsupported'; detail?: string };
const PARTIAL: Record<string, string> = {
  denied: 'Jira refused a read, so some tickets may be missing from this count.',
  'filter-deleted': 'A saved filter of this check is gone, so its queue could not be read.',
  'page-failed': 'A page of results did not come back, so the count is incomplete.',
  capped: 'The scope holds more tickets than one run reads, so the count is incomplete.',
  unsupported: 'Jira could not read this rule.',
};
/** A partial read never earns a clean result. */
export function readVerdict(s: Split, read: ReadStatus): { state: 'clean' | 'faulty' | 'partial'; line: string } {
  if (!read.complete) {
    // no count of problems from a partial read: a ticket not read yet would look missing
    return { state: 'partial', line: `${PARTIAL[read.status]}${read.detail ? ` ${read.detail}` : ''} No result is given until every ticket is read.` };
  }
  return { state: s.neither.length || s.both.length ? 'faulty' : 'clean', line: headline(s) };
}

export { fieldsOf };

/** A queue set: three or more queues that must cover one scope. Each ticket should reach exactly one of them. */
export interface SetSplit { keys: string[]; total: number; counts: number[]; neither: string[]; several: { key: string; queues: number[] }[] }
export function splitSet(scope: Iterable<string>, lists: Iterable<string>[]): SetSplit {
  const keys = [...new Set(scope)];
  const sets = lists.map((l) => new Set(l));
  const s: SetSplit = { keys, total: keys.length, counts: sets.map(() => 0), neither: [], several: [] };
  for (const k of keys) {
    const inQ = sets.flatMap((q, i) => (q.has(k) ? [i] : []));
    for (const i of inQ) s.counts[i]!++;
    if (!inQ.length) s.neither.push(k);
    else if (inQ.length > 1) s.several.push({ key: k, queues: inQ });
  }
  return s;
}
/** "12 tickets. 4 missing. 1 in more than one queue." */
export function setHeadline(s: SetSplit): string {
  return `${n(s.total, 'ticket', 'tickets')}. ${s.neither.length} missing. ${s.several.length} in more than one queue.`;
}
export type SetRun = { ok: true; split: SetSplit } | { ok: false; reason: string; which: number };
/** Runs every rule of a queue set on tickets held in the app (the public week). */
export function runSet(tickets: FieldTicket[], rules: string[], ctx: { viewer?: string } = {}): SetRun {
  const lists: string[][] = [];
  for (const [i, rule] of rules.entries()) {
    const p = parseJql(rule);
    if (!p.ok) return { ok: false, which: i, reason: `Queue ${i + 1}: ${p.reason}` };
    const keys: string[] = [];
    for (const t of tickets) {
      const r = evaluate(p.node, t, ctx);
      if (!r.ok) return { ok: false, which: i, reason: `Queue ${i + 1}: ${r.reason}` };
      if (r.match) keys.push(t.key);
    }
    lists.push(keys);
  }
  return { ok: true, split: splitSet(tickets.map((t) => t.key), lists) };
}

/**
 * The repair for a queue set. The queue written as "everything else" (the last one with a "not" in it, else the last
 * queue) becomes every ticket the other queues do not take, worked out the same way as the two-queue repair, so a
 * ticket with an empty field lands in it. The other queues stay as written, so a ticket two of them both take is still
 * named after the repair: that overlap is theirs to settle, and the check says so.
 */
export type SetRepair = { ok: true; changed: number; rule: string; full: string; rules: string[]; why: string } | { ok: false; reason: string };
// "is not EMPTY" means "has a value", so it does not count; "!=", "not in" and a NOT before a clause do
const NEGATED = /!=|!~|\bnot\s+in\b|(?:^|\(|\b(?:and|or)\s)\s*not\b/i;
export function repairSet(rules: string[], scope?: string): SetRepair {
  if (rules.length < 3 || rules.length > 6) return { ok: false, reason: 'A queue set needs 3 to 6 queues.' };
  const negated = rules.map((r, n) => (NEGATED.test(r) ? n : -1)).filter((n) => n >= 0);
  const i = negated.length ? negated[negated.length - 1]! : rules.length - 1;
  // the scope's own clauses come off each kept rule first, so the new rule does not repeat them
  const sp = scope ? parseJql(dropOrder(scope)) : null;
  const fixed = sp?.ok ? new Set(conjuncts(sp.node).map(printJql)) : new Set<string>();
  const others: string[] = [];
  for (let n = 0; n < rules.length; n++) {
    if (n === i) continue;
    const p = parseJql(dropOrder(rules[n]!));
    if (!p.ok) return { ok: false, reason: `Queue ${n + 1} cannot be read: ${p.reason}` };
    const rest = joinAnd(conjuncts(p.node).filter((c) => !fixed.has(printJql(c))));
    if (!rest) return { ok: false, reason: `Queue ${n + 1} only repeats the scope, so it takes every ticket.` };
    others.push(`(${printJql(rest)})`);
  }
  const fix = repairFor(others.join(' OR '), rules[i]!, 'first');
  if (!fix.ok) return fix;
  const out = [...rules];
  out[i] = fix.second!;
  return {
    ok: true, changed: i, rule: fix.second!, full: inScope(scope, fix.second!), rules: out,
    why: `Queue ${i + 1} ${negated.length ? 'has a "not" in it, so it is the "everything else" queue' : 'is the last queue'}. It becomes every ticket the other ${rules.length - 1} queues do not take, empty fields included. The other queues stay as written.`,
  };
}
