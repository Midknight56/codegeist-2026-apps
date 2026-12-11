import { addDays } from './format';
import type { CreditRules, GameRecord, Group, Person, WorkEvent } from './types';

export interface Span { from: string; to: string }

/** The IGDA crediting guide 10.1 as defaults. A recommendation, not a law. Each row can be switched or changed. */
export function defaultRules(): CreditRules {
  return {
    whoIsCredited: { on: true, minDays: 1 },
    tier: { on: true, mainMinDays: 30 },
    leadTitle: { on: true, minFraction: 0.5 },
    keepLeft: { on: true },
    name: { on: true },
    optOut: { on: true },
    order: { on: true },
    stackCap: { on: true, max: 3 },
    review: { on: true, days: 14 },
    audit: { on: true, monthsBefore: 3 },
  };
}

function datesOf(e: WorkEvent, span: Span): string[] {
  const out: string[] = [];
  const end = e.to ?? e.date;
  for (let d = e.date, i = 0; d <= end && i < 3660; d = addDays(d, 1), i++) {
    if (d >= span.from && d <= span.to) out.push(d);
  }
  return out;
}

/** Days with work by this person on the game. A stand-in: the producer can set the number by hand. */
export function daysOnGame(p: Person, work: WorkEvent[], span: Span): number {
  if (p.daysByHand !== undefined) return p.daysByHand;
  const set = new Set<string>();
  for (const e of work) if (e.personId === p.id) for (const d of datesOf(e, span)) set.add(d);
  return set.size;
}

export type Tier = 'main' | 'additional' | 'special-thanks';

export interface RollEntry {
  id: string;
  displayName: string;
  role: string;
  roles: string[];
  cutRoles: string[];
  tier: Tier;
  days: number;
  daysByHand: boolean;
  discipline: string;
  group: Group;
  lead: boolean;
  left: boolean;
}

export interface Roll {
  entries: RollEntry[];
  missing: { id: string; name: string; left: boolean; days: number }[];
  namesWithoutWork: { id: string; name: string }[];
  optedOut: string[];
  issues: string[];
  counts: { worked: number; listed: number; missing: number; missingLeft: number; namesWithoutWork: number };
}

const GROUP_RANK: Record<Group, number> = { 'creative-technical': 0, 'other-staff': 1, outside: 2 };

/** Only by the person, recorded in writing: a date, who wrote it down, and the person's own statement. */
function validOptOut(p: Person): boolean {
  const o = p.optOut;
  return !!o && !!o.on?.trim() && !!o.recordedBy?.trim() && !!o.statement?.trim();
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function lastName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts[parts.length - 1] ?? '').toLowerCase();
}

export function computeRoll(record: GameRecord, span: Span): Roll {
  const rules = record.rules;
  const issues: string[] = [];
  const optedOut: string[] = [];
  const missing: Roll['missing'] = [];
  const entries: RollEntry[] = [];
  let worked = 0;

  for (const p of record.people) {
    const days = daysOnGame(p, record.work, span);
    if (days > 0) worked++;

    let opted = false;
    if (rules.optOut.on && p.optOut) {
      if (validOptOut(p)) opted = true;
      else issues.push(`The opt out for ${p.name} has no written statement of the person, so it does not count.`);
    }
    if (opted) { optedOut.push(p.id); continue; }

    const obliged =
      rules.whoIsCredited.on && days >= Math.max(1, rules.whoIsCredited.minDays) && !(p.left && !rules.keepLeft.on);
    if (!p.listed) {
      if (obliged) missing.push({ id: p.id, name: p.name, left: !!p.left, days });
      continue;
    }

    const wanted = !!(p.wantedRole && rules.name.on);
    let roles = wanted ? [p.wantedRole as string] : p.roles && p.roles.length ? [...p.roles] : [p.role];
    if (rules.leadTitle.on && p.leadFraction !== undefined && p.leadFraction < rules.leadTitle.minFraction) {
      roles = roles.map((r) => {
        if (/^lead\s+/i.test(r)) return cap(r.replace(/^lead\s+/i, ''));
        if (/\slead$/i.test(r)) issues.push(`Check the title "${r}" for ${p.name} by hand: the person led for less than ${Math.round(rules.leadTitle.minFraction * 100)}% of the project.`);
        return r;
      });
    }
    const role = roles[0];
    let cutRoles: string[] = [];
    if (rules.stackCap.on && roles.length > rules.stackCap.max) {
      cutRoles = roles.slice(rules.stackCap.max);
      roles = roles.slice(0, rules.stackCap.max);
    }
    let tier: Tier = 'main';
    if (p.specialThanks) tier = 'special-thanks';
    else if (rules.tier.on && days < rules.tier.mainMinDays) tier = 'additional';

    entries.push({
      id: p.id,
      displayName: rules.name.on && p.wantedName ? p.wantedName : p.name,
      role,
      roles,
      cutRoles,
      tier,
      days,
      daysByHand: p.daysByHand !== undefined,
      discipline: p.discipline,
      group: p.group,
      lead: roles.some((r) => /^lead\b|\slead$/i.test(r)),
      left: !!p.left,
    });
  }

  if (rules.order.on) {
    const dIdx = (d: string) => {
      const i = record.disciplineOrder.indexOf(d);
      return i === -1 ? record.disciplineOrder.length : i;
    };
    entries.sort((a, b) =>
      GROUP_RANK[a.group] - GROUP_RANK[b.group] ||
      dIdx(a.discipline) - dIdx(b.discipline) ||
      (dIdx(a.discipline) === record.disciplineOrder.length ? a.discipline.localeCompare(b.discipline) : 0) ||
      Number(b.lead) - Number(a.lead) ||
      lastName(a.displayName).localeCompare(lastName(b.displayName)) ||
      a.displayName.localeCompare(b.displayName));
  }

  const peopleById = new Map(record.people.map((p) => [p.id, p]));
  const namesWithoutWork = entries
    .filter((e) => e.days === 0 && e.tier !== 'special-thanks' && !peopleById.get(e.id)?.confirmedNoWork)
    .map((e) => ({ id: e.id, name: e.displayName }));

  return {
    entries, missing, namesWithoutWork, optedOut, issues,
    counts: {
      worked,
      listed: entries.length,
      missing: missing.length,
      missingLeft: missing.filter((m) => m.left).length,
      namesWithoutWork: namesWithoutWork.length,
    },
  };
}

