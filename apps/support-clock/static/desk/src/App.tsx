import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { summarizeRemoval, plural } from '@cg/kit';
import {
  readFile, parseComponentTable, resolveProposal, confirmUpgrade, applyUpgrade, makeException, approveException, fmtDate, LANES, LANE_NAMES, addDays, daysBetween, type Proposal,
  releaseFor,
} from '@cg/engine-support-clock';
import { call } from './api';
import {
  emptyState, fromServer, savedInfo, todayIso, evaluate, summarize, byLane, matchProduct, matchRelease, parseTyped, planWorkItems, workItemText, sampleComponents,
  SAVED_INDEX, SAMPLE_AS_OF, SAMPLE_FIRM, DEFAULT_SETTINGS, byEndDate, ringPart, waitingRequests, ownedBy, ownProject, onlyStarters, ownStart, withSample, addCands, recallView, rememberView, registerCsv, recallAsOf, rememberAsOf,
  type AppState, type AppSettings, type Component, type ClockItem, type IndexEntry, type ProductInfo,
} from './model';
import { P, setPresentation, isPresentation, daysWords, sampleDayLabel } from './model';
import { useScrub } from './scrub';

type Tab = 'board' | 'list' | 'add' | 'file' | 'exceptions' | 'settings';
const TABS: [Tab, string][] = [['board', 'Board'], ['list', 'List'], ['add', 'Add'], ['file', 'Check a file'], ['exceptions', 'Exceptions'], ['settings', 'Settings']];
const isSampleId = (id: string) => /^c\d\d$/.test(id);

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>('board');
  const [products, setProducts] = useState<Record<string, ProductInfo>>({});
  const [index, setIndex] = useState<IndexEntry[]>(SAVED_INDEX);
  const [projects, setProjects] = useState<{ key: string; name: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null); // why a load failed, said beside its button
  const [openId, setOpenId] = useState<string | null>(null);
  // the server's one line when the month's fair use is spent: it is all the screen shows, so no card says a wrong date
  const [over, setOver] = useState<string | null>(null);

  // keepError: a read that follows a refusal must not wipe the words of the refusal
  const refresh = useCallback(async (keepError?: boolean) => {
    const s = await call<{ state: any }>('getState');
    if (!s.ok && s.over) { setOver(s.error); return; }
    if (!s.ok) { setError(s.error); setState(emptyState()); return; }
    if (keepError !== true) setError(null);
    rev.current = (s.state as { rev?: number }).rev ?? 0;
    const next = fromServer(s.state);
    setState({ ...next, settings: { ...next.settings, presentation: recallView() } });
  }, []);
  const loadProjects = useCallback(() => call<{ projects: { key: string; name: string }[] }>('getProjects').then((r) => { if (r.ok) setProjects(r.projects); }), []);
  useEffect(() => {
    void refresh();
    void loadProjects();
    void call<{ index: IndexEntry[] }>('eolIndex').then((r) => r.ok && r.index?.length && setIndex(r.index));
  }, [refresh]);

  // saves go one after another, and each names the number of the list it was made from
  const rev = useRef<number | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const persist = useCallback((name: string, value: unknown): Promise<boolean> => {
    const run = queue.current.then(async () => {
      // only the sample fixes a day for everyone, so that its numbers stay still
      const sent = name === 'settings' ? { ...(value as object), presentation: undefined, ...((value as AppSettings).sample ? {} : { asOf: undefined }) } : value;
      const r = await call<{ rev?: number }>('save', { name, value: sent, ...(name === 'components' && rev.current !== undefined ? { rev: rev.current } : {}) });
      if (!r.ok) { setError(`Not saved. ${r.error}`); return false; }
      if (r.rev !== undefined) rev.current = r.rev;
      return true;
    });
    queue.current = run.catch(() => false);
    return run;
  }, []);
  const update = useCallback((patch: Partial<Pick<AppState, 'components' | 'settings'>>) => {
    setState((cur) => {
      const next = { ...(cur as AppState), ...patch };
      for (const [k, v] of Object.entries(patch)) {
        // the server records who approved an exception; read the state back so the screen shows what was stored
        void persist(k, v).then((ok) => { if (!ok) void refresh(true); else if (k === 'components' && (v as Component[]).some((c) => c.decision?.kind === 'exception')) void refresh(); });
      }
      return next;
    });
  }, [persist, refresh]);

  // Load the release list of every product we hold. The sample reads the saved copy; the rest read the public list through the app.
  useEffect(() => {
    if (!state) return;
    const need = [...new Set(state.components.map((c) => c.product))].filter((p) => !products[p]);
    if (!need.length) return;
    let live = true;
    (async () => {
      const out: Record<string, ProductInfo> = {};
      await Promise.all(need.map(async (slug) => {
        const sampleOnly = state.components.filter((c) => c.product === slug).every((c) => isSampleId(c.id));
        if (sampleOnly && savedInfo(slug).product) { out[slug] = savedInfo(slug); return; }
        const r = await call<{ product: any; readAt: string; from: string; warning?: string; url: string }>('eolProduct', { slug });
        out[slug] = r.ok ? { product: r.product, readAt: r.readAt, from: r.from, warning: r.warning, url: r.url } : { url: `https://endoflife.date/${slug}`, error: r.error };
      }));
      if (live) setProducts((p) => ({ ...p, ...out }));
    })();
    return () => { live = false; };
  }, [state, products]);

  const [cands, setCands] = useState<Cand[]>([]);
  const [looking, setLooking] = useState(recallAsOf);
  const look = (day: string) => { rememberAsOf(day); setLooking(day); };
  const asOf = looking === 'today' ? todayIso() : looking || state?.settings.asOf || todayIso();
  const items: ClockItem[] = useMemo(
    () => (state ? state.components.map((c) => evaluate(c, products[c.product]?.product, asOf, state.settings)) : []),
    [state, products, asOf],
  );
  const loading = !!state && state.components.some((c) => !products[c.product]);

  const loadSample = async (projectKey: string) => {
    setBusy('Making the sample.');
    setLoadProblem(null);
    // asked first, so a refusal leaves nothing half loaded
    const may = await call('checkSampleProject', { projectKey });
    if (!may.ok) { setBusy(null); setError(may.error); setLoadProblem(may.error); void loadProjects(); return; }
    look(''); // the board shows the starter data's own day, not a day looked at before
    void loadProjects(); // a project made a moment ago must be in the list
    const comps = sampleComponents();
    const settings = { ...(state as AppState).settings, started: true, sample: true, asOf: SAMPLE_AS_OF, projectKey };
    const prod: Record<string, ProductInfo> = {};
    for (const c of comps) prod[c.product] = savedInfo(c.product);
    setProducts((p) => ({ ...p, ...prod }));
    // the settings go first: if they are refused, nothing else is written
    if (!(await persist('settings', settings)) || !(await persist('components', withSample((state as AppState).components)))) { setBusy(null); await refresh(true); return; }
    const ev = comps.map((c) => evaluate(c, prod[c.product].product, SAMPLE_AS_OF, settings));
    const plan = planWorkItems(ev, {}).map((i) => ({ componentId: i.component.id, ...workItemText(i, prod[i.component.product].product) }));
    const r = await call<{ created: number }>('createWorkItems', { projectKey, items: plan, sample: true });
    if (!r.ok) { setBusy(null); setError(`Could not create the work items: ${r.error}`); await refresh(); return; }
    await refresh();
    setBusy(null);
    setTab('board');
  };
  const removeSample = async (forget = false) => {
    setProblem(null);
    setBusy('Removing the sample.');
    const r = await call<{ removed: string[]; failed: string[]; componentCount: number; ledger: any; sampleProject?: 'removed' | 'kept' | 'kept-admin'; hint?: string; forgot?: boolean }>('removeSample', forget ? { forget: true } : undefined);
    setBusy(null);
    if (!r.ok) { setError(r.error); setProblem(r.error); return; }
    if (r.hint) setProblem(`${r.failed[0] ?? ''}. ${r.hint}`);
    const issues = ((r.ledger?.items ?? []) as { kind: any; id: string }[]).filter((x) => x.kind === 'issue');
    const tail = issues.length ? ` and ${summarizeRemoval({ app: 'support-clock', items: issues }, r.removed, r.failed).replace(/^Removed /, '')}` : '. Nothing else was touched.';
    const project = r.sampleProject === 'removed' ? ' The starter project held nothing else and is moved to Jira\'s trash.' : r.sampleProject === 'kept' ? ' The starter project is kept: it holds work items the sample did not make.' : r.sampleProject === 'kept-admin' ? ' The starter project is kept: only a Jira administrator may remove a project.' : '';
    setNotice(r.forgot ? 'The sample is out of the app. Its work items stay in Jira.' : `Removed ${plural(r.componentCount, 'component')}${tail}${project}`);
    setOpenId(null);
    setTab('board'); // with the sample gone the first screen, or what the person entered, is what comes next
    look('');
    if (r.sampleProject === 'removed') await loadProjects(); // the project in the trash leaves the list
    await refresh();
  };

  setPresentation(!!state?.settings.presentation);
  if (over) return <Shell><div className="banner bad" role="alert">{over}</div></Shell>;
  if (!state) return <Shell><p className="muted">Loading Support Clock.</p></Shell>;
  const first = !state.settings.started && state.components.length === 0;
  const open = items.find((i) => i.component.id === openId);

  return (
    <Shell presentation={!!state.settings.presentation}>
      {busy && <div className="banner">{busy}</div>}
      {error && <div className="banner bad" role="alert">{error} <button className="link" onClick={() => void refresh()}>Retry</button></div>}
      {notice && <div className="banner ok">{notice} <button className="link" onClick={() => setNotice(null)}>Close</button></div>}
      {first ? (
        <FirstRun projects={projects} busy={!!busy} presentation={!!state.settings.presentation} onSample={loadSample} isAdmin={state.isAdmin !== false} onOwn={(projectKey) => update({ settings: ownStart(state.settings, projectKey) })} />
      ) : (
        <>
          <nav className="tabs" aria-label="Support Clock">
            {TABS.map(([id, label]) => <button key={id} className={tab === id ? 'tab on' : 'tab'} onClick={() => setTab(id)}>{label}</button>)}
          </nav>
          {tab === 'board' && <Board state={state} items={items} asOf={asOf} look={look} open={setOpenId} loading={loading} products={products} refresh={refresh} />}
          {tab === 'list' && <List items={items} open={setOpenId} projectKey={state.settings.projectKey} workItems={state.workItems} doneItems={state.doneItems ?? []} />}
          {tab === 'add' && <Add cands={cands} setCands={setCands} state={state} index={index} products={products} setProducts={setProducts} update={update} asOf={asOf} />}
          {tab === 'file' && <FileCheck />}
          {tab === 'exceptions' && <Exceptions items={items} asOf={asOf} open={setOpenId} />}
          {tab === 'settings' && <Settings onSample={loadSample} state={state} projects={projects} update={update} onRemove={() => void removeSample()} onForget={() => void removeSample(true)} problem={problem} loadProblem={loadProblem} busy={!!busy} />}
          {open && <><div className="scrim" onClick={() => setOpenId(null)} /><Card key={open.component.id} item={open} info={products[open.component.product]} state={state} asOf={asOf} update={update} close={() => setOpenId(null)} refresh={refresh} /></>}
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
      <header className="top">
        <h1>Support Clock</h1>
        <span className="tag">Nothing runs past the day its maker stops fixing it, unless someone decided so.</span>
      </header>
      {children}
    </div>
  );
}

// ---------- 1. first run ----------
export function FirstRun({ projects, busy, presentation, onSample, onOwn, isAdmin = true }: { projects: { key: string; name: string }[]; busy: boolean; presentation: boolean; onSample: (k: string) => void; onOwn: (projectKey?: string) => void; isAdmin?: boolean }) {
  const [key, setKey] = useState(() => ownProject(projects));
  // what the person picked themselves; a project filled in for them is not a choice
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => { if (!key && chosen === null && ownProject(projects)) setKey(ownProject(projects)); }, [projects, key, chosen]);
  const own = ownProject(projects);
  return (
    <section className="card first">
      <h2>What do you run, and when does it stop?</h2>
      <p>List the software and devices you run. Support Clock reads each maker's public end date and holds every item until someone decides: upgrade, retire, or make an exception with an end date.</p>
      <p className="muted">Only product names leave this site, to read the public list.</p>
      <div className="signed preview">
        <p className="muted small">For example:</p>
        <p><span className="bad-text">14 past support with nobody's name on it.</span> <b>0 signed for.</b></p>
        <p className="muted small">A file check answers: "Do not use. Support ended and nobody has signed for it."</p>
      </div>
      {/* one button, until it has run: the rest is folded away */}
      <div className="row">
        {own ? <button className="primary" disabled={busy} onClick={() => onSample(own)}>Load the starter data</button> : <NoProject primary onMade={onSample} />}
      </div>
      <details className="own">
        <summary>Use my own project</summary>
        <label className="inline">Project for the upgrade work items{' '}
          <select disabled={!isAdmin} value={key} onChange={(e) => { setKey(e.target.value); setChosen(e.target.value); }}>
            <option value="">{projects.length ? 'Choose a project' : 'No projects found'}</option>
            {projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
          </select>
        </label>
        {key && key !== own && <button className="primary" disabled={busy} onClick={() => onSample(key)}>Load the starter data into this project</button>}
        <p className="muted small">Or leave the starter data out and type what you run.</p>
        <button disabled={busy} onClick={() => onOwn(chosen || undefined)}>Add what we run</button>
        {!isAdmin && <p className="muted small">Only a Jira administrator chooses the project.</p>}
      </details>
      {onlyStarters(projects) && projects.length > 0 && <p className="muted small">The projects here belong to the starter data of other apps. Support Clock can make one of its own.</p>}
      {isAdmin && !key && projects.length > 0 && !onlyStarters(projects) && <p className="muted small">Or choose one of your projects below to load the starter data into it.</p>}
      {!presentation && <p className="muted">The sample is {SAMPLE_FIRM}, a made up firm with 61 components of real public products. It opens an upgrade work item for each component that is past or near its end, marked with a sample label. One button removes it.</p>}
    </section>
  );
}

// ---------- 2. board ----------
function Clock({ item, size = 28 }: { item: ClockItem; size?: number }) {
  const r = size / 2 - 2;
  const frac = ringPart(item);
  const circ = 2 * Math.PI * r;
  const color = { red: 'var(--red)', amber: 'var(--amber)', ok: 'var(--ok)', held: 'var(--held)', grey: 'var(--grey)', done: 'var(--grey)' }[item.display];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={item.label}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring)" strokeWidth="3" />
      {item.display === 'red' ? <circle cx={size / 2} cy={size / 2} r={r} fill={color} opacity="0.9" /> :
        frac > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="3" strokeDasharray={`${circ * frac} ${circ}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      {item.display === 'grey' && <text x="50%" y="58%" textAnchor="middle" fontSize={size / 2.2} fill="var(--grey)">?</text>}
    </svg>
  );
}

/** How many cards a column shows before "Show all": the board fits one screen. */
export const LANE_SHOWS = 5;

export function Board({ state, items, asOf, look, open, loading, products, refresh }: { state: AppState; items: ClockItem[]; asOf: string; look: (day: string) => void; open: (id: string) => void; loading: boolean; products: Record<string, ProductInfo>; refresh: () => Promise<unknown> }) {
  const s = summarize(items);
  const lanes = byLane(items);
  const [all, setAll] = useState<Record<string, boolean>>({});
  // the lanes that need no action start closed: the count says what is inside, one press opens them
  const CLOSED = ['later', 'none'];
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const held = items.filter((i) => i.held === 'exception');
  const calm = items.filter((i) => i.held !== 'retired' && i.lane === 'later').length;
  const warn = Object.values(products).find((p) => p.warning);
  const failed = Object.entries(products).filter(([, p]) => p.error).map(([k]) => k);
  const done = (id: string) => !!state.workItems[id] && !!state.doneItems?.includes(state.workItems[id]);
  const [workMsg, setWorkMsg] = useState<string | null>(null);
  const needing = planWorkItems(items, state.workItems);
  const openItems = async () => {
    if (!state.settings.projectKey) { setWorkMsg('Pick a project in Settings first.'); return; }
    const plan = needing.map((i) => ({ componentId: i.component.id, ...workItemText(i, products[i.component.product]?.product) }));
    const r = await call<{ created: number }>('createWorkItems', { projectKey: state.settings.projectKey, items: plan });
    setWorkMsg(r.ok ? `Opened ${plural(r.created, 'work item')}.` : r.error);
    await refresh(); // the keys of the new work items come from the server
  };
  if (state.components.length === 0) return <section className="card"><h3>Board</h3><p className="muted">No components yet. Add what you run.</p></section>;
  return (
    <section>
      <div className="row between">
        <div className="headline" role="status">{loading ? 'Reading the public list.' : s.line}</div>
        <label className="inline">As of{' '}
          <input type="date" value={asOf} onChange={(e) => look(e.target.value)} />
          <button className="link" onClick={() => look('today')}>Today</button>
          {sampleDayLabel(asOf, !!state.settings.sample, state.settings.asOf) && <span className="chip sampleday">{sampleDayLabel(asOf, !!state.settings.sample, state.settings.asOf)}</span>}
        </label>
      </div>
      {!loading && <SignedFor items={items} open={open} />}
      {!loading && lanes.past.length > 0 && <p className="row"><button className="primary reviewpast" onClick={() => open(lanes.past[0].component.id)}>Review the {lanes.past.length} past support {lanes.past.length === 1 ? 'item' : 'items'}</button></p>}
      {warn && <div className="banner bad">{warn.warning}</div>}
      {failed.length > 0 && <div className="banner bad">The public list did not answer for: {failed.join(', ')}. Those show "No date published".</div>}
      <p className="muted">Counting the board for {fmtDate(asOf)}. {s.noDate > 0 && `${plural(s.noDate, 'component')} with no date published (never read as fine). `}{s.heldByException > 0 && `${s.heldByException} held by an exception.`}</p>
      <p className="legend muted small"><span className="dot red" /> past support <span className="dot amber" /> ends soon <span className="dot ok" /> later <span className="dot held" /> held by an exception <span className="dot grey" /> no date.</p>
      <p className="muted small dialkey">One clock for each component, soonest first. A solid red disc has passed its end of support. A ring shows how much of a year is left.</p>
      <div className="clocks" aria-label="One clock for each component that needs a look">
        {items.filter((i) => i.held !== 'retired' && i.lane !== 'later').sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9)).map((i) => (
          <button key={i.component.id} className="clockbtn" title={`${i.component.name}: ${i.label}`} onClick={() => open(i.component.id)}><Clock item={i} /></button>
        ))}
        {calm > 0 && <span className="calm muted small">and {calm} more with over 180 days left</span>}
      </div>
      <div className="lanes">
        {LANES.map((l) => (
          <div key={l} className={`lane lane-${l}`}>
            <h3>{LANE_NAMES[l]} <span className="count">{lanes[l].length}</span></h3>
            {lanes[l].length === 0 && <p className="muted small">Nothing here.</p>}
            {CLOSED.includes(l) && lanes[l].length > 0 && !opened[l] && <button className="link" onClick={() => setOpened({ ...opened, [l]: true })}>Show {lanes[l].length}</button>}
            {l === 'none' && lanes[l].length > 0 && <p className="muted small">Open one to type the date you were told, with its address.</p>}
            {(CLOSED.includes(l) && !opened[l] ? [] : all[l] ? lanes[l] : lanes[l].slice(0, LANE_SHOWS)).map((i) => (
              <div key={i.component.id} className={`card-mini ${i.display}`} role="button" tabIndex={0} onClick={() => open(i.component.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(i.component.id); } }}>
                <strong>{i.component.name}</strong>
                <span className="small">{i.label}</span>
                {i.component.request && <span className="chip">exception asked</span>}
                {state.workItems[i.component.id] && <WorkLink itemKey={state.workItems[i.component.id]} />}
                {done(i.component.id) && <span className="chip done">work item done</span>}
              </div>
            ))}
            {lanes[l].length > LANE_SHOWS && !all[l] && !(CLOSED.includes(l) && !opened[l]) && <button className="link" onClick={() => setAll({ ...all, [l]: true })}>Show all {lanes[l].length}</button>}
          </div>
        ))}
        {held.length > 0 && (
          <div className="lane lane-held">
            <h3>Held by an exception <span className="count">{held.length}</span></h3>
            {held.map((i) => <button key={i.component.id} className="card-mini held" onClick={() => open(i.component.id)}><strong>{i.component.name}</strong><span className="small">{i.label}</span></button>)}
          </div>
        )}
      </div>
      <div className="row">
        {needing.length > 0 && <button onClick={() => void openItems()}>Open {plural(needing.length, 'upgrade work item')}</button>}
        {workMsg && <span className="muted">{workMsg}</span>}
      </div>
    </section>
  );
}

// ---------- 3. list ----------
function List({ items, open, projectKey, workItems, doneItems }: { items: ClockItem[]; open: (id: string) => void; projectKey?: string; workItems: Record<string, string>; doneItems: string[] }) {
  const [copied, setCopied] = useState(false);
  const [csv, setCsv] = useState<string | null>(null);
  const copy = async () => {
    const text = registerCsv(byEndDate(items), workItems);
    try { await navigator.clipboard.writeText(text); setCsv(null); setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { setCsv(text); }
  };
  const [teams, setTeams] = useState<string[] | null>(null);
  const [teamNote, setTeamNote] = useState<string | null>(null);
  const myTeams = async (on: boolean) => {
    setTeamNote(null);
    if (!on) { setTeams(null); return; }
    const r = await call<{ teams: string[] }>('getTeams', { projectKey });
    if (r.ok && r.teams.length) setTeams(r.teams);
    else setTeamNote('No team of yours could be read, so the whole list stays.');
  };
  const [q, setQ] = useState('');
  const [owner, setOwner] = useState('');
  const [st, setSt] = useState('');
  const owners = [...new Set(items.map((i) => i.component.owner).filter(Boolean))] as string[];
  const rows = byEndDate((teams ? ownedBy(items, teams) : items).filter((i) =>
    (!q || `${i.component.name} ${i.component.product}`.toLowerCase().includes(q.toLowerCase())) &&
    (!owner || i.component.owner === owner) &&
    (!st || (st === 'held' ? i.held === 'exception' : st === 'retired' ? i.held === 'retired' : i.lane === st))));
  if (items.length === 0) return <section className="card"><p className="muted">No components yet. Add what you run.</p></section>;
  return (
    <section>
      <div className="row">
        <input placeholder="Filter by product or name" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Every owner</option>{owners.map((o) => <option key={o}>{o}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}>
          <option value="">Every state</option>
          {LANES.map((l) => <option key={l} value={l}>{LANE_NAMES[l]}</option>)}
          <option value="held">Held by an exception</option><option value="retired">Retired</option>
        </select>
        <label className="inline"><input type="checkbox" checked={!!teams} onChange={(e) => void myTeams(e.target.checked)} /> Only my teams</label>
        <span className="muted">{rows.length} of {items.length}</span>
        <button className="link" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy the register (CSV)'}</button>
        {teamNote && <span className="muted small">{teamNote}</span>}
      </div>
      {csv && <div className="card"><p className="muted small">The clipboard is closed here. Select the text and copy it.</p><textarea rows={8} readOnly value={csv} onFocus={(e) => e.currentTarget.select()} /> <button className="link" onClick={() => setCsv(null)}>Close</button></div>}
      <table className="grid">
        <thead><tr><th></th><th>Component</th><th>Product</th><th>Owner</th><th>Matters</th><th>Support ends</th><th>Time left</th><th>Work item</th></tr></thead>
        <tbody>{rows.map((i) => (
          <tr key={i.component.id} className={i.display === 'red' ? 'rowred' : ''} onClick={() => open(i.component.id)} style={{ cursor: 'pointer' }}>
            <td><Clock item={i} size={22} /></td><td>{i.component.name}</td><td>{`${i.component.product} ${i.component.version}`}</td><td>{i.component.owner ?? ''}</td><td>{i.component.matters}</td>
            <td className="digits">{i.end.date ? fmtDate(i.end.date) : 'no date published'}</td><td className="digits">{i.held === 'retired' ? 'retired' : i.held === 'exception' ? 'held' : i.daysLeft === null || i.daysLeft === undefined ? '' : daysWords(i.daysLeft)}{i.component.request ? <span className="chip">exception asked</span> : null}</td><td>{workItems[i.component.id] ? <WorkLink itemKey={workItems[i.component.id]} /> : ''}{doneItems.includes(workItems[i.component.id]) && <span className="chip done">work item done</span>}</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
}

// ---------- 4. add ----------
interface Cand { key: string; proposal: Proposal; name: string; productSlug?: string; productLabel?: string; release?: string; reason?: string; info?: ProductInfo; suggestions?: { name: string; label: string }[] }

function Add({ state, index, products, setProducts, update, asOf, cands, setCands }: { cands: Cand[]; setCands: React.Dispatch<React.SetStateAction<Cand[]>>; state: AppState; index: IndexEntry[]; products: Record<string, ProductInfo>; setProducts: React.Dispatch<React.SetStateAction<Record<string, ProductInfo>>>; update: (p: any) => void; asOf: string }) {
  const [typed, setTyped] = useState('');
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const fetchInfo = async (slug: string): Promise<ProductInfo> => {
    if (products[slug]) return products[slug];
    const sampleCopy = savedInfo(slug);
    const r = await call<{ product: any; readAt: string; from: string; warning?: string; url: string }>('eolProduct', { slug });
    const info: ProductInfo = r.ok ? { product: r.product, readAt: r.readAt, from: r.from, warning: r.warning, url: r.url } : { url: sampleCopy.url, error: r.error };
    setProducts((p) => ({ ...p, [slug]: info }));
    return info;
  };
  const toCand = async (p: Proposal, i: number): Promise<Cand> => {
    const res = resolveProposal(p, index);
    const base = { key: `${Date.now()}-${i}`, proposal: p, name: p.name ?? `${p.productText ?? p.product} ${p.version}`.trim() };
    if (!res.ok) return { ...base, reason: res.reason, suggestions: res.suggestions.slice(0, 4).map((s) => ({ name: s.name, label: s.label })) };
    const info = await fetchInfo(res.product.name);
    if (!info.product) return { ...base, productSlug: res.product.name, productLabel: res.product.label, info, reason: `Could not read ${res.product.label} from the public list: ${info.error}` };
    const found = releaseFor(info.product, p);
    const m = p.version ? (found ? { release: found, candidates: [] } : matchRelease(info.product, p.version)) : undefined;
    return {
      ...base, name: p.name ?? `${res.product.label} ${m?.release?.name ?? p.version}`.trim(),
      productSlug: res.product.name, productLabel: res.product.label, release: m?.release?.name, info,
      reason: !p.version ? (p.note ?? 'No version. Type one.') : m?.release ? undefined : `No release of ${res.product.label} matches "${p.version}". Pick one: ${m?.candidates.slice(0, 5).map((r) => r.name).join(', ')}`,
    };
  };
  const addTyped = async () => {
    setMsg(null);
    const t = parseTyped(typed);
    const c = await toCand({ productText: t.name, version: t.version, where: 'typed' }, 0);
    setCands((x) => [c, ...x]);
    setTyped('');
  };
  const readPaste = async () => {
    setMsg(null);
    const { proposals, problems } = parseComponentTable(paste);
    if (problems.length) setMsg(problems.join(' '));
    const read = await Promise.all(proposals.map(toCand));
    setCands((x) => addCands(x, read));
  };
  const onFiles = async (files: FileList | null) => {
    setMsg(null);
    if (!files?.length) return;
    const all: Proposal[] = [];
    for (const f of Array.from(files)) {
      try {
        // a codename in a runtime file needs the runtime's releases first
        const nodeRel = f.name.endsWith('.nvmrc') ? (await fetchInfo('nodejs')).product?.releases : products.nodejs?.product?.releases;
        all.push(...readFile(f.name, await f.text(), nodeRel));
      } catch (e) { setMsg((e as Error).message); }
    }
    const read = await Promise.all(all.map(toCand));
    setCands((x) => addCands(x, read));
  };
  const edit = (c: Cand, patch: Partial<Proposal>) => setCands((x) => x.map((y) => (y.key === c.key ? { ...y, proposal: { ...y.proposal, ...patch } } : y)));
  const ready = (c: Cand) => !!c.productSlug && !!c.info?.product?.releases.some((r) => r.name === c.release);
  const toComponent = (c: Cand, n: number): Component => ({
    id: `u-${Date.now().toString(36)}${n}${Math.floor(Math.random() * 99)}`, name: c.name.trim() || `${c.productLabel} ${c.release}`, product: c.productSlug as string, version: c.proposal.version || (c.release as string), release: c.release,
    owner: c.proposal.owner?.trim() || undefined, where: c.proposal.where === 'typed' ? undefined : c.proposal.where?.trim() || undefined, matters: c.proposal.matters ?? 'normal',
  });
  const accept = (...chosen: Cand[]) => {
    const take = chosen.filter(ready);
    if (!take.length) return;
    update({ components: [...state.components, ...take.map(toComponent)] });
    setCands((x) => x.filter((y) => !take.some((t) => t.key === y.key)));
  };
  const pickRelease = (c: Cand, name: string) => setCands((x) => x.map((y) => (y.key === c.key ? { ...y, release: name, reason: undefined } : y)));
  // a product the person picks is read like a recognised one; what they typed about the item stays
  const pickProduct = async (c: Cand, slug: string) => {
    const next = await toCand({ ...c.proposal, product: slug, productText: undefined }, 0);
    setCands((x) => x.map((y) => (y.key === c.key ? { ...next, key: c.key } : y)));
  };

  return (
    <section>
      {msg && <div className="banner bad" role="alert">{msg}</div>}
      {cands.length === 0 && <p className="muted">Drop a file or paste a table.</p>}
      {cands.filter(ready).length > 1 && <p><button className="primary" onClick={() => accept(...cands)}>Add all {cands.filter(ready).length} that are ready</button></p>}
      <Candidates list={cands} index={index} asOf={asOf} onPick={(c, slug) => void pickProduct(c, slug)} onRelease={pickRelease} onEdit={edit} onAccept={accept}
        onName={(c, name) => setCands((x) => x.map((y) => (y.key === c.key ? { ...y, name } : y)))} onSkip={(c) => setCands((x) => x.filter((y) => y.key !== c.key))} />
      <details className="ways" open={cands.length === 0}>
        <summary>Type it, paste a table or drop files</summary>
      <div className="card">
        <h3>Type it</h3>
        <div className="row">
          <input style={{ minWidth: 280 }} placeholder="A product and its version, then Enter" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && typed && void addTyped()} />
          <button className="primary" disabled={!typed} onClick={() => void addTyped()}>Look it up</button>
        </div>
      </div>
      <div className="card">
        <h3>Paste a table</h3>
        <textarea rows={4} placeholder="Drop a table here: Component, Product, Version, Owner" value={paste} onChange={(e) => setPaste(e.target.value)} />
        <button disabled={!paste.trim()} onClick={() => void readPaste()}>Read the table</button>
      </div>
      <div className="card drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void onFiles(e.dataTransfer.files); }}>
        <h3>Drop files</h3>
        <p className="muted">package.json, .nvmrc, .python-version, .ruby-version, go.mod, pyproject.toml, pom.xml, a .csproj, Gemfile, Dockerfile, docker-compose.yml, runtime.txt, manifest.yml or a CycloneDX or SPDX list. Read in your browser.</p>
        <input type="file" multiple onChange={(e) => void onFiles(e.target.files)} />
      </div>
      </details>
    </section>
  );
}

/** What was read and not yet added. Each can always be finished: pick the product, then the release. */
export function Candidates({ list, index, asOf, onPick, onRelease, onName, onEdit, onAccept, onSkip }: {
  list: Cand[]; index: { name: string; label: string }[]; asOf: string; onPick: (c: Cand, slug: string) => void; onRelease: (c: Cand, name: string) => void;
  onName: (c: Cand, name: string) => void; onEdit: (c: Cand, patch: Partial<Proposal>) => void; onAccept: (c: Cand) => void; onSkip: (c: Cand) => void;
}) {
  return (
    <>
      {list.map((c) => {
        const rel = c.info?.product?.releases.find((r) => r.name === c.release);
        const probe = rel ? evaluate({ id: 'p', name: c.name, product: c.productSlug as string, version: c.proposal.version, release: rel.name, matters: 'normal' }, c.info?.product, asOf, DEFAULT_SETTINGS) : null;
        return (
          <article key={c.key} className={`finding ${c.reason ? 'must' : ''}`}>
            <div className="fh"><strong>{c.name}</strong><span className="muted small">{c.proposal.where}</span></div>
            {c.reason && <p>{c.reason}</p>}
            {!c.productSlug && (
              <p className="row">
                {(c.suggestions ?? []).map((s) => <button key={s.name} onClick={() => onPick(c, s.name)}>{P(s.label)}</button>)}
                <select value="" aria-label="Pick the product" onChange={(e) => e.target.value && onPick(c, e.target.value)}><option value="">Pick the product</option>{index.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}</select>
              </p>
            )}
            {c.info?.product && !rel && (
              <select value="" onChange={(e) => onRelease(c, e.target.value)}><option value="">Pick the release</option>{c.info.product.releases.slice(0, 40).map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select>
            )}
            {probe && <p>{probe.label}. <span className="muted small">{probe.end.note}</span></p>}
            {probe && c.info?.url && <p className="muted small">From <a href={c.info.url} target="_blank" rel="noreferrer">{P(c.info.url)}</a>{c.info.readAt ? `, read ${fmtDate(c.info.readAt.slice(0, 10))}${c.info.readAt.length > 15 ? ` at ${c.info.readAt.slice(11, 16)} UTC` : ''}` : ''}.</p>}
            <div className="row">
              <label className="inline">Name <input size={20} value={P(c.name)} onChange={(e) => onName(c, e.target.value)} /></label>
              <label className="inline">Owner <input size={14} value={c.proposal.owner ?? ''} onChange={(e) => onEdit(c, { owner: e.target.value })} /></label>
              <label className="inline">Where <input size={34} value={c.proposal.where === 'typed' ? '' : P(c.proposal.where ?? '')} onChange={(e) => onEdit(c, { where: e.target.value })} /></label>
              <label className="inline">Matters <select value={c.proposal.matters ?? 'normal'} onChange={(e) => onEdit(c, { matters: e.target.value as Component['matters'] })}><option value="high">high</option><option value="normal">normal</option><option value="low">low</option></select></label>
            </div>
            <button className="primary" disabled={!rel} onClick={() => onAccept(c)}>Add it</button>
            <button className="link" onClick={() => onSkip(c)}>Skip</button>
          </article>
        );
      })}
    </>
  );
}

// ---------- 5. component card ----------
function Card({ item, info, state, asOf, update, close, refresh }: { item: ClockItem; info?: ProductInfo; state: AppState; asOf: string; update: (p: any) => void; close: () => void; refresh: () => Promise<unknown> }) {
  const c = item.component;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);
  const ask = async () => {
    const r = await call('requestException', { id: c.id, reason, until });
    if (!r.ok) { setErr(r.error); return; }
    setMode('none'); setErr(null);
    await refresh();
  };
  const [mode, setMode] = useState<'none' | 'upgrade' | 'exception' | 'retire' | 'edit' | 'delete'>('none');
  const [draft, setDraft] = useState({ name: item.component.name, owner: item.component.owner ?? '', where: item.component.where ?? '', matters: item.component.matters });
  const [ver, setVer] = useState('');
  const [reason, setReason] = useState('');
  // the starter data has its own day; otherwise a decision is made today, whatever day the board is looking at
  const decisionDay = (state.settings.sample && state.settings.asOf) || todayIso();
  const [until, setUntil] = useState(addDays(decisionDay, 90));
  const [err, setErr] = useState<string | null>(null);
  const save = (next: Component) => { update({ components: state.components.map((x) => (x.id === c.id ? next : x)) }); setMode('none'); setErr(null); };
  const doUpgrade = () => {
    if (!info?.product) return;
    const r = confirmUpgrade(info.product, ver, decisionDay, { paidExtended: c.paidExtended });
    if (!r.ok) { setErr(`Not saved. ${r.reason}`); return; }
    save(applyUpgrade(c, r.release, decisionDay));
  };
  const doException = () => {
    // the approver is recorded by the server from the signed in account; this name is replaced there
    const r = makeException({ reason, approver: 'you', decidedAt: decisionDay, until }, state.settings);
    if (!r.ok) { setErr(r.refusal); return; }
    save({ ...c, decision: r.decision });
  };
  const approve = () => {
    const r = approveException(c.request!, 'you', decisionDay, state.settings);
    if (!r.ok) { setErr(r.refusal); return; }
    save({ ...c, request: undefined, decision: r.decision });
  };
  const saveDetails = () => {
    if (!draft.name.trim()) { setErr('Not saved. A name is needed.'); return; }
    save({ ...c, name: draft.name.trim(), owner: draft.owner.trim() || undefined, where: draft.where.trim() || undefined, matters: draft.matters });
  };
  const remove = () => { update({ components: state.components.filter((x) => x.id !== c.id) }); close(); };
  const [typedDate, setTypedDate] = useState(c.typedDate?.date ?? '');
  const [typedSource, setTypedSource] = useState(c.typedDate?.source ?? '');
  const saveDate = () => {
    if (!typedDate || !/^https?:\/\/\S+\.\S+/.test(typedSource.trim())) { setErr('Not saved. Give the date and the web address where it comes from.'); return; }
    save({ ...c, typedDate: { date: typedDate, source: typedSource.trim() } });
  };
  const rel = item.release;
  return (
    <aside className="card detail" aria-label="Component card">
      <div className="row between top"><h3>{c.name}</h3><button onClick={close}>Close</button></div>
      {state.workItems[c.id] && state.doneItems?.includes(state.workItems[c.id]) && <div className="banner ok">The work item is done. If the new version is running, press "Upgraded" to record it.</div>}
      <p className={`bigdate ${item.display}`}>{item.label}</p>
      {mode === 'none' && (
        <>
          <Ways item={item} isAdmin={state.isAdmin !== false} onPick={setMode} onEndException={() => save({ ...c, decision: undefined })} />
          {c.request && <Waiting request={c.request} admin={state.isAdmin !== false} onApprove={approve} onDecline={() => save({ ...c, request: undefined })} />}
        </>
      )}
      {mode === 'upgrade' && (
        <div className="row"><input placeholder="New version, for example 24" value={ver} onChange={(e) => setVer(e.target.value)} /><button className="primary" onClick={doUpgrade}>Check and save</button><button onClick={() => setMode('none')}>Cancel</button></div>
      )}
      {mode === 'retire' && (
        <div className="row"><span>Take it off the list, dated {fmtDate(decisionDay)}?</span><button className="primary" onClick={() => save({ ...c, decision: { kind: 'retired', date: decisionDay } })}>Retire it</button><button onClick={() => setMode('none')}>Cancel</button></div>
      )}
      {mode === 'exception' && (
        <div className="q2">
          <label className="inline">Reason <input size={40} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <p className="muted small">Only a Jira administrator can approve an exception. It is recorded under your name.</p>
          <label className="inline">Ends on <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
          <div className="row">{state.isAdmin === false
            ? <button className="primary" onClick={() => void ask()}>Send the request</button>
            : <button className="primary" onClick={doException}>Save the exception</button>}<button onClick={() => setMode('none')}>Cancel</button></div>
          <p className="muted small">An exception may run at most {state.settings.exceptionMaxDays} days. When its date passes, the card goes red again.</p>
        </div>
      )}
      {err && <p className="bad-text" role="alert">{err}</p>}
      <Facts rows={[
        ['Product', `${info?.product?.label ?? c.product} ${rel?.label ?? c.version}`],
        ['Support ends (the date that counts)', item.end.date ? `${fmtDate(item.end.date)}. ${item.end.note}` : item.end.note],
        ['Fixes only from', item.end.fixesOnlyFrom ? `${fmtDate(item.end.fixesOnlyFrom)}. After this date only security fixes come, no other updates.` : 'not published'],
        ['Time left', `${daysWords(item.daysLeft)}, counted from ${fmtDate(asOf)}`],
        ['Owner', c.owner ?? 'not set'], ['Where', `${c.where ?? 'not set'}. Where it runs, as the team typed it.`], ['Matters', `${c.matters}. How much it matters if fixes stop. The team sets it.`],
        ['Work item', state.workItems[c.id] ? <WorkLink itemKey={state.workItems[c.id]} /> : 'none yet'],
        ['Source', info?.url ? <a href={info.url} target="_blank" rel="noreferrer">{info.url}</a> : 'none'],
        ['From the graph', <Teams key="teams" projectKey={state.settings.projectKey} owner={c.owner} onPick={(team) => save({ ...c, owner: team })} />],
        ['Read', info?.readAt ? `${fmtDate(info.readAt.slice(0, 10))} (${String(info.from).replace('cache-after-error', 'saved copy, the list did not answer').replace(/-/g, ' ')})` : 'not read'],
      ]} />
      {info?.warning && <p className="banner bad">{info.warning}</p>}
      {item.end.date === null && !item.end.endedUndated && <p className="muted">No date published for this release. It is never read as fine.</p>}
      {(item.end.date === null || item.end.kind === 'typed') && (
        <div className="q2">
          <p className="muted small">Type the date you were told, and where it comes from. It is shown as typed by a person.</p>
          <label className="inline">Ends on <input type="date" value={typedDate} onChange={(e) => setTypedDate(e.target.value)} /></label>
          <input placeholder="https://address of the notice" value={typedSource} onChange={(e) => setTypedSource(e.target.value)} />
          <div className="row"><button onClick={saveDate}>Save the date</button></div>
        </div>
      )}
      <h4>This entry</h4>
      {(rel as { eoesFrom?: string | null } | undefined)?.eoesFrom && (
        <label className="inline"><input type="checkbox" checked={!!c.paidExtended} onChange={(e) => update({ components: state.components.map((x) => (x.id === c.id ? { ...c, paidExtended: e.target.checked || undefined } : x)) })} /> We pay for extended support, so its later date counts</label>
      )}
      {mode === 'edit' ? (
        <div className="q2">
          <label className="inline">Name <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
          <label className="inline">Owner <input value={draft.owner} onChange={(e) => setDraft({ ...draft, owner: e.target.value })} /></label>
          <label className="inline">Where <input value={draft.where} onChange={(e) => setDraft({ ...draft, where: e.target.value })} /></label>
          <label className="inline">Matters <select value={draft.matters} onChange={(e) => setDraft({ ...draft, matters: e.target.value as Component['matters'] })}><option value="high">high</option><option value="normal">normal</option><option value="low">low</option></select></label>
          <div className="row"><button className="primary" onClick={saveDetails}>Save the details</button><button onClick={() => setMode('none')}>Cancel</button></div>
        </div>
      ) : mode === 'delete' ? (
        <div className="row"><span>Delete {c.name} and its history? Its work item stays.</span><button className="primary" onClick={remove}>Yes, delete it</button><button onClick={() => setMode('none')}>Cancel</button></div>
      ) : (
        <div className="row">
          {c.decision?.kind === 'retired' && <button onClick={() => save({ ...c, decision: undefined })}>Bring it back</button>}
          <button onClick={() => setMode('edit')}>Change the details</button>
          <button onClick={() => setMode('delete')}>Delete from the list</button>
        </div>
      )}
      <h4>History</h4>
      {(c.history ?? (c.decision ? [c.decision] : [])).length === 0 && <p className="muted">No decision yet.</p>}
      <ul className="plain">{[...(c.history ?? (c.decision ? [c.decision] : []))].reverse().map((d, n) => (
        <li key={n}>{d.kind === 'exception' ? `Exception from ${fmtDate(d.decidedAt)} until ${fmtDate(d.until)}. Reason: ${d.reason}. Approved by ${d.approver}.` : d.kind === 'retired' ? `Retired on ${fmtDate(d.date)}.` : `Upgraded to ${d.toRelease} on ${fmtDate(d.date)}.`}</li>
      ))}</ul>
    </aside>
  );
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return <table className="grid facts"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>;
}

// ---------- 6. exceptions ----------
function Exceptions({ items, asOf, open }: { items: ClockItem[]; asOf: string; open: (id: string) => void }) {
  const exc = items.filter((i) => i.component.decision?.kind === 'exception');
  const waiting = waitingRequests(items);
  if (!exc.length && !waiting.length) return <section className="card"><h3>Exceptions</h3><p className="muted">No exceptions.</p></section>;
  const until = (i: ClockItem) => (i.component.decision as { until: string }).until;
  const groups: [string, ClockItem[]][] = [
    ['Past: the card is red again', exc.filter((i) => daysBetween(asOf, until(i)) < 0)],
    ['Ending within 30 days', exc.filter((i) => daysBetween(asOf, until(i)) >= 0 && daysBetween(asOf, until(i)) <= 30)],
    ['Open', exc.filter((i) => daysBetween(asOf, until(i)) > 30)],
  ];
  return (
    <section>
      {waiting.length > 0 && (
        <div className="card">
          <h3>Waiting for approval <span className="count">{waiting.length}</span></h3>
          <p className="muted small">Open one to approve or decline it. Only a Jira administrator approves.</p>
          <table className="grid"><thead><tr><th>Component</th><th>Reason</th><th>Asked by</th><th>Until</th></tr></thead><tbody>{waiting.map((i) => <tr key={i.component.id} onClick={() => open(i.component.id)} style={{ cursor: 'pointer' }}><td>{i.component.name}</td><td>{i.component.request!.reason}</td><td>{i.component.request!.requestedBy ?? ''}</td><td className="digits">until {fmtDate(i.component.request!.until)}</td></tr>)}</tbody></table>
        </div>
      )}
      {groups.map(([name, list]) => (
        <div key={name} className="card">
          <h3>{name} <span className="count">{list.length}</span></h3>
          {list.length === 0 ? <p className="muted small">None.</p> : (
            <table className="grid"><thead><tr><th>Component</th><th>Reason</th><th>Approved by</th><th>Until</th></tr></thead><tbody>{list.map((i) => {
              const d = i.component.decision as { reason: string; approver: string; until: string };
              return <tr key={i.component.id} onClick={() => open(i.component.id)} style={{ cursor: 'pointer' }}><td>{i.component.name}</td><td>{d.reason}</td><td>{d.approver}</td><td className="digits">until {fmtDate(d.until)}</td></tr>;
            })}</tbody></table>
          )}
        </div>
      ))}
    </section>
  );
}

// ---------- 8. settings ----------
function Settings({ state, projects, update, onRemove, onForget, onSample, problem, loadProblem, busy }: { loadProblem?: string | null; onSample: (k: string) => void; state: AppState; projects: { key: string; name: string }[]; update: (p: any) => void; onRemove: () => void; onForget: () => void; problem: string | null; busy: boolean }) {
  const [sure, setSure] = useState(false);
  const s = state.settings;
  const lead = (k: 'high' | 'normal' | 'low', v: number) => update({ settings: { ...s, leadDays: { ...s.leadDays, [k]: v } } });
  return (
    <section>
      <div className="card">
        <h3>Lead times</h3>
        <p className="muted">How many days before the end date a work item is opened, by how much the component matters.{state.isAdmin === false ? ' Only a Jira administrator changes these.' : ''}</p>
        <div className="row">
          {(['high', 'normal', 'low'] as const).map((k) => <label key={k} className="inline">{k} <input type="number" disabled={state.isAdmin === false} min={0} style={{ width: 80 }} key={s.leadDays[k]} defaultValue={s.leadDays[k]} onBlur={(e) => Number(e.target.value) !== s.leadDays[k] && lead(k, Number(e.target.value))} /></label>)}
        </div>
        <div className="row">
          <label className="inline"><input type="checkbox" disabled={state.isAdmin === false} checked={!!s.autoOpen} onChange={(e) => update({ settings: { ...s, autoOpen: e.target.checked } })} /> Open those work items by itself, once a day (an administrator's switch)</label>
        </div>
        <p className="muted small">Switching it on approves, in your name, the entries already on the list. After that, only entries from people who may create work items there are opened.</p>
        <div className="row">
          <label className="inline">An exception may run at most <input type="number" disabled={state.isAdmin === false} min={1} style={{ width: 80 }} key={s.exceptionMaxDays} defaultValue={s.exceptionMaxDays} onBlur={(e) => Number(e.target.value) !== s.exceptionMaxDays && update({ settings: { ...s, exceptionMaxDays: Number(e.target.value) } })} /> days</label>
        </div>
        <div className="row">
          <label className="inline">Project for work items{' '}
            <select disabled={state.isAdmin === false} value={s.projectKey ?? ''} onChange={(e) => update({ settings: { ...s, projectKey: e.target.value || undefined } })}>
              <option value="">Not set</option>{projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
            </select>
          </label>
        </div>
        <OwnerProjects owners={[...new Set(state.components.map((c) => c.owner).filter(Boolean) as string[])].sort()} projects={projects} chosen={s.ownerProjects ?? {}} disabled={state.isAdmin === false}
          onChange={(ownerProjects) => update({ settings: { ...s, ownerProjects } })} />
      </div>
      <div className="card">
        <h3>Presentation view</h3>
        <p className="muted">Each component by its kind and version only. Dates and numbers do not change.</p>
        <label><input type="checkbox" checked={!!s.presentation} onChange={(e) => { rememberView(e.target.checked); update({ settings: { ...s, presentation: e.target.checked } }); }} /> Presentation view</label>
      </div>
      <div className="card">
        <h3>Help</h3>
        <p className="muted">Everyone on this site who can open Support Clock sees this list and its exceptions. Only a Jira administrator approves an exception.</p>
        <p>Add what you run by typing it, pasting a table, or dropping files. Each item gets the public support end date of its release. "No date published" is never read as fine. Open a card to end it in one of three ways. Mark it upgraded, to a release that is in support. Mark it retired. Or record an exception with a reason, an approver and an end date.</p>
        <p>The date that counts is the end of security support. A release the list calls "maintained" can still be past that date.</p>
      </div>
      <div className="card">
        <h3>Privacy and fair use</h3>
        <p>Only product names leave this site, to read the public list at endoflife.date. Each product is read at most once a day. No paid calls are made.</p>
        {state.fairUse && <p>Fair use this month: {state.fairUse.used} of {state.fairUse.cap} GB seconds. {state.fairUse.ok ? '' : 'Monthly fair use reached.'}</p>}
      </div>
      <div className="card">
        <h3>{isPresentation() ? 'Starter data' : 'Sample'}</h3>
        {problem && <div className="banner bad" role="alert">{problem} <button disabled={busy} onClick={onForget}>Forget the starter data</button></div>}
        {state.sample ? (
          <>
            <p>The sample made {plural(state.components.filter((c) => isSampleId(c.id)).length, 'component')} and {plural(state.ledger?.items.filter((i) => i.kind === 'issue').length ?? 0, 'work item')}.</p>
            {!sure ? <button disabled={busy} onClick={() => setSure(true)}>Remove the starter data</button> : (
              <div className="row"><span>Remove only what the sample made?</span><button className="primary" disabled={busy} onClick={() => { setSure(false); onRemove(); }}>Yes, remove it</button><button onClick={() => setSure(false)}>Cancel</button></div>
            )}
          </>
        ) : <SampleAgain projects={projects} chosen={s.projectKey ?? ownProject(projects)} busy={busy} isAdmin={state.isAdmin !== false} onSample={onSample} problem={loadProblem} />}
      </div>
    </section>
  );
}

/** Work items of an owner may go to the owner's own project. Without one they go to the project above. */
export function OwnerProjects({ owners, projects, chosen, disabled, onChange }: { owners: string[]; projects: { key: string; name: string }[]; chosen: Record<string, string>; disabled: boolean; onChange: (next: Record<string, string>) => void }) {
  if (!owners.length) return null;
  const set = (owner: string, key: string) => { const next = { ...chosen }; if (key) next[owner] = key; else delete next[owner]; onChange(next); };
  return (
    <details>
      <summary>A project of its own for an owner</summary>
      {owners.map((o) => (
        <div key={o} className="row"><label className="inline">{o}{' '}
          <select disabled={disabled} value={chosen[o] ?? ''} onChange={(e) => set(o, e.target.value)}><option value="">The project above</option>{projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}</select>
        </label></div>
      ))}
    </details>
  );
}

/** In Settings, when no sample is loaded: load it beside whatever the person has entered. */
export function SampleAgain({ projects, chosen, busy, isAdmin, onSample, problem }: { problem?: string | null; projects: { key: string; name: string }[]; chosen: string; busy: boolean; isAdmin: boolean; onSample: (k: string) => void }) {
  const [key, setKey] = useState(chosen);
  // only a project that is there: the remembered one may be in the trash
  const target = projects.some((p) => p.key === key) ? key : '';
  return (
    <>
      <p className="muted">No sample is loaded. Loading it keeps what you entered.</p>
      {problem && <div className="banner bad" role="alert">{problem}</div>}
      <div className="row">
        <label className="inline">Project for the upgrade work items{' '}
          <select disabled={!isAdmin} value={target} onChange={(e) => setKey(e.target.value)}><option value="">Choose a project</option>{projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}</select>
        </label>
        <button disabled={busy || !isAdmin || !target} onClick={() => onSample(target)}>Load the starter data</button>
        {!ownProject(projects) && isAdmin && <NoProject onMade={onSample} />}
      </div>
      {!target && isAdmin && <p className="muted small">Choose a project above, or create a starter project.</p>}
    </>
  );
}

/** What can be done with an entry, by its state. */
export function Ways({ item, isAdmin, onPick, onEndException }: { item: ClockItem; isAdmin: boolean; onPick: (mode: 'upgrade' | 'retire' | 'exception') => void; onEndException: () => void }) {
  const [sure, setSure] = useState(false);
  const ending = !item.held && (item.daysLeft === null || item.daysLeft <= 180);
  return (
    <>
      <h4>{ending ? 'Three ways to end this' : item.held === 'exception' ? 'Signed for, until its end date' : 'Record a change'}</h4>
      <div className="row">
        <button onClick={() => onPick('upgrade')}>Upgraded</button>
        {item.held !== 'retired' && <button onClick={() => onPick('retire')}>Retired</button>}
        {item.held !== 'retired' && <button onClick={() => onPick('exception')}>{!isAdmin ? 'Ask an administrator for an exception' : item.held === 'exception' ? 'A new exception' : 'Exception'}</button>}
        {item.held === 'exception' && isAdmin && (sure
          ? <><span>End it today? The entry counts as past support again if its date has passed.</span><button className="primary" onClick={onEndException}>Yes, end it</button><button onClick={() => setSure(false)}>Cancel</button></>
          : <button onClick={() => setSure(true)}>End this exception now</button>)}
      </div>
    </>
  );
}

/** The point of the board: what runs past support that nobody put their name to, and when the next signature runs out. */
export function SignedFor({ items, open }: { items: ClockItem[]; open: (id: string) => void }) {
  const past = items.filter((i) => i.lane === 'past' && !i.held).length;
  const signed = items.filter((i) => i.held === 'exception').sort((a, b) => ((a.component.decision as { until: string }).until).localeCompare((b.component.decision as { until: string }).until));
  if (!past && !signed.length) return null;
  const next = signed[0];
  const d = next?.component.decision as { until: string; approver: string; reason: string } | undefined;
  return (
    <div className="signed" role="status">
      <strong className={past ? 'bad-text' : undefined}>{past} past support with nobody's name on it.</strong>{' '}
      <strong>{signed.length} signed for.</strong>{' '}
      {next && d && <span>The next signature runs out on {fmtDate(d.until)}: <button className="link" onClick={() => open(next.component.id)}>{next.component.name}</button>, signed by {d.approver}, "{d.reason}".</span>}
    </div>
  );
}

/** A file, checked as a coding agent checks it: each runtime, its date, and what the team decided. */
export function FileCheck() {
  const [file, setFile] = useState('Dockerfile');
  const [text, setText] = useState('');
  const [out, setOut] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setErr(null); setOut(null);
    const r = await call<{ result: any }>('checkFile', { file, text });
    if (r.ok) setOut(r.result); else setErr(r.error);
  };
  return (
    <section>
      <div className="card">
        <h3>Check a file</h3>
        <p className="muted">The same check your coding assistant runs before it picks a base image or a runtime. Nothing is added to the list.</p>
        <div className="row"><label className="inline">File name <input size={22} value={file} onChange={(e) => setFile(e.target.value)} /></label></div>
        <textarea rows={5} placeholder="FROM node:20-alpine" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="primary" disabled={!file.trim() || !text.trim()} onClick={() => void run()}>Check it</button>
        {err && <p className="bad-text" role="alert">{err}</p>}
      </div>
      {out && <FileResult result={out} />}
    </section>
  );
}

export function FileResult({ result }: { result: { line: string; found: any[]; unread: { where: string; why: string }[] } }) {
  return (
    <div className="card">
      <p className="headline">{P(result.line)}</p>
      {result.found.map((f) => (
        <article key={`${f.where}${f.product}`} className={`finding ${f.past && !f.exceptionUntil ? 'must' : ''}`}>
          <strong>{P(`${f.label ?? f.product} ${f.release}`)}</strong> <span className="muted small">{P(f.where)}</span>
          <p className={f.signedBy ? 'verdict held-text' : f.past ? 'verdict bad-text' : 'verdict'}>{P(String(f.answer ?? '')).replace(/\d{4}-\d{2}-\d{2}/g, (d) => fmtDate(d))}</p>
          {f.signedBy && f.supportEnds && <p className="muted small">Support ended on {fmtDate(f.supportEnds)}.</p>}
        </article>
      ))}
      {result.unread.map((u) => <p key={u.where} className="muted small">{P(u.where)}: {u.why}</p>)}
    </div>
  );
}

/** A site with no project: one button makes one for the sample. "Remove the starter data" removes it again. */
function NoProject({ onMade, primary }: { onMade: (projectKey: string) => void; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const create = async () => {
    setBusy(true);
    const r = await call<{ key: string }>('createSampleProject');
    setBusy(false);
    if (!r.ok) { setMsg(r.error); return; }
    onMade(r.key); // the same click loads the sample into it
  };
  return <><button className={primary ? 'primary' : undefined} disabled={busy} onClick={() => void create()}>Create a starter project and load it</button>{msg && <span role="alert">{msg}</span>}</>;
}

/** Your teams, read from the graph as you. When it says nothing, the project lead is shown and the reason is said. */
function Teams({ projectKey, owner, onPick }: { projectKey?: string; owner?: string; onPick: (team: string) => void }) {
  const [out, setOut] = useState<{ teams: string[]; lead: string | null; couldNotRead: string | null } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const look = async () => {
    const r = await call<{ teams: string[]; lead: string | null; couldNotRead: string | null }>('getTeams', { projectKey });
    if (r.ok) setOut(r); else setMsg(r.error);
  };
  if (msg) return <span className="muted">{msg}</span>;
  if (!out) return <button className="link" onClick={() => void look()}>Show your teams</button>;
  return <span>{out.teams.length ? `Your teams: ${out.teams.join(', ')}` : out.lead ? `Project lead: ${out.lead}` : 'No team or lead to show'}{out.couldNotRead ? <span className="muted"> {out.couldNotRead}</span> : null}{out.teams.filter((t) => t !== owner).map((t) => <button key={t} className="link" onClick={() => onPick(t)}>Make {t} the owner</button>)}</span>;
}

/** An exception somebody asked for (in the app or in chat). It holds nothing until an administrator approves it. */
function Waiting({ request, admin, onApprove, onDecline }: { request: { reason: string; until: string; requestedBy?: string }; admin: boolean; onApprove: () => void; onDecline: () => void }) {
  return (
    <div className="banner">
      <p>An exception is waiting until {fmtDate(request.until)}: {request.reason}{request.requestedBy ? ` (asked by ${request.requestedBy})` : ''}.</p>
      {admin && <><button className="primary" onClick={onApprove}>Approve the exception</button> <button onClick={onDecline}>Decline</button></>}
      {!admin && <p className="muted small">A Jira administrator approves or declines it.</p>}
    </div>
  );
}

/** On an upgrade work item: which component, when its support ends, and what was decided. */
export function IssuePanel() {
  const [out, setOut] = useState<{ component: Component | null; settings?: AppSettings | null } | null>(null);
  const [info, setInfo] = useState<ProductInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  setPresentation(recallView());
  useEffect(() => {
    void (async () => {
      const r = await call<{ component: Component | null; settings?: AppSettings | null }>('getPanel');
      if (!r.ok) { setErr(r.error); return; }
      setOut(r);
      const c = r.component;
      if (!c) return;
      if (isSampleId(c.id) && savedInfo(c.product).product) { setInfo(savedInfo(c.product)); return; }
      const p = await call<{ product: any; readAt: string; from: string; url: string }>('eolProduct', { slug: c.product });
      setInfo(p.ok ? { product: p.product, readAt: p.readAt, from: p.from, url: p.url } : { url: `https://endoflife.date/${c.product}`, error: p.error });
    })();
  }, []);
  const wrap = (body: React.ReactNode) => <div className="panel">{body}</div>;
  if (err) return wrap(<p className="muted">{err}</p>);
  if (!out) return wrap(<p className="muted">Loading.</p>);
  const c = out.component;
  if (!c) return wrap(<p>This work item was not opened by Support Clock. Open Support Clock from the Apps menu to see the list.</p>);
  if (!info) return wrap(<p className="muted">Reading the end date.</p>);
  const settings = { ...DEFAULT_SETTINGS, ...(out.settings ?? {}) } as AppSettings;
  const item = evaluate(c, info.product, settings.asOf ?? todayIso(), settings);
  const upgrade = async (version: string) => {
    const r = await call<{ release: string }>('upgradeFromPanel', { version });
    setSaid(r.ok ? `Recorded: upgraded to ${r.release}.` : r.error);
  };
  return <PanelView item={item} url={info.url} onOpen={() => void openApp()} onUpgrade={(v) => void upgrade(v)} said={said} />;
}

