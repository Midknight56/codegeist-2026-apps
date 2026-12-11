import type { Delegate } from './access';
import type { Profile } from './types';

/** One accepted version of an allowance, kept as it was. */
export interface AllowanceVersion { product: string; version: number; source: string; labelRange: { min: number; max: number }; totalHours?: number; handling?: import('./types').Handling; /** the moment, in UTC */ at?: string; bands: { name: string; hours: number | null; notAllowed: boolean; maxStretchHours?: number }[]; acceptedBy: string; acceptedById?: string; on: string }

type Decided = { decidedBy?: string; decidedById?: string };
/** `proposals` are the waiting suggestions. Each keeps the account of who asked; "agent" means no account. */
export interface Stored<H extends Decided, P extends { by: string } = { by: string }> { delegates: Delegate[]; holds: H[]; profile: Profile | null; profiles?: Profile[]; proposals?: P[]; history?: AllowanceVersion[] }

/** Every account the app holds something about, for the weekly personal data report. */
export function accountsStored<H extends Decided>(s: Stored<H>): string[] {
  return [...new Set([...s.delegates.map((d) => d.accountId), ...s.holds.map((h) => h.decidedById), s.profile?.acceptedById, ...(s.profiles ?? []).map((p) => p.acceptedById), ...(s.proposals ?? []).map((p) => (p.by === 'agent' ? undefined : p.by)), ...(s.history ?? []).map((h) => h.acceptedById)].filter((x): x is string => !!x))];
}

/** A closed account: its name goes. What was decided, and why, stays. */
export function forgetAccounts<H extends Decided, P extends { by: string }>(s: Stored<H, P>, closed: string[]): Stored<H, P> {
  const gone = new Set(closed);
  const holds = s.holds.map((h) => {
    if (!h.decidedById || !gone.has(h.decidedById)) return h;
    const { decidedById: _id, ...rest } = h;
    return { ...rest, decidedBy: 'Former member' } as H;
  });
  const forget = (p: Profile): Profile => {
    if (!p.acceptedById || !gone.has(p.acceptedById)) return p;
    const { acceptedById: _id, ...rest } = p;
    return { ...rest, acceptedBy: 'Former member' };
  };
  const profile = s.profile ? forget(s.profile) : s.profile;
  const profiles = s.profiles?.map(forget);
  const proposals = s.proposals?.map((x) => (gone.has(x.by) ? { ...x, by: 'agent' } : x));
  const history = s.history?.map((h) => {
    if (!h.acceptedById || !gone.has(h.acceptedById)) return h;
    const { acceptedById: _id, ...rest } = h;
    return { ...rest, acceptedBy: 'Former member' };
  });
  return { delegates: s.delegates.filter((d) => !gone.has(d.accountId)), holds, profile, profiles, proposals, history };
}
