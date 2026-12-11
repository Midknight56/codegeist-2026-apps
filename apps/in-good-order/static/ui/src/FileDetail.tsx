import React from 'react';
import { shownInfo } from './copy';
import { PdfPages } from './PdfPages';
import { blankPages } from './pages';
import type { FileReport, Slot } from '@cg/engine-in-good-order';

const NAMES: Record<string, string> = {
  T1: 'Opens', T2: 'Not locked', T3: 'Page count', T4: 'No blank page', T5: 'Sharp enough',
  T6: 'Large enough', T7: 'Not the same file twice', T8: 'Not the same picture twice', T9: 'Saved again after it was made', T10: 'A kind we can read',
};

/** Checks that say nothing when they pass: a file not seen before, and one not saved again, add a row only when they find something. */
const QUIET = new Set(['T7', 'T8', 'T9']);
/** The blur check is a score, not a reading: a pass says so, and "cannot tell" is never shown as a tick. */
const resultWord = (r: { id: string; status: string }) => (r.status === 'cannot' ? 'cannot tell' : r.id === 'T5' && r.status === 'pass' ? 'sharp enough by score' : r.status);

/** The number a check measured, beside the limit it was held to, so a limit can be tuned on real files. */
const scoreOf = (data?: Record<string, number | string>) => {
  if (!data) return '';
  const limit = typeof data.threshold === 'number' ? `, limit ${data.threshold}` : '';
  if (typeof data.variance === 'number') return `Sharpness ${data.variance}${limit}`;
  if (typeof data.inkShare === 'number') return `Share of ink ${data.inkShare}${limit}`;
  if (typeof data.bits === 'number' && data.bits >= 0) return `${data.bits} of 256 bits differ from the nearest picture`;
  return '';
};

export function FileDetail({ file, slots, currentSlotId, onBack, onMove, presentation, onOpen }: { presentation?: boolean; onOpen?: () => void;
  file: FileReport; slots: Slot[]; currentSlotId: string | null; onBack: () => void; onMove: (slotId: string | null) => void;
}) {
  return (
    <div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="quiet" onClick={onBack}>Back to the slots</button>
        <b className="filetitle">{file.name}</b>
        {onOpen && <button className="quiet" onClick={onOpen}>Open the file</button>}
      </div>
      <div className="small muted" style={{ margin: '6px 0' }}>
        {file.kind === 'pdf' ? 'PDF' : file.kind === 'other' ? 'Unknown kind' : 'Photo'}, {Math.round(file.bytes / 1024).toLocaleString()} KB{file.pages ? `, ${file.pages} pages` : ''}.
      </div>
      {file.kind === 'pdf' && <PdfPages key={file.name} name={file.name} blank={blankPages(file)} />}
      <div className="row" style={{ margin: '8px 0' }}>
        <label>Slot: </label>
        <select value={currentSlotId ?? ''} onChange={(e) => onMove(e.target.value || null)}>
          <option value="">No slot (unsorted)</option>
          {slots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <span className="small muted">Code proposed this slot from the name and the text. You can move the file.</span>
      </div>
      <table className="table" data-testid="tests">
        <thead><tr><th>Check</th><th>Result</th><th>What was found</th></tr></thead>
        <tbody>
          {file.results.filter((r) => !(QUIET.has(r.id) && r.status === 'pass')).map((r, i) => (
            <tr key={i}>
              <td>{NAMES[r.id]}</td>
              <td><span className={`pill ${r.status}`}>{resultWord(r)}</span></td>
              <td>{r.reason}{r.info ? ` (${shownInfo(r.info, !!presentation)})` : ''}{scoreOf(r.data) && <span className="small muted"> {scoreOf(r.data)}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="small muted">Nine checks can fail a file. "Not the same file twice", "Not the same picture twice" and "Saved again" appear here only when they find something.</div>
    </div>
  );
}
