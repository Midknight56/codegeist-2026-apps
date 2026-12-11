import { scrub } from './copy';
import React, { useEffect, useState } from 'react';
import { invoke, rovo } from '@forge/bridge';
import type { PanelView } from './types';
import { Door } from './Door';

export function Panel() {
  const [v, setV] = useState<PanelView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vendor, setVendor] = useState('');
  const [needed, setNeeded] = useState(1);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [receipt, setReceipt] = useState<string[] | null>(null);
  const [enforce, setEnforce] = useState<{ enforced: boolean | null; message: string } | null>(null);
  const [who, setWho] = useState('');
  const [found, setFound] = useState<{ accountId: string; name: string }[]>([]);
  // People are asked for once the typing stops.
  useEffect(() => {
    if (who.trim().length < 2) { setFound([]); return undefined; }
    const wait = setTimeout(async () => {
      try { setFound(((await invoke('findPeople', { query: who.trim() })) as any).people ?? []); } catch (e: any) { setError(String(e?.message ?? e)); }
    }, 300);
    return () => clearTimeout(wait);
  }, [who]);

  async function run(fn: string, payload: object = {}) {
    setBusy(true);
    setError(null);
    try {
      const out = (await invoke(fn, payload)) as PanelView;
      setV(out);
      setVendor(out.counterparty);
      setNeeded(out.needed);
      return out;
    } catch (e: any) {
      setError(String(e?.message ?? e));
      return null;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { run('panel'); }, []);
  // The keeper is told, in red, when Jira would not stop a conflicted approver who never presses Hand over.
  useEffect(() => { if (v?.viewerIsKeeper && enforce === null) invoke('ruleStatus', {}).then((o) => setEnforce(o as { enforced: boolean | null; message: string })).catch(() => setEnforce({ enforced: null, message: '' })); }, [v?.viewerIsKeeper]);
  const [chat, setChat] = useState(false);
  useEffect(() => { Promise.resolve(rovo?.isEnabled?.()).then((on) => setChat(!!on)).catch(() => setChat(false)); }, []);
  async function askAssistant() {
    try {
      await rovo.open({ type: 'forge', agentKey: 'step-out-agent', agentName: 'Step Out', prompt: `Who can approve ${v?.key}?` });
    } catch (e: any) { setError(String(e?.message ?? e)); }
  }

  if (!v) return <div className="muted">{error ? <div className="banner error" role="alert">{scrub(error, true)}</div> : 'Reading the approvers...'}</div>;
  const needsSetup = !v.counterparty || (v.approvers.length === 0 && !v.approversHidden);
  // The keeper changes anything. Anyone else may name the vendor while there is none, and add themselves.
  const canName = v.viewerIsKeeper || !v.counterparty;
  const ids = v.approverIds ?? [];

  // everyone the press takes off: the keeper is told every name, a person is told about themselves
  const off = v.comesOff?.length ? v.comesOff : [v.leaving || 'You'];
  const andList = (names: string[]) => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  return (
    <div>
      {error && <div className="banner error" role="alert">{scrub(error, !!v.presentation)}</div>}
      {v.warning && <div className="banner error" role="alert">{scrub(v.warning, !!v.presentation)}</div>}
      {v.roundDue && <div className="banner tint">The {v.roundDue} yearly round: you have not answered. Open Step Out and, under "My declarations", add what is new or press "Nothing new to declare".</div>}
      {needsSetup || editing ? (
        <div>
          <div className="small muted" style={{ marginBottom: 6 }}>Step Out checks each approver of this work item against the register of declared interests. It needs the vendor, and the people who must approve.</div>
          {canName && v.counterpartySource === 'field' && <div className="small muted" style={{ marginBottom: 8 }}>Vendor: {v.counterparty}. It comes from a field on this work item; change it there.</div>}
          {canName && v.counterpartySource !== 'field' && (
          <div className="row" style={{ marginBottom: 8 }}>
            <label>Vendor or counterparty</label>
            <input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Acme Ltd" aria-label="Vendor" />
            {v.viewerIsKeeper && <><label>Approvals needed</label>
            <input type="number" min={1} max={20} value={needed} onChange={(e) => setNeeded(Number(e.target.value))} style={{ width: 70 }} aria-label="Approvals needed" /></>}
            <button className="primary" disabled={busy || !vendor.trim()} onClick={async () => { const o = await run('setIssueData', v.viewerIsKeeper ? { counterparty: vendor, needed } : { counterparty: vendor }); if (o) setEditing(false); }}>Save</button>
          </div>
          )}
          {!canName && <div className="small muted" style={{ marginBottom: 8 }}>Vendor: {v.counterparty}. Only the keeper can change it.</div>}
          {v.viewerIsKeeper && (
          <div style={{ marginBottom: 8 }}>
            {ids.map((id, i) => (
              <div className="row" key={id}><span>{v.approvers[i]}</span><button className="quiet" disabled={busy} onClick={() => run('setIssueData', { approvers: ids.filter((x) => x !== id) })}>Take off</button></div>
            ))}
            <div className="row">
              <label>Add an approver</label>
              <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Type a name" aria-label="Add an approver" />
              {found.slice(0, 5).map((p) => <button key={p.accountId} className="quiet" disabled={busy} onClick={() => { setWho(''); setFound([]); run('setIssueData', { approvers: [...ids, p.accountId] }); }}>{p.name}</button>)}
            </div>
          </div>
          )}
          <div className="row">
            <button disabled={busy} onClick={() => run('setIssueData', { addMe: true })}>Add me as an approver</button>
            <span className="small muted">Approvers now: {v.approvers.length ? v.approvers.join(', ') : 'none'}.</span>
          </div>
          {editing && <div style={{ marginTop: 8 }}><button className="quiet" onClick={() => setEditing(false)}>Close</button></div>}
        </div>
      ) : (
        <div>
          <div className={`stage ${v.valid ? '' : 'short'}`} data-testid="stage">
            <Door out={v.leaving} also={v.leavingAlso} inn={v.incoming} valid={v.valid} />
            <div>
              <div className={`line ${v.valid ? '' : 'bad'}`} data-testid="line">{v.line || 'No hand over has been made on this work item.'}</div>
              {v.why && <div className="why">{v.why}</div>}
              {v.viewerIsKeeper && v.line.startsWith('No approver here has a declared interest') && <div className="small muted">Nothing to do. If an approver is missing or the vendor is wrong, press "Change vendor or approvers".</div>}
              <div className="facts">
                <span>Vendor: {v.counterparty}</span>
                <span>{v.approversHidden ? 'Approvers: not shown to you after your own hand over' : `Approvers: ${v.approvers.join(', ')}`}</span>
                <span>Approvals needed: {v.needed}</span>
              </div>
            </div>
          </div>
          {(v.near ?? []).map((n) => (
            <div className="banner tint" key={`${n.declared}|${n.name}`}>
              <div className="row spread">
                <span>{n.name} declared an interest in "{n.declared}". Is "{v.counterparty}" the same firm?</span>
                <button disabled={busy} onClick={() => run('oneFirm', { declared: n.declared })}>Yes, one firm</button>
              </div>
            </div>
          ))}
          {(v.nearOwn ?? []).map((declared) => (
            <div className="banner tint" key={declared}>
              <div className="row spread">
                <span>You declared an interest in "{declared}". Is "{v.counterparty}" the same firm?</span>
                <button disabled={busy} onClick={() => run('myFirmToo', { declared })}>Yes, one firm</button>
              </div>
            </div>
          ))}
          {v.approversHidden && <div className="small muted">Nothing more is asked of you. The register keeper is sent a message. Your reason is not written on the work item.</div>}
          {v.noted && <div className="small muted">A link here is noted by the keeper and does not block.</div>}
          {v.couldNotRead && <div className="small muted">{v.couldNotRead}</div>}
          {v.viewerIsKeeper && v.lookupFailed && <div className="banner error" data-testid="lookup-failed" role="status"><b>Could not read:</b> {v.lookupFailed}</div>}
          {v.viewerIsKeeper && enforce?.enforced === false && <div className="banner error" data-testid="not-enforced" role="status"><b>Not enforced:</b> {enforce.message.replace(/^Not enforced: /, '')}</div>}
          {confirming && (
            <div className="banner tint" data-testid="confirm-hand-over">
              <b>Before you hand over, this happens:</b>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>{andList(off)} {off.length > 1 || off[0] === 'You' ? 'come' : 'comes'} off the approver list of this work item.</li>
                <li>{v.incoming ? `${v.incoming} decides instead.` : 'The register keeper names who decides.'}</li>
                <li>A note is added to this work item. It says that an approver stepped out. It does not say why.</li>
                {!v.viewerIsKeeper && <li>The register keeper is told.</li>}
                <li>Only the register keeper can undo it.</li>
              </ul>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="primary" disabled={busy} onClick={async () => {
                  const changes = [`${andList(off)} ${off.length > 1 || off[0] === 'You' ? 'were' : 'was'} taken off the approver list.`, v.incoming ? `${v.incoming} decides instead.` : 'The register keeper names who decides.'];
                  const told = ['A note was added to the work item. It does not say why.', ...(v.viewerIsKeeper ? [] : ['The register keeper was told.'])];
                  const o = await run('handOver');
                  setConfirming(false);
                  if (o) setReceipt([...changes, ...told]);
                }}>{busy ? 'Handing over...' : 'Yes, hand over'}</button>
                <button className="quiet" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
              </div>
            </div>
          )}
          {receipt && !confirming && <div className="banner info" role="status" data-testid="hand-over-receipt"><b>Done.</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{receipt.map((r) => <li key={r}>{r}</li>)}</ul></div>}
          <div className="row" style={{ marginTop: 8 }}>
            {v.canHandOver && !confirming && <button className="primary" disabled={busy} onClick={() => setConfirming(true)}>Hand over</button>}
            {v.canUndo && !confirming && <button className="quiet" disabled={busy} onClick={async () => { const o = await run('undoHandOver'); if (o) setReceipt(['The hand over is undone.', 'The approvers are as they were before.', 'A note on the work item says so. The first note and the message to the keeper stay: a message sent cannot be taken back.']); }}>Undo the hand over</button>}
            {v.viewerIsKeeper && <button className="quiet" onClick={() => setEditing(true)}>Change vendor or approvers</button>}
            {!v.viewerIsKeeper && !v.mustStepOut && !v.approversHidden && v.leaving !== 'You' && <button className="quiet" disabled={busy} onClick={() => run('setIssueData', { addMe: true })}>Add me as an approver</button>}
            {chat && <button className="quiet" onClick={askAssistant}>Ask the assistant</button>}
          </div>
        </div>
      )}
    </div>
  );
}
