// Possible tickets: tickets that do not exist yet. For each field the rules read, list the kinds of value a ticket
// could have (the values the rules name, another value, and empty), then say which queue each kind would reach.
// A possible ticket never gets a Jira key. This needs no ticket data, so it also works on a site's own fields.
import { parseJql, evaluate, fieldsOf, complement, printJql, dropOrder, setMark, ABSENT, RELEASED, UNRELEASED, ALWAYS_FILLED, type Node, type Value } from './jql';

type Kind = { word: string; value: unknown };
const VIEWER = '\u0000viewer';
const OTHER = '\u0000other';
/** Plain words for the two fields every team has. Other fields get their kinds from the rules. */
const KNOWN: Record<string, Kind[]> = {
  assignee: [{ word: 'me', value: VIEWER }, { word: 'someone else', value: OTHER }, { word: 'nobody', value: null }],
  'story points': [{ word: 'none', value: null }, { word: 'zero', value: 0 }, { word: 'some', value: 3 }],
};
const EMPTY_WORD: Record<string, string> = { assignee: 'nobody', 'story points': 'none' };
/** Fields with built-in kinds beyond the values a rule names. */
const OTHER_WORD: Record<string, string> = { priority: 'another priority', component: 'another component', labels: 'another label', fixversion: 'another version' };
/** Fields that hold more than one value at once. On them Jira reads != and NOT IN as "does not contain"
 * (measured on Apache Hadoop: 1,259 tickets with component fs, 22 of them also common, 1,237 with fs and != common). */
const MULTI = new Set(['component', 'labels', 'fixversion']);
const COMBO_CAP = 729;
export const PREDICTABLE = [...Object.keys(KNOWN), ...Object.keys(OTHER_WORD)];

function clausesOn(n: Node, field: string, out: Extract<Node, { t: 'clause' }>[] = []) {
  if (n.t === 'clause') { if (n.field === field) out.push(n); }
  else if (n.t === 'not') clausesOn(n.a, field, out);
  else { clausesOn(n.a, field, out); clausesOn(n.b, field, out); }
  return out;
}

/** The kinds of value one field can take, read from the rules. A string is the reason it cannot be predicted. */
function kindsOf(field: string, nodes: Node[]): Kind[] | string {
  const kinds: Kind[] = [...(KNOWN[field] ?? [])];
  const add = (k: Kind) => { if (!kinds.some((x) => x.value === k.value || (x.value !== null && k.value !== null && String(x.value).toLowerCase() === String(k.value).toLowerCase()))) kinds.push(k); };
  let numeric = field === 'story points';
  let versionFn = false;
  let named = false;
  const lit = (v: Value): string | null => {
    if (v.k === 'fn') {
      const fn = v.name.toLowerCase();
      if (field === 'fixversion' && (fn === 'releasedversions' || fn === 'unreleasedversions')) {
        versionFn = true;
        add({ word: 'a released version', value: RELEASED });
        add({ word: 'an unreleased version', value: UNRELEASED });
        return null;
      }
      // any other function hands back a set of values: one kind of ticket per function, taken as its own set. Not on
      // owner, where "me" may be in the set (membersOf), which no rule says
      if (fn !== 'currentuser') {
        if (KNOWN[field]) return `The function ${v.name}() on ${field} cannot be predicted.`;
        add({ word: `from ${v.name}(${v.args.join(', ')})`, value: setMark(v) });
        return null;
      }
      add({ word: 'me', value: VIEWER });
    } else if (v.k === 'lit') { named = true; add({ word: String(v.v), value: v.v }); }
    else if (v.k === 'list') for (const i of v.items) { const r = lit(i); if (r) return r; }
    return null;
  };
  for (const n of nodes.flatMap((x) => clausesOn(x, field))) {
    if (n.op === '~' || n.op === '!~') return `These rules search the text of ${field}, which cannot be predicted.`;
    if (n.op === '>' || n.op === '>=' || n.op === '<' || n.op === '<=') {
      if (n.value.k !== 'lit' || typeof n.value.v !== 'number') return `"${n.op}" on ${field} needs a number.`;
      numeric = true;
      for (const d of [-1, 0, 1]) add({ word: String(n.value.v + d), value: n.value.v + d });
      continue;
    }
    const r = lit(n.value);
    if (r) return r;
  }
  if (versionFn && named) return `Whether a named version of ${field} is released cannot be predicted.`;
  if (!KNOWN[field]) {
    if (numeric) {
      const top = Math.max(0, ...kinds.map((k) => Number(k.value)).filter(Number.isFinite));
      add({ word: String(top + 10), value: top + 10 });
    } else if (!versionFn) add({ word: OTHER_WORD[field] ?? 'another value', value: OTHER });
    // project, status and work type are never empty, so no possible ticket leaves them empty
    if (!ALWAYS_FILLED.has(field)) add({ word: 'empty', value: null });
  }
  // a ticket whose work type has no priority field: no clause on priority matches it (measured on jira.atlassian.com)
  if (field === 'priority') add({ word: 'not on this work type', value: ABSENT });
  if (MULTI.has(field)) {
    // two values on one ticket: the kind that lands in both queues of a split by value
    const plain = kinds.filter((k) => k.value !== null && k.value !== OTHER && k.value !== ABSENT);
    const other = kinds.find((k) => k.value === OTHER);
    if (plain.length >= 2) add({ word: `${plain[0].word} and ${plain[1].word}`, value: [plain[0].value, plain[1].value] });
    else if (plain.length === 1 && other) add({ word: `${plain[0].word} and ${other.word}`, value: [plain[0].value, OTHER] });
  }
  return kinds;
}

