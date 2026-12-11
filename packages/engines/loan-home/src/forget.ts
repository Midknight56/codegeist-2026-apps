import type { Delegate } from './access';
import type { Loan } from './types';

/** `proposals` are the waiting suggestions. Each keeps the account of who asked; "agent" means no account. */
export interface Stored<P extends { by: string } = { by: string }> { delegates: Delegate[]; loan: Loan | null; proposals?: P[] }

/** Every account the app holds something about, for the weekly personal data report. */
export function accountsStored(s: Stored): string[] {
  return [...new Set([...s.delegates.map((d) => d.accountId), s.loan?.facilities?.checkedById, ...(s.loan?.overrides ?? []).map((o) => o.byId), ...(s.loan?.reopened ?? []).map((o) => o.byId), ...Object.values(s.loan?.nameIds ?? {}), ...(s.loan?.facilities?.earlier ?? []).flatMap((e) => [e.checkedById, e.undoneById]), ...(s.proposals ?? []).map((p) => (p.by === 'agent' ? undefined : p.by))].filter((x): x is string => !!x))];
}

/** A closed account: its name goes. That the report was received and checked stays. */
export function forgetAccounts<P extends { by: string }>(s: Stored<P>, closed: string[]): Stored<P> {
  const gone = new Set(closed);
  let loan = s.loan;
  const f = loan?.facilities;
  if (loan && f?.checkedById && gone.has(f.checkedById)) {
    const { checkedById: _id, ...rest } = f;
    loan = { ...loan, facilities: { ...rest, checkedBy: 'Former member' } };
  }
  if (loan?.overrides.some((o) => o.byId && gone.has(o.byId))) {
    loan = { ...loan, overrides: loan.overrides.map((o) => { if (!o.byId || !gone.has(o.byId)) return o; const { byId: _b, ...rest } = o; return { ...rest, by: 'Former member' }; }) };
  }
  if (loan?.reopened?.some((o) => o.byId && gone.has(o.byId))) {
    loan = { ...loan, reopened: loan.reopened.map((o) => { if (!o.byId || !gone.has(o.byId)) return o; const { byId: _b, ...rest } = o; return { ...rest, by: 'Former member' }; }) };
  }
  const earlier = loan?.facilities?.earlier;
  if (loan && earlier?.some((e) => (e.checkedById && gone.has(e.checkedById)) || (e.undoneById && gone.has(e.undoneById)))) {
    loan = { ...loan, facilities: { ...loan.facilities!, earlier: earlier.map((e) => {
      const was = !!e.checkedById && gone.has(e.checkedById);
      const undid = !!e.undoneById && gone.has(e.undoneById);
      const { checkedById, undoneById, ...rest } = e;
      return { ...rest, ...(was ? { checkedBy: 'Former member' } : { checkedById }), ...(undid ? { undoneBy: 'Former member' } : { undoneById }) };
    }) } };
  }
  const names = new Set(Object.entries(loan?.nameIds ?? {}).filter(([, id]) => gone.has(id)).map(([name]) => name));
  if (loan && names.size) loan = forgetNames(loan, names);
  const proposals = s.proposals?.map((x) => (gone.has(x.by) ? { ...x, by: 'agent' } : x));
  return { delegates: s.delegates.filter((d) => !gone.has(d.accountId)), loan, proposals };
}

/** The name fields a person's own account fills in. */
function mapNames(loan: Loan, to: (name: string) => string): Loan {
  return {
    ...loan,
    ...(loan.facilities?.checkedBy ? { facilities: { ...loan.facilities, checkedBy: to(loan.facilities.checkedBy) } } : {}),
    objects: loan.objects.map((o) => ({
      ...o,
      marks: o.marks.map((m) => ({ ...m, checker: to(m.checker) })),
      checks: o.checks.map((c) => ({ ...c, checker: to(c.checker) })),
      ...(o.handovers ? { handovers: o.handovers.map((h) => ({ ...h, checker: to(h.checker) })) } : {}),
      ...(o.returnCheck ? { returnCheck: {
        ...o.returnCheck,
        checker: to(o.returnCheck.checker),
        entries: Object.fromEntries(Object.entries(o.returnCheck.entries).map(([k, e]) => [k, e.by ? { ...e, by: to(e.by) } : e])),
        newMarks: o.returnCheck.newMarks.map((m) => ({ ...m, checker: to(m.checker), ...(m.decidedBy ? { decidedBy: to(m.decidedBy) } : {}) })),
      } } : {}),
    })),
  };
}

function forgetNames(loan: Loan, names: Set<string>): Loan {
  const nameIds = Object.fromEntries(Object.entries(loan.nameIds ?? {}).filter(([n]) => !names.has(n)));
  return { ...mapNames(loan, (n) => (names.has(n) ? 'Former member' : n)), nameIds };
}

/** Remember which account a filled in name belongs to, when that name stands on the loan. */
export function stampNames(loan: Loan, who: { accountId: string; name: string }): Loan {
  if (!who.accountId || !who.name) return loan;
  let there = false;
  mapNames(loan, (n) => { if (n === who.name) there = true; return n; });
  return there ? { ...loan, nameIds: { ...loan.nameIds, [who.name]: who.accountId } } : loan;
}
