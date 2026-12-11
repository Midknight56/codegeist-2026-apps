import React, { useEffect, useState } from 'react';
import { invoke, view } from '@forge/bridge';
import { scrub } from './copy';

/** The small screen behind "Add to my review" on a work item: one line, into your own draft, while you remember it. */
export function Note() {
  const [info, setInfo] = useState<{ key: string; section: string; note?: string } | null>(null);
  const [text, setText] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { (async () => {
    try {
      const i = (await invoke('noteInfo')) as { key: string; section: string; text: string; note?: string };
      setInfo(i);
      setText(i.text);
    } catch (e: any) { setError(String(e?.message ?? e)); }
  })(); }, []);
  async function add() {
    setBusy(true);
    setError(null);
    try {
      const o = (await invoke('noteWork', { text })) as { section: string };
      setDone(`Added to "${o.section}" in your draft.`);
    } catch (e: any) { setError(String(e?.message ?? e)); }
    setBusy(false);
  }
  const close = () => { void (view as any)?.close?.(); };
  return (
    <div>
      <h1>Add to my review</h1>
      {error && <div className="banner error" role="alert">{scrub(error, true)}</div>}
      {!info ? !error && <div className="muted">Reading the work item...</div> : (
        <>
          <p className="small muted">This goes into your own draft, under "{info.section}". Only you can see it. Say what you did and why it mattered, and keep the mark [{info.key}]. It is checked against your work when you open the draft.</p>
          {info.note && <div className="banner tint">{info.note}</div>}
          <textarea rows={3} value={text} onChange={(e) => { setText(e.target.value); setDone(null); }} aria-label="Your line" />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" onClick={add} disabled={busy || !!done || !text.trim()}>Add to my review</button>
            <button className="quiet" onClick={close}>Close</button>
            {done && <span className="small" role="status">{done}</span>}
          </div>
        </>
      )}
    </div>
  );
}
