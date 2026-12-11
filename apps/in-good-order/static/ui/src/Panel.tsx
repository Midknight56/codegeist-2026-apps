import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke, router, rovo } from '@forge/bridge';
import type { State } from './types';
import { Mark } from './Mark';
import { FileDetail } from './FileDetail';
import { drawFirstPage } from './PdfPages';
import { pictureKey, previewsToDraw } from './pages';
import { bannerOf, copy, FAIR_USE_FULL, plainError, shownInfo } from './copy';
import { buildMessage, checkReword } from '@cg/engine-in-good-order/src/message';

/** What the box says when there is no small picture: the kind, from the file's own ending. */
export const kindLabel = (name: string) => {
  const end = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return /^(jpe?g|png)$/.test(end) ? 'PHOTO' : end && end.length <= 4 ? end.toUpperCase() : 'FILE';
};

/**
 * A message the person changed is read by the same code that holds the assistant's rewording to the results. It only says what it
 * finds: the person decides what to send.
 */
export function MessageWarning({ text, report }: { text: string; report: NonNullable<State['report']> }) {
  if (!text.trim() || text === buildMessage(report)) return null;
  const found = checkReword(text, report);
  if (found.ok) return null;
  return (
    <div className="banner tint">
      <b>The checks would not say this:</b>
      <ul style={{ margin: '4px 0', paddingLeft: 18 }}>{found.reasons.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>
      <span className="small">You can still send it.</span>
    </div>
  );
}

export function Panel() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(new URLSearchParams(location.search).get('open'));
  const [msg, setMsg] = useState('');
  const [ruleMsg, setRuleMsg] = useState<string | null>(null);
  const [ruleDismissed, setRuleDismissed] = useState(false);
  const [sent, setSent] = useState(false);
  const [overriding, setOverriding] = useState(false);
  const [reason, setReason] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removed, setRemoved] = useState<string | null>(null);
  /** Why the sample could not be removed, shown beside the button. */
  const [removeError, setRemoveError] = useState<string | null>(null);
  const auto = useRef(false);
  const [chat, setChat] = useState(false);
  useEffect(() => { Promise.resolve(rovo?.isEnabled?.()).then((on) => setChat(!!on)).catch(() => setChat(false)); }, []);
  /** Small pictures of the files, as Jira makes them. A file with none shows its kind. */
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const names = pictureKey(state);
  const saved = !!state?.saved;
  const [asked, setAsked] = useState('');
  useEffect(() => { if (names) invoke('thumbnails').then((o: any) => setThumbs(o?.thumbs ?? {})).catch(() => setThumbs({})).finally(() => setAsked(names)); }, [names]);
  /** Jira makes no small picture of a PDF, so its first page is drawn here, one file after another. */
  const checked = !!state?.report;
  useEffect(() => {
    if (!names || asked !== names || !checked) return;
    let gone = false;
    (async () => {
      for (const name of previewsToDraw(state!.attachments, thumbs, state!.report!.files)) {
        const drawn = await drawFirstPage(name);
        if (gone) return;
        if (drawn) setThumbs((t) => ({ ...t, [name]: drawn }));
      }
    })();
    return () => { gone = true; };
  }, [asked, names, checked]);
  /** "2 pages", for a file with no small picture. */
  const pagesOf = (name: string) => { const n = state?.report?.files.find((f) => f.name === name)?.pages; return n ? `, ${n} ${n === 1 ? 'page' : 'pages'}` : ''; };
  const thumb = (name: string) => (
    <span className={`thumb${thumbs[name] && /\.pdf$/i.test(name) ? ' page' : ''}`}>{thumbs[name] ? <img src={thumbs[name]} alt="" onError={() => setThumbs((t) => ({ ...t, [name]: '' }))} /> : `${kindLabel(name)}${pagesOf(name)}`}</span>
  );

  const apply = useCallback((s: State) => {
    setState(s);
    setMsg((old) => (old && sent ? old : s.reworded?.text ?? s.message ?? ''));
  }, [sent]);

  const call = useCallback(async (name: string, fn: string, payload: object = {}) => {
    setBusy(name);
    setError(null);
    try {
      const out: any = await invoke(fn, payload);
      return out;
    } catch (e: any) {
      setError(plainError(e));
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  /** Reads the saved results again. What the person typed stays, unless a new rewording arrived. */
  const refresh = useCallback(async () => {
    try {
      const s = (await invoke('getState')) as State;
      setState((old) => {
        if (s.reworded?.text !== old?.reworded?.text || s.message !== old?.message) setMsg(s.reworded?.text ?? s.message ?? '');
        return s;
      });
    } catch (e: any) { setError(plainError(e)); }
  }, []);
  // The assistant saves from its own window, so the panel looks again when you come back to it.
  useEffect(() => {
    if (saved) return;
    const back = () => { void refresh(); };
    window.addEventListener('focus', back);
    return () => window.removeEventListener('focus', back);
  }, [refresh, saved]);

  useEffect(() => {
    (async () => {
      const s = (await call('load', 'getState')) as State | null;
      if (!s) return;
      apply(s);
      if (!auto.current && s.stale && s.attachments.length > 0 && s.fairUse.ok) {
        auto.current = true;
        const t = (await call('test', 'testNow')) as State | null;
        if (t) apply(t);
      }
    })();
  }, []);

  if (removed) return <div className="banner info">{removed}</div>;
  if (!state) return <div className="muted">{error ? <div className={bannerOf(error)}>{error}</div> : 'Reading the request...'}</div>;

  const r = state.report;
  // One main button at a time, and it changes with the state: check, then send the message, then mark complete.
  const lockOk = !state.lock || state.lock.ok;
  const mainNext: 'check' | 'send' | 'done' | 'none' = !r || state.stale ? 'check' : state.message && !sent && !state.sentAt ? 'send' : lockOk && !state.completed ? 'done' : 'none';
  const c = copy(state.presentation);
  const needed = state.slots.filter((s) => s.required).length;
  const detailFile = open && r ? r.files.find((f) => f.name === open) : null;

  async function testNow() {
    const t = (await call('test', 'testNow')) as State | null;
    if (t) apply(t);
  }

  return (
    <div>
      <div className="head">
        <div className="row spread">
          <h1>Documents</h1>
          <div className="row">
            <button className={mainNext === 'check' ? 'primary' : ''} onClick={testNow} disabled={!!busy}>{busy === 'test' ? 'Checking...' : 'Check now'}</button>
          </div>
        </div>
        {state.slots.length === 0 ? (
          <div className="number">No document list is set for this request type.</div>
        ) : r ? (
          <div className="number" data-testid="summary">{state.summaryLine}</div>
        ) : state.attachments.length === 0 ? (
          <div className="number">No files yet. {needed} documents are needed.</div>
        ) : (
          <div className="number muted">Not checked yet.</div>
        )}
        {state.testedAt && <div className="small muted">Checked {new Date(state.testedAt).toLocaleString()}. {r && r.notTested > 0 ? `${r.notTested} files were not checked (20 files a run).` : ''}</div>}
      </div>

      {state.isSample && c.sampleBanner && (
        <div className="banner tint">
          <div className="row spread">
            <span><b>{c.sampleBanner}</b> {c.sampleBannerRest}</span>
            <span className="row">
              <button className="quiet" onClick={async () => { const t = (await call('clean', 'addCleanCopies')) as State | null; if (t) apply(t); }} disabled={!!busy}>{c.addCleanCopies}</button>
              {!confirmRemove ? (
                <button className="quiet" onClick={() => setConfirmRemove(true)} disabled={!!busy}>{c.removeSample}</button>
              ) : (
                <button className="primary" disabled={!!busy} onClick={async () => { setRemoveError(null); try { const o: any = await invoke('removeSample'); setRemoved(o.message); } catch (e: any) { setRemoveError(plainError(e)); } }}>{c.removeSampleYes}</button>
              )}
            </span>
          </div>
          {removeError && (
            <div className="row" role="alert" style={{ marginTop: 6 }}>
              <b style={{ color: 'var(--bad)' }}>{removeError}</b>
              <button className="quiet" onClick={async () => { try { const o: any = await invoke('forgetSample'); setRemoved(o.message); } catch (e: any) { setRemoveError(plainError(e)); } }}>Let it go</button>
            </div>
          )}
        </div>
      )}
      {state.ruleOn && !state.completed && <div className="small muted">The workflow holds this too: Resolved is refused until the documents are complete.</div>}
      {!state.fairUse.ok && <div className="banner info">{FAIR_USE_FULL}</div>}
      {error && <div className={bannerOf(error)} role="alert">{error}</div>}
      {busy === 'test' && <div className="banner info" role="status">Reading {state.attachments.length} {state.attachments.length === 1 ? 'file' : 'files'}. This takes some seconds.</div>}
      {state.stale && r && !busy && <div className="banner info">The files, the document list or a limit changed since the last check. Press Check now.</div>}

      {detailFile ? (
        <FileDetail
          presentation={!!state.presentation}
          onOpen={() => { const a = state.attachments.find((x) => x.fileName === detailFile.name); if (a) router.open(`/rest/api/3/attachment/content/${a.id}`); }}
          file={detailFile}
          slots={state.slots}
          currentSlotId={r!.slots.find((s) => s.file === detailFile.name)?.slotId ?? null}
          onBack={() => setOpen(null)}
          onMove={async (slotId) => { const t = (await call('move', 'moveFile', { fileName: detailFile.name, slotId })) as State | null; if (t) apply(t); }}
        />
      ) : (
        <>
          <div className="slots" data-testid="slots">
            {state.slots.map((slot, i) => {
              const sr = r?.slots.find((x) => x.slotId === slot.id);
              const status = sr?.status ?? 'empty';
              const kind = status === 'pass' ? 'ok' : status === 'fail' ? 'bad' : 'idle';
              const reasonText =
                status === 'pass' ? 'Passes' : status === 'fail' ? sr!.reasons.join('. ') : status === 'cannot' ? sr!.reasons[0] ?? 'Could not be checked here' : 'Not received yet';
              // A document with no file has nothing to open, so it is not a button.
              const Box = sr?.file ? 'button' : 'div';
              return (
                <Box key={slot.id} className={`slot ${status}`} data-n={i + 1} onClick={sr?.file ? () => setOpen(sr.file!) : undefined} aria-label={`${slot.name}: ${reasonText}`}>
                  {r && <Mark kind={kind} i={i} />}
                  <div className="name">{slot.name}{slot.required ? '' : ' (optional)'}</div>
                  {sr?.file && <div className="file">{sr.file}</div>}
                  {sr?.file && thumb(sr.file)}
                  <div className="reason">{reasonText}</div>
                </Box>
              );
            })}
          </div>

          {r && r.unsorted.length > 0 && (
            <div>
              <h2>Files with no slot</h2>
              <table className="table"><tbody>
                {r.unsorted.map((name) => (
                  <tr key={name}>
                    <td><span className="row">{thumb(name)}<span>{name}</span></span></td>
                    <td className="muted">{r.files.find((f) => f.name === name)?.failures.map((f) => f.reason).join('. ') || 'Checked, no slot found'}</td>
                    <td><button className="quiet" onClick={() => setOpen(name)}>Detail</button></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          )}

          {r && r.files.some((f) => !r.unsorted.includes(f.name) && !r.slots.some((s) => s.file === f.name)) && (
            <div>
              <h2>Earlier versions</h2>
              <table className="table"><tbody>
                {r.files.filter((f) => !r.unsorted.includes(f.name) && !r.slots.some((s) => s.file === f.name)).map((f) => (
                  <tr key={f.name}><td>{f.name}</td><td className="muted">Replaced by a newer file</td><td><button className="quiet" onClick={() => setOpen(f.name)}>Detail</button></td></tr>
                ))}
              </tbody></table>
            </div>
          )}

          {r && !(state.lock && state.lock.ok) && r.files.some((f) => f.infos.length > 0) && (
            <div>
              <h2>For you to know</h2>
              <table className="table"><tbody>
                {r.files.filter((f) => f.infos.length > 0).map((f) => <tr key={f.name}><td>{f.name}</td><td>{[...new Set(f.infos)].map((info) => `${shownInfo(info, !!state.presentation)}.${info.startsWith('Saved again') ? ' This is a sign, not proof.' : ''}`).join(' ')}</td></tr>)}
              </tbody></table>
            </div>
          )}

          <div>
      {state.canAddRule && !state.ruleOn && !state.completed && !ruleDismissed && (
              <details className="adminrule" data-testid="add-rule" open>
                <summary>Admin: make the workflow wait for the documents</summary>
                <div className="row" style={{ marginTop: 6 }}>
                  <span>The workflow can refuse Resolved until the documents are complete. Only you, as site admin, see this.</span>
                  <button onClick={async () => { try { const o: any = await invoke('addWorkflowRule', { issueKey: state.issueKey }); setRuleMsg(o.message); if (o.on) refresh(); } catch (e: any) { setError(plainError(e)); } }}>Add the workflow rule</button>
                  <button className="quiet" onClick={() => setRuleDismissed(true)}>Not now</button>
                </div>
              </details>
            )}
            {ruleMsg && !ruleDismissed && <div className="banner info" role="status">{ruleMsg} <button className="quiet" onClick={() => setRuleDismissed(true)}>Dismiss</button></div>}
          </div>

          <h2>Message to the customer</h2>
          {r && state.message ? (
            <div>
              {state.reworded && <div className="small muted" style={{ marginBottom: 4 }}>{c.rewordedNote} <button className="quiet" onClick={async () => { const t = (await call('template', 'useTemplateMessage')) as State | null; if (t) { setSent(false); setMsg(t.message ?? ''); apply(t); } }}>Use the template text</button></div>}
              <textarea value={msg} onChange={(e) => { setMsg(e.target.value); setSent(false); }} aria-label="Message to the customer" />
              <MessageWarning text={msg} report={r} />
              <div className="row" style={{ marginTop: 8 }}>
                <button className={mainNext === 'send' ? 'primary' : ''} disabled={!!busy || sent} onClick={async () => { const o = await call('send', 'sendMessage', { text: msg }); if (o) setSent(true); }}>{sent ? 'Sent as a comment' : state.sentAt ? 'Send again' : 'Send as a comment'}</button>
                {chat && <button className="quiet" onClick={async () => { try { await rovo.open({ type: 'forge', agentKey: 'iggo-agent', agentName: 'In Good Order', prompt: `Reword the customer message for ${state.issueKey} in a warm tone.` }); } catch (e: any) { setError(plainError(e)); } }}>{c.askReword}</button>}
                {chat && <button className="quiet" onClick={refresh} disabled={!!busy}>Refresh</button>}
                {state.sentAt && !sent && <span className="small">Sent {new Date(state.sentAt).toLocaleString()}.</span>}
                <span className="small muted">{c.messageNote} {c.rewordTitle}</span>
              </div>
            </div>
          ) : (
            <div className="muted">{r ? 'Nothing to send again.' : 'Check the files first.'}</div>
          )}

          <h2>Next step</h2>
          {r && state.handTo && (
            <div className="small" data-testid="handto" style={{ margin: '4px 0 8px' }}>
              Hand to: <b>{state.handTo.label}</b>{state.handTo.from === 'fallback' ? ', the project lead' : ''}{state.lock && state.lock.ok ? '' : ' (when every required document passes)'}
              <span className="muted"> This person gets the request when Documents complete is pressed.</span>
            </div>
          )}
          {state.couldNotRead && !state.handTo && <div className="small muted" data-testid="cnr">{state.couldNotRead}</div>}
          <div className="row">
            <button className={`${mainNext === 'done' ? 'primary' : ''} ${state.lock && !state.lock.ok ? 'off' : ''}`} disabled={!r || !!busy || (!!state.lock && !state.lock.ok) || !!state.completed}
              onClick={async () => { const t = (await call('done', 'markComplete')) as State | null; if (t) apply(t); }}>
              Documents complete
            </button>
            {state.lock && !state.lock.ok && (
              <button className="quiet" onClick={() => setOverriding((v) => !v)}>Override with a reason</button>
            )}
          </div>
          {state.lock && !state.lock.ok && <div className="lockline" data-testid="lock" style={{ color: 'var(--bad)', fontWeight: 700 }}>Refused: {state.lock.reason}</div>}
          {state.completed && <div className="lockline">Done {new Date(state.completed.at).toLocaleString()}{state.completed.overridden ? ' with an override.' : '.'}</div>}
          {overriding && state.lock && !state.lock.ok && (
            <div className="panel">
              <div className="small muted">An override needs a written reason. It is written on the request.</div>
              <textarea style={{ minHeight: 70 }} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for the override" />
              <button className="primary" disabled={reason.trim().length < 10 || !!busy} onClick={async () => { const t = (await call('done', 'markComplete', { overrideReason: reason })) as State | null; if (t) { apply(t); setOverriding(false); } }}>Complete with this reason</button>
            </div>
          )}
          <div className="small muted" style={{ marginTop: 18 }}>
            No file and no file content is stored. Only the results and a short code for each file are, so a file the same customer sends again can be named.
          </div>
        </>
      )}
    </div>
  );
}
