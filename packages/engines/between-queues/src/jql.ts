// A small part of JQL (Jira's query language), read the way Jira reads it.
// Jira's own rules (support.atlassian.com, "JQL operators"):
//   "typing field != value is the same as typing NOT field = value"
//   "The != operator will not match a field that has no value"; the same for NOT IN.
// So a comparison with an empty field is neither true nor false: it is "unknown", and only "yes" matches.
// This reader is used for the public sprint and for possible tickets. On a real site Jira itself runs the rules.

export type Op = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'in' | 'not in' | 'is' | 'is not' | '~' | '!~';
export type Value =
  | { k: 'empty' }
  | { k: 'lit'; v: string | number; quoted?: boolean }
  | { k: 'fn'; name: string; args: string[] }
  | { k: 'list'; items: Value[] };
export type Node =
  | { t: 'and' | 'or'; a: Node; b: Node }
  | { t: 'not'; a: Node }
  | { t: 'clause'; field: string; op: Op; value: Value };

export type Parsed = { ok: true; node: Node } | { ok: false; reason: string };

/** Field names as Jira writes them, folded to one name each. */
const FIELD_ALIASES: Record<string, string> = {
  assignee: 'assignee',
  'story points': 'story points',
  'story point estimate': 'story points',
  storypoints: 'story points',
  'story points[number]': 'story points',
  'story point estimate[number]': 'story points',
  components: 'component',
  fixversions: 'fixversion',
  'fix version': 'fixversion',
  'fix versions': 'fixversion',
  label: 'labels',
};
/** Values a possible ticket can hold that are not a plain value: the field is not on its work type, or a version is released or not. */
export const ABSENT = '\u0000absent';
export const RELEASED = '\u0000released';
export const UNRELEASED = '\u0000unreleased';
const VERSION_FN: Record<string, string> = { releasedversions: RELEASED, unreleasedversions: UNRELEASED };
export const fieldName = (raw: string) => {
  const f = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return FIELD_ALIASES[f] ?? f;
};

