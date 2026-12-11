import * as ResolverModule from '@forge/resolver';
import { kvs } from '@forge/kvs';
import api, { privacy, route } from '@forge/api';
import { recordHandover, marksOfWorkItem, followUpKeys, SAMPLE_REF, dueItems, gateNeeds, nextSteps, STEP_LABEL, countLoan, endLine, followUpItem, newLoan, checkPhoto, PHOTO_PIECE, photoPieces, isPhotoId, setPhoto, stampFacilities, stampNames, storedPictureIds, saveOver, accountsStored, forgetAccounts, loanForViewer,
  acceptLoanProposal, buildSample, DEFAULT_CONFIG, draftBorrowerLetter, getOpenItems, isSampleLoan, loanStatus, marksForObject,
  proposeLoanFields, returnPacketTool, saveSummary, onOtherLoans, type GateConfig, type LhStore, type Loan, type LoanProposal,
} from '@cg/engine-loan-home';
import { readLinked } from './linked';
import { SAMPLE_PHOTOS } from './sample-photos';
import { accountOf, callerOf, canManageDelegates, canWrite, delegatesOf, NOT_ALLOWED, saveDelegates, displayName } from './access';
import { createMeter, gbSeconds, SAMPLE_PROPERTY } from '@cg/kit';

const MEMORY_MB = 256;

export interface Meta { museum: string; conservators: string[] }
export interface Settings { presentation: boolean; loanPageId: string }
const DEFAULT_SETTINGS: Settings = { presentation: false, loanPageId: '' };
/** Is Presentation view on? Used for the few lines the server writes itself. */
async function kvsPresentation(): Promise<boolean> {
  return !!((await kvs.get('lh:settings')) as { presentation?: boolean } | undefined)?.presentation;
}


// A site holds many loans, each under its own key, with the list of their references beside them.
const loanKey = (ref: string) => `lh:loan:${ref}`;
const summaryKey = (ref: string) => `lh:summary:${ref}`;

/** The references of every loan. A site from before this held one loan; it is carried over the first time it is read. */
async function readIndex(): Promise<string[]> {
  const index = (await kvs.get('lh:index')) as string[] | undefined;
  if (index) return index;
  const old = (await kvs.get('lh:loan')) as Loan | undefined;
  if (!old) return [];
  await kvs.set(loanKey(old.reference), old);
  const summary = (await kvs.get('lh:summary')) as string | undefined;
  if (summary) await kvs.set(summaryKey(old.reference), summary);
  await kvs.set('lh:index', [old.reference]);
  await kvs.delete('lh:loan');
  await kvs.delete('lh:summary');
  return [old.reference];
}
const PIECE = 180_000;
const pieceKey = (ref: string, i: number) => `lh:loan:${ref}:o:${i}`;

/** The stored loan put back together. A loan kept whole by an earlier build reads as it is. */
async function loadLoan(ref: string): Promise<Loan | null> {
  const head = (await kvs.get(loanKey(ref))) as (Loan & { pieces?: number }) | undefined;
  if (!head) return null;
  const { pieces, open: _count, ...loan } = head as typeof head & { open?: number };
  if (pieces === undefined) return loan;
  const parts = await Promise.all(Array.from({ length: pieces }, (_, i) => kvs.get(pieceKey(ref, i))));
  return { ...loan, objects: parts.flatMap((x) => (x as Loan['objects'] | undefined) ?? []) };
}
async function storeLoan(loan: Loan) {
  const ref = loan.reference;
  const had = ((await kvs.get(loanKey(ref))) as { pieces?: number } | undefined)?.pieces ?? 0;
  const pieces: Loan['objects'][] = [];
  let used = PIECE;
  for (const o of loan.objects) {
    const size = new TextEncoder().encode(JSON.stringify(o)).length + 1;
    if (used + size > PIECE) { pieces.push([]); used = 2; }
    pieces[pieces.length - 1].push(o);
    used += size;
  }
  for (let i = 0; i < pieces.length; i++) await kvs.set(pieceKey(ref, i), pieces[i]);
  for (let i = pieces.length; i < had; i++) await kvs.delete(pieceKey(ref, i));
  await kvs.set(loanKey(ref), { ...loan, objects: [], pieces: pieces.length, open: countLoan(loan).unaccounted });
}
async function deleteLoanKeys(ref: string) {
  const had = ((await kvs.get(loanKey(ref))) as { pieces?: number } | undefined)?.pieces ?? 0;
  for (let i = 0; i < had; i++) await kvs.delete(pieceKey(ref, i));
  await kvs.delete(loanKey(ref));
}

