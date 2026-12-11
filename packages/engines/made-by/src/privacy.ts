import { checkRole } from './checks';
import { buildSample } from './sample';
import type { GameRecord, Person } from './types';

// ---- personal data: an entry is read and written only by its owner, or by the owner of the app ----

/**
 * What a viewer may see of the record. The owner of the app sees all of it. Anyone else sees the credits data without
 * other people's opt out statements, departure status, hand set days or account ids. A person who opted out is not in
 * the list at all, not even as a yes or no. A person keeps their own entry whole.
 */
export function redactForViewer(rec: GameRecord, viewerId: string, viewerIsOwner: boolean): GameRecord {
  if (viewerIsOwner) return rec;
  const own = (p: Person) => !!viewerId && p.accountId === viewerId;
  const hidden = new Set(rec.people.filter((p) => p.optOut && !own(p)).map((p) => p.id));
  const people = rec.people
    .filter((p) => !hidden.has(p.id))
    .map((p) => {
      if (own(p)) return p;
      const { optOut: _o, left: _l, daysByHand: _d, confirmedNoWork: _c, accountId: _a, ...rest } = p;
      return rest as Person;
    });
  return { ...rec, people, work: rec.work.filter((w) => !hidden.has(w.personId)) };
}

export interface MyCredit { wantedName?: string; wantedRole?: string; optOutStatement?: string; removeOptOut?: boolean }

/** A person sets the name and role they want, or opts out in writing, on the entry linked to their own account. */
export function applyMyCredit(rec: GameRecord, accountId: string, input: MyCredit, today: string): { ok: true; record: GameRecord; /** a role the owner must agree to */ ask?: string } | { ok: false; reason: string } {
  const p = accountId ? rec.people.find((x) => x.accountId === accountId) : undefined;
  if (!p) return { ok: false, reason: 'Your account is not linked to a person on this record. Ask the owner.' };
  const next: Person = { ...p };
  let ask: string | undefined;
  // an empty name goes back to the account name
  if (input.wantedName !== undefined) { if (input.wantedName.trim()) next.wantedName = input.wantedName.trim(); else delete next.wantedName; }
  if (input.wantedRole !== undefined && input.wantedRole.trim()) {
    const bad = checkRole(input.wantedRole, rec.roleList ?? []);
    if (bad) return { ok: false, reason: bad + '.' };
    const role = input.wantedRole.trim();
    // a person picks among the roles the record already gives them; any other is the owner's to agree
    const held = [p.role, ...(p.roles ?? []), p.wantedRole ?? ''].some((r) => r.toLowerCase() === role.toLowerCase());
    if (held) next.wantedRole = role; else ask = role;
  }
  if (input.optOutStatement !== undefined) {
    if (!input.optOutStatement.trim()) return { ok: false, reason: 'An opt out needs your own written statement.' };
    next.optOut = { on: today, recordedBy: p.name, statement: input.optOutStatement.trim() };
  }
  if (input.removeOptOut) delete next.optOut;
  return { ok: true, record: { ...rec, people: rec.people.map((x) => (x.id === p.id ? next : x)) }, ...(ask ? { ask } : {}) };
}

/** The account was closed: erase the personal parts of the entry. The work counts stay. */
export function erasePeople(rec: GameRecord, closedAccountIds: string[]): GameRecord {
  const closed = new Set(closedAccountIds);
  return {
    ...rec,
    people: rec.people.map((p) => {
      if (!p.accountId || !closed.has(p.accountId)) return p;
      const { accountId: _a, wantedName: _n, wantedRole: _r, optOut: _o, ...rest } = p;
      return { ...rest, name: 'Former member', erased: true } as Person;
    }),
  };
}

// ---- "Remove the sample" removes only what the sample made ----

export interface SampleLedger { assets: string[]; people: string[]; builds: string[] }

export function sampleLedger(rec: GameRecord): SampleLedger {
  return { assets: rec.assets.map((a) => a.id), people: rec.people.map((p) => p.id), builds: rec.builds.map((b) => b.name) };
}

export function removeSampleRecords(rec: GameRecord, ledger: SampleLedger): { record: GameRecord; removed: { assets: number; people: number }; empty: boolean } {
  const a = new Set(ledger.assets);
  const p = new Set(ledger.people);
  const b = new Set(ledger.builds);
  const assets = rec.assets.filter((x) => !a.has(x.id));
  const people = rec.people.filter((x) => !p.has(x.id));
  const record: GameRecord = {
    ...rec, assets, people,
    work: rec.work.filter((w) => !p.has(w.personId)),
    builds: rec.builds.filter((x) => !b.has(x.name)),
  };
  // the sample's dates go with it, so they never judge a person's own work. A date the person changed stays.
  const sample = buildSample().record;
  for (const k of ['span', 'launchDate', 'reviewStartedOn', 'auditedOn'] as const) {
    if (JSON.stringify(record[k]) === JSON.stringify(sample[k])) delete record[k];
  }
  return { record, removed: { assets: rec.assets.length - assets.length, people: rec.people.length - people.length }, empty: assets.length === 0 && people.length === 0 };
}
