import React, { useEffect, useMemo, useState } from 'react';
import { invoke, router } from '@forge/bridge';
import {
  checkRoute, whyThem, declarationSentence, fmtDate, isOpen, lookBack, matchDeclaration, panelLine, quarterOf, roundStatus, sampleCast, DEFAULT_RULES,
  type Declaration, type DeclKind,
} from '@cg/engine-step-out';
import type { Init, RegisterData } from './types';
import { Door } from './Door';
import { copy, scrub } from './copy';

type Mode = 'first' | 'sample' | 'live';
const KIND_LABEL: Record<DeclKind, string> = {
  ownership: 'Owns a share', relative: 'Close relative', 'former-employer': 'Former employer', 'paid-by': 'Paid by', 'outside-business': 'Outside business', other: 'Other interest',
};

/** Past the monthly fair use: the message, and the one thing that must always work. */
function OverCap({ message, count }: { message: string; count: number }) {
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <div className="firstrun">
      <Brand />
      <div className="banner error" role="alert">{message}</div>
      {count > 0 && !said && (sure
        ? <button className="primary" onClick={async () => { try { setSaid(((await invoke('deleteMyDeclarations')) as any).message); } catch (e: any) { setSaid(String(e?.message ?? e)); } }}>Yes, erase my declarations</button>
        : <button onClick={() => setSure(true)}>Erase my declarations</button>)}
      {said && <div className="banner info">{said}</div>}
    </div>
  );
}