type Tok = { s: string; quoted: boolean };
function tokens(text: string): Tok[] | string {
  const out: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = '';
      while (j < text.length && text[j] !== c) { if (text[j] === '\\' && j + 1 < text.length) j++; s += text[j]; j++; }
      if (j >= text.length) return 'A quote is not closed.';
      out.push({ s, quoted: true });
      i = j + 1;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (['!=', '>=', '<=', '!~'].includes(two)) { out.push({ s: two, quoted: false }); i += 2; continue; }
    if ('()=<>,~'.includes(c)) { out.push({ s: c, quoted: false }); i++; continue; }
    let j = i;
    while (j < text.length && !/[\s()=<>,!~"']/.test(text[j])) j++;
    if (j === i) return `Cannot read "${c}".`;
    out.push({ s: text.slice(i, j), quoted: false });
    i = j;
  }
  return out;
}

const kw = (t: Tok | undefined, word: string) => !!t && !t.quoted && t.s.toLowerCase() === word;

/** Reads a rule. ORDER BY is dropped: it changes order, never which tickets match. */
export function parseJql(text: string): Parsed {
  const toks = tokens(String(text ?? ''));
  if (typeof toks === 'string') return { ok: false, reason: toks };
  const ob = toks.findIndex((t, i) => kw(t, 'order') && kw(toks[i + 1], 'by'));
  const list = ob >= 0 ? toks.slice(0, ob) : toks;
  if (!list.length) return { ok: false, reason: 'The rule is empty.' };
  let p = 0;
  const peek = () => list[p];
  const fail = (reason: string): never => { throw new Error(reason); };

  const orExpr = (): Node => {
    let a = andExpr();
    while (kw(peek(), 'or')) { p++; a = { t: 'or', a, b: andExpr() }; }
    return a;
  };
  const andExpr = (): Node => {
    let a = notExpr();
    while (kw(peek(), 'and')) { p++; a = { t: 'and', a, b: notExpr() }; }
    return a;
  };
  const notExpr = (): Node => {
    if (kw(peek(), 'not') || (peek()?.s === '!' && !peek()?.quoted)) { p++; return { t: 'not', a: notExpr() }; }
    if (peek()?.s === '(' && !peek()?.quoted) {
      p++;
      const n = orExpr();
      if (peek()?.s !== ')') fail('A bracket is not closed.');
      p++;
      return n;
    }
    return clause();
  };
  const value = (): Value => {
    const t = list[p++];
    if (!t) return fail('A value is missing at the end.');
    if (!t.quoted && /^(empty|null)$/i.test(t.s)) return { k: 'empty' };
    if (!t.quoted && list[p]?.s === '(') {
      // a function is kept as written: Jira runs it on a site; this reader runs only currentUser()
      p++;
      const args: string[] = [];
      while (list[p] && list[p].s !== ')') { if (list[p].s !== ',') args.push(list[p].quoted ? `"${list[p].s}"` : list[p].s); p++; }
      if (list[p]?.s !== ')') return fail('A bracket is not closed.');
      p++;
      return { k: 'fn', name: t.s, args };
    }
    if (!t.quoted && /^-?\d+(\.\d+)?$/.test(t.s)) return { k: 'lit', v: Number(t.s) };
    return { k: 'lit', v: t.s, quoted: t.quoted };
  };
  const clause = (): Node => {
    const f = list[p++];
    if (!f || (!f.quoted && ['(', ')', ',', '='].includes(f.s))) return fail('A field name is missing.');
    let field = f.s;
    // "Story Points[Number]" style names arrive as one token, or as a field then a bracket
    const field2 = fieldName(field);
    const o = list[p];
    if (!o) return fail(`"${field}" has no operator.`);
    let op: Op;
    if (kw(o, 'is')) {
      p++;
      if (kw(peek(), 'not')) { p++; op = 'is not'; } else op = 'is';
    } else if (kw(o, 'not') && kw(list[p + 1], 'in')) { p += 2; op = 'not in'; }
    else if (kw(o, 'in')) { p++; op = 'in'; }
    else if (['=', '!=', '>', '>=', '<', '<='].includes(o.s) && !o.quoted) { p++; op = o.s as Op; }
    else if (['~', '!~'].includes(o.s) && !o.quoted) { p++; op = o.s as Op; }
    else if (kw(o, 'was') || kw(o, 'changed')) return fail(`The operator "${o.s.toUpperCase()}" is not supported here, so the app could not read this rule.`);
    else return fail(`Cannot read the operator after "${field}".`);
    let v: Value;
    if (op === 'in' || op === 'not in') {
      if (peek() && !peek().quoted && list[p + 1]?.s === '(') {
        v = value();
        return { t: 'clause', field: field2, op, value: v };
      }
      if (peek()?.s !== '(') fail(`"${op.toUpperCase()}" needs a list in brackets.`);
      p++;
      const items: Value[] = [];
      while (peek() && peek().s !== ')') {
        items.push(value());
        if (peek()?.s === ',') p++;
      }
      if (peek()?.s !== ')') fail('A bracket is not closed.');
      p++;
      v = { k: 'list', items };
    } else v = value();
    if ((op === 'is' || op === 'is not') && v.k !== 'empty') fail('IS works only with EMPTY or NULL.');
    if (v.k === 'empty' && (op === '=' || op === '!=')) { op = op === '=' ? 'is' : 'is not'; }
    field = field2;
    return { t: 'clause', field, op, value: v };
  };

  try {
    const node = orExpr();
    if (p < list.length) return { ok: false, reason: `Cannot read "${list[p].s}" here.` };
    return { ok: true, node };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

const quoteField = (f: string) => (/^[a-z][a-z0-9_]*$/i.test(f) ? f : `"${f.replace(/\b\w/g, (c) => c.toUpperCase())}"`);
const printValue = (v: Value): string => {
  if (v.k === 'empty') return 'EMPTY';
  if (v.k === 'fn') return v.name.toLowerCase() === 'currentuser' ? 'currentUser()' : `${v.name}(${v.args.join(', ')})`;
  if (v.k === 'list') return `(${v.items.map(printValue).join(', ')})`;
  if (typeof v.v === 'number') return String(v.v);
  return v.quoted || !/^[A-Za-z0-9_.:-]+$/.test(v.v) ? `"${v.v.replace(/"/g, '\\"')}"` : v.v;
};
const prec = (n: Node) => (n.t === 'or' ? 1 : n.t === 'and' ? 2 : 3);
/** Writes a rule back as JQL. */
export function printJql(n: Node): string {
  if (n.t === 'clause') return `${quoteField(n.field)} ${n.op === 'is' || n.op === 'is not' ? n.op : n.op} ${printValue(n.value)}`;
  if (n.t === 'not') return `NOT ${n.a.t === 'clause' ? printJql(n.a) : `(${printJql(n.a)})`}`;
  const side = (c: Node) => (prec(c) < prec(n) ? `(${printJql(c)})` : printJql(c));
  return `${side(n.a)} ${n.t.toUpperCase()} ${side(n.b)}`;
}

export type Tri = 'yes' | 'no' | 'unknown';
export interface FieldTicket { key: string; fields: Record<string, unknown> }
export type Evaluated = { ok: true; match: boolean; value: Tri } | { ok: false; reason: string };

const notTri = (x: Tri): Tri => (x === 'yes' ? 'no' : x === 'no' ? 'yes' : 'unknown');
const andTri = (a: Tri, b: Tri): Tri => (a === 'no' || b === 'no' ? 'no' : a === 'yes' && b === 'yes' ? 'yes' : 'unknown');
const orTri = (a: Tri, b: Tri): Tri => (a === 'yes' || b === 'yes' ? 'yes' : a === 'no' && b === 'no' ? 'no' : 'unknown');
const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

class Unreadable extends Error {}
/** A possible ticket's value "one of the values this function hands back", for example iqlFunction("Name = AMER"). */
export const setMark = (f: { name: string; args: string[] }) => `\u0000set:${f.name}(${f.args.join(', ')})`.toLowerCase();
function resolve(v: Value, ctx: { viewer?: string }): unknown {
  if (v.k === 'fn') {
    if (v.name.toLowerCase() !== 'currentuser') throw new Unreadable(`The function ${v.name}() is not supported here, so the app could not read this rule.`);
    if (ctx.viewer === undefined) throw new Unreadable('currentUser() needs a viewer.');
    return ctx.viewer;
  }
  if (v.k === 'lit') return v.v;
  return null;
}
const same = (a: unknown, b: unknown) =>
  typeof a === 'number' || typeof b === 'number' ? Number(a) === Number(b) : String(a).toLowerCase() === String(b).toLowerCase();

function tri(n: Node, t: FieldTicket, ctx: { viewer?: string }): Tri {
  if (n.t === 'not') return notTri(tri(n.a, t, ctx));
  if (n.t !== 'clause') return (n.t === 'and' ? andTri : orTri)(tri(n.a, t, ctx), tri(n.b, t, ctx));
  if (!(n.field in t.fields)) throw new Unreadable(`The field "${n.field}" cannot be read here, so the app could not read this rule.`);
  const have = t.fields[n.field];
  // a field that is not on the ticket's work type matches no clause, not even IS EMPTY (measured on jira.atlassian.com)
  if (have === ABSENT) return 'unknown';
  if (n.op === 'is') return isEmpty(have) ? 'yes' : 'no';
  if (n.op === 'is not') return isEmpty(have) ? 'no' : 'yes';
  if (n.op === '~' || n.op === '!~') throw new Unreadable(`The operator "${n.op}" is not supported here, so the app could not read this rule.`);
  const fns = n.value.k === 'fn' ? [n.value] : n.value.k === 'list' ? n.value.items.filter((i) => i.k === 'fn') : [];
  const versionFns = fns.filter((f) => f.k === 'fn' && VERSION_FN[f.name.toLowerCase()]);
  if (versionFns.length) {
    // releasedVersions() and unreleasedVersions(): only a possible ticket's "released" or "unreleased" can be told
    if (n.value.k === 'list' && versionFns.length !== n.value.items.length) throw new Unreadable('A list that mixes versions and version functions cannot be told apart here.');
    if (n.op !== 'in' && n.op !== 'not in' && n.op !== '=' && n.op !== '!=') throw new Unreadable(`"${n.op}" with a version function is not supported here.`);
    if (isEmpty(have)) return 'unknown';
    const vals = Array.isArray(have) ? have : [have];
    if (vals.some((x) => x !== RELEASED && x !== UNRELEASED)) throw new Unreadable('Whether a named version is released cannot be told here, so the app could not read this rule.');
    const want = versionFns.map((f) => VERSION_FN[(f as { name: string }).name.toLowerCase()]);
    const hit = vals.some((x) => want.includes(x as string));
    return (n.op === 'in' || n.op === '=' ? hit : !hit) ? 'yes' : 'no';
  }
  const setFns = fns.filter((f) => f.k === 'fn' && f.name.toLowerCase() !== 'currentuser');
  if (setFns.length) {
    // a function that hands back a set of values, such as iqlFunction(): only a possible ticket's "from that set" can
    // be told; a real ticket's value cannot, since the set lives on the site
    if (n.op !== 'in' && n.op !== 'not in' && n.op !== '=' && n.op !== '!=') throw new Unreadable(`"${n.op}" with a function is not supported here.`);
    if (isEmpty(have)) return 'unknown';
    const vals = Array.isArray(have) ? have : [have];
    const f0 = setFns[0] as { name: string };
    if (vals.some((x) => typeof x !== 'string' || !x.startsWith('\u0000'))) throw new Unreadable(`The function ${f0.name}() is not supported here, so the app could not read this rule.`);
    const items = n.value.k === 'list' ? n.value.items : [n.value];
    const hit = vals.some((x) => items.some((i) => (i.k === 'fn' ? x === setMark(i) : i.k === 'lit' && same(x, i.v))));
    return (n.op === 'in' || n.op === '=' ? hit : !hit) ? 'yes' : 'no';
  }
  if (n.value.k === 'fn') resolve(n.value, ctx); // refuses an unknown function even on an empty field
  if (isEmpty(have)) return 'unknown'; // Jira: a comparison never matches an empty field, and NOT does not turn that around
  const values = Array.isArray(have) ? have : [have];
  if (n.op === 'in' || n.op === 'not in') {
    if (n.value.k !== 'list') throw new Unreadable('IN needs a list.');
    const want = n.value.items.map((i) => resolve(i, ctx));
    const hit = values.some((x) => want.some((w) => same(x, w)));
    return (n.op === 'in' ? hit : !hit) ? 'yes' : 'no';
  }
  const want = resolve(n.value, ctx);
  if (n.op === '=') return values.some((x) => same(x, want)) ? 'yes' : 'no';
  if (n.op === '!=') return values.some((x) => same(x, want)) ? 'no' : 'yes';
  const x = Number(values[0]);
  const w = Number(want);
  if (!Number.isFinite(x) || !Number.isFinite(w)) throw new Unreadable(`"${n.op}" needs numbers on "${n.field}".`);
  const r = n.op === '>' ? x > w : n.op === '>=' ? x >= w : n.op === '<' ? x < w : x <= w;
  return r ? 'yes' : 'no';
}

/** Does this ticket match the rule, the way Jira would decide. */
export function evaluate(n: Node, t: FieldTicket, ctx: { viewer?: string } = {}): Evaluated {
  try {
    const value = tri(n, t, ctx);
    return { ok: true, value, match: value === 'yes' };
  } catch (e) {
    if (e instanceof Unreadable) return { ok: false, reason: e.message };
    throw e;
  }
}

/** The fields a rule reads. */
export function fieldsOf(n: Node, out = new Set<string>()): Set<string> {
  if (n.t === 'clause') out.add(n.field);
  else if (n.t === 'not') fieldsOf(n.a, out);
  else { fieldsOf(n.a, out); fieldsOf(n.b, out); }
  return out;
}

const NEG: Partial<Record<Op, Op>> = { '~': '!~', '!~': '~', '=': '!=', '!=': '=', '>': '<=', '>=': '<', '<': '>=', '<=': '>', in: 'not in', 'not in': 'in', is: 'is not', 'is not': 'is' };
const empty = (field: string): Node => ({ t: 'clause', field, op: 'is', value: { k: 'empty' } });
const or = (a: Node, b: Node): Node => ({ t: 'or', a, b });
const and = (a: Node, b: Node): Node => ({ t: 'and', a, b });

/** Fields Jira always fills, so a rule on them never meets an empty value and needs no "is EMPTY". */
export const ALWAYS_FILLED = new Set(['status', 'project', 'issuetype', 'type', 'statuscategory', 'created', 'updated', 'key', 'issuekey', 'reporter']);
const filled = (field: string) => ALWAYS_FILLED.has(field.toLowerCase());
/** A rule that matches when n is "no" or "unknown": exactly the tickets n leaves out. */
function notYes(n: Node): Node {
  if (n.t === 'not') return notNo(n.a);
  if (n.t !== 'clause') return n.t === 'and' ? or(notYes(n.a), notYes(n.b)) : and(notYes(n.a), notYes(n.b));
  if (n.op === 'is' || n.op === 'is not' || filled(n.field)) return { ...n, op: NEG[n.op]! };
  return or({ ...n, op: NEG[n.op]! }, empty(n.field));
}
/** A rule that matches when n is "yes" or "unknown". */
function notNo(n: Node): Node {
  if (n.t === 'not') return notYes(n.a);
  if (n.t !== 'clause') return n.t === 'and' ? and(notNo(n.a), notNo(n.b)) : or(notNo(n.a), notNo(n.b));
  if (n.op === 'is' || n.op === 'is not' || filled(n.field)) return n;
  return or(n, empty(n.field));
}
/** The rule for "every ticket the other rule leaves out", with empty values counted. */
export function complement(n: Node): Node {
  return notYes(n);
}

const dropOrder = (rule: string) => {
  const m = /\border\s+by\b/i.exec(rule);
  return (m ? rule.slice(0, m.index) : rule).trim();
};
/** A rule run inside the chosen scope. The brackets keep a rule's own OR inside the scope. */
export function withinScope(scope: string, rule: string): string {
  return `(${dropOrder(scope)}) AND (${dropOrder(rule)})`;
}
export { dropOrder };
