import React, { useEffect, useState } from 'react';
import { fmtDay, shownVerdict, type RouteView } from '@cg/engine-out-for-delivery';
import { call } from './api';
import { reasonOf } from './advice';

interface Row { workItem: string; at: string | null; install: string | null; view: RouteView }
export interface GadgetData { line: string; week: Row[]; earlier: Row[]; waiting: Row[]; examples?: Row[]; fairUse?: string | null }

function Arrived({ r }: { r: Row }) {
  const reg = r.view.stops.at(-1)!;
  return (
    <div className="card arrived g-row">
      <div className="head"><strong className="num">{r.workItem}</strong><span className="title">{r.view.title}</span></div>
      <div className="small num">{reg.detail || r.view.stops[2]?.detail}{r.at ? `, since ${fmtDay(r.at)}` : ''}</div>
      {r.install && <code className="install">{r.install}</code>}
    </div>
  );
}

/** The dashboard gadget: tracked fixes that arrived this week, earlier ones with the version to install, and what still waits.
 *  On a fresh install, nothing is tracked: it shows the live examples, marked as examples, and how to start (rule 37). */
export default function Gadget() {
  const [data, setData] = useState<GadgetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { void call<GadgetData>('getArrived').then((r) => (r.ok ? setData(r) : setError(r.error))); }, []);
  if (error) return <div className="panel"><div className="banner bad">{error}</div></div>;
  if (!data) return <div className="panel muted small">Reading.</div>;
  return <GadgetBody data={data} />;
}

export function GadgetBody({ data }: { data: GadgetData }) {
  const none = !data.week.length && !data.earlier.length && !data.waiting.length;
  const examples = none ? (data.examples ?? []) : [];
  return (
    <div className="panel gadget">
      {data.fairUse && <div className="warn">{data.fairUse}</div>}
      {data.line && <p className="g-line">{data.line}</p>}
      {none && (
        <p className="small"><strong>Track your first fix.</strong> Write "Blocked by" and a public issue link in a work item, or open Out for Delivery from the Apps menu. Until then, here is how a route looks.</p>
      )}
      {examples.length > 0 && <h3 className="g-h">Examples from public projects</h3>}
      {examples.map((r) => (
        <div key={r.view.source} className={`card ${r.view.group} g-row`}>
          <div className="head"><span className={`lozenge ${r.view.group}`}>{r.view.lozenge}</span><span className="title">{r.view.title}</span></div>
          <div className="small muted">{r.view.source}</div>
          {r.view.advice && <div className="small">Advice: <strong>{shownVerdict(r.view.advice, r.view.group === 'stopped')}.</strong> {reasonOf(r.view.advice.why).reason}</div>}
        </div>
      ))}
      {!none && <h3 className="g-h">Arrived this week</h3>}
      {!none && !data.week.length && <p className="muted small">No tracked fix arrived in the last 7 days.</p>}
      {data.week.map((r) => <Arrived key={r.workItem + r.view.source} r={r} />)}
      {data.earlier.length > 0 && <h3 className="g-h">Arrived earlier, ready to install</h3>}
      {data.earlier.map((r) => <Arrived key={r.workItem + r.view.source} r={r} />)}
      {data.waiting.length > 0 && <h3 className="g-h">Still waiting</h3>}
      {data.waiting.map((r) => (
        <div key={r.workItem + r.view.source} className={`card ${r.view.group} g-row`}>
          <div className="head"><strong className="num">{r.workItem}</strong><span className={`lozenge ${r.view.group}`}>{r.view.lozenge}</span><span className="title">{r.view.title}</span></div>
          {r.view.advice && <div className="small">Advice: <strong>{shownVerdict(r.view.advice, r.view.group === 'stopped')}.</strong> {reasonOf(r.view.advice.why).reason}</div>}
        </div>
      ))}
    </div>
  );
}
