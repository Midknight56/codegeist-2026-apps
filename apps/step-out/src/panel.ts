// The work item panel: reads the counterparty and the approvers, finds who must step out, and hands over.
import { checkRoute, whyThem, declarationSentence, isOpen, looksLike, matchDeclaration, panelLine, plainName, publicRouteLine, sameName, steppedOutLine, visibleRoute, type Declaration, type RouteResult } from '@cg/engine-step-out';
import { jira, route, withApp } from './jira';
import { addLog, declsFor, getDeputies, getKeepers, getPresentation, getRound, getSettings, isAsked, lookupFailedAt, rememberNamed, type Settings } from './store';
import { scrub } from '../static/ui/src/copy';
import { TEAMS_UNREAD, teamMates } from './graph';
import { namesOf } from './names';

export const PROP_COUNTERPARTY = 'stepout.counterparty';
export const PROP_APPROVERS = 'stepout.approvers';
export const PROP_NEEDED = 'stepout.needed';
/** Who stepped out of this decision. The workflow rule that ships with the app reads it. */
export const PROP_EXCLUDED = 'stepout.excluded';
/** Set when someone has handed over and said so on the work item. Until then, people other than the keeper and the person see nothing about a conflict. */
export const PROP_ANNOUNCED = 'stepout.announced';

const today = () => new Date().toISOString().slice(0, 10);

