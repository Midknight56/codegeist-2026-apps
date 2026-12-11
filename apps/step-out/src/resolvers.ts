import ResolverNs from '@forge/resolver';
import { shareInput, validateDeclaration, sampleCast, type Declaration, type DeclKind } from '@cg/engine-step-out';
import { withApp, jira, route } from './jira';
import { PROP_EXCLUDED, handOver, loadIssue, panelFor, setIssueData, undoHandOver } from './panel';
import { dropSameNameProposal, getPresentation, sameNameProposals, setPresentation, touch } from './store';
import { lookBackLive } from './lookback';
import { getSampleProject, isSiteAdmin, makeSampleProject, removeSampleProject } from './sampleproject';
import { apply as applyRule, ruleStatusOf, setRule } from './rulesetup';
import { queueRecheck, queueWarn } from './warn';
import { inBatches, namesOf } from './names';
import {
  addAlias, addToRoster, aliases, askedIds, logEntries, removeAlias, removeFromRoster, rosterIds,
  allAccountIds, eraseDecls, forgetIfNothingLeft, getDecls, getDeputies, getKeepers, getRound, getSettings, saveDecls, saveSettings, setDeputy, setKeepers, setRound, type Settings,
} from './store';

const Resolver: typeof ResolverNs = (ResolverNs as any).default ?? ResolverNs;
const resolver = new Resolver();

/** The person is always the one in the request context. No input can name another person. */
function me(req: any): string {
  const id = req.context?.accountId;
  if (typeof id !== 'string' || !id) throw new Error('Sign in to use Step Out');
  return id;
}
const today = () => new Date().toISOString().slice(0, 10);
const newId = () => `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

async function isKeeper(id: string): Promise<boolean> {
  return (await getKeepers()).includes(id);
}
async function mustBeKeeper(req: any): Promise<string> {
  const id = me(req);
  if (!(await isKeeper(id))) throw new Error('Only the keeper can do this');
  return id;
}
resolver.define('init', async (req) => {
  const id = me(req);
  const [keepers, settings, mine, admin] = await Promise.all([getKeepers(), getSettings(), getDecls(id), isSiteAdmin(id)]);
  return {
    accountId: id,
    isKeeper: keepers.includes(id),
    keeperSet: keepers.length > 0,
    isAdmin: admin,
    settings,
    presentation: await getPresentation(),
    myCount: mine.length,
    canMakeSampleProject: admin,
    sampleProject: admin ? (await getSampleProject())?.key ?? null : null,
    round: await getRound(new Date().getUTCFullYear(), id),
  };
});

/** The first keeper must be a Jira admin. After that, only a keeper adds another keeper. */
resolver.define('claimKeeper', async (req) => {
  const id = me(req);
  const keepers = await getKeepers();
  const target = typeof req.payload?.accountId === 'string' ? req.payload.accountId : id;
  if (keepers.length === 0) {
    if (!(await isSiteAdmin(id))) throw new Error('An admin has to name the first keeper');
    if (target !== id) throw new Error('The first keeper must be the admin who claims it');
  } else if (!keepers.includes(id)) throw new Error('Only a keeper can add another keeper');
  if (!/^[0-9a-zA-Z:_-]{3,128}$/.test(target)) throw new Error('That is not an account id');
  await setKeepers([...new Set([...keepers, target])]);
  return { keepers: (await getKeepers()).length };
});

resolver.define('sample', async () => ({ cast: sampleCast() }));

resolver.define('makeSampleProject', async (req) => {
  const made = await makeSampleProject(me(req));
  // The project the app has just made gets the workflow rule too. A refusal leaves the sample working without it.
  await withApp(() => applyRule(made.key, true)).catch((e) => console.log(`STEPOUT new project: the rule was not added: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
  return made;
});