export function PanelView({ item, url, onOpen, onUpgrade, said }: { item: ClockItem; url?: string; onOpen: () => void; onUpgrade?: (version: string) => void; said?: string | null }) {
  const c = item.component;
  const [version, setVersion] = useState('');
  return (
    <div className="panel">
      <p><strong>{P(c.name)}</strong> <span className="muted">{P(`${c.product} ${c.version}`)}{c.owner ? `, ${c.owner}` : ''}</span></p>
      <p className={`bigdate ${item.display}`}>{item.label}</p>
      <p>{item.display === 'held' && item.end.date ? `End of support: ${fmtDate(item.end.date)}. ` : ''}{P(item.end.note ?? '')} {url && <a href={url} target="_blank" rel="noreferrer">{P(url)}</a>}</p>
      <table className="facts"><tbody>
        <tr><th>Owner</th><td>{c.owner ?? 'not set'}</td><th>Where</th><td>{c.where ? P(c.where) : 'not set'}</td></tr>
        <tr><th>Time left</th><td>{daysWords(item.daysLeft)}</td><th>Decision</th><td>{c.decision?.kind === 'exception' ? `Signed by ${c.decision.approver} until ${fmtDate(c.decision.until)}: ${c.decision.reason}` : c.decision?.kind === 'retired' ? `Retired ${fmtDate(c.decision.date)}` : c.decision?.kind === 'upgraded' ? 'Upgraded' : 'No decision yet'}</td></tr>
      </tbody></table>
      {c.request && <p>An exception is asked for until {fmtDate(c.request.until)}: {c.request.reason}</p>}
      {onUpgrade && <form className="row" onSubmit={(e) => { e.preventDefault(); if (version.trim()) onUpgrade(version.trim()); }}><input size={16} placeholder="New version" value={version} onChange={(e) => setVersion(e.target.value)} /><button type="submit" disabled={!version.trim()}>Record the upgrade</button></form>}
      {said && <p role="status">{said}</p>}
      <p className="muted small">An exception is asked for in Support Clock. <button className="link" onClick={onOpen}>Open Support Clock</button></p>
    </div>
  );
}

/** Opens the app's own page, built from where the panel is running (never typed in). */
async function openApp(): Promise<void> {
  if (import.meta.env.VITE_MOCK) return;
  const { view, router } = await import('@forge/bridge');
  const m = /^ari:cloud:ecosystem::extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//i.exec(String(((await view.getContext()) as { localId?: string }).localId ?? ''));
  if (m) await router.navigate(`/jira/apps/${m[1]}/${m[2]}`);
}

/** A work item key that opens the work item. Inside a card button it must not open the card too. */
function WorkLink({ itemKey }: { itemKey: string }) {
  const open = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (import.meta.env.VITE_MOCK) return;
    const { router } = await import('@forge/bridge');
    await router.open(`/browse/${itemKey}`);
  };
  return <a className="chip" href={`/browse/${itemKey}`} onClick={(e) => void open(e)}>{itemKey}</a>;
}
