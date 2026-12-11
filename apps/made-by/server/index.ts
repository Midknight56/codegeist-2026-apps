import * as ResolverModule from '@forge/resolver';
import { kvs } from '@forge/kvs';
import {
  accountsStored, findAsset, findPerson, forgetProposals, joinBuilds, splitBuilds, toPieces, saveOver, readReport, emptyRecord, mergeWork, workFromIssues, acceptProposal, applyMyCredit, canActOnProposal, visibleProposals, assetOrigin, buildSample, erasePeople, getGate, logAssetOrigin, proposeOrigin,
  proposeRole, redactForViewer, releaseGate, removeSampleRecords, sampleLedger, saveStatement, submitBuild, whoIsMissing, gate, DEFAULT_SPAN, releaseItem, transitionAnswer, suggestOrigins,
  type ActionStore, type GameRecord, type MyCredit, type Proposal, type SampleLedger, type Statements,
} from '@cg/engine-made-by';
import { createMeter, gbSeconds, SAMPLE_PROPERTY } from '@cg/kit';
import api, { privacy, route } from '@forge/api';
import { readPeople } from './people';
import { holdsKey, intakeOff, intakeStatus, logCall, newIntakeKey, readBody, STRICT, type Answer } from './intake';
import { accountOf, callerOf, canManageDelegates, canWrite, delegatesOf, NOT_ALLOWED, saveDelegates } from './access';

// The record is stored in pieces, so no single value comes near the 240 KiB limit of one key.
const PARTS = ['assets', 'people', 'work', 'builds'] as const;
const MEMORY_MB = 256;

// The monthly use one site may have, in GB seconds (memory in GB x running seconds). A free site must never cost money.
// The sum: Forge gives each app 200,000 GB seconds free a month, all sites together, then $0.000025 each
// (developer.atlassian.com/platform/forge/forge-platform-pricing/, updated 17 Nov 2026).
// 200,000 / 500 = 400 sites can use their whole cap for $0. Each site past that costs at most 500 x $0.000025 = $0.0125 a month.
export const FAIR_USE_REACHED = 'This site reached its monthly fair use. You can still read the record. Changes start again next month.';
const meter = createMeter(
  {
    get: async (k) => (await kvs.get(k)) as number | undefined,
    set: async (k, v) => { await kvs.set(k, v); },
  },
  { gbSecondsPerMonth: 500 },
);

// A site holds many games. The first keeps the plain `rec:` keys, so a site from before this needs no moving.
const keyOf = (g: string, k: string) => (g ? `rec:${g}:${k}` : `rec:${k}`);
const noteKey = (base: string, g: string) => (g ? `${base}:${g}` : base);
type Meta = Omit<GameRecord, (typeof PARTS)[number]> & { pieces?: Partial<Record<(typeof PARTS)[number], number>> };

async function gameIds(): Promise<string[]> {
  const ids = (await kvs.get('mb:games')) as string[] | undefined;
  if (ids) return ids;
  return (await kvs.get('rec:meta')) ? [''] : [];
}
const metaOf = async (g: string) => (await kvs.get(keyOf(g, 'meta'))) as Meta | undefined;
async function games(): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  for (const id of await gameIds()) { const m = await metaOf(id); if (m) out.push({ id, name: m.game }); }
  return out;
}
/** The game a call is about: the one it names, else the first. Undefined when there is none. */
async function pick(req?: any): Promise<string | undefined> {
  const ids = await gameIds();
  const want = req?.payload?.gameId;
  return typeof want === 'string' && ids.includes(want) ? want : ids[0];
}

async function readRecord(g: string | undefined): Promise<GameRecord | null> {
  const meta = g === undefined ? undefined : await metaOf(g);
  if (g === undefined || !meta) return null;
  const { pieces, ...rest } = meta;
  const rec: Record<string, unknown> = { ...rest };
  for (const p of PARTS) {
    const list: unknown[] = [];
    for (let i = 0; i < (pieces?.[p] ?? 1); i++) list.push(...(((await kvs.get(keyOf(g, i ? `${p}:${i}` : p))) as unknown[] | undefined) ?? []));
    rec[p] = list;
  }
  rec.builds = joinBuilds(rec.builds as GameRecord['builds']);
  return rec as unknown as GameRecord;
}

