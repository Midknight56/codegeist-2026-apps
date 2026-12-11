import { useEffect, useState } from 'react';
import type { WorkItemMark } from '@cg/engine-loan-home';
import { call } from './backend';

/** The box on a follow up work item: which object and mark it is about, and when that mark appeared. */
export function WorkItemBox({ issue }: { issue: string }) {
  const [marks, setMarks] = useState<WorkItemMark[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { call<{ marks?: WorkItemMark[] }>('forWorkItem', { key: issue }).then((r) => setMarks(r.marks ?? [])).catch(() => setFailed(true)); }, [issue]);
  if (failed) return <p className="errline">Could not read the loan. Reload the page.</p>;
  if (!marks) return <p className="muted">Loading</p>;
  if (!marks.length) return <p className="muted">No mark of a loan opened this work item.</p>;
  return (
    <section className="workbox">
      {marks.map((m) => (
        <div key={`${m.loan}-${m.object}-${m.mark}`} className="panel">
          <h2>{m.loan}: {m.object}, {m.mark}</h2>
          <p><strong>{m.description}.</strong> A {m.kind}. {m.note}. Decision: {m.decision}.</p>
          {m.appeared && <p className="appeared">{m.appeared}</p>}
        </div>
      ))}
      <p className="muted">Open Loan Home from the Apps menu for the pictures and the packet.</p>
    </section>
  );
}
