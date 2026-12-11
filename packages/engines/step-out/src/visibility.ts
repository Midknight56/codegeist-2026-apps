import { DECL_KINDS, type Declaration } from './types';
import { plainName } from './names';
import { declarationSentence } from './rules';
import type { RouteResult } from './route';

/** Who sees what (plan 06 section 6.5): the keeper sees the register, a person sees their own, everyone else sees none. */
export function visibleDeclarations(viewer: string, keepers: string[], decls: Declaration[]): Declaration[] {
  if (keepers.includes(viewer)) return decls;
  return decls.filter((d) => d.person === viewer);
}

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const nameOf = (names: Record<string, string>, id: string) => names[id] ?? id;

function decidesText(r: RouteResult, names: Record<string, string>): string {
  const who = r.decides.map((id) => nameOf(names, id));
  if (who.length === 0) return '';
  return `${list(who)} ${who.length === 1 ? 'decides' : 'decide'} instead.`;
}

function addDeputyFor(r: RouteResult, names: Record<string, string>): string {
  const who = r.stepOut.map((s) => nameOf(names, s.person));
  const forWho = who.length === 1 ? `for ${who[0]}` : who.length === 2 ? `for ${who[0]} or for ${who[1]}` : `for ${who.slice(0, -1).join(', ')} or ${who[who.length - 1]}`;
  return `Add a deputy ${forWho}.`;
}

/** What would fix a route that is short, for the keeper. */
function invalidLine(r: RouteResult, names: Record<string, string>): string {
  return `No valid route. ${r.stepOut.length} of ${r.approvers.length} approvers must step out and the rule needs ${r.needed}. ${addDeputyFor(r, names)}`;
}

/** A short route with nobody stepping out: the rule needs more people than are named. Nothing secret in it. */
function tooFewLine(r: RouteResult): string {
  if (r.problem) return `${r.problem}. Set how many approvals the step needs.`;
  const n = r.approvers.length;
  return `The rule needs ${r.needed} ${r.needed === 1 ? 'approval' : 'approvals'} and only ${n} ${n === 1 ? 'person is' : 'people are'} named. Add another approver.`;
}

/** The route as a viewer may read it: the keeper sees all, a person sees only their own declaration and deputy, anyone else sees none. */
export function visibleRoute(r: RouteResult, viewer: string, keepers: string[]): RouteResult {
  if (keepers.includes(viewer)) return r;
  return { ...r, stepOut: r.stepOut.filter((s) => s.person === viewer), noted: r.noted.filter((n) => n.person === viewer), added: r.added.filter((a) => a.for === viewer) };
}

/** The line on the work item, written for the person who reads it. Only the keeper and the person themselves see a reason. */
export function panelLine(r: RouteResult, viewer: string, keepers: string[], names: Record<string, string>, announced = false): string {
  if (r.problem) return tooFewLine(r);
  const isKeeper = keepers.includes(viewer);
  const own = r.stepOut.find((s) => s.person === viewer);
  // Anyone else gets the same empty line for a conflict, for no conflict and for a short route, until someone has handed over and said so.
  // Otherwise a person could name another person as an approver and read the answer: a yes or no about their declaration.
  if (!isKeeper && !own && !announced) return r.stepOut.length === 0 && !r.valid ? tooFewLine(r) : '';
  if (r.stepOut.length === 0) return r.valid ? 'No approver here has a declared interest.' : tooFewLine(r);
  if (own) {
    // The person who must step out is told first, in the first person, even when they are also the keeper. A keeper also sees the others.
    const parts = [`You must step out. ${declarationSentence(own.declaration, true)}`];
    if (isKeeper) for (const s of r.stepOut) if (s.person !== viewer) parts.push(`${nameOf(names, s.person)} must step out. ${declarationSentence(s.declaration)}`);
    if (r.valid) parts.push(decidesText(r, names));
    else {
      parts.push(r.added.some((a) => a.for === viewer) ? 'A deputy is set for you, but the route is still short. Ask the keeper.' : 'No deputy is set: add one.');
      if (isKeeper) parts.push(invalidLine(r, names));
    }
    return parts.join(' ').trim();
  }
  if (!r.valid) return isKeeper ? invalidLine(r, names) : 'No valid route yet. Ask the keeper.';
  if (isKeeper) {
    const parts = r.stepOut.map((s) => `${nameOf(names, s.person)} must step out. ${declarationSentence(s.declaration)}`);
    return `${parts.join(' ')} ${decidesText(r, names)}`.trim();
  }
  return `${r.stepOut.length === 1 ? 'An approver stepped out.' : 'Some approvers stepped out.'} ${decidesText(r, names)}`.trim();
}