/** The projects a site admin can put the rule on. */
resolver.define('ruleProjects', async (req) => {
  if (!(await isSiteAdmin(me(req)))) return { projects: [] };
  const r = await jira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`);
  const list = r.ok ? (((await r.json()) as any).values ?? []) : [];
  return { projects: list.map((p: any) => ({ key: String(p.key), name: String(p.name) })) };
});

/** Whether a person with a declared interest is stopped at the step into Done in a project. For the keeper and a site admin, read as the app. */
resolver.define('ruleStatus', async (req) => {
  const id = me(req);
  if (!(await isSiteAdmin(id)) && !(await isKeeper(id))) return { enforced: null, message: 'Only the keeper or a site admin can see this.' };
  const key = String(req.payload?.projectKey ?? String(req.payload?.issueKey ?? req.context?.extension?.issue?.key ?? '').replace(/-\d+$/, ''));
  return withApp(() => ruleStatusOf(key));
});

resolver.define('workflowRule', async (req) => setRule(me(req), String(req.payload?.projectKey ?? ''), req.payload?.on !== false));

resolver.define('removeSample', async (req) => {
  const c = sampleCast();
  const project = await removeSampleProject(me(req));
  return { message: `Removed the starter cast, ${c.declarations.length} declarations and ${c.approvals.length} records. ${project ?? ''} Nothing else was touched.`.replace(/\s{2,}/g, ' ') };
});

resolver.define('myDeclarations', async (req) => {
  const id = me(req);
  const declarations = await getDecls(id);
  if (declarations.length > 0) await touch(id);
  return { declarations };
});

resolver.define('addDeclaration', async (req) => {
  const id = me(req);
  const p = req.payload ?? {};
  const input = { counterparty: String(p.counterparty ?? ''), kind: String(p.kind ?? ''), share: shareInput(p.share), since: String(p.since ?? ''), note: typeof p.note === 'string' ? p.note : '' };
  const v = validateDeclaration(input, today());
  if (!v.ok) throw new Error(`Not saved. ${v.reasons.join('. ')}.`);
  const d: Declaration = {
    id: newId(), person: id, counterparty: input.counterparty.trim(), otherNames: [], kind: input.kind as DeclKind,
    ...(input.share !== undefined ? { share: input.share } : {}), since: input.since, ...(input.note ? { note: input.note.trim() } : {}),
  };
  const list = await getDecls(id);
  if (list.length >= 100) throw new Error('Not saved. That is 100 declarations already. End old ones first.');
  await saveDecls(id, [...list, d]);
  // Declaring is an answer to this year's round.
  await setRound(new Date().getUTCFullYear(), id, { at: today(), nothingNew: false });
  await touch(id);
  await queueRecheck(id);
  return { declarations: await getDecls(id), round: await getRound(new Date().getUTCFullYear(), id) };
});

/** A person changes their own declaration. The keeper's "does not block" note was about the old words, so it goes. */
resolver.define('updateDeclaration', async (req) => {
  const id = me(req);
  const p = req.payload ?? {};
  const list = await getDecls(id);
  const old = list.find((d) => d.id === p.id);
  if (!old) throw new Error('That declaration was not found among yours');
  const input = { counterparty: String(p.counterparty ?? ''), kind: String(p.kind ?? ''), share: shareInput(p.share), since: String(p.since ?? ''), note: typeof p.note === 'string' ? p.note : '' };
  const v = validateDeclaration(input, today());
  if (!v.ok) throw new Error(`Not saved. ${v.reasons.join('. ')}.`);
  const { plainName } = await import('@cg/engine-step-out');
  const next: Declaration = {
    id: old.id, person: id, counterparty: input.counterparty.trim(), kind: input.kind as DeclKind, since: input.since,
    otherNames: plainName(old.counterparty) === plainName(input.counterparty) ? old.otherNames : [],
    ...(input.share !== undefined ? { share: input.share } : {}), ...(input.note.trim() ? { note: input.note.trim() } : {}), ...(old.until ? { until: old.until } : {}),
  };
  await saveDecls(id, list.map((d) => (d.id === old.id ? next : d)));
  await touch(id);
  await queueRecheck(id);
  return { declarations: await getDecls(id) };
});

resolver.define('endDeclaration', async (req) => {
  const id = me(req);
  const until = String(req.payload?.until ?? today());
  const day = new Date(`${until}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== until) throw new Error('The end day must be a real day written yyyy-mm-dd');
  const list = await getDecls(id);
  const mine = list.find((d) => d.id === req.payload?.id);
  if (!mine) throw new Error('That declaration was not found among yours');
  if (until < mine.since) throw new Error('That end day is before it began');
  const next = list.map((d) => (d.id === mine.id ? { ...d, until } : d));
  await saveDecls(id, next);
  return { declarations: next };
});