const readLoan = async (ref: string): Promise<Loan | null> => ((await readIndex()).includes(ref) ? loadLoan(ref) : null);
/** The loan a screen is on: the one it names, else the first. */
async function openLoan(ref?: string): Promise<Loan | null> {
  const index = await readIndex();
  const want = ref && index.includes(ref) ? ref : index[0];
  return want ? loadLoan(want) : null;
}
async function readAll(): Promise<Loan[]> {
  const all = await Promise.all((await readIndex()).map((ref) => loadLoan(ref)));
  return all.filter((l): l is Loan => !!l);
}
/** What the board needs of each loan: its fields without the objects, and how many marks are open. */
async function cards(): Promise<{ loan: Loan; open: number }[]> {
  const out = await Promise.all((await readIndex()).map(async (ref) => {
    const head = (await kvs.get(loanKey(ref))) as (Loan & { pieces?: number; open?: number }) | undefined;
    if (!head) return null;
    if (head.pieces !== undefined && head.open !== undefined) return { loan: head as Loan, open: head.open };
    // a loan stored before the count was kept is read whole until its next save
    const whole = await loadLoan(ref);
    return whole ? { loan: whole, open: countLoan(whole).unaccounted } : null;
  }));
  return out.filter((x): x is { loan: Loan; open: number } => !!x);
}
async function putLoan(loan: Loan) {
  const index = await readIndex();
  await storeLoan(loan);
  if (!index.includes(loan.reference)) await kvs.set('lh:index', [...index, loan.reference]);
}

/** The store the Rovo actions and the outside tools work on. */
const store: LhStore = {
  loan: async () => openLoan(),
  all: readAll,
  config: async () => ((await kvs.get('lh:config')) as GateConfig | undefined) ?? DEFAULT_CONFIG,
  summaryText: async (ref) => (ref ? ((await kvs.get(summaryKey(ref))) as string | undefined) ?? null : null),
  saveSummary: async (t, ref) => { if (ref) await kvs.set(summaryKey(ref), t); },
  proposals: async () => ((await kvs.get('lh:proposals')) as LoanProposal[] | undefined) ?? [],
  saveProposals: async (p) => { await kvs.set('lh:proposals', p); },
};
const today = () => new Date().toISOString().slice(0, 10);
const who = (ctx: any) => String(ctx?.principal?.accountId ?? 'agent');

/**
 * The monthly use of one site. Forge gives each app 200,000 GB seconds free a month and then asks $0.000025 for each
 * (developer.atlassian.com/platform/forge/forge-platform-pricing/, read 9 Dec 2026). So 400 sites at the full 500 cost $0
 * (400 x 500 = 200,000), and each full site after those costs at most 500 x $0.000025 = $0.0125 a month. A refused call
 * still runs for a moment. There is no count over all sites.
 */
const meter = createMeter(
  {
    get: async (k) => (await kvs.get(k)) as number | undefined,
    set: async (k, v) => { await kvs.set(k, v); },
  },
  { gbSecondsPerMonth: 500 },
);

const NOT_OWNER = NOT_ALLOWED;

async function state(req?: any) {
  // past the monthly use nothing is asked of Jira, so the viewer is shown what any viewer may see
  const used = await meter.check();
  const caller = used.ok ? await callerOf(accountOf(req)) : { accountId: accountOf(req), role: 'none' as const, name: '' };
  const owner = canWrite(caller.role);
  const loan = await openLoan(req?.payload?.ref ?? req?.payload?.loan?.reference);
  const config = ((await kvs.get('lh:config')) as GateConfig | undefined) ?? DEFAULT_CONFIG;
  const meta = ((await kvs.get('lh:meta')) as Meta | undefined) ?? null;
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get('lh:settings')) as Partial<Settings> | undefined) ?? {}) };
  const summary = loan ? (((await kvs.get(summaryKey(loan.reference))) as string | undefined) ?? null) : null;
  const proposals = owner ? (await store.proposals()).filter((p) => !p.loan || p.loan === loan?.reference) : [];
  const sample = ((await kvs.get(SAMPLE_PROPERTY)) as { app: string; loadedAt: string } | undefined) ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const loans = (await cards()).map(({ loan: l, open }) => ({ reference: l.reference, borrower: l.borrower, reason: l.reason, status: l.status, line: endLine(l, today), open, due: dueItems(l, today, config.leadDays) }));
  const dueMade = ((await kvs.get('lh:dueItems')) as Record<string, string> | undefined) ?? {};
  const reminders = ((await kvs.get('lh:remind')) as { projectKey: string; problem?: string } | undefined) ?? null;
  return {
    reminders,
    loaded: meta !== null, loan: loan ? { ...loanForViewer(loan, owner), nameIds: undefined } : null, loans, dueItems: dueMade, config, meta, sample, settings, summary, proposals,
    viewer: { name: owner ? ((await displayName()) ?? caller.name) : '', owner, admin: canManageDelegates(caller.role), delegates: owner ? await delegatesOf() : [] },
    fairUse: { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth, ok: used.ok },
  };
}

type Handler<T> = (req: { payload: T; context?: any }) => Promise<unknown>;

export const FULL = 'Monthly fair use reached. Saved loans still open. Changes start again next month.';

/** Runs and counts one call. */
async function counted<R>(fn: () => Promise<R>): Promise<R> {
  const t0 = Date.now();
  try { return await fn(); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0)); }
}

/** A call that only reads what the app has stored: counted, never refused. */
function looking<T>(fn: Handler<T>): Handler<T> {
  return (req) => counted(() => fn(req));
}

/** A read that asks Jira. Past the monthly use it is not asked, and the screen gets an empty answer with the message. */
function asking<T>(empty: Record<string, unknown>, fn: Handler<T>): Handler<T> {
  return async (req) => ((await meter.check()).ok ? counted(() => fn(req)) : { ...empty, notice: FULL });
}

/** At the monthly limit nothing more is done, and everything is still shown. */
function guarded<T>(fn: Handler<T>): Handler<T> {
  return async (req) => {
    if (!(await meter.check()).ok) return { ...(await state(req)), notice: FULL };
    return counted(() => fn(req));
  };
}

