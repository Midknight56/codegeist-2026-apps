import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plain, strings, type GateConfig, type Loan } from '@cg/engine-loan-home';
import { call, type AppState } from './backend';
import { view } from '@forge/bridge';
import { WorkItemBox } from './WorkItem';
import { Board } from './Board';
import { LoanFile } from './LoanFile';
import { ObjectScreen } from './ObjectScreen';
import { PacketScreen } from './PacketScreen';
import { ReturnScreen } from './ReturnScreen';
import { SettingsScreen } from './Settings';
import type { Ctx } from './ctx';

type Screen = 'board' | 'loan' | 'object' | 'return' | 'packet' | 'settings';
const TABS: [Screen, string][] = [['board', 'Loans'], ['loan', 'Loan file'], ['object', 'Objects'], ['return', 'Return check'], ['packet', 'Packets'], ['settings', 'Settings']];

/** The screens that change objects and marks show a closed loan to everyone as a reader sees it. The server refuses too. */
const lockedWhenClosed = (ctx: Ctx): Ctx => (ctx.loan.status === 'closed' ? { ...ctx, state: { ...ctx.state, viewer: { ...ctx.state.viewer, owner: false } } } : ctx);

/**
 * The server's own stamp of the facilities report. When the tick on screen has moved on since the save, the tick stays
 * as it is and only the history of undone checks is taken.
 */
const stamped = (mine: Loan['facilities'], theirs: NonNullable<Loan['facilities']>): Loan['facilities'] =>
  (!!mine?.checkedBy === !!theirs.checkedBy || !mine ? theirs : { ...mine, earlier: theirs.earlier });

/** On a work item the app is a small box about that item; elsewhere it is the whole app. */
export function App() {
  const [issue, setIssue] = useState<string | null | undefined>(undefined);
  useEffect(() => { view?.getContext?.().then((c: any) => setIssue(c?.extension?.issue?.key ?? null)).catch(() => setIssue(null)); if (!view?.getContext) setIssue(null); }, []);
  if (issue === undefined) return <div className="shell"><p className="muted">Loading</p></div>;
  return issue ? <div className="shell"><WorkItemBox issue={issue} /></div> : <Whole />;
}