async function prop<T>(key: string, name: string): Promise<T | null> {
  const r = await jira(route`/rest/api/3/issue/${key}/properties/${name}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Reading a property failed: HTTP ${r.status}`);
  return ((await r.json()) as any).value as T;
}
async function setProp(key: string, name: string, value: unknown): Promise<void> {
  const r = await jira(route`/rest/api/3/issue/${key}/properties/${name}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
  if (!r.ok) throw new Error(`Saving a property failed: HTTP ${r.status}`);
}

/** The field that holds the approvers: the one the keeper picked, else the field named "Approvers". */
export async function approversFieldId(picked?: string): Promise<string | null> {
  if (picked) return picked;
  const r = await jira(route`/rest/api/3/field`);
  if (!r.ok) return null;
  const fields: any[] = await r.json();
  return fields.find((f) => f.name === 'Approvers')?.id ?? null;
}

export interface IssueData {
  key: string;
  summary: string;
  counterparty: string;
  counterpartySource: 'field' | 'property' | 'none';
  approvers: string[];
  approversSource: 'field' | 'property';
  approversFieldId: string | null;
  needed: number;
}

export async function loadIssue(key: string, settings: Settings): Promise<IssueData> {
  const approvalsField = await approversFieldId(settings.approversFieldId);
  const fields = ['summary', ...(approvalsField ? [approvalsField] : []), ...(settings.counterpartyFieldId ? [settings.counterpartyFieldId] : [])];
  // read together: the time of a call is what it costs
  const [r, savedApprovers, savedCounter, propNeeded] = await Promise.all([
    jira(route`/rest/api/3/issue/${key}?fields=${fields.join(',')}`),
    prop<string[]>(key, PROP_APPROVERS),
    prop<string>(key, PROP_COUNTERPARTY),
    prop<number>(key, PROP_NEEDED),
  ]);
  if (!r.ok) throw new Error(`Reading the work item failed: HTTP ${r.status}`);
  const j: any = await r.json();
  const fieldApprovers: string[] = approvalsField && Array.isArray(j.fields[approvalsField]) ? j.fields[approvalsField].map((u: any) => u.accountId).filter(Boolean) : [];
  const propApprovers = savedApprovers ?? [];
  const propCounter = savedCounter ?? '';
  let counterparty = '';
  let counterpartySource: IssueData['counterpartySource'] = 'none';
  const fieldVal = settings.counterpartyFieldId ? j.fields[settings.counterpartyFieldId] : undefined;
  const text = typeof fieldVal === 'string' ? fieldVal : fieldVal?.value ?? fieldVal?.name ?? '';
  if (text) {
    counterparty = text;
    counterpartySource = 'field';
  } else if (propCounter) {
    counterparty = propCounter;
    counterpartySource = 'property';
  }
  const useField = fieldApprovers.length > 0;
  return {
    key, summary: j.fields.summary ?? '', counterparty, counterpartySource,
    approvers: useField ? fieldApprovers : propApprovers, approversSource: useField ? 'field' : 'property', approversFieldId: approvalsField,
    needed: typeof propNeeded === 'number' && propNeeded >= 1 ? propNeeded : settings.defaultNeeded,
  };
}

async function gather(ids: string[]): Promise<Declaration[]> {
  const out: Declaration[] = [];
  for (const id of [...new Set(ids)]) out.push(...(await declsFor(id)));
  return out;
}

export interface Opts {
  /** For the self test only: a keeper list passed down, so the live list is never touched. */
  keepers?: string[];
  /** For the self test only: no graph read. */
  noGraph?: boolean;
}

export async function computeRoute(issue: IssueData, settings: Settings, opts: Opts = {}): Promise<{ route: RouteResult; names: Record<string, string>; keepers: string[]; couldNotRead: string | null }> {
  const keepers = opts.keepers ?? (await getKeepers());
  const deputies = await getDeputies();
  // The group a deputy may come from: the people in the approvers' own teams, from the Teamwork Graph. With no answer: nobody, and a line.
  const mates = opts.noGraph ? { ids: [] as string[], couldNotRead: null as string | null } : await teamMates(issue.approvers).catch(() => ({ ids: [] as string[], couldNotRead: TEAMS_UNREAD as string | null }));
  const ids = [...issue.approvers, ...keepers, ...Object.values(deputies).flat(), ...mates.ids];
  const decls = await gather(ids);
  const names = await namesOf([...ids, ...Object.keys(deputies)]);
  const result = checkRoute({
    counterparty: issue.counterparty, day: today(), approvers: issue.approvers, needed: issue.needed, decls,
    rules: settings.rules, deputies, groupMembers: mates.ids, keepers, names,
  });
  return { route: result, names, keepers, couldNotRead: mates.couldNotRead };
}

export interface PanelView {
  key: string;
  counterparty: string;
  counterpartySource: IssueData['counterpartySource'];
  approvers: string[];
  needed: number;
  /** The line for this viewer. Only the keeper and the person themselves get a reason. */
  line: string;
  mustStepOut: boolean;
  viewerIsKeeper: boolean;
  valid: boolean;
  decides: string[];
  canHandOver: boolean;
  noted: boolean;
  /** "Could not read: teams ..." for the keeper and the person who must step out, or null. */
  couldNotRead: string | null;
  /** The keeper's Presentation view, so the panel can use plain words. */
  presentation?: boolean;
  /** Set for a person after their own hand over: who decides now is the keeper's to see, not theirs. */
  approversHidden?: boolean;
  /** Who is drawn leaving and coming in: a name, "You", "An approver", or nobody. */
  leaving?: string;
  /** For the keeper only: firms an approver declared whose name is nearly this vendor's. A question, never a match. */
  near?: { declared: string; name: string }[];
  /** For an approver only, from their own list: firms they declared whose name is nearly this vendor's. */
  nearOwn?: string[];
  /** For the keeper only: the last check of the function validator could not read, so the change was allowed. */
  lookupFailed?: string;
  /** For the keeper only: a hand over was made here that can be undone. */
  canUndo?: boolean;
  /** The year of the round this person is asked in and has not answered. */
  roundDue?: number;
  /** For the keeper only: which rule chose who comes in. */
  why?: string;
  /** A second person who steps out, for the keeper. */
  leavingAlso?: string;
  /** For the keeper only: everyone a hand over takes off the approver list, "You" first. A person's own hand over takes off only themselves. */
  comesOff?: string[];
  incoming?: string;
  /** For the keeper only, so they can take one approver off. */
  approverIds?: string[];
  /** Something Jira did not accept during a hand over. */
  warning?: string | null;
}

/** What a person reads after their hand over. The same words whoever the item went to. */
export const HANDED_OVER = 'Handed over. The person who decides is set by the register keeper.';
/** What the work item and everyone else say after a person's own hand over. It names no one. */
export const HANDED_OVER_NOTE = 'An approver stepped out. The person who decides is set by the register keeper.';

/**
 * A person's own interest in this work item, from their own list and no other. Nobody else's list is read for their view, so there is
 * nothing to time or probe: not a co-approver's, and not their deputy's.
 */
async function ownInterest(issue: IssueData, settings: Settings, viewer: string) {
  return matchDeclaration(viewer, issue.counterparty, await declsFor(viewer), today(), settings.rules);
}

interface Announced {
  at: string;
  /** The vendor and the approvers the line was said about. A change to either takes the line away. */
  counterparty: string;
  approvers: string[];
  /** A person's own hand over names no one: who it went to would tell whether their deputy declared an interest. */
  by: 'keeper' | 'person';
  /** Who came in, after the keeper's hand over. */
  joined?: string[];
  /** The approvers before the hand over, so the keeper can undo it. */
  before?: string[];
}
const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

async function saidAbout(key: string, issue: IssueData): Promise<Announced | null> {
  const a = await prop<Announced>(key, PROP_ANNOUNCED);
  return !!a && a.counterparty === plainName(issue.counterparty) && Array.isArray(a.approvers) && sameSet(a.approvers, issue.approvers) ? a : null;
}

export async function panelFor(key: string, viewer: string, opts: Opts = {}): Promise<PanelView> {
  const view = await viewOf(key, viewer, opts);
  // The yearly round reminds a person where they already work. Only their own answer is read, and no declaration.
  const year = new Date().getUTCFullYear();
  return (await isAsked(viewer)) && !(await getRound(year, viewer)) ? { ...view, roundDue: year } : view;
}

async function viewOf(key: string, viewer: string, opts: Opts): Promise<PanelView> {
  const settings = await getSettings();
  const issue = await loadIssue(key, settings);
  const names = await namesOf(issue.approvers);
  const keepers = opts.keepers ?? (await getKeepers());
  const viewerIsKeeper = keepers.includes(viewer);
  const approverNames = issue.approvers.map((i) => names[i]);
  const empty: PanelView = { key, counterparty: issue.counterparty, counterpartySource: issue.counterpartySource, approvers: approverNames, needed: issue.needed, line: '', mustStepOut: false, viewerIsKeeper, valid: true, decides: [], canHandOver: false, noted: false, couldNotRead: null, presentation: await getPresentation() };
  if (!issue.counterparty || issue.approvers.length === 0) return viewerIsKeeper ? { ...empty, approverIds: issue.approvers } : empty;

  if (viewerIsKeeper) {
    const { route: r, names: allNames, couldNotRead } = await computeRoute(issue, settings, opts);
    const mustStepOut = r.stepOut.some((s) => s.person === viewer);
    const first = r.stepOut[0]?.person;
    const comes = r.valid && first ? r.decides.find((i) => !issue.approvers.includes(i)) ?? r.decides[0] : undefined;
    const near: { declared: string; name: string }[] = [];
    for (const id of issue.approvers) {
      for (const d of await declsFor(id)) {
        if (near.length < 3 && isOpen(d, today(), settings.rules) && !sameName(issue.counterparty, d.counterparty, d.otherNames) && looksLike(issue.counterparty, d.counterparty)) near.push({ declared: d.counterparty, name: allNames[id] ?? id });
      }
    }
    const handed = await saidAbout(key, issue);
    const failedAt = await lookupFailedAt(key);
    return {
      ...empty,
      near,
      ...(failedAt ? { lookupFailed: `The last check of the rule could not read the declarations (${failedAt.slice(0, 10)}), so a change was allowed. It will read again at the next change.` } : {}),
      ...(handed && Array.isArray(handed.before) ? { canUndo: true } : {}),
      approverIds: issue.approvers,
      leaving: first ? (first === viewer ? 'You' : allNames[first] ?? first) : undefined,
      incoming: comes ? allNames[comes] ?? comes : undefined,
      comesOff: r.valid && r.stepOut.length ? issue.approvers.filter((a) => !r.decides.includes(a)).sort((a, b) => Number(b === viewer) - Number(a === viewer)).map((i) => (i === viewer ? 'You' : allNames[i] ?? i)) : undefined,
      leavingAlso: r.stepOut[1] ? (r.stepOut[1].person === viewer ? 'You' : allNames[r.stepOut[1].person] ?? r.stepOut[1].person) : undefined,
      approvers: issue.approvers.map((i) => allNames[i] ?? names[i] ?? i),
      line: panelLine(r, viewer, keepers, allNames, true),
      why: whyThem(r, allNames),
      mustStepOut,
      valid: r.valid,
      decides: r.decides.map((i) => allNames[i] ?? i),
      canHandOver: r.valid && r.stepOut.length > 0,
      noted: visibleRoute(r, viewer, keepers).noted.length > 0,
      couldNotRead: couldNotRead && scrub(couldNotRead, !!empty.presentation),
    };
  }

  // Everyone else: the facts on the work item, and what is their own.
  let noted = false;
  // Read once: the same reads whatever is in it, and nobody else's.
  const mine = issue.approvers.includes(viewer) ? await declsFor(viewer) : [];
  if (issue.approvers.includes(viewer)) {
    const own = matchDeclaration(viewer, issue.counterparty, mine, today(), settings.rules);
    noted = !!own.noted && !own.blocking;
    if (own.blocking) {
      const kept = ((await prop<string[]>(key, PROP_EXCLUDED)) ?? []).includes(viewer);
      // Already handed over, with the keeper still to name who decides. Not asked twice.
      // The same fields as when someone could take it, so the screen does not tell which of the two happened.
      if (kept && (await saidAbout(key, issue))?.by === 'person') return { ...empty, approvers: [], approversHidden: true, line: HANDED_OVER, leaving: 'You' };
      // The keeper is named, so the line reads as a sentence to a person and not as a template.
      const keeperNames = keepers.length > 0 ? await namesOf(keepers.slice(0, 2)) : {};
      const who = keepers.slice(0, 2).map((k) => keeperNames[k] ?? k).join(' or ');
      const next = keepers.length > 0
        ? `Hand over: ${who} will name who decides instead.`
        : 'No keeper is set. An admin has to name one before you can hand over.';
      return { ...empty, line: `You must step out. ${declarationSentence(own.blocking, true)} ${kept ? 'You are already kept from deciding it. ' : ''}${next}`, mustStepOut: true, leaving: 'You', valid: keepers.length > 0 || issue.approvers.length - 1 >= issue.needed, canHandOver: keepers.length > 0 };
    }
  }
  const said = await saidAbout(key, issue);
  if (said?.by === 'person') {
    // The one who handed over is not shown who came in: it would tell them whether their deputy could decide.
    if (((await prop<string[]>(key, PROP_EXCLUDED)) ?? []).includes(viewer)) return { ...empty, approvers: [], approversHidden: true, line: HANDED_OVER, leaving: 'You', noted };
    return { ...empty, line: HANDED_OVER_NOTE, leaving: 'An approver', noted };
  }
  // Someone the keeper or the app took off reads their own reason, from their own list.
  if (said && ((await prop<string[]>(key, PROP_EXCLUDED)) ?? []).includes(viewer)) {
    const own = await ownInterest(issue, settings, viewer);
    if (own.blocking) return { ...empty, line: `You are kept out of this decision. ${declarationSentence(own.blocking, true)} ${steppedOutLine(approverNames).replace('An approver stepped out. ', '')}`, decides: approverNames, leaving: 'You', incoming: said.joined?.[0] ? names[said.joined[0]] : undefined, noted };
  }
  if (said) return { ...empty, line: steppedOutLine(approverNames), decides: approverNames, leaving: 'An approver', incoming: said.joined?.[0] ? names[said.joined[0]] : undefined, noted };
  const line = publicRouteLine(issue.approvers.length, issue.needed);
  // A name that is nearly one the viewer declared is put to the viewer, from their own list. It decides nothing by itself.
  const nearOwn = [...new Set(mine.filter((d) => isOpen(d, today(), settings.rules) && !sameName(issue.counterparty, d.counterparty, d.otherNames) && looksLike(issue.counterparty, d.counterparty)).map((d) => d.counterparty))].slice(0, 3);
  return { ...empty, line, valid: line === '', noted, ...(nearOwn.length ? { nearOwn } : {}) };
}

/**
 * Writes the approvers where they are read. Jira's own field is written whenever the site has one, so a waiting approval follows it.
 * While that field is empty the app keeps the list too, because Jira refuses a field that is not on the work item's screen.
 */
export async function writeApprovers(issue: IssueData, ids: string[]): Promise<void> {
  const inField = issue.approversSource === 'field';
  if (issue.approversFieldId) {
    const r = await jira(route`/rest/api/3/issue/${issue.key}`, JSON_BODY({ fields: { [issue.approversFieldId]: ids.map((accountId) => ({ accountId })) } }, 'PUT'));
    // A field that already holds people is the one that decides: a refusal there is never passed over.
    if (!r.ok && inField) throw new Error(`Changing the approvers failed: HTTP ${r.status}`);
  }
  if (!inField) {
    await setProp(issue.key, PROP_APPROVERS, ids);
    await rememberNamed(issue.key, ids);
  }
}

/**
 * Who the item goes to when a person hands over: the people who stay, and if the step then has too few, their named deputy who has no
 * interest, or else the register keeper. The caller is told the same words either way, so this tells them nothing about their deputy.
 */
async function afterOwnHandOver(issue: IssueData, settings: Settings, viewer: string, keepers: string[]): Promise<string[] | null> {
  const staying = issue.approvers.filter((a) => a !== viewer);
  if (staying.length >= issue.needed) return staying;
  const free = async (id: string) => id !== viewer && !staying.includes(id) && !(await ownInterest(issue, settings, id)).blocking;
  // The same order as the keeper's view: the named deputy, then a team mate, then the keeper where the rules allow it.
  for (const deputy of (await getDeputies())[viewer] ?? []) if (await free(deputy)) return [...staying, deputy];
  const mates = await teamMates(issue.approvers).catch(() => ({ ids: [] as string[] }));
  for (const mate of mates.ids) if (!issue.approvers.includes(mate) && (await free(mate))) return [...staying, mate];
  if (settings.rules.keeperIsDeputy) for (const keeper of keepers) if (await free(keeper)) return [...staying, keeper];
  // Nobody can take it. The approvers stay as they are, never an empty list: the person is kept out and the keeper names who decides.
  return null;
}

const JSON_BODY = (value: unknown, method: string) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

/** A Jira notification to these people only. A failure is logged and never stops what the person was doing. */
export async function notify(key: string, accountIds: string[], subject: string, textBody: string): Promise<void> {
  if (accountIds.length === 0) return;
  await withApp(async () => {
    try {
      const r = await jira(route`/rest/api/3/issue/${key}/notify`, JSON_BODY({ subject, textBody, to: { users: accountIds.map((accountId) => ({ accountId })) } }, 'POST'));
      if (!r.ok) console.log(`STEPOUT notify: HTTP ${r.status}`);
    } catch (e) {
      console.log(`STEPOUT notify: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    }
  });
}

