import React, { useEffect, useState } from 'react';
import { invoke, router } from '@forge/bridge';
import type { QueueRow } from './types';
import { bannerOf, plainError } from './copy';

/** Requests that wait on documents, longest waiting first. */
export function Queue() {
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { (async () => { try { setRows(((await invoke('queue')) as any).rows); } catch (e: any) { setError(plainError(e)); } })(); }, []);
  if (error) return <div className={bannerOf(error)} role="alert">{error}</div>;
  if (!rows) return <div className="muted">Loading...</div>;
  if (rows.length === 0) return <div className="muted">No request waits on documents.</div>;
  return (
    <div>
      <h1>Waiting on documents</h1>
      <p className="muted">The longest wait is first.</p>
      <div className="queue">
        {rows.map((r) => (
          <div className="qcard" key={r.key}>
            <span className="qtab">{r.daysWaiting} {r.daysWaiting === 1 ? 'day' : 'days'}</span>
            <div className="qwhat">
              <div className="qname"><a href="#" onClick={(e) => { e.preventDefault(); router.navigate(`/browse/${r.key}`); }}>{r.key}</a> {r.summary}</div>
              <div className="qline">{r.line}</div>
            </div>
            <div className="qmissing"><b>{r.missing}</b> missing</div>
          </div>
        ))}
      </div>
    </div>
  );
}
