import { GUESSES } from '@cg/engine-first-pass';
import { staleWords, codeLetters, staleLines, storeLine, summaryStrip } from './model';
import { worthLooking, factsFromFile } from './model';
import { TAG_QUESTIONS, impliedAnswers, IMPLIABLE } from '@cg/engine-first-pass';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { summarizeRemoval, plural } from '@cg/kit';
import { readApk, readIpa, readForgeManifest, ruleForCitation, parseNotes, releaseNotesTruth, noteCount, MANUAL_CHECKS, manualChecksFor, RULES, BuildError } from '@cg/engine-first-pass';
import { call } from './api';
import { useScrub } from './scrub';
import { openProjectPage } from './open';
import {
  emptyState, fromServer, evaluate, samplePlan, sampleState, STORE_IDS, SN, P, setPresentation, isPresentation, QUESTIONS, SAMPLE_APP, SAMPLE_BUILD_FILES, fixTarget, linkedLine, choiceLabel, buildVersionNotice, pickVersion, recallView, rememberView, signOff, rulesAsking, openPulls, panelFacts,
  type AppState, type Item, type StoreId, type VersionInfo, type Rejection, type Ledger,
} from './model';

type Tab = 'desk' | 'build' | 'answers' | 'rejections' | 'notes' | 'settings';
const TABS: [Tab, string][] = [['desk', 'Release desk'], ['build', 'Build check'], ['answers', 'Answers'], ['rejections', 'Rejections'], ['notes', 'Release notes'], ['settings', 'Settings']];
const MB = 1024 * 1024;
const MAX_BUILD_MB = 400;
/** The words for a build too large to read here, or nothing when it fits. Both sizes in one unit; a refused file is rounded up. */
export function tooLarge(bytes: number): string | null {
  return bytes > MAX_BUILD_MB * MB ? `This file is ${Math.ceil(bytes / MB)} MB. The limit here is ${MAX_BUILD_MB} MB.` : null;
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [versions, setVersions] = useState<VersionInfo[]>([]);
  const [tab, setTab] = useState<Tab>('desk');
  const [focus, setFocus] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const [noProject, setNoProject] = useState(false);
  // the server's one line when the month's fair use is spent: it is all the screen shows, with no stamp
  const [over, setOver] = useState<string | null>(null);
  const auto = useRef(false);
  const refresh = useCallback(async () => {
    const [s, v, w] = await Promise.all([call<{ state: any }>('getState'), call<{ versions: VersionInfo[] }>('getVersions'), call<{ items: Item[] }>('getWorkItems')]);
    if (!s.ok && s.over) { setOver(s.error); return; }
    // the page in the main menu has no project: it offers to make one for a site that has none
    if (!s.ok && s.error === 'Open First Pass from a project.') { setNoProject(true); setState(emptyState()); return; }
    if (!s.ok) { setError(s.error); setState(emptyState()); return; }
    const st = fromServer(s.state);
    if (s.state?.autoload) auto.current = true;
    const vs = v.ok ? v.versions : [];
    setVersions(vs);
    setItems(w.ok ? w.items : []);
    if (!v.ok) setError(`Could not read versions: ${v.error}`);
    else if (!w.ok) setError(`Could not read work items: ${w.error}`);
    else setError(null);
    if (!st.settings.version) st.settings.version = (vs.find((x) => !x.released) ?? vs[0])?.name ?? '';
    const shown = pickVersion(st, st.settings.version);
    setState({ ...shown, settings: { ...shown.settings, presentation: recallView() } });
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const [saved, setSaved] = useState(false);
  const [pulls, setPulls] = useState<Record<string, string[]>>({});
  const makeVersion = async (name: string) => {
    const r = await call('createVersion', { name });
    if (!r.ok) { setError(r.error); return; }
    await refresh();
  };
  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') (document.activeElement as HTMLElement | null)?.blur?.(); };
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, []);
  const persist = useCallback(async (name: string, value: unknown, version: string) => {
    // the view switch is this browser's own and never goes to the project
    const sent = name === 'settings' ? { ...(value as object), presentation: undefined } : value;
    const r = await call('save', { name, value: sent, version });
    // a refused change is taken back, so the screen shows what the project holds
    if (!r.ok) { await refresh(); setError(`Save failed: ${r.error}`); return; }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [refresh]);
  const update = useCallback((patch: Partial<AppState>) => {
    const cur = state as AppState;
    const next = { ...cur, ...patch };
    const version = next.settings.version;
    if (patch.facts) next.all = { ...next.all, facts: { ...next.all.facts, [version]: patch.facts } };
    if (patch.notes !== undefined) next.all = { ...next.all, notes: { ...next.all.notes, [version]: patch.notes } };
    setState(next);
    // a person who may not edit looks around; nothing of the project changes
    if (!cur.canEdit) return;
    for (const [k, v] of Object.entries(patch)) if (k !== 'ledger') void persist(k, v, version);
  }, [persist, state]);
  const chooseVersion = (version: string) => {
    const next = pickVersion(state as AppState, version);
    setState(next);
    if (next.canEdit) void persist('settings', next.settings, version);
  };

  const loadSample = async () => {
    setBusy('Making the sample. This takes a few seconds.');
    setError(null);
    const r = await call<{ ledger: Ledger; keyMap: Record<string, string> }>('loadSample', { plan: samplePlan() });
    if (!r.ok) { setBusy(null); setError(r.error.startsWith('Could not create') ? r.error : `Could not create the sample: ${r.error}`); return; }
    const st = await sampleState(r.keyMap, r.ledger.loadedAt, r.ledger);
    const { ledger: _ledger, canEdit: _canEdit, canAdmin: _canAdmin, all: _all, ...records } = st;
    const saved = await call('saveSample', { state: records });
    if (!saved.ok) setError(`Could not create the sample: ${saved.error}`);
    await refresh();
    setBusy(null);
    setTab('desk');
  };
  useEffect(() => {
    if (state && auto.current) { auto.current = false; void loadSample(); }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const useOwn = () => update({ settings: { ...(state as AppState).settings, started: true } });
  const removeSample = async (forget = false) => {
    setProblem(null);
    setBusy('Removing the sample.');
    const r = await call<{ removed: string[]; failed: string[]; ledger: Ledger; sampleProject?: 'removed' | 'kept' | 'kept-admin'; hint?: string; forgot?: boolean }>('removeSample', forget ? { forget: true } : undefined);
    setBusy(null);
    if (!r.ok) { setError(r.error); setProblem(r.error); return; }
    if (r.hint) setProblem(`${r.failed[0] ?? ''}. ${r.hint}`);
    const project = r.sampleProject === 'removed' ? ' The starter project held nothing else and is moved to Jira\'s trash.' : r.sampleProject === 'kept' ? ' The starter project is kept: it holds work items the sample did not make.' : r.sampleProject === 'kept-admin' ? ' The starter project is kept: only a Jira administrator may remove a project.' : '';
    setNotice(r.forgot ? 'The sample is out of the app. Its work items stay in Jira.' : `${summarizeRemoval(r.ledger, r.removed, r.failed)}${project}`);
    // the project is gone: there is nothing left to read
    if (r.sampleProject === 'removed') { setNoProject(true); return; }
    await refresh();
  };

  setPresentation(!!state?.settings.presentation);
  if (over) return <Shell><div className="banner bad" role="alert">{over}</div></Shell>;
  if (!state) return <Shell><p className="muted">Loading First Pass.</p></Shell>;
  if (noProject) return <Shell>{notice && <div className="banner ok">{notice}</div>}<Start /></Shell>;
  const first = !state.ledger && !state.settings.started && Object.keys(state.answers).length === 0;

  return (
    <Shell presentation={!!state.settings.presentation} stores={state.settings.started || state.settings.sample ? state.settings.stores : undefined}>
      {busy && <div className="banner">{busy}</div>}
      {error && <div className="banner bad" role="alert">{error} <button className="link" onClick={() => void refresh()}>Retry</button></div>}
      {notice && <div className="banner ok">{notice} <button className="link" onClick={() => setNotice(null)}>Close</button></div>}
      {first ? (
        <FirstRun canAdmin={state.canAdmin} onSample={loadSample} onOwn={useOwn} busy={!!busy} presentation={!!state.settings.presentation} />
      ) : (
        <>
          {saved && <div className="saved" role="status">Saved</div>}
          <nav className="tabs" aria-label="First Pass">
            {TABS.map(([id, label]) => (
              <button key={id} className={tab === id ? 'tab on' : 'tab'} onClick={() => { setFocus(null); setTab(id); }}>{label}</button>
            ))}
          </nav>
          {!state.canEdit && <div className="banner">You can read this release desk. Changing it needs the right to edit work items in this project. Nothing you try here is saved.</div>}
          {tab === 'desk' && <><Desk state={state} items={items} versions={versions} update={update} choose={chooseVersion} go={(t, question) => { setFocus(question ?? null); setTab(t); }} pulls={pulls[state.settings.version] ?? []} onMake={makeVersion} onSample={() => void loadSample()} /><FromGraph key={state.settings.version} version={state.settings.version} items={items} onPulls={(v, keys) => setPulls((x) => (x[v]?.join() === keys.join() ? x : { ...x, [v]: keys }))} /></>}
          {tab === 'build' && <BuildCheck key={state.settings.version} state={state} update={update} items={items} />}
          {tab === 'answers' && <fieldset className="plainset" disabled={!state.canEdit}><Answers state={state} items={items} update={update} focus={focus} /></fieldset>}
          {tab === 'rejections' && <fieldset className="plainset" disabled={!state.canEdit}><Rejections state={state} update={update} /></fieldset>}
          {tab === 'notes' && <fieldset className="plainset" disabled={!state.canEdit}><Notes key={state.settings.version} state={state} items={items} update={update} /></fieldset>}
          {tab === 'settings' && <Settings onSample={() => void loadSample()} onView={(on) => setState((cur) => (cur ? { ...cur, settings: { ...cur.settings, presentation: on } } : cur))} state={state} update={update} onRemove={() => void removeSample()} onForget={() => void removeSample(true)} problem={problem} busy={!!busy} />}
        </>
      )}
    </Shell>
  );
}

function Shell({ children, presentation, stores }: { children: React.ReactNode; presentation?: boolean; stores?: StoreId[] }) {
  const shell = useRef<HTMLDivElement>(null);
  useScrub(shell, !!presentation, P);
  return (
    <div key={String(!!presentation)} ref={shell} className="shell">
      <header className="top">
        <h1>First Pass</h1>
        <span className="tag">See what would fail store review before you send the build.</span>
      </header>
      {!!stores?.length && <div className="codekey" aria-label="Rule codes"><span className="muted small">Rule codes</span>{codeLetters(stores, SN).map((c) => <span key={c.letter} className="keyrow"><b className="rid">{c.letter}</b> = {c.store}</span>)}</div>}
      {children}
    </div>
  );
}

// ---------- 1. first run ----------
export function FirstRun({ onSample, onOwn, busy, presentation, canAdmin }: { canAdmin: boolean; onSample: () => void; onOwn: () => void; busy: boolean; presentation: boolean }) {
  return (
    <section className="card first">
      <h2>Send it, or not?</h2>
      <div className="example">
        <p className="muted">What it says, for example:</p>
        <Stamp send={false} headline="3 things would fail review. 2 warnings." />
        <p className="muted">One of them: the camera text is a default and does not say what the camera is for. An answer given before the work that changes it was finished is old, and that goes for ads, tracking and sign in. An old answer turns the stamp to "Check first", only when nothing blocks.</p>
      </div>
      <p>The release desk is the main screen. The stamp is its one answer: "Do not send", "Check first" or "Send it". First Pass reads your build file (on the "Build check" tab) and your store answers, and says what would fail review before you send it.</p>
      <p className="muted">Your build file stays in your browser. Only the facts read from it are saved.</p>
      <div className="row">
        <button className="primary" disabled={busy || !canAdmin} onClick={onSample}>Load the starter data</button>{!canAdmin && <span className="muted small">An administrator of the project loads it.</span>}
        <button disabled={busy} onClick={onOwn}>Use my own project</button>
      </div>
      {!presentation && <p className="muted">The sample is a made up phone game called {SAMPLE_APP}. It adds 2 versions and 32 work items to this project. All of it carries a sample label, and one button removes it.</p>}
      {presentation && <p className="muted">The button adds 2 versions and 32 work items to this project, each with a label, and one button removes them.</p>}
    </section>
  );
}

// ---------- 2. release desk ----------
/** The words after the stamp's own: "DO NOT SEND" is not followed by "Do not send.". */
const underStamp = (headline: string) => headline.replace(/^(Do not send|Send it)[.,] /, '');

export function Stamp({ send, headline, caution }: { send: boolean; headline: string; caution?: boolean }) {
  // no blocker, but an answer is older than finished work: a state of its own, so "SEND IT" never stands beside an old answer
  const state = !send ? 'stop' : caution ? 'caution' : 'go';
  return (
    <div className={`stamp ${state}`} role="status">
      <div className="stamp-word">{!send ? 'DO NOT SEND' : caution ? 'CHECK FIRST' : 'SEND IT'}</div>
      <div className="stamp-line">{underStamp(headline)}</div>
    </div>
  );
}

export function Desk({ state, items, versions, update, choose, go, pulls, onMake, onSample }: { onSample?: () => void; state: AppState; items: Item[]; versions: VersionInfo[]; choose: (v: string) => void; update: (p: Partial<AppState>) => void; go: (t: Tab, question?: string) => void; pulls?: string[]; onMake?: (name: string) => void }) {
  const [name, setName] = useState('1.0.0');
  const ev = useMemo(() => evaluate(state, items), [state, items]);
  const version = state.settings.version;
  const otherBuild = buildVersionNotice(state);
  const [copied, setCopied] = useState<'' | 'yes' | 'no'>('');
  const [all, setAll] = useState(false);
  useEffect(() => setCopied(''), [state, items]);
  const words = () => signOff(state, ev, new Date().toISOString().slice(0, 10));
  const copy = async () => {
    try { await navigator.clipboard.writeText(words()); setCopied('yes'); } catch { setCopied('no'); }
  };
  const blockers = ev.results.filter((r) => r.blocks);
  const oldCount = ev.stale.length;
  const warns = ev.results.filter((r) => r.level === 'WARN' && r.status === 'fail');
  const staleFor = (qIds: string[]) => ev.stale.filter((s) => qIds.includes(s.questionId));
  const ruleQ = (id: string) => RULES.find((r) => r.id === id)?.questions ?? [];

  const blockerBody = (r: (typeof blockers)[number]) => (
    <>
          <div className="fh"><strong>{P(r.title)}</strong><span className="rid">{r.ruleId}</span><span className="muted small">{SN(r.store)}</span>{GUESSES.has(r.ruleId) && <span className="chip">judged from words</span>}{r.readAgain && <span className="chip">read again</span>}</div>
          <p>{P(r.message)}</p>
          {staleLines(staleFor(ruleQ(r.ruleId))).map((s) => <p key={s.key + s.tag} className="note">{s.answers === 1 ? 'The answer is' : `${s.answers} answers are`} older than <Link to={`/browse/${s.key}`} label={s.key} /> ({s.tag.replace(/-/g, ' ')}){staleWords(s) ? `: ${staleWords(s)}` : ''}.</p>)}
          {r.failedBefore?.map((b) => <p key={b.id} className="note memory">You failed this on {b.version}. Fix then: {b.fixItem ? <Link to={`/browse/${b.fixItem}`} label={b.fixItem} /> : 'not linked'}. They said: "{b.reviewerWords}"</p>)}
          <a href={r.source} target="_blank" rel="noreferrer" className="src">Read the rule</a>
          <span className="muted small"> rule read on {RULES.find((x) => x.id === r.ruleId)?.readAt}</span>
          <button className="link" onClick={() => { const t = fixTarget(r.ruleId, state.answers, ev.stale.map((x) => x.questionId)); go(t.tab, t.tab === 'answers' ? t.question : undefined); }}>Fix it</button>
    </>
  );
  const fixGo = (ruleId: string) => { const t = fixTarget(ruleId, state.answers, ev.stale.map((x) => x.questionId)); go(t.tab, t.tab === 'answers' ? t.question : undefined); };

  if (!versions.length && !state.ledger) {
    return (
      <section className="card">
        <h2>Release desk</h2>
        <p className="muted">No version yet. Pick one or make one in your project, then come back.</p>
        {state.canAdmin && onMake && (
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onMake(name.trim()); }}>
            <label className="inline">Name <input size={12} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button type="submit" className="primary" disabled={!name.trim()}>Make a version</button>
          </form>
        )}
        {state.canAdmin && onSample && <p className="muted">Or see it filled: <button onClick={onSample}>Load the starter data</button></p>}
      </section>
    );
  }
  return (
    <section>
      <div className="row between">
        <label className="inline">Version{' '}
          <select value={version} onChange={(e) => choose(e.target.value)}>
            {versions.map((v) => <option key={v.id} value={v.name}>{v.name}{v.released ? ' (released)' : ''}</option>)}
            {!versions.some((v) => v.name === version) && version && <option value={version}>{version}</option>}
          </select>
        </label>
        <span className="muted">Stores: {state.settings.stores.map((s) => SN(s)).join(', ')}</span>
      </div>
      <div className="stamprow">
        <Stamp send={ev.verdict.send} caution={ev.verdict.send && ev.verdict.stale > 0} headline={ev.verdict.headline} /><div className="strip" aria-label="What is on this desk">{summaryStrip({ blockers: blockers.length, warnings: warns.length, stale: ev.stale.length, rejections: ev.memory.items.length }).map((t) => <span key={t}>{t}</span>)}</div><button className="link" onClick={() => void copy()}>{copied === 'yes' ? 'Copied' : 'Copy the sign off'}</button>
      </div>
      {blockers.length > 0 && oldCount > 0 && <p className="muted whystamp">{oldCount} stale {oldCount === 1 ? 'answer does' : 'answers do'} not change this stamp yet, because {blockers.length === 1 ? '1 thing blocks' : `${blockers.length} things block`} it. With nothing blocking, an old answer turns it to CHECK FIRST.</p>}
      {blockers.length > 0 && <p className="row"><button className="primary nextfix" onClick={() => fixGo(blockers[0].ruleId)}>Fix first: {P(blockers[0].title)}</button>{blockers.length > 1 && <span className="muted small">{blockers.length - 1} more below, folded.</span>}</p>}
      {!!pulls?.length && <p className="banner bad">Finished, with a pull request still open: {pulls.join(', ')}. The stamp does not count this. Look before you send.</p>}
      {otherBuild && <p className="banner">{otherBuild} <button className="link" onClick={() => go('build')}>Check this version's build</button></p>}

      {copied === 'no' && <><p className="muted">Could not copy. Select the words and copy them yourself.</p><textarea readOnly rows={6} value={words()} onFocus={(e) => e.target.select()} /></>}
      {blockers.length > 0 && <h3>Blockers</h3>}
      {blockers.map((r, i) => i === 0
        ? <article key={`${r.ruleId}${i}`} className="finding must">{blockerBody(r)}</article>
        : <details key={`${r.ruleId}${i}`} className="finding must folded"><summary><strong>{P(r.title)}</strong> <span className="rid">{r.ruleId}</span></summary>{blockerBody(r)}</details>)}
      {state.rejections.length > 0 && (
        <details className="finding memory-box">
          <summary><strong>{ev.memory.line}</strong></summary>
          <ul className="plain">{ev.memory.items.map((m) => (
            <li key={m.rejection.id}><span className="rid">{m.rejection.ruleId}</span> {m.rejection.version}: now <b>{m.now === 'warn' ? 'a warning' : m.now ?? 'not checked'}</b>{m.rejection.fixItem ? ` (fix: ${m.rejection.fixItem})` : ''}</li>
          ))}</ul>
        </details>
      )}
      {warns.length > 0 && <details className="foldwarn"><summary><h3 className="inlineh">Warnings ({warns.length})</h3></summary>
      {warns.map((r, i) => (
        <article key={`${r.ruleId}w${i}`} className="finding warn">
          <div className="fh"><strong>{P(r.title)}</strong><span className="rid">{r.ruleId}</span><span className="muted small">{SN(r.store)}</span>{GUESSES.has(r.ruleId) && <span className="chip">judged from words</span>}{r.readAgain && <span className="chip">read again</span>}</div>
          <p>{P(r.message)}</p>
          <a href={r.source} target="_blank" rel="noreferrer" className="src">Read the rule</a>
          <span className="muted small"> rule read on {RULES.find((x) => x.id === r.ruleId)?.readAt}</span>
          <button className="link" onClick={() => { const t = fixTarget(r.ruleId, state.answers, ev.stale.map((x) => x.questionId)); go(t.tab, t.tab === 'answers' ? t.question : undefined); }}>Fix it</button>
        </article>
      ))}
      </details>}
      {ev.stale.length > 0 && (
        <>
          <h3>Stale answers</h3>
          <ul className="plain">{[...new Set(ev.stale.map((s) => s.because.key))].map((key) => {
            const group = ev.stale.filter((s) => s.because.key === key);
            return (
              <li key={key}>
                <strong>{key} ({group[0].because.tag.replace(/-/g, ' ')})</strong> was finished after {group.length === 1 ? 'this answer was' : `these ${group.length} answers were`} given:
                <ul>{group.map((s) => <li key={s.questionId}>“{QUESTIONS.find((q) => q.id === s.questionId)?.text ?? 'An answer'}”</li>)}</ul>
                <button className="link" onClick={() => go('answers', group[0].questionId)}>Answer again</button>
              </li>
            );
          })}</ul>
        </>
      )}
      <details className="foldmanual"><summary><h3>Manual checks</h3></summary>
      <p className="muted">No file can show these. Tick each one with the date you did it. A tick is your own record: it does not change the stamp.</p>
      {manualChecksFor(state.settings.stores).length === 0 && <p className="muted">None for the stores that are on.</p>}
      <ul className="plain">{manualChecksFor(state.settings.stores).map((m) => {
        const i = MANUAL_CHECKS.findIndex((x) => x.text === m); // ticks are stored by their place in the whole list
        const done = state.settings.manual[String(i)];
        return (
          <li key={i}>
            <label><input type="checkbox" disabled={!state.canEdit} checked={!!done} onChange={(e) => {
              const manual = { ...state.settings.manual };
              if (e.target.checked) manual[String(i)] = new Date().toISOString().slice(0, 10); else delete manual[String(i)];
              update({ settings: { ...state.settings, manual } });
            }} /> {m}</label>{done && <span className="muted"> done {done}</span>}
          </li>
        );
      })}</ul>
      </details>
      <details className="foldall"><summary><h3>All checks</h3></summary>
      <table className="grid">
        <thead><tr><th>Rule</th><th>Store</th><th>Level</th><th>Result</th></tr></thead>
        <tbody>
          {ev.results.filter((r) => all || (r.status !== 'pass' && r.status !== 'skip') || r.say).map((r, i) => (
            <tr key={i} className={r.status === 'pass' ? '' : r.blocks ? 'rowbad' : ''}>
              <td className="rid">{r.ruleId}</td><td>{SN(r.store)}</td><td>{r.level}</td>
              <td>{r.status === 'pass' ? 'Pass' : r.status === 'skip' ? 'Skipped' : r.status === 'cannot_tell' ? 'Cannot tell' : 'Fail'}{r.status !== 'pass' || r.say ? `: ${P(r.status === 'cannot_tell' ? r.message.replace(/^Cannot tell\.\s*/, '') : r.message)}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p><button className="link" onClick={() => setAll(!all)}>{all ? 'Show only what needs a look' : `Show all ${ev.results.length} results, with what passed or was skipped`}</button></p>
      </details>
      <p className="muted">Version {version}. {RULES.filter((r) => state.settings.stores.includes(r.store)).length} of {RULES.length} rules run: only the rules of the stores that are switched on (Settings). Run on {new Date().toISOString().slice(0, 10)}.</p>
    </section>
  );
}

// ---------- 3. build check ----------
/** One real public Android app, not ours, shipped beside the desk (see public/real-builds/README.txt and records/real-build-countaway.txt). */
export const REAL_PUBLIC_BUILD = { file: 'com.santiagorodriguez.countaway_16.apk', label: 'CountAway 1.2.7', sha256: '5278c63067f7052e276b1253b472f64def6cb2161972173d226a303851b0ff85' };

/** What the bundled public app holds. It is shown only: it is not the team's app, so it never joins the release. */
export function PublicRead({ android }: { android: NonNullable<AppState['facts']['android']> }) {
  return (
    <div className="publicread">
      <h3>A public app, read here</h3>
      <p>{REAL_PUBLIC_BUILD.label} is not your app. It is not added to your release and changes no stamp.</p>
      <AndroidFacts android={android} />
    </div>
  );
}

export function BuildCheck({ state, update, items }: { state: AppState; update: (p: Partial<AppState>) => void; items: Item[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [publicRead, setPublic] = useState<AppState['facts']['android']>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const ev = useMemo(() => evaluate(state, items), [state, items]);
  const { ios, android, forge } = state.facts;

  const readBytes = async (name: string, bytes: Uint8Array) => {
    try {
      const lower = name.toLowerCase();
      const facts = { ...state.facts, fileNames: [...state.facts.fileNames.filter((n) => n !== name), name] };
      if (lower.endsWith('.json')) {
        const r = factsFromFile(new TextDecoder().decode(bytes));
        if (!r.ok) throw new BuildError(r.why);
        Object.assign(facts, r.facts);
        facts.fileNames = [...state.facts.fileNames.filter((n) => n !== r.name), r.name];
      } else if (lower.endsWith('.ipa')) facts.ios = await readIpa(bytes);
      else if (lower.endsWith('.apk') || lower.endsWith('.aab')) facts.android = await readApk(bytes);
      else if (lower.endsWith('.yml') || lower.endsWith('.yaml')) facts.forge = readForgeManifest(new TextDecoder().decode(bytes));
      else throw new BuildError('This file is not a build we can read: we read .ipa, .apk, .aab and manifest.yml, and the facts file a build step wrote.');
      update({ facts });
      setMsg(null);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const readPublic = async () => {
    try {
      const r = await fetch(`./real-builds/${REAL_PUBLIC_BUILD.file}`);
      if (!r.ok) throw new BuildError(`The bundled app could not be loaded (HTTP ${r.status}).`);
      setPublic(await readApk(new Uint8Array(await r.arrayBuffer())));
      setMsg(null);
    } catch (e) { setMsg((e as Error).message); }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (!state.canEdit) { setMsg('Reading a build into this release desk needs the right to edit work items here.'); return; }
    const big = tooLarge(f.size);
    if (big) { setMsg(big); return; }
    await readBytes(f.name, new Uint8Array(await f.arrayBuffer()));
  };
  // every rule that fails because of what is in the build: failing with the build read, and not without it
  const without = useMemo(() => evaluate({ ...state, facts: { fileNames: [] } }, items), [state, items]);
  const differs = ev.results.filter((r) => r.status === 'fail' && !without.results.some((w) => w.ruleId === r.ruleId && w.status === 'fail' && w.message === r.message));

  // the files of this release that a row comes from: a row belongs to a file when it still fails with only that file read
  const from = (r: (typeof differs)[number]): string => ([['ios', /\.ipa$/i], ['android', /\.(apk|aab)$/i], ['forge', /\.ya?ml$/i]] as const)
    .filter(([kind]) => state.facts[kind] && evaluate({ ...state, facts: { fileNames: state.facts.fileNames, [kind]: state.facts[kind] } }, items).results.some((x) => x.ruleId === r.ruleId && x.status === 'fail' && x.message === r.message))
    .map(([, ext]) => [...state.facts.fileNames].reverse().find((n) => ext.test(n)))
    .filter(Boolean).join(' and ');

  return (
    <section>
      <div
        className={drag ? 'drop on' : 'drop'}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void onFile(e.dataTransfer.files[0]); }}
      >
        <p><strong>Drop an IPA, APK, AAB or manifest.yml.</strong> The file stays in your browser. Only the facts read from it are saved. A build machine can read the build itself and hand you the facts file a build step wrote (a .json file).</p>
        <button disabled={!state.canEdit} onClick={() => input.current?.click()}>Choose a file</button>
        <input ref={input} type="file" accept=".ipa,.apk,.aab,.yml,.yaml,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      <p className="order">First give it the build here, then answer what is asked on "Answers", then read the stamp on "Release desk".</p>
      <p className="muted">Or use a bundled file:
        {Object.entries(SAMPLE_BUILD_FILES).map(([label, f]) => (
          <button key={label} className="link" disabled={!state.canEdit} onClick={() => void readBytes(label.split(' ')[0], f.make())}>{label}</button>
        ))}
        <button className="link" disabled={!state.canEdit} onClick={() => void readPublic()}>{REAL_PUBLIC_BUILD.label}, a real public app, not ours</button>
      </p>
      <p className="muted small">{REAL_PUBLIC_BUILD.label} comes from F-Droid, under the Apache 2.0 licence. The same reader reads it as reads a file you drop.</p>
      {publicRead && <PublicRead android={publicRead} />}
      {msg && <div className="banner bad" role="alert">{msg}</div>}
      <ImpliedAnswers state={state} update={update} />
      {!ios && !android && !forge && !msg && <p className="muted">No build read yet. Drop an IPA, APK, AAB or manifest.yml. The file stays in your browser. Only the facts read from it are saved.</p>}
      {(ios || android || forge) && (
        <>
          <h3>What the build changes</h3>
          {differs.length === 0 ? <p className="muted">Nothing differs.</p> : differs.map((r, i) => <article key={i} className={`finding ${r.level === 'WARN' ? 'warn' : 'must'}`}><span className="rid">{r.ruleId}</span> {P(r.message)}{from(r) && <span className="muted small"> from {from(r)}</span>}</article>)}
        </>
      )}
      {android && <><h3>Android build</h3><AndroidFacts android={android} /></>}
      {ios && (
        <>
          <h3>iOS build</h3>
          <Facts rows={[
            ['Bundle id', ios.bundleId], ['Version', `${ios.version ?? '?'} (build ${ios.build ?? '?'})`],
            ['Permission texts', <Fold many={plural(Object.keys(ios.usageStrings).length, 'permission text')} all={Object.entries(ios.usageStrings).map(([k, v]) => `${k.replace(/^NS|UsageDescription$/g, '')}: "${v}"`).join(' | ')} />],
            ['Background modes', ios.backgroundModes.join(', ') || 'none'],
            ['Privacy file', !ios.privacy.found ? 'not found' : !ios.privacy.parsed ? `does not parse (${ios.privacy.error})` : `tracking ${ios.privacy.tracking ? 'on' : 'off'}, ${plural(ios.privacy.trackingDomains.length, 'tracking domain')}, ${plural(ios.privacy.accessedApis.length, 'declared category', 'declared categories')}`],
            ['Frameworks', <Fold many={plural(ios.frameworks.length, 'framework')} all={ios.frameworks.join(', ')} />],
            ['Sign in calls found', ios.signals.signIn ? 'yes' : 'no'],
            ['Could not read', ios.notRead.join('; ') || 'nothing'],
          ]} />
        </>
      )}
      {forge && (
        <>
          <h3>Forge manifest</h3>
          <Facts rows={[['Runtime', forge.runtime], ['Scopes', forge.scopes.join(', ') || 'none'], ['Actions', forge.actions.map((a) => `${a.key} (${a.verb ?? 'no verb'})`).join(', ') || 'none']]} />
        </>
      )}
      {(ios || android || forge) && <p><button className="link" disabled={!state.canEdit} onClick={() => update({ facts: { fileNames: [] } })}>Clear this build</button></p>}
    </section>
  );
}

/** A long list, folded behind how many there are. */
function Fold({ many, all }: { many: string; all: string }) {
  return all ? <details><summary>{many}</summary>{all}</details> : <>none</>;
}

export function AndroidFacts({ android }: { android: NonNullable<AppState['facts']['android']> }) {
  const short = android.permissions.map((p) => p.replace(/^android\.permission\./, ''));
  return (
    <>
      <p className="headline">{`${android.packageName ?? 'The build'} ${android.versionName ?? ''}: target level ${android.targetSdk ?? 'not stated'}, ${plural(short.length, 'permission')}, ${plural(android.kits.length, 'kit')}.`}</p>
      <Facts rows={[
        ['Package', android.packageName], ['Version', `${android.versionName ?? '?'} (code ${android.versionCode ?? '?'})`],
        ['Target level', android.targetSdk], ['Permissions', <Fold many={plural(short.length, 'permission')} all={P(short.join(', '))} />],
        ['Chips', android.abis.join(', ') || 'no native libraries'],
        ['16 KB pages', android.libs.length ? (android.libs.every((l) => l.segmentsAligned && l.zipAligned !== false) ? 'all libraries aligned' : 'some libraries not aligned') : 'n/a'],
        ['Methods per code file', android.dexFiles.map((d) => `${d.name}: ${d.methods.toLocaleString('en-US')}`).join(', ')],
        ['Kits found', android.kits.map((k) => `${isPresentation() ? k.name : k.vendor} (${k.kind})`).join(', ') || 'none'],
        ['Could not read', android.notRead.join('; ') || 'nothing'],
      ]} />
    </>
  );
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return <table className="grid facts"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v ?? 'not stated'}</td></tr>)}</tbody></table>;
}

// ---------- 4. answer sheets ----------
/** What the build already says, as answers the person confirms with one press. Nothing is written until the press. */
export function ImpliedAnswers({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  if (!state.canEdit) return null;
  const list = impliedAnswers({ ios: state.facts.ios, android: state.facts.android, answers: state.answers });
  if (!list.length) return null;
  const fill = () => update({ answers: { ...state.answers, ...Object.fromEntries(list.map((x) => [x.id, { value: x.value, answeredAt: new Date().toISOString(), version: state.settings.version }])) } });
  return (
    <div className="card implied">
      <strong>The build already says {plural(list.length, 'answer')}.</strong>
      <ul className="plain">{list.map((x) => <li key={x.id}>{QUESTIONS.find((q) => q.id === x.id)?.text}: <b>Yes</b>. <span className="muted">{x.because}</span></li>)}</ul>
      <button className="primary" onClick={fill}>{list.length === 1 ? 'Fill this in' : 'Fill these in'}</button>
    </div>
  );
}

export function Answers({ state, items, update, focus }: { state: AppState; items: Item[]; update: (p: Partial<AppState>) => void; focus: string | null }) {
  const ev = useMemo(() => evaluate(state, items), [state, items]);
  useEffect(() => {
    const el = focus ? document.getElementById(focus) : null;
    // after the store that holds it has opened
    setTimeout(() => { el?.scrollIntoView({ block: 'center' }); el?.focus(); }, 0);
  }, [focus]);
  const staleIds = new Set(ev.stale.map((s) => s.questionId));
  const set = (id: string, value: string | number | boolean | string[]) =>
    update({ answers: { ...state.answers, [id]: { value, answeredAt: new Date().toISOString(), version: state.settings.version } } });
  const unset = (id: string) => { if (!(id in state.answers)) return; const { [id]: _gone, ...rest } = state.answers; update({ answers: rest }); };
  const stores = state.settings.stores;
  const [only, setOnly] = useState<'all' | 'unanswered' | 'stale'>('all');
  const inStore = (s: StoreId) => QUESTIONS.filter((q) => q.store === s);
  // a store that waits for something starts open; after that the person's own clicks decide
  const [open, setOpen] = useState<Set<StoreId>>(() => new Set(stores.filter((s) => inStore(s).some((q) => !state.answers[q.id] || staleIds.has(q.id) || q.id === focus))));
  useEffect(() => { const s = QUESTIONS.find((q) => q.id === focus)?.store; if (s) setOpen((o) => new Set([...o, s])); }, [focus]);
  const total = stores.reduce((n, s) => n + inStore(s).length, 0);
  const answered = stores.reduce((n, s) => n + inStore(s).filter((q) => state.answers[q.id]).length, 0);
  const shown = (id: string) => only === 'all' || id === focus || (only === 'unanswered' ? !state.answers[id] : staleIds.has(id));
  if (!stores.length) return <section className="card"><p className="muted">No store is switched on. Turn one on in Settings.</p></section>;
  return (
    <section>
      <div className="stamprow"><Stamp send={ev.verdict.send} caution={ev.verdict.send && ev.verdict.stale > 0} headline={ev.verdict.headline} /></div>
      <ImpliedAnswers state={state} update={update} />
      <p className="muted small">A build can fill in {IMPLIABLE.length} of the {QUESTIONS.length} questions: the ads, analytics and login kits it holds. Every other answer is a person's.</p>
      <div className="row">{([['all', 'All'], ['unanswered', 'Unanswered'], ['stale', `Stale (${staleIds.size})`]] as const).map(([id, label]) => <button key={id} type="button" className={only === id ? 'tab on' : 'tab'} onClick={() => setOnly(id)}>{label}</button>)}</div>
      <p className="progress"><progress value={answered} max={total} /> {answered} of {total} answered{staleIds.size > 0 && <b className="stale">, {staleIds.size} stale</b>}</p>
      {stores.map((s) => {
        const qs = inStore(s);
        const done = qs.filter((q) => state.answers[q.id]).length;
        const old = qs.filter((q) => staleIds.has(q.id)).length;
        return (
          <details key={s} className="card store" open={open.has(s) || only !== 'all'} onToggle={(e) => { const is = (e.target as HTMLDetailsElement).open; if (only === 'all') setOpen((o) => (o.has(s) === is ? o : new Set(is ? [...o, s] : [...o].filter((x) => x !== s)))); }}>
            <summary><h3>{SN(s)} <span className="muted">{done} of {qs.length} answered</span>{old > 0 && <b className="stale"> {old} stale</b>}</h3></summary>
            {done === 0 && <p className="muted">No answers yet. Start with {Math.min(6, qs.length)} questions.</p>}
            {qs.filter((q) => shown(q.id)).map((q) => {
              const a = state.answers[q.id];
              return (
                <div key={q.id} className={q.id === focus ? 'q focus' : 'q'}>
                  <label htmlFor={q.id}>{q.text} {rulesAsking(q.id).map((r) => <span key={r} className="chip">{r}</span>)}</label>
                  {q.kind === 'bool' && (
                    <select id={q.id} value={a === undefined ? '' : String(a.value)} onChange={(e) => (e.target.value === '' ? unset(q.id) : set(q.id, e.target.value === 'true'))}>
                      <option value="">Not answered</option><option value="true">Yes</option><option value="false">No</option>
                    </select>
                  )}
                  {q.kind === 'choice' && (
                    <select id={q.id} value={a === undefined ? '' : String(a.value)} onChange={(e) => (e.target.value === '' ? unset(q.id) : set(q.id, e.target.value))}>
                      <option value="">Not answered</option>{q.choices!.map((c) => <option key={c} value={c}>{choiceLabel(q.id, c)}</option>)}
                    </select>
                  )}
                  {q.kind === 'number' && <input id={q.id} key={String(a?.value ?? '')} type="number" defaultValue={a === undefined ? '' : String(a.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => { if (e.target.value === '') unset(q.id); else if (Number(e.target.value) !== a?.value) set(q.id, Number(e.target.value)); }} />}
                  {q.kind === 'text' && <input id={q.id} key={String(a?.value ?? '')} type="text" defaultValue={a === undefined ? '' : String(a.value)} onBlur={(e) => e.target.value !== String(a?.value ?? '') && set(q.id, e.target.value)} />}
                  {q.kind === 'list' && <textarea id={q.id} key={String(a?.value ?? '')} rows={2} defaultValue={a === undefined ? '' : (a.value as string[]).join('\n')} onBlur={(e) => listChanged(a?.value as string[] | undefined, e.target.value) && set(q.id, e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))} />}
                  <span className="when">{a ? `answered ${a.answeredAt.slice(0, 10)}` : ''}{staleIds.has(q.id) && <b className="stale"> stale</b>}</span>
                  {q.kind === 'text' && /Url$|link/i.test(q.id + q.text) && typeof a?.value === 'string' && a.value && (
                    <label className="tick"><input type="checkbox" checked={state.links[a.value as string] === 200} onChange={(e) => {
                      const links = { ...state.links };
                      if (e.target.checked) links[a.value as string] = 200; else delete links[a.value as string];
                      update({ links });
                    }} /> it opens</label>
                  )}
                </div>
              );
            })}
          </details>
        );
      })}
    </section>
  );
}

// ---------- 6. rejections ----------
export function Rejections({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const [text, setText] = useState('');
  const [store, setStore] = useState<StoreId>(state.settings.stores[0] ?? 'apple');
  const [ruleId, setRuleId] = useState('');
  const [version, setVersion] = useState(state.settings.version);
  const [err, setErr] = useState<string | null>(null);
  const suggestion = useMemo(() => {
    const cites = text.match(/\b\d\.\d+(?:\.\d+)?(?:\([a-z]+\))?/gi) ?? [];
    for (const c of cites) { const r = ruleForCitation(c, store); if (r) return { cite: c, rule: r }; }
    return null;
  }, [text, store]);
  const [sure, setSure] = useState<string | null>(null);
  const fixed = (id: string, key: string) => update({ rejections: state.rejections.map((r) => (r.id === id ? { ...r, fixItem: key.trim().toUpperCase().slice(0, 30) || undefined } : r)) });
  const add = () => {
    setErr(null);
    const id = ruleId || suggestion?.rule.id || '';
    const rule = RULES.find((r) => r.id === id);
    if (!rule) { setErr(`Not saved. "${id || 'no rule'}" is not a rule in the packs. Pick one from the list.`); return; }
    if (!text.trim()) { setErr('Not saved. Paste what the reviewer wrote.'); return; }
    const rej: Rejection = { id: `rej-${Date.now()}`, store: rule.store, date: new Date().toISOString().slice(0, 10), version, ruleId: rule.id, reviewerWords: text.trim().slice(0, 600) };
    update({ rejections: [rej, ...state.rejections] });
    setText(''); setRuleId('');
  };
  return (
    <section>
      <div className="card">
        <h3>Paste a rejection</h3>
        <textarea rows={4} placeholder="Paste the reviewer's message" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row">
          <label className="inline">Store <select value={store} onChange={(e) => setStore(e.target.value as StoreId)}>{STORE_IDS.map((s) => <option key={s} value={s}>{SN(s)}</option>)}</select></label>
          <label className="inline">Version <input value={version} onChange={(e) => setVersion(e.target.value)} size={8} /></label>
          <label className="inline">Rule <select value={ruleId} onChange={(e) => setRuleId(e.target.value)}>
            <option value="">{suggestion ? `${suggestion.rule.id} (found ${suggestion.cite})` : 'Pick the rule'}</option>
            {RULES.filter((r) => r.store === store).map((r) => <option key={r.id} value={r.id}>{r.id} {P(r.title)}</option>)}
          </select></label>
          <button className="primary" onClick={add}>Remember it</button>
        </div>
        {err && <p className="bad-text" role="alert">{err}</p>}
      </div>
      {state.rejections.length === 0 ? <p className="muted">No rejections recorded. Good.</p> : (
        <table className="grid">
          <thead><tr><th>Rule</th><th>Store</th><th>Version</th><th>Date</th><th>They said</th><th>Work item that fixed it</th><th></th></tr></thead>
          <tbody>{state.rejections.map((r) => (
            <tr key={r.id}><td className="rid">{r.ruleId}</td><td>{SN(r.store)}</td><td>{r.version}</td><td>{r.date}</td><td>{r.reviewerWords}</td><td><input key={r.fixItem ?? ''} defaultValue={r.fixItem ?? ''} size={10} aria-label={`Work item that fixed ${r.ruleId}`} onBlur={(e) => e.target.value.trim().toUpperCase() !== (r.fixItem ?? '') && fixed(r.id, e.target.value)} /></td>
              <td>{sure === r.id
                ? <button className="link" onClick={() => { setSure(null); update({ rejections: state.rejections.filter((x) => x.id !== r.id) }); }}>Yes, delete</button>
                : <button className="link" onClick={() => setSure(r.id)}>Delete</button>}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

// ---------- 7 and 8. release notes ----------
function Notes({ state, items, update }: { state: AppState; items: Item[]; update: (p: Partial<AppState>) => void }) {
  const [text, setText] = useState(state.notes);
  const lines = parseNotes(text);
  const problems = releaseNotesTruth(lines, items, state.settings.version);
  return (
    <section>
      <div className="card">
        <h3>What's new in {state.settings.version || 'this version'}</h3>
        <p className="muted">One line for each change. Write the work item key on the line. Each line must link to a Done work item in this version.</p>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => update({ notes: text })} placeholder="No notes yet" />
        <div className="row">
          {state.settings.stores.map((s) => {
            const c = noteCount(text, s);
            if (c.limit === undefined) return <span key={s} className="muted">{SN(s)}: {c.count} characters, no limit checked here</span>;
            return <span key={s} className={c.over ? 'bad-text' : 'muted'}>{SN(s)}: {c.count} of {c.limit} characters{c.over ? ' (over the limit)' : ''}</span>;
          })}
        </div>
      </div>
      {lines.length > 0 && problems.length === 0 && <p className="ok-text">Every line links to a Done work item in this version.</p>}
      <NoteRows text={text} items={items} version={state.settings.version} />
    </section>
  );
}

/** Every line of the notes with what holds it up: the work item that is Done in this version, or what is wrong. */
export function NoteRows({ text, items, version }: { text: string; items: Item[]; version: string }) {
  const lines = parseNotes(text);
  const problems = releaseNotesTruth(lines, items, version);
  return (
    <>
      {lines.map((l, i) => {
        const wrong = problems.filter((p) => p.line === l.text);
        return (
          <article key={i} className={wrong.length ? 'finding must' : 'finding ok'}>
            <strong>{l.text}</strong>
            <p>{wrong.length ? wrong.map((p) => p.problem).join(' ') : `${l.keys.join(' and ')} ${l.keys.length === 1 ? 'is' : 'are'} Done and in ${version}.`}</p>
          </article>
        );
      })}
    </>
  );
}

// ---------- 12. settings ----------
export function Settings({ state, update, onRemove, onForget, problem, busy, onView, onSample }: { onSample: () => void; onView: (on: boolean) => void; state: AppState; update: (p: Partial<AppState>) => void; onRemove: () => void; onForget: () => void; problem: string | null; busy: boolean }) {
  const [sure, setSure] = useState(false);
  return (
    <section>
      <div className="card">
        <h3>Stores</h3>
        <p className="muted">Each store has its own rule pack. Switch on the stores you send to.{state.canAdmin ? '' : ' Only an administrator of the project changes them.'}</p>
        <div className="checks">{STORE_IDS.map((s) => (
          <label key={s}><input type="checkbox" disabled={!state.canAdmin} checked={state.settings.stores.includes(s)} onChange={(e) => update({ settings: { ...state.settings, stores: e.target.checked ? [...state.settings.stores, s] : state.settings.stores.filter((x) => x !== s) } })} /> {storeLine(s, RULES.filter((r) => r.store === s).length)}</label>
        ))}</div>
      </div>
      <div className="card">
        <h3>Presentation view</h3>
        <p className="muted">Shows plain words instead of store, kit and tool names ("phone store A", "an ads kit"). Numbers and checks do not change.</p>
        <label><input type="checkbox" checked={!!state.settings.presentation} onChange={(e) => { rememberView(e.target.checked); onView(e.target.checked); }} /> Presentation view</label>
      </div>
      <div className="card">
        <h3>Help</h3>
        <p>Drop the build on the Build check tab. Answer the questions for each store. The Release desk shows one verdict: MUST problems stop the send, warnings do not, and a question you have not answered counts as a MUST until you answer it.</p>
        <p>Every rule shows the date it was read. After 90 days it says "read again".</p>
      </div>
      <div className="card">
        <h3>Privacy and fair use</h3>
        <p>The build file is read in your browser and is never stored. The app stores your answers, the facts read from the build, and your rejections in this site's Forge storage. It makes no paid calls.</p>
        {state.fairUse && <p>Fair use this month: {state.fairUse.used} of {state.fairUse.cap} GB seconds.</p>}
      </div>
      <div className="card">
        <h3>Sample</h3>
        {problem && <div className="banner bad" role="alert">{problem} <button disabled={busy} onClick={onForget}>Forget the starter data</button></div>}
        {state.ledger ? (
          <>
            <p>The sample made {plural(state.ledger.items.filter((i) => i.kind === 'version').length, 'version')} and {plural(state.ledger.items.filter((i) => i.kind === 'issue').length, 'work item')}.</p>
            {!sure ? <button disabled={busy || !state.canAdmin} onClick={() => setSure(true)}>Remove the starter data</button> : (
              <div className="row"><span>Remove only what the sample made?</span><button className="primary" disabled={busy} onClick={() => { setSure(false); onRemove(); }}>Yes, remove it</button><button onClick={() => setSure(false)}>Cancel</button></div>
            )}
          </>
        ) : (
          <>
            <p className="muted">No sample is loaded. Loading it keeps what you entered.</p>
            <button disabled={busy || !state.canAdmin} onClick={onSample}>Load the starter data</button>
            {!state.canAdmin && <span className="muted small"> An administrator of the project loads it.</span>}
          </>
        )}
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
    const r = await call<{ key: string; made: boolean }>('createSampleProject');
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setMade(r.key);
    await openProjectPage(r.key); // straight to First Pass in the new project, where the sample loads
  };
  return (
    <section className="card">
      <h2>First Pass works inside a project.</h2>
      <p>Open a project and pick First Pass in its list. If this site has no project, make one for the sample here.</p>
      {!made && <button className="primary" disabled={busy} onClick={() => void create()}>Create a starter project and load it</button>}
      {made && <p role="status">The project "First Pass starter" ({made}) is ready and opens now. <button className="primary" onClick={() => void openProjectPage(made)}>Open First Pass there</button></p>}
      {err && <p className="bad" role="alert">{err}</p>}
    </section>
  );
}

/** On a work item: what it does to its release, with no other screen. */
export function IssuePanel({ issueKey, projectKey }: { issueKey: string; projectKey?: string }) {
  const [out, setOut] = useState<ReturnType<typeof panelFacts> | 'none' | undefined>(undefined);
  const [canEdit, setCanEdit] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  setPresentation(recallView());
  const load = async () => {
    const [s, w, own] = await Promise.all([call<{ state: any }>('getState'), call<{ items: Item[] }>('getWorkItems'), call<{ item: Item }>('getIssueItem')]);
    if (!s.ok || !w.ok || !own.ok) { setErr(!s.ok ? s.error : !w.ok ? w.error : (own as { error: string }).error); return; }
    const st = fromServer(s.state);
    setCanEdit(st.canEdit);
    setOut(panelFacts(st, w.items, issueKey, own.item) ?? 'none');
  };
  useEffect(() => { void load(); }, [issueKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const tag = async (name: string, on: boolean) => {
    const r = await call('setTag', { tag: name, on });
    if (!r.ok) { setErr(r.error); return; }
    await load();
  };
  if (err) return <div className="panel"><p className="muted">{err}</p></div>;
  if (out === undefined) return <div className="panel"><p className="muted">Loading.</p></div>;
  if (out === 'none' || !out) return <div className="panel"><p>This work item could not be read.</p></div>;
  return <PanelView facts={out} canEdit={canEdit} onTag={(n, on) => void tag(n, on)} onOpen={() => { if (projectKey) void openProjectPage(projectKey); }} />;
}

export function PanelView({ facts, canEdit, onTag, onOpen }: { facts: NonNullable<ReturnType<typeof panelFacts>>; canEdit: boolean; onTag: (tag: string, on: boolean) => void; onOpen: () => void }) {
  return (
    <div className="panel">
      {!facts.setUp && <p>First Pass is not set up in this project, so no release is judged here.</p>}
      {facts.setUp && !facts.releases.length && <p className="muted">No fix version yet, so this work item is in no release check.</p>}
      {facts.releases.map((r) => <p key={r.version}><span className={`stampchip ${r.send ? 'go' : 'stop'}`}>{r.send ? 'SEND IT' : 'DO NOT SEND'}</span> <strong>{r.version}</strong> {underStamp(r.headline)}</p>)}
      <p className="tagrow">Store impact:{' '}
        {Object.keys(TAG_QUESTIONS).map((t) => <button key={t} className={facts.tags.includes(t) ? 'chip on' : 'chip'} disabled={!canEdit} aria-pressed={facts.tags.includes(t)} onClick={() => onTag(t, !facts.tags.includes(t))}>{facts.tags.includes(t) ? '\u2713 ' : ''}{t.replace(/-/g, ' ')}</button>)}
      </p>
      {facts.questions.length > 0 && <><p>{facts.done ? 'This work item is done, so these store answers are asked again:' : 'When it is done, these store answers are asked again:'}</p><ul>{facts.questions.map((q) => <li key={q}>{P(q)}</li>)}</ul></>}
      {facts.done && !facts.questions.length && facts.touched > 0 && <p>This work item is done. No store answer is waiting to be given again because of it.</p>}
      <p><button className="link" onClick={onOpen}>Open the release desk</button></p>
    </div>
  );
}

// ---------- From the graph ----------
interface Linked { key: string; prs: { title: string; status: string; url: string }[]; deployments: { name: string; state: string }[] }
const graphSeen = new Map<string, unknown>(); // one read of a version for each visit, whatever tab is looked at
function FromGraph({ version, items, onPulls }: { version: string; items: Item[]; onPulls: (version: string, keys: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ checked: number; more?: boolean; linked: Linked[]; couldNotRead: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const look = async () => {
    setBusy(true); setErr(null);
    const r = await call<{ checked: number; more?: boolean; linked: Linked[]; couldNotRead: string | null }>('getLinked', { version });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    graphSeen.set(version, r);
    setOut(r);
  };
  useEffect(() => {
    const kept = graphSeen.get(version) as typeof out;
    if (kept) setOut(kept);
    else if (worthLooking(items, version)) void look();
  }, [version, items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (out) onPulls(version, openPulls(items, out.linked)); }, [out, items]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card">
      <h3>From the graph</h3>
      <button disabled={busy || !version} onClick={() => void look()}>{busy ? 'Reading.' : 'Is the work merged and deployed?'}</button>
      {out && <p className="muted">{linkedLine(out.checked, out.linked.length, version, out.more)}</p>}
      {out && openPulls(items, out.linked).length > 0 && <p className="banner bad">Finished, with a pull request still open: {openPulls(items, out.linked).join(', ')}. Look before you send.</p>}
      {out?.linked.map((l) => <p key={l.key}><Link to={`/browse/${l.key}`} label={l.key} />{' '}{l.prs.map((x, n) => <span key={n}>{n ? ', ' : ''}{x.url ? <Link to={x.url} label={x.title} /> : x.title} ({x.status.toLowerCase()})</span>)}{l.deployments.length ? `. Deployed: ${l.deployments.map((d) => `${d.name} ${d.state.toLowerCase()}`).join(', ')}` : ''}</p>)}
      {out?.couldNotRead && <p className="muted">{out.couldNotRead}</p>}
      {err && <p className="muted">{err}</p>}
    </section>
  );
}

/** A list answer changed only when its lines did: looking into the box and leaving it is not an answer. */
export const listChanged = (before: string[] | undefined, typed: string): boolean => typed.split('\n').map((x) => x.trim()).filter(Boolean).join('\n') !== (before ?? []).join('\n');

/** Opens a work item, a pull request or a deployment in a new tab. */
function Link({ to, label }: { to: string; label: string }) {
  const open = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (import.meta.env.VITE_MOCK) return;
    const { router } = await import('@forge/bridge');
    await router.open(to);
  };
  return <a href={to} onClick={(e) => void open(e)}>{label}</a>;
}