/** The server checks the account id of the caller on every call. A screen that hides a button is not a check. */
function ownerOnly<T>(fn: Handler<T>): Handler<T> {
  return guarded<T>(async (req) => {
    if (!canWrite((await callerOf(accountOf(req))).role)) return { notice: NOT_OWNER, ...(await state(req)) };
    return fn(req);
  });
}

/** Loading or starting writes the loan, so it is for a Jira admin or a person an admin named. */
function mayStart<T>(fn: Handler<T>): Handler<T> {
  return ownerOnly<T>(fn);
}

const CLOSED = 'This loan is closed and its record is locked. A Jira admin can open it again with a written reason.';

/** A photo is kept as one value, or as several numbered ones beside it. */
async function writePicture(id: string, data: string) {
  const pieces = photoPieces(data);
  for (let i = 0; i < pieces.length; i++) await kvs.set(i ? `lh:pic:${id}:${i}` : `lh:pic:${id}`, pieces[i]);
  if (pieces.length > 1) await kvs.set(`lh:pic:${id}:n`, pieces.length);
}
async function readPicture(id: string): Promise<string | null> {
  const first = (await kvs.get(`lh:pic:${id}`)) as string | undefined;
  if (!first) return null;
  const n = ((await kvs.get(`lh:pic:${id}:n`)) as number | undefined) ?? 1;
  const rest = await Promise.all(Array.from({ length: n - 1 }, (_, i) => kvs.get(`lh:pic:${id}:${i + 1}`)));
  return first + rest.join('');
}
async function dropPicture(id: string) {
  const n = ((await kvs.get(`lh:pic:${id}:n`)) as number | undefined) ?? 1;
  for (let i = 0; i < n; i++) await kvs.delete(i ? `lh:pic:${id}:${i}` : `lh:pic:${id}`);
  await kvs.delete(`lh:pic:${id}:n`);
}

/** The photos of a loan live under their own keys, so they go when the loan goes. */
async function dropPictures(loan: Loan | null) {
  for (const id of storedPictureIds(loan)) await dropPicture(id);
}

/** A write the server makes itself: the loan's number rises, so a screen holding the old copy cannot wipe it. */
async function writeLoan(loan: Loan) {
  const prev = await loadLoan(loan.reference);
  await putLoan({ ...loan, rev: (prev?.rev ?? 0) + 1 });
}

async function removeLoan(ref: string) {
  await dropPictures(await readLoan(ref));
  await kvs.set('lh:index', (await readIndex()).filter((x) => x !== ref));
  await deleteLoanKeys(ref);
  await kvs.delete(summaryKey(ref));
  await store.saveProposals((await store.proposals()).filter((p) => p.loan !== ref));
}

/** The first loan of a site also gives it its museum name and gates. */
async function ensureSite(museum: string, config: GateConfig = DEFAULT_CONFIG, conservators: string[] = []) {
  if (!(await kvs.get('lh:meta'))) await kvs.set('lh:meta', { museum, conservators } satisfies Meta);
  if (!(await kvs.get('lh:config'))) await kvs.set('lh:config', config);
}

// @forge/resolver is a CommonJS package with a default export. Depending on how the bundler wraps it, the class sits at
// the module itself, at `.default` or at `.default.default`. Pick the first one that is a class.
function pickClass(m: any): new () => { define(name: string, fn: any): void; getDefinitions(): any } {
  if (typeof m === 'function') return m;
  if (m && m.default) return pickClass(m.default);
  throw new Error('Resolver class not found');
}
const Resolver = pickClass(ResolverModule);
const resolver = new Resolver();

// looking is never refused
resolver.define('getState', async (req: any) => {
  const s = await counted(() => state(req));
  return s.fairUse.ok ? s : { ...s, notice: FULL };
});

/** An admin names the people who may change the app besides the admins. Nobody else can. */
resolver.define('saveDelegates', guarded<{ add?: { accountId: string; name: string }; remove?: string }>(async (req) => {
  const caller = await callerOf(accountOf(req));
  const list = await saveDelegates(caller, req.payload ?? {});
  if (!list) return { notice: 'Only an admin can name the people who may change this app.', ...(await state(req)) };
  return state(req);
}));

resolver.define('loadSample', mayStart(async (req) => {
  const s = buildSample();
  // what the sample set up for the site, so removing it can take that back and nothing a person set
  const bare = !(await kvs.get('lh:meta'));
  await ensureSite(s.loan.lender, s.config, s.conservators);
  if (bare) await kvs.set('lh:sampleSite', { museum: s.loan.lender, config: s.config });
  if (!(await readIndex()).includes(s.loan.reference)) {
    for (const [id, data] of Object.entries(SAMPLE_PHOTOS)) await writePicture(id, data);
    await putLoan({ ...s.loan, rev: Date.now() });
    await kvs.set(SAMPLE_PROPERTY, { app: 'loan-home', loadedAt: new Date().toISOString() });
    await kvs.set('lh:sampleRef', s.loan.reference);
  }
  return state({ ...req, payload: { ref: s.loan.reference } });
}));

