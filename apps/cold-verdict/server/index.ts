/// <reference types="node" />
import * as ResolverModule from '@forge/resolver';
import { kvs } from '@forge/kvs';
import api, { privacy, route } from '@forge/api';
import {
  accountsStored, forgetAccounts,
  acceptProfileProposal, buildSample, excursionsOf, getLotLedger, judgeRecord, productProfile, proposeColumns, proposeProfile, saveNote,
  decideHoldAs, holdWorkItem, judgeData, removeSampleData, sampleLedger,
  listHolds, listLots, simulate, PACKED_MAX, packText, peekFile, profileFor, snapshotOf, unpackText, type Snapshot,
  mayDecide, recordText, retagTickets, type AllowanceVersion,
  checkProfileProposal, digestOf, type Digest,
  looksLikeLogger, lotReport,
  type CvData, type CvProposal, type CvStore, type Layout, type Profile, type SampleLedger,
} from '@cg/engine-cold-verdict';
import { readQualityTeam } from './team';
import { accountOf, callerOf, canManageDelegates, canWrite, delegatesOf, NOT_ALLOWED, saveDelegates } from './access';
import { createMeter, gbSeconds, SAMPLE_PROPERTY, sha256Hex } from '@cg/kit';

const MEMORY_MB = 256;
const PIECE = 180_000;

/** A list that grows is kept as several values: the first under its own name, the rest numbered beside it. */
async function readList(key: string): Promise<any[] | undefined> {
  const first = (await kvs.get(key)) as unknown[] | undefined;
  const n = ((await kvs.get(`${key}:n`)) as number | undefined) ?? 1;
  if (!first || n < 2) return first;
  const rest = await Promise.all(Array.from({ length: n - 1 }, (_, i) => kvs.get(`${key}:${i + 1}`)));
  return [...first, ...rest.flatMap((x) => (x as unknown[] | undefined) ?? [])];
}
async function writeList(key: string, list: unknown[]) {
  const pieces: unknown[][] = [[]];
  let used = 2;
  for (const item of list) {
    const size = new TextEncoder().encode(JSON.stringify(item)).length + 1;
    if (used + size > PIECE && pieces[pieces.length - 1].length) { pieces.push([]); used = 2; }
    pieces[pieces.length - 1].push(item);
    used += size;
  }
  const had = ((await kvs.get(`${key}:n`)) as number | undefined) ?? 1;
  for (let i = 0; i < pieces.length; i++) await kvs.set(i ? `${key}:${i}` : key, pieces[i]);
  for (let i = pieces.length; i < had; i++) await kvs.delete(`${key}:${i}`);
  if (pieces.length > 1) await kvs.set(`${key}:n`, pieces.length); else await kvs.delete(`${key}:n`);
}

/** Bumped when the way a record is worked out changes, so every short form is made again. */
const DIGEST_VERSION = 3;

/**
 * The short form of each record: what the rules need, worked out once under its allowance and kept. A file is read only
 * when it is new, or when the allowance or the columns changed since.
 */
async function digestsFor(tickets: { id: string; fingerprint: string; product?: string }[], profiles: Profile[], layouts: Record<string, Layout>): Promise<Record<string, Digest>> {
  // all short forms are kept together in a few values, so a long list of records is a few reads
  const had = new Map(((await readList('cv:digests')) as { id: string; key: string; digest: Digest }[] | undefined ?? []).map((x) => [x.id, x]));
  const keep: { id: string; key: string; digest: Digest }[] = [];
  const out: Record<string, Digest> = {};
  let changed = false;
  const base: CvData = { profile: profiles[0] ?? null, profiles, layouts, tickets: [], files: {}, quality: [] };
  for (let i = 0; i < tickets.length; i += 10) {
    await Promise.all(tickets.slice(i, i + 10).map(async (t) => {
      const limits = profileFor(base, t);
      const key = await sha256Hex(new TextEncoder().encode(JSON.stringify([DIGEST_VERSION, t.fingerprint, limits && [limits.kind, limits.labelRange, limits.bands, limits.discard ?? null], layouts])));
      const old = had.get(t.id);
      if (old?.key === key) { out[t.id] = old.digest; keep.push(old); return; }
      const kept = (await kvs.get(`cv:file:${t.id}`)) as string | undefined;
      if (!kept) return;
      const digest = digestOf({ ...base, files: { [t.id]: await unpackText(kept) } }, t);
      out[t.id] = digest;
      changed = true;
      if (JSON.stringify(digest).length < PIECE) keep.push({ id: t.id, key, digest });
    }));
  }
  if (changed || keep.length !== had.size) await writeList('cv:digests', keep);
  return out;
}
async function dropFile(id: string) {
  await kvs.delete(`cv:file:${id}`);
}
/** The longest attached file read from a work item. */
const ATTACHMENT_MAX = 1_500_000;

export interface TicketMeta { id: string; summary: string; lot: string; fileName: string; fingerprint: string; hasText: boolean; product?: string; /** the work item the file was read from */ issue?: string }
export interface HoldRecord { id: string; ticket: string; lot: string; status: 'waiting' | 'released' | 'rejected'; decidedBy?: string; decidedById?: string; reason?: string; decidedOn?: string; decidedAt?: string; workItem?: string; judged?: Snapshot }
export interface Meta { company: string; quality: string[]; lot: string }

