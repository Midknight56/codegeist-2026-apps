import { canWrite, type Role } from './access';
import { decideHold, type Hold } from './checks';
import type { CvTicket } from './actions';
import type { Profile } from './types';

/** A hold is decided by a person who may change the app. The name on the record comes from the account, never from the screen. */
export function decideHoldAs(
  hold: Hold,
  caller: { role: Role; name: string },
  d: { decision: 'release' | 'reject'; reason: string; on?: string },
): { ok: true; hold: Hold } | { ok: false; reason: string } {
  if (!canWrite(caller.role) || !caller.name.trim()) return { ok: false, reason: 'Only an admin or a person an admin named can decide a hold.' };
  return decideHold(hold, { by: caller.name, decision: d.decision, reason: d.reason, on: d.on }, [caller.name]);
}

// ---- "Remove the sample" removes only what the sample made ----

export interface SampleLedger { tickets: string[]; profileSource: string | null }

export function sampleLedger(d: { tickets: CvTicket[]; profile: Profile | null }): SampleLedger {
  return { tickets: d.tickets.map((t) => t.id), profileSource: d.profile?.source ?? null };
}

/** Removes the tickets the sample made, and the profile only while it is still the sample's own (version 1, same source). */
export function removeSampleData(
  d: { tickets: CvTicket[]; profile: Profile | null },
  ledger: SampleLedger,
): { tickets: CvTicket[]; profile: Profile | null; removed: { tickets: number; profile: boolean }; empty: boolean } {
  const gone = new Set(ledger.tickets);
  const tickets = d.tickets.filter((t) => !gone.has(t.id));
  const sampleProfile = !!d.profile && d.profile.version === 1 && d.profile.source === ledger.profileSource;
  const profile = sampleProfile ? null : d.profile;
  return { tickets, profile, removed: { tickets: d.tickets.length - tickets.length, profile: sampleProfile }, empty: tickets.length === 0 && profile === null };
}