/** The same as panelLine; kept as a name for the route view. */
export function routeLine(r: RouteResult, viewer: { id: string; keepers: string[] }, names: Record<string, string>, announced = false): string {
  return panelLine(r, viewer.id, viewer.keepers, names, announced);
}

export type Validation = { ok: true } | { ok: false; reasons: string[] };

export function canProposeSameName(caller: string, keepers: string[]): Validation {
  return keepers.includes(caller) ? { ok: true } : { ok: false, reasons: ['Only the keeper may propose that two names are one firm'] };
}

/** The refusals of the `draft_declaration` action (plan 06 section 7). */
export function validateDeclaration(
  input: { counterparty: string; kind: string; share?: number; since: string; note?: string },
  today: string,
): Validation {
  const reasons: string[] = [];
  if (!input.counterparty || !input.counterparty.trim()) reasons.push('The firm or person needs a name');
  else if (plainName(input.counterparty) === '') reasons.push('The name needs letters or numbers, not only punctuation or a legal ending');
  else if (input.counterparty.length > 200) reasons.push('The name is too long');
  if (!(DECL_KINDS as string[]).includes(input.kind)) reasons.push(`The kind must be one of: ${DECL_KINDS.join(', ')}`);
  if (input.share !== undefined && !(typeof input.share === 'number' && input.share >= 0 && input.share <= 100)) reasons.push('The share must be a number from 0 to 100');
  if (input.kind === 'ownership' && input.share === undefined) reasons.push('An ownership needs a share from 0 to 100');
  const real = /^\d{4}-\d{2}-\d{2}$/.test(input.since) && !Number.isNaN(Date.parse(input.since + 'T00:00:00Z')) && new Date(input.since + 'T00:00:00Z').toISOString().slice(0, 10) === input.since;
  if (!real) reasons.push('The date must be a real day written as yyyy-mm-dd');
  else if (input.since > today) reasons.push('The date cannot be in the future');
  if (input.note && input.note.length > 500) reasons.push('The note is too long (500 characters at most)');
  return reasons.length ? { ok: false, reasons } : { ok: true };
}

/** What anyone may read about a work item from facts that are on it: how many people are named and how many the step needs. */
export function publicRouteLine(approvers: number, needed: number): string {
  if (!(Number.isInteger(needed) && needed >= 1)) return 'The rule needs at least 1 approval. Set how many approvals the step needs.';
  if (approvers >= needed) return '';
  return `The rule needs ${needed} ${needed === 1 ? 'approval' : 'approvals'} and only ${approvers} ${approvers === 1 ? 'person is' : 'people are'} named. Add another approver.`;
}

/** The one line others may read after a hand over. No reason, no firm, no share. */
export function steppedOutLine(names: string[]): string {
  return `An approver stepped out. ${list(names)} ${names.length === 1 ? 'decides' : 'decide'} instead.`;
}

/** A share as typed. Nothing typed is no share. Blank text, true and false are not numbers (Number() would turn them into 0 and 1). */
export function shareInput(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string' && raw.trim() !== '') return Number(raw.trim());
  return Number.NaN;
}