/** Writes down who stepped out, so the workflow rule keeps them from deciding. */
export async function exclude(issue: IssueData, settings: Settings, out: string[]): Promise<boolean> {
  if (out.length === 0) return true;
  const all = [...new Set([...((await prop<string[]>(issue.key, PROP_EXCLUDED)) ?? []), ...out])];
  await setProp(issue.key, PROP_EXCLUDED, all);
  if (settings.excludedFieldId) {
    // A field the work item's screen does not hold cannot be written. The hand over itself stands, and the screen says so.
    const r = await jira(route`/rest/api/3/issue/${issue.key}`, JSON_BODY({ fields: { [settings.excludedFieldId]: all.map((accountId) => ({ accountId })) } }, 'PUT'));
    return r.ok;
  }
  return true;
}

/**
 * The keeper's opt in: hand over without waiting for a click. Takes those with an interest off the approvers, so a waiting service
 * desk approval drops them, and puts in who can decide. Gives back who came in. Nothing moves when nobody can take it.
 */
export async function autoHandOver(issue: IssueData, settings: Settings): Promise<string[]> {
  const full = await computeRoute(issue, settings);
  if (!full.route.valid || full.route.stepOut.length === 0) return [];
  const next = full.route.decides;
  const joined = next.filter((a) => !issue.approvers.includes(a));
  await writeApprovers(issue, next);
  await setProp(issue.key, PROP_ANNOUNCED, { at: new Date().toISOString(), counterparty: plainName(issue.counterparty), approvers: next, by: 'keeper', joined, before: issue.approvers } satisfies Announced);
  const text = steppedOutLine(next.map((i) => full.names[i] ?? i));
  await jira(route`/rest/api/3/issue/${issue.key}/comment`, JSON_BODY({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }, 'POST'));
  return joined;
}

