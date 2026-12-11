import { useCallback, useEffect, useMemo, useState } from 'react';
import { judgeData, modelKey, plain, readTicket, strings, unpackText, type CvData, type Profile } from '@cg/engine-cold-verdict';
import { call, type AppState, type TicketMeta } from './backend';
import { HoldsScreen } from './Holds';
import { LotScreen } from './Lot';
import { MethodScreen } from './Method';
import { ProductScreen } from './Product';
import { SettingsScreen } from './Settings';
import { TicketsScreen, LotBar } from './Tickets';
import { Panel } from './Panel';
import { view } from '@forge/bridge';
import type { Ctx, Row } from './ctx';

type Tab = 'tickets' | 'lot' | 'product' | 'holds' | 'method' | 'settings';
const TABS: [Tab, string][] = [['tickets', 'Records'], ['lot', 'Lots'], ['product', 'Product'], ['holds', 'Holds'], ['method', 'Method'], ['settings', 'Settings']];

/** Files already read stay on screen while the record they belong to is unchanged. */
function keepFiles(was: AppState | null, now: AppState): AppState {
  if (!was) return now;
  const same = new Set(now.tickets.filter((t) => was.tickets.some((o) => o.id === t.id && o.fingerprint === t.fingerprint)).map((t) => t.id));
  return { ...now, files: { ...Object.fromEntries(Object.entries(was.files).filter(([id]) => same.has(id))), ...now.files } };
}

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('tickets');
  const [holdFirst, setHoldFirst] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  /** the work item this box sits on, when it is one */
  const [issue, setIssue] = useState<string | null>(null);
  // a link may name the record to open
  useEffect(() => { (view as any)?.createHistory?.().then((h: any) => { const id = new URLSearchParams(h?.location?.search ?? '').get('ticket'); if (id) { setOpen(id); setTab('tickets'); } }).catch(() => undefined); }, []);
  /** where the whole app lives, for a link from the box on a work item */
  const [appPath, setAppPath] = useState('');
  useEffect(() => { view?.getContext?.().then((c: any) => {
    setIssue(c?.extension?.issue?.key ?? null);
    const m = /extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//.exec(String(c?.localId ?? ''));
    if (m) setAppPath(`/jira/apps/${m[1]}/${m[2]}`);
  }).catch(() => undefined); }, []);
  /** a file too large to keep: judged on this screen only, never sent */
  const [passing, setPassing] = useState<{ meta: TicketMeta; text: string } | null>(null);

  const fail = (e: any) => setFailed(String(e?.message ?? e));
  const reload = useCallback(() => { call('getState').then(setState).catch(fail); }, []);
  useEffect(reload, [reload]);

  const run = useCallback((fn: string, payload?: unknown) => call(fn, payload).then((s) => { setState((was) => (fn === 'loadSample' || fn === 'startEmpty' ? s : keepFiles(was, s))); if (fn === 'loadSample' || fn === 'startEmpty') { setTab('tickets'); setOpen(null); setPassing(null); } }).catch(fail), []);

  // the screen shows the change at once; a refusal puts back what is stored and says why
  const save = useCallback((fn: string, payload: unknown, patch: Partial<AppState>) => {
    setState((s) => (s ? { ...s, ...patch, notice: undefined } : s));
    call<{ notice?: string; error?: string; ok?: boolean }>(fn, payload).then(async (r) => {
      const refused = r?.notice ?? r?.error;
      if (!refused) { if ((r as unknown as Partial<AppState>)?.tickets) setState((was) => keepFiles(was, r as unknown as AppState)); return; }
      const stored = await call('getState');
      setState({ ...stored, notice: refused });
    }).catch(fail);
  }, []);

  const ctx: Ctx | null = useMemo(() => {
    if (!state || !state.loaded) return null;
    const extra = passing ? [passing.meta] : [];
    const tickets = [...state.tickets.filter((t) => t.id !== passing?.meta.id), ...extra];
    const data: CvData = {
      profile: state.profile, profiles: state.profiles, holds: state.holds, tickets, layouts: state.layouts, quality: [],
      files: passing ? { ...state.files, [passing.meta.id]: passing.text } : state.files,
      digests: state.digests,
    };
    const j = judgeData(data);
    const rows: Row[] = tickets.map((meta) => {
      const found = j.find(meta.id);
      const profile: Profile | null = j.allowance[j.keyOf(meta)] ?? null;
      return { meta, read: readTicket(data, meta.id), result: found?.result, profile, lotKey: j.keyOf(meta), text: data.files[meta.id], passing: passing?.meta.id === meta.id };
    });
    return {
      appPath,
      addFile: (id: string, text: string) => setState((s) => (s ? { ...s, files: { ...s.files, [id]: text } } : s)),
      loadFile: async (id: string) => { const r = await call<{ text: string | null }>('getFile', { ticket: id }); if (r.text) { const text = await unpackText(r.text); setState((s) => (s ? { ...s, files: { ...s.files, [id]: text } } : s)); } },
      state, rows, lots: j.lots, allowance: j.allowance, rejected: j.rejected, isSample: !!state.sample, save, run,
      say: (notice: string) => setState((s) => (s ? { ...s, notice } : s)),
      tell: (message: string) => setState((s) => (s ? { ...s, message } : s)),
      openTicket: (id) => { setOpen(id); setTab('tickets'); },
      goProduct: () => setTab('product'),
      goHolds: (id) => { setHoldFirst(id); setTab('holds'); },
      holdFirst,
      judgeOnce: (meta, text) => { setPassing({ meta, text }); setOpen(meta.id); setTab('tickets'); },
      layoutFor: (text) => state.layouts[modelKey(text)],
      t: strings(!!state.settings.presentation),
      setSettings: (settings) => save('saveSettings', { settings }, { settings }),
    };
  }, [state, passing, save, run, appPath, holdFirst]);

  if (failed) return <div className="shell"><div className="panel err"><h2>Could not load</h2><p>{failed}</p><button onClick={() => { setFailed(null); reload(); }}>Try again</button></div></div>;
  if (!state) return <div className="shell"><p className="muted">Loading</p></div>;

  if (issue) {
    if (!ctx) return (
      <div className="shell panelonly">
        <p className="muted">Cold Verdict is not set up here yet. {state.viewer.owner ? 'Start it here, or load the sample from the Apps menu.' : plain('A Jira admin, or a person an admin named, starts it from the Apps menu.', !!state.settings.presentation)}</p>
        {state.viewer.owner && <button className="primary" onClick={() => run('startEmpty', {})}>Start Cold Verdict here</button>}
        {state.notice && <p className="errline" role="alert">{plain(state.notice, !!state.settings.presentation)}</p>}
      </div>
    );
    return <div className="shell panelonly">{state.notice && <p className="errline" role="alert">{plain(state.notice, !!state.settings.presentation)}</p>}<Panel ctx={ctx} issue={issue} /></div>;
  }

  if (!ctx) {
    return (
      <div className="shell first">
        <h1 className="brand big">Cold Verdict</h1>
        <p className="lead">A temperature record becomes release, hold or reject, with the rule shown. The hours of every shipment of a lot are added up, so the next one is judged on what the lot has left.</p>
        <div className="firstbtns">
          <button className="primary" onClick={() => run('loadSample')}>{strings(!!state.settings.presentation).loadSample}</button>
          <button onClick={() => run('startEmpty', {})}>Judge a file</button>
        </div>
        {state.message && <p className="ok">{plain(state.message, !!state.settings.presentation)}</p>}
        {state.notice && <p className="errline">{plain(state.notice, !!state.settings.presentation)}</p>}
        <p className="muted">{strings(!!state.settings.presentation).firstRunNote}</p>
        <figure className="preview">
          <figcaption>What the button above loads: a held record, shown here before you press it</figcaption>
          <p className="bignum num">3 excursions. 76 of 72 allowed hours used. Hold for quality.</p>
          <LotBar name="above 8 and up to 15 degrees" used={76} allowed={72} />
        </figure>
        <ol className="steps">
          <li><strong>Give the lot and its logger file.</strong> The file the logger already made.</li>
          <li><strong>Give the allowance.</strong> The hours the maker's own document allows.</li>
          <li><strong>Read the verdict and its rule.</strong> A named person decides every hold.</li>
        </ol>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <h1 className="brand">Cold Verdict</h1>
        <span className="company">{state.meta?.company}</span>
        <nav>{TABS.map(([k, label]) => <button key={k} className={tab === k ? 'tab on' : 'tab'} onClick={() => { setTab(k); if (k === 'tickets') setOpen(null); }}>{label}{k === 'holds' && waiting(ctx) > 0 ? <span className="badge">{waiting(ctx)}</span> : null}</button>)}</nav>
      </header>
      <main>
        {state.notice && <p className="errline" role="alert">{plain(state.notice, !!state.settings.presentation)}</p>}
        {state.message && <p className="ok" role="status">{plain(state.message, !!state.settings.presentation)}</p>}
        {!state.viewer.owner && state.fairUse.ok && <p className="muted">{plain('You can look at these records. A Jira admin, or a person an admin named, changes them.', !!state.settings.presentation)}</p>}
        {tab === 'tickets' && <TicketsScreen ctx={ctx} open={open} setOpen={setOpen} />}
        {tab === 'lot' && <LotScreen ctx={ctx} />}
        {tab === 'product' && <ProductScreen ctx={ctx} />}
        {tab === 'holds' && <HoldsScreen ctx={ctx} />}
        {tab === 'method' && <MethodScreen ctx={ctx} />}
        {tab === 'settings' && <SettingsScreen ctx={ctx} />}
      </main>
    </div>
  );
}

export function waiting(ctx: Ctx): number {
  return ctx.rows.filter((r) => !r.passing && r.result?.verdict.verdict === 'hold' && !r.result.duplicateOf && !ctx.state.holds.some((h) => h.ticket === r.meta.id && h.status !== 'waiting')).length;
}