/**
 * The monthly use of one site. Forge gives each app 200,000 GB seconds free a month and then asks $0.000025 for each
 * (developer.atlassian.com/platform/forge/forge-platform-pricing/, read 9 Dec 2026). So 400 sites at the full 500 cost $0
 * (400 x 500 = 200,000), and each full site after those costs about 500 x $0.000025 = $0.0125 a month. A refused call
 * still runs for a moment. There is no count over all sites.
 */
const meter = createMeter(
  {
    get: async (k) => (await kvs.get(k)) as number | undefined,
    set: async (k, v) => { await kvs.set(k, v); },
  },
  { gbSecondsPerMonth: 500 },
);

export interface Settings { presentation: boolean }
const DEFAULT_SETTINGS: Settings = { presentation: false };
/** Is Presentation view on? Used for the few lines the server writes itself. */
async function kvsPresentation(): Promise<boolean> {
  return !!((await kvs.get('cv:settings')) as { presentation?: boolean } | undefined)?.presentation;
}


const NOT_OWNER = NOT_ALLOWED;

/** One allowance for each product. A site from before this kept a single one. */
async function readProfiles(): Promise<Profile[]> {
  const list = (await kvs.get('cv:profiles')) as Profile[] | undefined;
  if (list) return list;
  const one = (await kvs.get('cv:profile')) as Profile | undefined;
  return one ? [one] : [];
}
async function writeProfiles(list: Profile[]) {
  await kvs.set('cv:profiles', list);
  await kvs.delete('cv:profile');
}
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const readHistory = async (): Promise<AllowanceVersion[]> => ((await readList('cv:history')) as AllowanceVersion[] | undefined) ?? [];
/** Every accepted version is kept as it was, so an old verdict can be traced to the limits of its day. */
async function keepVersion(p: Profile) {
  if (!p.acceptedBy) return;
  await writeList('cv:history', [...(await readHistory()), {
    product: p.product, version: p.version, source: p.source, labelRange: p.labelRange, bands: p.bands.map((b) => ({ name: b.name, hours: b.hours, notAllowed: !!b.notAllowed, ...(b.maxStretchHours !== undefined ? { maxStretchHours: b.maxStretchHours } : {}) })),
    acceptedBy: p.acceptedBy, ...(p.acceptedById ? { acceptedById: p.acceptedById } : {}), on: new Date().toISOString().slice(0, 10), at: new Date().toISOString(),
    ...(p.totalHours !== undefined ? { totalHours: p.totalHours } : {}),
    ...(p.handling ? { handling: p.handling } : {}),
  }]);
}
/** Adds or replaces the allowance of one product. `previous` is its name before a rename. */
async function putProfile(profile: Profile, previous?: string) {
  const list = await readProfiles();
  const at = list.findIndex((p) => sameName(p.product, previous ?? profile.product));
  const tickets = await readTickets();
  const next = retagTickets(tickets, list.map((p) => p.product), profile.product, previous);
  if (next.some((t, i) => t !== tickets[i])) await writeList('cv:tickets', next);
  await writeProfiles(at < 0 ? [...list, profile] : list.map((p, i) => (i === at ? profile : p)));
  await keepVersion(profile);
}
const readTickets = async (): Promise<TicketMeta[]> => ((await readList('cv:tickets')) as TicketMeta[] | undefined) ?? [];
const readHolds = async (): Promise<HoldRecord[]> => ((await readList('cv:holds')) as HoldRecord[] | undefined) ?? [];

async function readData(): Promise<CvData | null> {
  const meta = (await kvs.get('cv:meta')) as Meta | undefined;
  if (!meta) return null;
  const tickets = ((await readList('cv:tickets')) as TicketMeta[] | undefined) ?? [];
  const profiles = await readProfiles();
  const layouts = ((await kvs.get('cv:layouts')) as Record<string, Layout> | undefined) ?? {};
  return {
    profile: profiles[0] ?? null, profiles, holds: await readHolds(),
    tickets: tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.fingerprint, product: t.product })),
    files: {}, digests: await digestsFor(tickets, profiles, layouts), layouts, quality: (await delegatesOf()).map((o) => o.name),
  };
}

type Refused = Record<string, { text: string; answer: string; at: string }[]>;
const readRefused = async (): Promise<Refused> => ((await kvs.get('cv:refused')) as Refused | undefined) ?? {};
interface Arrival { issue: string; name: string; at: string }
const readArrivals = async (): Promise<Arrival[]> => ((await kvs.get('cv:arrivals')) as Arrival[] | undefined) ?? [];
const readWatch = async (): Promise<string[]> => ((await kvs.get('cv:watch')) as string[] | undefined) ?? [];