/** Takes the person out of the approvers and puts the next one in. The note on the work item names no reason. */
export async function handOver(key: string, viewer: string, opts: Opts = {}): Promise<PanelView> {
  const settings = await getSettings();
  const issue = await loadIssue(key, settings);
  const keepers = opts.keepers ?? (await getKeepers());
  const asKeeper = keepers.includes(viewer);
  const notYours = 'Only the person who must step out, or the keeper, can hand over';
  let next: string[];
  let out: string[];
  let text = HANDED_OVER_NOTE;
  if (asKeeper) {
    const full = await computeRoute(issue, settings, opts);
    if (full.route.stepOut.length === 0) throw new Error('No approver here has a declared interest');
    if (!full.route.valid) throw new Error('No valid route. Add a deputy first');
    next = full.route.decides;
    out = issue.approvers.filter((a) => !next.includes(a));
    text = steppedOutLine(next.map((i) => full.names[i] ?? i));
    await writeApprovers(issue, next);
  } else {
    if (!issue.approvers.includes(viewer) || !(await ownInterest(issue, settings, viewer)).blocking) throw new Error(notYours);
    if (keepers.length === 0) throw new Error('No keeper is set. An admin has to name one first');
    if (((await prop<string[]>(key, PROP_EXCLUDED)) ?? []).includes(viewer) && (await saidAbout(key, issue))?.by === 'person') throw new Error('You have already handed over');
    const found = await afterOwnHandOver(issue, settings, viewer, keepers);
    if (found) await writeApprovers(issue, found);
    next = found ?? issue.approvers;
    out = [viewer];
  }
  const fieldTaken = await exclude(issue, settings, out);
  await addLog({ at: new Date().toISOString(), key, how: asKeeper ? 'by the keeper' : 'by the person', out, in: next.filter((a) => !issue.approvers.includes(a)) });
  await setProp(key, PROP_ANNOUNCED, { at: new Date().toISOString(), counterparty: plainName(issue.counterparty), approvers: next, by: asKeeper ? 'keeper' : 'person', before: issue.approvers, ...(asKeeper ? { joined: next.filter((a) => !issue.approvers.includes(a)) } : {}) } satisfies Announced);
  const said = await jira(route`/rest/api/3/issue/${key}/comment`, JSON_BODY({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }, 'POST'));
  // The keeper hears of every hand over by a person, found a deputy or not, so the message tells nobody which it was.
  if (!asKeeper) await notify(key, keepers, `A hand over on ${key}`, 'An approver handed over. Open the Step Out panel on this work item and check who decides.');
  const refused = [said.ok ? '' : 'the note on the work item', fieldTaken ? '' : 'the field for who stepped out'].filter(Boolean);
  const warning = refused.length ? `Handed over, but Jira did not accept ${refused.join(' and ')}.` : null;
  const view = await panelFor(key, viewer, opts);
  return asKeeper ? { ...view, warning } : { ...view, line: HANDED_OVER, warning };
}