export function Page() {
  const [init, setInit] = useState<Init | null>(null);
  const [mode, setMode] = useState<Mode>((new URLSearchParams(location.search).get('mode') as Mode) || 'first');
  const [tab, setTab] = useState(new URLSearchParams(location.search).get('tab') || '');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [busy, setBusy] = useState(false);
  async function makeProject() {
    setBusy(true);
    setError(null);
    try {
      const o: any = await invoke('makeSampleProject');
      await router.navigate(`/browse/${o.issueKey}`);
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setBusy(false);
    }
  }
  async function removeAll() {
    setBusy(true);
    setError(null);
    try {
      const o: any = await invoke('removeSample');
      setNote(o.message);
      setConfirmRemove(false);
      setInit((await invoke('init')) as Init);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { (async () => {
    try {
      const i = (await invoke('init')) as Init;
      setInit(i);
      // A register in use opens on the register, not on the first screen. "Start over" still leads back.
      const chosen = new URLSearchParams(location.search).get('mode');
      if (!chosen && (i.keeperSet || i.myCount > 0)) setMode('live');
    } catch (e: any) { setError(String(e?.message ?? e)); }
  })(); }, []);

  const tabs: [string, string][] = mode === 'sample'
    ? [['requests', 'Requests'], ['register', 'Register'], ['round', 'Yearly round'], ['lookback', 'Look back']]
    : [['mine', 'My declarations'], ...(init?.isKeeper ? [['register', 'Register'], ['round', 'Yearly round'], ['lookback', 'Look back'], ['log', 'Log']] as [string, string][] : []), ['settings', 'Settings and privacy']];
  const current = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];

  if (!init) return <div className="muted">{error ? <div className="banner error" role="alert">{scrub(error, true)}</div> : 'Loading...'}</div>;

  if (init.fairUseReached) return <OverCap message={init.fairUseReached} count={init.myCount} />;
  const present = !!init.presentation;
  const c = copy(present);
  if (mode === 'first') {
    return (
      <div className="firstrun">
        <Brand />
        <p>{c.intro}</p>
        <ul>
          <li>Each person declares an interest once, with its dates</li>
          <li>The work item says who must step out, and who decides instead</li>
          <li>A look back shows which approvals this quarter should not have happened that way</li>
        </ul>
        {error && <div className="banner error" role="alert">{scrub(error, present)}</div>}
        {note && <div className="banner info">{scrub(note, present)}</div>}
        <div className="choices">
          {c.sampleChoice && (
          <div className="choice">
            <h2>{c.sampleChoice.title}</h2>
            <p className="small muted">{c.sampleChoice.text}</p>
            <button className={init.canMakeSampleProject && c.projectChoice && !init.sampleProject ? '' : 'primary'} onClick={() => { setMode('sample'); setTab('requests'); }}>{c.sampleChoice.button}</button>
          </div>
          )}
          {c.projectChoice && init.canMakeSampleProject && (
          <div className="choice">
            <h2>{c.projectChoice.title}</h2>
            <p className="small muted">{c.projectChoice.text}</p>
            <div className="row">
              <button className={init.sampleProject ? '' : 'primary'} onClick={makeProject} disabled={busy || !!init.sampleProject}>{busy ? 'Working...' : c.projectChoice.button}</button>
              {init.sampleProject && !confirmRemove && <button onClick={() => setConfirmRemove(true)} disabled={busy}>{c.projectChoice.remove} ({init.sampleProject})</button>}
              {init.sampleProject && confirmRemove && <button onClick={removeAll} disabled={busy}>{c.projectChoice.removeYes}</button>}
            </div>
          </div>
          )}
          <div className="choice">
            <h2>Start a register</h2>
            <p className="small muted">{c.registerHint} {c.keeperHint(init.keeperSet)}</p>
            <button onClick={() => { setMode('live'); setTab('mine'); }}>Start a register</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="head">
        <div className="row spread"><Brand /><button className="quiet" onClick={() => { setMode('first'); setNote(null); }}>Start over</button></div>
        <div className="small muted">{mode === 'sample' ? c.sampleHeader : init.isKeeper ? 'You are the keeper.' : 'Declarations are seen only by you and the keeper.'}</div>
      </div>
      {mode === 'sample' && init.isKeeper && !present && <PresentationSwitch init={init} setInit={setInit} onError={setError} present={present} />}
      {mode === 'sample' && c.sampleBanner && (
        <div className="banner tint">
          <div className="row spread">
            <span><b>{c.sampleBanner.head}</b> {c.sampleBanner.text}</span>
            {!confirmRemove ? <button className="quiet" onClick={() => setConfirmRemove(true)}>{c.sampleBanner.remove}</button>
              : <button className="primary" disabled={busy} onClick={async () => { setBusy(true); try { const o: any = await invoke('removeSample'); setNote(o.message); setInit((await invoke('init')) as Init); setMode('live'); setTab('mine'); } catch (e: any) { setError(String(e?.message ?? e)); } finally { setBusy(false); setConfirmRemove(false); } }}>{c.sampleBanner.removeYes}</button>}
          </div>
        </div>
      )}
      {note && <div className="banner info">{scrub(note, present)}</div>}
      {error && <div className="banner error" role="alert">{scrub(error, present)}</div>}
      <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={current === k} className={`tab ${current === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>

      {mode === 'sample' && current === 'requests' && <SampleRequests />}
      {mode === 'sample' && current === 'register' && <SampleRegister />}
      {mode === 'sample' && current === 'round' && <SampleRound />}
      {mode === 'sample' && current === 'lookback' && <SampleLookBack present={present} />}
      {mode === 'live' && current === 'mine' && <Mine init={init} onError={setError} present={present} />}
      {mode === 'live' && current === 'register' && <LiveRegister onError={setError} present={present} />}
      {mode === 'live' && current === 'round' && <LiveRound onError={setError} />}
      {mode === 'live' && current === 'lookback' && <LiveLookBack onError={setError} present={present} noVendorField={!init.settings?.counterpartyFieldId} />}
      {mode === 'live' && current === 'log' && <LiveLog onError={setError} />}
      {mode === 'live' && current === 'settings' && <Settings init={init} setInit={setInit} onError={setError} present={present} goRound={() => setTab('round')} />}
    </div>
  );
}

/** The name with the exit sign beside it. */
function Brand() {
  return <div className="brand"><img className="sign" src="./icon.svg" alt="" /><h1>Step Out</h1></div>;
}

/** The keeper's Presentation view switch. On the sample screens it shows only while the view is off, so they can be filmed clean. */
function PresentationSwitch({ init, setInit, onError, present }: { init: Init; setInit: (i: Init) => void; onError: (e: string | null) => void; present: boolean }) {
  const c = copy(present);
  async function set(on: boolean) {
    try {
      const o: any = await invoke('setPresentation', { on });
      setInit({ ...init, presentation: !!o.presentation });
    } catch (er: any) {
      onError(scrub(String(er?.message ?? er), present));
    }
  }
  return <p className="small"><label><input type="checkbox" checked={present} onChange={(e) => set(e.target.checked)} /> <b>Presentation view.</b> {c.presentationLabel}</label></p>;
}

// ---- The sample ----------------------------------------------------------------------------------------------

function SampleRequests() {
  const cast = useMemo(() => sampleCast(), []);
  const [viewer, setViewer] = useState('priya');
  const lines = cast.requests.map((req) => {
    const r = checkRoute({ counterparty: req.counterparty, day: cast.today, approvers: req.approvers, needed: req.needed, decls: cast.declarations, rules: cast.rules, deputies: cast.deputies, groupMembers: req.groupMembers, keepers: cast.keepers, names: cast.names });
    // As on a live work item: a route with enough people was handed over and says so. One without says nothing to a bystander.
    const announced = r.valid;
    return { req, r, line: panelLine(r, viewer, cast.keepers, cast.names, announced) };
  });
  return (
    <div>
      <div className="row" style={{ marginBottom: 6 }}>
        <label>See it as</label>
        <select value={viewer} onChange={(e) => setViewer(e.target.value)} aria-label="See it as">
          {cast.people.map((p) => <option key={p.id} value={p.id}>{p.name}{cast.keepers.includes(p.id) ? ' (the keeper)' : ''}</option>)}
        </select>
        <span className="small muted">Only the keeper and the person themselves see a reason. Everyone else sees that an approver stepped out.</span>
      </div>
      <div className="reqs">
        {lines.map(({ req, r, line }) => {
          const reveal = r.stepOut.find((s) => cast.keepers.includes(viewer) || s.person === viewer);
          const unsaid = !reveal && !r.valid;
          const outLabel = r.stepOut.length === 0 || unsaid ? undefined : reveal ? cast.names[reveal.person] : 'An approver';
          // A bystander sees the work item as it is after the hand over: never the person who left beside "an approver stepped out".
          const shownApprovers = reveal || !r.valid || !r.stepOut.length ? req.approvers : r.decides;
          return (
            <div key={req.key}>
              <h2>{req.summary}</h2>
              <div className={`stage ${r.valid || unsaid ? '' : 'short'}`} data-testid={`stage-${req.key}`}>
                <Door out={outLabel} also={reveal && cast.keepers.includes(viewer) && r.stepOut[1] ? cast.names[r.stepOut[1].person] : undefined} inn={r.valid && r.stepOut.length ? cast.names[r.decides[0]] : undefined} valid={r.valid || unsaid} />
                <div>
                  <div className={`line ${r.valid || unsaid ? '' : 'bad'}`}>{line || 'No hand over has been made on this work item.'}</div>
                  {cast.keepers.includes(viewer) && r.valid && r.stepOut.length > 0 && <div className="why">{whyThem(r, cast.names)}</div>}
                  <div className="facts">
                    <span>Vendor: {req.counterparty}</span>
                    <span>Approvers: {shownApprovers.map((a) => cast.names[a]).join(', ')}</span>
                    <span>Approvals needed: {req.needed}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SampleRegister() {
  const cast = useMemo(() => sampleCast(), []);
  return <RegisterTable rows={cast.declarations.map((d) => ({ d, name: cast.names[d.person], open: isOpen(d, cast.today, cast.rules) && !d.noted }))} />;
}

function RegisterTable({ rows, change }: { rows: { d: Declaration; name: string; open: boolean }[]; change?: (d: Declaration, close: () => void) => React.ReactNode }) {
  const [picked, setPicked] = useState('');
  const [find, setFind] = useState('');
  const [show, setShow] = useState('');
  if (rows.length === 0) return <div className="muted">No declarations yet.</div>;
  const wanted = find.trim().toLowerCase();
  const stateOf = (d: Declaration, open: boolean) => (d.noted ? 'noted' : open ? 'blocks' : d.until ? 'ended' : 'under');
  const shown = rows.filter(({ d, name, open }) => (!show || stateOf(d, open) === show) && (!wanted || `${name} ${d.counterparty} ${d.otherNames.join(' ')}`.toLowerCase().includes(wanted)));
  return (
    <>
    <div className="row" style={{ marginBottom: 10 }}>
      <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search a person or a firm" aria-label="Search the register" />
      <select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show">
        <option value="">All declarations</option><option value="blocks">Blocking today</option><option value="noted">Noted, does not block</option><option value="ended">Ended</option><option value="under">Open, not blocking</option>
      </select>
      <span className="small muted">{shown.length} of {rows.length}</span>
    </div>
    <table className="table" data-testid="register">
      <thead><tr><th>Person</th><th>Firm</th><th>Kind</th><th>Since</th><th>Until</th><th>Other names</th><th>Blocks today</th>{change && <th />}</tr></thead>
      <tbody>
        {shown.map(({ d, name, open }) => (
          <React.Fragment key={d.id}>
          <tr>
            <td>{name}</td>
            <td>{d.counterparty}{d.note && <div className="note">{d.note}</div>}</td>
            <td>{KIND_LABEL[d.kind]}{d.share !== undefined ? ` ${d.share}%` : ''}</td>
            <td>{fmtDate(d.since)}</td>
            <td>{d.until ? fmtDate(d.until) : ''}</td>
            <td>{d.otherNames.join(', ')}</td>
            <td>{d.noted ? <><span className="pill idle">noted, does not block</span><div className="note">{d.noted.reason}</div></> : open ? <span className="pill bad">blocks</span> : <span className="pill ok">no</span>}</td>
            {change && <td><button className="quiet" onClick={() => setPicked(picked === d.id ? '' : d.id)}>Change</button></td>}
          </tr>
          {change && picked === d.id && <tr><td colSpan={8}>{change(d, () => setPicked(''))}</td></tr>}
          </React.Fragment>
        ))}
      </tbody>
    </table>
    </>
  );
}

function SampleRound() {
  const cast = useMemo(() => sampleCast(), []);
  const r = roundStatus(cast.people, cast.round, 2026);
  return <RoundView answered={r.answered.map((p) => p.name)} notAnswered={r.notAnswered.map((p) => p.name)} />;
}

function RoundView({ answered, notAnswered }: { answered: string[]; notAnswered: string[] }) {
  const [copied, setCopied] = useState('');
  const copyNames = async () => {
    try { await navigator.clipboard.writeText(notAnswered.join('\n')); setCopied('Copied.'); }
    catch { setCopied('Your browser did not let the app copy. Select the names and copy them.'); }
  };
  return (
    <div className="row" style={{ alignItems: 'stretch', gap: 14 }}>
      <div className="card count"><h2 style={{ marginTop: 0 }}>Answered ({answered.length})</h2>{answered.length === 0 ? <div className="muted">Nobody yet.</div> : <ul className="names">{answered.map((n, i) => <li key={`${n}${i}`}>{n}</li>)}</ul>}</div>
      <div className="card count"><h2 style={{ marginTop: 0 }}>Not answered ({notAnswered.length})</h2>{notAnswered.length === 0 ? <div className="muted">Everyone answered.</div> : (
        <>
          <ul className="names">{notAnswered.map((n, i) => <li key={`${n}${i}`}>{n}</li>)}</ul>
          <div className="row" style={{ marginTop: 10 }}><button onClick={copyNames}>Copy these names for a reminder</button>{copied && <span className="small">{copied}</span>}</div>
        </>
      )}</div>
    </div>
  );
}

function SampleLookBack({ present }: { present: boolean }) {
  const cast = useMemo(() => sampleCast(), []);
  const r = lookBack(cast.approvals, cast.declarations, quarterOf(cast.today), cast.rules);
  return (
    <div>
      <div className="big" data-testid="lookback">{r.line}</div>
      {copy(present).sampleLookBackNote && <div className="small muted">{copy(present).sampleLookBackNote}</div>}
      {r.flagged.length === 0 ? <div className="muted">No approval this quarter was made by a person with a declared interest.</div> : (
        <table className="table" style={{ marginTop: 8 }}>
          <thead><tr><th>Request</th><th>Decided by</th><th>Firm</th><th>Day</th><th>Declaration</th></tr></thead>
          <tbody>{r.flagged.map((f) => {
            const d = cast.declarations.find((x) => x.id === f.declarationId)!;
            return <tr key={f.requestKey}><td>{f.requestKey}</td><td>{cast.names[f.person]}</td><td>{f.counterparty}</td><td>{fmtDate(f.day)}</td><td>{declarationSentence(d)}</td></tr>;
          })}</tbody>
        </table>
      )}
      <div className="small muted" style={{ marginTop: 8 }}>The look back reads finished approvals only and changes nothing.</div>
    </div>
  );
}

// ---- Live ----------------------------------------------------------------------------------------------------

function Mine({ init, onError, present }: { init: Init; onError: (e: string | null) => void; present: boolean }) {
  const c = copy(present);
  const today = new Date().toISOString().slice(0, 10);
  const blank = { counterparty: '', kind: 'ownership', share: '', since: today, note: '' };
  const [list, setList] = useState<Declaration[] | null>(null);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState('');
  const [ends, setEnds] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [round, setRound] = useState(init.round);
  useEffect(() => { (async () => { try { setList(((await invoke('myDeclarations')) as any).declarations); } catch (e: any) { onError(String(e?.message ?? e)); } })(); }, []);
  async function run(fn: string, payload: object, said: string) {
    onError(null);
    setMsg(null);
    try {
      const out: any = await invoke(fn, payload);
      setList(out.declarations);
      if (out.round) setRound(out.round);
      setMsg(said);
      return true;
    } catch (e: any) { onError(String(e?.message ?? e)); return false; }
  }
  async function save() {
    const done = editing ? await run('updateDeclaration', { ...form, id: editing }, 'Saved.') : await run('addDeclaration', form, 'Saved.');
    if (done) { setForm({ ...blank, kind: form.kind }); setEditing(''); }
  }
  const change = (d: Declaration) => { setEditing(d.id); setForm({ counterparty: d.counterparty, kind: d.kind, share: d.share === undefined ? '' : String(d.share), since: d.since, note: d.note ?? '' }); };
  if (!list) return <div className="muted">Loading...</div>;
  const left = form.kind === 'former-employer';
  return (
    <div>
      <div className="small muted" style={{ marginBottom: 8 }}>Only you and the keeper can see these. Nothing is sent to a model on its own: only the answers you ask for appear in chat.</div>
      {list.length === 0 ? (
        <div className="card">You have declared nothing. Confirm "nothing to declare" or add one.</div>
      ) : (
        <table className="table"><thead><tr><th>Firm</th><th>Kind</th><th>Since</th><th>Until</th><th /></tr></thead>
          <tbody>{list.map((d) => (
            <tr key={d.id}>
              <td>{d.counterparty}{d.note && <div className="note">{d.note}</div>}</td>
              <td>{KIND_LABEL[d.kind]}{d.share !== undefined ? ` ${d.share}%` : ''}</td><td>{fmtDate(d.since)}</td><td>{d.until ? fmtDate(d.until) : 'open'}</td>
              <td>
                <span className="row">
                  <button className="quiet" onClick={() => change(d)}>Change</button>
                  {!d.until && (
                    <>
                      <input type="date" aria-label={`End day for ${d.counterparty}`} value={ends[d.id] ?? today} min={d.since} onChange={(e) => setEnds({ ...ends, [d.id]: e.target.value })} />
                      <button className="quiet" onClick={() => run('endDeclaration', { id: d.id, until: ends[d.id] ?? today }, 'Ended.')}>End</button>
                    </>
                  )}
                </span>
              </td>
            </tr>
          ))}</tbody></table>
      )}
      <div className="row" style={{ margin: '12px 0' }}>
        <button disabled={!!round} onClick={async () => { onError(null); try { const o: any = await invoke('confirmNothing'); setRound(o.round); setMsg('Your answer is recorded.'); } catch (e: any) { onError(String(e?.message ?? e)); } }}>{round ? `Answered ${fmtDate(round.at)}` : 'Nothing new to declare'}</button>
      </div>
      <h2>{editing ? 'Change a declaration' : 'Add a declaration'}</h2>
      <div className="card">
        <div className="row ends">
          <span className="field"><span>Firm or person</span><input value={form.counterparty} onChange={(e) => setForm({ ...form, counterparty: e.target.value })} aria-label="Firm or person" /></span>
          <span className="field"><span>Kind</span><select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} aria-label="Kind">{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></span>
          {form.kind === 'ownership' && <span className="field"><span>Share in percent</span><input type="number" min={0} max={100} value={form.share} onChange={(e) => setForm({ ...form, share: e.target.value })} style={{ width: 120 }} aria-label="Share" /></span>}
          <span className="field"><span>{left ? 'Date you left' : 'Since'}</span><input type="date" value={form.since} onChange={(e) => setForm({ ...form, since: e.target.value })} aria-label="Since" /></span>
          <span className="field"><span>Note (optional)</span><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} aria-label="Note" /></span>
          <button className="primary" onClick={save}>Save</button>
          {editing && <button className="quiet" onClick={() => { setEditing(''); setForm(blank); }}>Cancel</button>}
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>{left ? 'A former employer counts for a set time after the day you left. ' : ''}{c.helpWriteTitle}</div>
      </div>
      {msg && <div className="banner info">{msg}</div>}
    </div>
  );
}

/** The keeper pastes a list of suppliers and sees which declared firms are on it. Nothing is stored. */
function SupplierListCheck({ onError, present }: { onError: (e: string | null) => void; present: boolean }) {
  const [text, setText] = useState('');
  const [out, setOut] = useState<{ line: string; exact: { firm: string; supplier: string }[]; near: { firm: string; supplier: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    onError(null); setBusy(true);
    try { setOut((await invoke('checkSupplierList', { text })) as any); } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); } finally { setBusy(false); }
  }
  return (
    <div>
      <h2>Check a supplier list</h2>
      <div className="small muted" style={{ marginBottom: 6 }}>Paste the suppliers you paid, one name a line, or a payments file with a Supplier column. The check says which firms in the register are on it. Nothing is stored.</div>
      <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="Suppliers" style={{ width: '100%' }} />
      <div className="row" style={{ margin: '6px 0' }}><button className="primary" disabled={busy || !text.trim()} onClick={run}>Check the list</button></div>
      {out && (
        <div>
          <div className="big" data-testid="supplier-line">{out.line}</div>
          {(out.exact.length > 0 || out.near.length > 0) && (
            <table className="table" style={{ marginTop: 8 }}>
              <thead><tr><th>Declared firm</th><th>On the list as</th><th>Match</th></tr></thead>
              <tbody>
                {out.exact.map((x, i) => <tr key={`e${i}`}><td>{x.firm}</td><td>{x.supplier}</td><td>The same name</td></tr>)}
                {out.near.map((x, i) => <tr key={`n${i}`}><td>{x.firm}</td><td>{x.supplier}</td><td>A close name, a question only</td></tr>)}
              </tbody>
            </table>
          )}
          <div className="small muted">A match is not wrongdoing. It says where a declared firm is also a supplier. Who declared it is in the register above.</div>
        </div>
      )}
    </div>
  );
}

function LiveRegister({ onError, present }: { onError: (e: string | null) => void; present: boolean }) {
  const c = copy(present);
  const [data, setData] = useState<RegisterData | null>(null);
  const [props, setProps] = useState<{ a: string; b: string; by: string; at: string }[]>([]);
  const [pair, setPair] = useState({ a: '', b: '' });
  const load = async () => {
    try {
      setData((await invoke('register')) as RegisterData);
      setProps(((await invoke('sameNameProposals')) as any).proposals ?? []);
    } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); }
  };
  useEffect(() => { load(); }, []);
  if (!data) return <div className="muted">Loading...</div>;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div>
      <RegisterTable rows={data.rows.flatMap((r) => r.declarations.map((d) => ({ d, name: r.name, open: isOpen(d, today, data.rules) && !d.noted })))}
        change={(d, close) => <EntryEditor key={d.id} d={d} onDone={() => { close(); load(); }} onError={onError} present={present} />} />
      {(data.aliases?.length ?? 0) > 0 && (
        <>
          <h2>Names accepted as one firm</h2>
          <table className="table"><thead><tr><th>One name</th><th>The same firm</th><th /></tr></thead><tbody>{data.aliases!.map(([a, b]) => (
            <tr key={`${a}|${b}`}><td>{a}</td><td>{b}</td><td><button className="quiet" onClick={async () => { try { await invoke('removeAlias', { a, b }); load(); } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); } }}>Remove</button></td></tr>
          ))}</tbody></table>
        </>
      )}
      <SupplierListCheck onError={onError} present={present} />
      <h2>Same firm, other names</h2>
      <div className="row ends" style={{ marginBottom: 10 }}>
        <span className="field"><span>One name</span><input value={pair.a} onChange={(e) => setPair({ ...pair, a: e.target.value })} aria-label="One name" /></span>
        <span className="field"><span>Another name of the same firm</span><input value={pair.b} onChange={(e) => setPair({ ...pair, b: e.target.value })} aria-label="Another name of the same firm" /></span>
        <button disabled={!pair.a.trim() || !pair.b.trim()} onClick={async () => { onError(null); try { await invoke('addSameName', pair); setPair({ a: '', b: '' }); load(); } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); } }}>These are one firm</button>
      </div>
      <div className="small muted">{c.proposalHint}</div>
      {props.length === 0 ? <div className="muted">No proposal waits.</div> : (
        <table className="table"><thead><tr><th>One name</th><th /><th>Proposed as the same firm</th><th /></tr></thead><tbody>
          {props.map((p, i) => (
            <tr key={i}><td>{p.a}</td><td>and</td><td>{p.b}</td>
              <td><button className="primary" onClick={async () => { try { await invoke('acceptSameName', { index: i }); load(); } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); } }}>Accept</button>{' '}
                <button className="quiet" onClick={async () => { try { await invoke('rejectSameName', { index: i }); load(); } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); } }}>Reject</button></td></tr>
          ))}
        </tbody></table>
      )}
    </div>
  );
}

/** The keeper's changes to one entry: another name for the firm, and "noted, does not block" with a reason. */
function EntryEditor({ d, onDone, onError, present }: { d: Declaration; onDone: () => void; onError: (e: string | null) => void; present: boolean }) {
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const run = async (fn: string, extra: object) => {
    onError(null);
    try { await invoke(fn, { person: d.person, id: d.id, ...extra }); onDone(); }
    catch (e: any) { onError(scrub(String(e?.message ?? e), present)); }
  };
  return (
    <div className="formgrid">
      <label>Another name for the firm</label>
      <div className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Another name" />
        <button disabled={!name.trim()} onClick={() => run('addOtherName', { name })}>Add the name</button>
        {d.otherNames.map((n) => <button key={n} className="quiet" onClick={() => run('removeOtherName', { name: n })}>Remove "{n}"</button>)}
      </div>
      <label>Why it does not block</label>
      <div className="row">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="10 letters or more" aria-label="Reason" style={{ minWidth: 320 }} />
        <button disabled={reason.trim().length < 10} onClick={() => run('noteDeclaration', { reason })}>Noted, does not block</button>
        {d.noted && <button className="quiet" onClick={() => run('noteDeclaration', { reason: '' })}>Block again</button>}
      </div>
    </div>
  );
}

/** This quarter's hand overs and this year's answers, with a copy for an audit file. */
function LiveLog({ onError }: { onError: (e: string | null) => void }) {
  const [data, setData] = useState<{ handOvers: { at: string; key: string; how: string; out: string[]; in: string[] }[]; answers: { name: string; at: string; nothingNew: boolean }[]; csv: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => { (async () => { try { setData((await invoke('log')) as any); } catch (e: any) { onError(String(e?.message ?? e)); } })(); }, []);
  if (!data?.handOvers) return <div className="muted">Loading...</div>;
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Hand overs this quarter ({data.handOvers.length})</h2>
      {data.handOvers.length === 0 ? <div className="muted">None yet.</div> : (
        <table className="table"><thead><tr><th>Day</th><th>Work item</th><th>How</th><th>Stepped out</th><th>Came in</th></tr></thead>
          <tbody>{data.handOvers.map((e) => <tr key={e.at + e.key}><td>{fmtDate(e.at.slice(0, 10))}</td><td>{e.key}</td><td>{e.how}</td><td>{e.out.join(', ')}</td><td>{e.in.join(', ')}</td></tr>)}</tbody></table>
      )}
      <h2>Yearly answers ({data.answers.length})</h2>
      <table className="table"><thead><tr><th>Person</th><th>Day</th><th>Answer</th></tr></thead><tbody>{data.answers.map((a) => <tr key={a.name + a.at}><td>{a.name}</td><td>{fmtDate(a.at)}</td><td>{a.nothingNew ? 'Nothing new' : 'Declared'}</td></tr>)}</tbody></table>
      <h2>For your audit file</h2>
      <textarea readOnly rows={6} value={data.csv} aria-label="The log as CSV" onFocus={(e) => e.currentTarget.select()} style={{ width: '100%' }} />
      <div className="row">
        <button onClick={async () => { try { await navigator.clipboard.writeText(data.csv); setCopied('Copied.'); } catch { setCopied('Your browser did not let the app copy. Click in the box, which selects it all, then copy it.'); } }}>Copy as CSV</button>
        {copied && <span className="small">{copied}</span>}
      </div>
    </div>
  );
}

type Person = { accountId: string; name: string };

/** People or groups matching what is typed, asked for once the typing stops. */
function useSearch<T>(ask: (query: string) => Promise<T[]>) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<T[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    setFailed(null);
    if (q.trim().length < 2) { setFound([]); return undefined; }
    const wait = setTimeout(() => ask(q.trim()).then(setFound).catch((e: any) => setFailed(String(e?.message ?? e))), 300);
    return () => clearTimeout(wait);
  }, [q]);
  return { q, setQ, found, setFound, failed };
}
const people = async (query: string): Promise<Person[]> => { try { return ((await invoke('findPeople', { query })) as any).people ?? []; } catch (e: any) { throw new Error(String(e?.message ?? e)); } };
const groups = async (query: string): Promise<{ groupId: string; name: string }[]> => ((await invoke('findGroups', { query })) as any).groups ?? [];

function FindPerson({ label, value, onPick }: { label: string; value: Person | null; onPick: (p: Person | null) => void }) {
  const { q, setQ, found, setFound, failed } = useSearch(people);
  const search = (text: string) => { setQ(text); onPick(null); };
  return (
    <span className="row">
      <label>{label}</label>
      <input value={value ? value.name : q} onChange={(e) => search(e.target.value)} aria-label={label} placeholder="Type a name" />
      {!value && found.map((p) => <button key={p.accountId} className="quiet" onClick={() => { onPick(p); setFound([]); }}>{p.name}</button>)}
      {failed && <span className="small" role="alert">{failed}</span>}
    </span>
  );
}

/** A named deputy for a person: the one asked first when that person steps out. */
function Deputies({ data, load, onError }: { data: RegisterData | null; load: () => Promise<void>; onError: (e: string | null) => void }) {
  const [who, setWho] = useState<Person | null>(null);
  const [deputy, setDeputy] = useState<Person | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  if (!data) return null;
  const nameOf = (id: string) => names[id] ?? data.names?.[id] ?? data.rows.find((r) => r.person === id)?.name ?? 'A person with no name to show';
  async function save(person: string, deputies: string[]) {
    onError(null);
    try { await invoke('setDeputy', { person, deputies }); setWho(null); setDeputy(null); await load(); }
    catch (e: any) { onError(String(e?.message ?? e)); }
  }
  const set = Object.entries((data.deputies ?? {}) as Record<string, string[]>).filter(([, list]) => list.length > 0);
  return (
    <div>
      <h2>Deputies</h2>
      {set.length === 0 ? <div className="muted">No deputy is named yet.</div> : (
        <table className="table"><thead><tr><th>Deputy for</th><th>Deputy, asked in this order</th><th /></tr></thead><tbody>{set.flatMap(([person, list]) => list.map((d, i) => (
          <tr key={`${person}|${d}`}><td>{i === 0 ? nameOf(person) : ''}</td><td>{nameOf(d)}</td><td>{i > 0 && <button className="quiet" aria-label={`Ask ${nameOf(d)} earlier`} onClick={() => save(person, [...list.slice(0, i - 1), d, list[i - 1], ...list.slice(i + 1)])}>Up</button>}<button className="quiet" onClick={() => save(person, list.filter((x) => x !== d))}>Remove</button></td></tr>
        )))}</tbody></table>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <FindPerson label="For" value={who} onPick={setWho} />
        <FindPerson label="Deputy" value={deputy} onPick={setDeputy} />
        <button disabled={!who || !deputy || who.accountId === deputy.accountId} onClick={() => { setNames({ ...names, [who!.accountId]: who!.name, [deputy!.accountId]: deputy!.name }); const had = (((data.deputies ?? {}) as Record<string, string[]>)[who!.accountId] ?? []).filter((d) => d !== deputy!.accountId); save(who!.accountId, [...had, deputy!.accountId]); }}>Save the deputy</button>
      </div>
    </div>
  );
}

function LiveLookBack({ onError, present, noVendorField }: { onError: (e: string | null) => void; present: boolean; noVendorField?: boolean }) {
  const [d, setD] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try { setD(await invoke('lookBack')); } catch (e: any) { onError(scrub(String(e?.message ?? e), present)); } finally { setBusy(false); }
  }
  return (
    <div>
      <div className="small muted" style={{ marginBottom: 6 }}>Reads the finished approvals of this quarter and counts the ones decided by a person with a declared interest. It changes nothing. It reads at most 500 requests a day.</div>
      {noVendorField && <div className="banner tint">No field holds the vendor yet, so only requests whose vendor was typed in the panel can be checked. Pick a field under "Settings and privacy" to cover the rest.</div>}
      <button className="primary" onClick={run} disabled={busy}>{busy ? 'Reading...' : d ? 'Read again' : 'Run the look back'}</button>
      {d && (
        <div style={{ marginTop: 10 }}>
          <div className="big" data-testid="lookback">{d.line}</div>
          <div className="small muted">Read {d.read} requests{d.capped ? ' (not all: the time ran out)' : ''}.{d.noVendor ? ` ${d.noVendor} with approvals name no vendor, so they could not be checked.` : ''}</div>
          {d.noServiceProjects && <div className="banner tint">This site has no service project. The look back reads service desk approvals, so there is nothing for it to read yet.</div>}
          {d.flagged.length === 0 ? <div className="muted" style={{ marginTop: 6 }}>No approval this quarter was made by a person with a declared interest.</div> : (
            <table className="table" style={{ marginTop: 8 }}>
              <thead><tr><th>Request</th><th>Decided by</th><th>Firm</th><th>Day</th><th>Declaration</th></tr></thead>
              <tbody>{d.flagged.map((f: any) => <tr key={f.requestKey + f.person}><td>{f.requestKey}</td><td>{f.name}</td><td>{f.counterparty}</td><td>{fmtDate(f.day)}</td><td>{f.declaration}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function LiveRound({ onError }: { onError: (e: string | null) => void }) {
  const [data, setData] = useState<RegisterData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const person = useSearch(people);
  const group = useSearch(groups);
  const load = async () => { try { setData((await invoke('register')) as RegisterData); } catch (e: any) { onError(String(e?.message ?? e)); } };
  useEffect(() => { load(); }, []);
  if (!data) return <div className="muted">Loading...</div>;
  const change = async (fn: string, payload: object, said: (o: any) => string) => {
    onError(null);
    try { setMsg(said(await invoke(fn, payload))); person.setQ(''); group.setQ(''); await load(); } catch (e: any) { onError(String(e?.message ?? e)); }
  };
  const listed = data.round.filter((r) => data.roster?.includes(r.person));
  return (
    <div>
      <RoundView answered={data.round.filter((r) => r.answer).map((r) => r.name)} notAnswered={data.round.filter((r) => !r.answer).map((r) => r.name)} />
      <h2>Who is asked</h2>
      <div className="small muted">Everyone who declared or answered, the keepers and the deputies. Add the others, so a person who never opened the app shows as not answered.</div>
      <div className="row" style={{ marginTop: 8 }}>
        <label>Add a person to the round</label>
        <input value={person.q} onChange={(e) => person.setQ(e.target.value)} placeholder="Type a name" aria-label="Add a person to the round" />
        {person.found.slice(0, 5).map((p) => <button key={p.accountId} className="quiet" onClick={() => change('addToRound', { accountId: p.accountId }, () => `${p.name} is asked now.`)}>{p.name}</button>)}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <label>Add a group</label>
        <input value={group.q} onChange={(e) => group.setQ(e.target.value)} placeholder="Type a group name" aria-label="Add a group" />
        {group.found.slice(0, 5).map((g) => <button key={g.groupId} className="quiet" onClick={() => change('addToRound', { groupId: g.groupId }, (o) => `${o.added} people from ${g.name} are asked now.${o.more ? ' The group is larger: only the first 1000 members were added.' : ''}`)}>{g.name}</button>)}
      </div>
      {(person.failed || group.failed) && <div className="banner error" role="alert">{person.failed || group.failed}</div>}
      {msg && <div className="banner info">{msg}</div>}
      {listed.length > 0 && (
        <table className="table" style={{ marginTop: 8 }}><thead><tr><th>Added by you</th><th>Answered</th><th /></tr></thead>
          <tbody>{listed.map((r) => <tr key={r.person}><td>{r.name}</td><td>{r.answer ? fmtDate(r.answer.at) : 'not yet'}</td><td><button className="quiet" onClick={() => change('removeFromRound', { accountId: r.person }, () => `${r.name} was taken off your list.`)}>Remove</button></td></tr>)}</tbody></table>
      )}
    </div>
  );
}

/** What the keeper has done and what is left, read from what is saved. */
function Setup({ init, register, onError, goRound }: { init: Init; register: RegisterData | null; onError: (e: string | null) => void; goRound: () => void }) {
  const [projects, setProjects] = useState<{ key: string; name: string }[]>([]);
  const [project, setProject] = useState('');
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ enforced: boolean | null; message: string } | null>(null);
  useEffect(() => { if (init.isAdmin && project) invoke('ruleStatus', { projectKey: project }).then((o) => setStatus(o as { enforced: boolean | null; message: string })).catch(() => setStatus(null)); }, [project, said]);
  useEffect(() => { if (init.isAdmin) (async () => { try { const o: any = await invoke('ruleProjects'); const list = o?.projects ?? []; setProjects(list); setProject(list[0]?.key ?? ''); } catch { /* the rule can still be added by hand */ } })(); }, [init.isAdmin]);
  async function rule(on: boolean) {
    setBusy(true);
    setSaid(null);
    onError(null);
    try { setSaid((await invoke('workflowRule', { projectKey: project, on })) as { ok: boolean; message: string }); } catch (e: any) { onError(String(e?.message ?? e)); } finally { setBusy(false); }
  }
  if (!register) return null;
  const asked = (register.roster ?? []).length > 0;
  const deputy = Object.values((register.deputies ?? {}) as Record<string, string[]>).some((d) => d.length > 0);
  const vendor = !!init.settings?.counterpartyFieldId;
  const pill = (done: boolean) => <span className={`pill ${done ? 'ok' : 'idle'}`}>{done ? 'done' : 'to do'}</span>;
  return (
    <>
      <h2 style={{ marginTop: 0 }}>Set up in 3 steps</h2>
      <ol className="setup">
        <li>
          {pill(asked && deputy)} <b>Ask your people, and name a deputy.</b>
          <div className="small muted">The yearly round shows who has not answered. A deputy decides when someone steps out.</div>
          {!asked && <button onClick={goRound}>Open the yearly round</button>}
        </li>
        <li>
          {pill(vendor)} <b>Say where the vendor is.</b>
          <div className="small muted">Pick the field under Rules below. Without one, the vendor is typed on each work item.</div>
        </li>
        <li>
          <span className="pill idle">your choice</span> <b>Block the change.</b>
          <div className="small muted">A person who stepped out then cannot move the work item into Done.</div>
          {init.isAdmin && projects.length > 0 ? (
            <div className="row" style={{ marginTop: 6 }}>
              <select value={project} onChange={(e) => { setProject(e.target.value); setSaid(null); }} aria-label="Project for the rule">
                {projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
              </select>
              <button disabled={busy || !project} onClick={() => rule(true)}>Add the rule</button>
              <button className="quiet" disabled={busy || !project} onClick={() => rule(false)}>Take it off</button>
            </div>
          ) : <div className="small muted">A site admin can add it here, or in the workflow editor: the validators "Who stepped out cannot move this (Step Out)" and "Approver with a declared interest cannot move this (Step Out)".</div>}
          {status && status.enforced !== null && <div className={`banner ${status.enforced ? 'info' : 'error'}`} role="status">{status.enforced ? 'Enforced' : 'Not enforced'}: {status.message.replace(/^(Enforced|Not enforced): /, '')}</div>}
          {said && <div className={`banner ${said.ok ? 'info' : 'error'}`} role="status">{said.message}</div>}
        </li>
      </ol>
    </>
  );
}

function Settings({ init, setInit, onError, present, goRound }: { init: Init; setInit: (i: Init) => void; onError: (e: string | null) => void; present: boolean; goRound: () => void }) {
  const c = copy(present);
  const [s, setS] = useState(init.settings);
  const [msg, setMsg] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [fields, setFields] = useState<{ text: { id: string; name: string }[]; people: { id: string; name: string }[] }>({ text: [], people: [] });
  const keeperSearch = useSearch(people);
  const [register, setRegister] = useState<RegisterData | null>(null);
  useEffect(() => { if (init.isKeeper) (async () => { try { const f: any = await invoke('fields'); if (f?.text) setFields(f); } catch { /* the panel's own boxes still work */ } })(); }, [init.isKeeper]);
  const loadRegister = async () => {
    try { setRegister((await invoke('register')) as RegisterData); } catch (e: any) { onError(String(e?.message ?? e)); }
  };
  useEffect(() => { if (init.isKeeper) loadRegister(); }, [init.isKeeper]);
  const keepers = (register?.keepers ?? []).map((id) => ({ id, name: register?.names?.[id] ?? id }));
  async function addKeeper(person: { accountId: string; name: string }) {
    onError(null);
    try { await invoke('claimKeeper', { accountId: person.accountId }); setMsg(`${person.name} is a keeper now.`); keeperSearch.setQ(''); await loadRegister(); } catch (e: any) { onError(String(e?.message ?? e)); }
  }
  async function dropKeeper(id: string) {
    onError(null);
    try { await invoke('removeKeeper', { accountId: id }); setInit((await invoke('init')) as Init); await loadRegister(); } catch (e: any) { onError(String(e?.message ?? e)); }
  }
  async function claim() {
    onError(null);
    try { await invoke('claimKeeper', {}); setInit({ ...init, isKeeper: true, keeperSet: true }); setMsg('You are the keeper.'); } catch (e: any) { onError(String(e?.message ?? e)); }
  }
  async function save() {
    onError(null);
    try { const o: any = await invoke('saveSettings', { settings: s }); setS(o.settings); setInit({ ...init, settings: o.settings }); setMsg('Saved.'); } catch (e: any) { onError(String(e?.message ?? e)); }
  }
  return (
    <div>
      {init.isKeeper && <Setup init={init} register={register} onError={onError} goRound={goRound} />}
      <h2 style={{ marginTop: 0 }}>The keeper</h2>
      {keeperSearch.failed && <div className="banner error" role="alert">{scrub(keeperSearch.failed, present)}</div>}
      {init.isKeeper ? (
          <div>
            <div>You are a keeper. You see the whole register, the yearly round and the look back.</div>
            {keepers.map((k) => (
              <div className="row" key={k.id} style={{ marginTop: 4 }}><span>{k.name}</span>{keepers.length > 1 && <button className="quiet" aria-label={`Remove this keeper: ${k.name}`} title="Remove this keeper" onClick={() => dropKeeper(k.id)}>Remove</button>}</div>
            ))}
            <div className="row" style={{ marginTop: 6 }}>
              <label>Make a keeper</label>
              <input value={keeperSearch.q} onChange={(e) => keeperSearch.setQ(e.target.value)} placeholder="Type a name" aria-label="Make a keeper" />
              {keeperSearch.found.slice(0, 5).map((p) => <button key={p.accountId} className="quiet" onClick={() => addKeeper(p)}>{p.name}</button>)}
            </div>
          </div>
        )
        : init.keeperSet ? <div className="muted">A keeper is set. Only a keeper can add another.</div>
        : init.isAdmin ? <div className="row"><span>No keeper is set.</span><button className="primary" onClick={claim}>Make me the keeper</button></div>
        : <div className="muted">{c.noKeeper}</div>}
      {init.isKeeper && (
        <>
          <h2>Rules</h2>
          <div className="formgrid">
            <label>Ownership counts from</label>
            <div className="row"><input type="number" value={s.rules.ownershipThresholdPercent} onChange={(e) => setS({ ...s, rules: { ...s.rules, ownershipThresholdPercent: Number(e.target.value) } })} style={{ width: 80 }} aria-label="Ownership share" /><span>percent</span></div>
            <label>A former employer counts for</label>
            <div className="row"><input type="number" value={s.rules.formerEmployerYears} onChange={(e) => setS({ ...s, rules: { ...s.rules, formerEmployerYears: Number(e.target.value) } })} style={{ width: 80 }} aria-label="Former employer years" /><span>years</span></div>
            <label>Approvals needed by default</label>
            <div><input type="number" min={1} value={s.defaultNeeded} onChange={(e) => setS({ ...s, defaultNeeded: Number(e.target.value) })} style={{ width: 80 }} aria-label="Approvals needed by default" /></div>
            <label>Last resort</label>
            <label><input type="checkbox" checked={s.rules.keeperIsDeputy} onChange={(e) => setS({ ...s, rules: { ...s.rules, keeperIsDeputy: e.target.checked } })} /> The keeper may decide when nobody else is left</label>
            <label>Block before the click</label>
            <label><input type="checkbox" checked={!!s.autoExclude} onChange={(e) => setS({ ...s, autoExclude: e.target.checked })} /> When a conflicted approver is named, hand over by itself, usually within two minutes: take them off the approvers, put in who can decide, and keep them from the status change. Anyone who can see the work item can then tell that somebody was kept out.</label>
            <label>If the check cannot read</label>
            <label><input type="checkbox" checked={!!s.failClosed} onChange={(e) => setS({ ...s, failClosed: e.target.checked })} /> When the check cannot read, hold the change and say so. Off, the change goes through and you see a red line on the work item.</label>
            <label>Field that holds the vendor</label>
            <select value={s.counterpartyFieldId ?? ''} onChange={(e) => setS({ ...s, counterpartyFieldId: e.target.value || undefined })} aria-label="Vendor field">
              <option value="">None: type it in the panel</option>
              {fields.text.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <label>Field that holds the approvers</label>
            <select value={s.approversFieldId ?? ''} onChange={(e) => setS({ ...s, approversFieldId: e.target.value || undefined })} aria-label="Approvers field">
              <option value="">The field named "Approvers"</option>
              {fields.people.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <label>Field for who stepped out</label>
            <div className="row">
              <select value={s.excludedFieldId ?? ''} onChange={(e) => setS({ ...s, excludedFieldId: e.target.value || undefined })} aria-label="Excluded field">
                <option value="">None</option>
                {fields.people.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <span className="small muted">Optional, for your own filters and automation rules.</span>
            </div>
          </div>
          <div className="row" style={{ marginTop: 10 }}><button className="primary" onClick={save}>Save</button></div>
        </>
      )}
      {init.isKeeper && <Deputies data={register} load={loadRegister} onError={onError} />}
      <h2>Privacy</h2>
      <div className="card">
        <p style={{ marginTop: 0 }}><b>Declarations are personal data.</b> They are stored under each person's own account. The person and the keeper can read them. Everyone else sees only that an approver stepped out.</p>
        <p>{c.privacy}</p>
        {init.isKeeper && <PresentationSwitch init={init} setInit={setInit} onError={onError} present={present} />}
        {sure ? <button className="primary" onClick={async () => { onError(null); try { const o: any = await invoke('deleteMyDeclarations'); setMsg(o.message); setSure(false); } catch (e: any) { onError(String(e?.message ?? e)); } }}>Yes, erase my declarations</button> : <button onClick={() => setSure(true)}>Erase my declarations</button>}
      </div>
      {msg && <div className="banner info">{msg}</div>}
    </div>
  );
}
void matchDeclaration;
