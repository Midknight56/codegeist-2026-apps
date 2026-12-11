import { useState } from 'react';
import { handlingWords, lookAhead, lotHoursNote, lotReport, lotStanding, outsideHours } from '@cg/engine-cold-verdict';
import { Busy } from './Busy';
import { call } from './backend';
import { LotBar, Outcome } from './Tickets';
import type { Ctx } from './ctx';

export function LotScreen({ ctx }: { ctx: Ctx }) {
  const lots = Object.keys(ctx.lots);
  const [lot, setLot] = useState(lots[0] ?? '');
  if (lots.length === 0) return <div className="panel empty"><h2>No records for this lot yet</h2><p>Judge a file on the Records screen and give it a lot number.</p></div>;
  const current = ctx.lots[lot] ? lot : lots[0];
  const res = ctx.lots[current];
  const bands = (ctx.allowance[current]?.bands ?? []).filter((b) => b.hours !== null);
  const released = new Set(ctx.state.holds.filter((h) => h.status === 'released').map((h) => h.ticket));
  const standing = lotStanding(res, released);
  return (
    <section>
      {lots.length > 1 && (
        <table className="grid lots"><thead><tr><th>Lot</th><th>Product</th><th>Records</th><th>Where it stands</th></tr></thead><tbody>
          {lots.map((l) => { const x = ctx.lots[l]; return (
            <tr key={l} className="click" onClick={() => setLot(l)}><td><strong>{l}</strong></td><td>{ctx.allowance[l]?.product ?? 'no allowance'}</td><td className="num">{x.tickets.length}</td><td>{ctx.rejected[l] ? `Rejected by ${ctx.rejected[l].by}` : lotStanding(x, released).headline}</td></tr>
          ); })}
        </tbody></table>
      )}
      <div className="row"><label>Lot <select value={current} onChange={(e) => setLot(e.target.value)}>{lots.map((l) => <option key={l}>{l}</option>)}</select></label></div>
      {ctx.rejected[current] && <p className="banner">Rejected lot. {ctx.rejected[current].by} rejected it on {ctx.rejected[current].ticket}. Do not release it.</p>}
      <p className="bignum num">{standing.line}</p>
      {standing.unread > 0 && <p className="errline">{standing.unread === 1 ? '1 record of this lot cannot be read' : `${standing.unread} records of this lot cannot be read`}. Its hours are not counted.</p>}
      <div className="panel">
        <h2>The lot's allowance over every record</h2>
        {bands.length === 0 ? <p className="errline">No allowance on file. Verdicts will be Hold.</p> : bands.map((b) => <LotBar key={b.id} name={b.name} used={res.ledger[b.id] ?? 0} allowed={b.hours as number} />)}
        {bands.length > 0 && <p className="muted">{lotHoursNote(res)}</p>}
        {ctx.allowance[current]?.totalHours !== undefined && <LotBar name="all bands together" used={outsideHours(res.ledger)} allowed={ctx.allowance[current]!.totalHours!} />}
        {ctx.allowance[current]?.handling && res.out && (
          <p className="away">Out of the range {res.out.times === 0 ? 'not yet' : res.out.times === 1 ? 'one time' : `${res.out.times} times`}{res.out.returned ? ', and seen back in it' : res.out.open ? ', still out at the last reading' : ''}. The label's rules: {handlingWords(ctx.allowance[current]!.handling).replace(/^, /, '')}.</p>
        )}
      </div>
      {bands.length > 0 && res.tickets.length > 1 && (
        <div className="panel shipments">
          <h2>Hours over the shipments</h2>
          {bands.filter((b) => (res.ledger[b.id] ?? 0) > 0).map((b) => (
            <div key={b.id}>
              <h3>{b.name}</h3>
              {res.tickets.map((t) => <LotBar key={t.id} name={`after ${t.id}`} used={t.ledgerAfter[b.id] ?? 0} allowed={b.hours as number} />)}
            </div>
          ))}
          <p className="muted">In the order the shipments were recorded by their loggers. The mark is what the maker allows over the life of the lot.</p>
        </div>
      )}
      {bands.length > 0 && <Ahead key={current} ctx={ctx} lot={current} />}
      <LotRecord key={`r-${current}`} ctx={ctx} lot={current} />
      <div className="panel">
        <h2>Records of this lot <span className="count">{res.tickets.length}</span></h2>
        <table className="grid"><tbody>
          {res.tickets.map((t) => {
            const meta = ctx.rows.find((x) => x.meta.id === t.id)!.meta;
            return <tr key={t.id} className="click" onClick={() => ctx.openTicket(t.id)}><td><strong>{t.id}</strong><div className="muted">{meta.summary}</div></td><td className="num">{t.verdict.headline}</td><td><Outcome ctx={ctx} row={t.id} v={t.verdict} /></td></tr>;
          })}
        </tbody></table>
      </div>
    </section>
  );
}