/** Each list is cut into pieces, so no single value comes near the limit of one key. */
async function writeRecord(g: string, record: GameRecord): Promise<number> {
  const { assets, people, work, builds, ...meta } = record;
  const old = await metaOf(g);
  // every write raises the number, so a screen holding an older copy cannot save over it
  const rev = (old?.rev ?? 0) + 1;
  const lists = { assets: toPieces<unknown>(assets), people: toPieces<unknown>(people), work: toPieces<unknown>(work), builds: toPieces<unknown>(splitBuilds(builds)) };
  const pieces: Meta['pieces'] = {};
  for (const p of PARTS) {
    pieces[p] = lists[p].length;
    for (let i = 0; i < lists[p].length; i++) await kvs.set(keyOf(g, i ? `${p}:${i}` : p), lists[p][i]);
    for (let i = lists[p].length; i < (old?.pieces?.[p] ?? 1); i++) if (i) await kvs.delete(keyOf(g, `${p}:${i}`));
  }
  await kvs.set(keyOf(g, 'meta'), { ...meta, rev, pieces });
  await kvs.set('mb:savedAt', new Date().toISOString());
  return rev;
}

/** Suggestions and rewritten statements belong to the record they were made for. */
async function dropNotes(g: string) {
  for (const base of ['mb:proposals', 'mb:statements', 'mb:older', 'mb:refused', 'mb:released']) await kvs.delete(noteKey(base, g));
}

async function addGame(record: GameRecord): Promise<string> {
  const ids = await gameIds();
  let n = 1;
  while (ids.includes(`g${n}`)) n++;
  const g = ids.length ? `g${n}` : '';
  await dropNotes(g);
  await writeRecord(g, record);
  await kvs.set('mb:games', [...ids, g]);
  return g;
}

async function dropGame(g: string) {
  const meta = await metaOf(g);
  const rest = (await gameIds()).filter((x) => x !== g);
  for (const p of PARTS) for (let i = 0; i < (meta?.pieces?.[p] ?? 1); i++) await kvs.delete(keyOf(g, i ? `${p}:${i}` : p));
  await kvs.delete(keyOf(g, 'meta'));
  await dropNotes(g);
  if (rest.length) await kvs.set('mb:games', rest); else await kvs.delete('mb:games');
}

/** Which game holds the sample, if any. A sample loaded before there were many games is the first one. */
const sampleGame = async (): Promise<string> => ((await kvs.get('mb:sampleGame')) as string | undefined) ?? '';

export interface Settings { presentation: boolean; workSpaceKey: string }
const DEFAULT_SETTINGS: Settings = { presentation: false, workSpaceKey: '' };
/** Is Presentation view on? Used for the few lines the server writes itself. */
async function kvsPresentation(): Promise<boolean> {
  return !!((await kvs.get('mb:settings')) as { presentation?: boolean } | undefined)?.presentation;
}


class Stale extends Error {}

interface Refusal { kind: string; text: string; answer: string; at: string }
const readRefused = async (g: string): Promise<Refusal[]> => ((await kvs.get(noteKey('mb:refused', g))) as Refusal[] | undefined) ?? [];

interface Released { version: string; at: string; state: 'red' | 'amber' | 'green'; workItem?: string; problem?: string }
/** Off until a Jira admin asks: a release the gate had not cleared opens one work item in its project. */
const RELEASE_ITEM = 'mb:releaseItem';
const readReleased = async (g: string): Promise<Released[]> => ((await kvs.get(noteKey('mb:released', g))) as Released[] | undefined) ?? [];

/** The store the Rovo actions and the outside tools work on, for one game. */
const storeFor = (g: string | undefined): ActionStore => ({
  record: () => readRecord(g),
  // a tool writes only over the copy it read: if another write landed meanwhile, the call is run again
  saveRecord: async (r) => {
    if ((await metaOf(g!))?.rev !== r.rev) throw new Stale();
    await writeRecord(g!, r);
  },
  proposals: async () => ((await kvs.get(noteKey('mb:proposals', g ?? ''))) as Proposal[] | undefined) ?? [],
  saveProposals: async (p) => { await kvs.set(noteKey('mb:proposals', g ?? ''), p); },
  statements: async () => ((await kvs.get(noteKey('mb:statements', g ?? ''))) as Statements | undefined) ?? {},
  saveStatements: async (s) => { await kvs.set(noteKey('mb:statements', g ?? ''), s); },
  // the last few texts the check turned down, so a person sees what it stopped
  saveRefusal: async (kind, r) => { await kvs.set(noteKey('mb:refused', g ?? ''), [{ kind, text: r.text.slice(0, 600), answer: r.answer.slice(0, 600), at: new Date().toISOString() }, ...(await readRefused(g ?? ''))].slice(0, 5)); },
});
const today = () => new Date().toISOString().slice(0, 10);
const who = (ctx: any) => String(ctx?.principal?.accountId ?? 'agent');


