import { invoke } from '@forge/bridge';
import { countLoan, endLine, newLoan, setPhoto, acceptLoanProposal, buildSample, DEFAULT_CONFIG, type DueItem, type GateConfig, type Loan, type LoanProposal } from '@cg/engine-loan-home';

export interface Meta { museum: string; conservators: string[] }
export interface Settings { presentation: boolean; loanPageId: string }
export interface LinkedRead { pages: { id: string; title: string }[]; teams: string[]; from: 'graph' | 'fallback' | 'none'; couldNotRead: string | null }

export interface LoanLine { reference: string; borrower: string; reason: string; status: Loan['status']; line: string; open: number; due?: DueItem[] }

export interface AppState {
  /** the project where dates open their own work items, when switched on */
  reminders?: { projectKey: string; problem?: string } | null;
  loaded: boolean;
  /** the loan that is open */
  loan: Loan | null;
  /** every loan of the site, for the board */
  loans: LoanLine[];
  /** work items made for dates, by loan, kind and date */
  dueItems?: Record<string, string>;
  config: GateConfig;
  meta: Meta | null;
  settings: Settings;
  summary: string | null;
  proposals: LoanProposal[];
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

const photos = new Map<string, string>();
const empty = (): AppState => ({ loaded: false, loan: null, loans: [], config: DEFAULT_CONFIG, meta: null, settings: { presentation: false, loanPageId: '' }, summary: null, proposals: [], sample: null, fairUse: { used: 0, cap: 500, ok: true }, viewer: { name: 'Local person', owner: true, admin: true, delegates: [] } });
let mem: AppState = empty();
let memSettings: Settings = { presentation: false, loanPageId: '' };

let held: Loan[] = [];
const withLoans = (): AppState => {
  held = held.map((l) => (l.reference === mem.loan?.reference ? mem.loan : l));
  const today = new Date().toISOString().slice(0, 10);
  mem = { ...mem, loans: held.map((l) => ({ reference: l.reference, borrower: l.borrower, reason: l.reason, status: l.status, line: endLine(l, today), open: countLoan(l).unaccounted })) };
  return mem;
};

async function local(fn: string, p: any): Promise<unknown> {
  switch (fn) {
    case 'getState': { const l = held.find((x) => x.reference === p?.ref); if (l) { withLoans(); mem = { ...mem, loan: l }; } return withLoans(); }
    case 'findPeople': return { people: [] };
    case 'workItemStatus': return { status: null };
    case 'openDueItem': return { ...mem, notice: 'Work items open in Jira, not in the local preview.' };
    case 'removeLoan': held = held.filter((l) => l.reference !== p.ref); mem = { ...mem, loan: held[0] ?? null, sample: held.length ? mem.sample : null }; return withLoans();
    case 'getProjects': return { projects: [] };
    case 'openFollowUp': return { ...mem, notice: 'Work items open in Jira, not in the local preview.' };
    case 'saveMuseum': mem = { ...mem, meta: { conservators: [], ...mem.meta, museum: p.museum } }; return mem;
    case 'loadSample': {
      const s = buildSample();
      held = [s.loan];
      mem = { ...empty(), settings: memSettings, loaded: true, loan: s.loan, config: s.config, meta: { museum: s.loan.lender, conservators: s.conservators }, sample: { app: 'loan-home', loadedAt: 'now' } };
      return withLoans();
    }
    case 'startEmpty': {
      const museum = mem.meta?.museum || p?.museum || 'My museum';
      const loan = newLoan(museum, new Date().toISOString().slice(0, 10), held.map((l) => l.reference));
      held = [...held, loan];
      mem = { ...(mem.loaded ? mem : empty()), settings: memSettings, loaded: true, meta: mem.meta ?? { museum, conservators: [] }, loan };
      return withLoans();
    }
    case 'saveLoan': { const rev = (p.base ?? 0) + 1; mem = { ...mem, loan: p.loan ? { ...p.loan, rev } : null }; return { ok: true, rev }; }
    case 'savePicture': {
      const set = mem.loan ? setPhoto(mem.loan, p.number, p.role, p) : null;
      if (set?.ok) { photos.set(p.id, p.data); mem = { ...mem, loan: set.loan }; }
      return mem;
    }
    case 'getPicture': return { data: photos.get(p.id) ?? null };
    case 'openWork': return { waiting: [] };
    case 'saveConfig': mem = { ...mem, config: p.config }; return { ok: true };
    case 'saveMeta': mem = { ...mem, meta: p.meta }; return { ok: true };
    case 'saveSettings': memSettings = p.settings; mem = { ...mem, settings: p.settings }; return { ok: true };
    case 'saveDelegates': return mem;
    case 'rejectProposal': mem = { ...mem, proposals: mem.proposals.filter((x) => x.id !== p.id) }; return mem;
    case 'clearSummary': mem = { ...mem, summary: null }; return mem;
    case 'acceptProposal': {
      const pr = mem.proposals.find((x) => x.id === p.id);
      if (pr && mem.loan) mem = { ...mem, loan: acceptLoanProposal(mem.loan, pr), proposals: mem.proposals.filter((x) => x.id !== pr.id) };
      return mem;
    }
    case 'readLinked': return { pages: [], teams: [], from: 'none', couldNotRead: 'Could not read: Linked papers (no site in the local preview).' } as LinkedRead;
    case 'removeSample': {
      const message = `Removed 1 loan and ${mem.loan?.objects.length ?? 0} objects. Nothing else was touched.`;
      held = [];
      mem = { ...empty(), settings: memSettings, message };
      return mem;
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
