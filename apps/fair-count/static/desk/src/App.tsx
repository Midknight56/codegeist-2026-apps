import { FirstExample, PublicExample } from './example';
import { rulesFor } from '@cg/engine-fair-count';
import { overOnly } from './model';
import { restore } from '@cg/engine-fair-count';
import { earlierOf, nextStepLines } from './model';
import { trendOf, TREND_RULE } from '@cg/engine-fair-count';
import { checkNote } from '@cg/engine-fair-count';
import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { plural } from '@cg/kit';
import { fieldWords, standsAfterMany, FIELD_CHOICES, describeField, cellJql, type FieldKind } from '@cg/engine-fair-count';
import { call } from './api';
import { useScrub } from './scrub';
import { openProjectPage } from './open';
import {
  fromServer, tableOf, analyse, blame, blameSentence, cellSentence, verdictWords, one, cellKey, newSignals, updateBook, markWorkItem, dismiss, DEFAULT_SETTINGS,
  SAMPLE_APP, P, setPresentation, isPresentation, writingLine, EVANS_2001, recallView, rememberView, isOld, settingsProblem,
  type AppState, type Cell, type CountTable, type Counted, type Settings, type FieldSpec,
} from './model';

type Tab = 'bars' | 'map' | 'signals' | 'unsorted' | 'method' | 'public' | 'settings';
const TABS: [Tab, string][] = [['bars', 'Two bars'], ['map', 'Heat map'], ['signals', 'New since last time'], ['public', 'Public trackers'], ['unsorted', 'Unsorted tickets'], ['method', 'Method'], ['settings', 'Settings']];
const today = () => new Date().toISOString().slice(0, 10);
const FIRST: Tab[] = ['bars', 'map', 'signals', 'public'];