function Whole() {
  const [state, setState] = useState<AppState | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>('board');
  const [objectNo, setObjectNo] = useState<string | null>(null);
  const [museum, setMuseum] = useState('');

  // Writes go to the server one after another. `rev` is the number of the stored loan this screen holds, and
  // `open` is its reference.
  const rev = useRef(0);
  const open = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const fail = useCallback((e: unknown) => setFailed(String((e as Error)?.message ?? e)), []);
  const inTurn = useCallback(<T,>(job: () => Promise<T>) => {
    const done = queue.current.then(job);
    queue.current = done.catch(fail);
    return queue.current as Promise<void>;
  }, [fail]);
  /** show what the server holds; changes made on the older copy are dropped */
  const show = useCallback((s: AppState) => { rev.current = s.loan?.rev ?? 0; open.current = s.loan?.reference; generation.current += 1; setState(s); }, []);

  const reload = useCallback(() => { call<AppState>('getState', { ref: open.current }).then(show).catch(fail); }, [show, fail]);
  useEffect(reload, [reload]);

  /** a write the server makes; its new state is shown on the same page */
  const send = useCallback((fn: string, payload?: object) => inTurn(() => call<AppState>(fn, { ref: open.current, ...payload }).then(show)), [inTurn, show]);
  const run = useCallback((fn: string, payload?: object) => send(fn, payload).then(() => { setScreen('board'); setObjectNo(null); }), [send]);

  const update = useCallback((fn: (l: Loan) => Loan) => {
    setState((s) => {
      if (!s?.loan) return s;
      const next = fn(s.loan);
      const madeOn = generation.current;
      inTurn(async () => {
        if (madeOn !== generation.current) return;
        const r = await call<AppState & { conflict?: boolean; rev?: number; facilities?: Loan['facilities'] | null; overrides?: Loan['overrides'] }>('saveLoan', { loan: next, base: rev.current });
        // refused, over the monthly limit, or changed by another person: show the loan as the server holds it
        if (r?.conflict || r?.notice || r?.error) { show(r); return; }
        if (r?.rev) rev.current = r.rev;
        const f = r?.facilities;
        const o = r?.overrides;
        setState((cur) => (cur?.loan && cur.loan.reference === next.reference
          ? { ...cur, notice: undefined, loan: { ...cur.loan, ...(f ? { facilities: stamped(cur.loan.facilities, f) } : {}), ...(o ? { overrides: o } : {}) } }
          : cur));
      });
      return { ...s, loan: next };
    });
  }, [inTurn, show]);

  /** a setting the server may refuse: it is shown at once, and put back if the server says no */
  const keep = useCallback((fn: string, patch: Partial<AppState>, payload: object) => {
    setState((s) => (s ? { ...s, ...patch } : s));
    inTurn(() => call<AppState>(fn, { ref: open.current, ...payload }).then((r) => { if (r?.notice || r?.error) show(r); }));
  }, [inTurn, show]);

  const ctx: Ctx | null = useMemo(() => {
    if (!state?.loaded) return null;
    return {
      state, loan: state.loan as Loan, config: state.config, today: new Date().toISOString().slice(0, 10),
      isSample: !!state.sample,
      update, run, send,
      saveConfig: (config: GateConfig) => keep('saveConfig', { config }, { config }),
      setSettings: (settings) => keep('saveSettings', { settings }, { settings }),
      t: strings(!!state.settings.presentation),
      go: (s, n) => { setScreen(s as Screen); if (n) setObjectNo(n); },
      open: (reference, s) => {
        open.current = reference;
        setObjectNo(null);
        void send('getState').then(() => setScreen(s as Screen));
      },
    };
  }, [state, update, run, send, keep]);

  if (failed) return <div className="shell"><div className="panel err"><h2>Could not load</h2><p>{failed}</p><button onClick={() => { setFailed(null); reload(); }}>Try again</button></div></div>;
  if (!state) return <div className="shell"><p className="muted">Loading</p></div>;

  const quiet = !!state.settings.presentation;
  if (!ctx) {
    return (
      <div className="shell first">
        <h1 className="brand big">Loan Home</h1>
        <p className="lead">A museum loan that comes home with every mark accounted for.</p>
        <div className="firstbtns">
          <button className="primary" onClick={() => run('loadSample')}>{strings(quiet).loadSample}</button>
        </div>
        <details className="fold more own">
          <summary>Or start your own loan</summary>
          <div className="firstbtns">
            <label className="field">Name of your museum<input value={museum} onChange={(e) => setMuseum(e.target.value)} /></label>
            <button onClick={() => run('startEmpty', { museum })}>Start a loan</button>
          </div>
        </details>
        {state.notice && <p className="errline">{plain(state.notice, quiet)}</p>}
        {state.message && <p className="ok">{plain(state.message, quiet)}</p>}
        <p className="muted">{strings(quiet).firstRunNote}</p>
        <ol className="path">
          <li>Photograph each object before it leaves and mark what is already there.</li>
          <li>On its return, check the same marks against a new photograph.</li>
          <li>Close the loan when the count of open marks is zero.</li>
        </ol>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <h1 className="brand">Loan Home</h1>
        <span className="museum">{state.meta?.museum}</span>
        <nav>{TABS.map(([k, label]) => <button key={k} className={screen === k ? 'tab on' : 'tab'} onClick={() => setScreen(k)}>{label}</button>)}</nav>
        {state.loans.length > 1 && screen !== 'board' && screen !== 'settings' && (
          <label className="which">Loan <select value={ctx.loan?.reference ?? ''} onChange={(e) => ctx.open(e.target.value, screen)}>{state.loans.map((l) => <option key={l.reference} value={l.reference}>{l.reference}{l.borrower ? `, ${l.borrower}` : ''}</option>)}</select></label>
        )}
      </header>
      <main>
        {state.notice && <p className="errline">{plain(state.notice, quiet)}</p>}
        {state.message && screen === 'board' && <p className="ok">{plain(state.message, quiet)}</p>}
        {!state.viewer.owner && state.fairUse.ok && <p className="muted">{plain('You can look at this loan. A Jira admin, or a person an admin named, changes it.', quiet)}</p>}
        {screen === 'settings' ? <SettingsScreen ctx={ctx} /> : !ctx.loan ? (
          <div className="panel empty">
            <h2>No loans yet</h2>
            {state.viewer.owner && <div className="row"><button className="primary" onClick={() => run('startEmpty')}>Start a loan</button><button onClick={() => run('loadSample')}>{ctx.t.loadSample}</button></div>}
          </div>
        ) : (
          <div key={ctx.loan.reference}>
            {ctx.loan.status === 'closed' && screen !== 'board' && <p className="locked">{plain('This loan is closed and its record is locked. A Jira admin can open it again on the Loan file.', quiet)}</p>}
            {screen === 'board' && <Board ctx={ctx} />}
            {screen === 'loan' && <LoanFile ctx={ctx} />}
            {screen === 'object' && <ObjectScreen ctx={lockedWhenClosed(ctx)} number={objectNo} setNumber={setObjectNo} />}
            {screen === 'return' && <ReturnScreen ctx={lockedWhenClosed(ctx)} number={objectNo} setNumber={setObjectNo} />}
            {screen === 'packet' && <PacketScreen ctx={ctx} />}
          </div>
        )}
      </main>
    </div>
  );
}