/** The store the Rovo actions and the outside tools work on. */
const store: CvStore = {
  data: readData,
  notesOf: async () => ((await kvs.get('cv:notes')) as Record<string, string> | undefined) ?? {},
  saveNote: async (id, text) => { await kvs.set('cv:notes', { ...(((await kvs.get('cv:notes')) as Record<string, string> | undefined) ?? {}), [id]: text }); },
  proposals: async () => ((await kvs.get('cv:proposals')) as CvProposal[] | undefined) ?? [],
  fileOf: async (id) => { const kept = (await kvs.get(`cv:file:${id}`)) as string | undefined; return kept ? unpackText(kept) : undefined; },
  // the last few turned down notes of each ticket, so a person sees what the check stopped
  saveRefusal: async (id, r) => { const all = await readRefused(); await kvs.set('cv:refused', { ...all, [id]: [{ text: r.text.slice(0, 600), answer: r.answer.slice(0, 600), at: new Date().toISOString() }, ...(all[id] ?? [])].slice(0, 3) }); },
  saveProposals: async (p) => { await kvs.set('cv:proposals', p); },
};
const today = () => new Date().toISOString().slice(0, 10);
const who = (ctx: any) => String(ctx?.principal?.accountId ?? 'agent');

async function state(req?: any) {
  // past the monthly use nothing is asked of Jira, so the viewer is shown what any viewer may see
  const used = await meter.check();
  const caller = used.ok ? await callerOf(accountOf(req)) : { accountId: accountOf(req), role: 'none' as const, name: '' };
  const notes = await store.notesOf();
  const proposals = await store.proposals();
  const settings = { ...DEFAULT_SETTINGS, ...(((await kvs.get('cv:settings')) as Partial<Settings> | undefined) ?? {}) };
  const rawMeta = ((await kvs.get('cv:meta')) as Meta | undefined) ?? null;
  // the quality people are the owners of the app: the server knows them by account id
  const meta = rawMeta ? { ...rawMeta, quality: (await delegatesOf()).map((o) => o.name) } : null;
  const tickets = ((await readList('cv:tickets')) as TicketMeta[] | undefined) ?? [];
  const profiles = (await readProfiles()).map((p) => ({ ...p, acceptedById: undefined }));
  const layouts = ((await kvs.get('cv:layouts')) as Record<string, Layout> | undefined) ?? {};
  const holds = ((await readList('cv:holds')) as HoldRecord[] | undefined) ?? [];
  const sample = ((await kvs.get(SAMPLE_PROPERTY)) as { app: string; loadedAt: string } | undefined) ?? null;
  const history = (await readHistory()).map((h) => ({ ...h, acceptedById: undefined }));
  const digests = await digestsFor(tickets, await readProfiles(), layouts);
  return {
    history, digests, refused: await readRefused(), arrivals: used.ok ? await arrivalsFor(await readArrivals()) : [], watch: await readWatch(), loaded: meta !== null, meta, tickets, files: {}, profile: profiles[0] ?? null, profiles, layouts, holds: holds.map((h) => ({ ...h, decidedById: undefined })), sample, notes, proposals, settings,
    viewer: { name: canWrite(caller.role) ? caller.name : '', owner: canWrite(caller.role), admin: canManageDelegates(caller.role), delegates: canWrite(caller.role) ? await delegatesOf() : [] },
    fairUse: { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth, ok: used.ok },
  };
}

type Handler<T> = (req: { payload: T; context?: any }) => Promise<unknown>;

export const FULL = 'Monthly fair use reached. Saved records still open. Changes start again next month.';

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

/** At the monthly limit nothing more is changed, and the records are still shown. */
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

/** Loading or starting writes the data, so it is for a Jira admin or a person an admin named. */
function mayStart<T>(fn: Handler<T>): Handler<T> {
  return ownerOnly<T>(fn);
}

async function clearAll() {
  const tickets = ((await readList('cv:tickets')) as TicketMeta[] | undefined) ?? [];
  for (const t of tickets) await dropFile(t.id);
  for (const k of ['cv:refused', 'cv:arrivals']) await kvs.delete(k);
  for (const k of ['cv:tickets', 'cv:holds', 'cv:history', 'cv:digests']) await writeList(k, []);
  for (const k of ['cv:digests', 'cv:history', 'cv:meta', 'cv:tickets', 'cv:profile', 'cv:profiles', 'cv:layouts', 'cv:holds', 'cv:notes', 'cv:proposals', SAMPLE_PROPERTY]) await kvs.delete(k);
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
  await clearAll();
  const s = buildSample();
  const tickets: TicketMeta[] = [];
  for (const t of s.tickets) {
    await kvs.set(`cv:file:${t.id}`, t.text);
    const fingerprint = await sha256Hex(new TextEncoder().encode(t.text));
    tickets.push({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint, hasText: true, product: s.profile.product });
  }
  await writeList('cv:tickets', tickets);
  await writeProfiles([s.profile]);
  await keepVersion(s.profile);
  await kvs.set('cv:meta', { company: s.company, quality: ['Quality lead'], lot: s.lot } satisfies Meta);
  await kvs.set(SAMPLE_PROPERTY, { app: 'cold-verdict', loadedAt: new Date().toISOString() });
  await kvs.set('cv:sampleLedger', sampleLedger({ tickets: tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.fingerprint })), profile: s.profile }));
  return state(req);
}));