/** The three screens that answer the question, and the rest behind "More". */
export function Tabs({ tab, setTab, fresh }: { tab: Tab; setTab: (t: Tab) => void; fresh: number }) {
  const [more, setMore] = useState(false);
  const all = more || !FIRST.includes(tab);
  return (
    <>
      {TABS.filter(([id]) => all || FIRST.includes(id)).map(([id, label]) => <button key={id} className={tab === id ? 'tab on' : 'tab'} onClick={() => setTab(id)}>{label}{id === 'signals' && fresh > 0 ? <span className="dot">{fresh}</span> : null}</button>)}
      {!all && <button className="tab" onClick={() => setMore(true)}>More</button>}
    </>
  );
}
const empty: AppState = { settings: DEFAULT_SETTINGS, book: {}, counted: null, ledger: null, sample: null, project: null };

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>('bars');
  const [open, setOpen] = useState<Cell | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const [noProject, setNoProject] = useState(false);
  const stateRef = useRef<AppState | null>(null);
  stateRef.current = state;
  const auto = useRef(false);
  const refresh = useCallback(async () => {
    const s = await call<{ state: any }>('getState');
    // the page in the main menu has no project: it offers to make one for a site that has none
    if (!s.ok && s.error === 'Open Fair Count from a project.') { setNoProject(true); setState(empty); return; }
    if (!s.ok) { setError(s.error); setState(empty); return; }
    if ((s.state as { autoload?: boolean })?.autoload) auto.current = true;
    setError(null);
    const next = fromServer(s.state);
    setState({ ...next, settings: { ...next.settings, ...recallView() } });
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  // shown at once; when the server refuses, the screen goes back to what is stored and says why
  const update = useCallback((patch: Partial<Pick<AppState, 'settings' | 'book'>>) => {
    setState((cur) => ({ ...(cur as AppState), ...patch }));
    // a person who may not set up the project looks around; nothing of the project changes
    if (patch.settings && stateRef.current?.canAdmin === false) { const { book } = patch; if (!book) return Promise.resolve(false); }
    return (async () => {
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'settings' && stateRef.current?.canAdmin === false) continue;
        // the kind on screen and the view switch are this browser's own
        const sent = k === 'settings' ? { ...(v as object), kind: undefined, presentation: undefined } : v;
        const r = await call('save', { name: k, value: sent });
        if (!r.ok) { await refresh(); setError(`Not saved. ${r.error}`); return false; }
      }
      return true;
    })();
  }, [refresh]);

  const table: CountTable | null = state ? tableOf(state) : null;
  const rules = useMemo(() => rulesFor(state?.settings ?? {}), [state?.settings.floor, state?.settings.strict]); // eslint-disable-line react-hooks/exhaustive-deps
  const cells = useMemo(() => (table ? analyse(table, rules) : []), [table, rules]);

  const useSample = () => {
    if ((state as AppState).canAdmin === false) rememberView({ source: 'sample' });
    return update({ settings: { ...(state as AppState).settings, source: 'sample', started: true } });
  };
  useEffect(() => {
    if (state && auto.current) { auto.current = false; useSample(); }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const useOwn = async () => {
    if ((state as AppState).canAdmin === false) rememberView({ source: 'jira' });
    await update({ settings: { ...(state as AppState).settings, source: 'jira', started: true } });
    await countNow();
  };
  const countNow = async (silent = false) => {
    if (!silent) setBusy('Counting the tickets.');
    const r = await call<{ counted: Counted }>('count');
    setBusy(null);
    if (!r.ok) { setError(`Could not read tickets: ${r.error}`); return; }
    setError(null);
    setState((cur) => (cur ? { ...cur, counted: r.counted } : cur));
  };
  // a count that is a day old is made again by itself, once for each visit
  const recounted = useRef(false);
  useEffect(() => {
    if (recounted.current || !state?.settings.started || state.settings.source !== 'jira' || !state.counted || !isOld(state.counted.countedAt)) return;
    recounted.current = true;
    void countNow(true);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const writeSample = async () => {
    let made = 0;
    let total = 424;
    for (let i = 0; i < 12; i++) {
      setBusy(writingLine(made, total));
      const r = await call<{ made: number; total: number; done: boolean }>('sampleStep');
      if (!r.ok) { setBusy(null); setError(`Could not write the sample: ${r.error}`); await refresh(); return; }
      made = r.made;
      total = r.total;
      if (r.done) break;
    }
    await update({ settings: { ...(state as AppState).settings, source: 'jira', started: true } });
    await new Promise((r) => setTimeout(r, 3000)); // the search index lags a little behind writes
    await countNow();
    await refresh();
  };
  const removeSample = async (forget = false) => {
    setProblem(null);
    let last: any;
    for (let i = 0; i < 12; i++) {
      setBusy(`Removing the sample${last ? ` (${last.left} left)` : ''}.`);
      last = await call<any>('removeStep', forget ? { forget: true } : undefined);
      if (!last.ok) { setBusy(null); setError(last.error); setProblem(last.error); return; }
      if (last.done || last.failed?.length) break;
    }
    setBusy(null);
    if (last?.hint) setProblem(`${last.failed[0] ?? ''}. ${last.hint}`);
    if (last?.forgot) setNotice('The sample is out of the app. Its work items stay in Jira.');
    else if (last?.done) setNotice(`Removed ${[last.removedVersions ? plural(last.removedVersions, 'version') : '', plural(last.removedIssues, 'work item')].filter(Boolean).join(', ')}. Nothing else was touched.${last.sampleProject === 'removed' ? ' The starter project held nothing else and is moved to Jira\'s trash.' : last.sampleProject === 'kept' ? ' The starter project is kept: it holds work items the sample did not make.' : last.sampleProject === 'kept-admin' ? ' The starter project is kept: only a Jira administrator may remove a project.' : ''}`);
    setOpen(null);
    // the project is gone: there is nothing left to read
    if (last?.sampleProject === 'removed') { setNoProject(true); return; }
    await refresh();
    update({ settings: { ...(stateRef.current ?? (state as AppState)).settings, source: 'sample' } });
    setState((cur) => (cur ? { ...cur, counted: null } : cur));
  };
  const openItem = async (c: Cell) => {
    const key = cellKey(c.row, c.col);
    const r = await call<{ workItem: string }>('createSignalItem', { sample: (state as AppState).settings.source === 'sample', cell: key, summary: `Look at ${c.col} in ${c.row}: ${verdictWords(c)}`, description: cellSentence(c, { row: fieldWords((state as AppState).settings.row).many, col: c.col }, rules.floor) });
    if (!r.ok) { setError(r.error); return; }
    const s = state as AppState;
    // the server kept it already: only the screen changes
    setState({ ...s, book: markWorkItem({ ...s.book, [key]: s.book[key] ?? { state: 'known', since: today() } }, key, r.workItem) });
  };

  setPresentation(!!state?.settings.presentation);
  if (!state) return <Shell><p className="muted">Loading Fair Count.</p></Shell>;
  if (noProject) return <Shell>{notice && <div className="banner ok">{notice}</div>}<Start /></Shell>;
  const first = !state.settings.started;
  const words = { row: fieldWords(state.settings.row), col: fieldWords(state.settings.col) };
  const kinds = table?.cols ?? [];
  const kind = state.settings.kind && kinds.includes(state.settings.kind) ? state.settings.kind : (cells.find((c) => c.state === 'hot')?.col ?? kinds[0]);

  return (
    <Shell presentation={!!state.settings.presentation}>
      {busy && <div className="banner">{busy}</div>}
      {state.fairUse && !state.fairUse.ok && <div className="banner bad" role="alert">{state.fairUse.message}</div>}
      {error && <div className="banner bad" role="alert">{error} <button className="link" onClick={() => void refresh()}>Retry</button></div>}
      {notice && <div className="banner ok">{notice} <button className="link" onClick={() => setNotice(null)}>Close</button></div>}
      {first ? (
        <section className="card first">
          <h2>Which release truly has more of a problem?</h2>
          <p>A plain count of tickets blames your biggest release. Fair Count divides by share, so a release shows hot only when it has more of one problem than its share.</p>
          <p className="muted">It reads two fields of your tickets, counts them, and keeps only the table of counts.</p>
          <div className="row">
            <button className="primary" onClick={useSample}>Load the starter data</button>
            <button onClick={() => void useOwn()}>Use my own project</button>
          </div>
          <FirstExample />
          {!isPresentation() && <p className="muted">The sample is {SAMPLE_APP}, a made up phone app with 424 support tickets in three releases and six kinds of problem. It shows at once. One more button writes the tickets into this project.</p>}
        </section>
      ) : (
        <>
          <nav className="tabs" aria-label="Fair Count">
            <Tabs tab={tab} setTab={setTab} fresh={newSignals(state.book, cells).length} />
          </nav>
          {state.settings.source === 'sample' && !isPresentation() && (
            <div className="banner">Showing the sample from data inside the app. <button className="link" disabled={!!busy || state.canAdmin === false} onClick={() => void writeSample()}>Write the 424 tickets into this project</button> to see the same result on real tickets.{state.canAdmin === false ? ' Only an administrator of the project may write them.' : ''}</div>
          )}
          {!table && <section className="card"><p className="muted">No count yet. <button className="primary" onClick={() => void countNow()}>Count the tickets</button></p></section>}
          {table && tab === 'bars' && <Bars table={table} rules={rules} kind={kind} kinds={kinds} setKind={(k) => { rememberView({ kind: k }); setState({ ...state, settings: { ...state.settings, kind: k } }); }} onOpen={setOpen} cells={cells} counted={state.settings.source === 'jira' ? state.counted : null} onSettings={() => setTab('settings')} words={words} />}
          {table && tab === 'map' && <HeatMap table={table} cells={cells} state={state} onOpen={setOpen} onCount={() => void countNow()} />}
          {tab === 'signals' && <Signals state={state} cells={cells} update={update} openItem={openItem} onOpen={setOpen} writeSample={() => void writeSample()} canWrite={!busy && state.canAdmin !== false} />}
          {tab === 'unsorted' && <Unsorted state={state} table={table} words={words} />}
          {tab === 'method' && <Method cell={cells.find((c) => c.state === 'hot') ?? cells[0]} rules={rules} words={words} />}
          {tab === 'public' && <PublicExample />}
          {tab === 'settings' && <SettingsView state={state} update={update} onRemove={() => void removeSample()} onForget={() => void removeSample(true)} problem={problem} busy={!!busy} onCount={() => { setTab('bars'); void countNow(); }} />}
          {open && <div className="scrim" onClick={() => setOpen(null)} />}
          {open && <CellPage cell={open} cells={cells} state={state} close={() => setOpen(null)} openItem={openItem} writeSample={() => void writeSample()} canWrite={!busy && state.canAdmin !== false} />}
        </>
      )}
    </Shell>
  );
}

function Shell({ children, presentation }: { children: React.ReactNode; presentation?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrub(ref, !!presentation, P);
  return (
    <div className="shell" key={String(!!presentation)} ref={ref}>
      <header className="top"><h1>Fair Count</h1><span className="tag">See which release truly has more of a problem, not which release is biggest.</span></header>
      {children}
    </div>
  );
}

type Words = { row: { one: string; many: string }; col: { one: string; many: string } };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// ---------- 2. the two bars ----------
export function Bars({ table, rules, kind, kinds, setKind, onOpen, cells, counted, onSettings, words }: { table: CountTable; rules: typeof EVANS_2001; kind: string; kinds: string[]; setKind: (k: string) => void; onOpen: (c: Cell) => void; cells: Cell[]; counted: Counted | null; onSettings: () => void; words: Words }) {
  const mine = cells.filter((c) => c.col === kind);
  const maxA = Math.max(1, ...mine.map((c) => c.a));
  const maxShare = Math.max(0.0001, ...mine.map((c) => (c.rowTotal ? c.a / c.rowTotal : 0)));
  const b = blame(table, kind, rules);
  if (!kinds.length) {
    const read = counted?.read ?? 0;
    return (
      <section className="card">
        <p>{read ? `${plural(read, 'ticket')} read in this window, and none of them have both fields.` : 'No tickets in this window.'}</p>
        {read > 0 && <p className="muted">Fair Count needs a value in both: by default a fix version, and a label that starts with "kind-". Your team may use components or another field instead.</p>}
        <button className="primary" onClick={onSettings}>Choose the fields</button>
      </section>
    );
  }
  return (
    <section>
      <div className="row"><label className="inline">{cap(words.col.one)} <select value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map((k) => <option key={k} value={k}>{k}</option>)}</select></label></div>
      <p className="headline" role="status">{blameSentence(table, kind, rules, words.row.one)}</p>
      <div className="twobars">
        <div className="bars"><h3>By count</h3>
          {mine.map((c) => (
            <button key={c.row} className={`bar ${b.byCount?.row === c.row ? 'blamed' : ''}`} onClick={() => onOpen(c)} title={`${c.a} tickets`}>
              <span className="name">{c.row}</span><span className="track"><span className="fill" style={{ width: `${(c.a / maxA) * 100}%` }} /></span><span className="val">{c.a}</span>
            </button>
          ))}
        </div>
        <div className="bars"><h3>By share</h3>
          {mine.map((c) => {
            const share = c.rowTotal ? c.a / c.rowTotal : 0;
            return (
              <button key={c.row} className={`bar ${b.byShare?.row === c.row ? 'blamed' : ''} ${c.state === 'hot' ? 'hot' : ''}`} onClick={() => onOpen(c)} title={`${c.a} of ${c.rowTotal}`}>
                <span className="name">{c.row}<small className="total">{c.rowTotal}</small></span><span className="track"><span className="fill" style={{ width: `${(share / maxShare) * 100}%` }} /></span>
                <span className="val">{c.state === 'too_few' ? 'too few' : c.ratio === null ? (c.state === 'only_here' ? 'only here' : '') : `${one(c.ratio)}×`}<small className="percent"> {Math.round(share * 100)}%</small></span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="muted small">Share = tickets with this {words.col.one} divided by all tickets of that {words.row.one}. The number at the right is that share compared with the share in the other {words.row.many}.</p>
    </section>
  );
}

// ---------- 3. heat map ----------
export function HeatMap({ table, cells, state, onOpen, onCount }: { table: CountTable; cells: Cell[]; state: AppState; onOpen: (c: Cell) => void; onCount: () => void }) {
  const find = (r: string, c: string) => cells.find((x) => x.row === r && x.col === c)!;
  const hot = cells.filter((c) => c.state === 'hot' || c.state === 'only_here').length;
  const rows = fieldWords(state.settings.row);
  const [only, setOnly] = useState(false);
  const shown = only ? overOnly(table.rows, table.cols, cells) : table;
  const testedAt = state.settings.source === 'jira' && state.counted ? `Counted ${state.counted.countedAt.slice(0, 16).replace('T', ' ')}. ` : '';
  return (
    <section>
      <div className="row between">
        <span>{testedAt}{plural(table.used, 'ticket')} used. {plural(hot, 'cell')} above its fair share.</span>
        {state.settings.source === 'jira' && <button onClick={onCount}>Count again</button>}
      </div>
      {(table.leftOut.noRow > 0 || table.leftOut.noCol > 0) && <p className="muted">{plural(table.leftOut.noRow, 'ticket')} with no {describeField(state.settings.row).toLowerCase()} and {plural(table.leftOut.noCol, 'ticket')} with no {fieldWords(state.settings.col).one} are left out.</p>}
      {state.counted?.capped && state.settings.source === 'jira' && <div className="banner bad">There were more tickets than could be read at once. The newest {state.counted.read.toLocaleString('en-US')} were counted. A shorter window reads them all.</div>}
      {hot > 0 && <label className="inline small"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Only what is above its fair share</label>}
      <p className="legend"><span><i className="sw over"></i> Above its fair share</span><span><i className="sw few"></i> Too few to tell</span><span><i className="sw plain"></i> Not above its fair share</span></p>
      <div className="scroll"><table className="heat">
        <thead><tr><th></th>{shown.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{shown.rows.map((r) => (
          <tr key={r}><th>{r}<small className="total">{find(r, table.cols[0])?.rowTotal ?? 0} tickets</small></th>{shown.cols.map((c) => {
            const cell = find(r, c);
            const over = cell.state === 'hot' || cell.state === 'only_here';
            // teal, but not once every cell tested with it is allowed for: said on the map, not only on the cell page
            const cls = over ? (standsAfterMany(cells, cell) ? 'hotcell' : 'hotcell chance') : cell.state === 'too_few' ? 'few' : '';
            return (
              <td key={c} className={cls}>
                <button className="cellbtn" onClick={() => onOpen(cell)} title={cellSentence(cell, { row: rows.many, col: cell.col }, state.settings.floor ?? 3)} aria-label={`${c} in ${r}: ${verdictWords(cell)}`}>
                <div className="ratio">{cell.state === 'too_few' ? 'too few' : cell.state === 'only_here' ? 'only here' : cell.state === 'no_comparison' ? 'n/a' : cell.ratio === null ? 'only here' : `${one(cell.ratio)}×`}</div>
                <div className="n">{cell.a}{cls === 'hotcell chance' && <span className="small"> may be chance</span>}</div>
                </button>
              </td>
            );
          })}</tr>
        ))}</tbody>
      </table></div>
      <p className="muted small">Each cell: how many times as common it is here as in the other {rows.many}, and the tickets behind it. Teal: above its fair share. Hatched: under {Math.max(EVANS_2001.floor, state.settings.floor ?? 3)} tickets, too few to tell. So many cells are looked at that a few teal ones can be luck. Those are marked "may be chance"; the cell page shows the working.</p>
    </section>
  );
}

// ---------- 4. the cell page ----------
/** A small line of the ratio over the counts that were kept, with the line at 1 (the same share as everywhere else). */
export function Spark({ points }: { points: number[] }) {
  const top = Math.max(2, ...points);
  const x = (i: number) => 44 + (i * 200) / Math.max(1, points.length - 1);
  const y = (v: number) => 92 - (v / top) * 72;
  return (
    <svg className="spark" viewBox="0 0 280 124" role="img" aria-label={`Ratio at each count, oldest first: ${points.map((p) => one(p)).join(', ')}`}>
      <text x="2" y="12" className="axis">ratio</text>
      <text x="38" y={y(top) + 4} textAnchor="end" className="axis">{one(top)}×</text>
      <text x="38" y={y(1) + 4} textAnchor="end" className="axis">1×</text>
      <line x1="44" x2="250" y1={y(1)} y2={y(1)} className="one" />
      <polyline points={points.map((p, i) => `${x(i)},${y(p)}`).join(' ')} />
      {points.map((p, i) => <g key={i}><circle cx={x(i)} cy={y(p)} r={i === points.length - 1 ? 3.5 : 2.5} /><text x={x(i)} y={y(p) - 7} textAnchor="middle" className="val">{one(p)}</text></g>)}
      <text x="44" y="114" className="axis">oldest count</text>
      <text x="250" y="114" textAnchor="end" className="axis">now</text>
      <text x="44" y="123" className="axis legend1">1× is the same share as elsewhere</text>
    </svg>
  );
}

/** `real`: a cell of a public tracker. It has no work item and no owner to look up, and its tickets are the tracker's own. */
export function CellPage({ cell, cells, state, close, openItem, real, writeSample, canWrite }: { cell: Cell; cells: Cell[]; state: AppState; close: () => void; openItem: (c: Cell) => void; writeSample?: () => void; canWrite?: boolean; real?: { project: string; earlier: { on: string; ratio: number | null }[] } }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);
  const key = cellKey(cell.row, cell.col);
  const rec = state.book[key];
  const rows = fieldWords(state.settings.row);
  const earlier = real ? real.earlier : earlierOf(state.counted, cell);
  const trend = (real || state.settings.source === 'jira') ? trendOf(earlier, cell.ratio, cell.state === 'hot') : null;
  const apache = real ? `https://issues.apache.org/jira/issues/?jql=${encodeURIComponent(`project = ${real.project} AND issuetype = Bug AND affectedVersion = "${cell.row}" AND component = "${cell.col}" AND created >= "2022-12-08" AND created < "2026-12-08"`)}` : '';
  return (
    <aside className="card detail" aria-label="Cell page">
      <div className="row between"><h3>{cell.col} in {cell.row}</h3><button onClick={close}>Close</button></div>
      <p className={`bigline ${cell.state}`}>{verdictWords(cell)}</p>
      <p>{cellSentence(cell, { row: rows.many, col: cell.col }, state.settings.floor ?? 3)}</p>
      {(cell.state === 'hot' || cell.state === 'only_here') && <p className="next">What to do next: {nextStepLines(cell, cells).join(' ')} Read the {cell.a} tickets behind this number{real ? ' on the public tracker.' : ', then give one work item to the team that owns them.'}{!real && state.settings.source === 'jira' && state.project && <> The search that finds them: <code className="jql">{cellJql(state.project.key, state.settings.row, cell.row, state.settings.col, cell.col, { types: state.counted?.types, windowDays: state.counted?.windowDays, rowLabels: state.counted?.labels?.rows?.[cell.row], colLabels: state.counted?.labels?.cols?.[cell.col] })}</code></>}</p>}
      <details className="working">
      <summary>Show the working</summary>
      <table className="grid">
        <tbody>
          <tr><th>a</th><td className="digits">{cell.a}</td><td>tickets in {cell.row} that are {cell.col}</td></tr>
          <tr><th>c</th><td className="digits">{cell.c}</td><td>tickets in {cell.row} that are something else</td></tr>
          <tr><th>b</th><td className="digits">{cell.b}</td><td>{cell.col} tickets in the other {rows.many}</td></tr>
          <tr><th>d</th><td className="digits">{cell.d}</td><td>other tickets in the other {rows.many}</td></tr>
        </tbody>
      </table>
      <table className="grid">
        <tbody>
          <tr><th>Ratio</th><td className="digits">{cell.ratio === null ? '' : one(cell.ratio)}</td><td>(a / (a + c)) / (b / (b + d))</td></tr>
          <tr><th>Range (95%)</th><td className="digits">{cell.range ? `${one(cell.range.low)} to ${one(cell.range.high)}` : ''}</td><td>the ratio could truly be anywhere in this range</td></tr>
          <tr><th>Chi squared</th><td className="digits">{cell.chi === null ? '' : one(cell.chi)}</td><td>a score for how unlikely a gap this big is to be luck (Yates correction: careful with small counts)</td></tr>
          <tr><th>The test</th><td colSpan={2}>above its fair share when a ≥ {state.settings.floor}, ratio ≥ {EVANS_2001.minRatio} and chi squared ≥ {EVANS_2001.minChi}{state.settings.strict ? ', and the lower end of the range above 1' : ''}. {cell.state === 'hot' ? (state.settings.strict ? 'All four hold.' : 'All three hold.') : cell.state === 'too_few' ? `Only ${cell.a} tickets.` : cell.state === 'only_here' ? 'No ticket of this kind elsewhere.' : 'At least one does not hold.'}</td></tr>
        </tbody>
      </table>
      </details>
      {trend && (
        <div className="trend">
          <Spark points={trend.points} />
          <p className="small"><strong>{trend.state === 'rising' ? 'Rising.' : trend.state === 'falling' ? 'Falling.' : 'Steady.'}</strong> {trend.points.map((p) => `${one(p)}×`).join(', ')} over the last {trend.points.length} counts (oldest first, now last). {trend.state === 'rising' ? TREND_RULE : 'A count with too few tickets is left out.'}</p>
        </div>
      )}
      {!real && state.settings.source === 'jira' && !trend && earlier.length > 0 && <p className="small">At earlier counts: {earlier.map((e) => (e.ratio === null ? 'too few' : `${one(e.ratio)}×`) + ` on ${e.on}`).join(', ')}. Now {cell.ratio === null ? 'only here' : `${one(cell.ratio)}×`}.</p>}
      {(cell.state === 'hot' || cell.state === 'only_here') && <p className="small">{standsAfterMany(cells, cell) ? 'It still stands when all the cells tested with it are allowed for.' : 'With so many cells tested at once, this one could be chance.'}</p>}
      <p className="muted small">The tickets behind this cell: {cell.a}.{' '}
        {real
          ? <a href={apache} onClick={(e) => void openPath(e, apache)}>Open these {cell.a} bugs on {real.project}</a>
          : state.settings.source === 'jira' && state.project
          ? <a href={`/issues/?jql=${encodeURIComponent(cellJql(state.project.key, state.settings.row, cell.row, state.settings.col, cell.col, { types: state.counted?.types, windowDays: state.counted?.windowDays, rowLabels: state.counted?.labels?.rows?.[cell.row], colLabels: state.counted?.labels?.cols?.[cell.col] }))}`} onClick={(e) => void openPath(e, `/issues/?jql=${encodeURIComponent(cellJql(state.project!.key, state.settings.row, cell.row, state.settings.col, cell.col, { types: state.counted?.types, windowDays: state.counted?.windowDays, rowLabels: state.counted?.labels?.rows?.[cell.row], colLabels: state.counted?.labels?.cols?.[cell.col] }))}`)}>Open these tickets</a>
          : state.settings.source === 'sample' ? '' : `A link to them appears when the count is read from your own tickets (${describeField(state.settings.row)} ${cell.row}, ${describeField(state.settings.col)} ${cell.col}).`}
      </p>
      {!real && state.settings.source === 'jira' && <Owners key={key} release={cell.row} kind={cell.col} />}
      {!real && <div className="row">
        {(cell.state === 'hot' || cell.state === 'only_here') && (rec?.workItem ? <WorkLink itemKey={rec.workItem} /> : state.settings.source === 'sample' ? <div className="workitem-preview"><button className="primary" onClick={() => openItem(cell)}>Open a work item for the owning team</button><p className="muted small">It opens one work item in this project. It will say: <b>Look at {cell.col} in {cell.row}: {verdictWords(cell)}</b> and {cellSentence(cell, { row: rows.many, col: cell.col }, state.settings.floor)}</p></div> : <button className="primary" onClick={() => openItem(cell)}>Open a work item for the owning team</button>)}
        {rec?.workItem && <span className="muted small">For a note on the work item, ask the Fair Count agent in chat: "Write a note about {cell.col} in {cell.row}".</span>}
      </div>}
      <NoteCheck key={`note ${key}`} cell={cell} rows={[...new Set(cells.map((c) => c.row))]} />
    </aside>
  );
}

// ---------- 5. new since last time ----------
export function Signals({ state, cells, update, openItem, onOpen, writeSample, canWrite }: { state: AppState; cells: Cell[]; update: (p: any) => void; openItem: (c: Cell) => void; onOpen: (c: Cell) => void; writeSample?: () => void; canWrite?: boolean }) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const fresh = newSignals(state.book, cells);
  const hotNow = cells.filter((c) => c.state === 'hot' || c.state === 'only_here');
  const known = hotNow.filter((c) => state.book[cellKey(c.row, c.col)]);
  const record = () => update({ book: updateBook(state.book, cells, today()) });
  const asOf = state.settings.source === 'jira' && state.counted ? ` in the count of ${state.counted.countedAt.slice(0, 10)}` : '';
  if (!hotNow.length) return <section className="card"><h3>New since last time</h3><p className="muted">Nothing new{asOf}. No cell is above its fair share.</p></section>;
  return (
    <section>
      <div className="card">
        <h3>New <span className="count">{fresh.length}</span></h3>
        {fresh.length === 0 ? <p className="muted small">Nothing new.</p> : fresh.map((c) => (
          <div key={cellKey(c.row, c.col)} className="finding must">
            <strong>{c.col} in {c.row}</strong> <span className="muted">{verdictWords(c)}</span>
            <div className="row"><button className="link" onClick={() => onOpen(c)}>Open the cell</button>{state.settings.source === 'sample' ? <button className="primary" onClick={() => openItem(c)}>Open one work item</button> : <button className="primary" onClick={() => openItem(c)}>Open one work item</button>}</div>
          </div>
        ))}
        {fresh.length > 0 && <button className="link" onClick={record}>Mark these as seen</button>}
      </div>
      <div className="card">
        <h3>Known <span className="count">{known.length}</span></h3>
        {known.length === 0 ? <p className="muted small">None yet.</p> : known.map((c) => {
          const key = cellKey(c.row, c.col);
          const r = state.book[key];
          return (
            <div key={key} className="finding">
              <strong>{c.col} in {c.row}</strong> <span className="muted">{verdictWords(c)}</span> <span className="chip">{r.state}</span> {r.workItem && <WorkLink itemKey={r.workItem} />}
              <button className="link" onClick={() => onOpen(c)}>Open the cell</button>
              {!r.workItem && r.state !== 'dismissed' && state.settings.source !== 'sample' && <button className="link" onClick={() => openItem(c)}>Open one work item</button>}
              {r.dismissedReason && <span className="muted"> Dismissed: {r.dismissedReason}</span>}
              {r.state === 'dismissed' && <button className="link" onClick={() => update({ book: restore(state.book, key, today()) })}>Bring it back</button>}
              {r.state !== 'dismissed' && (
                <div className="row"><input placeholder="Reason to dismiss" value={reasons[key] ?? ''} onChange={(e) => setReasons({ ...reasons, [key]: e.target.value })} />
                  <button disabled={!(reasons[key] ?? '').trim()} title={(reasons[key] ?? '').trim() ? undefined : 'Write a reason first'} onClick={() => { const d = dismiss(state.book, key, reasons[key] ?? '', today()); if (d.ok) { update({ book: d.book }); setReasons({ ...reasons, [key]: '' }); } }}>Dismiss</button></div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------- 6. unsorted ----------
export function Unsorted({ state, table, words }: { state: AppState; table: CountTable | null; words: Words }) {
  const n = table?.leftOut.noCol ?? 0;
  if (state.settings.source === 'sample' || n === 0) return <section className="card"><h3>Unsorted tickets</h3><p className="muted">Every ticket has a {words.col.one}.</p></section>;
  return (
    <section className="card">
      <h3>Unsorted tickets <span className="count">{n}</span></h3>
      <p>These tickets have a {words.row.one} but no {words.col.one}, so they are left out of every count.</p>
      {state.counted?.unsorted.length ? (
        <>
          <p className="digits">{state.counted.unsorted.map((k) => <WorkLink key={k} itemKey={k} />)}{n > state.counted.unsorted.length ? ` and ${n - state.counted.unsorted.length} more` : ''}</p>
          <p className="muted small">{state.settings.col.kind === 'label' || state.settings.col.kind === 'component'
            ? `To sort one, ask the Fair Count agent in chat: "Which ${words.col.one} is ${state.counted.unsorted[0]}?" It adds the value only when you confirm.`
            : `Give each one a ${words.col.one} on the work item. The next count takes it in.`}</p>
        </>
      ) : <p className="muted small">Their keys are shown to people who may edit work items in this project.</p>}
    </section>
  );
}

// ---------- 7. method ----------
export function Method({ cell, rules, words }: { cell?: Cell; rules: typeof EVANS_2001; words: Words }) {
  return (
    <section className="method">
      <div className="card">
        <h3>In plain words</h3>
        <ul className="plain">
          <li>The share of a {words.row.one} is the part of its own tickets that are of one {words.col.one}. For example 19 of 64.</li>
          <li>Fair Count sets that share against the same part in the other {words.row.many}. The ratio says how many times larger it is. 4.1 means 4.1 times as often.</li>
          <li>A cell is "above its fair share" when it has enough tickets, the ratio is at least {rules.minRatio}, and the gap is unlikely to be luck.</li>
          <li>It names where a kind of problem is crowded. It does not say why.</li>
        </ul>
      </div>
      <details className="card more">
        <summary><strong>The formulas</strong></summary>
        <p>For one {words.row.one} R and one {words.col.one} K, there are four counts. a is tickets in R with K, and c is the other tickets in R. b is K in the other {words.row.many}, and d is the other tickets there.</p>
        <table className="grid"><tbody>
          <tr><th>Ratio</th><td>(a / (a + c)) / (b / (b + d))</td></tr>
          <tr><th>Chi squared, with the Yates correction</th><td>N × (|a×d − b×c| − N/2)² / ((a+b)(c+d)(a+c)(b+d)), with N = a+b+c+d</td></tr>
          <tr><th>Range (95%)</th><td>exp(ln(ratio) ± 1.96 × s), with s = √(1/a − 1/(a+c) + 1/b − 1/(b+d)). In this form the second and the fourth term are taken away; another form is also in use, and on small counts the two differ.</td></tr>
          <tr><th>Above its fair share</th><td>a ≥ {rules.floor}, ratio ≥ {rules.minRatio} and chi squared ≥ {rules.minChi}</td></tr>
        </tbody></table>
        <p className="muted small">The rule and its floor come from Evans, Waller and Davis (2001), Pharmacoepidemiology and Drug Safety 10(6): 483 to 486, which built it for reports of drug side effects. European regulators advise a higher count floor and the lower end of the range (EMA, GVP Module IX Addendum I, 2017). Here it is used on tickets. No claim is made about drugs.</p>
      </details>
      {cell && (
        <div className="card">
          <h3>A worked example with your own numbers</h3>
          <p>{cell.col} in {cell.row}: a = {cell.a}, c = {cell.c}, b = {cell.b}, d = {cell.d}.</p>
          <p>Ratio = ({cell.a} / {cell.rowTotal}) / ({cell.b} / {cell.otherTotal}) = {cell.ratio === null ? 'not shown' : one(cell.ratio)}. Chi squared = {cell.chi === null ? 'not shown' : one(cell.chi)}.{cell.range ? ` Range ${one(cell.range.low)} to ${one(cell.range.high)}.` : ''}</p>
        </div>
      )}
      <div className="card">
        <h3>Rules around the formula</h3>
        <ul className="plain">
          <li>Under {rules.floor} tickets in the cell: "too few to tell". The floor can be raised in Settings.</li>
          <li>No ticket of that {words.col.one} in the other {words.row.many} (b = 0): "seen only here". No ratio is shown. It is above its fair share when a ≥ {rules.floor} and chi squared is 4 or more.</li>
          <li>A ticket with two {words.row.many} counts once in each: the {words.row.many} then share tickets, so the test and the range read surer than they are. A ticket with no {words.row.one} or no {words.col.one} is left out, and the screen says how many.</li>
          <li>The same counting runs on any two fields.</li>
          <li>Many cells are checked at once, so some teal cells are chance. The cell page says whether a cell still stands when all of them are allowed for (Benjamini and Hochberg, 1995, at 5%). It changes no verdict.</li>
          <li>Epics, sub tasks and the work items this app opens are not counted.</li>
          <li>A {words.row.one} that is worse at everything in the same measure shows no cell above its fair share, because every share stays where it was. Look at the ticket totals beside each {words.row.one} too.</li>
        </ul>
      </div>
    </section>
  );
}

/** On a work item: how its own release and kind stand in the last count. */
export function IssuePanel() {
  const [out, setOut] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  setPresentation(!!recallView().presentation);
  useScrub(ref, !!recallView().presentation, P);
  useEffect(() => { void call<any>('getPanel').then((r) => (r.ok ? setOut(r) : setErr(r.error))); }, []);
  return (
    <div ref={ref}>
      {err ? <div className="panel"><p className="muted">{err}</p></div>
        : !out ? <div className="panel"><p className="muted">Loading.</p></div>
        : <PanelView out={out} onOpen={() => { if (out.key) void openProjectPage(out.key); }} />}
    </div>
  );
}

/** The two shares behind a cell, drawn: this release's, and every other release's together. */
function Shares({ cell }: { cell: Cell }) {
  const here = cell.rowTotal ? cell.a / cell.rowTotal : 0;
  const rest = cell.otherTotal ? cell.b / cell.otherTotal : 0;
  const most = Math.max(here, rest) || 1;
  const line = (name: string, share: number, of: string, mine: boolean) => (
    <span className="shareline"><span className="name">{name}</span><span className="track"><span className={mine ? 'fill mine' : 'fill'} style={{ width: `${Math.round((share / most) * 100)}%` }} /></span><span className="val">{of}</span></span>
  );
  return <span className="shares">{line(cell.row, here, `${cell.a} of ${cell.rowTotal}`, true)}{line('the rest', rest, `${cell.b} of ${cell.otherTotal}`, false)}</span>;
}

/** The check a note goes through before the agent may write it, run here on whatever you type. */
export function noteAnswer(cell: Cell, text: string, rows: string[]): { ok: boolean; text: string } {
  const r = checkNote(cell, text, rows.filter((x) => x !== cell.row));
  return r.ok ? { ok: true, text: 'This note passes: its numbers are the cell\'s own.' } : { ok: false, text: r.refusal.replace(/^Not saved\./, 'Refused.') };
}
export function NoteCheck({ cell, rows }: { cell: Cell; rows: string[] }) {
  const [text, setText] = useState('');
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form className="notecheck" onSubmit={(e) => { e.preventDefault(); setOut(noteAnswer(cell, text, rows)); }}>
      <label className="small">Check a note, as the agent's note is checked before it is written
        <input placeholder={`For example: ${cell.row} has 5 times the ${cell.col}`} value={text} onChange={(e) => { setText(e.target.value); setOut(null); }} />
      </label>
      <button type="submit">Check the note</button>
      {out && <p className={out.ok ? 'small' : 'small bad-text'} role="status">{out.text}</p>}
    </form>
  );
}

const OLD = 'This count is more than a day old. Open Fair Count to count again.';

export function PanelView({ out, onOpen }: { out: any; onOpen: () => void }) {
  if (!out.cells.length) return <div className="panel"><p>{out.reason}</p></div>;
  return (
    <div className="panel">
      {out.cells.map((c: Cell) => (
        <div key={`${c.row} ${c.col}`}>
          <p className={`bigline ${c.state}`}>{c.col} in {c.row}: {verdictWords(c)}</p>
          <p>{cellSentence(c, { row: out.words.row.many, col: c.col }, out.floor)}</p>
          <Shares cell={c} />
        </div>
      ))}
      <p className="muted small">Counted {String(out.countedAt).slice(0, 10)}. {isOld(out.countedAt) ? OLD : ''} <button className="link" onClick={onOpen}>Open Fair Count</button></p>
    </div>
  );
}

// ---------- on a dashboard ----------
export interface GadgetData { key?: string; cells: Cell[]; more?: number; countedAt?: string | null; reason: string | null }

export function GadgetView({ out, onOpen }: { out: GadgetData; onOpen: () => void }) {
  return (
    <div className="panel">
      {out.cells.length > 0 && (
        <ul className="plain">
          {out.cells.map((c) => <li key={`${c.row} ${c.col}`}><strong>{c.col} in {c.row}</strong>: {verdictWords(c)}<Shares cell={c} /></li>)}
        </ul>
      )}
      {!!out.more && <p className="muted small">and {out.more} more.</p>}
      {out.reason && <p>{out.reason}</p>}
      {out.countedAt && isOld(out.countedAt) && <p className="small">{OLD}</p>}
      {out.key && <p className="muted small">{out.key}{out.countedAt ? `, counted ${out.countedAt.slice(0, 10)}` : ''}. <button className="link" onClick={onOpen}>Open Fair Count</button></p>}
    </div>
  );
}

export function GadgetSetup({ projects, chosen, onSave }: { projects: { key: string; name: string }[]; chosen: string; onSave: (key: string) => void }) {
  const [key, setKey] = useState(chosen);
  return (
    <div className="panel">
      <label className="inline">Project{' '}
        <select value={key} onChange={(e) => setKey(e.target.value)}>
          <option value="">Choose a project</option>
          {projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
        </select>
      </label>
      <div className="row"><button className="primary" disabled={!key} onClick={() => onSave(key)}>Save</button></div>
    </div>
  );
}

export function Gadget({ edit, projectKey }: { edit: boolean; projectKey: string }) {
  const [out, setOut] = useState<GadgetData | null>(null);
  const [projects, setProjects] = useState<{ key: string; name: string }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  setPresentation(!!recallView().presentation);
  useScrub(ref, !!recallView().presentation, P);
  useEffect(() => {
    if (edit) void call<{ projects: { key: string; name: string }[] }>('listProjects').then((r) => (r.ok ? setProjects(r.projects) : setErr(r.error)));
    else void call<GadgetData & Record<string, unknown>>('getGadget', { projectKey }).then((r) => (r.ok ? setOut(r) : setErr(r.error)));
  }, [edit, projectKey]);
  const save = async (key: string) => {
    if (import.meta.env.VITE_MOCK) return;
    const { view } = await import('@forge/bridge');
    await view.submit({ projectKey: key });
  };
  return (
    <div ref={ref}>
      {err ? <div className="panel"><p className="muted">{err}</p></div>
        : edit ? (projects ? <GadgetSetup projects={projects} chosen={projectKey} onSave={(k) => void save(k)} /> : <div className="panel"><p className="muted">Loading.</p></div>)
        : out ? <GadgetView out={out} onOpen={() => void openProjectPage(out.key!)} /> : <div className="panel"><p className="muted">Loading.</p></div>}
    </div>
  );
}

// ---------- 8. settings ----------
function FieldPicker({ label, spec, onChange, fields }: { label: string; spec: FieldSpec; onChange: (s: FieldSpec) => void; fields: { id: string; name: string }[] }) {
  return (
    <div className="row">
      <label className="inline">{label}{' '}
        <select value={spec.kind} onChange={(e) => onChange({ kind: e.target.value as FieldKind, prefix: e.target.value === 'label' ? (spec.prefix ?? 'kind-') : undefined, id: e.target.value === 'custom' ? (spec.id ?? '') : undefined })}>
          {FIELD_CHOICES.map((f) => <option key={f.kind} value={f.kind}>{f.label}</option>)}
        </select>
      </label>
      {spec.kind === 'label' && <label className="inline">starts with <input value={spec.prefix ?? ''} onChange={(e) => onChange({ ...spec, prefix: e.target.value })} size={10} /></label>}
      {spec.kind === 'custom' && (fields.length
        ? <label className="inline">which{' '}<select value={spec.id ?? ''} onChange={(e) => onChange({ ...spec, id: e.target.value })}><option value="">Choose a field</option>{fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        : <label className="inline">field id <input value={spec.id ?? ''} placeholder="customfield_10042" onChange={(e) => onChange({ ...spec, id: e.target.value })} size={18} /></label>)}
    </div>
  );
}

export function SettingsView({ state, update, onRemove, onForget, problem, busy, onCount }: { state: AppState; update: (p: any) => Promise<boolean>; onRemove: () => void; onForget: () => void; problem: string | null; busy: boolean; onCount: () => void }) {
  const [sure, setSure] = useState(false);
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update({ settings: { ...s, ...patch } });
  const [draft, setDraft] = useState({ row: s.row, col: s.col, windowDays: s.windowDays, floor: s.floor, types: s.types ?? '', strict: !!s.strict, earliest: !!s.earliest });
  // what is stored wins again after a refused save
  useEffect(() => { setDraft({ row: s.row, col: s.col, windowDays: s.windowDays, floor: s.floor, types: s.types ?? '', strict: !!s.strict, earliest: !!s.earliest }); }, [JSON.stringify([s.row, s.col, s.windowDays, s.floor, s.types, !!s.strict, !!s.earliest])]); // eslint-disable-line react-hooks/exhaustive-deps
  const wrong = settingsProblem(draft.row, draft.col);
  const [fields, setFields] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { void call<{ fields: { id: string; name: string }[] }>('getFields').then((r) => r.ok && setFields(r.fields ?? [])); }, []);
  const save = async () => {
    const saved = await set({ ...draft, windowDays: Math.max(7, draft.windowDays || 90), floor: Math.max(3, draft.floor || 3), source: 'jira', started: true });
    // the count reads the saved settings, so it starts only when they are saved
    if (saved) onCount();
  };
  return (
    <section>
      <div className="card">
        <h3>What to count</h3>
        <p className="muted">Pick any two fields. Tickets with no value in either are left out and counted on screen. Only an administrator of the project changes these.</p>
        <FieldPicker label="Rows" spec={draft.row} fields={fields} onChange={(row) => setDraft({ ...draft, row })} />
        <FieldPicker label="Columns" spec={draft.col} fields={fields} onChange={(col) => setDraft({ ...draft, col })} />
        <div className="row"><label className="inline">Window <input type="number" min={7} style={{ width: 80 }} value={draft.windowDays} onChange={(e) => setDraft({ ...draft, windowDays: Number(e.target.value) })} /> days of tickets</label></div>
        <details className="more">
          <summary>More choices</summary>
          <div className="row"><label className="inline">Smallest cell to judge <input type="number" min={3} style={{ width: 70 }} value={draft.floor} onChange={(e) => setDraft({ ...draft, floor: Number(e.target.value) })} /> tickets</label></div>
          <p className="muted small">3 is the published rule. A higher number gives fewer chance hits.</p>
          <div className="row"><label className="inline">Only these work item types <input size={36} placeholder="all, or for example Bug, Support" value={draft.types} onChange={(e) => setDraft({ ...draft, types: e.target.value })} /></label></div>
          <div className="row"><label className="inline"><input type="checkbox" checked={draft.strict} onChange={(e) => setDraft({ ...draft, strict: e.target.checked })} /> Stricter test</label></div>
          <p className="muted small">The lower end of the 95% range must also be above 1. Fewer chance hits. Small releases show later.</p>
          <div className="row"><label className="inline"><input type="checkbox" checked={draft.earliest} onChange={(e) => setDraft({ ...draft, earliest: e.target.checked })} /> Count a ticket that names several releases once</label></div>
          <p className="muted small">It is counted in the earliest release. Off by default: then it counts in each, and releases share tickets. On 56 public Apache projects this moved the share of components where the count and the share name different releases from 28% to 21%. The link to a cell's tickets still lists every ticket that names the release.</p>
        </details>
        {wrong && <p className="bad-text" role="alert">{wrong}</p>}
        <div className="row"><button className="primary" disabled={state.canAdmin === false || busy || !!wrong} onClick={() => void save()}>Save and count</button></div>
      </div>
      <div className="card">
        <h3>Presentation view</h3>
        <p className="muted">Plain words instead of outside names. Numbers and checks do not change.</p>
        <label><input type="checkbox" checked={!!s.presentation} onChange={(e) => { rememberView({ presentation: e.target.checked }); set({ presentation: e.target.checked }); }} /> Presentation view</label>
      </div>
      <div className="card">
        <h3>Help</h3>
        <p>Open "Two bars" and pick a kind of problem: the left bars are the plain count, the right bars the share. Open the heat map to see every release against every kind. Click a cell for the four counts, the ratio and its range.</p>
      </div>
      <div className="card">
        <h3>Privacy and fair use</h3>
        <p>Only the two fields you pick are read from your tickets. The table of counts is stored, with up to 50 keys of unsorted work items. No ticket text is kept, and no paid calls are made.</p>
        {state.fairUse && <p>Fair use this month: {state.fairUse.used} of {state.fairUse.cap} GB seconds. {state.fairUse.ok ? '' : state.fairUse.message}</p>}
      </div>
      <div className="card">
        <h3>Sample</h3>
        {problem && <div className="banner bad" role="alert">{problem} <button disabled={busy} onClick={onForget}>Forget the starter data</button></div>}
        {state.ledger ? (
          <>
            <p>The sample wrote {plural(state.ledger.items.filter((i) => i.kind === 'issue').length, 'work item')} and {plural(state.ledger.items.filter((i) => i.kind === 'version').length, 'version')} into this project.</p>
            {!sure ? <button disabled={busy || state.canAdmin === false} onClick={() => setSure(true)}>Remove the starter data</button> : (
              <div className="row"><span>Remove only what the sample made?</span><button className="primary" disabled={busy} onClick={() => { setSure(false); onRemove(); }}>Yes, remove it</button><button onClick={() => setSure(false)}>Cancel</button></div>
            )}
          </>
        ) : <p className="muted">{s.source === 'sample' ? 'The sample shows from data inside the app. Nothing was written to this project.' : 'No sample was written to this project.'}</p>}
        {s.source === 'sample' && <button onClick={() => set({ started: false })}>Back to the start</button>}
      </div>
    </section>
  );
}

// ---------- no project: the page in the main menu ----------
function Start() {
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const create = async () => {
    setBusy(true); setErr(null);
    const r = await call<{ key: string }>('createSampleProject');
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setMade(r.key);
    await openProjectPage(r.key);
  };
  return (
    <section className="card">
      <h2>Fair Count works inside a project.</h2>
      <p>To see it now, make a starter project. It comes with the starter data.</p>
      {!made && <button className="primary" disabled={busy} onClick={() => void create()}>Create a starter project and load it</button>}
      <p className="muted">Or, for your own tickets: Open a project and pick Fair Count in its list.</p>
      {made && <p role="status">The project "Fair Count starter" ({made}) is ready and opens now. <button className="primary" onClick={() => void openProjectPage(made)}>Open Fair Count there</button></p>}
      {err && <p role="alert">{err}</p>}
    </section>
  );
}

/** Who owns this cell: the deployments linked to its tickets (from the graph, as you), else the component leads. */
function Owners({ release, kind }: { release: string; kind: string }) {
  const [out, setOut] = useState<{ deployments: string[]; leads: string[]; couldNotRead: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const look = async () => {
    const r = await call<{ deployments: string[]; leads: string[]; couldNotRead: string | null }>('getOwners', { release, kind });
    if (r.ok) setOut(r); else setErr(r.error);
  };
  return (
    <div>
      <h3>Who owns this</h3>
      {!out && <button className="link" onClick={() => void look()}>Look it up</button>}
      {out && <p>{out.deployments.length ? `Deployed in: ${out.deployments.join(', ')}` : out.leads.length ? `Component leads: ${out.leads.join(', ')}` : 'No deployment or component lead to show.'}{out.couldNotRead ? <span className="muted"> {out.couldNotRead}</span> : null}</p>}
      {err && <p className="muted">{err}</p>}
    </div>
  );
}

/** Opens a page of this site in a new tab. */
export async function openPath(e: React.MouseEvent, path: string) {
  e.preventDefault();
  if (import.meta.env.VITE_MOCK) return;
  const { router } = await import('@forge/bridge');
  await router.open(path);
}
function WorkLink({ itemKey }: { itemKey: string }) {
  return <a className="chip" href={`/browse/${itemKey}`} onClick={(e) => void openPath(e, `/browse/${itemKey}`)}>{itemKey}</a>;
}
