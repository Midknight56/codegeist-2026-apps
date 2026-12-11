import type { Declaration, Rules } from './types';
import { matchDeclaration } from './rules';

export interface RouteInput {
  counterparty: string;
  day: string;
  /** The people the step waits for. */
  approvers: string[];
  /** How many approvals the step needs. */
  needed: number;
  decls: Declaration[];
  rules: Rules;
  /** A named deputy list for each approver, in order. */
  deputies: Record<string, string[]>;
  /** Members of the approver group. */
  groupMembers: string[];
  keepers: string[];
  names: Record<string, string>;
}

export interface RouteResult {
  valid: boolean;
  counterparty: string;
  approvers: string[];
  needed: number;
  stepOut: { person: string; declaration: Declaration }[];
  /** People with a declaration that is "noted, does not block". */
  noted: { person: string; declaration: Declaration }[];
  /** Who decides: the approvers who stay, then the deputies. */
  decides: string[];
  added: { for: string; deputy: string; via: 'named' | 'group' | 'keeper' }[];
  /** Set when the route cannot be judged at all, such as a rule that needs no approval. */
  problem?: string;
}

/**
 * The deputy order (plan 06 section 6.4): the deputy named for that person, then another member of the approver group
 * with no interest, then the keeper. A route is valid when enough people without an interest are left.
 */
export function checkRoute(input: RouteInput): RouteResult {
  const { rules, counterparty, day, decls } = input;
  // One person counts once, and a blank id counts for nothing.
  const clean = (ids: string[]) => [...new Set((ids ?? []).filter((x) => typeof x === 'string' && x.trim() !== ''))];
  const approvers = clean(input.approvers);
  const groupMembers = clean(input.groupMembers);
  const keepers = clean(input.keepers);
  const needed = input.needed;
  const problem = Number.isInteger(needed) && needed >= 1 ? undefined : 'The rule needs at least 1 approval';
  const match = (p: string) => matchDeclaration(p, counterparty, decls, day, rules);

  const stepOut: RouteResult['stepOut'] = [];
  const noted: RouteResult['noted'] = [];
  const eligible: string[] = [];
  for (const p of approvers) {
    const m = match(p);
    if (m.blocking) stepOut.push({ person: p, declaration: m.blocking });
    else {
      eligible.push(p);
      if (m.noted) noted.push({ person: p, declaration: m.noted });
    }
  }

  const used = new Set<string>([...eligible, ...stepOut.map((s) => s.person)]);
  const added: RouteResult['added'] = [];
  const needNow = problem ? 0 : Math.max(0, needed - eligible.length);
  const free = (p: string) => !!p && !used.has(p) && !match(p).blocking;
  const uncovered = [...stepOut];
  // The deputy order, tier by tier across the people who must step out: (1) the deputy named for that person, (2) another member of
  // the approver group with no interest, (3) the keeper. A later tier never takes the named deputy of someone not yet served.
  const tier = (via: 'named' | 'group' | 'keeper', pick: (s: RouteResult['stepOut'][number]) => string[]) => {
    for (const s of [...uncovered]) {
      if (added.length >= needNow) return;
      const deputy = clean(pick(s)).find(free);
      if (deputy) {
        added.push({ for: s.person, deputy, via });
        used.add(deputy);
        uncovered.splice(uncovered.indexOf(s), 1);
      }
    }
  };
  tier('named', (s) => input.deputies[s.person] ?? []);
  tier('group', () => groupMembers);
  if (rules.keeperIsDeputy) tier('keeper', () => keepers);

  const decides = [...eligible, ...added.map((a) => a.deputy)];
  return { valid: !problem && decides.length >= needed, counterparty, approvers, needed, stepOut, noted, decides, added, ...(problem ? { problem } : {}) };
}

/** Which rule chose each person who comes in. For the register keeper only: it shows who is whose deputy. */
export function whyThem(route: RouteResult, names: Record<string, string>): string {
  const name = (id: string) => names[id] ?? id;
  // Nobody had to be added: the ones left were already named to approve, and they are enough.
  if (route.added.length === 0 && route.valid && route.stepOut?.length && route.decides.length) {
    return `${route.decides.map(name).join(' and ')} ${route.decides.length === 1 ? 'was' : 'were'} already named to approve, so nobody had to be added.`;
  }
  return route.added.map((a) => (a.via === 'named' ? `${name(a.deputy)} is ${name(a.for)}'s named deputy.`
    : a.via === 'group' ? `${name(a.deputy)} is in ${name(a.for)}'s team and has no interest here. No named deputy could.`
      : `${name(a.deputy)} keeps the register: the last in line, when no deputy or team member can.`)).join(' ');
}