resolver.define('deleteMyDeclarations', async (req) => {
  await eraseDecls(me(req));
  await forgetIfNothingLeft(me(req));
  return { message: 'Your declarations are erased.' };
});

resolver.define('confirmNothing', async (req) => {
  const id = me(req);
  const year = new Date().getUTCFullYear();
  await setRound(year, id, { at: today(), nothingNew: true });
  await touch(id);
  return { round: await getRound(year, id) };
});

// ---- Keeper only ----------------------------------------------------------------------------------------------

resolver.define('register', async (req) => {
  await mustBeKeeper(req);
  const ids = await allAccountIds();
  const year = new Date().getUTCFullYear();
  const deputies = await getDeputies();
  const keepers = await getKeepers();
  const asked = await askedIds(year);
  const listed = [...keepers, ...Object.entries(deputies).flatMap(([person, list]) => [person, ...list])];
  // One round of name reads for everyone on the screen, so it never shows an account id.
  const all = await namesOf([...ids, ...asked, ...listed]);
  const rows = await inBatches(ids, 20, async (id) => ({ person: id, name: all[id], declarations: await getDecls(id) }));
  const round = await inBatches(asked, 20, async (id) => ({ person: id, name: all[id], answer: await getRound(year, id) }));
  const names: Record<string, string> = Object.fromEntries(listed.map((id) => [id, all[id]]));
  return { rows, round, deputies, keepers, names, rules: (await getSettings()).rules, aliases: await aliases(), roster: await rosterIds() };
});

/**
 * The keeper pastes a list of suppliers (a payments file, or one name a line). The answer holds firm names and counts: no account id and
 * no person. It writes nothing and keeps nothing. The same name rules as an approval: the same name decides, a close name only asks.
 */
resolver.define('checkSupplierList', async (req) => {
  await mustBeKeeper(req);
  const { supplierNames, checkSupplierList, plainName, MAX_SUPPLIERS } = await import('@cg/engine-step-out');
  const { names, cut } = supplierNames(String(req.payload?.text ?? '').slice(0, 2_000_000));
  if (names.length === 0) return { suppliersRead: 0, exact: [], near: [], exactFirms: 0, exactPeople: 0, nearFirms: 0, nearPeople: 0, line: 'Paste a list of suppliers first.' };
  const ids = await allAccountIds();
  const decls = (await inBatches(ids, 20, async (id) => getDecls(id))).flat();
  const byId = new Map(decls.map((d) => [d.id, d]));
  const r = checkSupplierList(names, decls, new Date().toISOString().slice(0, 10), (await getSettings()).rules);
  // one row for each firm and supplier name, however many people declared the firm: the line above counts firms
  const show = (hits: { declarationId: string; supplier: string }[]) => [...new Map(hits.map((h) => { const firm = byId.get(h.declarationId)!.counterparty; return [`${plainName(firm)}|${h.supplier}`, { firm, supplier: h.supplier }] as const; })).values()];
  const one = (n: number, a: string, b: string) => (n === 1 ? a : b);
  const parts = [
    `${names.length} ${one(names.length, 'supplier', 'suppliers')} read.`,
    r.exactFirms > 0 ? `${r.exactFirms} ${one(r.exactFirms, 'is a firm someone declared', 'are firms someone declared')} (the same name).` : 'No supplier on the list is a firm anyone declared by the same name.',
    ...(r.nearFirms > 0 ? [`${r.nearFirms} more ${one(r.nearFirms, 'has', 'have')} a close name.`] : []),
    ...(cut ? [`Only the first ${MAX_SUPPLIERS.toLocaleString('en-US')} names were read.`] : []),
  ];
  return { suppliersRead: names.length, exact: show(r.exact), near: show(r.near), exactFirms: r.exactFirms, exactPeople: r.exactPeople, nearFirms: r.nearFirms, nearPeople: r.nearPeople, line: parts.join(' ') };
});