resolver.define('startEmpty', mayStart<{ museum?: string }>(async (req) => {
  await ensureSite(req.payload?.museum?.trim() || 'My museum');
  const museum = ((await kvs.get('lh:meta')) as Meta).museum;
  const loan = { ...newLoan(museum, new Date().toISOString().slice(0, 10), await readIndex()), rev: Date.now() };
  await putLoan(loan);
  return state({ ...req, payload: { ref: loan.reference } });
}));

resolver.define('saveLoan', ownerOnly<{ loan: Loan | null; base?: number; ref?: string }>(async (req) => {
  const payload = req.payload;
  if (!payload.loan) return { ok: false };
  const prev = await readLoan(payload.loan.reference);
  const over = saveOver(prev, payload.loan, payload.base);
  if (!over.ok) return { conflict: true, ...(await state(req)), notice: 'Another person changed this loan. It is shown as it is now. Make your change again.' };
  const say = async (notice: string) => ({ ...(await state(req)), conflict: true, notice });
  if (!prev) return say('That loan is not on this site.');
  if (prev.status === 'closed') return say(CLOSED);
  const had = prev.overrides.length;
  // who opened a loan again is written by the server only
  let next: Loan = { ...over.loan, reopened: prev.reopened };
  next = { ...next, overrides: [...prev.overrides, ...next.overrides.slice(had)] };
  const passing = next.overrides.length > had;
  // the signed in person's name, for what the server writes and to tie filled in names to the account
  const f = next.facilities;
  const name = (await displayName()) ?? 'Admin';
  // passing a gate is for a Jira admin, under the name of the account, whatever the screen sends
  if (passing) {
    if (!canManageDelegates((await callerOf(accountOf(req))).role)) return say('Only a Jira admin passes a gate with a written reason. Nothing was changed.');
    if (next.overrides.slice(had).some((o) => !String(o.reason ?? '').trim())) return say('Passing a gate needs a written reason. Nothing was changed.');
    next = { ...next, overrides: next.overrides.map((o, i) => (i < had ? o : { ...o, by: name, byId: accountOf(req) })) };
  }
  // the server holds the gates itself: one step at a time, and no step with something missing unless an admin passed it
  // what the site says about work items is asked here and never taken from the screen
  next = { ...next, waiting: undefined };
  if (next.status !== prev.status) {
    if (!nextSteps(prev.status).includes(next.status)) return say('A loan moves one step at a time. Nothing was changed.');
    const config = ((await kvs.get('lh:config')) as GateConfig | undefined) ?? DEFAULT_CONFIG;
    if (next.status === 'closed' && config.waitForItems) next = { ...next, waiting: await notDone(next) };
    const needs = gateNeeds(next.status === 'closed' ? { ...next, packetWritten: true } : next, next.status, config, new Date().toISOString().slice(0, 10));
    const passed = passing && next.overrides[next.overrides.length - 1].to === next.status;
    if (needs.length && !passed) return say(`${STEP_LABEL[next.status]} still needs: ${needs.join('; ')}. Nothing was changed.`);
  }
  // a look is marked as made under an account only by recordLook: what the screen sends for it is dropped
  next = { ...next, objects: next.objects.map((o) => {
    if (!o.handovers?.length) return o;
    const before = prev.objects.find((x) => x.number === o.number)?.handovers ?? [];
    return { ...o, handovers: o.handovers.map(({ account: _a, ...h }) => (before.some((b) => b.account && b.at === h.at && b.date === h.date && b.checker === h.checker) ? { ...h, account: true as const } : h)) };
  }) };
  // who checked the facilities report is the signed in person, whatever the screen sent
  next = stampFacilities(prev, next, { accountId: accountOf(req), name }, new Date().toISOString().slice(0, 10));
  next = stampNames({ ...next, nameIds: prev.nameIds }, { accountId: accountOf(req), name });
  delete next.waiting;
  const kept = new Set(storedPictureIds(next));
  for (const id of storedPictureIds(prev)) if (!kept.has(id)) await dropPicture(id);
  await putLoan(next);
  return { ok: true, rev: next.rev, facilities: next.facilities ?? null, overrides: next.overrides };
}));

/**
 * A look made by a person who has an account on this site. The server looks the account up and writes the name the site
 * holds for it, never a name from the screen, and marks the look as made under an account. A look by someone without an
 * account is saved by the screen as a typed name, and says so in the packet.
 */
resolver.define('recordLook', ownerOnly<{ ref?: string; number: string; at: string; date: string; accountId: string }>(async (req) => {
  const p = req.payload;
  const say = async (notice: string) => ({ ...(await state({ ...req, payload: { ref: p.ref } })), conflict: true, notice });
  const loan = await openLoan(p.ref);
  if (!loan) return say('That loan is not on this site.');
  if (loan.status === 'closed') return say(CLOSED);
  if (!['arrival', 'leaving', 'arrival2', 'leaving2'].includes(String(p.at))) return say('That is not a point where a look is made. Nothing was changed.');
  const accountId = String(p.accountId ?? '');
  const res = /^[A-Za-z0-9:_-]{1,128}$/.test(accountId) ? await api.asUser().requestJira(route`/rest/api/3/user?accountId=${accountId}`) : null;
  const who: any = res?.ok ? await res.json() : null;
  if (!who || who.accountType !== 'atlassian' || !String(who.displayName ?? '').trim()) return say('That account was not found on this site. Nothing was changed.');
  const name = String(who.displayName).trim();
  let next: Loan;
  try { next = recordHandover(loan, String(p.number), p.at as 'arrival', String(p.date), name, true); } catch (e) { return say(`${(e as Error).message}. Nothing was changed.`); }
  await putLoan({ ...next, nameIds: { ...loan.nameIds, [name]: accountId }, rev: (loan.rev ?? 0) + 1 });
  return state({ ...req, payload: { ref: loan.reference } });
}));