/**
 * The keeper undoes a hand over: the approvers are as they were, nobody is kept out, and a note on the work item says so. The note
 * that said an approver stepped out and the message to the keeper stay, because a message sent cannot be taken back.
 */
export async function undoHandOver(key: string, viewer: string, opts: Opts = {}): Promise<PanelView> {
  const settings = await getSettings();
  const keepers = opts.keepers ?? (await getKeepers());
  if (!keepers.includes(viewer)) throw new Error('Only the register keeper can undo a hand over');
  const issue = await loadIssue(key, settings);
  const said = await saidAbout(key, issue);
  if (!said) throw new Error('There is no hand over to undo on this work item');
  if (!Array.isArray(said.before)) throw new Error('This hand over was made before undo existed. Change the approvers by hand');
  await writeApprovers(issue, said.before);
  await letBackIn(key, settings);
  await jira(route`/rest/api/3/issue/${key}/properties/${PROP_ANNOUNCED}`, { method: 'DELETE' });
  await addLog({ at: new Date().toISOString(), key, how: 'undone by the keeper', out: [], in: [] });
  await jira(route`/rest/api/3/issue/${key}/comment`, JSON_BODY({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: UNDONE_NOTE }] }] } }, 'POST'));
  return panelFor(key, viewer, opts);
}
export const UNDONE_NOTE = 'The hand over was undone by the register keeper. The approvers are as they were before.';