resolver.define('startEmpty', mayStart<{ company?: string }>(async (req) => {
  await clearAll();
  await kvs.set('cv:meta', { company: req.payload?.company?.trim() || 'My company', quality: [], lot: '' } satisfies Meta);
  await writeList('cv:tickets', []);
  return state(req);
}));

resolver.define('saveProfile', ownerOnly<{ profile: Profile | null; previous?: string; product?: string }>(async (req) => {
  const { profile, previous, product } = req.payload;
  if (profile) {
    const check = checkProfileProposal({ product: String(profile.product ?? ''), kind: String(profile.kind), labelRange: profile.labelRange, source: profile.source, totalHours: profile.totalHours, handling: profile.handling, bands: (profile.bands ?? []).map((b) => ({ name: b.name, lo: b.lo, hi: b.hi, hours: b.hours, notAllowed: b.notAllowed, maxStretchHours: b.maxStretchHours })) });
    // an allowance saved without accepting may still lack its source or its bands
    const wrong = check.ok ? [] : check.reasons.filter((x) => profile.acceptedBy || !/no source|no bands/.test(x));
    if (wrong.length) return { notice: `${wrong.join('. ')}.`, ...(await state(req)) };
    // an acceptance carries the name of the owner who saved it, from the account, never a name the screen sent
    const name = (await callerOf(accountOf(req))).name;
    await putProfile(profile.acceptedBy ? { ...profile, acceptedBy: name, acceptedById: accountOf(req) } : { ...profile, acceptedBy: undefined, acceptedById: undefined }, previous);
  } else await writeProfiles((await readProfiles()).filter((p) => !sameName(p.product, product ?? '')));
  return state(req);
}));

resolver.define('saveCompany', ownerOnly<{ company: string }>(async (req) => {
  const meta = (await kvs.get('cv:meta')) as Meta | undefined;
  const company = String(req.payload.company ?? '').trim().slice(0, 80);
  if (meta && company) await kvs.set('cv:meta', { ...meta, company });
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

/** A hold becomes a work item in a project the person picks, so it sits where the team already looks. */
resolver.define('openHoldItem', ownerOnly<{ ticket: string; projectKey: string; assignee?: string; team?: string }>(async (req) => {
  const d = await readData();
  const found = d ? judgeData(d).find(String(req.payload.ticket ?? '')) : undefined;
  const key = String(req.payload.projectKey ?? '').trim().toUpperCase();
  const say = async (notice: string) => ({ notice, ...(await state(req)) });
  if (!found || found.result.verdict.verdict !== 'hold') return say('Only a held record can be sent to a project.');
  if (!/^[A-Z][A-Z0-9_]{0,30}$/.test(key)) return say('Pick a project.');
  const holds = await readHolds();
  const had = holds.find((h) => h.ticket === found.ticket.id);
  if (had?.workItem) return say(`This hold has the work item ${had.workItem} already.`);
  const cannot = `Could not open a work item in ${key}. Check that you may create work items there.`;
  const project = await api.asUser().requestJira(route`/rest/api/3/project/${key}`);
  const types: any[] = project.ok ? ((await project.json())?.issueTypes ?? []) : [];
  const type = types.find((t) => !t.subtask && /^task$/i.test(t.name)) ?? types.find((t) => !t.subtask);
  if (!type) return say(cannot);
  const w = holdWorkItem(found.ticket, found.result, req.payload.team);
  const assignee = String(req.payload.assignee ?? '').trim();
  const made = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ fields: {
      project: { key }, issuetype: { id: type.id }, summary: w.summary, description: adf(w.lines),
      ...(assignee ? { assignee: { accountId: assignee } } : {}),
    } }),
  });
  if (!made.ok) return say(assignee ? `Could not open a work item in ${key} for that person. Check that they may be given work there.` : cannot);
  const workItem = String((await made.json()).key);
  const record: HoldRecord = had ? { ...had, workItem } : { id: `H-${found.ticket.id}`, ticket: found.ticket.id, lot: found.ticket.lot, status: 'waiting', workItem };
  await writeList('cv:holds', [...holds.filter((h) => h.ticket !== found.ticket.id), record]);
  return state(req);
}));

const adf = (lines: string[]) => ({ type: 'doc', version: 1, content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) });

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,30}-\d{1,9}$/;
const LOGGER_FILE = /\.(csv|tsv|txt)$/i;
/** What the work item door lists: the same files the drop box takes, a PDF report as well. The attachment trigger keeps to LOGGER_FILE. */
const DOOR_FILE = /\.(csv|tsv|txt|pdf)$/i;

