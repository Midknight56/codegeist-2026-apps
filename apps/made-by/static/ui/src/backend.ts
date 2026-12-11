import { invoke } from '@forge/bridge';
import { acceptProposal, buildSample, type GameRecord, type Proposal, type Statements } from '@cg/engine-made-by';

export interface Settings { presentation: boolean; workSpaceKey: string }
export interface PeopleRead { people: { name: string; accountId?: string }[]; from: 'graph' | 'fallback' | 'none'; couldNotRead: string | null; pages: number }

export interface AppState {
  loaded: boolean;
  /** the game on screen */
  record: GameRecord | null;
  /** every game of the site */
  games: { id: string; name: string }[];
  gameId: string | null;
  /** the project that still has older work items to read */
  olderWork?: string | null;
  proposals: Proposal[];
  statements: Statements;
  refused?: { kind: string; text: string; answer: string; at: string }[];
  /** releases in Jira that carried the name of a build, with what the gate said then */
  released?: { version: string; at: string; state: 'red' | 'amber' | 'green'; workItem?: string; problem?: string }[];
  releaseItem?: boolean;
  intakeStrict?: boolean;
  /** the build address, for a Jira admin only */
  intake?: { on: boolean; url: string; madeAt: string; calls: { at: string; build: string; answer: string; files: number }[] } | null;
  /** the key of the build address, in the one answer that made it */
  intakeKey?: string;
  settings: Settings;
  sample: { app: string; loadedAt: string } | null;
  appId?: string;
  projectKey?: string;
  fairUse: { used: number; cap: number; ok: boolean };
  viewer: { name?: string; owner: boolean; admin: boolean; delegates: { accountId: string; name: string }[]; linkedPersonId: string | null };
  /** a refusal the person should read; the screens still work */
  notice?: string;
  error?: string;
  message?: string;
}

// Outside the app frame (a local preview) the same calls run on a copy in memory.
const inFrame = typeof window !== 'undefined' && window.parent !== window;

let memory: { record: GameRecord | null; sample: boolean; proposals: Proposal[]; statements: Statements; settings: Settings } = { record: null, sample: false, proposals: [], statements: {}, settings: { presentation: false, workSpaceKey: '' } };
/** the other games of the preview; the one on screen is in `memory` */
let others: { id: string; record: GameRecord; sample: boolean }[] = [];
let current = 'g1';
let made = 1;
function openGame(id: string) {
  const hit = others.find((g) => g.id === id);
  if (!hit) return;
  if (memory.record) others.push({ id: current, record: memory.record, sample: memory.sample });
  others = others.filter((g) => g !== hit);
  current = id;
  memory = { ...memory, record: hit.record, sample: hit.sample, proposals: [], statements: {} };
}
function newGame(record: GameRecord, sample: boolean) {
  if (memory.record) { others.push({ id: current, record: memory.record, sample: memory.sample }); current = `g${++made}`; }
  memory = { ...memory, record, sample, proposals: [], statements: {} };
}
const memState = (extra: Partial<AppState> = {}): AppState => ({
  loaded: memory.record !== null,
  record: memory.record,
  games: memory.record ? [...others.map((g) => ({ id: g.id, name: g.record.game })), { id: current, name: memory.record.game }].sort((a, b) => a.id.localeCompare(b.id)) : [],
  gameId: memory.record ? current : null,
  proposals: memory.proposals,
  statements: memory.statements,
  settings: memory.settings,
  sample: memory.sample ? { app: 'made-by', loadedAt: 'now' } : null,
  fairUse: { used: 0, cap: 500, ok: true },
  viewer: { owner: true, admin: true, delegates: [], linkedPersonId: null },
  ...extra,
});

async function local(fn: string, payload: any): Promise<AppState | { ok: true } | PeopleRead> {
  switch (fn) {
    case 'getState': if (payload?.gameId && payload.gameId !== current) openGame(payload.gameId); return memState();
    case 'loadSample': {
      const there = others.find((g) => g.sample);
      if (there) openGame(there.id); else if (!memory.sample) newGame(buildSample().record, true);
      return memState();
    }
    case 'removeGame': {
      memory = { ...memory, record: null, sample: false, proposals: [], statements: {} };
      const next = others[0];
      if (next) openGame(next.id);
      return memState();
    }
    case 'startEmpty': {
      const s = buildSample().record;
      newGame({ game: payload?.game || 'My game', assets: [], people: [], work: [], builds: [], rules: s.rules, disciplineOrder: s.disciplineOrder, roleList: s.roleList }, false);
      return memState();
    }
    case 'saveRecord': memory.record = payload.record; return { ok: true };
    case 'saveSettings': memory.settings = payload.settings; return { ok: true };
    case 'saveReleaseItem': return { ok: true };
    case 'saveDelegates': return memState();
    case 'saveMyCredit': return memState({ notice: 'Your account is not linked to a person on this record. Ask the owner.' });
    case 'acceptProposal': {
      const p = memory.proposals.find((x) => x.id === payload.id);
      if (p && memory.record) { memory.record = acceptProposal(memory.record, p); memory.proposals = memory.proposals.filter((x) => x.id !== p.id); }
      return memState();
    }
    case 'rejectProposal': memory.proposals = memory.proposals.filter((x) => x.id !== payload.id); return memState();
    case 'clearStatement': { const st = { ...memory.statements }; delete st[payload.kind as keyof Statements]; memory.statements = st; return memState(); }
    case 'readWork': return { ...memState(), notice: 'Could not read: work items (no site in the local preview).' };
    case 'readReleases': return memState({ notice: 'Could not read: releases (no site in the local preview).' });
    case 'readPeople': return { people: [], from: 'none', couldNotRead: 'Could not read: Confluence pages (no site in the local preview).', pages: 0 } as PeopleRead;
    case 'removeSample': {
      const r = memory.record!;
      const message = `Removed ${r.assets.length} assets and the ${memory.settings.presentation ? '' : 'sample '}cast of ${r.people.length} people. Nothing else was touched.`;
      memory = { ...memory, record: null, sample: false, proposals: [], statements: {} };
      return memState({ message });
    }
  }
  throw new Error('Unknown call ' + fn);
}

// Each key press saves, and an older save must not land last. So saves go one at a time, in the order they were made,
// and a read waits for the saves made before it.
let saving: Promise<unknown> = Promise.resolve();

export function call<T = AppState>(fn: string, payload?: unknown): Promise<T> {
  const done = saving.then(() => (inFrame ? invoke(fn, payload as Record<string, unknown>) : local(fn, payload)) as Promise<T>);
  if (fn.startsWith('save')) saving = done.catch(() => undefined);
  return done;
}