export function reviewDone(record: GameRecord, today: string): boolean {
  if (!record.rules.review.on) return true;
  if (!record.reviewStartedOn) return false;
  return today >= addDays(record.reviewStartedOn, record.rules.review.days);
}

/** The roll is checked 3 months before launch. */
export function auditDue(record: GameRecord): string | null {
  if (!record.launchDate || !record.rules.audit.on) return null;
  const d = new Date(record.launchDate + 'T00:00:00Z');
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - record.rules.audit.monthsBefore);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

// ---- credits outputs ----

function roleText(e: RollEntry): string {
  return e.roles.join(' / ');
}

function split(roll: Roll) {
  return {
    main: roll.entries.filter((e) => e.tier === 'main'),
    additional: roll.entries.filter((e) => e.tier === 'additional'),
    thanks: roll.entries.filter((e) => e.tier === 'special-thanks'),
  };
}

function groupByDiscipline(list: RollEntry[]): { discipline: string; entries: RollEntry[] }[] {
  const out: { discipline: string; entries: RollEntry[] }[] = [];
  for (const e of list) {
    const last = out[out.length - 1];
    if (last && last.discipline === e.discipline) last.entries.push(e);
    else out.push({ discipline: e.discipline, entries: [e] });
  }
  return out;
}

/** The credits as text. `licensed` holds the credit lines bought assets ask for. */
export function creditsText(roll: Roll, licensed: string[] = []): string {
  const { main, additional, thanks } = split(roll);
  const blocks: string[][] = [];
  for (const g of groupByDiscipline(main)) blocks.push([g.discipline, ...g.entries.map((e) => `${e.displayName}, ${roleText(e)}`)]);
  if (additional.length) blocks.push(['Additional', ...additional.map((e) => `${e.displayName}, ${roleText(e)}`)]);
  if (thanks.length) blocks.push(['Special Thanks', ...thanks.map((e) => e.displayName)]);
  if (licensed.length) blocks.push(['Licensed material', ...licensed]);
  return blocks.map((b) => b.join('\n')).join('\n\n');
}

export interface CreditsData {
  main: { name: string; role: string; discipline: string }[];
  additional: { name: string; role: string; discipline: string }[];
  specialThanks: { name: string }[];
  licensed: string[];
}

/** The credits as a data file for the game. */
export function creditsData(roll: Roll, licensed: string[] = []): CreditsData {
  const { main, additional, thanks } = split(roll);
  const row = (e: RollEntry) => ({ name: e.displayName, role: roleText(e), discipline: e.discipline });
  return { main: main.map(row), additional: additional.map(row), specialThanks: thanks.map((e) => ({ name: e.displayName })), licensed };
}

export interface RollFrame { kind: 'heading' | 'name' | 'role'; text: string }

/** The frames of the credits that play, in the same order as the text. */
export function creditsRoll(roll: Roll, licensed: string[] = []): RollFrame[] {
  const { main, additional, thanks } = split(roll);
  const f: RollFrame[] = [];
  const person = (e: RollEntry) => { f.push({ kind: 'name', text: e.displayName }, { kind: 'role', text: roleText(e) }); };
  for (const g of groupByDiscipline(main)) { f.push({ kind: 'heading', text: g.discipline }); g.entries.forEach(person); }
  if (additional.length) { f.push({ kind: 'heading', text: 'Additional' }); additional.forEach(person); }
  if (thanks.length) { f.push({ kind: 'heading', text: 'Special Thanks' }); thanks.forEach((e) => f.push({ kind: 'name', text: e.displayName })); }
  if (licensed.length) { f.push({ kind: 'heading', text: 'Licensed material' }); licensed.forEach((l) => f.push({ kind: 'name', text: l })); }
  return f;
}

/** Credit lines the licences of bought assets ask for. */
export function licensedLines(record: GameRecord): string[] {
  const seen = new Set<string>();
  for (const a of record.assets) if (a.origin === 'bought' && a.licence?.creditLine && !a.removedInBuild) seen.add(a.licence.creditLine);
  return [...seen];
}