const NOT_OWNER = NOT_ALLOWED;

async function state(req?: any, open?: string) {
  const id = accountOf(req);
  const used = await meter.check();
  // past the cap nothing is asked of Jira, so nobody's role is known: everyone reads as a viewer
  const caller = used.ok ? await callerOf(id) : { accountId: id, role: 'none' as const, name: '' };
  const owner = canWrite(caller.role);
  const g = open ?? (await pick(req));
  const raw = await readRecord(g);
  const record = raw ? redactForViewer(raw, id, owner) : null;
  const store = storeFor(g);
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get('mb:settings')) as Partial<Settings> | undefined) ?? {}) };
  const loaded = ((await kvs.get(SAMPLE_PROPERTY)) as { app: string; loadedAt: string } | undefined) ?? null;
  const sample = loaded && (await sampleGame()) === g ? loaded : null;
  const older = g === undefined ? undefined : ((await kvs.get(noteKey('mb:older', g))) as { key: string } | undefined);
  return {
    loaded: raw !== null, record, games: await games(), gameId: g ?? null, olderWork: owner ? older?.key ?? null : null,
    // proposals and rewritten statements are the owner's working notes
    proposals: visibleProposals(await store.proposals(), { owner, linkedPersonId: raw?.people.find((p) => id && p.accountId === id)?.id ?? null }),
    statements: await store.statements(),
    refused: owner && g !== undefined ? await readRefused(g) : [],
    released: g === undefined ? [] : await readReleased(g),
    releaseItem: !!(await kvs.get(RELEASE_ITEM)),
    intakeStrict: !!(await kvs.get(STRICT)),
    // the build address is a Jira admin's matter
    intake: canManageDelegates(caller.role) ? await intakeStatus() : null,
    settings, sample,
    projectKey: String(req?.context?.extension?.project?.key ?? ''),
    // this installation's own app id, for the address outside tools connect to
    appId: /extension\/([0-9a-f-]{36})\//.exec(String(req?.context?.localId ?? ''))?.[1] ?? '',
    viewer: { name: owner ? caller.name : '', owner, admin: canManageDelegates(caller.role), delegates: owner ? await delegatesOf() : [], linkedPersonId: raw?.people.find((p) => id && p.accountId === id)?.id ?? null },
    fairUse: { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth, ok: used.ok },
  };
}

type Handler<T> = (req: { payload: T; context?: any }) => Promise<unknown>;

/** At the monthly limit nothing more is done, and the record is still shown. */
function guarded<T>(fn: Handler<T>): Handler<T> {
  return async (req) => {
    if (!(await meter.check()).ok) return { ...(await state(req)), notice: FAIR_USE_REACHED };
    const t0 = Date.now();
    try { return await fn(req); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0)); }
  };
}

/** The server checks the account id of the caller on every call. A screen that hides a button is not a check. */
function ownerOnly<T>(fn: Handler<T>): Handler<T> {
  return guarded<T>(async (req) => {
    if (!canWrite((await callerOf(accountOf(req))).role)) return { notice: NOT_OWNER, ...(await state(req)) };
    return fn(req);
  });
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
  const t0 = Date.now();
  const s = await state(req);
  await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0));
  return s.fairUse.ok ? s : { ...s, notice: FAIR_USE_REACHED };
});

/** Loading or starting writes the record, so it is for a Jira admin or a person an admin named. */
function mayStart<T>(fn: Handler<T>): Handler<T> {
  return ownerOnly<T>(fn);
}

/** An admin names the people who may change the app besides the admins. Nobody else can. */
resolver.define('saveDelegates', guarded<{ add?: { accountId: string; name: string }; remove?: string }>(async (req) => {
  const caller = await callerOf(accountOf(req));
  const list = await saveDelegates(caller, req.payload ?? {});
  if (!list) return { notice: 'Only an admin can name the people who may change this app.', ...(await state(req)) };
  return state(req);
}));

resolver.define('loadSample', mayStart(async (req) => {
  // one sample at a time, beside the games a person made
  if (await kvs.get(SAMPLE_PROPERTY)) {
    const there = await sampleGame();
    if ((await gameIds()).includes(there)) return state(req, there);
  }
  const sample = buildSample().record;
  const g = await addGame(sample);
  await kvs.set('mb:sampleGame', g);
  await kvs.set('mb:sampleLedger', sampleLedger(sample));
  await kvs.set(SAMPLE_PROPERTY, { app: 'made-by', loadedAt: new Date().toISOString() });
  return state(req, g);
}));