export interface PossibleRow {
  label: string;
  assumptions: Record<string, string>;
  /** the fields this kind of ticket leaves empty */
  empty: string[];
  group: 'first' | 'second' | 'both' | 'neither';
}
export type Possible = { ok: true; fields: string[]; rows: PossibleRow[] } | { ok: false; reason: string };

const fieldWord = (f: string) => (f === 'assignee' ? 'owner' : f);

export function possibleTickets(first: string, second: string): Possible {
  const a = parseJql(first);
  if (!a.ok) return { ok: false, reason: `The first rule: ${a.reason}` };
  const b = parseJql(second);
  if (!b.ok) return { ok: false, reason: `The second rule: ${b.reason}` };
  const fields = [...new Set([...fieldsOf(a.node), ...fieldsOf(b.node)])].sort();
  const domains: Record<string, Kind[]> = {};
  for (const f of fields) {
    const k = kindsOf(f, [a.node, b.node]);
    if (typeof k === 'string') return { ok: false, reason: `${k} For tickets not made yet, the app could not read this rule.` };
    domains[f] = k;
  }
  if (fields.reduce((n, f) => n * domains[f].length, 1) > COMBO_CAP) return { ok: false, reason: 'These rules read too many fields and values to list every kind of ticket.' };
  let combos: Record<string, Kind>[] = [{}];
  for (const f of fields) combos = combos.flatMap((c) => domains[f].map((d) => ({ ...c, [f]: d })));
  const rows: PossibleRow[] = combos.map((c) => {
    const t = { key: '', fields: Object.fromEntries(Object.entries(c).map(([f, d]) => [f, d.value])) };
    const inA = (evaluate(a.node, t, { viewer: VIEWER }) as { match: boolean }).match;
    const inB = (evaluate(b.node, t, { viewer: VIEWER }) as { match: boolean }).match;
    const assumptions = Object.fromEntries(Object.entries(c).map(([f, d]) => [f, d.value === null ? EMPTY_WORD[f] ?? 'empty' : d.word]));
    const words = Object.entries(assumptions).map(([f, w]) => `${fieldWord(f)} ${w}`).join(', ');
    const empty = Object.entries(c).filter(([, d]) => d.value === null).map(([f]) => f);
    // a rule with currentUser() is a personal queue: each person sees their own copy. A ticket someone else owns that
    // neither rule takes for me may sit in that person's own copy, so it is not a gap (round 40, gallery 16b)
    if (!inA && !inB && t.fields.assignee === OTHER) {
      const ownA = (evaluate(a.node, t, { viewer: OTHER }) as { match: boolean }).match;
      const ownB = (evaluate(b.node, t, { viewer: OTHER }) as { match: boolean }).match;
      if (ownA || ownB) return { label: `A possible ticket: ${words}, seen in the owner's own copy`, assumptions, empty, group: ownA && ownB ? 'both' : ownA ? 'first' : 'second' };
    }
    return { label: `A possible ticket: ${words}`, assumptions, empty, group: inA && inB ? 'both' : inA ? 'first' : inB ? 'second' : 'neither' };
  });
  return { ok: true, fields, rows };
}

