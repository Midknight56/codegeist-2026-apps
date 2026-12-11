import React, { useEffect, useState } from 'react';
import { reasonOf } from './advice';
import { fmtDay, shownVerdict, type RouteView } from '@cg/engine-out-for-delivery';
import { call } from './api';

export interface ExampleRow { link: string | null; why: string; saved: boolean; view: RouteView }
export interface TrackedRow { workItem: string; summary: string; link: string | null; wake: boolean; wokenAt: string | null; view: RouteView }
export interface Page {
  presentation: boolean;
  examples: ExampleRow[];
  exampleSummary: string;
  tracked: TrackedRow[];
  summary: string;
  reads: { thisHour: number; cap: number; keys: boolean };
  fairUse: { ok: boolean; used: number; cap: number };
  isAdmin: boolean;
  settings: { moveTo: Record<string, string> } | null;
  starter: { projectKey: string; items: number } | null;
  canStart: boolean;
  emptySite?: boolean;
}

/** A small parcel that sits on the current stop. */
export function Parcel() {
  return (
    <svg className="parcel" viewBox="0 0 24 22" aria-hidden="true">
      <path d="M12 1.5l9 4.5v9.5l-9 4.5-9-4.5V6z" fill="var(--brown-soft)" stroke="var(--brown)" strokeWidth="1.6" />
      <path d="M3 6l9 4.5L21 6M12 10.5V20" fill="none" stroke="var(--brown)" strokeWidth="1.4" />
    </svg>
  );
}

export function Route({ view }: { view: RouteView }) {
  const stops = view.stops;
  const current = stops.reduce((at, s, i) => (s.reached ? i : at), 0);
  return (
    <div className={`route ${view.group}`} style={{ gridTemplateColumns: `repeat(${stops.length}, 1fr)` }} role="list" aria-label={`Route: ${view.lozenge}`}>
      {stops.map((s, i) => (
        <div key={s.key} role="listitem" className={`stop${s.reached ? ' reached' : ''}${stops[i + 1]?.reached ? ' next-reached' : ''}${i === current ? ' current' : ''}`}>
          <span className="dot" />
          {i === current && view.group !== 'stopped' && <Parcel />}
          <div className="label">{s.label}</div>
          <div className="date num">{s.date || (s.reached ? '' : 'not yet')}</div>
          {s.detail && <div className="detail num">{s.detail}</div>}
        </div>
      ))}
    </div>
  );
}

export { reasonOf };
export function AdviceBox({ view, short }: { view: RouteView; short?: boolean }) {
  const a = view.advice;
  if (!a) return null;
  const shown = shownVerdict(a, view.group === 'stopped');
  // rule 56: "Likely a long wait" is a forecast, so it takes the neutral colour; only "Work around" (a fact) is red
  const tone = shown === 'No need to wait' ? 'go' : shown === 'Wait' ? 'wait' : shown === 'Work around' ? 'around' : 'unsure';
  const { reason, rest } = reasonOf(a.why);
  return (
    <div className={`advice ${tone}`} aria-label={`Advice from this project's history: ${shown}`}>
      <span className="advice-q">Advice from this project's history:</span> <span className="advice-v">{shown}.</span>
      <span className="advice-why"> {reason}</span>
      {shown === 'Likely a long wait' && <span className="advice-test small"> Tested on past cases, this was no better than the plain rule "open over 30 days".</span>}
      {!short && rest.length > 0 && <details className="advice-more"><summary>Why</summary><ul>{rest.map((w) => <li key={w} className="num">{w}</li>)}</ul></details>}
    </div>
  );
}