resolver.define('startEmpty', mayStart<{ game?: string }>(async (req) => {
  const g = await addGame(emptyRecord(req.payload?.game?.trim() || 'My game'));
  return state(req, g);
}));

async function forgetSample() {
  for (const k of [SAMPLE_PROPERTY, 'mb:sampleLedger', 'mb:sampleGame']) await kvs.delete(k);
}

/** A whole game goes only at the word of a Jira admin. */
resolver.define('removeGame', ownerOnly<{ gameId: string }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin removes a game.', ...(await state(req)) };
  const g = await pick(req);
  if (g !== undefined && g === req.payload?.gameId) {
    if (g === (await sampleGame())) await forgetSample();
    await dropGame(g);
  }
  return state(req);
}));

resolver.define('saveSettings', ownerOnly<{ settings: Settings }>(async ({ payload }) => {
  await kvs.set('mb:settings', payload.settings);
  return { ok: true };
}));

/** The owner acts on any proposal. A person accepts or rejects only the role proposed for them. */
async function actOnProposal(req: any, accept: boolean) {
  const caller = await callerOf(accountOf(req));
  const g = (await pick(req)) ?? '';
  const store = storeFor(g);
  const rec = await readRecord(g);
  const list = await store.proposals();
  const p = list.find((x) => x.id === req.payload.id);
  const id = accountOf(req);
  const linked = rec?.people.find((x) => id && x.accountId === id)?.id ?? null;
  if (!p || !canActOnProposal(p, { owner: canWrite(caller.role), linkedPersonId: linked })) return { notice: NOT_OWNER, ...(await state(req)) };
  // read again at the moment of writing, so nothing saved since is lost
  if (accept && rec) await writeRecord(g, acceptProposal((await readRecord(g)) ?? rec, p));
  await store.saveProposals(list.filter((x) => x.id !== p.id));
  return state(req);
}
resolver.define('acceptProposal', guarded<{ id: string }>(async (req) => actOnProposal(req, true)));
resolver.define('rejectProposal', guarded<{ id: string }>(async (req) => actOnProposal(req, false)));


resolver.define('clearStatement', ownerOnly<{ kind: 'store' | 'itch' | 'award' }>(async (req) => {
  const store = storeFor(await pick(req));
  const s = await store.statements();
  delete s[req.payload.kind];
  await store.saveStatements(s);
  return state(req);
}));

resolver.define('readPeople', ownerOnly(async (req: any) => {
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get('mb:settings')) as Partial<Settings> | undefined) ?? {}) };
  // each game has its own space; the one key of an older install still serves
  const own = (await readRecord(await pick(req)))?.pagesSpace;
  return readPeople(own || settings.workSpaceKey || undefined, req?.context?.cloudId);
}));

/** The people of a project, from its own work items, read as the person who asks. 500 at a time, newest first. */
resolver.define('readWork', ownerOnly<{ projectKey: string; older?: boolean }>(async (req) => {
  const g = await pick(req);
  const rec = await readRecord(g);
  const stored = g === undefined ? undefined : ((await kvs.get(noteKey('mb:older', g))) as { key: string; token: string } | undefined);
  const older = !!req.payload.older && !!stored;
  const key = older ? stored!.key : String(req.payload.projectKey ?? '').trim().toUpperCase();
  if (g === undefined || !rec || !/^[A-Z][A-Z0-9_]{0,30}$/.test(key)) return { notice: 'Give a project key, for example ABC.', ...(await state(req)) };
  const jql = `project = "${key}" ORDER BY updated DESC`;
  const issues: any[] = [];
  let token = older ? stored!.token : '';
  for (let page = 0; page < 5; page++) {
    const res = await api.asUser().requestJira(token
      ? route`/rest/api/3/search/jql?jql=${jql}&fields=assignee,resolutiondate,comment,worklog,components&expand=changelog&maxResults=100&nextPageToken=${token}`
      : route`/rest/api/3/search/jql?jql=${jql}&fields=assignee,resolutiondate,comment,worklog,components&expand=changelog&maxResults=100`);
    if (!res.ok) return { notice: `Could not read: work items of ${key}. Check the project key and that you may open the project.`, ...(await state(req)) };
    const body: any = await res.json();
    issues.push(...(body.issues ?? []));
    token = String(body.nextPageToken ?? '');
    if (!token) break;
  }
  const found = workFromIssues(issues);
  // read again after the long read of work items, so nothing saved meanwhile is undone
  const r = mergeWork((await readRecord(g)) ?? rec, found);
  await writeRecord(g, r.record);
  if (token) await kvs.set(noteKey('mb:older', g), { key, token }); else await kvs.delete(noteKey('mb:older', g));
  return { message: readReport(issues, found, r.added, token ? (older ? 'older' : true) : false), ...(await state(req)) };
}));