/** A whole loan, with its photos, goes only at the word of a Jira admin. */
resolver.define('removeLoan', ownerOnly<{ ref: string }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin removes a loan.', ...(await state(req)) };
  const ref = String(req.payload?.ref ?? '');
  // a closed record is locked: it is opened again, with a reason, before it can go
  if ((await readLoan(ref))?.status === 'closed') return { notice: 'This loan is closed. Open it again, with a reason, before you remove it.', ...(await state(req)) };
  await removeLoan(ref);
  if (ref === ((await kvs.get('lh:sampleRef')) ?? SAMPLE_REF)) { await kvs.delete(SAMPLE_PROPERTY); await kvs.delete('lh:sampleRef'); }
  return state(req);
}));

resolver.define('saveMuseum', ownerOnly<{ museum: string }>(async (req) => {
  const meta = (await kvs.get('lh:meta')) as Meta | undefined;
  const museum = String(req.payload.museum ?? '').trim().slice(0, 80);
  if (meta && museum) await kvs.set('lh:meta', { ...meta, museum });
  return state(req);
}));

/** An admin or a named person picks someone by name. The search runs as them, and apps are left out. */
resolver.define('findPeople', asking<{ query?: string }>({ people: [] }, async (req) => {
  const query = String(req.payload?.query ?? '').trim();
  if (query.length < 2 || !canWrite((await callerOf(accountOf(req))).role)) return { people: [] };
  const res = await api.asUser().requestJira(route`/rest/api/3/user/search?query=${query}&maxResults=8`);
  if (!res.ok) return { people: [], notice: 'Could not read: people of this site. Check that you may browse users.' };
  const found: any[] = (await res.json()) ?? [];
  return { people: found.filter((u) => u.accountType === 'atlassian').map((u) => ({ accountId: String(u.accountId), name: String(u.displayName) })) };
}));

resolver.define('getProjects', asking({ projects: [] }, async () => {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`);
  if (!res.ok) return { projects: [] };
  const body: any = await res.json();
  return { projects: (body?.values ?? []).map((p: any) => ({ key: String(p.key), name: String(p.name) })) };
}));

/** One task in a project the person picks. Returns its key, or why it could not be made. */
async function openTask(project: string, summary: string, lines: string[], as: 'user' | 'app' = 'user'): Promise<{ key: string } | { problem: string }> {
  const who = () => (as === 'app' ? api.asApp() : api.asUser());
  const key = project.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{0,30}$/.test(key)) return { problem: 'Pick a project.' };
  const cannot = { problem: `Could not open a work item in ${key}. Check that ${as === 'app' ? 'Loan Home' : 'you'} may create work items there.` };
  const found = await who().requestJira(route`/rest/api/3/project/${key}`);
  const types: any[] = found.ok ? ((await found.json())?.issueTypes ?? []) : [];
  const type = types.find((t) => !t.subtask && /^task$/i.test(t.name)) ?? types.find((t) => !t.subtask);
  if (!type) return cannot;
  const made = await who().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ fields: {
      project: { key }, issuetype: { id: type.id }, summary,
      description: { type: 'doc', version: 1, content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) },
    } }),
  });
  return made.ok ? { key: String((await made.json()).key) } : cannot;
}

/** A date that matters becomes a work item when a person asks, once for each date. */
resolver.define('openDueItem', ownerOnly<{ ref: string; kind: string; date: string; label: string; projectKey: string }>(async (req) => {
  const p = req.payload;
  const loan = await readLoan(String(p.ref));
  const config = ((await kvs.get('lh:config')) as GateConfig | undefined) ?? DEFAULT_CONFIG;
  const item = loan && dueItems(loan, new Date().toISOString().slice(0, 10), Math.max(config.leadDays, 3650)).find((d) => d.kind === p.kind && d.date === p.date);
  const say = async (notice: string) => ({ notice, ...(await state(req)) });
  if (!loan || !item) return say('That date is not on this loan any more.');
  const made = ((await kvs.get('lh:dueItems')) as Record<string, string> | undefined) ?? {};
  const at = `${loan.reference}|${item.kind}|${item.date}`;
  if (made[at]) return say(`This date has the work item ${made[at]} already.`);
  const r = await openTask(String(p.projectKey), `${item.label}: loan ${loan.reference}, ${item.date}`, [`${item.label} on ${item.date}.`, `Loan ${loan.reference}. Borrower: ${loan.borrower || 'not set'}.`]);
  if ('problem' in r) return say(r.problem);
  await kvs.set('lh:dueItems', { ...made, [at]: r.key });
  return state(req);
}));

interface Reminders { projectKey: string; problem?: string }

/** An admin names the project where dates open their own work items. An empty name switches it off. */
resolver.define('saveReminders', ownerOnly<{ projectKey: string }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin switches this on.', ...(await state(req)) };
  const projectKey = String(req.payload?.projectKey ?? '').trim().toUpperCase();
  if (projectKey && !/^[A-Z][A-Z0-9_]{0,30}$/.test(projectKey)) return { notice: 'Pick a project.', ...(await state(req)) };
  if (projectKey) await kvs.set('lh:remind', { projectKey } satisfies Reminders);
  else await kvs.delete('lh:remind');
  return state(req);
}));

/** Daily, when switched on: each date inside the days of notice becomes a work item, once. */
export async function openDueDates() {
  if (!(await meter.check()).ok) return;
  await counted(openDue);
}
async function openDue() {
  const remind = (await kvs.get('lh:remind')) as Reminders | undefined;
  if (!remind) return;
  const config = ((await kvs.get('lh:config')) as GateConfig | undefined) ?? DEFAULT_CONFIG;
  const day = new Date().toISOString().slice(0, 10);
  let left = 10;
  let problem: string | undefined;
  for (const loan of await readAll()) {
    for (const item of dueItems(loan, day, config.leadDays)) {
      const made = ((await kvs.get('lh:dueItems')) as Record<string, string> | undefined) ?? {};
      const at = `${loan.reference}|${item.kind}|${item.date}`;
      if (made[at] || left === 0 || problem) continue;
      left--;
      const r = await openTask(remind.projectKey, `${item.label}: loan ${loan.reference}, ${item.date}`, [`${item.label} on ${item.date}.`, `Loan ${loan.reference}. Borrower: ${loan.borrower || 'not set'}.`], 'app');
      if ('problem' in r) problem = r.problem;
      else await kvs.set('lh:dueItems', { ...made, [at]: r.key });
    }
  }
  await kvs.set('lh:remind', { projectKey: remind.projectKey, ...(problem ? { problem } : {}) });
}

/** Where a follow up stands, read as the person who asks. */
resolver.define('workItemStatus', asking<{ key: string }>({ status: null, comment: null }, async (req) => {
  const key = String(req.payload.key ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{0,30}-\d{1,9}$/.test(key)) return { status: null };
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=status,comment`);
  if (!res.ok) return { status: null, comment: null };
  const f: any = (await res.json())?.fields ?? {};
  const words = (n: any): string => (typeof n?.text === 'string' ? n.text : (n?.content ?? []).map(words).join(' '));
  const last = f.comment?.comments?.at(-1);
  return { status: String(f.status?.name ?? '') || null, comment: last ? words(last.body).replace(/\s+/g, ' ').trim().slice(0, 300) || null : null };
}));

