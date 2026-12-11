import { invoke } from '@forge/bridge';
import { buildSample, decideHoldAs, unpackText, type CvProposal, type Layout, type Profile, type Snapshot } from '@cg/engine-cold-verdict';

export interface Settings { presentation: boolean }
export interface TeamRead { teams: string[]; from: 'graph' | 'fallback' | 'none'; couldNotRead: string | null; more?: number }

export interface TicketMeta { id: string; summary: string; lot: string; fileName: string; fingerprint: string; hasText: boolean; product?: string; issue?: string }
export interface HoldRecord { id: string; ticket: string; lot: string; status: 'waiting' | 'released' | 'rejected'; decidedBy?: string; reason?: string; decidedOn?: string; decidedAt?: string; workItem?: string; judged?: Snapshot }
export interface Meta { company: string; quality: string[]; lot: string }

export interface AppState {
  loaded: boolean;
  meta: Meta | null;
  tickets: TicketMeta[];
  files: Record<string, string>;
  /** the short form of each stored record, so the screens need no whole files */
  digests?: Record<string, import('@cg/engine-cold-verdict').Digest>;
  refused?: Record<string, { text: string; answer: string; at: string }[]>;
  arrivals?: { issue: string; name: string; at: string }[];
  watch?: string[];
  profile: Profile | null;
  profiles: Profile[];
  history?: import('@cg/engine-cold-verdict').AllowanceVersion[];
  layouts: Record<string, Layout>;
  holds: HoldRecord[];
  notes: Record<string, string>;
  proposals: CvProposal[];
  settings: Settings;
  sample: { app: string; loadedAt: string } | null;
  fairUse: { used: number; cap: number; ok: boolean };
  viewer: { name: string; owner: boolean; admin: boolean; delegates: { accountId: string; name: string }[] };
  /** a refusal the person should read; the screens still work */
  notice?: string;
  error?: string;
  message?: string;
}

// Outside the app frame (a local preview) the same calls run on a copy in memory.
const inFrame = typeof window !== 'undefined' && window.parent !== window;

const empty = (): AppState => ({ loaded: false, meta: null, tickets: [], files: {}, profile: null, profiles: [], layouts: {}, holds: [], notes: {}, proposals: [], settings: { presentation: false }, sample: null, fairUse: { used: 0, cap: 500, ok: true }, viewer: { name: 'Local person', owner: true, admin: true, delegates: [] } });
let mem: AppState = empty();
let memSettings: Settings = { presentation: false };

async function local(fn: string, p: any): Promise<unknown> {
  switch (fn) {
    case 'getState': return mem;
    case 'loadSample': {
      const s = buildSample();
      mem = { ...empty(), settings: memSettings, loaded: true, meta: { company: s.company, quality: ['Quality lead'], lot: s.lot }, profile: s.profile, profiles: [s.profile],
        tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, hasText: true })),
        files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])), sample: { app: 'cold-verdict', loadedAt: 'now' } };
      return mem;
    }
    case 'startEmpty': mem = { ...empty(), loaded: true, meta: { company: p?.company || 'My company', quality: [], lot: '' } }; return mem;
    case 'saveProfile': { const list = p.profile ? [...mem.profiles.filter((x) => x.product !== (p.previous ?? p.profile.product)), p.profile] : mem.profiles.filter((x) => x.product !== p.product); mem = { ...mem, profiles: list, profile: list[0] ?? null }; return { ok: true }; }
    case 'saveCompany': mem = { ...mem, meta: mem.meta ? { ...mem.meta, company: p.company } : null }; return mem;
    case 'getProjects': return { projects: [] };
    case 'findPeople': return { people: [] };
    case 'issueFiles': return { files: [], notice: 'There is no site in the local preview.' };
    case 'editTicket': mem = { ...mem, tickets: mem.tickets.map((t) => (t.id === p.id ? { ...t, lot: p.lot, summary: p.summary || t.summary, product: p.product || t.product } : t)) }; return mem;
    case 'removeTicket': mem = { ...mem, tickets: mem.tickets.filter((t) => t.id !== p.id) }; return mem;
    case 'openHoldItem': return { ...mem, notice: 'There is no site in the local preview.' };
    case 'saveTicket': {
      const keep = p.text !== undefined;
      mem = { ...mem, tickets: mem.tickets.filter((t) => t.id !== p.ticket.id).concat({ ...p.ticket, hasText: keep || p.ticket.hasText }), files: keep ? { ...mem.files, [p.ticket.id]: await unpackText(p.text) } : mem.files };
      return { ok: true, kept: keep, id: p.ticket.id };
    }
    case 'dismissArrival': return mem;
    case 'writeLotRecord': return { ...mem, notice: 'There is no site in the local preview.' };
    case 'getFile': return { text: mem.files[p.ticket] ?? null };
    case 'saveLayouts': mem = { ...mem, layouts: p.layouts }; return mem;
    case 'decideHold': {
      const t = mem.tickets.find((x) => x.id === p.ticket);
      const r = decideHoldAs({ id: `H-${p.ticket}`, ticket: p.ticket, lot: t?.lot ?? '', status: 'waiting' }, { role: 'admin', name: 'Quality lead' }, { decision: p.decision, reason: p.reason, on: new Date().toISOString().slice(0, 10) });
      if (!r.ok) return { ...mem, notice: r.reason };
      mem = { ...mem, holds: [...mem.holds.filter((h) => h.id !== r.hold.id), r.hold] };
      return mem;
    }
    case 'saveSettings': memSettings = p.settings; mem = { ...mem, settings: p.settings }; return { ok: true };
    case 'saveDelegates': return mem;
    case 'rejectProposal': mem = { ...mem, proposals: mem.proposals.filter((x) => x.id !== p.id) }; return mem;
    case 'clearNote': { const n = { ...mem.notes }; delete n[p.ticket]; mem = { ...mem, notes: n }; return mem; }
    case 'acceptProposal': {
      const pr = mem.proposals.find((x) => x.id === p.id);
      if (pr?.kind === 'columns') { const v = pr.value as { key: string; layout: Layout }; mem = { ...mem, layouts: { ...mem.layouts, [v.key]: v.layout }, proposals: mem.proposals.filter((x) => x.id !== pr.id) }; }
      return mem;
    }
    case 'readQualityTeam': return { teams: [], from: 'none', couldNotRead: 'Could not read: Teamwork Graph teams (no site in the local preview).' } as TeamRead;
    case 'removeSample': {
      const message = `Removed ${mem.tickets.length} records and 1 product. Nothing else was touched.`;
      mem = { ...empty(), settings: memSettings, message };
      return mem;
    }
  }
  throw new Error('Unknown call ' + fn);
}

// Each key press saves, and an older save must not land last. So saves go one at a time, in the order they were made,
// and a read waits for the saves made before it.
let saving: Promise<unknown> = Promise.resolve();

/** A long file is stored squeezed; the screens work with the text itself. */
async function open<T>(r: T): Promise<T> {
  const files = (r as { files?: unknown })?.files;
  if (!files || Array.isArray(files)) return r;
  const out = await Promise.all(Object.entries(files as Record<string, string>).map(async ([id, text]) => [id, await unpackText(text)] as const));
  return { ...r, files: Object.fromEntries(out) };
}

export function call<T = AppState>(fn: string, payload?: unknown): Promise<T> {
  const done = saving.then(() => (inFrame ? invoke(fn, payload as Record<string, unknown>) : local(fn, payload)) as Promise<T>).then(open);
  if (fn.startsWith('save')) saving = done.catch(() => undefined);
  return done;
}