/** The releases of a project, read as the person who asks, so a build can take its name from one. */
resolver.define('readReleases', ownerOnly<{ projectKey: string }>(async (req) => {
  const key = String(req.payload?.projectKey ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{0,30}$/.test(key)) return { releases: [], notice: 'Give a project key, for example ABC.' };
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${key}/versions`);
  if (!res.ok) return { releases: [], notice: `Could not read: releases of ${key}. Check the project key and that you may open the project.` };
  const all: any[] = (await res.json()) ?? [];
  const releases = all.filter((v) => !v.archived).map((v) => ({ name: String(v.name), released: !!v.released, date: String(v.releaseDate ?? '') }));
  // the next release first, then the latest of the ones already out
  releases.sort((a, b) => Number(a.released) - Number(b.released) || (a.released ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  return { releases: releases.slice(0, 20) };
}));

resolver.define('saveRecord', ownerOnly<{ gameId?: string; record: GameRecord; base?: number }>(async (req) => {
  const g = await pick(req);
  const stored = g === undefined ? null : (await metaOf(g)) ?? null;
  if (g === undefined || !saveOver(stored, req.payload.record, req.payload.base).ok) {
    return { conflict: true, ...(await state(req)), notice: 'The record changed while you were working. It is shown as it is now. Make your change again.' };
  }
  return { ok: true, rev: await writeRecord(g, req.payload.record) };
}));

/** An admin or a named person picks someone by name. The search runs as them, and apps are left out. */
resolver.define('findPeople', guarded<{ query?: string }>(async (req) => {
  const query = String(req.payload?.query ?? '').trim();
  if (query.length < 2 || !canWrite((await callerOf(accountOf(req))).role)) return { people: [] };
  const res = await api.asUser().requestJira(route`/rest/api/3/user/search?query=${query}&maxResults=8`);
  if (!res.ok) return { people: [], notice: 'Could not read: people of this site. Check that you may browse users.' };
  const found: any[] = (await res.json()) ?? [];
  return { people: found.filter((u) => u.accountType === 'atlassian').map((u) => ({ accountId: String(u.accountId), name: String(u.displayName) })) };
}));

/** A person changes only their own credit: the entry linked to the account that calls. */
resolver.define('saveMyCredit', guarded<MyCredit>(async (req) => {
  const g = await pick(req);
  if (g === undefined) return { notice: 'There is no record yet.', ...(await state(req)) };
  // written only over the copy that was read: another save in between means reading again
  for (let attempt = 0; ; attempt++) {
    const rec = await readRecord(g);
    if (!rec) return { notice: 'There is no record yet.', ...(await state(req)) };
    const r = applyMyCredit(rec, accountOf(req), req.payload, today());
    if (!r.ok) return { notice: r.reason, ...(await state(req)) };
    try { await storeFor(g).saveRecord(r.record); } catch (e) { if (!(e instanceof Stale) || attempt >= 3) throw e; continue; }
    // a role the person does not hold yet waits for the owner
    if (r.ask) {
      const store = storeFor(g);
      const person = r.record.people.find((p) => p.accountId === accountOf(req))!;
      const list = (await store.proposals()).filter((p) => !(p.kind === 'role' && p.targetId === person.id));
      await store.saveProposals([...list, { id: `p-${person.id}-role`, kind: 'role', targetId: person.id, targetName: person.name, value: r.ask, askedBy: 'self', by: accountOf(req), at: today() }]);
    }
    break;
  }
  return state(req);
}));

/** Removes only what the sample made. Records made by a person's own use stay. */
resolver.define('removeSample', ownerOnly(async (req) => {
  const g = await sampleGame();
  const record = (await gameIds()).includes(g) ? await readRecord(g) : null;
  const sample = await kvs.get(SAMPLE_PROPERTY);
  const ledger = (await kvs.get('mb:sampleLedger')) as SampleLedger | undefined;
  if (!record || !sample || !ledger) return { message: (await kvsPresentation()) ? 'There is nothing to clear.' : 'There is no sample to remove.', ...(await state(req)) };
  const present = await kvsPresentation();
  const r = removeSampleRecords(record, ledger);
  const message = `Removed ${r.removed.assets} assets and the ${present ? '' : 'sample '}cast of ${r.removed.people} people. Nothing else was touched.`;
  if (r.empty) await dropGame(g); else await writeRecord(g, r.record);
  await forgetSample();
  return { message, ...(await state(req)) };
}));

/** Turn the build address on, replace its key, or turn it off. A Jira admin only. */
resolver.define('intake', guarded<{ op?: 'new' | 'off' }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin can do that.', ...(await state(req)) };
  if (req.payload?.op === 'off') { await intakeOff(); return state(req); }
  if (req.payload?.op !== 'new') return state(req);
  const intakeKey = await newIntakeKey();
  return { ...(await state(req)), intakeKey };
}));

/** An admin chooses whether the build step fails on CHECK as well as on STOP. */
resolver.define('saveIntakeStrict', guarded<{ on?: boolean }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin can do that.', ...(await state(req)) };
  if (req.payload?.on) await kvs.set(STRICT, true); else await kvs.delete(STRICT);
  return state(req);
}));

resolver.define('saveReleaseItem', guarded<{ on?: boolean }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin can do that.', ...(await state(req)) };
  if (req.payload?.on) await kvs.set(RELEASE_ITEM, true); else await kvs.delete(RELEASE_ITEM);
  return state(req);
}));

/** A notice about a release is the owner's to clear, for instance when the work item it names was deleted. */
resolver.define('dismissRelease', ownerOnly<{ version: string }>(async (req) => {
  const g = await pick(req);
  if (g !== undefined) {
    const had = await readReleased(g);
    const left = had.filter((r) => r.version !== String(req.payload?.version ?? ''));
    if (left.length !== had.length) await kvs.set(noteKey('mb:released', g), left);
  }
  return state(req);
}));

export const handler = resolver.getDefinitions();

// ---- Rovo actions (the agent) and tools (outside clients). Each returns text. A write is checked by code. ----
// Every write, and the list of people who are missing, is for the owner of the app. The server checks the caller.
const callerOwns = async (c: any) => canWrite((await callerOf(String(c?.principal?.accountId ?? ''))).role);
const REFUSE_WRITE = `Not saved. ${NOT_OWNER}`;
/** A chat or outside call counts against the same monthly use as a screen call. */
const metered = <R>(fn: (p: any, c: any) => Promise<R>) => async (p: any, c: any): Promise<R | string> => {
  if (!(await meter.check()).ok) return FAIR_USE_REACHED;
  const t0 = Date.now();
  try { return await fn(p, c); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0)); }
};
/** Which game a chat or tool call is about. With several games it must be named, or found by what the call names. */
async function gameFor(p: any): Promise<{ g: string | undefined } | { refuse: string }> {
  const all = await games();
  const named = String(p?.game ?? '').trim().toLowerCase();
  const list = all.map((x) => x.name).join(', ');
  if (named) {
    const hit = all.find((x) => x.name.toLowerCase() === named);
    return hit ? { g: hit.id } : { refuse: `No game named "${p.game}". Games: ${list || 'none'}.` };
  }
  if (all.length < 2) return { g: all[0]?.id };
  const asset = String(p?.asset ?? '').trim();
  const person = String(p?.person ?? '').trim();
  const holds: string[] = [];
  for (const x of all) {
    const rec = await readRecord(x.id);
    if (rec && ((asset && findAsset(rec, asset)) || (person && findPerson(rec, person)))) holds.push(x.id);
  }
  return holds.length === 1 ? { g: holds[0] } : { refuse: `This site holds ${all.length} games. Name one: ${list}.` };
}
const about = (fn: (store: ActionStore, p: any, c: any) => Promise<string>, writes = false) => metered(async (p: any, c: any) => {
  const at = await gameFor(p);
  if ('refuse' in at) return writes ? `Not saved. ${at.refuse}` : at.refuse;
  for (let attempt = 0; ; attempt++) {
    try { return await fn(storeFor(at.g), p, c); } catch (e) {
      if (!(e instanceof Stale) || attempt >= 3) throw e;
    }
  }
});
export const proposeOriginAction = about(async (store, p, c) => ((await callerOwns(c)) ? proposeOrigin(store, p, who(c), today()) : REFUSE_WRITE), true);
export const saveStatementAction = about(async (store, p, c) => ((await callerOwns(c)) ? saveStatement(store, p) : REFUSE_WRITE), true);
export const proposeRoleAction = about(async (store, p, c) => ((await callerOwns(c)) ? proposeRole(store, p, who(c), today()) : REFUSE_WRITE), true);
export const getGateAction = about(async (store, p) => getGate(store, p, today()));
export const logAssetOriginAction = about(async (store, p, c) => ((await callerOwns(c)) ? logAssetOrigin(store, p, today()) : REFUSE_WRITE), true);
export const assetOriginAction = about(async (store, p) => assetOrigin(store, p));
export const submitBuildAction = about(async (store, p, c) => {
  if (!(await callerOwns(c))) return REFUSE_WRITE;
  const r = await submitBuild(store, p, today());
  return r.ok ? JSON.stringify(r) : `Not saved. ${r.reason}.`;
}, true);
export const releaseGateAction = about(async (store, p) => releaseGate(store, p, today()));
export const suggestOriginsAction = about(async (store, p) => suggestOrigins(store, p));
export const whoIsMissingAction = about(async (store, p, c) => ((await callerOwns(c)) ? whoIsMissing(store, p) : `${NOT_OWNER} Only the owner sees who is missing.`));

// ---- the build address: a build system sends a file list and gets one of the fixed replies of the manifest ----
export async function buildIntake(req: { method?: string; headers?: Record<string, string[]>; body?: string }): Promise<{ outputKey: Answer }> {
  // nothing is read or counted for a call that does not carry the key
  if (!(await holdsKey(req.headers))) return { outputKey: 'refused' };
  const input = req.method === 'POST' ? readBody(req.body) : null;
  if (!input) return { outputKey: 'bad' };
  if (!(await meter.check()).ok) return { outputKey: 'busy' };
  const t0 = Date.now();
  try {
    const at = await gameFor({ game: input.game });
    if ('refuse' in at) return { outputKey: 'bad' };
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await submitBuild(storeFor(at.g), input, today());
        // CHECK answers 200 and a pipeline reads it as a pass, unless an admin chose to fail the build on CHECK as well
        const outputKey: Answer = !r.ok ? 'bad' : r.state === 'red' ? 'stop' : r.state === 'amber' ? ((await kvs.get(STRICT)) ? 'checkfail' : 'amber') : 'clear';
        await logCall({ at: new Date().toISOString(), build: input.build.slice(0, 60), answer: outputKey, files: r.ok ? r.files : 0 });
        return { outputKey };
      } catch (e) {
        if (!(e instanceof Stale) || attempt >= 3) throw e;
      }
    }
  } finally {
    await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0));
  }
}

// ---- a release went out in Jira ----
// Forge has no hook that can stop a release. It tells the app afterwards, and each game with a build of the same name
// writes down what its gate said at that moment. Nothing else of the notice is read or kept.
export async function versionReleased(event: { version?: { name?: unknown; projectId?: unknown } }): Promise<void> {
  const name = String(event?.version?.name ?? '').trim();
  if (!name || !(await meter.check()).ok) return;
  const t0 = Date.now();
  try {
    const found: { id: string; note: Released; others: Released[]; game: string; summary: string }[] = [];
    for (const x of await games()) {
      const rec = await readRecord(x.id);
      const build = rec?.builds.find((b) => b.name.toLowerCase() === name.toLowerCase());
      if (!rec || !build) continue;
      const g = gate(rec, build, today(), rec.span ?? DEFAULT_SPAN);
      const had = await readReleased(x.id);
      const before = had.find((r) => r.version === build.name);
      const note: Released = { version: build.name, at: new Date().toISOString(), state: g.state, ...(before?.workItem ? { workItem: before.workItem } : {}) };
      found.push({ id: x.id, note, others: had.filter((r) => r.version !== build.name), game: x.name, summary: g.summary });
    }
    await openReleaseItem(String(event?.version?.projectId ?? ''), name, found);
    for (const f of found) await kvs.set(noteKey('mb:released', f.id), [f.note, ...f.others].slice(0, 5));
  } finally {
    await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0));
  }
}

// ---- a Jira workflow validator: a work item whose fix version is a build with STOP may not move on ----
// Added by a Jira admin to a transition of a company-managed workflow. Only STOP stops. A call that cannot be read, or
// a site over its fair use, lets the transition through: Made By never blocks a team for its own fault.
export async function gateValidator(payload: { issue?: { key?: unknown }; modifiedFields?: { fixVersions?: { name?: unknown }[] | null } }): Promise<{ result: boolean; errorMessage?: string }> {
  const t0 = Date.now();
  try {
    const key = String(payload?.issue?.key ?? '');
    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(key)) return { result: true };
    if (!(await meter.check()).ok) {
      console.log('MADEBY gate validator: monthly fair use reached, change allowed');
      return { result: true };
    }
    let names: string[];
    if (payload.modifiedFields && 'fixVersions' in payload.modifiedFields) {
      names = (payload.modifiedFields.fixVersions ?? []).map((v) => String(v?.name ?? ''));
    } else {
      const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}?fields=fixVersions`);
      if (!res.ok) return { result: true };
      names = (((await res.json())?.fields?.fixVersions ?? []) as { name?: unknown }[]).map((v) => String(v?.name ?? ''));
    }
    const wanted = new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean));
    if (!wanted.size) return { result: true };
    const found: { game: string; build: string; state: 'red' | 'amber' | 'green'; summary: string }[] = [];
    for (const x of await games()) {
      const rec = await readRecord(x.id);
      if (!rec) continue;
      for (const b of rec.builds.filter((y) => wanted.has(y.name.toLowerCase()))) {
        const g = gate(rec, b, today(), rec.span ?? DEFAULT_SPAN);
        found.push({ game: x.name, build: b.name, state: g.state, summary: g.summary });
      }
    }
    return transitionAnswer(found);
  } catch {
    return { result: true };
  } finally {
    await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0));
  }
}

