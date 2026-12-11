import { approvedFile, APPROVED_FILE, BUILD_CHECK_SCRIPT, pnpmAllowBuilds } from '@cg/engine-before-install';
import { byRisk, narrow, WORKED, nextAction, type Narrow } from './model';
import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { summarizeRemoval, plural } from '@cg/kit';
import { call } from './api';
import { useScrub } from './scrub';
import {
  emptyState, forOld, fromServer, allowScriptsEntries, allowScriptsText, checkAllowScripts, checkLockfile, lockSaysScripts, readLockfile, sampleLockfile, SAMPLE_LOCK_NAME, RULE_INFO, needsReason, isExample,
  P, isQuoted, ownProject, recallView, rememberView, setPresentation, isPresentation, type AppState, type Check, type Finding, type LockReport, type LockEntry, type RequestRow, type Approval,
} from './model';

type Tab = 'requests' | 'check' | 'approved' | 'lockfile' | 'settings';
const TABS: [Tab, string][] = [['requests', 'Requests'], ['check', 'Check'], ['approved', 'Approved'], ['lockfile', 'Lockfile'], ['settings', 'Settings']];

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>('requests');
  const [check, setCheck] = useState<Check | null>(null);
  const [projects, setProjects] = useState<{ key: string; name: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null); // why a load failed, said beside its button

  const refresh = useCallback(async () => {
    const s = await call<{ state: any }>('getState');
    if (!s.ok) { setError(s.error); setState(emptyState()); return; }
    setError(null);
    const next = fromServer(s.state);
    setState({ ...next, settings: { ...next.settings, presentation: recallView() } });
  }, []);
  const loadProjects = useCallback(() => call<{ projects: { key: string; name: string }[] }>('getProjects').then((r) => r.ok && setProjects(r.projects)), []);
  useEffect(() => {
    void refresh();
    void loadProjects();
  }, [refresh]);

  const saveSettings = useCallback(async (value: AppState['settings']) => {
    setState((cur) => (cur ? { ...cur, settings: value } : cur));
    const r = await call('saveSettings', { value: { ...value, presentation: undefined } });
    if (!r.ok) { setError(`Not saved. ${r.error}`); void refresh(); }
  }, [refresh]);

  const open = async (name: string, version: string, sample?: boolean, from?: string) => {
    setBusy(`Reading ${name} ${version} and the version before it.`);
    setError(null);
    const r = await call<{ check: Check }>('runCheck', { name, version, sample, ...(from ? { from } : {}) });
    setBusy(null);
    if (!r.ok) { setCheck(null); setError(r.error); return; }
    setCheck(r.check);
    setTab('check');
    await refresh();
  };
  const openStored = async (row: RequestRow) => {
    const r = await call<{ check: Check }>('getCheck', { name: row.name, version: row.version });
    if (r.ok) { setCheck(r.check); setTab('check'); } else await open(row.name, row.version, row.sample && isExample(row.name));
  };
  // a panel's button lands on its own package
  useEffect(() => {
    const wish = state?.open;
    if (!wish) return;
    const row = state.requests.find((r) => r.name === wish.name && r.version === wish.version);
    if (row) void openStored(row);
  }, [state?.open?.name, state?.open?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadSample = async (projectKey: string) => {
    setBusy('Making the sample.');
    setLoadProblem(null);
    void loadProjects(); // a project made a moment ago must be in the list
    const r = await call<{ state: any }>('loadSample', { projectKey });
    setBusy(null);
    if (!r.ok) { setError(`Could not create the sample: ${r.error}`); setLoadProblem(`Could not create the sample: ${r.error}`); void loadProjects(); return; }
    await saveSettings({ ...(state as AppState).settings, started: true, projectKey });
    await refresh();
  };
  const removeSample = async (forget = false) => {
    setProblem(null);
    setBusy('Removing the sample.');
    const r = await call<{ removed: string[]; failed: string[]; workItems: number; checks: number; sampleProject?: 'removed' | 'kept'; forgot?: boolean }>('removeSample', forget ? { forget: true } : undefined);
    setBusy(null);
    if (!r.ok) { setError(r.error); setProblem(r.error); return; }
    setNotice(r.forgot ? 'The sample is out of the app. Its work items stay in Jira.' : `Removed ${plural(r.workItems, 'work item')} and ${plural(r.checks, 'check')}. Nothing else was touched.${r.sampleProject === 'removed' ? ' The starter project held nothing else and is moved to Jira\'s trash.' : r.sampleProject === 'kept' ? ' The starter project is kept: it holds work items the sample did not make.' : ''}`);
    setCheck(null);
    if (r.sampleProject === 'removed') await loadProjects(); // the project in the trash leaves the list
    await refresh();
  };

  setPresentation(!!state?.settings.presentation);
  if (!state) return <Shell><p className="muted">Loading Before Install.</p></Shell>;
  const first = !state.settings.started && !state.sample && state.requests.length === 0;

  return (
    <Shell presentation={!!state.settings.presentation}>
      {busy && <div className="banner">{busy}</div>}
      {state.fairUse && !state.fairUse.ok && <div className="banner bad" role="alert">{state.fairUse.message}</div>}
      {error && <div className="banner bad" role="alert">{error} <button className="link" onClick={() => { setError(null); void refresh(); }}>Close</button></div>}
      {notice && <div className="banner ok">{notice} <button className="link" onClick={() => setNotice(null)}>Close</button></div>}
      {first ? (
        <FirstRun isAdmin={state.isAdmin} projects={projects} busy={!!busy} presentation={!!state.settings.presentation}
          onSample={loadSample} onOwn={(k) => { void saveSettings({ ...state.settings, started: true, ...(k && state.isAdmin ? { projectKey: k } : {}) }); setTab('check'); }} />
      ) : (
        <>
          <nav className="tabs" aria-label="Before Install">
            {TABS.map(([id, label]) => <button key={id} className={tab === id ? 'tab on' : 'tab'} onClick={() => setTab(id)}>{label}</button>)}
          </nav>
          {tab === 'requests' && <Requests state={state} openRow={openStored} onNew={() => { setCheck(null); setTab('check'); }} />}
          {tab === 'check' && <CheckScreen state={state} check={check} onCheck={open} setError={setError} refresh={refresh} busy={!!busy} setCheck={setCheck} />}
          {tab === 'approved' && <Approved state={state} />}
          {tab === 'lockfile' && <Lockfile state={state} onPick={(n, v) => void open(n, v, state.sample && isExample(n) ? true : undefined)} />}
          {tab === 'settings' && <SettingsView state={state} projects={projects} save={saveSettings} onSample={loadSample} onRemove={() => void removeSample()} onForget={() => void removeSample(true)} problem={problem} loadProblem={loadProblem} busy={!!busy} />}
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
      <header className="top"><h1>Before Install</h1><span className="tag">See what a new package version runs at install, and what changed, before anyone approves it.</span></header>
      {children}
    </div>
  );
}

// ---------- 1. first run ----------
export function FirstRun({ projects, busy, presentation, isAdmin, onSample, onOwn }: { projects: { key: string; name: string }[]; busy: boolean; presentation: boolean; isAdmin?: boolean; onSample: (k: string) => void; onOwn: (k: string) => void }) {
  const [key, setKey] = useState('');
  useEffect(() => { if (!key && ownProject(projects)) setKey(ownProject(projects)); }, [projects, key]);
  return (
    <section className="card first">
      <h2>Approve a package with evidence.</h2>
      <p className="muted">For the tech lead who is asked to approve a dependency update.</p>
      <p className="muted small">Approving needs a Jira administrator by default. Settings can let the administrators of the request project approve too.</p>
      <div className="worked" aria-label="A worked result">
        <p className="mono"><strong>{WORKED.line}</strong></p>
        {WORKED.rows.map((r) => <p key={r.rule} className="mono small"><b>{r.what}</b> {r.file}:{r.line} <span className="muted">{r.text}</span></p>)}
        <p className="muted small">The example is two built in packages, so you can repeat it. Press the first button to open this example.</p>
      </div>
      <p>Name a package and a version. Before Install opens that version and the one before it, reads the files as text, and shows each line a rule found, marked new or was there before. Nothing in the package is ever run.</p>
      <p className="muted">It says what it found and what it did not find. It never says "safe".</p>
      {/* one button stands out, none is shown that cannot be pressed, and a project is only asked for after it */}
      <div className="row">
        {key && isAdmin !== false && <button className="primary" disabled={busy} onClick={() => onSample(key)}>Load the starter data</button>}
        {!ownProject(projects) && isAdmin !== false && <NoProject primary={!key} onMade={onSample} />}
        <button className={isAdmin === false ? 'primary' : undefined} disabled={busy} onClick={() => onOwn(key)}>Check a package</button>
      </div>
      <label className="inline small">Or use a project you already have{' '}
        <select value={key} onChange={(e) => setKey(e.target.value)}>
          <option value="">{projects.length ? 'Choose a project' : 'No projects found'}</option>
          {projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
        </select>
      </label>
      {isAdmin === false && <p className="muted small">Only a Jira administrator may load the starter data. Anyone may check a package.</p>}
      {!presentation && <p className="muted">The sample is two made up packages, garden-utils and garden-seed-index, and one real one, esbuild. Ours are text we wrote and are never run, and the address one of them calls cannot exist. esbuild is read from the public registry when you open it. The sample adds 4 requests as work items, marked with a sample label, and one button removes them.</p>}
    </section>
  );
}

// ---------- 6. requests ----------
function Requests({ state, openRow, onNew }: { state: AppState; openRow: (r: RequestRow) => void; onNew: () => void }) {
  const [find, setFind] = useState('');
  const shown = state.requests.filter((r) => !find || `${r.name} ${r.version} ${r.state} ${r.workItem ?? ''}`.toLowerCase().includes(find.toLowerCase()));
  if (!state.requests.length) return <section className="card"><h3>Requests</h3><p className="muted">No requests yet.</p><button className="primary" onClick={onNew}>Check a package</button></section>;
  return (
    <section>
      <div className="row"><button onClick={onNew}>New request</button><input placeholder="Search the requests" value={find} onChange={(e) => setFind(e.target.value)} /><span className="muted small">{shown.length} of {state.requests.length}. Name a package, read it, then open a request for it.</span></div>
      <table className="grid">
        <thead><tr><th>Package</th><th>Version</th><th>State</th><th>Work item</th></tr></thead>
        <tbody>{shown.map((r) => (
          <tr key={r.id} onClick={() => openRow(r)} style={{ cursor: 'pointer' }}>
            <td className="mono">{r.name}</td><td className="mono">{r.version}</td><td><span className={`state ${r.state}`}>{r.state}</span></td><td className="mono">{r.workItem && <a href={`/browse/${r.workItem}`} onClick={(e) => { e.stopPropagation(); void openPath(e, `/browse/${r.workItem}`); }}>{r.workItem}</a>}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="muted small">Open a row to read the version again. States: requested, checked, approved, refused.</p>
    </section>
  );
}

// ---------- 2 to 5. the check, the diff, a finding, the approval ----------
function CheckScreen({ state, check, onCheck, setError, refresh, busy, setCheck }: { state: AppState; check: (Check & { comparedWith?: string }) | null; onCheck: (n: string, v: string, sample?: boolean, from?: string) => void; setError: (e: string | null) => void; refresh: () => Promise<void>; busy: boolean; setCheck: (c: Check | null) => void }) {
  const [name, setName] = useState('');
  const [version, setVersion] = useState('');
  const [from, setFrom] = useState('');
  // what is open shows in the boxes, so it can be read again or compared
  useEffect(() => { if (check) { setName(check.name); setVersion(check.version); if (!check.comparedWith) setFrom(''); } }, [check?.name, check?.version, check?.comparedWith]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <div className="card">
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (!busy && name && version) onCheck(name, version, state.sample && isExample(name) ? true : undefined, from); }}>
          <input className="mono" placeholder="package name, for example left-pad" value={name} onChange={(e) => { setName(e.target.value.trim()); setFrom(''); }} size={38} />
          <input className="mono" placeholder="version, for example 1.3.0" value={version} onChange={(e) => setVersion(e.target.value.trim())} size={26} />
          <input className="mono" placeholder="Compare with (optional)" value={from} onChange={(e) => setFrom(e.target.value.trim())} size={22} />
          <button type="submit" className="primary" disabled={busy || !name || !version}>Check</button>
        </form>
        {!check && <p className="muted">Name a package and a version.</p>}
      </div>
      {check && <Diff key={`${check.name}@${check.version}@${check.previousVersion ?? ''}@${check.comparedWith ?? ''}`} check={check} state={state} setError={setError} refresh={refresh} setCheck={setCheck} onCheck={onCheck} />}
    </section>
  );
}

/** The lines around a finding, each its own row, so none is pushed out of sight. */
/** A finding is named by what was found. The code stays on the finding's own page, beside the rule's source. */
export const ruleLabel = (rule: string) => P(RULE_INFO[rule as keyof typeof RULE_INFO]?.title ?? rule);

export function Around({ lines, hit }: { lines: { n: number; text: string }[]; hit: number }) {
  return <pre className="codeblock around" data-verbatim>{lines.map((l) => <span key={l.n} className={l.n === hit ? 'hit' : undefined}>{`${String(l.n).padStart(4, ' ')}  ${l.text}`}</span>)}</pre>;
}

const sev = (f: Finding) => (f.severity === 'finding' ? 'finding' : 'info');

/** How much of what was found is new, at a glance. */
function CountBar({ findings }: { findings: Finding[] }) {
  const fresh = findings.filter((f) => f.isNew).length;
  const runs = findings.filter((f) => f.atInstall).length;
  return (
    <div className="counts">
      <div className="countbar" aria-hidden="true"><span className="new" style={{ flex: fresh }} /><span className="old" style={{ flex: findings.length - fresh }} /></div>
      <p className="small">{fresh} new, {findings.length - fresh} there before. {runs} {runs === 1 ? 'runs' : 'run'} at install.</p>
    </div>
  );
}

export function Diff({ check, state, setError, refresh, setCheck, onCheck }: { check: Check & { comparedWith?: string; kept?: { from: string; by: string; reasons: Record<string, string> } }; state: AppState; setError: (e: string | null) => void; refresh: () => Promise<void>; setCheck: (c: Check | null) => void; onCheck: (n: string, v: string, sample?: boolean, from?: string) => void }) {
  const [open, setOpen] = useState<Finding | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>(() => ({ ...(check.kept?.reasons ?? {}) }));
  const [refuseReason, setRefuseReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [again, setAgain] = useState(false);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  const counted = needsReason(check);
  const keptCount = Object.keys(check.kept?.reasons ?? {}).length;
  const [oneWhy, setOneWhy] = useState('');
  const oldLines = check.previousVersion ? counted.filter((f) => !f.isNew) : [];
  const oldEmpty = oldLines.filter((f) => !(reasons[f.id] ?? '').trim());
  const nothingNew = oldLines.length > 1 && oldLines.length === counted.length;
  const [only, setOnly] = useState<Narrow>('all');
  // what is shown may be narrowed; what needs a reason never is
  const fresh = byRisk(narrow(counted.filter((f) => f.isNew), only));
  const old = byRisk(narrow(counted.filter((f) => !f.isNew), only));
  const info = narrow(check.findings.filter((f) => f.severity === 'info'), only);
  // approved means THESE bytes: the same name and version with another fingerprint is not approved
  const approved = state.approvals.find((a) => a.name === check.name && a.version === check.version && a.state === 'approved' && !!check.fingerprint && a.fingerprint === check.fingerprint);
  const otherBytes = !approved && state.approvals.find((a) => a.name === check.name && a.version === check.version && a.state === 'approved');
  const refused = state.approvals.find((a) => a.name === check.name && a.version === check.version && a.state === 'refused');

  const doApprove = async (given: Record<string, string> = reasons) => {
    setMsg(null);
    setSaving(true);
    const r = await call<{ approval: any }>('approveCheck', { name: check.name, version: check.version, reasons: given });
    if (!r.ok) { setSaving(false); setMsg(r.error); return; }
    await refresh();
    setSaving(false);
  };
  const doRefuse = async () => {
    setMsg(null);
    setSaving(true);
    const r = await call('refuseCheck', { name: check.name, version: check.version, reason: refuseReason });
    if (!r.ok) { setSaving(false); setMsg(r.error); return; }
    await refresh();
    setSaving(false);
  };

  const row = (f: Finding) => (
    <button key={f.id + f.text} className={`frow ${f.severity === "finding" && f.isNew ? "new" : "old"} ${sev(f)}`} onClick={() => setOpen(f)}>
      <span className="rule">{ruleLabel(f.rule)}</span>
      <span className="where">{f.file}{f.line ? `:${f.line}` : ''}</span>
      <span className="code" {...(isQuoted(f) ? { 'data-verbatim': true } : {})}>{f.text}</span>
      {f.atInstall && <span className="chip">runs at install</span>}
    </button>
  );

  return (
    <div>
      <div className={`verdict ${check.verdict.level}`} role="status">
        <div className="headline">{P(check.line)}</div>
        <div className="words">{P(check.verdict.words)}</div>
        <p className="nextaction"><strong>Next:</strong> {nextAction({ level: check.verdict.level, newCount: counted.filter((f) => f.isNew).length, oldCount: oldLines.length, canApprove: !!state.canApprove, approved: !!approved, refused: !!refused && !approved, nothingNew })} <a href="#approval">Go to Approval</a></p>
      </div>
      {counted.length > 1 && <CountBar findings={counted} />}
      {check.notes.length > 0 && <div className="banner bad">{check.notes.join(' ')}</div>}
      {check.noPrevious && <p className="muted">No earlier version was found to compare with.</p>}
      {check.findings.length > 1 && <div className="row">{([['all', 'Everything'], ['new', 'New only'], ['install', 'Runs at install']] as const).map(([id, label]) => <button key={id} type="button" className={only === id ? 'tab on' : 'tab'} onClick={() => setOnly(id)}>{label}</button>)}</div>}
      {counted.length === 0 && <p className="muted">Nothing found by these rules. This is not a statement that it is safe. Plain rules miss things.</p>}
      {check.previousVersion && counted.length > 0 && counted.every((f) => !f.isNew) && <p className="kept">Nothing new since {check.previousVersion}. Every line below was there before.</p>}
      {fresh.length > 0 && <><h3>New in {check.version}{check.previousVersion ? ` (since ${check.previousVersion})` : ''}</h3><div className="diff">{fresh.map(row)}</div></>}
      {old.length > 0 && <><h3>Was there before</h3><div className="diff">{old.map(row)}</div></>}
      {info.length > 0 && <><h3>Information</h3><div className="diff">{info.map(row)}</div></>}

      {open && <div className="scrim" onClick={() => setOpen(null)} />}
      {open && (
        <aside className="card detail" aria-label="Finding">
          <div className="row between"><h3>{open.rule} {P(RULE_INFO[open.rule].title)}</h3><button onClick={() => setOpen(null)}>Close</button></div>
          <p className="mono big">{open.file}{open.line ? `, line ${open.line}` : ''}</p>
          <pre className="codeblock" {...(isQuoted(open) ? { 'data-verbatim': true } : {})}>{open.text}</pre>
          {open.around && <Around lines={open.around} hit={open.line} />}
          <p>{open.isNew ? 'New in this version.' : 'Was there before.'}{open.atInstall ? ' This file runs at install.' : ''}</p>
          <p><strong>Why the rule exists.</strong> {P(RULE_INFO[open.rule].why)}</p>
          <p className="muted small">Source: {P(RULE_INFO[open.rule].source)}</p>
          <p className="small muted">Finding id <span className="mono">{open.id}</span> <button className="link" onClick={() => { void navigator.clipboard?.writeText(open.id); setCopied(open.id); }}>{copied === open.id ? 'Copied' : 'Copy the finding id'}</button></p>
          <Explanation name={check.name} version={check.version} findingId={open.id} />
        </aside>
      )}

      {state.requests.find((r) => r.name === check.name && r.version === check.version && r.workItem) && <EntersCode workItem={state.requests.find((r) => r.name === check.name && r.version === check.version && r.workItem)!.workItem!} />}
      <h3 id="approval">Approval</h3>
      {refused && !approved && (
        <div className="card bad">Refused by {refused.approver} on {refused.at?.slice(0, 10)}. <Reasons approval={refused} />{state.canApprove && !again && <button className="link" onClick={() => setAgain(true)}>Decide again</button>}</div>
      )}
      {check.verdict.level !== 'blocked' && !approved && <RequestLine state={state} check={check} refresh={refresh} />}
      {check.comparedWith ? (
        <div className="card">
          <p>This reads {check.version} against {check.comparedWith}, a version you picked. A decision is made on the check against the version before it.</p>
          <button className="primary" onClick={() => onCheck(check.name, check.version, state.sample && isExample(check.name) ? true : undefined)}>Check against the version before</button>
        </div>
      ) : approved ? (
        <div className="card ok">Approved for {check.name} {check.version} by {approved.approver} on {approved.at?.slice(0, 10)}. The approval covers this exact version and its fingerprint only. <span className="mono small">{(approved.fingerprint ?? '').slice(0, 24)}</span><Reasons approval={approved} /></div>
      ) : check.verdict.level === 'blocked' ? (
        <div className="card bad">{P(check.verdict.words)}. A version on the list cannot be approved.</div>
      ) : refused && !again ? null : !state.canApprove ? (
        <div className="card"><p>Only a Jira administrator approves or refuses a version. The findings above are yours to read. Open a request, and an administrator decides.</p></div>
      ) : (
        <div className="card">
          {otherBytes && <div className="banner bad" role="alert">{check.name} {check.version} was approved with other bytes. The fingerprint changed, so it needs a new approval.</div>}
          {!!check.droppedFindings && <div className="banner bad" role="alert">{check.droppedFindings} findings were cut from this list. A reason cannot cover them, so this version cannot be approved. Refuse it, or check a smaller package.</div>}
          <p className="muted">A reason for every finding. The approval covers this exact version only. A new version needs a new approval. It is recorded under your name.</p>
          {counted.length === 0 && <p>There is nothing to give a reason for.</p>}
          {check.kept && keptCount > 0 && <p className="kept">{keptCount} {keptCount === 1 ? 'reason is' : 'reasons are'} filled in from the approval of {check.kept.from} by {check.kept.by}, for lines that did not change. Read {keptCount === 1 ? 'it' : 'them'}. {counted.length > keptCount ? <>Give a reason for the {counted.length - keptCount} {counted.length - keptCount === 1 ? 'other' : 'others'}.</> : 'Nothing here needs a new reason.'}</p>}
          {nothingNew && (
            <div className="onewhy">
              <label htmlFor="one-why">One reason for all {oldLines.length} lines. Nothing here is new since {check.previousVersion}.</label>
              <input id="one-why" placeholder="For example: we already run the version before" value={oneWhy} onChange={(e) => setOneWhy(e.target.value)} />
              <button className="primary" disabled={saving || !!check.droppedFindings} onClick={() => void doApprove(forOld(check, reasons, oneWhy))}>{saving ? 'Saving' : `Approve ${check.version}, nothing new`}</button>
            </div>
          )}
          {!nothingNew && oldEmpty.length > 1 && (
            <div className="onewhy">
              <label htmlFor="one-why">One reason for the {oldEmpty.length} lines that were there before</label>
              <input id="one-why" value={oneWhy} onChange={(e) => setOneWhy(e.target.value)} />
              <button type="button" onClick={() => setReasons(forOld(check, reasons, oneWhy))}>Fill them in</button>
            </div>
          )}
          {nothingNew ? (
            <details><summary>Give each line its own reason instead</summary>
          {counted.map((f) => (
            <div key={f.id + f.text} className="reason">
              <label htmlFor={f.id}><span className="rule">{ruleLabel(f.rule)}</span> <span className="where">{f.file}{f.line ? `:${f.line}` : ''}</span> {f.isNew ? <span className="chip yellow">new</span> : <span className="chip">before</span>}{check.kept?.reasons[f.id] !== undefined && check.kept.reasons[f.id] === reasons[f.id] && <span className="chip">from {check.kept.from}</span>}</label>
              <input id={f.id} placeholder="Why is this fine here?" value={reasons[f.id] ?? ''} onChange={(e) => setReasons({ ...reasons, [f.id]: e.target.value })} />
            </div>
          ))}
          <div className="row"><button disabled={saving || !!check.droppedFindings} onClick={() => void doApprove()}>Approve with these reasons</button></div>
            </details>
          ) : (
            <>
          {counted.map((f) => (
            <div key={f.id + f.text} className="reason">
              <label htmlFor={f.id}><span className="rule">{ruleLabel(f.rule)}</span> <span className="where">{f.file}{f.line ? `:${f.line}` : ''}</span> {f.isNew ? <span className="chip yellow">new</span> : <span className="chip">before</span>}{check.kept?.reasons[f.id] !== undefined && check.kept.reasons[f.id] === reasons[f.id] && <span className="chip">from {check.kept.from}</span>}</label>
              <input id={f.id} placeholder="Why is this fine here?" value={reasons[f.id] ?? ''} onChange={(e) => setReasons({ ...reasons, [f.id]: e.target.value })} />
            </div>
          ))}
          <div className="row"><button className="primary" disabled={saving || !!check.droppedFindings} onClick={() => void doApprove()}>{saving ? 'Saving' : `Approve ${check.version}`}</button></div>
            </>
          )}
          <form className="row refuse" onSubmit={(e) => { e.preventDefault(); if (!saving) void doRefuse(); }}><span className="muted small">Or refuse it:</span><input size={44} placeholder="Reason to refuse" value={refuseReason} onChange={(e) => setRefuseReason(e.target.value)} /><button type="submit" disabled={saving}>Refuse</button></form>
          {msg && <p className="bad-text" role="alert">{msg}</p>}
        </div>
      )}
      {check.fingerprint && <p className="muted small">Fingerprint: <span className="mono">{check.fingerprint}</span></p>}
      <button className="link" onClick={() => setCheck(null)}>Clear</button>
    </div>
  );
}

/** The approvals as a file to commit, and the lines a build runs against its own lock file. */
function Guard({ approvals }: { approvals: Approval[] }) {
  const [shown, setShown] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setShown(null); } catch { setShown(text); }
  };
  return (
    <div className="card">
      <h3>Guard your build</h3>
      <p className="muted">Commit the list as <span className="mono">{APPROVED_FILE}</span> and run the script in your build. It fails the build for a script at install that nobody approved, for a refused version, and for a file that differs from the approved one, also for packages brought in by other packages. The lock files of pnpm 9 and later and of yarn do not say which packages have a script, so for those it checks refused versions and changed files only. No address of this app is needed.</p>
      <div className="row">
        <button onClick={() => void copy('list', approvedFile(approvals))}>{copied === 'list' ? 'Copied' : 'Copy the list file'}</button>
        <button onClick={() => void copy('script', BUILD_CHECK_SCRIPT)}>{copied === 'script' ? 'Copied' : 'Copy the build script'}</button>
      </div>
      {shown && <><p className="muted small">The clipboard is closed here. Select the text and copy it.</p><textarea rows={8} readOnly value={shown} onFocus={(e) => e.currentTarget.select()} /></>}
    </div>
  );
}

// ---------- 6. approved list ----------
export function Approved({ state }: { state: AppState }) {
  const good = state.approvals.filter((a) => a.state === 'approved');
  const entries = useMemo(() => allowScriptsEntries(good, good.map((a) => ({ name: a.name, version: a.version, hasInstallScript: !!a.installScript }))), [good]);
  const text = allowScriptsText(entries);
  const [copied, setCopied] = useState(false);
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  const rows = state.approvals.filter((a) => (all || a.state !== 'replaced') && (!find || `${a.name} ${a.version} ${a.approver} ${a.state}`.toLowerCase().includes(find.toLowerCase())));
  if (!state.approvals.length) return <section className="card"><h3>Approved</h3><p className="muted small" data-verbatim>Jira does not stop a build. The build script below does: in an npm project it fails any install script nobody approved here.</p><p className="muted">No approvals yet. Open a request, give each finding a reason and press Approve.</p></section>;
  return (
    <section>
      <p className="muted small" data-verbatim>Jira does not stop a build. The build script below does: in an npm project it fails any install script nobody approved here.</p>
      <div className="row"><input placeholder="Search the decisions" value={find} onChange={(e) => setFind(e.target.value)} />
        <label className="inline"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show replaced ones</label>
        <span className="muted small">{rows.length} of {state.approvals.length}</span></div>
      <table className="grid">
        <thead><tr><th>Package</th><th>Version</th><th>State</th><th>By</th><th>Date</th><th>Bytes</th><th>Why</th></tr></thead>
        <tbody>{rows.map((a, i) => (
          <tr key={i}><td className="mono pkgname">{a.name}</td><td className="mono">{a.version}</td><td><span className={`state ${a.state}`}>{a.state}</span></td><td>{a.approver}</td><td className="mono">{a.at?.slice(0, 10)}</td><td>{a.fingerprint ? <span className="badge ok" title={a.fingerprint}>matches published bytes</span> : <span className="muted small">none recorded</span>}</td><td><Reasons approval={a} /></td></tr>
        ))}</tbody>
      </table>
      <div className="card">
        <h3>{P('The lines for npm')}</h3>
        <p className="muted">{P('npm records which dependencies may run install scripts in the allowScripts field of package.json. Each line below is pinned to the exact version that was approved here.')}</p>
        {text ? <pre className="codeblock" id="allow">{text}</pre> : <p className="muted">No approved version has an install script.</p>}
        {text && <button onClick={() => { void navigator.clipboard?.writeText(text); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button>}
      </div>
      {pnpmAllowBuilds(state.approvals) && (
        <div className="card">
          <h3>For pnpm</h3>
          <p className="muted">The same decisions for <span className="mono">pnpm-workspace.yaml</span>. A refused version is written as false.</p>
          <pre className="codeblock" data-verbatim>{pnpmAllowBuilds(state.approvals)}</pre>
          <button onClick={() => void navigator.clipboard?.writeText(pnpmAllowBuilds(state.approvals))}>Copy for pnpm</button>
        </div>
      )}
      <Guard approvals={state.approvals} />
    </section>
  );
}

// ---------- 7. lockfile ----------
function Lockfile({ state, onPick }: { state: AppState; onPick: (name: string, version: string) => void }) {
  const [report, setReport] = useState<LockReport | null>(null);
  const [builtIn, setBuiltIn] = useState(false);
  const [allow, setAllow] = useState<{ allowed: number; problems: { entry: string; problem: string }[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const onFile = async (f?: File) => {
    if (!f) return;
    setReport(null); setAllow(null); setBuiltIn(false);
    setErr(null); setMsg(null);
    try {
      const text = await f.text();
      if (/(^|[\\/])package\.json$/i.test(f.name)) {
        const problems = checkAllowScripts(text, state.approvals);
        setAllow({ problems, allowed: Object.values((JSON.parse(text) as { allowScripts?: Record<string, unknown> }).allowScripts ?? {}).filter((v) => v === true).length });
        return;
      }
      const noScripts = lockSaysScripts(text) ? '' : ' This lock file does not say which packages run a script at install, so no script is listed from it.';
      const entries = readLockfile(text);
      setMsg('Asking the public list about these versions. Only names and versions leave your browser.');
      // 500 names and versions at a time: the server answers for at most 500
      const mal = new Set<string>();
      let failed: string | null = null;
      let unasked = 0;
      let unread = 0;
      for (let i = 0; i < entries.length; i += 500) {
        const part = entries.slice(i, i + 500);
        const r = await call<{ malicious: { name: string; version: string; id: string }[]; asked: number; unread?: number }>('osvBatch', { entries: part.map((e) => ({ name: e.name, version: e.version })) });
        if (!r.ok) { failed = r.error; unasked += part.length; continue; }
        r.malicious.forEach((m) => mal.add(`${m.name}@${m.version}`));
        unasked += part.length - r.asked;
        unread += r.unread ?? 0;
      }
      setReport(checkLockfile(entries, state.approvals, mal));
      setMsg(((failed ? `The public list did not answer (${failed}) for ${unasked} versions. They were not checked against the malicious list.` : unasked ? `${unasked} versions were not valid names and were not checked against the malicious list.` : '') + (unread ? ` ${unread} advisories could not be opened, so a version listed only there is not counted.` : '') + noScripts).trim() || null);
    } catch (e) { setErr((e as Error).message); }
  };
  // the built in lockfile holds made up names: it is read here in the browser and nothing is asked about it
  const useSampleLock = () => {
    setErr(null); setAllow(null); setBuiltIn(true);
    setReport(checkLockfile(readLockfile(sampleLockfile(state.approvals)), state.approvals));
    setMsg('This is a built in lock file. Nothing was sent anywhere.');
  };
  return (
    <section>
      <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void onFile(e.dataTransfer.files?.[0]); }}>
        <p><strong>Drop a lockfile or a package.json.</strong> package-lock.json, yarn.lock or pnpm-lock.yaml. Only names and versions leave your browser.</p>
        <input type="file" accept=".json,.lock,.yaml,.yml" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      <p className="muted">Or use a sample lockfile: <button className="link" onClick={useSampleLock}>{SAMPLE_LOCK_NAME}</button></p>
      {err && <div className="banner bad" role="alert">{err}</div>}
      {msg && <div className="banner">{msg}</div>}
      {!report && !allow && !err && <p className="muted">Drop a lockfile above, or try a sample one. You then see every version in it that nobody approved.</p>}
      {report && (
        <>
          <p className="headline">{report.total} versions. {report.approved} approved. {report.noApproval.length} with no approval. {report.changedFingerprint.length} with a changed fingerprint. {report.noIntegrity.length} with no fingerprint. {report.malicious.length} on the malicious list.</p>
          <Names title="On the malicious list" cls="bad" items={report.malicious} onPick={onPick} builtIn={builtIn} />
          <Names title="Fingerprint changed since the approval" cls="bad" items={report.changedFingerprint} onPick={onPick} builtIn={builtIn} />
          <Names title="No fingerprint in the lockfile for an approved version" cls="warn" items={report.noIntegrity} onPick={onPick} builtIn={builtIn} />
          <Names title="Install script that no approval covers" cls="warn" items={report.scriptsUncovered} onPick={onPick} builtIn={builtIn} />
          <Names title="No approval" cls="" items={report.noApproval} onPick={onPick} builtIn={builtIn} />
        </>
      )}
      {allow && (
        <div className="card">
          <h3>allowScripts in this package.json</h3>
          {allow.problems.length ? <table className="grid"><tbody>{allow.problems.map((a) => <tr key={a.entry}><td className="mono">{a.entry}</td><td>{a.problem}</td></tr>)}</tbody></table>
            : allow.allowed ? <p className="ok-text">Every entry has an approval in Jira.</p>
              : <p>This package.json allows no install script, so there is nothing to compare. It holds ranges of versions, not the ones you have: drop the lock file to check those.</p>}
        </div>
      )}
    </section>
  );
}
function Names({ title, items, cls, onPick, builtIn }: { title: string; items: LockEntry[]; cls: string; onPick: (name: string, version: string) => void; builtIn: boolean }) {
  if (!items.length) return null;
  return (
    <div className={`card ${cls}`}>
      <h3>{title} <span className="count">{items.length}</span></h3>
      <p className="mono small">{items.slice(0, 60).map((e) => (
        // the made up names of the built in lock file are never asked of the registry
        builtIn && !isExample(e.name) ? <span key={`${e.name}@${e.version}`} className="pick">{e.name} {e.version}</span>
          : <button key={`${e.name}@${e.version}`} className="link pick" onClick={() => onPick(e.name, e.version)}>{e.name} {e.version}</button>
      ))}{items.length > 60 ? `and ${items.length - 60} more` : ''}</p>
    </div>
  );
}

// ---------- 8. settings ----------
export function SettingsView({ state, projects, save, onSample, onRemove, onForget, problem, loadProblem, busy }: { loadProblem?: string | null; state: AppState; projects: { key: string; name: string }[]; save: (s: AppState['settings']) => void; onSample: (k: string) => void; onRemove: () => void; onForget: () => void; problem: string | null; busy: boolean }) {
  const [sure, setSure] = useState(false);
  const [key, setKey] = useState(state.settings.projectKey ?? '');
  const s = state.settings;
  // only a project that is there: the remembered one may be in the trash
  const target = [s.projectKey, key].find((k) => !!k && projects.some((p) => p.key === k)) ?? '';
  return (
    <section>
      <div className="card">
        <h3>Project for requests</h3>
        <p className="muted">Requests and the sample are work items in this project.</p>
        <label className="inline"><select disabled={!state.isAdmin} value={s.projectKey ?? ''} onChange={(e) => { setKey(e.target.value); save({ ...s, projectKey: e.target.value || undefined }); }}>
          <option value="">Not set</option>{projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}</select></label>
        <div className="row"><label className="inline"><input type="checkbox" disabled={!state.isAdmin} checked={!!s.projectAdminsApprove} onChange={(e) => save({ ...s, projectAdminsApprove: e.target.checked })} /> Administrators of that project may approve too (a Jira administrator's switch)</label></div>
      </div>
      <div className="card">
        <h3>Presentation view</h3>
        <p className="muted">Plain words instead of outside names. Findings and numbers do not change.</p>
        <label><input type="checkbox" checked={!!s.presentation} onChange={(e) => { rememberView(e.target.checked); save({ ...s, presentation: e.target.checked }); }} /> Presentation view</label>
      </div>
      <div className="card">
        <h3>Help</h3>
        <p>Name a package and a version on the Check tab. The app reads that version and the one before it, as text. Findings in yellow are new. Findings in grey were there before. Give a reason for each finding to approve. The approval covers that version only.</p>
        <p>A version on the public malicious list is blocked and cannot be approved. "Nothing found" never means safe: plain rules miss things.</p>
      </div>
      <div className="card">
        <h3>Privacy and fair use</h3>
        <p>Only package names and versions leave this site, to the public registry and the public list. Package files are read in memory and never stored. Nothing in a package is run. No paid calls are made.</p>
        {state.fairUse && <p>This month: {state.fairUse.runs} of {state.fairUse.runCap} checks, {state.fairUse.used} of {state.fairUse.cap} GB seconds. {state.fairUse.ok ? '' : state.fairUse.message}</p>}
      </div>
      <div className="card">
        <h3>Sample</h3>
        {loadProblem && <div className="banner bad" role="alert">{loadProblem}</div>}
        {problem && <div className="banner bad" role="alert">{problem} <button disabled={busy} onClick={onForget}>Forget the starter data</button></div>}
        {state.sample ? (
          <>
            <p>The sample made {plural(state.ledger?.items.filter((i) => i.kind === 'issue').length ?? 0, 'work item')} and {plural(state.requests.filter((r) => r.sample && r.state !== 'requested').length, 'check')}.</p>
            {!sure ? <button disabled={busy || !state.isAdmin} onClick={() => setSure(true)}>Remove the starter data</button> : (
              <div className="row"><span>Remove only what the sample made?</span><button className="primary" disabled={busy} onClick={() => { setSure(false); onRemove(); }}>Yes, remove it</button><button onClick={() => setSure(false)}>Cancel</button></div>
            )}
          </>
        ) : <div className="row"><span className="muted">No sample is loaded.</span><button disabled={busy || !state.isAdmin || !target} onClick={() => onSample(target)}>Load the starter data</button>{!target && state.isAdmin && <span className="muted small">Choose a project above, or create a starter project.</span>}{!ownProject(projects) && state.isAdmin && <NoProject onMade={onSample} />}</div>}
      </div>
    </section>
  );
}
void summarizeRemoval; void isPresentation;

/** On a request's work item: what was found, what was decided and why, and a way into the app. */
export function IssuePanel() {
  const [out, setOut] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  setPresentation(recallView());
  useScrub(ref, recallView(), P);
  useEffect(() => { void call<any>('getPanel').then((r) => (r.ok ? setOut(r) : setErr(r.error))); }, []);
  return (
    <div ref={ref}>
      {err ? <div className="panel"><p className="muted">{err}</p></div>
        : !out ? <div className="panel"><p className="muted">Loading.</p></div>
        : <PanelView out={out} onOpen={() => void openApp()} />}
    </div>
  );
}

export function PanelView({ out, onOpen }: { out: any; onOpen: () => void }) {
  if (!out.request) return <div className="panel"><p>This work item holds no package request. Open Before Install from the Apps menu to make one.</p></div>;
  return (
    <div className="panel">
      <p className="headline">{out.line ? P(out.line) : `${out.request.name} ${out.request.version}: not read yet.`}</p>
      {out.words && <p className="muted">{P(out.words)}</p>}
      {out.fresh?.length > 0 && <p className="mono small">New: {out.fresh.map((f: { rule: string; file: string; line: number }) => `${ruleLabel(f.rule)} (${f.file.replace(/^\((.*)\)$/, '$1')}${f.line ? `:${f.line}` : ''})`).join(', ')}</p>}
      <p><span className={`state ${out.decision?.state ?? out.request.state}`}>{out.decision?.state ?? out.request.state}</span>{out.decision ? ` by ${out.decision.by} on ${out.decision.on}` : ' Not decided. Do not install it yet.'}</p>
      {out.decision?.reasons?.length > 0 && <ul className="plain small">{out.decision.reasons.map((r: { where: string; why: string }) => <li key={r.where + r.why}><span className="mono">{r.where}</span>: {r.why}</li>)}</ul>}
      <p className="muted small">{out.decision?.state === 'approved' ? 'Approved for this exact version. Another version needs a new approval.' : out.decision?.state === 'refused' ? 'Do not install this version.' : 'Read the lines and decide in Before Install.'} <button className="link" onClick={onOpen}>Open Before Install</button></p>
    </div>
  );
}

/** The explanation the assistant saved for this finding. It never changes a verdict. */
function Explanation({ name, version, findingId }: { name: string; version: string; findingId: string }) {
  const [text, setText] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void call<{ explanations: Record<string, string> }>('getCheck', { name, version }).then((r) => { if (live) setText(r.ok ? r.explanations?.[findingId] ?? null : null); });
    return () => { live = false; };
  }, [name, version, findingId]);
  if (text === undefined) return null;
  return text ? <div className="card"><h3>In plain words</h3><p className="muted small">Written by the assistant for you, not checked by a person. Only you see it.</p><p>{text}</p></div> : <p className="muted small">For plain words, ask the Before Install assistant in chat to explain this finding.</p>;
}

/** Where the package enters the code: the pull requests of the request (from the graph, as you), else its linked work items. */
function EntersCode({ workItem }: { workItem: string }) {
  const [out, setOut] = useState<{ pulls: string[]; links: string[]; couldNotRead: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const look = async () => {
    const r = await call<{ pulls: string[]; links: string[]; couldNotRead: string | null }>('getEntersCode', { workItem });
    if (r.ok) setOut(r); else setErr(r.error);
  };
  return (
    <div>
      <h3>Enters the code here</h3>
      {!out && <button className="link" onClick={() => void look()}>Look at {workItem}</button>}
      {out && <p>{out.pulls.length ? out.pulls.join(', ') : out.links.length ? `Linked work items: ${out.links.join(', ')}` : 'Nothing linked to this request.'}{out.couldNotRead ? <span className="muted"> {out.couldNotRead}</span> : null}</p>}
      {err && <p className="muted">{err}</p>}
    </div>
  );
}

/** Opens the app's own page, built from where the panel is running (never typed in). */
async function openApp(): Promise<void> {
  if (import.meta.env.VITE_MOCK) return;
  const { view, router } = await import('@forge/bridge');
  await call('openFromPanel'); // so the app opens on this work item's package
  const m = /^ari:cloud:ecosystem::extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//i.exec(String(((await view.getContext()) as { localId?: string }).localId ?? ''));
  if (m) await router.navigate(`/jira/apps/${m[1]}/${m[2]}`);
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

/** Why it was decided, and the work item that holds the request. */
function Reasons({ approval }: { approval: Approval }) {
  const why = Object.entries(approval.reasons ?? {});
  return (
    <div className="small">
      {approval.workItem && <a href={`/browse/${approval.workItem}`} onClick={(e) => void openPath(e, `/browse/${approval.workItem}`)}>{approval.workItem}</a>}
      {why.length > 0 && (
        <details><summary>{why.length === 1 ? '1 reason' : `${why.length} reasons`}</summary>
          <ul>{why.map(([id, text]) => <li key={id}>{id === 'all' ? '' : <span className="mono">{id.split('|')[1]} </span>}{id === 'all' ? '' : <strong>{ruleLabel(id.split('|')[0])}: </strong>}{text}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

/** A request for the checked version: its work item, or the way to open one. */
function RequestLine({ state, check, refresh }: { state: AppState; check: Check; refresh: () => Promise<unknown> }) {
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const row = state.requests.find((r) => r.name === check.name && r.version === check.version && r.workItem);
  if (row?.workItem) return <p className="muted small">Request: <a href={`/browse/${row.workItem}`} onClick={(e) => void openPath(e, `/browse/${row.workItem}`)}>{row.workItem}</a>. A decision is written there as a comment.</p>;
  const open = async () => {
    const r = await call<{ message: string }>('openRequest', { name: check.name, version: check.version, reason });
    setMsg(r.ok ? r.message : r.error);
    await refresh();
  };
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); void open(); }}>
      <input size={34} placeholder="Why the package is needed" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button type="submit">Open a request for this version</button>
      {msg && <span className="muted small">{msg}</span>}
    </form>
  );
}

async function openPath(e: React.MouseEvent, path: string) {
  e.preventDefault();
  if (import.meta.env.VITE_MOCK) return;
  const { router } = await import('@forge/bridge');
  await router.open(path);
}