export function RouteCard({ view, note, actions, workItem }: { view: RouteView; note?: string; actions?: React.ReactNode; workItem?: React.ReactNode }) {
  return (
    <div className={`card ${view.group}`}>
      {workItem && <div className="workitem">{workItem}</div>}
      <div className="head">
        <span className={`lozenge ${view.group}`}>{view.lozenge}</span>
        <span className="title">{view.title}</span>
      </div>
      <div className="source">{view.href ? <a href={view.href} target="_blank" rel="noreferrer">{view.source}</a> : view.source}</div>
      <Route view={view} />
      <AdviceBox view={view} />
      {view.lines.length > 0 && <ul className="lines">{view.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
      {view.couldNotRead && <div className="warn">{view.couldNotRead}</div>}
      <div className="foot"><span className="num">{view.readLine}</span>{note && <span>{note}</span>}{actions}</div>
    </div>
  );
}

const GROUPS: { key: RouteView['group']; title: string }[] = [
  { key: 'arrived', title: 'Arrived' },
  { key: 'onTheWay', title: 'On the way' },
  { key: 'notFixed', title: 'Not fixed yet' },
  { key: 'stopped', title: 'Stopped' },
];

/** The track step: the link, the stop to wake at, the work item. Three fields, no more. */
// rule 80: once the link is tracked, only the confirmation shows under the card; the form goes away
export function LookResult({ found, tracked, note, onReadAgain, onTracked }: { found: { view: RouteView; link: string }; tracked: boolean; note: string | null; onReadAgain: () => void; onTracked: (m: string) => void }) {
  return (
    <>
      <RouteCard view={found.view} actions={<button className="quiet" onClick={onReadAgain}>Read again</button>} />
      {!tracked && <TrackStep link={found.link} onDone={onTracked} />}
      {note && <div className="banner" role="status">{note}</div>}
    </>
  );
}

function TrackStep({ link, onDone }: { link: string; onDone: (msg: string) => void }) {
  const [workItem, setWorkItem] = useState('');
  const [wakeAt, setWakeAt] = useState('registry');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await call<{ message: string }>('trackOnItem', { issueKey: workItem.trim(), link, wakeAt, wake: true });
    setBusy(false);
    if (r.ok) { setWorkItem(''); onDone(r.message); } else setError(r.error);
  };
  return (
    <form className="track" onSubmit={go}>
      <strong>Track on a work item</strong>
      <input aria-label="Work item key" placeholder="Work item, for example KAN-12" value={workItem} onChange={(e) => setWorkItem(e.target.value)} />
      <select aria-label="Wake it when the fix is" value={wakeAt} onChange={(e) => setWakeAt(e.target.value)}>
        <option value="fixed">Wake when fixed</option>
        <option value="released">Wake when released</option>
        <option value="registry">Wake when it can be installed</option>
      </select>
      <button className="primary" disabled={busy || !workItem.trim()}>{busy ? 'Tracking' : 'Track'}</button>
      {error && <div className="warn" style={{ flexBasis: '100%' }}>{error}</div>}
    </form>
  );
}

export function FieldOnProject({ initialKey = '', intro = true }: { initialKey?: string; intro?: boolean } = {}) {
  const [key, setKey] = useState(initialKey);
  const [seen, setSeen] = useState<{ key: string; screens: { id: string; name: string; has: boolean }[]; otherProjects: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const check = async () => {
    setBusy(true); setMsg(null); setSeen(null);
    const r = await call<{ key: string; screens: { id: string; name: string; has: boolean }[]; otherProjects: number; message: string }>('fieldScreens', { key });
    setBusy(false);
    if (r.ok) { setSeen(r); setMsg(r.message); } else setMsg(r.error);
  };
  const add = async () => {
    if (!seen) return;
    setBusy(true);
    const r = await call<{ message: string }>('addFieldToScreens', { key: seen.key, shown: seen.screens.map((x) => x.id) });
    setBusy(false);
    setMsg(r.ok ? r.message : r.error);
    if (r.ok) setSeen(null);
  };
  const missing = seen ? seen.screens.filter((x) => !x.has).length : 0;
  return (
    <div className="field-add">
      {intro && <p className="small" style={{ marginBottom: 4 }}><strong>Show "Upstream fix" on a project.</strong> Puts the field on the project's screens, so its work items show the stop.</p>}
      <div style={{ display: 'flex', gap: 6 }}>
        <input style={{ width: 90 }} aria-label="Project key for the field" placeholder="KAN" value={key} onChange={(e) => { setKey(e.target.value); setSeen(null); }} />
        <button disabled={busy || !key.trim()} onClick={() => void check()}>Check its screens</button>
        {seen && missing > 0 && <button className="primary" disabled={busy} onClick={() => void add()}>Add to {missing} {missing === 1 ? 'screen' : 'screens'}</button>}
      </div>
      {seen && seen.screens.length > 0 && (
        <ul className="small screens">{seen.screens.map((x) => <li key={x.id}>{x.name}: <span className={x.has ? 'ok' : 'muted'}>{x.has ? 'shows it' : 'not yet'}</span></li>)}</ul>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}

function Settings({ page, onClose, onChanged }: { page: Page; onClose: () => void; onChanged: (msg: string) => void }) {
  const [rows, setRows] = useState<[string, string][]>(() => { const e = Object.entries(page.settings?.moveTo ?? {}); return e.length ? e : [['', '']]; });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (name: string, payload?: unknown) => {
    setBusy(true); setMsg(null);
    const r = await call<{ message?: string }>(name, payload);
    setBusy(false);
    const text = r.ok ? (r.message ?? 'Saved.') : r.error;
    setMsg(text);
    if (r.ok) onChanged(text);
  };
  return (
    <div className="settings" role="dialog" aria-label="Settings">
      <strong>Settings</strong>
      <label><input type="checkbox" checked={page.presentation} onChange={(e) => void run('setPresentation', { on: e.target.checked })} />
        <span>Presentation view<br /><span className="small muted">Plain words in place of outside project, site and registry names, for showing on screen. Only for you.</span></span></label>
      {page.isAdmin ? (
        <>
          <p className="small" style={{ marginBottom: 4 }}><strong>When a fix arrives</strong>, the app comments on the work item and takes its flag off. It can also move it, for each project you name here. A work item that is already done is never moved.</p>
          {rows.map(([k, v], i) => (
            <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
              <input style={{ width: 90 }} aria-label="Project key" placeholder="KAN" value={k} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />
              <input style={{ flex: 1 }} aria-label="Move to status" placeholder="Status, for example To Do" value={v} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="quiet" onClick={() => setRows([...rows, ['', '']])}>Add a project</button>
            <button className="primary" disabled={busy} onClick={() => void run('saveSettings', { moveTo: Object.fromEntries(rows.filter(([k, v]) => k.trim() && v.trim())) })}>Save</button>
          </div>
          <FieldOnProject />
          {page.canStart && <p className="small"><button disabled={busy} onClick={() => void run('createStarter')}>Create a starter project</button><br /><span className="muted">A new project with four work items, each tracking one live example. Remove takes them away.</span></p>}
          {page.starter && <p className="small">Starter project {page.starter.projectKey}, {page.starter.items} work items. <button disabled={busy} onClick={() => void run('removeStarter')}>Remove</button></p>}
        </>
      ) : <p className="small muted">Only a Jira administrator can change what a wake does.</p>}
      <p className="small muted">Outside reads this hour: <span className="num">{page.reads.thisHour} of {page.reads.cap}</span>. {page.reads.keys ? 'Reads use the app\'s own allowance.' : 'Reads use the shared public allowance, so the cap is low.'}</p>
      {msg && <p className="small" role="status">{msg}</p>}
      <button onClick={onClose}>Close</button>
    </div>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="settings" role="dialog" aria-label="Help">
      <strong>How it works</strong>
      <ol className="small" style={{ paddingLeft: 18 }}>
        <li>Paste a public issue or pull request link from GitHub, or an issue or merge request link from GitLab. The route shows four stops: reported, fixed, released, on the registry.</li>
        <li>Track it on a work item you can edit. Or write "blocked by" and the link in a work item you can edit: the app finds it.</li>
        <li>When the fix reaches the stop you picked, the work item gets one comment with the dates and the install line (an internal note on a service project), and its flag goes off.</li>
        <li>The "Upstream fix" field holds the stop, for search, boards and automation. Search with <code>"Upstream fix" = "On the registry"</code>. The starter project shows it on its work items. For any other project, an administrator opens Settings, types the project key and presses "Check its screens", then "Add".</li>
        <li>Ask Rovo: "Where is the fix for this link?" It gives the same dates, and refuses a version the record does not hold.</li>
      </ol>
      <p className="small muted">Only public links and package names leave Atlassian. No work item text leaves.</p>
      <button onClick={onClose}>Close</button>
    </div>
  );
}

/** For a Jira administrator: a new project whose four work items each track one live example. */
function StarterButton({ onDone, quiet = false }: { onDone: (msg: string) => void; quiet?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button className={quiet ? 'quiet' : 'primary'} disabled={busy} onClick={async () => { setBusy(true); setError(null); const r = await call<{ message: string }>('createStarter'); setBusy(false); if (r.ok) onDone(r.message); else setError(r.error); }}>{busy ? 'Creating' : 'Create a starter project'}</button>
      {error && <span className="warn" style={{ display: 'block' }}>{error}</span>}
    </span>
  );
}

/** The page under the top bar. With nothing tracked, the first thing is one box about the person's own site, with one
 *  primary action (rule 37); the public examples come next; the starter project and the field hint sit below them. */
export function Home({ page, busy, found, onTry, onTrack, onSettings, onChanged }: {
  page: Page; busy: boolean; found: boolean; onTry: (link: string) => void; onTrack: (link: string) => void; onSettings: () => void; onChanged: (msg: string) => void;
}) {
  // the first live example that is not yet on the way: the one click way to track a live fix (none in Presentation view)
  const tryLink = page.examples.find((e) => e.link && e.view.group === 'onTheWay')?.link ?? page.examples.find((e) => e.link)?.link ?? null;
  const groups = GROUPS.map((g) => ({ ...g, rows: page.tracked.filter((t) => t.view.group === g.key) })).filter((g) => g.rows.length);
  const fresh = page.tracked.length === 0;
  const starterIsMain = fresh && !tryLink && page.canStart;
  return (
    <>
      {!page.fairUse.ok && <div className="banner bad">Monthly fair use reached. Checks and new reads pause until next month. Every screen still opens and shows the last good read, with its time.</div>}
      <p className="lead">{fresh ? 'Track the fix you are waiting for in someone else\'s project, from the report to the version you can install.' : page.summary}</p>
      {fresh && !found && (tryLink || page.canStart) && (
        <div className="first">
          <h2>Start here</h2>
          <p>No setup needed: in any work item you can edit, write "Blocked by" and a public issue or pull request link, then save. The app wakes that work item when the fix can be installed.</p>
          <p className="small">To see a route first, paste a link in the box above. {tryLink ? 'Or try a live fix now:' : 'Or make a starter project:'}</p>
          {tryLink && <button className="primary" disabled={busy} onClick={() => onTry(tryLink)}>Track your first fix</button>}
          {starterIsMain && <StarterButton onDone={onChanged} />}
        </div>
      )}

      {groups.map((g) => (
        <section key={g.key}>
          <h2 className={g.key === 'arrived' ? 'arrived' : ''}>{g.title} <span className="count num">{g.rows.length}</span></h2>
          {g.rows.map((t) => (
            <RouteCard key={`${t.workItem}${t.view.source}`} view={t.view}
              workItem={<><strong className="num">{t.workItem}</strong>{t.summary ? ` ${t.summary.slice(0, 90)}` : ''}</>}
              note={t.wokenAt ? `Woke ${t.workItem} on ${fmtDay(t.wokenAt)}.` : t.wake ? undefined : 'Shown only. It wakes nothing.'} />
          ))}
        </section>
      ))}

      <Examples page={page} onTrack={onTrack} />

      {/* rule 63: the admin extras are folded away, so the first screen has one next action */}
      {(fresh && page.canStart && !starterIsMain) || page.isAdmin ? (
        <details className="admin-fold">
          <summary>For Jira administrators</summary>
          {fresh && page.canStart && !starterIsMain && (
            <p className="small">See it wake work items on its own: a starter project tracks these four fixes. <StarterButton quiet onDone={onChanged} /></p>
          )}
          {page.isAdmin && (
            <p className="small field-hint">Show the "Upstream fix" field on your own project: <button className="quiet" onClick={onSettings}>Add it to a project's screens</button> in one click.</p>
          )}
        </details>
      ) : null}
    </>
  );
}

function Examples({ page, onTrack }: { page: Page; onTrack: (link: string) => void }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <h2>Live examples from the public world <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>{page.exampleSummary}</span>
        {page.tracked.length > 0 && <button className="quiet" style={{ marginLeft: 12 }} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>}</h2>
      {(page.tracked.length === 0 || show) && page.examples.map((e) => (
        <RouteCard key={e.view.source} view={e.view} note={e.why} />
      ))}
    </>
  );
}

export default function App() {
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ view: RouteView; link: string } | null>(null);
  const [lookError, setLookError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'settings' | 'help' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [trackedFor, setTrackedFor] = useState<string | null>(null);

  const load = async () => {
    const r = await call<Page>('getPage');
    if (r.ok) { setPage(r); setError(null); } else setError(r.error);
  };
  useEffect(() => { void load(); }, []);

  const look = async (e?: React.FormEvent, l = link) => {
    e?.preventDefault();
    if (!l.trim()) return;
    setBusy(true); setLookError(null); setFound(null); setNote(null); setTrackedFor(null);
    const r = await call<{ view: RouteView; link: string }>('lookUp', { link: l.trim() });
    setBusy(false);
    if (r.ok) setFound({ view: r.view, link: r.link }); else setLookError(r.error);
  };

  return (
    <div className="shell">
      <div className="top">
        <h1><img src="./icon.svg" width="26" height="26" alt="" />Out for Delivery</h1>
        <form onSubmit={look}>
          <input aria-label="A public issue or pull request link" placeholder="Paste an issue or pull request link" value={link} onChange={(e) => setLink(e.target.value)} />
          <button className={link.trim() ? 'primary' : ''} disabled={busy || !link.trim()}>{busy ? 'Reading' : 'Show the route'}</button>
        </form>
        <button className="quiet" onClick={() => setDialog(dialog === 'help' ? null : 'help')}>Help</button>
        <button className="quiet" onClick={() => setDialog(dialog === 'settings' ? null : 'settings')} aria-expanded={dialog === 'settings'}>Settings</button>
      </div>

      {dialog === 'settings' && page && <Settings page={page} onClose={() => setDialog(null)} onChanged={(m) => { setNote(m); void load(); }} />}
      {dialog === 'help' && <Help onClose={() => setDialog(null)} />}

      {lookError && <div className="banner bad">{lookError}</div>}
      {found && <LookResult found={found} tracked={trackedFor === found.link} note={note} onReadAgain={() => void look(undefined, found.link)} onTracked={(m) => { setTrackedFor(found.link); setNote(m); void load(); }} />}
      {!found && note && <div className="banner" role="status">{note}</div>}

      {error && <div className="banner bad">Could not load the page: {error} <button onClick={() => void load()}>Try again</button></div>}
      {!page && !error && <p className="muted">Reading the live examples from their public trackers.</p>}

      {page && <Home page={page} busy={busy} found={!!found} onTry={(l) => { setLink(l); void look(undefined, l); }} onTrack={(l) => { setLink(l); void look(undefined, l); }}
        onSettings={() => setDialog('settings')} onChanged={(m) => { setNote(m); void load(); }} />}
    </div>
  );
}