/** One work item for one release, however many games share its name, and never a second one for it. */
async function openReleaseItem(project: string, name: string, found: { note: Released; game: string; summary: string }[]): Promise<void> {
  const open = found.filter((f) => f.note.state !== 'green' && !f.note.workItem);
  if (!open.length || !/^\d{1,18}$/.test(project) || !(await kvs.get(RELEASE_ITEM))) return;
  const words = releaseItem(name, today(), open.map((f) => ({ game: f.game, state: f.note.state, summary: f.summary })));
  const tell = (patch: Partial<Released>) => { for (const f of open) Object.assign(f.note, patch); };
  const problem = 'No work item: Made By may not create one in that project.';
  const types = await api.asApp().requestJira(route`/rest/api/3/project/${project}`);
  const list: any[] = types.ok ? ((await types.json())?.issueTypes ?? []) : [];
  const type = list.find((t) => !t.subtask && /^task$/i.test(t.name)) ?? list.find((t) => !t.subtask);
  if (!type) { tell({ problem }); return; }
  const made = await api.asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ fields: {
      project: { id: project }, issuetype: { id: type.id }, summary: words.summary,
      description: { type: 'doc', version: 1, content: words.lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) },
    } }),
  });
  if (made.ok) tell({ workItem: String((await made.json()).key) });
  else tell({ problem });
}