/**
 * A fix someone posted: is it right beside the queue it should complete? Every kind of ticket inside the scope must
 * reach exactly one of the two rules, and no kind outside the scope may reach either. "none" means the fix reaches no
 * kind of ticket at all. Each list holds the kinds in words, for example "owner nobody".
 */
export type FixVerdict =
  | { ok: true; neither: string[]; both: string[]; outside: string[]; none: boolean }
  | { ok: false; reason: string };
export function checkFix(keep: string, fix: string, scope?: string): FixVerdict {
  const rules = [keep, fix, ...(scope ? [scope] : [])].map((r) => parseJql(dropOrder(r)));
  for (const r of rules) if (!r.ok) return { ok: false, reason: r.reason };
  const nodes = rules.map((r) => (r as { node: Node }).node);
  const fields = [...new Set(nodes.flatMap((n) => [...fieldsOf(n)]))].sort();
  const domains: Record<string, Kind[]> = {};
  for (const f of fields) {
    const k = kindsOf(f, nodes);
    if (typeof k === 'string') return { ok: false, reason: k };
    domains[f] = k;
  }
  if (fields.reduce((n, f) => n * domains[f].length, 1) > COMBO_CAP) return { ok: false, reason: 'These rules read too many fields and values to list every kind of ticket.' };
  let combos: Record<string, Kind>[] = [{}];
  for (const f of fields) combos = combos.flatMap((c) => domains[f].map((d) => ({ ...c, [f]: d })));
  const out = { neither: [] as string[], both: [] as string[], outside: [] as string[] };
  let reached = false;
  // without a scope, the scope is the project the keep rule names, when it names one
  const projectOf = (n: Node): string | null => n.t === 'clause' ? (n.field === 'project' && n.op === '=' && n.value.k === 'lit' ? String(n.value.v) : null) : n.t === 'and' ? projectOf(n.a) ?? projectOf(n.b) : null;
  const project = scope ? null : projectOf(nodes[0]);
  // inside the scope, the scope's own fields go without saying
  const scopeFields = scope ? fieldsOf(nodes[2]) : new Set(project === null ? [] : ['project']);
  for (const c of combos) {
    const t = { key: '', fields: Object.fromEntries(Object.entries(c).map(([f, d]) => [f, d.value])) };
    const m = nodes.map((n) => (evaluate(n, t, { viewer: VIEWER }) as { match: boolean }).match);
    const say = (skip: Set<string>) => Object.entries(c).filter(([f]) => !skip.has(f)).map(([f, d]) => `${fieldWord(f)} ${d.value === null ? EMPTY_WORD[f] ?? 'empty' : d.word}`).join(', ');
    const inScope = scope ? m[2] : project === null || String(c.project?.value ?? '').toLowerCase() === project.toLowerCase();
    if (m[1]) reached = true;
    if (!inScope) { if (m[0] || m[1]) out.outside.push(say(new Set())); continue; }
    const words = say(scopeFields);
    if (m[0] && m[1]) out.both.push(words);
    else if (!m[0] && !m[1]) out.neither.push(words);
  }
  return { ok: true, ...out, none: !reached };
}

export type Relation =
  | { kind: 'split'; leaks: { label: string; empty: string[]; group: 'both' | 'neither' }[]; repair?: string; changed?: 'first' | 'second' }
  | { kind: 'not-split'; reason: string }
  | { kind: 'unknown'; reason: string };

