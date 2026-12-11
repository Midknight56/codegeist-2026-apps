import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plain, strings, type Build, type GameRecord } from '@cg/engine-made-by';
import { call, type AppState } from './backend';
import { AssetsScreen } from './Assets';
import { GateScreen } from './Gate';
import { OutputsScreen } from './Outputs';
import { RollScreen } from './Roll';
import { MyCredit } from './MyCredit';
import { SettingsScreen } from './Settings';
import type { Ctx } from './ctx';

type Tab = 'gate' | 'assets' | 'roll' | 'credit' | 'outputs' | 'settings';
const TABS: [Tab, string][] = [['gate', 'The gate'], ['assets', 'Assets'], ['roll', 'The roll'], ['credit', 'My credit'], ['outputs', 'Outputs'], ['settings', 'Settings']];
const DEFAULT_SPAN = { from: '2000-01-01', to: '2100-12-31' };

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('gate');
  /** the filter a fix button on the gate asks the Assets screen for */
  const [wanted, setWanted] = useState('all');
  const [buildName, setBuildName] = useState<string>('');
  const [game, setGame] = useState('');
  // saves go one after another, and each names the number of the copy it was made from
  const rev = useRef<number | undefined>(undefined);
  /** the game on screen */
  const open = useRef<string | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const show = useCallback((s: AppState) => { rev.current = s.record?.rev; open.current = s.gameId ?? undefined; setState(s); }, []);
  const next = useCallback((job: () => Promise<unknown>) => {
    const done = queue.current.then(job).catch((e) => setFailed(String(e?.message ?? e)));
    queue.current = done;
    return done as Promise<void>;
  }, []);

  const reload = useCallback(() => {
    next(() => call('getState', { gameId: open.current }).then(show));
  }, [next, show]);
  useEffect(reload, [reload]);

  const run = (fn: string, payload?: object) => next(() => call(fn, { gameId: open.current, ...payload }).then((s) => { show(s); setBuildName(''); if (fn === 'loadSample' || fn === 'startEmpty') setTab('gate'); }));
  const switchTo = (gameId: string) => { open.current = gameId; setBuildName(''); void next(() => call('getState', { gameId }).then(show)); };

  const record = state?.record ?? null;
  const update = useCallback((fn: (r: GameRecord) => GameRecord) => {
    setState((s) => {
      if (!s?.record) return s;
      if (!s.viewer.owner) return s.fairUse.ok ? { ...s, notice: 'Only a Jira admin, or a person an admin named, can do that. Nothing was changed.' } : s;
      const changed = fn(s.record);
      const gameId = open.current;
      next(async () => {
        const r = await call<AppState & { ok?: boolean; rev?: number }>('saveRecord', { gameId, record: changed, base: rev.current });
        if (r.ok) { rev.current = r.rev; return; }
        // refused or out of date: show the record as it is stored, with the reason
        if (r.record !== undefined) show(r);
      });
      return { ...s, record: changed, notice: undefined };
    });
  }, [next, show]);

  const ctx: Ctx | null = useMemo(() => {
    if (!state || !record) return null;
    const names = record.builds.map((b) => b.name);
    const name = buildName && names.includes(buildName) ? buildName : names[names.length - 1] ?? '';
    const build: Build | undefined = record.builds.find((b) => b.name === name);
    return {
      record, update, span: record.span ?? DEFAULT_SPAN, today: new Date().toISOString().slice(0, 10),
      build, buildName: name, setBuildName, isSample: !!state.sample, state, reload, run,
      gameId: state.gameId ?? undefined, go: (to: string, filter?: string) => { setWanted(filter ?? 'all'); setTab(to as Tab); },
      t: strings(!!state.settings.presentation),
      setSettings: (settings) => { setState((st) => (st ? { ...st, settings } : st)); next(() => call<AppState>('saveSettings', { gameId: open.current, settings }).then((r) => { if (r?.notice) show(r); })); },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, record, buildName, update, reload]);

  if (failed) return <div className="shell"><div className="panel err"><h2>Could not load</h2><p>{failed}</p><button onClick={() => { setFailed(null); reload(); }}>Try again</button></div></div>;
  if (!state) return <div className="shell"><p className="muted">Loading</p></div>;

  if (!ctx) {
    return (
      <div className="shell first">
        <h1 className="title">Made By</h1>
        <p className="lead">Before a game ships: who made it, what was made with AI, and what must be credited.</p>
        <div className="firstbtns">
          <button className="gold" onClick={() => run('loadSample')}>{strings(!!state.settings.presentation).loadSample}</button>
        </div>
        <div className="firstbtns">
          <label className="field">Name of the game<input value={game} onChange={(e) => setGame(e.target.value)} /></label>
          <button onClick={() => run('startEmpty', { game })}>Start with my project</button>
        </div>
        {state.message && <p className="ok">{plain(state.message, !!state.settings.presentation)}</p>}
        {state.notice && <p className="errline">{plain(state.notice, !!state.settings.presentation)}</p>}
        <p className="muted">{strings(!!state.settings.presentation).firstRunNote}</p>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <h1 className="title small">Made By</h1>
        {state.games.length > 1
          ? <select className="game" aria-label="Game" value={state.gameId ?? ''} onChange={(e) => switchTo(e.target.value)}>{state.games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          : <span className="game">{ctx.record.game}</span>}
        <nav>
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'tab on' : 'tab'} onClick={() => { setWanted('all'); setTab(k); }}>{label}</button>
          ))}
        </nav>
      </header>
      <main key={state.gameId ?? ''}>
        {state.notice && <p className="errline">{plain(state.notice, !!state.settings.presentation)}</p>}
        {!state.viewer.owner && state.fairUse.ok && <p className="muted">{plain('You can look at this record. A Jira admin, or a person an admin named, changes it. Set your own credit on the My credit screen.', !!state.settings.presentation)}</p>}
        {tab === 'gate' && <GateScreen ctx={ctx} />}
        {tab === 'assets' && <AssetsScreen ctx={ctx} start={wanted} />}
        {tab === 'roll' && <RollScreen ctx={ctx} />}
        {tab === 'credit' && <MyCredit ctx={ctx} />}
        {tab === 'outputs' && <OutputsScreen ctx={ctx} />}
        {tab === 'settings' && <SettingsScreen ctx={ctx} />}
      </main>
    </div>
  );
}
