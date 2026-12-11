// The Rovo actions. The person is always the caller, read from the context and never from an input. A declaration is personal data: an action
// only ever reads the caller's own, or answers for a role the server checks (the keeper). Nothing here tells one person about another
// person's declaration, not even by a yes or no.
import { refusal, toolResult } from '@cg/kit';
import { DEFAULT_RULES, mustIStepOut, plainName, shareInput, validateDeclaration, validateSameName, type Declaration, type DeclKind } from '@cg/engine-step-out';
import { panelFor } from './panel';
import { queueRecheck } from './warn';
import { addSameNameProposal, askedIds, declsFor, getDecls, getKeepers, getPresentation, getRound, getSettings, saveDecls, setRound, touch } from './store';
import { inBatches, namesOf } from './names';
import { scrub } from '../static/ui/src/copy';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const today = () => new Date().toISOString().slice(0, 10);
const who = (context: any): string | null => (typeof context?.principal?.accountId === 'string' && context.principal.accountId ? context.principal.accountId : null);
const NOT_SIGNED_IN = refusal(['No signed in person. Open Step Out as yourself']);
/** A read that could not answer never says "Not saved": nothing was being saved. */
const readError = (reason: string) => `Could not answer. ${reason}.`;

/** The key from the inputs, or from where the person is. Forge passes the place beside the inputs. */
function keyOf(payload: any, context: any): string | null {
  const from = (c: any) => c?.jira?.issueKey ?? c?.issueKey ?? c?.extension?.issue?.key;
  const k = payload?.issueKey ?? payload?.request ?? from(payload?.context) ?? from(context);
  return typeof k === 'string' && KEY.test(k.trim().toUpperCase()) ? k.trim().toUpperCase() : null;
}

/** The route of a work item as this person may read it: the line, whether it is valid, who decides. The same filter as the panel. */
async function route(payload: any, context: any) {
  const id = who(context);
  if (!id) return { refused: readError('No signed in person. Open Step Out as yourself') };
  const key = keyOf(payload, context);
  if (!key) return { refused: readError('Say which work item. Give its key, such as PUR-12') };
  try {
    return { id, key, view: await panelFor(key, id) };
  } catch {
    return { refused: readError(`Work item ${key} could not be read. Check the key and that you may see it`) };
  }
}

/** GET. Who can approve this work item, for this person. A person who is not the keeper and not affected is told only what they may know. */
export async function whoCanApprove(payload: any, context: any): Promise<string> {
  const r = await route(payload, context);
  if ('refused' in r) return r.refused;
  const v = r.view;
  return toolResult({ request: r.key, vendor: v.counterparty || null, approvers: v.approversHidden ? null : v.approvers, needed: v.needed, line: v.line || null, decidesInstead: v.decides, valid: v.valid, deputyNote: v.couldNotRead ? `Only about who can stand in, not about this answer. This is not an error and it blocks nothing. ${scrub(v.couldNotRead, await getPresentation())}` : null }, [{ label: `${r.key}: Step Out panel`, url: `/browse/${r.key}` }], `/browse/${r.key}`);
}

/** GET. Whether the route is valid, for this person (a person who may not know of a conflict gets the answer a person without one gets). */
export async function routeIsValid(payload: any, context: any): Promise<string> {
  const r = await route(payload, context);
  if ('refused' in r) return r.refused;
  return toolResult({ request: r.key, valid: r.view.valid, needed: r.view.needed }, [{ label: `${r.key}: Step Out panel`, url: `/browse/${r.key}` }], `/browse/${r.key}`);
}

/** GET. Why can nobody approve? For the keeper: what is short and what would fix it. For the person: their own reason. For anyone else: nothing about declarations. */
export async function explainRoute(payload: any, context: any): Promise<string> {
  const r = await route(payload, context);
  if ('refused' in r) return r.refused;
  const v = r.view;
  const known = v.viewerIsKeeper || v.mustStepOut;
  return toolResult(
    { request: r.key, explanation: v.line || (known ? 'Nothing blocks this route.' : 'Nothing to explain: the route is for the keeper and the approvers to read.'), valid: v.valid, onlyForYou: known },
    [{ label: `${r.key}: Step Out panel`, url: `/browse/${r.key}` }],
    `/browse/${r.key}`,
  );
}