const negative = (n: Node): boolean =>
  n.t === 'not' || (n.t === 'clause' && (n.op === '!=' || n.op === 'not in' || n.op === '!~')) || ((n.t === 'and' || n.t === 'or') && (negative(n.a) || negative(n.b)));

/**
 * Are two rules meant to split tickets between them? Yes when every kind of ticket whose fields all have a value
 * reaches exactly one rule, and each rule takes some kind of ticket. Then the leaks are the kinds with an empty field that reach
 * neither or both, and the repair keeps the rule with no "not" in it and makes the other take everything else.
 */
export function relate(first: string, second: string): Relation {
  const p = possibleTickets(first, second);
  if (!p.ok) return { kind: 'unknown', reason: p.reason };
  const filled = p.rows.filter((r) => !r.empty.length);
  const one = filled.every((r) => r.group === 'first' || r.group === 'second');
  const takes = (g: string) => p.rows.some((r) => r.group === g);
  if (!filled.length || !one || !takes('first') || !takes('second')) {
    const twice = filled.find((r) => r.group === 'both');
    const none = filled.find((r) => r.group === 'neither');
    return { kind: 'not-split', reason: twice ? `${twice.label.replace(/^A possible ticket: /, 'A ticket with ')} is in both, so these are not two halves.` : none ? `${none.label.replace(/^A possible ticket: /, 'A ticket with ')} is in neither, so these do not cover the scope.` : 'One rule takes nothing the other leaves.' };
  }
  const leaks = p.rows.filter((r) => r.group === 'both' || r.group === 'neither').map((r) => ({ label: r.label.replace(/^A possible ticket: /, ''), empty: r.empty, group: r.group as 'both' | 'neither' }));
  if (!leaks.length) return { kind: 'split', leaks };
  const a = parseJql(first);
  const b = parseJql(second);
  if (!a.ok || !b.ok) return { kind: 'unknown', reason: 'A rule cannot be read.' };
  const changed: 'first' | 'second' = negative(a.node) && !negative(b.node) ? 'first' : 'second';
  const kept = changed === 'first' ? b.node : a.node;
  return { kind: 'split', leaks, repair: printJql(complement(kept)), changed };
}

const conj = (n: Node): Node[] => (n.t === 'and' ? [...conj(n.a), ...conj(n.b)] : [n]);
/** A rule without the parts the scope already fixes, as text. */
function withoutScope(rule: string, scope?: string): string {
  const r = parseJql(dropOrder(rule));
  const sc = scope ? parseJql(dropOrder(scope)) : null;
  if (!r.ok || !sc?.ok) return dropOrder(rule);
  const fixed = new Set(conj(sc.node).map(printJql));
  const rest = conj(r.node).filter((c) => !fixed.has(printJql(c)));
  return rest.length ? printJql(rest.reduce((a, b) => ({ t: 'and', a, b }))) : dropOrder(rule);
}
function negatedFields(n: Node, under = false, out = new Set<string>(), valuesOnly = false): Set<string> {
  const text = (c: Extract<Node, { t: 'clause' }>) => c.op === '~' || c.op === '!~';
  if (n.t === 'not') negatedFields(n.a, !under, out, valuesOnly);
  else if (n.t === 'clause') {
    if (valuesOnly && text(n)) return out;
    if ((under && n.op !== '!=' && n.op !== 'not in' && n.op !== '!~') || (!under && (n.op === '!=' || n.op === 'not in' || n.op === '!~'))) out.add(n.field);
  } else { negatedFields(n.a, under, out, valuesOnly); negatedFields(n.b, under, out, valuesOnly); }
  return out;
}

/**
 * The quick fix people post on the forum: add "OR field is EMPTY" to the end of the rule with a "not" in it.
 * Returns that rule and the kinds of ticket it would still put in both queues or in neither. On a rule with more
 * than one part, the added OR binds loosely and can pull in tickets the other queue already takes.
 */
