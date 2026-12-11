// The small box on a work item: the records read from it or opened for it, their verdicts, and judging its files.
import { useEffect, useState } from 'react';
import { router } from '@forge/bridge';
import { Busy } from './Busy';
import { packText, plain, utc, PACKED_MAX } from '@cg/engine-cold-verdict';
import { sha256Hex } from '@cg/kit';
import { call } from './backend';
import { LotBars, Mapper, Outcome, headlineOf } from './Tickets';
import type { Ctx } from './ctx';

export function Panel({ ctx, issue }: { ctx: Ctx; issue: string }) {
  const [files, setFiles] = useState<{ id: string; name: string }[] | null>(null);
  const [lot, setLot] = useState('');
  const [product, setProduct] = useState(ctx.state.profiles[0]?.product ?? '');
  const [note, setNote] = useState('');
  const [decision, setDecision] = useState<Record<string, string>>({});
  const mine = ctx.rows.filter((r) => r.meta.issue === issue || ctx.state.holds.some((h) => h.ticket === r.meta.id && h.workItem === issue));
  const presentation = !!ctx.state.settings.presentation;
  // a record that could not be read needs its file here, for the columns
  const unread = mine.filter((r) => !r.read.ok && r.text === undefined && r.meta.hasText).map((r) => r.meta.id).join();
  useEffect(() => { for (const id of unread ? unread.split(',') : []) void ctx.loadFile(id); }, [unread]); // eslint-disable-line react-hooks/exhaustive-deps

  async function list() {
    const r = await call<{ files: { id: string; name: string }[]; notice?: string }>('issueFiles', { key: issue });
    setFiles(r.files ?? []);
    setNote(r.notice ?? '');
  }
  // the logger files of this work item are offered as soon as the box opens
  const owner = ctx.state.viewer.owner;
  useEffect(() => { if (owner) void list().catch(() => undefined); }, [owner, issue]); // eslint-disable-line react-hooks/exhaustive-deps
  async function judge(id: string) {
    const r = await call<{ name?: string; text?: string; notice?: string }>('readIssueFile', { key: issue, id });
    if (r.text === undefined) { setNote(r.notice ?? 'Could not read the file.'); return; }
    let n = 100 + ctx.state.tickets.length + 1;
    const prefix = ctx.isSample ? 'NWD' : 'REC';
    while (ctx.state.tickets.some((t) => t.id === `${prefix}-${n}`)) n++;
    const meta = { id: `${prefix}-${n}`, summary: r.name ?? 'attached file', lot: lot.trim(), fileName: r.name ?? 'attached.csv', fingerprint: await sha256Hex(new TextEncoder().encode(r.text)), hasText: true, product: product || undefined, issue };
    const packed = await packText(r.text);
    if (packed.length > PACKED_MAX) { setNote('This file is too large to keep. Judge it in the app.'); return; }
    const done = await call<{ id?: string; notice?: string }>('saveTicket', { ticket: meta, text: packed });
    ctx.addFile(done.id ?? meta.id, r.text);
    await ctx.run('getState');
    setNote(done.notice ?? '');
  }
  async function decide(ticket: string, what: 'release' | 'reject') {
    const reason = (decision[ticket] ?? '').trim();
    if (!reason) { setNote('Write the reason for the decision.'); return; }
    const r = await call<{ notice?: string }>('decideHold', { ticket, decision: what, reason });
    await ctx.run('getState');
    setNote(r.notice ?? '');
  }

  return (
    <section className="issuepanel">
      {mine.length === 0 && <p className="muted">No temperature record belongs to this work item yet.</p>}
      {mine.map((row) => {
        const rejected = ctx.rejected[row.lotKey];
        const held = row.result?.verdict.verdict === 'hold' && !row.result.duplicateOf && !ctx.state.holds.some((h) => h.ticket === row.meta.id && h.status !== 'waiting');
        return (
          <div key={row.meta.id} className="panel">
            <div className="row">
              <strong>{row.meta.id}</strong> <span className="muted">lot {row.meta.lot || 'not set'}</span>
              {row.result && <Outcome ctx={ctx} row={row.meta.id} v={row.result.verdict} />}
            </div>
            {row.read.ok && <p className="num">{headlineOf(ctx, row)}</p>}
            {row.read.ok && row.profile && row.result && <LotBars profile={row.profile} ledger={row.result.ledgerAfter} />}
            {row.result?.duplicateOf && <p className="muted">The same file as {row.result.duplicateOf}. It is counted once and decided there.</p>}
            {ctx.appPath && <p><button className="link" onClick={() => void router.open(`${ctx.appPath}?ticket=${encodeURIComponent(row.meta.id)}`)}>Open {row.meta.id} in Cold Verdict</button></p>}
            {row.read.ok && row.result && <p className="rule">Rule {row.result.verdict.ruleLabel ?? row.result.verdict.ruleNo}. {row.result.verdict.rule}</p>}
            {ctx.state.holds.filter((h) => h.ticket === row.meta.id && h.status !== 'waiting').map((h) => <p key={h.id} className="decided">{h.status === 'released' ? 'Released' : 'Rejected'} by {h.decidedBy}{h.decidedAt ? ` at ${utc(h.decidedAt)}` : ''}. {h.reason}</p>)}
            {!row.read.ok && ctx.state.viewer.owner && (row.text !== undefined || !row.meta.hasText) && <Mapper ctx={ctx} row={row} />}
            {rejected && rejected.ticket !== row.meta.id && <p className="errline">This lot was rejected on {rejected.ticket} by {rejected.by}. Do not release it.</p>}
            {held && ctx.state.viewer.owner && (
              <div className="row">
                <input aria-label={`Reason for ${row.meta.id}`} placeholder="Reason" value={decision[row.meta.id] ?? ''} onChange={(e) => setDecision({ ...decision, [row.meta.id]: e.target.value })} />
                <Busy disabled={!!rejected} onClick={() => decide(row.meta.id, 'release')}>Release</Busy>
                <Busy onClick={() => decide(row.meta.id, 'reject')}>Reject</Busy>
              </div>
            )}
          </div>
        );
      })}
      {ctx.state.viewer.owner && (
        <div className="row">
          <label>Lot of the file <input value={lot} onChange={(e) => setLot(e.target.value)} /></label>
          {ctx.state.profiles.length > 1 && <label>Product <select value={product} onChange={(e) => setProduct(e.target.value)}>{ctx.state.profiles.map((p) => <option key={p.product}>{p.product}</option>)}</select></label>}
          <Busy onClick={list}>List the logger files here</Busy>
          {files?.map((f) => {
            const done = mine.find((r) => r.meta.issue === issue && r.meta.fileName === f.name);
            return done ? <span key={f.id} className="muted">{f.name}: judged as {done.meta.id}</span> : <Busy key={f.id} disabled={!lot.trim()} onClick={() => judge(f.id)}>Judge {f.name}</Busy>;
          })}
        </div>
      )}
      {ctx.state.viewer.owner && !!files?.length && !lot.trim() && <p className="muted">Give the lot number first, so the hours are counted with the lot.</p>}
      {note && <p className="errline" role="alert">{plain(note, presentation)}</p>}
      {ctx.appPath && <p><button className="link" onClick={() => void router.open(ctx.appPath)}>Open Cold Verdict for the temperature line and the lot</button></p>}
    </section>
  );
}
