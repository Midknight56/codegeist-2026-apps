import { setOrigin } from './edit';
import { normalizePath } from './buildlist';
import { plural } from './format';
import { buildSample } from './sample';
import type { Asset, AssetKind, GameRecord, Licence, Origin, Person } from './types';

/** An empty record of the person's own, with the same default rules and role list. */
export function emptyRecord(game: string): GameRecord {
  const s = buildSample().record;
  return { game, assets: [], people: [], work: [], builds: [], rules: { ...s.rules, review: { ...s.rules.review, warnOnly: true } }, disciplineOrder: s.disciplineOrder, roleList: s.roleList };
}

export function kindOfFile(ref: string): AssetKind {
  if (/\.(wav|ogg|mp3|flac)$/i.test(ref)) return 'sound';
  if (/\.(json|txt|md|ink|yarn)$/i.test(ref)) return 'narrative';
  if (/\.(po|xliff|strings)$/i.test(ref)) return 'localization';
  if (/\.(cs|cpp|h|js|ts|gd|py|lua|shader)$/i.test(ref)) return 'code';
  return 'art';
}

function nameOfFile(ref: string): string {
  const base = ref.split('/').pop()!.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function nextId(prefix: string, used: { id: string }[]): () => string {
  const taken = new Set(used.map((x) => x.id));
  let n = used.length;
  return () => {
    let id: string;
    do id = `${prefix}${String(++n).padStart(3, '0')}`; while (taken.has(id));
    taken.add(id);
    return id;
  };
}

/** Adds files as assets. A file already on the record is skipped. */
export function addAssets(record: GameRecord, files: { file: string; origin?: Origin }[]): { record: GameRecord; added: number; skipped: number } {
  const have = new Set(record.assets.map((a) => a.file?.toLowerCase()));
  const id = nextId('A', record.assets);
  const added: Asset[] = [];
  let skipped = 0;
  for (const f of files) {
    const file = normalizePath(f.file);
    if (!file || have.has(file.toLowerCase())) { skipped++; continue; }
    have.add(file.toLowerCase());
    added.push({ id: id(), name: nameOfFile(file), file, kind: kindOfFile(file), ships: 'ships', ...(f.origin ? { origin: f.origin } : {}), ...(f.origin === 'placeholder' ? { placeholder: true } : {}) });
  }
  return { record: { ...record, assets: [...record.assets, ...added] }, added: added.length, skipped };
}

/** The licence of a bought asset. A credit line means the licence asks for it. Both empty removes it. */
export function setLicence(record: GameRecord, assetId: string, input: { text: string; creditLine: string }): GameRecord {
  const text = input.text.trim();
  const creditLine = input.creditLine.trim();
  const licence: Licence | undefined = text || creditLine ? { text, ...(creditLine ? { creditLine, requiresCredit: true } : {}) } : undefined;
  return { ...record, assets: record.assets.map((a) => (a.id === assetId ? { ...a, licence } : a)) };
}

export type RecordResult = { ok: true; record: GameRecord } | { ok: false; reason: string };

/** A person with no work item to be found in: the producer enters them, with a number of days. */
export function addPerson(record: GameRecord, input: { name: string; role: string; days: number | undefined }): RecordResult {
  const name = input.name.trim();
  if (!name) return { ok: false, reason: 'Give the person a name' };
  if (record.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { ok: false, reason: `${name} is already on the record` };
  if (input.days !== undefined && !(Number.isInteger(input.days) && input.days >= 0)) return { ok: false, reason: 'Days must be a whole number, 0 or more' };
  const person: Person = {
    id: nextId('P', record.people)(), name, role: input.role.trim() || 'Team member', discipline: 'Other', group: 'creative-technical', listed: false,
    ...(input.days === undefined ? {} : { daysByHand: input.days }),
  };
  return { ok: true, record: { ...record, people: [...record.people, person] } };
}

/** Ties a person on the record to an account, so that account sets its own name and role. */
export function linkAccount(record: GameRecord, personId: string, accountId: string): RecordResult {
  const id = accountId.trim();
  if (!/^[A-Za-z0-9:_-]{3,128}$/.test(id)) return { ok: false, reason: 'That is not an account id' };
  const other = record.people.find((p) => p.accountId === id && p.id !== personId);
  if (other) return { ok: false, reason: `That account is already linked to ${other.name}` };
  return { ok: true, record: { ...record, people: record.people.map((p) => (p.id === personId ? { ...p, accountId: id } : p)) } };
}

export interface FoundWork { accountId: string; name: string; dates: string[]; /** the component they worked in most */ discipline?: string }

/** A member of the team: not an app, and not a customer of a help desk. */
const isPerson = (who: any): boolean => !!who?.accountId && who.accountType !== 'app' && who.accountType !== 'customer';

/** Days with work by each person, from work items: a finished item, a status change, a comment or logged time. Apps are left out. */
export function workFromIssues(issues: any[]): FoundWork[] {
  const found = new Map<string, { name: string; dates: Set<string> }>();
  const parts = new Map<string, Map<string, number>>();
  const add = (who: any, when: unknown) => {
    if (!isPerson(who) || typeof when !== 'string' || !/^\d{4}-\d\d-\d\d/.test(when)) return;
    const entry = found.get(who.accountId) ?? { name: String(who.displayName ?? who.accountId), dates: new Set<string>() };
    entry.dates.add(when.slice(0, 10));
    found.set(who.accountId, entry);
  };
  for (const i of issues) {
    const f = i?.fields ?? {};
    if (isPerson(f.assignee)) {
      const mine = parts.get(f.assignee.accountId) ?? new Map<string, number>();
      for (const c of f.components ?? []) if (c?.name) mine.set(String(c.name), (mine.get(String(c.name)) ?? 0) + 1);
      parts.set(f.assignee.accountId, mine);
    }
    add(f.assignee, f.resolutiondate);
    for (const c of f.comment?.comments ?? []) add(c.author, c.created);
    for (const w of f.worklog?.worklogs ?? []) add(w.author, w.started);
    // moving an item along is work by the person who moved it
    for (const h of i?.changelog?.histories ?? []) if ((h.items ?? []).some((c: any) => c.field === 'status')) add(h.author, h.created);
  }
  const most = (id: string) => [...(parts.get(id) ?? [])].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  return [...found].map(([accountId, e]) => ({ accountId, name: e.name, dates: [...e.dates].sort(), ...(most(accountId) ? { discipline: most(accountId) } : {}) })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Puts the found work on the record. A new person is not on the credits yet, so shows as missing. */
export function mergeWork(record: GameRecord, found: FoundWork[]): { record: GameRecord; added: number } {
  const people = [...record.people];
  const work = [...record.work];
  const id = nextId('P', record.people);
  let added = 0;
  for (const f of found) {
    let i = people.findIndex((p) => p.accountId === f.accountId);
    if (i < 0) i = people.findIndex((p) => !p.accountId && p.name.toLowerCase() === f.name.toLowerCase());
    if (i < 0) {
      people.push({ id: id(), name: f.name, role: 'Team member', discipline: f.discipline ?? 'Other', group: 'creative-technical', listed: false, accountId: f.accountId });
      i = people.length - 1;
      added++;
    } else {
      if (!people[i].accountId) people[i] = { ...people[i], accountId: f.accountId };
      if (people[i].discipline === 'Other' && f.discipline) people[i] = { ...people[i], discipline: f.discipline };
    }
    const personId = people[i].id;
    const have = new Set(work.filter((w) => w.personId === personId && !w.to).map((w) => w.date));
    for (const date of f.dates) if (!have.has(date)) work.push({ personId, date, source: 'items' });
  }
  return { record: { ...record, people, work }, added };
}

/** The line after reading a project: what was read, who had work, and who is assigned but has no day yet. */
export function readReport(issues: any[], found: FoundWork[], added: number, truncated: boolean | 'older'): string {
  const worked = new Set(found.map((f) => f.accountId));
  const waiting = new Set<string>();
  for (const i of issues) {
    const a = i?.fields?.assignee;
    if (isPerson(a) && !worked.has(a.accountId)) waiting.add(a.accountId);
  }
  const parts = [`Read ${plural(issues.length, 'work item')}.`, `${plural(found.length, 'person', 'people')} had work, ${added} new to the record.`];
  if (waiting.size) {
    parts.push(`${plural(waiting.size, 'person is', 'people are')} assigned but ${waiting.size === 1 ? 'has' : 'have'} no days of work yet.`,
      'A day counts when a person finishes an item, changes its status, comments on it or logs time on it.');
  }
  if (truncated) parts.push(truncated === 'older' ? 'There are older items still. Press Read older work again.' : 'Only the newest 500 items were read. Press Read older work for the next ones.');
  return parts.join(' ');
}

/**
 * Origin marks read from dropped pictures. A picture already on the record, found by its path or else by its file name
 * when only one asset has it, takes the origin the mark says; a new one is added. A picture with no mark changes nothing.
 */
export function applyMarks(record: GameRecord, marks: { name: string; origin?: Origin }[]): { record: GameRecord; added: number; updated: number; kept: number } {
  const base = (f: string) => normalizePath(f).toLowerCase().split('/').pop() as string;
  let next = record;
  let updated = 0;
  let kept = 0;
  const fresh: { file: string; origin?: Origin }[] = [];
  for (const m of marks) {
    const path = normalizePath(m.name).toLowerCase();
    const exact = next.assets.filter((a) => a.file && normalizePath(a.file).toLowerCase() === path);
    const named = exact.length ? exact : next.assets.filter((a) => a.file && base(a.file) === base(m.name));
    if (named.length === 0) { fresh.push({ file: m.name, origin: m.origin }); continue; }
    const a = named.length === 1 ? named[0] : undefined;
    if (a && m.origin && a.origin !== m.origin) { next = setOrigin(next, a.id, m.origin); updated++; } else kept++;
  }
  const r = addAssets(next, fresh);
  return { record: r.record, added: r.added, updated, kept: kept + r.skipped };
}

/** One word for a shell, whatever it holds. */
const quoted = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Two commands for a build step: list the files of the build, send the list. A STOP makes the step fail. */
export function buildStepCommand(game: string, build: string): string {
  return [
    'git ls-files > files.txt',
    `jq -n --rawfile files files.txt --arg game ${quoted(game)} --arg build ${quoted(build)} '{game: $game, build: $build, files: $files}' |`,
    '  curl --fail-with-body -sS -X POST "$MADE_BY_URL" \\',
    '  -H "Authorization: Bearer $MADE_BY_KEY" --data-binary @-',
  ].join('\n');
}

/** The words of the work item opened for a release the gate had not cleared. Counts only: no person is named. */
export function releaseItem(version: string, day: string, results: { game: string; state: 'red' | 'amber' | 'green'; summary: string }[]): { summary: string; lines: string[] } {
  const word = (s: string) => (s === 'red' ? 'STOP' : s === 'amber' ? 'CHECK' : 'CLEAR');
  const worst = results.some((r) => r.state === 'red') ? 'red' : 'amber';
  const name = version.slice(0, 80);
  return {
    summary: `Release ${name} went out while the gate said ${word(worst)}`,
    lines: [
      `Release ${name} went out on ${day}. This is what the gate of Made By said at that moment.`,
      ...results.map((r) => `${r.game}: ${word(r.state)}. ${r.summary}`),
      'The release was not stopped. Made By is told after a release.',
      'Open Made By from the Apps menu for the reasons.',
    ],
  };
}

/**
 * What the Jira workflow validator answers for a transition: the builds named by the work item's fix versions, each with
 * what the gate says now. Only STOP stops a transition. The message names games and builds, never a person.
 */
export function transitionAnswer(found: { game: string; build: string; state: 'red' | 'amber' | 'green'; summary: string }[]): { result: boolean; errorMessage?: string } {
  const red = found.filter((f) => f.state === 'red');
  if (!red.length) return { result: true };
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}.` : t);
  const lines = red.slice(0, 3).map((f) => `Made By says STOP for build ${clip(f.build, 40)} of ${clip(f.game, 40)}. ${clip(f.summary.replace(/\s+/g, ' ').trim(), 120)}`);
  const more = red.length > 3 ? [`${red.length - 3} more ${red.length - 3 === 1 ? 'game also says' : 'games also say'} STOP.`] : [];
  return { result: false, errorMessage: [...lines, ...more, 'Open Made By from the Apps menu for the reasons.'].join(' ') };
}