export function quickFix(first: string, second: string, changed: 'first' | 'second', scope?: string): { rule: string; both: string[]; neither: string[] } | null {
  const a = withoutScope(first, scope);
  const b = withoutScope(second, scope);
  const target = changed === 'first' ? a : b;
  const p = parseJql(target);
  if (!p.ok) return null;
  const fields = [...negatedFields(p.node)];
  if (!fields.length) return null;
  const rule = `${target} OR ${fields.map((f) => printJql({ t: 'clause', field: f, op: 'is', value: { k: 'empty' } })).join(' OR ')}`;
  const r = possibleTickets(changed === 'first' ? rule : a, changed === 'second' ? rule : b);
  if (!r.ok) return null;
  const words = (g: string) => r.rows.filter((x) => x.group === g).map((x) => x.label.replace(/^A possible ticket: /, ''));
  return { rule, both: words('both'), neither: words('neither') };
}


/**
 * One rule on its own: the fields where it takes a ticket with some value but drops the same ticket when that field
 * is empty, only because of a "not" on the field. A rule that names the empty value on that field (is EMPTY,
 * is not EMPTY, != EMPTY) was written with emptiness in mind and is not counted.
 */
export function dropsEmpty(rule: string): { ok: true; fields: string[] } | { ok: false; reason: string } {
  const p = parseJql(dropOrder(rule));
  if (!p.ok) return { ok: false, reason: p.reason };
  const named = new Set<string>();
  const walk = (n: Node) => {
    if (n.t === 'clause') { if (n.value.k === 'empty') named.add(n.field); }
    else if (n.t === 'not') walk(n.a);
    else { walk(n.a); walk(n.b); }
  };
  walk(p.node);
  // a field whose only "not" is a text search (!~) is left out: what text an empty field holds cannot be predicted
  const textOnly = (f: string) => { const n = negatedFields(p.node, false, new Set(), true); return !n.has(f); };
  const candidates = [...negatedFields(p.node)].filter((f) => !named.has(f) && !ALWAYS_FILLED.has(f.toLowerCase()) && !textOnly(f));
  if (!candidates.length) return { ok: true, fields: [] };
  // the same rule, with every "not" on the field also taking the empty value: what the author most likely meant
  const isEmpty = (f: string): Node => ({ t: 'clause', field: f, op: 'is', value: { k: 'empty' } });
  const notEmpty = (f: string): Node => ({ t: 'clause', field: f, op: 'is not', value: { k: 'empty' } });
  const meant = (n: Node, f: string, under = false): Node => {
    if (n.t === 'not') return { t: 'not', a: meant(n.a, f, !under) };
    if (n.t === 'clause') {
      if (n.field !== f) return n;
      const neg = n.op === '!=' || n.op === 'not in' || n.op === '!~';
      if (!under && neg) return { t: 'or', a: n, b: isEmpty(f) };
      if (under && !neg) return { t: 'and', a: n, b: notEmpty(f) };
      return n;
    }
    return { t: n.t, a: meant(n.a, f, under), b: meant(n.b, f, under) };
  };
  const fields: string[] = [];
  // a clause the reader cannot predict on another field (a text search, a date, a function) becomes a free yes or
  // no: every kind of ticket is still tried both ways, so a loss on the field is found and none is made up
  const unpredictable = (n: Extract<Node, { t: 'clause' }>) =>
    n.op === '~' || n.op === '!~' ||
    ((n.op === '>' || n.op === '>=' || n.op === '<' || n.op === '<=') && !(n.value.k === 'lit' && typeof n.value.v === 'number')) ||
    (n.value.k === 'fn' && n.value.name.toLowerCase() !== 'currentuser') ||
    (n.value.k === 'list' && n.value.items.some((i) => i.k === 'fn' && i.name.toLowerCase() !== 'currentuser'));
  let free = 0;
  const freed = (n: Node, f: string): Node => {
    if (n.t === 'clause') return n.field !== f && unpredictable(n) ? { t: 'clause', field: `free${++free}`, op: '=', value: { k: 'lit', v: 'yes' } } : n;
    if (n.t === 'not') return { t: 'not', a: freed(n.a, f) };
    return { t: n.t, a: freed(n.a, f), b: freed(n.b, f) };
  };
  for (const f of candidates) {
    free = 0;
    const base = freed(p.node, f);
    const r = possibleTickets(printJql(base), printJql(meant(base, f)));
    if (!r.ok) return { ok: false, reason: r.reason };
    if (r.rows.some((x) => x.group === 'second' && x.empty.includes(f))) fields.push(f);
  }
  return { ok: true, fields: fields.sort() };
}

