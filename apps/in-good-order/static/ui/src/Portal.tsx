import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import type { PortalView } from './types';
import { Mark } from './Mark';
import { FAIR_USE_FULL, plainError } from './copy';

/** What the customer reads when their documents cannot be shown. Never an error text. */
const UNREADABLE = 'Your documents cannot be shown here right now. Open the request again in a moment.';

type Slot = PortalView['slots'][number];

/** The line at the top. A document that is optional and was never sent is not counted and not asked for. */
export function countLine(slots: Slot[]): string {
  const counted = slots.filter((s) => s.status !== 'waiting' || s.required !== false);
  const good = counted.filter((s) => s.status === 'pass').length;
  const again = counted.filter((s) => s.status === 'fail').length;
  const more = counted.filter((s) => s.status === 'waiting').length;
  const ask = [again ? `${again} again` : '', more ? `${more} more` : ''].filter(Boolean).join(' and ');
  const checking = counted.filter((s) => s.status === 'check').length;
  return `${good} of ${counted.length} can be used.${ask ? ` Please send ${ask}.` : ''}${checking ? ` Our team is checking ${checking}.` : ''}`;
}

/** What to send again first, then what has not arrived, then what is fine. Each keeps its own number. */
export function inOrder(slots: Slot[]): { n: number; slot: Slot }[] {
  const rank = { fail: 0, waiting: 1, check: 2, pass: 3 };
  return slots.map((slot, i) => ({ n: i + 1, slot })).sort((a, b) => rank[a.slot.status] - rank[b.slot.status] || a.n - b.n);
}

const words = (s: Slot) => (s.status === 'pass' ? 'We have it' : s.status === 'waiting' ? (s.required === false ? 'Optional, not sent' : 'Not received yet') : s.why);

/** One short row for each document: the portal shows this in a narrow column beside the request. */
export function PortalList({ v, onPlace }: { v: PortalView; onPlace?: (file: string, slotId: string) => void }) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  return (
    <div>
      {v.note && <div className="muted" role="status">{v.note}</div>}
      <div className="pcount" data-testid="count">{v.optionalFailed ? 'We have the documents we need. One you did not have to send could be sent again.' : countLine(v.slots)}</div>
      <ol className="prows">
        {inOrder(v.slots).map(({ n, slot }) => (
          <li key={n} className={`prow ${slot.status}`}>
            <span className="pn">{n}</span>
            <Mark kind={slot.status === 'pass' ? 'ok' : slot.status === 'fail' ? 'bad' : 'idle'} />
            <span className="pt">
              <b>{slot.name}</b>
              <span>{words(slot)}</span>
              {slot.todo && <span className="ptodo">{slot.todo}</span>}
            </span>
          </li>
        ))}
      </ol>
      {onPlace && (v.place ?? []).map((p) => (
        <div key={p.file} className="pplace">
          <label>Which document is {p.file}?</label>
          <select value={picked[p.file] ?? ''} onChange={(e) => setPicked({ ...picked, [p.file]: e.target.value })} aria-label={`Which document is ${p.file}?`}>
            <option value="">Pick one</option>
            {p.choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button disabled={!picked[p.file]} onClick={() => onPlace(p.file, picked[p.file])}>That is it</button>
        </div>
      ))}
      {(v.seenBefore ?? []).map((line) => <p key={line} className="pseen">{line}</p>)}
    </div>
  );
}

/** The customer's own request page: what passed and what to send again. No tests, no numbers, nothing for the agent only. */
export function Portal() {
  const [v, setV] = useState<PortalView | null>(null);
  const [failed, setFailed] = useState('');
  const cannot = (e: unknown) => setFailed(plainError(e) === FAIR_USE_FULL ? FAIR_USE_FULL : UNREADABLE);
  useEffect(() => { (async () => { try { setV((await invoke('portal')) as PortalView); } catch (e) { cannot(e); } })(); }, []);
  if (failed) return <div className="muted" role="alert">{failed}</div>;
  if (!v) return <div className="muted">Loading...</div>;
  if (v.note) return <div className="muted">{v.note}</div>;
  if (!v.tested) return <div className="muted">We will check your documents as soon as they arrive.</div>;
  if (v.accepted) return <div className="pcount" data-testid="allin">We have what we need. Thank you.</div>;
  if (v.allIn && !v.optionalFailed) return <div className="pcount" data-testid="allin">We have all your documents.</div>;
  return <PortalList v={v} onPlace={async (fileName, slotId) => { try { setV((await invoke('portalPlace', { fileName, slotId })) as PortalView); } catch (e) { cannot(e); } }} />;
}