/** GET. Must I step out of a deal with this firm? The answer is about the caller only, from the caller's own declarations. */
export async function mustIStepOutAction(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return readError('No signed in person. Open Step Out as yourself');
  const firm = String(payload?.counterparty ?? '').trim();
  if (!plainName(firm)) return readError('Give the name of the firm, with letters or numbers');
  const settings = await getSettings();
  const own = await declsFor(id);
  const a = mustIStepOut(id, firm, own, today(), settings.rules ?? DEFAULT_RULES);
  return toolResult({ firm, mustStepOut: a.mustStepOut, because: a.because ?? null, notedDoesNotBlock: a.noted }, [{ label: 'My declarations' }]);
}

/**
 * CREATE. Declares an interest for the caller, and for the caller only. The agent proposes, the person confirms (Rovo asks for a click), and
 * code checks: the kind must be one of six, the share a number from 0 to 100, the date a real day that is not in the future.
 */
export async function declareInterest(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return NOT_SIGNED_IN;
  const share = shareInput(payload?.share);
  const input = { counterparty: String(payload?.counterparty ?? ''), kind: String(payload?.kind ?? ''), share, since: String(payload?.since ?? ''), note: typeof payload?.note === 'string' ? payload.note : '' };
  const v = validateDeclaration(input, today());
  if (!v.ok) return `${refusal(v.reasons)} Nothing was saved.`;
  const list = await getDecls(id);
  if (list.length >= 100) return refusal(['That is 100 declarations already. End old ones first']);
  const d: Declaration = {
    id: `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, person: id, counterparty: input.counterparty.trim(), otherNames: [], kind: input.kind as DeclKind,
    ...(share !== undefined ? { share } : {}), since: input.since, ...(input.note ? { note: input.note.trim() } : {}),
  };
  await saveDecls(id, [...list, d]);
  await setRound(new Date().getUTCFullYear(), id, { at: new Date().toISOString().slice(0, 10), nothingNew: false });
  await touch(id);
  await queueRecheck(id);
  return toolResult(
    { saved: true, message: `Saved. Your declaration about ${d.counterparty} is in your register. Only you and the keeper can see it.`, declaration: { firm: d.counterparty, kind: d.kind, share: d.share ?? null, since: d.since } },
    [{ label: 'My declarations' }],
  );
}

/** CREATE. A proposal that two names are one firm. Only the keeper may make one, and it is not in use until the keeper accepts it on the Register page. */
export async function proposeSameName(payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return NOT_SIGNED_IN;
  const a = String(payload?.nameA ?? '').trim();
  const b = String(payload?.nameB ?? '').trim();
  const v = validateSameName(a, b, id, await getKeepers());
  if (!v.ok) return `${refusal(v.reasons)} Nothing was saved.`;
  await addSameNameProposal({ a, b, by: id, at: new Date().toISOString() });
  return `Saved as a proposal: "${a}" and "${b}". It is not in use until the keeper accepts it on the Register page.`;
}

/** GET. Who has not answered this year's round. The keeper only: it is the same list as the Yearly round page. */
export async function roundStatusAction(_payload: any, context: any): Promise<string> {
  const id = who(context);
  if (!id) return readError('No signed in person. Open Step Out as yourself');
  if (!(await getKeepers()).includes(id)) return readError('Only the keeper can see who has answered the round. Your own answer is on the My declarations page');
  const year = new Date().getUTCFullYear();
  const asked = await askedIds(year);
  const waiting = (await inBatches(asked, 20, async (person) => ((await getRound(year, person)) ? '' : person))).filter(Boolean);
  const names = await namesOf(waiting.slice(0, 500));
  const notAnswered = waiting.slice(0, 500).map((person) => names[person]);
  return toolResult({ year, asked: asked.length, answered: asked.length - waiting.length, notAnswered, ...(waiting.length > 500 ? { andMoreNotNamed: waiting.length - 500 } : {}) }, [{ label: 'Step Out: Yearly round' }]);
}