/**
 * Which queue is most likely right as it is: the one that names what it takes. The other is written as "everything
 * else" with a "not", so it is the one that loses tickets with the field empty. One line of reason for the page.
 */
export function suggestKeep(first: string, second: string): { keep: 'first' | 'second'; why: string } {
  const a = dropsEmpty(first);
  const b = dropsEmpty(second);
  const fa = a.ok ? a.fields : [];
  const fb = b.ok ? b.fields : [];
  if (fb.length && !fa.length) return { keep: 'first', why: `Picked for you: the first queue names what it takes. The second is "everything else" with a "not" on ${fb[0]}, so it is the one that drops tickets with no ${fb[0]}.` };
  if (fa.length && !fb.length) return { keep: 'second', why: `Picked for you: the second queue names what it takes. The first is "everything else" with a "not" on ${fa[0]}, so it is the one that drops tickets with no ${fa[0]}.` };
  return { keep: 'first', why: 'Both queues are written the same way, so the first is kept. Pick the other if it is the one you trust.' };
}

/**
 * A service desk's repair. Its team queues may overlap (a request can be in two), but every open request should be in
 * one. The repair adds one queue: every open request no team queue takes, worked out the same way as the two queue
 * repair, so a request with an empty field lands in it. The team queues stay as written. "before" names the kinds of
 * request not made yet that no team queue takes; "after" counts the kinds that reach no queue, or a team queue and
 * the new one, once it is added.
 */
export type DeskRepair =
  /** queue: the text to paste into a service desk queue. Jira filters a queue by its project already, so it has no project clause. */
  | { ok: true; rule: string; full: string; queue: string; before: string[]; after: { neither: number; both: number } }
  | { ok: false; reason: string };
export function deskRepair(team: string[], scope: string): DeskRepair {
  if (!team.length) return { ok: false, reason: 'This service desk has no team queue to repair.' };
  const sp = parseJql(dropOrder(scope));
  const fixed = sp.ok ? new Set(conjunctsOf(sp.node).map(printJql)) : new Set<string>();
  const parts: string[] = [];
  for (const [n, t] of team.entries()) {
    const p = parseJql(dropOrder(t));
    if (!p.ok) return { ok: false, reason: `Team queue ${n + 1} cannot be read: ${p.reason}` };
    const rest = conjunctsOf(p.node).filter((c) => !fixed.has(printJql(c)));
    if (!rest.length) return { ok: false, reason: `Team queue ${n + 1} only repeats the scope, so it takes every request.` };
    parts.push(`(${rest.map(printJql).join(' AND ')})`);
  }
  const union = parts.join(' OR ');
  const u = parseJql(union);
  if (!u.ok) return { ok: false, reason: u.reason };
  const rule = printJql(complement(u.node));
  const p = possibleTickets(union, rule);
  if (!p.ok) return { ok: false, reason: p.reason };
  const words = (r: PossibleRow) => r.label.replace(/^A possible ticket: /, '');
  return {
    ok: true, rule, full: `${dropOrder(scope)} AND (${rule})`,
    queue: (() => { const rest = sp.ok ? conjunctsOf(sp.node).map(printJql).filter((c) => !/^project\s*(=|in\b)/i.test(c)) : []; return rest.length ? `${rest.join(' AND ')} AND (${rule})` : rule; })(),
    before: p.rows.filter((r) => r.group === 'second').map(words),
    after: { neither: p.rows.filter((r) => r.group === 'neither').length, both: p.rows.filter((r) => r.group === 'both').length },
  };
}
function conjunctsOf(n: Node): Node[] {
  return n.t === 'and' ? [...conjunctsOf(n.a), ...conjunctsOf(n.b)] : [n];
}
