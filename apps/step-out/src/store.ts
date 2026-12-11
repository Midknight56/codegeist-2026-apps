import { isSamplePerson } from './samplecase';
import { kvs, WhereConditions } from '@forge/kvs';
import { DEFAULT_RULES, plainName, type Declaration, type Rules } from '@cg/engine-step-out';

/**
 * Declarations are personal data of a sensitive kind. Each person's list sits under their own account id.
 * Nobody but the person and the keeper can read it, and the keeper reads it only through a keeper-only function.
 */
const declKey = (id: string) => `decl:${id}`;

export interface Settings {
  rules: Rules;
  /** The id of the field that holds the vendor or counterparty (a text field the admin picks). Empty means the work item property. */
  counterpartyFieldId?: string;
  /** A user field the keeper picked: who stepped out is written there too, for the site's own filters and automation rules. */
  excludedFieldId?: string;
  /** The field that holds the approvers, for a site where it is not called "Approvers". */
  approversFieldId?: string;
  /** Off unless the keeper turns it on: a conflicted approver is kept from deciding before anyone clicks. */
  autoExclude?: boolean;
  /** Off unless the keeper turns it on: when the validator cannot read the declarations it holds the change instead of letting it through. */
  failClosed?: boolean;
  defaultNeeded: number;
}
export const DEFAULT_SETTINGS: Settings = { rules: DEFAULT_RULES, defaultNeeded: 1 };