/** The logger files attached to a work item, read as the person who asks. */
async function attachmentsOf(key: string): Promise<{ id: string; name: string; size: number }[] | null> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=attachment`);
  if (!res.ok) return null;
  const body: any = await res.json();
  return (body?.fields?.attachment ?? []).filter((a: any) => DOOR_FILE.test(String(a.filename))).map((a: any) => ({ id: String(a.id), name: String(a.filename), size: Number(a.size) }));
}

resolver.define('issueFiles', asking<{ key: string }>({ files: [] }, async (req) => {
  const key = String(req.payload.key ?? '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return { files: [], notice: 'Give a work item key, for example ABC-12.' };
  const files = await attachmentsOf(key);
  if (!files) return { files: [], notice: `Could not read: ${key}. Check the key and that you may open it.` };
  return { key, files, ...(files.length ? {} : { notice: `${key} has no logger file attached (CSV, TSV, TXT or PDF).` }) };
}));

resolver.define('readIssueFile', asking<{ key: string; id: string }>({}, async (req) => {
  const key = String(req.payload.key ?? '').trim().toUpperCase();
  const file = ISSUE_KEY.test(key) ? (await attachmentsOf(key))?.find((a) => a.id === String(req.payload.id)) : undefined;
  if (!file) return { notice: 'That file is not on the work item.' };
  if (file.size > ATTACHMENT_MAX) return { notice: `${file.name} is too large to read from a work item. Drop it here instead.` };
  const res = await api.asUser().requestJira(route`/rest/api/3/attachment/content/${file.id}?redirect=false`);
  if (!res.ok) return { notice: `Could not read: ${file.name}.` };
  // a PDF goes to the window as bytes, read there by the same reader the drop box uses
  if (/\.pdf$/i.test(file.name)) return { name: file.name, pdf: Buffer.from(await res.arrayBuffer()).toString('base64') };
  return { name: file.name, text: await res.text() };
}));

/** A mistyped lot, summary or product is put right. A ticket a person decided stays as it was judged. */
async function undecided(req: any, id: string): Promise<{ ticket: TicketMeta } | { refuse: object }> {
  const ticket = (await readTickets()).find((t) => t.id === id);
  if (!ticket) return { refuse: { notice: 'No such record.', ...(await state(req)) } };
  if ((await readHolds()).some((h) => h.ticket === id && h.status !== 'waiting')) return { refuse: { notice: 'This record has a decision. It stays on the record as it was judged.', ...(await state(req)) } };
  return { ticket };
}
async function dropNotesOf(id: string) {
  const notes = await store.notesOf();
  delete notes[id];
  await kvs.set('cv:notes', notes);
  const refused = await readRefused();
  delete refused[id];
  await kvs.set('cv:refused', refused);
  await store.saveProposals((await store.proposals()).filter((p) => p.target !== id));
}

resolver.define('editTicket', ownerOnly<{ id: string; lot?: string; summary?: string; product?: string }>(async (req) => {
  const p = req.payload;
  const found = await undecided(req, String(p.id));
  if ('refuse' in found) return found.refuse;
  const next: TicketMeta = {
    ...found.ticket,
    lot: p.lot !== undefined ? p.lot.trim().slice(0, 60) : found.ticket.lot,
    summary: p.summary?.trim() ? p.summary.trim().slice(0, 120) : found.ticket.summary,
    ...(p.product?.trim() ? { product: p.product.trim() } : {}),
  };
  // an empty product takes it away
  if (p.product !== undefined && !p.product.trim()) delete next.product;
  await writeList('cv:tickets', (await readTickets()).map((t) => (t.id === next.id ? next : t)));
  // a note was checked against the old lot and allowance
  if (next.lot !== found.ticket.lot || next.product !== found.ticket.product) await dropNotesOf(next.id);
  return state(req);
}));

resolver.define('removeTicket', ownerOnly<{ id: string }>(async (req) => {
  const id = String(req.payload.id);
  const found = await undecided(req, id);
  if ('refuse' in found) return found.refuse;
  await dropFile(id);
  await writeList('cv:tickets', (await readTickets()).filter((t) => t.id !== id));
  await writeList('cv:holds', (await readHolds()).filter((h) => h.ticket !== id));
  await dropNotesOf(id);
  return state(req);
}));

resolver.define('saveTicket', ownerOnly<{ ticket: TicketMeta; text?: string }>(async (req) => {
  const { payload } = req;
  const tickets = await readTickets();
  let id = String(payload.ticket.id);
  const decided = 'This record has a decision. It stays on the record as it was judged.';
  if ((await readHolds()).some((h) => h.ticket === id && h.status !== 'waiting')) return { notice: decided, ...(await state(req)) };
  // two people may have counted to the same number: the second record gets the next free one, and nothing is lost
  const there = tickets.find((t) => t.id === id);
  if (there && there.fingerprint !== payload.ticket.fingerprint) {
    const [, head = 'REC-', digits = '100'] = /^(.*?)(\d+)$/.exec(id) ?? [];
    let n = Number(digits);
    while (tickets.some((t) => t.id === `${head}${n}`)) n++;
    id = `${head}${n}`;
  }
  // the screen sends a long file already squeezed; anything else long is squeezed here
  const kept = payload.text === undefined ? undefined : payload.text.startsWith('gz1:') ? payload.text : await packText(payload.text);
  const keep = kept !== undefined && kept.length <= PACKED_MAX;
  if (keep) await kvs.set(`cv:file:${id}`, kept);
  const next = tickets.filter((t) => t.id !== id).concat({ ...payload.ticket, id, hasText: keep || payload.ticket.hasText });
  await writeList('cv:tickets', next);
  if (payload.ticket.issue) {
    const waiting = await readArrivals();
    const left = waiting.filter((a) => !(a.issue === payload.ticket.issue && a.name === payload.ticket.fileName));
    if (left.length !== waiting.length) await kvs.set('cv:arrivals', left);
  }
  return { ok: true, kept: keep, id };
}));

/** One stored file, for the screen that draws it or asks for its columns. */
resolver.define('getFile', looking<{ ticket: string }>(async (req) => {
  const kept = (await kvs.get(`cv:file:${String(req.payload.ticket ?? '')}`)) as string | undefined;
  return { text: kept ?? null };
}));

/** An admin names the projects where an attached logger file is noticed by itself. */
resolver.define('saveWatch', ownerOnly<{ projects: string }>(async (req) => {
  if (!canManageDelegates((await callerOf(accountOf(req))).role)) return { notice: 'Only a Jira admin chooses the watched projects.', ...(await state(req)) };
  const words = String(req.payload.projects ?? '').split(/[,\s]+/).filter(Boolean);
  const good = (k: string) => /^[A-Z][A-Z0-9_]{0,30}$/.test(k.toUpperCase());
  const keys = [...new Set(words.filter(good).map((k) => k.toUpperCase()))].slice(0, 10);
  await kvs.set('cv:watch', keys);
  const left = words.filter((w) => !good(w));
  return { ...(await state(req)), ...(left.length ? { notice: `Not a project key, so not watched: ${left.join(', ')}.` } : {}) };
}));

resolver.define('saveLayouts', ownerOnly<{ layouts: Record<string, Layout> }>(async (req) => {
  await kvs.set('cv:layouts', req.payload.layouts);
  return state(req);
}));

/** A hold is decided on the server: the owner is the quality person, and the name on the record comes from the account. */
resolver.define('decideHold', ownerOnly<{ ticket: string; decision: 'release' | 'reject'; reason: string }>(async (req) => {
  const d = await readData();
  const t = d?.tickets.find((x) => x.id === req.payload.ticket);
  if (!d || !t) return { notice: 'No such record.', ...(await state(req)) };
  const holds = ((await readList('cv:holds')) as HoldRecord[] | undefined) ?? [];
  if (holds.some((h) => h.ticket === t.id && h.status !== 'waiting')) return { notice: 'This hold was decided already.', ...(await state(req)) };
  const refused = mayDecide(d, t.id, req.payload.decision);
  if (refused) return { notice: refused, ...(await state(req)) };
  const had = holds.find((h) => h.ticket === t.id);
  const judged = judgeData(d).find(t.id);
  const base: HoldRecord = { id: `H-${t.id}`, ticket: t.id, lot: t.lot, status: 'waiting', ...(had?.workItem ? { workItem: had.workItem } : {}), ...(judged ? { judged: snapshotOf(judged.result, profileFor(d, judged.ticket)) } : {}) };
  const c = await callerOf(accountOf(req));
  const r = decideHoldAs(base, { role: c.role, name: c.name }, { decision: req.payload.decision, reason: req.payload.reason, on: today() });
  if (!r.ok) return { notice: r.reason, ...(await state(req)) };
  await writeList('cv:holds', [...holds.filter((h) => h.id !== base.id), { ...r.hold, decidedAt: new Date().toISOString(), decidedById: accountOf(req) }]);
  // the decision is written back where the team looks: the hold's work item, and the one the file came from
  const from = (await readTickets()).find((x) => x.id === t.id)?.issue;
  const missed: string[] = [];
  for (const key of new Set([base.workItem, from].filter((k): k is string => !!k && ISSUE_KEY.test(k)))) {
    const said = await api.asUser().requestJira(route`/rest/api/3/issue/${key}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ body: adf([`Cold Verdict: record ${t.id}, lot ${t.lot || 'not set'}, ${r.hold.status} by ${r.hold.decidedBy}.`, `Reason: ${r.hold.reason}`, ...(base.judged ? [base.judged.numberLine] : [])]) }),
    });
    if (!said.ok) missed.push(key);
  }
  return { ...(await state(req)), ...(missed.length ? { notice: `The decision is recorded. Could not write it on ${missed.join(' or ')}.` } : {}) };
}));