const ACCOUNT = /^[0-9a-zA-Z:_-]{3,128}$/;

resolver.define('removeKeeper', async (req) => {
  await mustBeKeeper(req);
  const keepers = await getKeepers();
  const target = String(req.payload?.accountId ?? '');
  const left = keepers.filter((k) => k !== target);
  if (left.length === 0) throw new Error('The last keeper cannot be removed');
  await setKeepers(left);
  return { keepers: left.length };
});

resolver.define('findGroups', async (req) => {
  await mustBeKeeper(req);
  const query = String(req.payload?.query ?? '').trim().slice(0, 60);
  if (query.length < 2) return { groups: [] };
  const r = await jira(route`/rest/api/3/groups/picker?query=${query}&maxResults=10`);
  const found: any[] = r.ok ? (((await r.json()) as any).groups ?? []) : [];
  return { groups: found.map((g) => ({ groupId: g.groupId as string, name: g.name as string })) };
});

const GROUP_CAP = 1000;

/** One person, or everyone in a Jira group (at most 1000, and the keeper is told of the rest), so people who never opened the app show under "Not answered". */
resolver.define('addToRound', async (req) => {
  await mustBeKeeper(req);
  const one = req.payload?.accountId;
  if (typeof one === 'string') {
    if (!ACCOUNT.test(one)) throw new Error('That is not an account id');
    await addToRoster([one]);
    return { added: 1 };
  }
  const group = String(req.payload?.groupId ?? '');
  if (!/^[0-9a-zA-Z:_-]{1,128}$/.test(group)) throw new Error('Pick a person or a group');
  const ids: string[] = [];
  let more = false;
  for (let at = 0; at < GROUP_CAP; at += 50) {
    const r = await jira(route`/rest/api/3/group/member?groupId=${group}&startAt=${String(at)}&maxResults=50`);
    if (!r.ok) throw new Error(`The group could not be read: HTTP ${r.status}`);
    const page = (await r.json()) as any;
    ids.push(...(page.values ?? []).filter((u: any) => u.accountType === 'atlassian' && u.active !== false).map((u: any) => u.accountId as string));
    more = page.isLast === false;
    if (!more) break;
  }
  await addToRoster(ids);
  return { added: ids.length, more };
});

resolver.define('removeFromRound', async (req) => {
  await mustBeKeeper(req);
  await removeFromRoster(String(req.payload?.accountId ?? ''));
  return { ok: true };
});

/** Takes back a pair of names the keeper accepted, on the declarations it was copied to as well. */
resolver.define('removeAlias', async (req) => {
  await mustBeKeeper(req);
  const a = String(req.payload?.a ?? '');
  const b = String(req.payload?.b ?? '');
  await removeAlias(a, b);
  const { plainName } = await import('@cg/engine-step-out');
  for (const id of await allAccountIds()) {
    const list = await getDecls(id);
    const next = list.map((d) => {
      const drop = plainName(d.counterparty) === plainName(a) ? b : plainName(d.counterparty) === plainName(b) ? a : null;
      return drop ? { ...d, otherNames: d.otherNames.filter((n) => n !== drop) } : d;
    });
    if (JSON.stringify(next) !== JSON.stringify(list)) await saveDecls(id, next);
  }
  return { ok: true };
});

resolver.define('removeOtherName', async (req) => {
  await mustBeKeeper(req);
  const { person, id, name } = req.payload ?? {};
  const list = await getDecls(String(person));
  await saveDecls(String(person), list.map((d) => (d.id === id ? { ...d, otherNames: d.otherNames.filter((n) => n !== name) } : d)));
  return { ok: true };
});

/** People by name, so the keeper can name a deputy on screen. The keeper only; apps and closed accounts are left out. */
resolver.define('findPeople', async (req) => {
  await mustBeKeeper(req);
  const query = String(req.payload?.query ?? '').trim().slice(0, 60);
  if (query.length < 2) return { people: [] };
  const r = await jira(route`/rest/api/3/user/search?query=${query}&maxResults=10`);
  const list: any[] = r.ok ? await r.json() : [];
  return { people: list.filter((u) => u.accountType === 'atlassian' && u.active !== false).map((u) => ({ accountId: u.accountId, name: u.displayName })) };
});

