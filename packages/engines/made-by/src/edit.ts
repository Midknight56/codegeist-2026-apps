// What the owner of a real record changes by hand. Each function returns a new record and changes nothing in place.
import type { Asset, AssetKind, GameRecord, Group, Origin, Person } from './types';

const patchAsset = (r: GameRecord, id: string, fn: (a: Asset) => Asset): GameRecord => ({ ...r, assets: r.assets.map((a) => (a.id === id ? fn(a) : a)) });

/** A new origin. The old origin stays in the history, and a placeholder mark stays. */
export function setOrigin(r: GameRecord, assetId: string, origin: Origin | undefined): GameRecord {
  return patchAsset(r, assetId, (a) => ({
    ...a, origin,
    history: a.origin && a.origin !== origin ? [...(a.history ?? []), a.origin] : a.history,
    // naming the source of a placeholder does not replace it: the mark stays until a person unticks it
    placeholder: origin === 'placeholder' || a.origin === 'placeholder' ? true : a.placeholder,
  }));
}

/** "This must be replaced before the game ships", on any origin. */
export function setPlaceholder(r: GameRecord, assetId: string, on: boolean): GameRecord {
  return patchAsset(r, assetId, (a) => ({ ...a, placeholder: on || undefined, origin: !on && a.origin === 'placeholder' ? undefined : a.origin }));
}

export const setAssetKind = (r: GameRecord, assetId: string, kind: AssetKind): GameRecord => patchAsset(r, assetId, (a) => ({ ...a, kind }));
export const removeAsset = (r: GameRecord, assetId: string): GameRecord => ({ ...r, assets: r.assets.filter((a) => a.id !== assetId) });

export const setGameName = (r: GameRecord, name: string): GameRecord => (name.trim() ? { ...r, game: name.trim().slice(0, 80) } : r);

export function setRoleList(r: GameRecord, text: string): GameRecord {
  return { ...r, roleList: [...new Set(text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean))] };
}

/** `null` clears a value that was set by hand. */
export interface PersonPatch {
  role?: string;
  /** other roles held beside the first */
  moreRoles?: string[];
  discipline?: string;
  group?: Group;
  days?: number | null;
  left?: 'left' | 'let-go' | null;
  leadFraction?: number | null;
  specialThanks?: boolean;
}

export function editPerson(r: GameRecord, personId: string, patch: PersonPatch): { ok: true; record: GameRecord } | { ok: false; reason: string } {
  if (patch.days !== undefined && patch.days !== null && !(Number.isInteger(patch.days) && patch.days >= 0)) return { ok: false, reason: 'Days must be a whole number, 0 or more' };
  if (patch.leadFraction !== undefined && patch.leadFraction !== null && !(patch.leadFraction >= 0 && patch.leadFraction <= 1)) return { ok: false, reason: 'The lead share is from 0 to 100 percent' };
  const edit = (p: Person): Person => {
    const n: Person = { ...p };
    if (patch.role?.trim()) { n.role = patch.role.trim(); delete n.roles; }
    if (patch.moreRoles) {
      const all = [...new Set([n.role, ...patch.moreRoles.map((x) => x.trim()).filter(Boolean)])];
      if (all.length > 1) n.roles = all; else delete n.roles;
    }
    if (patch.discipline?.trim()) n.discipline = patch.discipline.trim();
    if (patch.group) n.group = patch.group;
    if (patch.days === null) delete n.daysByHand; else if (patch.days !== undefined) n.daysByHand = patch.days;
    if (patch.left === null) delete n.left; else if (patch.left) n.left = patch.left;
    if (patch.leadFraction === null) delete n.leadFraction; else if (patch.leadFraction !== undefined) n.leadFraction = patch.leadFraction;
    if (patch.specialThanks !== undefined) n.specialThanks = patch.specialThanks || undefined;
    return n;
  };
  return { ok: true, record: { ...r, people: r.people.map((p) => (p.id === personId ? edit(p) : p)) } };
}

/** Takes a person off the record, with their days of work. */
export const removePerson = (r: GameRecord, personId: string): GameRecord => ({ ...r, people: r.people.filter((p) => p.id !== personId), work: r.work.filter((w) => w.personId !== personId) });

export type PagePerson = { name: string; accountId?: string };

/** People who only wrote pages: the producer chose to credit them, so they go on the credits and are not queried again. */
export function addPagePeople(r: GameRecord, found: (string | PagePerson)[]): GameRecord {
  const have = new Set(r.people.map((p) => p.name.toLowerCase()));
  const used = new Set(r.people.map((p) => p.id));
  const people = [...r.people];
  let n = r.people.length;
  const accounts = new Set(r.people.map((p) => p.accountId).filter(Boolean));
  for (const raw of found) {
    const one = typeof raw === 'string' ? { name: raw } : raw;
    const name = one.name.trim();
    if (!name || have.has(name.toLowerCase()) || (one.accountId && accounts.has(one.accountId))) continue;
    have.add(name.toLowerCase());
    if (one.accountId) accounts.add(one.accountId);
    let id: string;
    do id = `P${String(++n).padStart(3, '0')}`; while (used.has(id));
    used.add(id);
    people.push({ id, name, role: 'Team member', discipline: 'Other', group: 'creative-technical', listed: true, confirmedNoWork: true, ...(one.accountId ? { accountId: one.accountId } : {}) });
  }
  return { ...r, people };
}

/** A save made from an older copy is refused, so one person's change never wipes another's. */
export function saveOver(stored: { rev?: number } | null, next: GameRecord, base: number | undefined): { ok: true; record: GameRecord } | { ok: false } {
  if (stored?.rev !== undefined && stored.rev !== base) return { ok: false };
  return { ok: true, record: { ...next, rev: (stored?.rev ?? 0) + 1 } };
}