/** The whole record, as a comment on the work item it belongs to, where an auditor can read it later. */
resolver.define('writeRecord', ownerOnly<{ ticket: string }>(async (req) => {
  const say = async (notice: string) => ({ notice, ...(await state(req)) });
  const d = await readData();
  const j = d ? judgeData(d) : null;
  const found = j?.find(String(req.payload.ticket ?? ''));
  if (!d || !j || !found) return say('No such record.');
  const hold = (await readHolds()).find((h) => h.ticket === found.ticket.id);
  const key = hold?.workItem ?? (await readTickets()).find((t) => t.id === found.ticket.id)?.issue;
  if (!key || !ISSUE_KEY.test(key)) return say(`${found.ticket.id} has no work item. Open one from its hold, or judge the file from a work item.`);
  const text = recordText(found.ticket, found.result, profileFor(d, found.ticket), hold, j.rejected[j.keyOf(found.ticket)]);
  const said = await api.asUser().requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: adf(text.split('\n').filter(Boolean)) }),
  });
  if (!said.ok) return say(`Could not write on ${key}. Check that you may comment there.`);
  return { written: key, ...(await state(req)) };
}));

resolver.define('dismissArrival', ownerOnly<{ issue: string; name: string }>(async (req) => {
  await kvs.set('cv:arrivals', (await readArrivals()).filter((a) => !(a.issue === req.payload.issue && a.name === req.payload.name)));
  return state(req);
}));

