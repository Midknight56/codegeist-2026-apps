import React, { useEffect, useState } from 'react';
import { fmtDay, MAX_LINKS_PER_ITEM, type RouteView } from '@cg/engine-out-for-delivery';
import { call } from './api';
import { Route, AdviceBox } from './App';

interface Row { link: string | null; trackedLink: string; wake: boolean; wakeAt: string; wokenAt: string | null; view: RouteView | null }
interface Item { issueKey: string; done: boolean; trackers: Row[]; presentation: boolean; fairUse?: string | null; refused?: boolean; field?: { projectKey: string; missing: number; screens: number } | null }

/** The work item panel: one line and the route for each tracked link. */
export default function Panel({ issue }: { issue: { id: string; key: string } }) {
  const [data, setData] = useState<Item | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await call<Item>('getItem', { issue });
    if (r.ok) { setData(r); setError(null); } else setError(r.error);
  };
  useEffect(() => { void load(); }, []);

  const act = async (name: string, payload: Record<string, unknown>) => {
    setBusy(true); setNote(null);
    const r = await call<{ message: string }>(name, { issueKey: issue.key, ...payload });
    setBusy(false);
    setNote(r.ok ? r.message : r.error);
    if (r.ok) { setLink(''); await load(); }
  };

  if (error) return <div className="panel"><div className="banner bad">{error}</div></div>;
  if (!data) return <div className="panel muted small">Reading the route.</div>;
  return <PanelBody data={data} busy={busy} link={link} setLink={setLink} act={act} note={note} />;
}

/** Rule 72: one main action for each state. Nothing tracked: "Track" (and the "Blocked by" way). A tracked fix that does
 *  not wake yet: "Track" (rule 81: one name for the track action). Tracking and waking: no main button, and another link is folded away. The
 *  administrator's "Add to N screens" is the main button only when nothing else is. */
export function PanelBody({ data, busy, link, setLink, act, note }: {
  data: Item; busy: boolean; link: string; setLink: (v: string) => void;
  act: (name: string, payload: Record<string, unknown>) => Promise<void>; note: string | null;
}) {
  const none = data.trackers.length === 0;
  const asks = data.trackers.some((t) => !t.wake && !t.wokenAt);
  const form = (
    <form style={{ display: 'flex', gap: 6, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); if (link.trim()) void act('trackOnItem', { link: link.trim(), wake: true }); }}>
      <input style={{ flex: 1, minWidth: 0 }} aria-label="A public link to track on this work item" placeholder="Paste an issue or pull request link" value={link} onChange={(e) => setLink(e.target.value)} />
      <button className={none ? 'primary' : undefined} disabled={busy || !link.trim()}>Track</button>
    </form>
  );
  return (
    <div className="panel">
      {data.fairUse && !data.trackers.some((t) => t.view) && <div className="warn">{data.fairUse}</div>}
      {none && <p className="muted small">This work item names no public issue or pull request yet. Paste one and press Track. Or write "Blocked by" and the link in the description, and save.</p>}
      {data.trackers.map((t) => (
        <div key={t.trackedLink} className={`card ${t.view?.group ?? 'notFixed'}`} style={{ padding: '10px 12px' }}>
          {t.view ? (
            <>
              <div className="head"><span className={`lozenge ${t.view.group}`}>{t.view.lozenge}</span><span className="title" style={{ fontSize: 14 }}>{t.view.title}</span></div>
              <div className="source">{t.view.href ? <a href={t.view.href} target="_blank" rel="noreferrer">{t.view.source}</a> : t.view.source}</div>
              <Route view={t.view} />
              <AdviceBox view={t.view} short />
              {!t.view.advice && t.view.lines[0] && <div className="small">{t.view.lines[0]}</div>}
              {t.view.couldNotRead && <div className="warn">{t.view.couldNotRead}</div>}
            </>
          ) : <div className="muted small">Not read yet.</div>}
          <div className="foot">
            {t.wokenAt ? <span>Woke this work item on {fmtDay(t.wokenAt)}.</span>
              : t.wake ? <span>Wakes this work item when it is {t.wakeAt === 'registry' ? 'on the registry' : t.wakeAt}.</span>
              : <button className="primary" disabled={busy} onClick={() => void act('trackOnItem', { link: t.trackedLink, wake: true })}>Track</button>}
            <button className="quiet" disabled={busy} onClick={() => void act('untrackOnItem', { link: t.trackedLink })}>Stop tracking</button>
          </div>
        </div>
      ))}
      {none ? form : data.trackers.length >= MAX_LINKS_PER_ITEM
        ? <p className="muted small">This work item tracks {MAX_LINKS_PER_ITEM} links, the most it can. Stop one to track another.</p>
        : <details className="more-links"><summary>Track another link</summary>{form}</details>}
      {data.refused && <p className="muted small">A link was not tracked, because its writer is not confirmed as someone who can edit this work item. An editor can add it with Track.</p>}
      {note && <p className="small" role="status">{note}</p>}
      {data.field && (
        <div className="field-hint">
          <PanelFieldHint field={data.field} main={!none && !asks} />
        </div>
      )}
    </div>
  );
}

/** Rule 48: for an administrator, when this project's screens lack "Upstream fix", one click adds it: the button reads
 *  the screens (fieldScreens) and adds the field to the ones without it (addFieldToScreens). Both check the administrator
 *  on the server. */
export function PanelFieldHint({ field, main = true }: { field: { projectKey: string; missing: number; screens: number }; main?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const add = async () => {
    setBusy(true); setMsg(null);
    const seen = await call<{ key: string; screens: { id: string; has: boolean }[] }>('fieldScreens', { key: field.projectKey });
    const r = seen.ok ? await call<{ message: string }>('addFieldToScreens', { key: seen.key, shown: seen.screens.map((x) => x.id) }) : seen;
    setBusy(false);
    setMsg(r.ok ? (r as { message: string }).message : r.error);
  };
  return (
    <>
      <p className="small"><strong>"Upstream fix" is missing from {field.missing} of {field.screens} {field.screens === 1 ? 'screen' : 'screens'} of {field.projectKey}.</strong> Add it, and this project's work items show the stop for search and boards. Only you as an admin see this.</p>
      {!msg && <button className={main ? 'primary' : undefined} disabled={busy} onClick={() => void add()}>{busy ? 'Adding' : `Add to ${field.missing} ${field.missing === 1 ? 'screen' : 'screens'}`}</button>}
      {msg && <p className="small" role="status">{msg}</p>}
    </>
  );
}
