import { useState } from 'react';
import { alignment, alignOf, checkSummary, inReturnPicture, packetHtml, returnCsv, returnPacket, storedPictureIds, travellingHtml, travellingReport, viewOf, viewsOf, type LoanObject } from '@cg/engine-loan-home';
import { requestJira } from '@forge/bridge';
import { photoData } from './Photo';
import { Pic, type PicMark } from './Pic';
import type { Ctx } from './ctx';

export function PacketScreen({ ctx }: { ctx: Ctx }) {
  const [which, setWhich] = useState('return');
  const [msg, setMsg] = useState<string | null>(null);
  const packet = which === 'return' ? returnPacket(ctx.loan, ctx.state.summary) : travellingReport(ctx.loan, which);
  const copy = () => { navigator.clipboard?.writeText(packet.text).then(() => setMsg('Copied.')).catch(() => setMsg('Could not copy. Select the text and copy it.')); };
  return (
    <section>
      <div className="row">
        <label>Show <select value={which} onChange={(e) => { setWhich(e.target.value); setMsg(null); }}>
          <option value="return">The return packet</option>
          {ctx.loan.objects.map((o) => <option key={o.number} value={o.number}>Travelling report: {o.number}</option>)}
        </select></label>
        <button onClick={copy}>Copy the text</button>
        {which === 'return' && <button onClick={() => { navigator.clipboard?.writeText(returnCsv(ctx.loan)).then(() => setMsg('Copied as CSV.')).catch(() => setMsg('Could not copy.')); }}>Copy the results as CSV</button>}
        {which === 'return' && <span className="muted">{ctx.loan.status === 'closed' ? 'Written when the loan closed.' : 'Closing the loan writes this packet.'}</span>}
        <button onClick={() => void download(ctx, which).then(setMsg)}>{which === 'return' ? 'Download the packet' : 'Download the report'}</button>
        {msg && <span className="ok" role="status">{msg}</span>}
      </div>
      {ctx.state.summary && (
        <div className="panel">
          <h2>Summary of the return, checked by code</h2>
          <p>{ctx.state.summary}</p>
          <p className="muted">Written by the agent. Every count and every mark named comes from the record.</p>
          {ctx.state.viewer.owner && ctx.loan.status !== 'closed' && <button onClick={() => ctx.send('clearSummary')}>Remove the summary</button>}
        </div>
      )}
      {which === 'return' && <CheckASummary ctx={ctx} />}
      {which === 'return' && ctx.state.viewer.owner && <Attach ctx={ctx} />}
      {which === 'return' && ctx.loan.objects.filter(harmed).map((o) => viewsOf(o).map((v) => <Pictures key={`${o.number}-${v}`} o={o} view={v} />))}
      {which !== 'return' && ctx.loan.objects.filter((o) => o.number === which).map((o) => <Courier key={o.number} o={o} />)}
      <div className="panel paper">
        <h2>{packet.title}</h2>
        {packet.sections.map((s) => (
          <div key={s.heading}><h3>{s.heading}</h3>{s.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
        ))}
      </div>
    </section>
  );
}

/** The check every summary of the agent must pass, for a person to try. Nothing typed here is kept. */
function CheckASummary({ ctx }: { ctx: Ctx }) {
  const [text, setText] = useState('');
  const [reasons, setReasons] = useState<string[] | null>(null);
  const check = () => { const r = checkSummary(text, ctx.loan); setReasons(r.ok ? [] : r.reasons); };
  return (
    <details className="panel checksum">
      <summary>Check a summary before it is saved</summary>
      <p className="muted">A summary from the agent is kept only if its counts, mark numbers, dates and claims agree with the record. Try the same check here. Nothing is saved.</p>
      <textarea aria-label="Summary to check" rows={3} value={text} onChange={(e) => { setText(e.target.value); setReasons(null); }} />
      <div className="row">
        <button disabled={!text.trim()} onClick={check}>Check the summary</button>
        <button className="link" onClick={() => { setText('The chip on HM-007 appeared on the way back. HM-009-n4 is a new crack.'); setReasons(null); }}>Try: a summary that moves the damage and names a mark that is not there</button>
      </div>
      {reasons && (reasons.length === 0 ? <p className="ok" role="status">The check passes this summary.</p>
        : <div className="errline" role="status"><p>The check turns this summary down:</p><ul>{reasons.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
    </details>
  );
}

/** An object that came back with a change or a new mark, shown with both pictures and their marks. */
const harmed = (o: LoanObject) => (o.returnCheck?.newMarks.length ?? 0) > 0 || Object.values(o.returnCheck?.entries ?? {}).some((e) => e.state === 'changed');

function Pictures({ o, view }: { o: LoanObject; view: string }) {
  const dep = o.pictures.find((p) => p.role === 'departure' && viewOf(p) === view);
  const ret = o.pictures.find((p) => p.role === 'return' && viewOf(p) === view);
  if (!dep || !ret) return null;
  const changed = (id: string) => o.returnCheck?.entries[id]?.state === 'changed';
  const old: PicMark[] = o.marks.map((m, i): PicMark => ({ id: m.id, x: m.x, y: m.y, label: String(i + 1), tone: changed(m.id) ? 'changed' : 'old' })).filter((_, i) => o.marks[i].pictureId === dep.id);
  const fresh: PicMark[] = (o.returnCheck?.newMarks ?? []).map((m, i): PicMark => ({ id: m.id, x: m.x, y: m.y, label: `N${i + 1}`, tone: 'new' })).filter((_, i) => o.returnCheck!.newMarks[i].pictureId === ret.id);
  if (!fresh.length && !old.some((m) => m.tone === 'changed')) return null;
  // a changed mark sits at the same spot on the return photo, moved by the line up when there is one
  const al = alignOf(o, view);
  const lined = al ? alignment(al.departure, al.back, ret.height / ret.width, dep.height / dep.width) : null;
  const again = old.filter((m) => m.tone === 'changed').map((m) => (lined ? { ...m, ...inReturnPicture(m, lined, ret.height / ret.width, dep.height / dep.width) } : m));
  return (
    <div className="panel">
      <h2>{o.number}. {o.description}{view === 'Front' ? '' : `, ${view}`}</h2>
      <div className="two">
        <Pic picture={dep} marks={old} caption="At departure" />
        <Pic picture={ret} marks={[...again, ...fresh]} caption="At return: changed and new marks" />
      </div>
    </div>
  );
}

/** The packet with its pictures as one file, put on a work item where people can open and print it. */
function Attach({ ctx }: { ctx: Ctx }) {
  // the work items already opened for marks of this loan
  const made = [...new Set(ctx.loan.objects.flatMap((o) => [...Object.values(o.returnCheck?.entries ?? {}), ...(o.returnCheck?.newMarks ?? [])].map((x) => x.workItem).filter((x): x is string => !!x)))];
  const [key, setKey] = useState(made[0] ?? '');
  const [said, setSaid] = useState('');
  async function attach() {
    const k = key.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(k)) { setSaid('Give a work item key, for example ABC-12.'); return; }
    setSaid('Making the file');
    const photos = await photosOf(ctx);
    const name = `return-packet-${ctx.loan.reference}.html`;
    const body = new FormData();
    body.append('file', new Blob([packetHtml(ctx.loan, photos, ctx.state.summary)], { type: 'text/html' }), name);
    const res = await requestJira(`/rest/api/3/issue/${k}/attachments`, { method: 'POST', headers: { Accept: 'application/json', 'X-Atlassian-Token': 'no-check' }, body }).catch(() => null);
    setSaid(res?.ok ? `Attached ${name} to ${k}.` : `Could not attach it to ${k}. Check the key and that you may add files there.`);
  }
  return (
    <div className="row">
      <label>Keep it with the pictures: attach to work item <input aria-label="Work item for the packet" list="packet-items" placeholder="ABC-12" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      <datalist id="packet-items">{made.map((k) => <option key={k} value={k} />)}</datalist>
      <button disabled={!key.trim()} onClick={() => void attach()}>Attach the packet</button>
      {said && <span className="ok" role="status">{said}</span>}
    </div>
  );
}

/** Every side of the object as it left, with its numbered marks, so nobody reads places as percentages. */
function Courier({ o }: { o: LoanObject }) {
  return (
    <div className="panel">
      <h2>{o.number} as it left</h2>
      <div className="two">
        {viewsOf(o).map((v) => {
          const dep = o.pictures.find((p) => p.role === 'departure' && viewOf(p) === v);
          if (!dep || !(dep.drawing || dep.stored)) return null;
          const marks: PicMark[] = o.marks.map((m, i): PicMark => ({ id: m.id, x: m.x, y: m.y, label: String(i + 1), tone: 'old' })).filter((_, i) => o.marks[i].pictureId === dep.id);
          return <Pic key={v} picture={dep} marks={marks} caption={`${v}: ${o.marks.map((m, i) => (m.pictureId === dep.id ? `${i + 1} ${m.kind}, ${m.sizeMm} mm` : '')).filter(Boolean).join('; ') || 'no marks'}`} />;
        })}
      </div>
    </div>
  );
}

/** The pictures of this loan as data addresses, for a page made in this window. */
async function photosOf(ctx: Ctx): Promise<Record<string, string>> {
  const photos: Record<string, string> = {};
  for (const id of storedPictureIds(ctx.loan)) { const data = await photoData(id); if (data) photos[id] = data; }
  return photos;
}

/** One web page with its pictures, saved by the browser: it opens and prints without this site. */
async function download(ctx: Ctx, which: string): Promise<string> {
  const photos = await photosOf(ctx);
  const html = which === 'return' ? packetHtml(ctx.loan, photos, ctx.state.summary) : travellingHtml(ctx.loan, which, photos);
  const name = which === 'return' ? `return-packet-${ctx.loan.reference}.html` : `travelling-report-${ctx.loan.reference}-${which.replace(/[^A-Za-z0-9-]+/g, '-')}.html`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return `Saved ${name} to your downloads.`;
}