/** The whole lot as one comment on a work item the person names. */
resolver.define('writeLotRecord', ownerOnly<{ lot: string; issue: string }>(async (req) => {
  const say = async (notice: string) => ({ notice, ...(await state(req)) });
  const key = String(req.payload.issue ?? '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return say('Give a work item key, for example ABC-12.');
  const d = await readData();
  const text = d ? lotReport(d, String(req.payload.lot ?? '')) : null;
  if (!text) return say('No records for that lot.');
  const said = await api.asUser().requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: adf(text.split('\n').filter(Boolean)) }),
  });
  if (!said.ok) return say(`Could not write on ${key}. Check the key and that you may comment there.`);
  return { written: key, ...(await state(req)) };
}));

resolver.define('saveSettings', ownerOnly<{ settings: Settings }>(async ({ payload }) => {
  await kvs.set('cv:settings', payload.settings);
  return { ok: true };
}));

resolver.define('acceptProposal', ownerOnly<{ id: string }>(async (req) => {
  const list = await store.proposals();
  const p = list.find((x) => x.id === req.payload.id);
  const d = await readData();
  if (p && d) {
    if (p.kind === 'columns') {
      const v = p.value as { key: string; layout: Layout };
      await kvs.set('cv:layouts', { ...d.layouts, [v.key]: v.layout });
    } else {
      // the profile is accepted by the owner, a named quality person known by account id
      const name = (await callerOf(accountOf(req))).name;
      const prior = (d.profiles ?? []).find((x) => sameName(x.product, p.target))?.version ?? 0;
      await putProfile({ ...acceptProfileProposal(p, name, prior), acceptedById: accountOf(req) });
    }
    await store.saveProposals(list.filter((x) => x.id !== p.id));
  }
  return state(req);
}));

resolver.define('rejectProposal', ownerOnly<{ id: string }>(async (req) => {
  await store.saveProposals((await store.proposals()).filter((x) => x.id !== req.payload.id));
  return state(req);
}));

resolver.define('clearNote', ownerOnly<{ ticket: string }>(async (req) => {
  const n = await store.notesOf();
  delete n[req.payload.ticket];
  await kvs.set('cv:notes', n);
  return state(req);
}));

resolver.define('readQualityTeam', asking({ teams: [], from: 'none', couldNotRead: FULL }, async (req: any) => readQualityTeam(req?.context?.accountId)));