resolver.define('noteDeclaration', async (req) => {
  const keeper = await mustBeKeeper(req);
  const { person, id } = req.payload ?? {};
  const reason = String(req.payload?.reason ?? '').trim();
  const list = await getDecls(String(person));
  const next = list.map((d) => (d.id === id ? { ...d, noted: reason ? { reason, by: keeper, at: today() } : undefined } : d));
  if (reason && reason.length < 10) throw new Error('"Noted, does not block" needs a reason of at least 10 characters');
  await saveDecls(String(person), next);
  return { ok: true };
});

resolver.define('addOtherName', async (req) => {
  await mustBeKeeper(req);
  const { person, id } = req.payload ?? {};
  const name = String(req.payload?.name ?? '').trim().slice(0, 200);
  if (!name) throw new Error('The other name is empty');
  const list = await getDecls(String(person));
  await saveDecls(String(person), list.map((d) => (d.id === id ? { ...d, otherNames: [...new Set([...d.otherNames, name])].slice(0, 20) } : d)));
  return { ok: true };
});

resolver.define('setDeputy', async (req) => {
  await mustBeKeeper(req);
  const person = String(req.payload?.person ?? '');
  const ids: string[] = (Array.isArray(req.payload?.deputies) ? req.payload.deputies : []).filter((x: unknown) => typeof x === 'string' && /^[0-9a-zA-Z:_-]{3,128}$/.test(x as string)).slice(0, 5);
  if (!/^[0-9a-zA-Z:_-]{3,128}$/.test(person)) throw new Error('That is not an account id');
  await setDeputy(person, ids);
  return { deputies: await getDeputies() };
});

/** The custom fields a keeper can pick: text fields for the vendor, people fields for the approvers and for who stepped out. */
resolver.define('fields', async (req) => {
  await mustBeKeeper(req);
  const r = await jira(route`/rest/api/3/field`);
  const all: any[] = r.ok ? await r.json() : [];
  const pick = (test: (schema: any) => boolean) => all.filter((f) => f.custom && f.schema && test(f.schema)).map((f) => ({ id: f.id as string, name: f.name as string }));
  // The app writes a list of people, so only fields that hold several are offered.
  return { text: pick((s) => s.type === 'string' || s.type === 'option'), people: pick((s) => s.type === 'array' && s.items === 'user') };
});