/** Before the next trip: what the same written rules would say after more hours at one temperature. Nothing is saved. */
function Ahead({ ctx, lot }: { ctx: Ctx; lot: string }) {
  const [hours, setHours] = useState('');
  const [temp, setTemp] = useState('');
  const after = hours.trim() && temp.trim() ? lookAhead(ctx.lots[lot], ctx.allowance[lot] ?? null, Number(hours), Number(temp)) : null;
  return (
    <div className="panel">
      <h2>Plan the next trip</h2>
      <div className="row">
        <label>Hours <input className="n" type="number" min={0} aria-label="Hours of the next trip" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
        <label>at <input className="n" type="number" aria-label="Temperature of the next trip" value={temp} onChange={(e) => setTemp(e.target.value)} /> degrees</label>
      </div>
      {after ? (
        <>
          <p><strong>{after.headline}</strong> <span className="muted">{after.rule}</span></p>
          <ul className="facts num">{after.left.map((b) => <li key={b.band}>{b.band}: {b.hoursLeft < 0 ? `${-b.hoursLeft} hours over` : `${b.hoursLeft} hours left`}</li>)}</ul>
          {ctx.rejected[lot] && <p className="errline">This lot was rejected by a person. Do not send it.</p>}
        </>
      ) : <p className="muted">See what the rules would say before the goods leave. Nothing is recorded.</p>}
    </div>
  );
}

/** The whole lot as one text for an auditor: to copy, or to put on a work item. */
function LotRecord({ ctx, lot }: { ctx: Ctx; lot: string }) {
  const data = { profile: ctx.state.profile, profiles: ctx.state.profiles, holds: ctx.state.holds, tickets: ctx.state.tickets, layouts: ctx.state.layouts, files: ctx.state.files, digests: ctx.state.digests, quality: [] };
  const known = ctx.rows.filter((r) => r.lotKey === lot).flatMap((r) => [r.meta.issue, ctx.state.holds.find((h) => h.ticket === r.meta.id)?.workItem]).filter(Boolean);
  const [key, setKey] = useState((known[known.length - 1] as string | undefined) ?? '');
  const [said, setSaid] = useState('');
  const [shown, setShown] = useState('');
  function copy() {
    const text = lotReport(data, lot) ?? '';
    const no = () => { setShown(text); setSaid('The browser would not copy. Select the text below and copy it.'); };
    if (!navigator.clipboard) { no(); return; }
    navigator.clipboard.writeText(text).then(() => setSaid('Copied.'), no);
  }
  async function write() {
    const r = await call<{ written?: string; notice?: string }>('writeLotRecord', { lot, issue: key });
    setSaid(r.notice ?? `Written on ${r.written}.`);
  }
  return (
    <div className="panel">
      <h2>The lot record</h2>
      <p className="muted">Every shipment of this lot, the totals, the allowance and each decision, as one text.</p>
      <div className="row">
        <button onClick={copy}>Copy the lot record</button>
        {ctx.state.viewer.owner && <><label>Work item <input aria-label="Work item for the lot record" placeholder="ABC-12" value={key} onChange={(e) => setKey(e.target.value)} /></label><Busy disabled={!key.trim()} onClick={write}>Write it there</Busy></>}
        {said && <span className="ok" role="status">{said}</span>}
      </div>
      {shown && <pre className="record">{shown}</pre>}
    </div>
  );
}