/** Removes only what the sample made. A ticket made by a person's own use stays. */
resolver.define('removeSample', ownerOnly(async (req) => {
  const sample = await kvs.get(SAMPLE_PROPERTY);
  const ledger = (await kvs.get('cv:sampleLedger')) as SampleLedger | undefined;
  const d = await readData();
  if (!sample || !ledger || !d) return { message: (await kvsPresentation()) ? 'There is nothing to clear.' : 'There is no sample to remove.', ...(await state(req)) };
  const profiles = d.profiles ?? [];
  const mine = profiles.find((p) => p.source === ledger.profileSource) ?? null;
  const r = removeSampleData({ tickets: d.tickets, profile: mine }, ledger);
  const message = `Removed ${r.removed.tickets} records and ${r.removed.profile ? 1 : 0} product. Nothing else was touched.`;
  const gone = new Set(ledger.tickets);
  for (const t of d.tickets.filter((x) => gone.has(x.id))) await dropFile(t.id);
  const meta = (await kvs.get('cv:meta')) as Meta | undefined;
  if (meta?.lot) await kvs.set('cv:meta', { ...meta, lot: '' });
  const refused = await readRefused();
  await kvs.set('cv:refused', Object.fromEntries(Object.entries(refused).filter(([id]) => !gone.has(id))));
  const metaTickets = ((await readList('cv:tickets')) as TicketMeta[] | undefined) ?? [];
  const left = r.removed.profile ? profiles.filter((p) => p !== mine) : profiles;
  if (r.tickets.length === 0 && left.length === 0) await clearAll();
  else {
    await writeList('cv:tickets', metaTickets.filter((t) => !gone.has(t.id)));
    await writeProfiles(left);
    if (r.removed.profile && mine) await writeList('cv:history', (await readHistory()).filter((h) => !sameName(h.product, mine.product)));
    await writeList('cv:holds', (await readHolds()).filter((h) => !gone.has(h.ticket)));
    const notes = await store.notesOf();
    await kvs.set('cv:notes', Object.fromEntries(Object.entries(notes).filter(([id]) => !gone.has(id))));
    await store.saveProposals((await store.proposals()).filter((p) => !gone.has(p.target)));
    await kvs.delete(SAMPLE_PROPERTY);
    await kvs.delete('cv:sampleLedger');
  }
  return { message, ...(await state(req)) };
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
export const saveNoteAction = metered(async (p, c) => ((await callerOwns(c)) ? saveNote(store, p) : REFUSE_WRITE));
export const proposeColumnsAction = metered(async (p, c) => ((await callerOwns(c)) ? proposeColumns(store, p, who(c), today()) : REFUSE_WRITE));
export const getLotLedgerAction = metered(async (p) => getLotLedger(store, p));
export const proposeProfileAction = metered(async (p, c) => ((await callerOwns(c)) ? proposeProfile(store, p, who(c), today()) : REFUSE_WRITE));
export const judgeRecordAction = metered(async (p) => judgeRecord(store, p));
export const excursionsAction = metered(async (p) => excursionsOf(store, p));
export const productProfileAction = metered(async (p) => productProfile(store, p));
export const peekFileAction = metered(async (p) => peekFile(store, p));
export const listLotsAction = metered(async () => listLots(store));
export const listHoldsAction = metered(async () => listHolds(store));
export const simulateAction = metered(async (p) => simulate(store, p));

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
  const data = {
    delegates: await delegatesOf(),
    holds: ((await readList('cv:holds')) as HoldRecord[] | undefined) ?? [],
    profile: null,
    profiles: await readProfiles(),
    proposals: await store.proposals(),
    history: await readHistory(),
  };
  const ids = accountsStored(data);
  if (!ids.length) return;
  const closed = await closedAmong(ids, '2020-01-01T00:00:00Z');
  if (!closed.length) return;
  const next = forgetAccounts(data, closed);
  await kvs.set('cv:delegates', next.delegates);
  await writeList('cv:holds', next.holds);
  if (next.profiles?.length) await writeProfiles(next.profiles);
  if (next.proposals?.length) await store.saveProposals(next.proposals);
  if (next.history?.length) await writeList('cv:history', next.history);
}

/**
 * A file was attached somewhere. In a watched project a logger file is listed in the app and said on its work item, so
 * nobody has to remember to look. It is not judged by itself: the lot number is a person's to give.
 */
export async function onAttachment(event: any) {
  if (!(await meter.check()).ok) return;
  await counted(() => arrived(event));
}
async function arrived(event: any) {
  if (event?.selfGenerated) return;
  const watch = await readWatch();
  const a = event?.attachment ?? {};
  const issueId = String(a.issueId ?? event?.issue?.id ?? '');
  const name = String(a.fileName ?? a.filename ?? '');
  if (!watch.length || !/^\d+$/.test(issueId) || !LOGGER_FILE.test(name)) return;
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueId}?fields=project`);
  if (!res.ok) return;
  const issue: any = await res.json();
  const key = String(issue?.key ?? '');
  if (!ISSUE_KEY.test(key) || !watch.includes(String(issue?.fields?.project?.key ?? ''))) return;
  const waiting = await readArrivals();
  if (waiting.some((x) => x.issue === key && x.name === name)) return;
  // a look inside, so a packing list or a note is not taken for a logger file; one too long to look at is taken
  if (/^\d+$/.test(String(a.id ?? '')) && Number(a.size ?? 0) <= ATTACHMENT_MAX) {
    const content = await api.asApp().requestJira(route`/rest/api/3/attachment/content/${String(a.id)}?redirect=false`);
    if (content.ok && !looksLikeLogger(await content.text())) return;
  }
  await kvs.set('cv:arrivals', [{ issue: key, name, at: new Date().toISOString() }, ...waiting].slice(0, 30));
  await sayArrived(key, issue?.fields?.project, name);
}
/** Project types with no customers who see comments. Any other type, or none given, is taken to have them. */
const NO_CUSTOMERS = ['software', 'business', 'product_discovery'];
/**
 * The app's own comment. On a project with customers it is an internal note, so the app never starts a message to a
 * customer by itself; if Jira's answer does not say the note is hidden from them, it is removed at once.
 */
async function sayArrived(key: string, project: any, name: string) {
  const internal = !NO_CUSTOMERS.includes(String(project?.projectTypeKey ?? ''));
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      body: adf([`Cold Verdict: the logger file ${name} arrived and is not judged yet. Open the Cold Verdict box on this work item, give the lot number and judge it.`]),
      ...(internal ? { properties: [{ key: 'sd.public.comment', value: { internal: true } }] } : {}),
    }),
  });
  if (!internal || !res.ok) return;
  const made: any = await res.json();
  if (made?.jsdPublic !== false) await api.asApp().requestJira(route`/rest/api/3/issue/${key}/comment/${String(made?.id)}`, { method: 'DELETE' });
}
/** The waiting files this person may see, asked as them: a file they cannot see in Jira is not named to them. */
async function arrivalsFor(waiting: Arrival[]): Promise<Arrival[]> {
  const files = new Map<string, Set<string>>();
  await Promise.all([...new Set(waiting.map((a) => a.issue))].filter((k) => ISSUE_KEY.test(k)).map(async (key) => {
    try {
      const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=attachment`);
      if (!res.ok) return;
      const body: any = await res.json();
      files.set(key, new Set((body?.fields?.attachment ?? []).map((a: any) => String(a?.filename))));
    } catch { /* not seen is not shown */ }
  }));
  return waiting.filter((a) => files.get(a.issue)?.has(a.name));
}