resolver.define('saveSettings', async (req) => {
  await mustBeKeeper(req);
  const s = req.payload?.settings as Partial<Settings> & { rules?: Partial<Settings['rules']> };
  const cur = await getSettings();
  const num = (v: unknown, min: number, max: number, name: string) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} must be a number from ${min} to ${max}`);
    return n;
  };
  const next: Settings = {
    rules: {
      ownershipThresholdPercent: num(s?.rules?.ownershipThresholdPercent ?? cur.rules.ownershipThresholdPercent, 0, 100, 'The ownership share'),
      formerEmployerYears: num(s?.rules?.formerEmployerYears ?? cur.rules.formerEmployerYears, 0, 20, 'The years for a former employer'),
      keeperIsDeputy: s?.rules?.keeperIsDeputy ?? cur.rules.keeperIsDeputy,
    },
    autoExclude: (s?.autoExclude ?? cur.autoExclude) === true,
    failClosed: (s?.failClosed ?? cur.failClosed) === true,
    counterpartyFieldId: typeof s?.counterpartyFieldId === 'string' && /^[a-zA-Z0-9_]{1,60}$/.test(s.counterpartyFieldId) ? s.counterpartyFieldId : undefined,
    excludedFieldId: typeof s?.excludedFieldId === 'string' && /^customfield_[0-9]{1,12}$/.test(s.excludedFieldId) ? s.excludedFieldId : undefined,
    approversFieldId: typeof s?.approversFieldId === 'string' && /^customfield_[0-9]{1,12}$/.test(s.approversFieldId) ? s.approversFieldId : undefined,
    defaultNeeded: num(s?.defaultNeeded ?? cur.defaultNeeded, 1, 20, 'The approvals needed'),
  };
  await saveSettings(next);
  return { settings: next };
});

// ---- The work item panel ----------------------------------------------------------------------------------------

function issueKeyOf(req: any): string {
  const k = req.payload?.issueKey ?? req.context?.extension?.issue?.key;
  if (typeof k !== 'string' || !/^[A-Z][A-Z0-9_]+-\d+$/.test(k)) throw new Error('No work item is open');
  return k;
}

resolver.define('panel', async (req) => panelFor(issueKeyOf(req), me(req)));

resolver.define('setIssueData', async (req) => {
  const id = me(req);
  const key = issueKeyOf(req);
  const p = req.payload ?? {};
  const keeper = await isKeeper(id);
  const settings = await getSettings();
  const now = await loadIssue(key, settings);
  // Only the keeper may rearrange a work item. Anyone else may name the vendor while there is none, and add themselves beside the people
  // already named. They cannot swap the vendor under somebody, lower what is needed, or push a named approver off.
  if (!keeper) {
    if (typeof p.counterparty === 'string' && now.counterparty && p.counterparty.trim() !== now.counterparty) throw new Error('Only the keeper can change the vendor once it is set');
    if (typeof p.needed === 'number' && p.needed !== now.needed) throw new Error('Only the keeper can change how many approvals are needed');
  }
  if (typeof p.counterparty === 'string' && now.counterpartySource === 'field' && p.counterparty.trim() !== now.counterparty) throw new Error('The vendor comes from a field on this work item. Change it there.');
  let approvers: string[] | undefined;
  if (p.addMe) {
    const r = await jira(route`/rest/api/3/issue/${key}/properties/${PROP_EXCLUDED}`);
    if (r.ok && (((await r.json()) as any).value ?? []).includes(id)) throw new Error('You stepped out of this decision, so you cannot be added to it.');
    approvers = [...new Set([...now.approvers, id])];
  } else if (Array.isArray(p.approvers)) {
    if (!keeper) throw new Error('Only the keeper can name other approvers');
    approvers = p.approvers;
  }
  await setIssueData(key, { counterparty: typeof p.counterparty === 'string' ? p.counterparty : undefined, approvers, needed: typeof p.needed === 'number' ? p.needed : undefined }, now, settings);
  // Queued the same way for everyone who changes these, whatever the register says.
  if (approvers || (typeof p.counterparty === 'string' && p.counterparty.trim() !== now.counterparty)) await queueWarn(key);
  return panelFor(key, id);
});

resolver.define('handOver', async (req) => handOver(issueKeyOf(req), me(req)));

resolver.define('undoHandOver', async (req) => undoHandOver(issueKeyOf(req), me(req)));

// ---- Phase B: same name proposals, the look back, presentation view -----------------------------------------------

resolver.define('sameNameProposals', async (req) => {
  await mustBeKeeper(req);
  return { proposals: await sameNameProposals() };
});

async function oneFirm(a: string, b: string): Promise<number> {
  await addAlias(a, b);
  const { plainName } = await import('@cg/engine-step-out');
  let changed = 0;
  for (const id of await allAccountIds()) {
    const list = await getDecls(id);
    const next = list.map((d) => {
      const mine = plainName(d.counterparty);
      if (mine === plainName(a) && !d.otherNames.includes(b)) { changed++; return { ...d, otherNames: [...d.otherNames, b].slice(0, 20) }; }
      if (mine === plainName(b) && !d.otherNames.includes(a)) { changed++; return { ...d, otherNames: [...d.otherNames, a].slice(0, 20) }; }
      return d;
    });
    if (JSON.stringify(next) !== JSON.stringify(list)) await saveDecls(id, next);
  }
  return changed;
}

/** Accepting a proposal adds each name to the other names of the declarations of the other. The keeper decides, nothing fuzzy. */
resolver.define('acceptSameName', async (req) => {
  await mustBeKeeper(req);
  const p = await dropSameNameProposal(Number(req.payload?.index));
  if (!p) throw new Error('That proposal is gone');
  return { changed: await oneFirm(p.a, p.b) };
});

/** From the work item: the keeper says its vendor and a declared firm are one. */
resolver.define('oneFirm', async (req) => {
  const id = await mustBeKeeper(req);
  const key = issueKeyOf(req);
  const issue = await loadIssue(key, await getSettings());
  const declared = String(req.payload?.declared ?? '').trim();
  const { validateSameName } = await import('@cg/engine-step-out');
  const v = validateSameName(issue.counterparty, declared, id, await getKeepers());
  if (!v.ok) throw new Error(`Not saved. ${v.reasons.join('. ')}.`);
  await oneFirm(issue.counterparty, declared);
  await queueWarn(key);
  return panelFor(key, id);
});

/** An approver says a near name on this work item is the firm they declared. It changes only their own entries, and only adds. */
resolver.define('myFirmToo', async (req) => {
  const id = me(req);
  const key = issueKeyOf(req);
  const issue = await loadIssue(key, await getSettings());
  const declared = String(req.payload?.declared ?? '').trim();
  const list = await getDecls(id);
  if (!issue.approvers.includes(id) || !list.some((d) => d.counterparty === declared)) throw new Error('You have no declaration of that name on this work item');
  const { looksLike } = await import('@cg/engine-step-out');
  if (!looksLike(issue.counterparty, declared)) throw new Error('That name is not close to the vendor here');
  const vendor = issue.counterparty.trim().slice(0, 200);
  await saveDecls(id, list.map((d) => (d.counterparty === declared && !d.otherNames.includes(vendor) ? { ...d, otherNames: [...d.otherNames, vendor] } : d)));
  await queueWarn(key);
  return panelFor(key, id);
});

/** The keeper says on screen that two names are one firm. The same checks as a proposal, and no assistant needed. */
resolver.define('addSameName', async (req) => {
  const id = await mustBeKeeper(req);
  const a = String(req.payload?.a ?? '').trim();
  const b = String(req.payload?.b ?? '').trim();
  const { validateSameName } = await import('@cg/engine-step-out');
  const v = validateSameName(a, b, id, await getKeepers());
  if (!v.ok) throw new Error(`Not saved. ${v.reasons.join('. ')}.`);
  return { changed: await oneFirm(a, b) };
});

resolver.define('rejectSameName', async (req) => {
  await mustBeKeeper(req);
  await dropSameNameProposal(Number(req.payload?.index));
  return { ok: true };
});

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** This quarter's hand overs and this year's round answers, for the keeper to read or copy into an audit file. */
resolver.define('log', async (req) => {
  await mustBeKeeper(req);
  const { quarterOf } = await import('@cg/engine-step-out');
  const entries = await logEntries(quarterOf(today()).start);
  const year = new Date().getUTCFullYear();
  const asked = await askedIds(year);
  const answered = (await inBatches(asked, 20, async (id) => ({ id, a: await getRound(year, id) }))).filter((x) => x.a);
  const names = await namesOf([...entries.flatMap((e) => [...e.out, ...e.in]), ...answered.map((x) => x.id)]);
  const handOvers = entries.map((e) => ({ ...e, out: e.out.map((id) => names[id]), in: e.in.map((id) => names[id]) }));
  const answers = answered.map((x) => ({ name: names[x.id], at: x.a!.at, nothingNew: x.a!.nothingNew }));
  const rows = [
    ['kind', 'date', 'work item', 'how', 'stepped out', 'came in', 'person'],
    ...handOvers.map((e) => ['hand over', e.at.slice(0, 10), e.key, e.how, e.out.join('; '), e.in.join('; '), '']),
    ...answers.map((a) => ['yearly answer', a.at, '', a.nothingNew ? 'nothing new' : 'declared', '', '', a.name]),
  ];
  return { handOvers, answers, csv: rows.map((r) => r.map(csvCell).join(',')).join('\n') };
});

/** The look back of this quarter, for the keeper: approvals made by a person with a declared interest. Reads at most 500 requests a day. */
resolver.define('lookBack', async (req) => {
  await mustBeKeeper(req);
  return lookBackLive();
});

resolver.define('setPresentation', async (req) => {
  await mustBeKeeper(req);
  await setPresentation(req.payload?.on === true);
  return { presentation: await getPresentation() };
});

export const handler = resolver.getDefinitions();