/** Lets everyone kept out back in: another vendor is another decision. */
export async function letBackIn(key: string, settings?: Settings): Promise<void> {
  await jira(route`/rest/api/3/issue/${key}/properties/${PROP_EXCLUDED}`, { method: 'DELETE' });
  if (settings?.excludedFieldId) await jira(route`/rest/api/3/issue/${key}`, JSON_BODY({ fields: { [settings.excludedFieldId]: [] } }, 'PUT'));
}

export async function setIssueData(key: string, data: { counterparty?: string; approvers?: string[]; needed?: number }, now?: IssueData, settings?: Settings): Promise<void> {
  if (typeof data.counterparty === 'string') {
    await setProp(key, PROP_COUNTERPARTY, data.counterparty.trim().slice(0, 200));
    // Another vendor is another decision: who stepped out of the old one may take part in this one.
    if (now && data.counterparty.trim() !== now.counterparty) await letBackIn(key, settings);
  }
  if (Array.isArray(data.approvers)) {
    const ids = data.approvers.filter((x) => typeof x === 'string' && /^[0-9a-zA-Z:_-]{3,128}$/.test(x)).slice(0, 20);
    if (now) await writeApprovers(now, ids);
    else await setProp(key, PROP_APPROVERS, ids);
  }
  if (typeof data.needed === 'number' && data.needed >= 1 && data.needed <= 20) await setProp(key, PROP_NEEDED, Math.floor(data.needed));
}
