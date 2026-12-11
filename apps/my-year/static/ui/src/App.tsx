import React, { useEffect, useMemo, useState } from 'react';
import { invoke } from '@forge/bridge';
import { draftMarks, finishedThisWeek, forgottenWork, headline, parseTemplate, sentenceFor, type Draft, type Section } from '@cg/engine-my-year';
import { beforeAndAfter } from './example';
import type { Loaded, Start } from './types';
import { Ring } from './Ring';
import { notRead, shownTiles } from './listing';
import { copy, scrub } from './copy';
import { LedgerTab, DraftTab, ForgottenTab, TemplateTab, ExportTab, PrivacyTab } from './Tabs';
import { readNotes, sectionFor } from './words';

type Tab = 'year' | 'ledger' | 'draft' | 'forgotten' | 'template' | 'export' | 'privacy';
const TABS: [Tab, string][] = [['year', 'Year'], ['draft', 'Draft'], ['forgotten', 'Forgotten work'], ['export', 'Export'], ['ledger', 'Ledger'], ['template', 'Form'], ['privacy', 'Privacy']];
const PERIODS: [Loaded['periodKind'], string][] = [['year', 'This year'], ['half', 'This half year'], ['quarter', 'This quarter'], ['30d', 'The last 30 days'], ['since', 'Since a date']];

/** Inside Jira the page already shows the app's name above the frame. */
const framed = () => typeof window !== 'undefined' && window.self !== window.top;

/** Past the monthly fair use: the message, the person's own words to copy, and the erase that must always work. */
function OverCap({ message, draft }: { message: string; draft: Start['draft'] }) {
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const written = said ? [] : Object.values(draft?.sections ?? {}).filter((text) => text.trim());
  return (
    <div>
      <h1>My Year</h1>
      <div className="banner error" role="alert">{message}</div>
      {written.map((text, i) => <p key={i}>{text}</p>)}
      {written.length > 0 && (sure
        ? <button className="primary" onClick={async () => { try { setSaid(((await invoke('deleteDraft')) as any).message); } catch (e: any) { setSaid(String(e?.message ?? e)); } }}>Yes, erase my draft</button>
        : <button onClick={() => setSure(true)}>Erase my draft</button>)}
      {said && <div className="banner info">{said}</div>}
    </div>
  );
}