/** The follow up work items of a loan that are not done, as the signed in person can read them. */
async function notDone(loan: Loan): Promise<string[]> {
  const out: string[] = [];
  for (const key of followUpKeys(loan).slice(0, 50)) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=status`);
    const status: any = res.ok ? (await res.json())?.fields?.status : undefined;
    if (!status) out.push(`${key} could not be read`);
    else if (status.statusCategory?.key !== 'done') out.push(`${key} is not done (${String(status.name)})`);
  }
  return out;
}

// the box on a work item: the marks that item was opened for, from every loan
resolver.define('forWorkItem', looking<{ key: string }>(async (req) => {
  const key = String(req.payload.key ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{0,30}-\d{1,9}$/.test(key)) return { marks: [] };
  return { marks: (await readAll()).flatMap((l) => marksOfWorkItem(l, key)) };
}));

resolver.define('openWork', asking<{ ref: string }>({ waiting: [] }, async (req) => {
  const loan = await readLoan(String(req.payload.ref ?? ''));
  return { waiting: loan ? await notDone(loan) : [] };
}));

/** A decision that asks for follow up becomes a work item in a project the person picks. */
resolver.define('openFollowUp', ownerOnly<{ ref: string; number: string; markId: string; projectKey: string }>(async (req) => {
  const { ref, number, markId } = req.payload;
  const key = String(req.payload.projectKey ?? '').trim().toUpperCase();
  const loan = await readLoan(ref);
  const object = loan?.objects.find((o) => o.number === number);
  const fresh = object?.returnCheck?.newMarks.find((m) => m.id === markId);
  const entry = object?.returnCheck?.entries[markId];
  const decision = fresh?.decision ?? entry?.decision;
  const say = async (notice: string) => ({ notice, ...(await state(req)) });
  if (loan?.status === 'closed') return say(CLOSED);
  if (!loan || !object || !decision || decision === 'missed-at-departure') return say('Decide what happened to this mark first.');
  if (fresh?.workItem || entry?.workItem) return say(`This mark has the work item ${fresh?.workItem ?? entry?.workItem} already.`);
  const w = followUpItem(loan, number, markId, decision);
  const opened = await openTask(key, w.summary, w.lines);
  if ('problem' in opened) return say(opened.problem);
  const workItem = opened.key;
  await writeLoan({ ...loan, objects: loan.objects.map((o) => (o !== object ? o : { ...o, returnCheck: {
    ...o.returnCheck!,
    newMarks: o.returnCheck!.newMarks.map((m) => (m.id === markId ? { ...m, workItem } : m)),
    entries: entry ? { ...o.returnCheck!.entries, [markId]: { ...entry, workItem } } : o.returnCheck!.entries,
  } })) });
  return state(req);
}));

/** A large photo comes in parts, because one call from the screen may only be so long. */
resolver.define('savePicturePart', ownerOnly<{ id: string; index: number; data: string }>(async ({ payload }) => {
  const i = Math.trunc(Number(payload.index));
  if (!isPhotoId(payload.id) || !(i >= 0 && i < 4) || typeof payload.data !== 'string' || payload.data.length > PHOTO_PIECE) return { notice: 'The picture could not be sent.' };
  await kvs.set(`lh:up:${payload.id}:${i}`, payload.data);
  return { ok: true };
}));

resolver.define('savePicture', ownerOnly<{ view?: string; ref?: string; number: string; role: 'departure' | 'return'; id: string; data?: string; parts?: number; width: number; height: number; rights: boolean }>(async (req) => {
  const p = req.payload;
  let data = String(p.data ?? '');
  const parts = Math.min(4, Math.max(0, Math.trunc(Number(p.parts ?? 0))));
  if (parts && isPhotoId(p.id)) {
    const keys = Array.from({ length: parts }, (_, i) => `lh:up:${p.id}:${i}`);
    data = (await Promise.all(keys.map((k) => kvs.get(k)))).join('');
    for (const k of keys) await kvs.delete(k);
  }
  const loan = await openLoan(p.ref);
  if (loan?.status === 'closed') return { notice: CLOSED, ...(await state(req)) };
  const photo = { id: p.id, data, width: p.width, height: p.height, rights: p.rights };
  const wrong = checkPhoto(photo);
  const set = loan && !wrong ? setPhoto(loan, p.number, p.role, photo, p.view || 'Front') : null;
  if (!set || !set.ok) return { notice: `${wrong ?? (set && !set.ok ? set.problem : 'There is no loan')}.`, ...(await state(req)) };
  await writePicture(p.id, data);
  await writeLoan(set.loan);
  if (set.replaced) await dropPicture(set.replaced);
  return state(req);
}));

resolver.define('getPicture', looking<{ id: string }>(async ({ payload }) => ({
  data: isPhotoId(payload.id) ? await readPicture(payload.id) : null,
})));

/** A closed loan is opened again only by a Jira admin, with a reason that stays on the record. */
resolver.define('reopenLoan', ownerOnly<{ ref: string; reason: string }>(async (req) => {
  const say = async (notice: string) => ({ notice, ...(await state(req)) });
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return say('Only a Jira admin opens a closed loan again.');
  const loan = await openLoan(req.payload?.ref);
  const reason = String(req.payload?.reason ?? '').trim().slice(0, 400);
  if (!loan || loan.status !== 'closed') return say('That loan is not closed.');
  if (!reason) return say('Write the reason for opening it again.');
  const on = new Date().toISOString().slice(0, 10);
  const by = (await displayName()) ?? 'Admin';
  await writeLoan({ ...loan, status: 'returned', statusDate: on, packetWritten: false, reopened: [...(loan.reopened ?? []), { by, byId: accountOf(req), reason, on }] });
  return state({ ...req, payload: { ref: loan.reference } });
}));

/** Which gates are checked is for a Jira admin: switching one off lets a loan pass it. */
resolver.define('saveConfig', ownerOnly<{ config: GateConfig }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin changes the gates.', ...(await state(req)) };
  await kvs.set('lh:config', req.payload.config);
  return { ok: true };
}));

resolver.define('saveMeta', ownerOnly<{ meta: Meta }>(async ({ payload }) => {
  await kvs.set('lh:meta', payload.meta);
  return { ok: true };
}));

/** Removes only the loan the sample made. A loan made by a person's own use stays. */
resolver.define('removeSample', ownerOnly(async (req) => {
  const sample = await kvs.get(SAMPLE_PROPERTY);
  // a sample loaded by an early build left no note of its number; it is the one the app has always used
  const ref = ((await kvs.get('lh:sampleRef')) as string | undefined) ?? SAMPLE_REF;
  if (!sample) return { message: (await kvsPresentation()) ? 'There is no loan to clear.' : 'There is no sample to remove.', ...(await state(req)) };
  const loan = await readLoan(ref);
  let message = (await kvsPresentation()) ? 'That loan was already gone. Your own loan was not touched.' : 'The sample loan was already gone. Your own loan was not touched.';
  if (loan && isSampleLoan(loan, ref)) {
    message = `Removed 1 loan and ${loan.objects.length} objects. Nothing else was touched.`;
    await removeLoan(loan.reference);
  }
  await kvs.delete(SAMPLE_PROPERTY);
  await kvs.delete('lh:sampleRef');
  if ((await readIndex()).length === 0) {
    const made = (await kvs.get('lh:sampleSite')) as { museum: string; config: GateConfig } | undefined;
    const meta = (await kvs.get('lh:meta')) as Meta | undefined;
    // the site goes back to its first screen only when the sample set it up and nobody changed that
    if (made && meta?.museum === made.museum && JSON.stringify(await kvs.get('lh:config')) === JSON.stringify(made.config)) {
      for (const k of ['lh:index', 'lh:config', 'lh:meta']) await kvs.delete(k);
    }
  }
  await kvs.delete('lh:sampleSite');
  return { message, ...(await state(req)) };
}));

resolver.define('saveSettings', ownerOnly<{ settings: Settings }>(async (req) => {
  await kvs.set('lh:settings', req.payload.settings);
  return { ok: true };
}));

resolver.define('acceptProposal', ownerOnly<{ id: string }>(async (req) => {
  const list = await store.proposals();
  const p = list.find((x) => x.id === req.payload.id);
  const loan = await openLoan(p?.loan);
  if (loan?.status === 'closed') return { notice: CLOSED, ...(await state(req)) };
  if (p && loan) { await writeLoan(acceptLoanProposal(loan, p)); await store.saveProposals(list.filter((x) => x.id !== p.id)); }
  return state({ ...req, payload: { ref: loan?.reference } });
}));

resolver.define('rejectProposal', ownerOnly<{ id: string }>(async (req) => {
  await store.saveProposals((await store.proposals()).filter((x) => x.id !== req.payload.id));
  return state(req);
}));

resolver.define('clearSummary', ownerOnly<{ ref: string }>(async (req) => {
  if ((await openLoan(req.payload.ref))?.status === 'closed') return { notice: CLOSED, ...(await state(req)) };
  await kvs.delete(summaryKey(String(req.payload.ref ?? '')));
  return state(req);
}));

/** Runs as the person who looks. The papers linked to the loan's page, and their teams. */
resolver.define('readLinked', asking({ pages: [], teams: [], from: 'none', couldNotRead: FULL }, async (req: any) => {
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get('lh:settings')) as Partial<Settings> | undefined) ?? {}) };
  // each loan has its own page; the one number of an older install still serves
  const own = (await openLoan(req?.payload?.ref))?.pageId;
  return readLinked(own || settings.loanPageId || undefined, req?.context?.cloudId, accountOf(req));
}));

/** What other loans of this site recorded about an object. Looking is never refused. */
resolver.define('objectHistory', looking<any>(async (req) => {
  const loans = (await Promise.all((await readIndex()).map((ref) => readLoan(ref)))).filter((l): l is Loan => !!l);
  return { loans: onOtherLoans(loans, String(req?.payload?.ref ?? ''), String(req?.payload?.number ?? '')) };
}));

export const handler = resolver.getDefinitions();

// ---- Rovo actions (the agent) and tools (outside clients). Each returns text. A write is checked by code. ----
// Every write is for the owner of the app. The server checks the caller by account id.
const callerOwns = async (c: any) => canWrite((await callerOf(String(c?.principal?.accountId ?? ''))).role);
const REFUSE_WRITE = `Not saved. ${NOT_OWNER}`;
/** A chat or outside call counts against the same monthly use as a screen call. */
const metered = (fn: (p: any, c: any) => Promise<string>) => async (p: any, c: any): Promise<string> => {
  if (!(await meter.check()).ok) return FULL;
  return counted(() => fn(p, c));
};
export const saveSummaryAction = metered(async (p: any, c: any) => ((await callerOwns(c)) ? saveSummary(store, p) : REFUSE_WRITE));
export const proposeLoanFieldsAction = metered(async (p: any, c: any) => ((await callerOwns(c)) ? proposeLoanFields(store, p, who(c), today()) : REFUSE_WRITE));
/** A read through the agent or an outside tool shows the caller what the screens would show them. */
const storeFor = async (c: any): Promise<LhStore> => {
  const owner = await callerOwns(c);
  return { ...store, loan: async () => { const l = await store.loan(); return l ? loanForViewer(l, owner) : null; }, all: async () => (await readAll()).map((l) => loanForViewer(l, owner)) };
};
export const draftBorrowerLetterAction = metered(async (p: any, c: any) => draftBorrowerLetter(await storeFor(c), p));
export const getOpenItemsAction = metered(async (p: any, c: any) => getOpenItems(await storeFor(c), p, today()));
export const loanStatusAction = metered(async (p: any, c: any) => loanStatus(await storeFor(c), p));
export const marksForObjectAction = metered(async (p: any, c: any) => marksForObject(await storeFor(c), p));
export const returnPacketAction = metered(async (p: any, c: any) => returnPacketTool(await storeFor(c), p));

/** The accounts Atlassian says are closed, asked 90 at a time. */
async function closedAmong(ids: string[], updatedAt: string): Promise<string[]> {
  const closed: string[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const res: any = await privacy.reportPersonalData(ids.slice(i, i + 90).map((accountId) => ({ accountId, updatedAt })));
    const list: any[] = Array.isArray(res) ? res : (res?.accounts ?? []);
    closed.push(...list.filter((a) => a?.status === 'closed').map((a) => String(a.accountId)));
  }
  return closed;
}

/** Weekly: report the accounts the app holds something about, and erase the closed ones. */
export async function eraseClosedAccounts() {
  await counted(erase);
}
// counted against the monthly use, and never stopped by it: a closed account is always erased
async function erase() {
  const delegates = await delegatesOf();
  const loans = await readAll();
  const proposals = await store.proposals();
  const ids = [...new Set([...accountsStored({ delegates, loan: null, proposals }), ...loans.flatMap((loan) => accountsStored({ delegates: [], loan }))])];
  if (!ids.length) return;
  const closed = await closedAmong(ids, '2020-01-01T00:00:00Z');
  if (!closed.length) return;
  const next = forgetAccounts({ delegates, loan: null, proposals }, closed);
  await kvs.set('lh:delegates', next.delegates);
  for (const loan of loans) {
    const after = forgetAccounts({ delegates: [], loan }, closed).loan!;
    if (after !== loan) await writeLoan(after);
  }
  if (next.proposals?.length) await store.saveProposals(next.proposals);
}