export async function getKeepers(): Promise<string[]> {
  return ((await kvs.get('keepers')) as string[] | undefined) ?? [];
}
export async function setKeepers(ids: string[]): Promise<void> {
  await kvs.set('keepers', ids);
}
export async function getSettings(): Promise<Settings> {
  const s = (await kvs.get('settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(s ?? {}), rules: { ...DEFAULT_RULES, ...(s?.rules ?? {}) } };
}
export async function saveSettings(s: Settings): Promise<void> {
  await kvs.set('settings', s);
}
/** One key for each person's deputy row, so two rows set at the same moment never overwrite each other. */
const deputyKey = (person: string) => `dep:${person}`;
type DeputyTable = Record<string, string[]>;
export async function getDeputies(): Promise<DeputyTable> {
  // The one table used before this change, then the rows, which win over it.
  const out: DeputyTable = { ...(((await kvs.get('deputies')) as DeputyTable | undefined) ?? {}) };
  for (const e of await entries('dep:')) out[e.key.slice('dep:'.length)] = e.value as string[];
  for (const person of Object.keys(out)) if (out[person].length === 0) delete out[person];
  return out;
}
export async function setDeputy(person: string, list: string[]): Promise<void> {
  if (list.length > 0) {
    await kvs.set(deputyKey(person), list);
    return;
  }
  await kvs.delete(deputyKey(person));
  const old = (await kvs.get('deputies')) as DeputyTable | undefined;
  if (old && person in old) await kvs.set('deputies', Object.fromEntries(Object.entries(old).filter(([p]) => p !== person)));
}
export async function setDeputies(d: DeputyTable): Promise<void> {
  for (const [person, list] of Object.entries(d)) await setDeputy(person, list);
}

export async function getDecls(id: string): Promise<Declaration[]> {
  return ((await kvs.get(declKey(id))) as Declaration[] | undefined) ?? [];
}
/** Pairs of names the keeper accepted as one firm. They hold for declarations made later too. */
export async function aliases(): Promise<[string, string][]> {
  return ((await kvs.get('aliases')) as [string, string][] | undefined) ?? [];
}
export async function addAlias(a: string, b: string): Promise<void> {
  const all = await aliases();
  if (!all.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) await kvs.set('aliases', [...all, [a, b]].slice(-500));
}
export async function removeAlias(a: string, b: string): Promise<void> {
  await kvs.set('aliases', (await aliases()).filter(([x, y]) => !((x === a && y === b) || (x === b && y === a))));
}
/** People the keeper asks in the yearly round who may never have opened the app. One key each. */
const rosterKey = (id: string) => `roster:${id}`;
export async function rosterIds(): Promise<string[]> {
  return (await entries('roster:')).map((e) => e.key.slice('roster:'.length));
}
export async function addToRoster(ids: string[]): Promise<void> {
  for (let at = 0; at < ids.length; at += 25) await Promise.all(ids.slice(at, at + 25).map((id) => kvs.set(rosterKey(id), true)));
}
export async function removeFromRoster(id: string): Promise<void> {
  await kvs.delete(rosterKey(id));
}
/** Everyone asked this year: who declared, who answered, the keepers, the deputies and the keeper's list. */
export async function askedIds(year: number): Promise<string[]> {
  const deputies = Object.entries(await getDeputies()).flatMap(([person, list]) => [person, ...list]);
  return [...new Set([...(await allAccountIds()), ...(await roundIds(year)), ...(await getKeepers()), ...deputies, ...(await rosterIds())])].filter((id) => !isSamplePerson(id));
}
/**
 * The work items where the app itself keeps a person as an approver, because Jira's field could not hold them. A search cannot find those,
 * so the app remembers them to look again after a new declaration. Work item keys only: nothing about a declaration.
 */
const namedKey = (id: string) => `named:${id}`;
export async function rememberNamed(key: string, ids: string[]): Promise<void> {
  for (const id of ids.filter((x) => !isSamplePerson(x))) {
    const had = ((await kvs.get(namedKey(id))) as string[] | undefined) ?? [];
    if (had[0] !== key) await kvs.set(namedKey(id), [key, ...had.filter((k) => k !== key)].slice(0, 50));
  }
}
export async function namedOn(id: string): Promise<string[]> {
  return ((await kvs.get(namedKey(id))) as string[] | undefined) ?? [];
}
/** Whether the round asks this person: on the keeper's list, or in the register. No declaration is read to know it. */
export async function isAsked(id: string): Promise<boolean> {
  return (await kvs.get(rosterKey(id))) === true || (await kvs.get(`declidx:${id}`)) === true;
}
/** A person's declarations as they are matched: each with the other names the keeper accepted for its firm. */
export async function declsFor(id: string): Promise<Declaration[]> {
  const [list, pairs] = await Promise.all([getDecls(id), aliases()]);
  return list.map((d) => {
    const mine = plainName(d.counterparty);
    const more = pairs.flatMap(([a, b]) => (plainName(a) === mine ? [b] : plainName(b) === mine ? [a] : []));
    return more.length ? { ...d, otherNames: [...new Set([...d.otherNames, ...more])] } : d;
  });
}
/** The accounts that answered this year's round. */
export async function roundIds(year: number): Promise<string[]> {
  return (await entries(`round:${year}:`)).map((e) => e.key.slice(`round:${year}:`.length));
}

/** The day the function validator last could not read for a work item, so the keeper can be told. Only the time: nothing about a person. */
export async function noteLookupFailed(key: string): Promise<void> {
  await kvs.set(`lookupfailed:${key}`, new Date().toISOString());
}
export async function clearLookupFailed(key: string): Promise<void> {
  if (await lookupFailedAt(key)) await kvs.delete(`lookupfailed:${key}`);
}
export async function lookupFailedAt(key: string): Promise<string | null> {
  const v = await kvs.get(`lookupfailed:${key}`);
  return typeof v === 'string' ? v : null;
}

/** One hand over, for the keeper's log. No reason and no firm: those stay with the declaration. */
export interface LogEntry {
  at: string;
  key: string;
  how: 'by the person' | 'by the keeper' | 'automatic' | 'undone by the keeper';
  out: string[];
  in: string[];
}
export async function addLog(e: LogEntry): Promise<void> {
  await kvs.set(`log:${e.at}:${e.key}`, e);
}
export async function logEntries(since: string): Promise<LogEntry[]> {
  return (await entries('log:')).map((e) => e.value as LogEntry).filter((e) => e.at >= since).sort((a, b) => b.at.localeCompare(a.at));
}

/** One key for each person in the register, so two people declaring at the same moment never overwrite each other. */
const indexKey = (id: string) => `declidx:${id}`;
export async function saveDecls(id: string, list: Declaration[]): Promise<void> {
  await kvs.set(declKey(id), list);
  await kvs.set(indexKey(id), true);
}
export async function eraseDecls(id: string): Promise<void> {
  await kvs.delete(declKey(id));
  await kvs.delete(indexKey(id));
  // The one list used before this change.
  const old = (await kvs.get('declIndex')) as string[] | undefined;
  if (old?.includes(id)) await kvs.set('declIndex', old.filter((x) => x !== id));
}
export async function allAccountIds(): Promise<string[]> {
  const old = ((await kvs.get('declIndex')) as string[] | undefined) ?? [];
  return [...new Set([...old, ...(await entries('declidx:')).map((e) => e.key.slice('declidx:'.length))])];
}

export interface RoundAnswer {
  at: string;
  nothingNew: boolean;
}
export async function getRound(year: number, id: string): Promise<RoundAnswer | null> {
  return ((await kvs.get(`round:${year}:${id}`)) as RoundAnswer | undefined) ?? null;
}
export async function setRound(year: number, id: string, a: RoundAnswer): Promise<void> {
  await kvs.set(`round:${year}:${id}`, a);
}

export async function sampleOn(): Promise<boolean> {
  return ((await kvs.get('sample:on')) as boolean | undefined) === true;
}
export async function setSample(on: boolean): Promise<void> {
  await kvs.set('sample:on', on);
}

/**
 * The accounts that hold stored personal data and the day each last used the app. The weekly report to Atlassian lists them (F162 to F164).
 * Declarations are a register, so they are not erased for being old: only a closed account's data goes.
 */
export interface Held {
  id: string;
  lastOpened?: string;
}
/** Written in place of a closed account on a note it made. Never reported as an account. */
const CLOSED = 'closed-account';
/** One key for each account, so two people at the same moment never overwrite each other. */
const acctKey = (id: string) => `acct:${id}`;
export async function touch(id: string): Promise<void> {
  await kvs.set(acctKey(id), { lastOpened: new Date().toISOString() });
}

async function entries(prefix: string): Promise<{ key: string; value: unknown }[]> {
  const out: { key: string; value: unknown }[] = [];
  let cursor: string | undefined;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const r = await q.getMany();
    out.push(...r.results);
    cursor = r.nextCursor;
  } while (cursor);
  return out;
}

/** Every account id this app holds, wherever it holds it: declarations, round answers, keeper and deputy lists, proposals, notes. */
export async function heldAccounts(): Promise<Held[]> {
  const out = new Map<string, Held>();
  const add = (id: string, lastOpened?: string) => {
    if (id && id !== CLOSED && !isSamplePerson(id)) out.set(id, { id, lastOpened: lastOpened ?? out.get(id)?.lastOpened });
  };
  for (const h of ((await kvs.get('held')) as Held[] | undefined) ?? []) add(h.id, h.lastOpened);
  for (const e of await entries('acct:')) add(e.key.slice('acct:'.length), (e.value as { lastOpened?: string }).lastOpened);
  for (const e of await entries('round:')) add(e.key.replace(/^round:[0-9]+:/, ''));
  for (const id of await allAccountIds()) {
    add(id);
    for (const d of await getDecls(id)) if (d.noted?.by) add(d.noted.by);
  }
  for (const id of await getKeepers()) add(id);
  for (const id of await rosterIds()) add(id);
  for (const e of await entries('named:')) add(e.key.slice('named:'.length));
  for (const [person, list] of Object.entries(await getDeputies())) [person, ...list].forEach((id) => add(id));
  for (const p of await sameNameProposals()) add(p.by);
  for (const e of await entries('log:')) for (const id of [...(e.value as LogEntry).out, ...(e.value as LogEntry).in]) add(id);
  return [...out.values()];
}

async function forget(id: string): Promise<void> {
  await kvs.delete(acctKey(id));
  const old = (await kvs.get('held')) as Held[] | undefined;
  if (old) await kvs.set('held', old.filter((a) => a.id !== id));
}

/** After "delete my declarations": take the person out of the report when the app holds nothing else of theirs. */
export async function forgetIfNothingLeft(id: string): Promise<void> {
  await forget(id);
}

/** Erases everything stored under one account, and every mention of it. */
export async function eraseAccount(id: string): Promise<void> {
  await eraseDecls(id);
  await removeFromRoster(id);
  await kvs.delete(namedKey(id));
  for (const e of await entries('log:')) {
    const v = e.value as LogEntry;
    const hide = (list: string[]) => list.map((x) => (x === id ? CLOSED : x));
    if (v.out.includes(id) || v.in.includes(id)) await kvs.set(e.key, { ...v, out: hide(v.out), in: hide(v.in) });
  }
  for (const e of await entries('round:')) if (e.key.replace(/^round:[0-9]+:/, '') === id) await kvs.delete(e.key);
  await setKeepers((await getKeepers()).filter((k) => k !== id));
  for (const [person, list] of Object.entries(await getDeputies())) {
    if (person === id) await setDeputy(person, []);
    else if (list.includes(id)) await setDeputy(person, list.filter((d) => d !== id));
  }
  // The old table may still name them under a row that has since been replaced.
  const old = (await kvs.get('deputies')) as DeputyTable | undefined;
  if (old) await kvs.set('deputies', Object.fromEntries(Object.entries(old).filter(([p]) => p !== id).map(([p, l]) => [p, l.filter((d) => d !== id)])));
  await kvs.set('samename', (await sameNameProposals()).filter((p) => p.by !== id));
  for (const other of await allAccountIds()) {
    const list = await getDecls(other);
    if (list.some((d) => d.noted?.by === id)) await saveDecls(other, list.map((d) => (d.noted?.by === id ? { ...d, noted: { ...d.noted, by: CLOSED } } : d)));
  }
  await forget(id);
}

/** Proposals that two names are one firm. The keeper accepts one on the Register page; only then do the names match. */
export interface SameNameProposal {
  a: string;
  b: string;
  by: string;
  at: string;
}
export async function sameNameProposals(): Promise<SameNameProposal[]> {
  return ((await kvs.get('samename')) as SameNameProposal[] | undefined) ?? [];
}
export async function addSameNameProposal(p: SameNameProposal): Promise<void> {
  const list = await sameNameProposals();
  if (list.some((x) => x.a === p.a && x.b === p.b)) return;
  await kvs.set('samename', [...list, p].slice(-50));
}
export async function dropSameNameProposal(index: number): Promise<SameNameProposal | null> {
  const list = await sameNameProposals();
  const one = list[index] ?? null;
  await kvs.set('samename', list.filter((_, i) => i !== index));
  return one;
}

/** Presentation view: off by default, for the whole site, switched by the keeper. */
export async function getPresentation(): Promise<boolean> {
  return ((await kvs.get('presentation')) as boolean | undefined) === true;
}
export async function setPresentation(on: boolean): Promise<void> {
  await kvs.set('presentation', on);
}
