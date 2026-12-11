// When a mark appeared, worked out only from who looked at the object and when. A loan has up to four looks: before it
// left, on arrival at the borrower, before leaving the borrower, and at return. A mark appeared between the last look
// that did not record it and the first one that did.
import { isIsoDate } from './dates';
import type { Leg, Loan, LoanObject } from './types';

export type Stretch = 'out' | 'borrower' | 'between' | 'borrower2' | 'back';
export const LOOK_LABEL: Record<'departure' | Leg | 'return', string> = {
  departure: 'before it left', arrival: 'on arrival at the borrower', leaving: 'before leaving the borrower',
  arrival2: 'on arrival at the second venue', leaving2: 'before leaving the second venue', return: 'at return',
};
const WHERE: Record<string, string> = {
  out: 'on the way to the borrower',
  borrower: 'while the borrower had it',
  back: 'on the way back',
  'out,borrower': 'on the way to the borrower or while the borrower had it',
  'borrower,back': 'while the borrower had it or on the way back',
  'out,borrower,back': 'at any time on the loan: nobody recorded a look in between',
};
const STRETCHES: Stretch[] = ['out', 'borrower', 'back'];
/** The order of the looks. With a second venue the loan has up to six, and the return is the sixth. */
const ORDER = { departure: 0, arrival: 1, leaving: 2, arrival2: 3, leaving2: 4, return: 5 } as const;
const TWO_VENUES: Stretch[] = ['out', 'borrower', 'between', 'borrower2', 'back'];
const TWO_WORDS: Record<Stretch, string> = {
  out: 'on the way to the first venue', borrower: 'while the first venue had it', between: 'on the way between the venues',
  borrower2: 'while the second venue had it', back: 'on the way back',
};
/** Looks at a second venue are kept for the object only when one was made there. */
const hasSecond = (o: LoanObject) => !!o.handovers?.some((h) => h.at === 'arrival2' || h.at === 'leaving2');
/** A loan with one venue has four looks, so its return stands fourth; with a second venue it stands sixth. */
const rank = (o: LoanObject, at: keyof typeof ORDER) => (at === 'return' && !hasSecond(o) ? 3 : ORDER[at]);
const joinWords = (parts: string[]) => (parts.length < 2 ? parts[0] ?? '' : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`);

export interface Appeared { where: string; words: string; stretches: Stretch[] }

/** For a mark that is new, or changed, at return. Null for any other, and for one decided as missed before it left. */
export function appearedWindow(o: LoanObject, markId: string): Appeared | null {
  const rc = o.returnCheck;
  if (!rc) return null;
  const fresh = rc.newMarks.find((m) => m.id === markId);
  const entry = fresh ? undefined : rc.entries[markId];
  if (!fresh && entry?.state !== 'changed') return null;
  const x = fresh ?? entry!;
  if (x.decision === 'missed-at-departure') return null;
  const departure = o.checks.find((c) => c.kind === 'departure');
  const looks: { at: keyof typeof ORDER; date: string; checker: string }[] = [
    ...(departure ? [{ at: 'departure' as const, date: departure.date, checker: departure.checker }] : []),
    ...(o.handovers ?? []),
    { at: 'return', date: rc.date, checker: rc.checker },
  ];
  const first = looks.find((l) => l.at === x.since) ?? looks[looks.length - 1];
  const two = hasSecond(o);
  const before = looks.filter((l) => rank(o, l.at) < rank(o, first.at)).sort((a, b) => rank(o, b.at) - rank(o, a.at))[0];
  const names = two ? TWO_VENUES : STRETCHES;
  const stretches = names.slice(before ? rank(o, before.at) : 0, rank(o, first.at));
  const where = !departure ? 'at any time: no check before it left is on file'
    : two ? (stretches.length === names.length ? WHERE['out,borrower,back'] : joinWords(stretches.map((t) => TWO_WORDS[t])))
    : WHERE[stretches.join()];
  const said = (l: (typeof looks)[number]) => `on ${l.date} (${LOOK_LABEL[l.at]}, ${l.checker})`;
  return {
    where, stretches,
    words: `Appeared ${where}.${departure && before ? ` Not recorded ${said(before)}.` : ''} First recorded ${said(first)}.`,
  };
}

export interface Doubt { at: Leg | 'return'; words: string }

/**
 * Looks that follow too closely to be believable. Only dates are kept, so the one rule is the one a date can show: the
 * same person, on the same day, at two points of the journey that are in two places. It is advice, never a refusal.
 */
export function doubtfulLooks(o: LoanObject): Doubt[] {
  const departure = o.checks.find((c) => c.kind === 'departure');
  const rc = o.returnCheck;
  const looks: { at: keyof typeof ORDER; date: string; checker: string }[] = [
    ...(departure ? [{ at: 'departure' as const, date: departure.date, checker: departure.checker }] : []),
    ...(o.handovers ?? []),
    ...(rc?.date ? [{ at: 'return' as const, date: rc.date, checker: rc.checker }] : []),
  ].sort((a, b) => ORDER[a.at] - ORDER[b.at]);
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const out: Doubt[] = [];
  for (let i = 1; i < looks.length; i++) {
    const [a, b] = [looks[i - 1], looks[i]];
    if (b.at === 'departure' || !b.checker.trim() || a.date !== b.date || !same(a.checker, b.checker)) continue;
    out.push({ at: b.at, words: `${b.checker.trim()} made this look and the one ${LOOK_LABEL[a.at]}, both on ${b.date}. Check the date.` });
  }
  return out;
}

function mapObject(loan: Loan, number: string, fn: (o: LoanObject) => LoanObject): Loan {
  if (!loan.objects.some((o) => o.number === number)) throw new Error(`${number} is not an object of this loan`);
  return { ...loan, objects: loan.objects.map((o) => (o.number === number ? fn(o) : o)) };
}

/** A person looked at the whole object on the way. What they found new gets `since` set to this look. */
/**
 * The date a new look starts with: today, held between the look before it and the look after it, so the date the screen offers
 * is one the loan accepts. A person changes it when the real date is another.
 */
export function lookDate(loan: Loan, number: string, at: Leg, today: string): string {
  const o = loan.objects.find((x) => x.number === number);
  if (!o) return today;
  const departure = o.checks.find((c) => c.kind === 'departure');
  const known = [...(departure ? [{ at: 'departure' as const, date: departure.date }] : []), ...(o.handovers ?? []).filter((h) => h.at !== at), ...(o.returnCheck?.date ? [{ at: 'return' as const, date: o.returnCheck.date }] : [])];
  const here = ORDER[at];
  const before = known.filter((x) => ORDER[x.at] < here).map((x) => x.date).sort().pop();
  const after = known.filter((x) => ORDER[x.at] > here).map((x) => x.date).sort()[0];
  let date = today;
  if (before && date < before) date = before;
  if (after && date > after) date = after;
  return date;
}

export function recordHandover(loan: Loan, number: string, at: Leg, date: string, by: string, account = false): Loan {
  if (!by.trim()) throw new Error('Name who looked');
  if (!isIsoDate(date)) throw new Error(`The date "${date}" is not a date`);
  return mapObject(loan, number, (o) => {
    const departure = o.checks.find((c) => c.kind === 'departure');
    const others = (o.handovers ?? []).filter((h) => h.at !== at);
    const other = others[0];
    const here = ORDER[at];
    const lookOf = (x: { at: keyof typeof ORDER; date: string }) => x;
    const known = [...(departure ? [lookOf({ at: 'departure', date: departure.date })] : []), ...others.map(lookOf), ...(o.returnCheck?.date ? [lookOf({ at: 'return', date: o.returnCheck.date })] : [])];
    const prev = known.filter((x) => ORDER[x.at] < here).sort((a, b) => ORDER[b.at] - ORDER[a.at])[0];
    const next = known.filter((x) => ORDER[x.at] > here).sort((a, b) => ORDER[a.at] - ORDER[b.at])[0];
    // before the check made before it left is named first, as it always was
    if (departure && date < departure.date) throw new Error('That date is before the check made before it left');
    if (prev && date < prev.date) {
      throw new Error(prev.at === 'departure' ? 'That date is before the check made before it left'
        : at === 'leaving' && prev.at === 'arrival' ? 'That date is before the arrival check'
        : `That date is before the look ${LOOK_LABEL[prev.at]}`);
    }
    if (next && date > next.date) {
      throw new Error(next.at === 'return' ? 'That date is after the return check'
        : at === 'arrival' && next.at === 'leaving' ? 'That date is after the check made before leaving'
        : `That date is after the look ${LOOK_LABEL[next.at]}`);
    }
    return { ...o, handovers: [...others, { at, date, checker: by.trim(), ...(account ? { account: true as const } : {}) }].sort((a, b) => ORDER[a.at] - ORDER[b.at]) };
  });
}

function withSince(o: LoanObject, change: (since: Leg | undefined, id: string) => Leg | undefined): LoanObject {
  const rc = o.returnCheck;
  if (!rc) return o;
  const put = <T extends { since?: Leg }>(x: T, id: string): T => {
    const { since, ...rest } = x;
    const next = change(since, id);
    return (next ? { ...rest, since: next } : rest) as T;
  };
  return { ...o, returnCheck: { ...rc, entries: Object.fromEntries(Object.entries(rc.entries).map(([id, e]) => [id, put(e, id)])), newMarks: rc.newMarks.map((m) => put(m, m.id)) } };
}

/** Taking a look off also takes it away as the first sight of any mark. */
export function removeHandover(loan: Loan, number: string, at: Leg): Loan {
  return mapObject(loan, number, (o) => ({ ...withSince(o, (since) => (since === at ? undefined : since)), handovers: (o.handovers ?? []).filter((h) => h.at !== at) }));
}

/** The look a new or changed mark was first seen at. Nothing means it was first seen at return. */
export function setSince(loan: Loan, number: string, markId: string, since: Leg | undefined): Loan {
  return mapObject(loan, number, (o) => {
    if (since && !o.handovers?.some((h) => h.at === since)) throw new Error('There is no check recorded at that point');
    return withSince(o, (was, id) => (id === markId ? since : was));
  });
}

/** Every new or changed mark of a loan, by the stretch it appeared in, the busiest stretch first. */
export function damageByStretch(loan: Loan): { where: string; marks: string[] }[] {
  const by = new Map<string, string[]>();
  for (const o of loan.objects) {
    const marks = [...o.marks.map((m, i) => ({ id: m.id, name: `mark ${i + 1}` })), ...(o.returnCheck?.newMarks ?? []).map((m, i) => ({ id: m.id, name: `N${i + 1}` }))];
    for (const m of marks) {
      const w = appearedWindow(o, m.id);
      if (w) by.set(w.where, [...(by.get(w.where) ?? []), `${o.number}, ${m.name}`]);
    }
  }
  return [...by].map(([where, marks]) => ({ where, marks })).sort((a, b) => b.marks.length - a.marks.length);
}

export interface WorkItemMark { loan: string; object: string; description: string; mark: string; kind: string; note: string; decision: string; appeared: string }

/** The marks a follow up work item was opened for. Nothing about the borrower's people goes with it. */
export function marksOfWorkItem(loan: Loan, key: string): WorkItemMark[] {
  return loan.objects.flatMap((o) => {
    const old = o.marks.map((m, i) => ({ m, name: `mark ${i + 1}`, x: o.returnCheck?.entries[m.id] }));
    const fresh = (o.returnCheck?.newMarks ?? []).map((m, i) => ({ m, name: `N${i + 1}`, x: m }));
    return [...old, ...fresh].filter(({ x }) => x?.workItem === key).map(({ m, name, x }) => ({
      loan: loan.reference, object: o.number, description: o.description, mark: name, kind: m.kind, note: m.note,
      decision: x?.decision?.replace(/-/g, ' ') ?? 'not decided', appeared: appearedWindow(o, m.id)?.words ?? '',
    }));
  });
}