export function App() {
  /** The section "Add to draft" wrote in, so the Draft tab opens on it. */
  const [openSection, setOpenSection] = useState<string | undefined>(undefined);
  const [start, setStart] = useState<Start | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [tab, setTab] = useState<Tab>(new URLSearchParams(location.search).get('tab') as Tab || 'year');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [period, setPeriod] = useState<Loaded['periodKind']>('year');
  const [since, setSince] = useState('');
  const [points, setPoints] = useState(false);
  /** The draft as last stored, so leaving with changes asks first. */
  const [stored, setStored] = useState('{}');
  const [leaving, setLeaving] = useState(false);
  /** The header asked for "since a date" and the date is being picked. The screen and the draft stay. */
  const [askSince, setAskSince] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setStart((await invoke('start')) as Start);
        const auto = new URLSearchParams(location.search).get('screen');
        if (auto === 'sample') await loadSample();
        if (auto === 'mine') await countMine('year');
      } catch (e: any) {
        setError(String(e?.message ?? e));
      }
    })();
  }, []);

  async function loadSample() {
    setBusy('sample');
    setError(null);
    try {
      const s: any = await invoke('sample');
      setData({ mode: 'sample', ledger: s.ledger, headline: s.headline, forgotten: s.forgotten, template: s.template, draft: s.draft, periodKind: 'year' });
      if (!new URLSearchParams(location.search).get('tab')) setTab('year');
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  }

  const [confirmRemove, setConfirmRemove] = useState(false);
  /** What "Remove the starter project" answered: it may say that the project stays. */
  const [note, setNote] = useState<string | null>(null);
  async function makeProject() {
    setBusy('project');
    setError(null);
    setNote(null);
    try {
      await invoke('makeSampleProject');
      await countMine('30d');
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setBusy(null);
    }
  }
  async function removeProject() {
    setBusy('remove');
    setError(null);
    try {
      const o: any = await invoke('removeSampleProject');
      setNote(o.message);
      setConfirmRemove(false);
      setData(null);
      setStart((await invoke('start')) as Start);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  }

  /** `keep` is the draft on screen, carried over when only the period changes. */
  async function countMine(kind: Loaded['periodKind'], keep?: Draft, byPoints: boolean = points) {
    if (kind === 'since' && !since) { setError('Pick the date to count from.'); return; }
    setBusy('mine');
    setError(null);
    try {
      const m: any = await invoke('countMine', { kind, since: kind === 'since' ? since : undefined, sizeMode: byPoints ? 'points' : 'days' });
      setPoints(byPoints);
      const st = (await invoke('start')) as Start;
      setStart(st);
      setStored(JSON.stringify(st.draft?.sections ?? {}));
      const draft: Draft = keep ?? st.draft ?? { sections: {} };
      setData({ mode: 'mine', ledger: m.ledger, headline: m.headline, forgotten: m.forgotten, template: st.template, draft, periodKind: kind, since: kind === 'since' ? since : undefined, ms: m.ms, runsToday: m.runsToday });
      setAskSince(false);
      if (!new URLSearchParams(location.search).get('tab')) setTab('year');
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  }

  const dirty = !!data && data.mode === 'mine' && JSON.stringify(data.draft.sections) !== stored && Object.values(data.draft.sections).some((t) => t.trim());
  const startOver = () => {
    if (dirty && !leaving) { setLeaving(true); return; }
    setLeaving(false);
    setData(null);
  };

  // The headline and the forgotten work follow the draft as the person edits it.
  const live = useMemo(() => {
    if (!data) return null;
    const marks = draftMarks(data.draft, data.template, data.ledger);
    return { headline: headline(data.ledger, data.draft, data.template, data.periodKind), forgotten: forgottenWork(data.ledger, marks) };
  }, [data]);

  const present = !!start?.presentation;
  const c = copy(present);
  const example = useMemo(() => beforeAndAfter(), []);
  // after the last hook: React needs every hook to run on every render
  if (start?.fairUseReached) return <OverCap message={start.fairUseReached} draft={start.draft} />;
  if (!data) {
    return (
      <div className="firstrun">
        {!framed() && <h1>My Year</h1>}
        <p style={{ fontSize: 17 }}>Your yearly review, written from what you really did, with proof on each line.</p>
        <div className="lock">Only you can see this</div>
        <ul style={{ fontSize: 15, margin: '14px 0 0', paddingLeft: 20 }}>
          <li>A count of what you finished, month by month</li>
          <li>A draft where each line is checked against your own work</li>
          <li>The large pieces your draft left out</li>
        </ul>
        <div className="beforeafter">
          <div>
            <h2>For example, from memory</h2>
            {example.memory.map((s) => <p key={s}>{s}</p>)}
          </div>
          <div className="added">
            <h2>What the work adds: {example.missing} large pieces</h2>
            {example.work.map((w) => <p key={w.id}>{w.line}</p>)}
          </div>
        </div>
        {error && <div className="banner error" role="alert" style={{ marginTop: 12 }}>{scrub(error, present)}</div>}
        {note && <div className="banner info" style={{ marginTop: 12 }}>{scrub(note, present)}</div>}
        <div className="choices">
          {c.sampleChoice && (
          <div className="choice">
            <h2 style={{ marginTop: 0 }}>{c.sampleChoice.title}</h2>
            <p className="small muted">{c.sampleChoice.text}</p>
            <button className="primary" onClick={loadSample} disabled={!!busy || !start}>{busy === 'sample' ? 'Loading...' : c.sampleChoice.button}</button>
          </div>
          )}
          {c.projectChoice && start?.canMakeSampleProject && (
          <div className="choice">
            <h2 style={{ marginTop: 0 }}>{c.projectChoice.title}</h2>
            <p className="small muted">{c.projectChoice.text}</p>
            <div className="row">
              <button onClick={makeProject} disabled={!!busy || !!start?.sampleProject}>{busy === 'project' ? 'Making it...' : c.projectChoice.button}</button>
              {start?.sampleProject && !confirmRemove && <button onClick={() => setConfirmRemove(true)} disabled={!!busy}>{c.projectChoice.remove} ({start.sampleProject})</button>}
              {start?.sampleProject && confirmRemove && <button onClick={removeProject} disabled={!!busy}>{busy === 'remove' ? 'Removing...' : c.projectChoice.removeYes}</button>}
            </div>
          </div>
          )}
          <div className="choice">
            <h2 style={{ marginTop: 0 }}>Count my own work</h2>
            <p className="small muted">{c.introCount}</p>
            <div className="row">
              <select value={period} onChange={(e) => setPeriod(e.target.value as Loaded['periodKind'])} aria-label="Period">
                {PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {period === 'since' && <input type="date" value={since} onChange={(e) => setSince(e.target.value)} aria-label="Count from this date" />}
              <button onClick={() => countMine(period)} disabled={!!busy || !start || (period === 'since' && !since)}>{busy === 'mine' ? 'Counting...' : 'Count my own work'}</button>
            </div>
            <label className="small"><input type="checkbox" checked={points} onChange={(e) => setPoints(e.target.checked)} /> Size by story points, not by days in progress</label>
            {start?.draft && <p className="small muted">You have a saved draft. It opens when you count.</p>}
          </div>
        </div>
      </div>
    );
  }

  const L = data.ledger;
  const empty = L.items.length === 0;
  const week = finishedThisWeek(L, draftMarks(data.draft, data.template, L));
  const addToDraft = (sentence: string, item: Parameters<typeof sectionFor>[1]) => {
    const first = sectionFor(data.template, item);
    setOpenSection(first);
    setData({ ...data, draft: { ...data.draft, sections: { ...data.draft.sections, [first]: `${(data.draft.sections[first] ?? '').trim()} ${sentence}`.trim() } } });
  };
  return (
    <div>
      <div className="head">
        <div className="row spread">
          {framed() ? <span /> : <h1>My Year</h1>}
          <div className="row">
            <span className="lock" style={{ marginTop: 0 }}>Only you can see this</span>
            {data.mode === 'mine' && (
              <select value={askSince ? 'since' : data.periodKind} aria-label="Change the period" disabled={!!busy} onChange={(e) => {
                const kind = e.target.value as Loaded['periodKind'];
                if (kind === 'since') { setAskSince(true); return; }
                setAskSince(false);
                countMine(kind, data.draft);
              }}>
                {PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            )}
            {data.mode === 'mine' && askSince && (
              <>
                <input type="date" value={since} onChange={(e) => setSince(e.target.value)} aria-label="Count from this date" />
                <button disabled={!!busy || !since} onClick={() => countMine('since', data.draft)}>Count from this date</button>
              </>
            )}
            {data.mode === 'mine' && <button className="quiet" disabled={!!busy} onClick={() => countMine(data.periodKind, data.draft, !points)}>{points ? 'Size by days' : 'Size by story points'}</button>}
            <button className="quiet" onClick={startOver}>{leaving && dirty ? 'Leave without saving' : 'Start over'}</button>
          </div>
        </div>
        <div className="big" data-testid="headline">{empty ? 'Nothing found in this period. Try a longer one.' : live!.headline}</div>
        <div className="small muted">{L.period.start} to {L.period.end}{data.ms ? `. Counted in ${(data.ms / 1000).toFixed(1)} seconds. ${data.runsToday} of ${start?.maxRunsPerDay} full counts today.` : ''}</div>
      </div>
      {leaving && dirty && <div className="banner error" role="alert">Your changes are not saved. Press "Leave without saving" to leave, or save your draft first.</div>}
      {data.mode === 'sample' && c.sampleBanner && (
        <div className="banner tint"><b>{c.sampleBanner.head}</b> {c.sampleBanner.text} <button className="quiet" style={{ marginLeft: 8 }} onClick={() => countMine('year')} disabled={!!busy}>{busy === 'mine' ? 'Counting...' : 'Count my own work'}</button></div>
      )}
      {error && <div className="banner error" role="alert">{scrub(error, present)}</div>}
      {readNotes(L.couldNotRead).failed && <div className="banner info">{scrub(readNotes(L.couldNotRead).failed, present)}</div>}
      {readNotes(L.couldNotRead).usual && <div className="small muted">{scrub(readNotes(L.couldNotRead).usual, present)}</div>}
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'year' && (
        <div className="ringwrap">
          <div>
            <Ring months={live!.forgotten.byMonth} total={L.counts.finished} noun={L.counts.finished === 1 ? 'thing finished' : 'things finished'} />
            <div className="small muted" style={{ maxWidth: 280, textAlign: 'center' }}>A mark for each month, thicker when you finished more. Gold dot: your draft names work from that month.</div>
          </div>
          <div className="counts">
            {shownTiles(L.counts).slice(0, 3).map(([k, label]) => <div className="count" key={k}><b>{!L.counts[k] && notRead(k, L.couldNotRead) ? 'not read' : L.counts[k]}</b><span>{label}</span></div>)}
            {shownTiles(L.counts).length > 3 && (
              <details className="morecounts"><summary>More counts</summary>
                <div className="counts">
              {shownTiles(L.counts).slice(3).map(([k, label]) => <div className="count" key={k}><b>{!L.counts[k] && notRead(k, L.couldNotRead) ? 'not read' : L.counts[k]}</b><span>{label}</span></div>)}
                </div>
              </details>
            )}
          </div>
        </div>
      )}
      {tab === 'year' && !empty && (
        <>
          <button className="primary" style={{ margin: '14px 0 4px' }} onClick={() => setTab('forgotten')}>Next: see what your draft leaves out</button>
          <div className="week">
            <h2>Finished this week</h2>
            {week.length === 0 && <div className="small muted">Nothing new in the last 7 days that your draft does not name.</div>}
            {week.slice(0, 5).map((i) => (
              <div className="row spread" key={i.id}>
                <span><b>{i.id}</b> {i.title}</span>
                <button className="quiet" onClick={() => addToDraft(sentenceFor(i), i)}>Add to my draft</button>
              </div>
            ))}
            {data.mode === 'mine' && (
              <label className="small remind">
                <input type="checkbox" checked={!!start?.reminder} onChange={async (e) => { setError(null); try { const o: any = await invoke('setReminder', { on: e.target.checked }); setStart({ ...start!, reminder: !!o.reminder }); } catch (er: any) { setError(String(er?.message ?? er)); } }} />
                {' '}Remind me each week to note what I finished. A message on a work item of yours; it names no work.
              </label>
            )}
          </div>
        </>
      )}
      {tab === 'ledger' && <LedgerTab ledger={L} />}
      {tab === 'draft' && <DraftTab onNext={() => setTab('export')} openSection={openSection} data={data} setData={setData} onError={setError} present={present} stored={stored} onSaved={(sections) => { setStored(JSON.stringify(sections)); setLeaving(false); }} />}
      {tab === 'forgotten' && (
        <>
          <ForgottenTab madeUp={data.mode === 'sample'} forgotten={live!.forgotten} line={live!.forgotten.line} sizeMode={L.sizeMode} onAdd={(sentence, item) => { addToDraft(sentence, item); setTab('draft'); }} />
          <button className="primary" style={{ marginTop: 10 }} onClick={() => setTab('draft')}>Next: open your draft</button>
        </>
      )}
      {tab === 'template' && <TemplateTab data={data} setData={setData} onError={setError} usingDefault={!!start?.usingDefaultTemplate} present={present} formFrom={start?.formFrom ?? 'default'} canSetForAll={!!start?.canSetFormForAll} onForm={(s) => setStart(s as Start)} />}
      {tab === 'export' && <ExportTab data={data} present={present} />}
      {tab === 'privacy' && <PrivacyTab data={data} maxRuns={start?.maxRunsPerDay ?? 6} present={present} onPresent={(on) => start && setStart({ ...start, presentation: on })} onDeleted={() => { setStored('{}'); setData({ ...data, draft: { sections: {} } }); }} />}
    </div>
  );
}
void parseTemplate;