// ---- erase the personal data of a closed account (weekly) ----
// Each account the record holds is reported. Atlassian answers which accounts were closed. Their entries are erased.
export async function eraseClosedAccounts() {
  const t0 = Date.now();
  try { await erase(); } finally { await meter.charge(gbSeconds(MEMORY_MB, Date.now() - t0)); }
}
async function erase() {
  const delegates = await delegatesOf();
  // waiting suggestions are checked even where there is no record to go with them
  const held = await gameIds();
  const all: { g: string; rec: GameRecord | null; proposals: Proposal[] }[] = [];
  for (const g of held.length ? held : ['']) all.push({ g, rec: await readRecord(g), proposals: await storeFor(g).proposals() });
  const ids = [...new Set([...accountsStored(null, delegates, []), ...all.flatMap((x) => accountsStored(x.rec, [], x.proposals))])];
  if (!ids.length) return;
  const savedAt = ((await kvs.get('mb:savedAt')) as string | undefined) ?? '2020-01-01T00:00:00Z';
  const closed: string[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const res: any = await privacy.reportPersonalData(ids.slice(i, i + 90).map((accountId) => ({ accountId, updatedAt: savedAt })));
    const list: any[] = Array.isArray(res) ? res : (res?.accounts ?? []);
    closed.push(...list.filter((a) => a?.status === 'closed').map((a) => String(a.accountId)));
  }
  if (!closed.length) return;
  if (delegates.some((d) => closed.includes(d.accountId))) await kvs.set('mb:delegates', delegates.filter((d) => !closed.includes(d.accountId)));
  for (const { g, rec, proposals } of all) {
    if (proposals.length) await storeFor(g).saveProposals(forgetProposals(proposals, closed, rec));
    if (rec) await writeRecord(g, erasePeople(rec, closed));
  }
}
