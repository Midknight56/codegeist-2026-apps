import { useEffect, useState } from 'react';
import { call } from './backend';
import { addObject, currencyCode, addView, editMark, importObjects, IMPORT_COLUMNS, viewOf, viewsOf, editObject, nextMarkId, OVERALL, OVERALL_MEANING, recordCheck, checkMark, removeMark, removeObject, setOverall, MARK_KINDS, SHAPES, STEP_LABEL, type OtherLoan, type Loan, type LoanObject, type Mark, type MarkKind, type Overall } from '@cg/engine-loan-home';
import { Pic, type PicMark } from './Pic';
import { AddPhoto } from './Photo';
import { Journey } from './Journey';
import type { Ctx } from './ctx';

export function ObjectTag({ o, on, onClick }: { o: LoanObject; on?: boolean; onClick?: () => void }) {
  return (
    <button className={on ? 'otag on' : 'otag'} onClick={onClick}>
      <span className="hole" /><span className="no">{o.number}</span><span className="desc">{o.description}</span>
    </button>
  );
}

export function ObjectScreen({ ctx, number, setNumber }: { ctx: Ctx; number: string | null; setNumber: (n: string | null) => void }) {
  const o = ctx.loan.objects.find((x) => x.number === number);
  if (!o) {
    return (
      <section>
        <div className="tags">{ctx.loan.objects.map((x) => <ObjectTag key={x.number} o={x} onClick={() => setNumber(x.number)} />)}</div>
        {ctx.loan.objects.length === 0 && <div className="panel empty"><h2>No objects</h2></div>}
        {ctx.state.viewer.owner && <AddObject ctx={ctx} />}
        {ctx.state.viewer.owner && <ImportList ctx={ctx} />}
      </section>
    );
  }
  return <ObjectDetail key={o.number} ctx={ctx} o={o} back={() => setNumber(null)} />;
}

function AddObject({ ctx }: { ctx: Ctx }) {
  const [number, setNo] = useState('');
  const [description, setDescription] = useState('');
  const [shape, setShape] = useState<string>(SHAPES[0]);
  const [problem, setProblem] = useState('');
  function add() {
    const r = addObject(ctx.loan, { number, description, shape });
    if (!r.ok) { setProblem(r.problem); return; }
    ctx.update(() => r.loan);
    setNo(''); setDescription(''); setProblem('');
  }
  return (
    <div className="panel">
      <h2>Add an object</h2>
      <div className="row">
        <input placeholder="Object number" value={number} onChange={(e) => setNo(e.target.value)} />
        <input className="wide" placeholder="What it is" value={description} onChange={(e) => setDescription(e.target.value)} />
        <label>Drawing <select value={shape} onChange={(e) => setShape(e.target.value)}>{SHAPES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <button className="primary" onClick={add}>Add</button>
      </div>
      {problem && <p className="errline">{problem}.</p>}
    </div>
  );
}

/** A list from a collections system, read in at once. */
function ImportList({ ctx }: { ctx: Ctx }) {
  const [text, setText] = useState('');
  const [said, setSaid] = useState<{ added: number; problems: string[] } | null>(null);
  function read() {
    const r = importObjects(ctx.loan, text);
    if (r.added) ctx.update(() => r.loan);
    setSaid({ added: r.added, problems: r.problems });
    if (r.added) setText('');
  }
  return (
    <div className="panel">
      <h2>Add many from a list</h2>
      <p className="muted">Paste or choose a CSV file, such as an export of your collections system. The first line names the columns. It knows: {IMPORT_COLUMNS}.</p>
      <input type="file" aria-label="List file" accept=".csv,.tsv,.txt" onChange={(e) => { void e.target.files?.[0]?.text().then(setText); }} />
      <textarea rows={4} aria-label="List of objects" placeholder="Number,Description,Crate" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row"><button className="primary" disabled={!text.trim()} onClick={read}>Add from the list</button>{said && <span className="ok">Added {said.added} {said.added === 1 ? 'object' : 'objects'}.</span>}</div>
      {said && said.problems.length > 0 && <ul className="errline">{said.problems.slice(0, 8).map((p) => <li key={p}>{p}.</li>)}</ul>}
    </div>
  );
}

function About({ ctx, o, back }: { ctx: Ctx; o: LoanObject; back: () => void }) {
  const [f, setF] = useState({ description: o.description, h: String(o.sizeMm.h), w: String(o.sizeMm.w), d: String(o.sizeMm.d), crate: o.crate ?? '', value: o.value === undefined ? '' : String(o.value), currency: o.currency ?? '', display: o.needs.display, environment: o.needs.environment, handling: o.needs.handling });
  const [sure, setSure] = useState(false);
  const [saved, setSaved] = useState(false);
  const field = (label: string, key: keyof typeof f, type = 'text') => (
    <label className="field">{label}<input type={type} value={f[key]} onChange={(e) => { setF({ ...f, [key]: e.target.value }); setSaved(false); }} /></label>
  );
  function save() {
    ctx.update((l) => {
      const next = editObject(l, o.number, { ...f, h: Number(f.h), w: Number(f.w), d: Number(f.d) });
      return { ...next, objects: next.objects.map((x) => (x.number === o.number ? { ...x, value: f.value.trim() === '' ? undefined : Number(f.value), currency: currencyCode(f.currency) } : x)) };
    });
    setSaved(true);
  }
  return (
    <div className="panel about">
      <h2>About this object</h2>
      {field('What it is', 'description')}
      <div className="fields">{field('Height in mm', 'h', 'number')}{field('Width in mm', 'w', 'number')}{field('Depth in mm', 'd', 'number')}{field('Crate', 'crate')}{field('Value for insurance', 'value', 'number')}{field('Currency, three letters', 'currency')}</div>
      {field('Display', 'display')}{field('Environment', 'environment')}{field('Handling', 'handling')}
      <div className="row">
        <button className="primary" onClick={save}>Save the object</button>
        {saved && <span className="ok">Saved.</span>}
        {sure
          ? <><button onClick={() => { ctx.update((l) => removeObject(l, o.number)); back(); }}>Yes, remove {o.number} and its marks</button><button onClick={() => setSure(false)}>Keep it</button></>
          : <button onClick={() => setSure(true)}>Remove this object</button>}
      </div>
    </div>
  );
}

function ObjectDetail({ ctx, o, back }: { ctx: Ctx; o: LoanObject; back: () => void }) {
  const owner = ctx.state.viewer.owner;
  const [view, setView] = useState('Front');
  const [newView, setNewView] = useState('');
  const [editing, setEditing] = useState<Mark | null>(null);
  const frame = o.pictures.find((p) => p.role === 'departure' && viewOf(p) === view);
  // a view with no photo yet asks for one, and takes no marks
  const pic = frame && (frame.drawing || frame.stored) ? frame : undefined;
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [kind, setKind] = useState<MarkKind>('scratch');
  const [size, setSize] = useState(10);
  const [note, setNote] = useState('');
  const [checker, setChecker] = useState(ctx.state.viewer.name);
  const [reason, setReason] = useState('Check before it leaves');
  const [errs, setErrs] = useState<string[]>([]);

  const marks: PicMark[] = o.marks.map((m, i): PicMark => ({ id: m.id, x: m.x, y: m.y, label: String(i + 1), tone: 'old' })).filter((_, i) => o.marks[i].pictureId === pic?.id);
  if (draft) marks.push({ id: 'draft', x: draft.x, y: draft.y, label: '+', tone: 'new' });
  const departure = o.checks.find((c) => c.kind === 'departure');

  function save() {
    if (!draft || !pic) return;
    const checkId = departure?.id ?? `${o.number}-cd`;
    const m: Mark = { id: nextMarkId(o.marks.map((x) => x.id), `${o.number}-m`), pictureId: pic.id, x: draft.x, y: draft.y, kind, sizeMm: size, note, checker, date: ctx.today, reason, checkId };
    const faults = checkMark(m);
    if (faults.length) { setErrs(faults); return; }
    setErrs([]);
    ctx.update((l: Loan) => ({
      ...l,
      objects: l.objects.map((x) => x.number !== o.number ? x : {
        ...x, marks: [...x.marks, m],
        checks: x.checks.some((c) => c.id === checkId) ? x.checks : [...x.checks, { id: checkId, kind: 'departure' as const, date: ctx.today, checker, reason, note: '', overall: 'good' as const, pictureIds: [pic.id] }],
      }),
    }));
    setDraft(null); setNote('');
  }

  return (
    <section>
      <button className="link" onClick={back}>All objects</button>
      <div className="head"><div><ObjectTag o={o} on /><p className="muted">{o.sizeMm.h} by {o.sizeMm.w} by {o.sizeMm.d} mm. Crate {o.crate ?? 'not set'}.</p></div></div>
      <div className="two">
        <div>
          <div className="modes">
            {viewsOf(o).map((v) => <button key={v} className={v === view ? 'chip on' : 'chip'} onClick={() => { setView(v); setDraft(null); }}>{v}</button>)}
            {owner && <><input aria-label="Name of another view" placeholder="Back, Base, Detail" value={newView} onChange={(e) => setNewView(e.target.value)} />
              <button disabled={!newView.trim()} onClick={() => { ctx.update((l) => addView(l, o.number, newView)); setNewView(''); }}>Add a view</button></>}
          </div>
          {pic ? <Pic picture={pic} marks={marks} onPlace={owner ? (x, y) => setDraft({ x, y }) : undefined} caption={owner ? `${pic.label}. Click the picture to place a mark.` : pic.label} /> : <div className="panel empty"><h2>Add a picture to place marks</h2></div>}
          <AddPhoto ctx={ctx} number={o.number} role="departure" view={view} />
        </div>
        <div>
          {draft && (
            <div className="panel">
              <h2>New mark</h2>
              <div className="row">
                <label>Kind <select value={kind} onChange={(e) => setKind(e.target.value as MarkKind)}>{MARK_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
                <label>Size in mm <input className="n" type="number" value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
              </div>
              <input className="wide" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="row"><input placeholder="Checker" value={checker} readOnly={!!ctx.state.viewer.name} title={ctx.state.viewer.name ? "The signed in person" : undefined} onChange={(e) => setChecker(e.target.value)} /><input className="wide" placeholder="Reason for the check" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              {errs.length > 0 && <ul className="errline">{errs.map((e) => <li key={e}>{e}.</li>)}</ul>}
              <div className="row"><button className="primary" onClick={save}>Save the mark</button><button onClick={() => setDraft(null)}>Cancel</button></div>
            </div>
          )}
          {owner ? <About ctx={ctx} o={o} back={back} /> : (
            <div className="panel">
              <h2>Needs</h2>
              <p>Display: {o.needs.display}. Environment: {o.needs.environment}. Handling: {o.needs.handling}.</p>
            </div>
          )}
        </div>
      </div>
      {(ctx.loan.status === 'sent' || ctx.loan.status === 'on-loan' || ctx.loan.status === 'extended') && <Journey ctx={ctx} o={o} />}
      <Elsewhere ctx={ctx} number={o.number} use={owner ? (m) => { setKind(m.kind); setSize(m.sizeMm); setNote(m.note); } : undefined} />
      <div className="panel">
        {o.checks.filter((c) => c.kind === 'departure').map((c) => <p key={c.id} className="ok">Checked before it left by {c.checker} on {c.date}.</p>)}
        {departure && (
          <p>
            <label>Overall condition at departure <select disabled={!owner} value={departure.overall} onChange={(e) => ctx.update((l) => setOverall(l, o.number, 'departure', e.target.value as Overall))}>{OVERALL.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
            <span className="muted"> {departure.overall}: {OVERALL_MEANING[departure.overall]}.</span>
          </p>
        )}
        {owner && !departure && (
          <div className="row"><label>Checker <input value={checker} readOnly={!!ctx.state.viewer.name} title={ctx.state.viewer.name ? 'The signed in person' : undefined} onChange={(e) => setChecker(e.target.value)} /></label><button onClick={() => ctx.update((l) => recordCheck(l, o.number, 'departure', checker, ctx.today))}>Record the condition check</button></div>
        )}
        <h2>Marks at departure <span className="count">{o.marks.length}</span></h2>
        {o.marks.length === 0 ? <p className="muted">No marks.</p> : (
          <table className="grid"><thead><tr><th>No</th>{viewsOf(o).length > 1 && <th>View</th>}<th>Kind</th><th>Size</th><th>Note</th><th>Checked by</th><th>Date</th><th>Reason</th><th></th></tr></thead><tbody>
            {o.marks.map((m, i) => (
              <tr key={m.id}><td>{i + 1}</td>{viewsOf(o).length > 1 && <td><button className="link" onClick={() => { const p = o.pictures.find((x) => x.id === m.pictureId); setView(p ? viewOf(p) : 'Front'); setDraft(null); }}>{viewOf(o.pictures.find((x) => x.id === m.pictureId) ?? o.pictures[0])}</button></td>}<td>{m.kind}</td><td>{m.sizeMm} mm</td><td>{m.note}</td><td>{m.checker}</td><td>{m.date}</td><td>{m.reason}</td>
                <td>{owner && !o.returnCheck?.entries[m.id] && <><button className="link" aria-label={`Edit mark ${i + 1}`} onClick={() => setEditing(m)}>Edit</button> <button className="link" aria-label={`Remove mark ${i + 1}`} onClick={() => ctx.update((l) => removeMark(l, o.number, m.id))}>Remove</button></>}</td></tr>
            ))}
          </tbody></table>
        )}
        {editing && (
          <div className="row">
            <label>Kind <select aria-label="Kind of the mark" value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as MarkKind })}>{MARK_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>Size in mm <input className="n" aria-label="Size of the mark" type="number" value={editing.sizeMm} onChange={(e) => setEditing({ ...editing, sizeMm: Number(e.target.value) })} /></label>
            <input className="wide" aria-label="Note of the mark" value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} />
            <button className="primary" onClick={() => { ctx.update((l) => editMark(l, o.number, editing.id, editing)); setEditing(null); }}>Save the change</button>
            <button onClick={() => setEditing(null)}>Cancel</button>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The marks other loans recorded for this object. Nothing is copied by itself: the checker takes a mark's kind, size
 * and note, then clicks the place where they see it on this loan's picture.
 */
function Elsewhere({ ctx, number, use }: { ctx: Ctx; number: string; use?: (m: OtherLoan['marks'][number]) => void }) {
  const [loans, setLoans] = useState<OtherLoan[]>([]);
  const [taken, setTaken] = useState('');
  useEffect(() => {
    let here = true;
    void call<{ loans?: OtherLoan[] }>('objectHistory', { ref: ctx.loan.reference, number }).then((r) => { if (here) setLoans(r?.loans ?? []); }).catch(() => undefined);
    return () => { here = false; };
  }, [ctx.loan.reference, number]);
  if (!loans.length) return null;
  return (
    <div className="panel">
      <h2>This object on other loans</h2>
      {loans.map((l) => (
        <div key={l.reference}>
          <p>{l.reference}{l.borrower ? `, ${l.borrower}` : ''}. {STEP_LABEL[l.step]} since {l.since}. {l.marks.length === 1 ? '1 mark' : `${l.marks.length} marks`}.</p>
          <ul>
            {l.marks.map((m) => (
              <li key={m.id}>
                {m.kind}, {m.sizeMm} mm. {m.note}{m.atReturn ? ' (found when it came back)' : ''}
                {' '}{use && <button className="link" aria-label={`Use ${m.id} of ${l.reference}`} onClick={() => { use(m); setTaken(m.id); }}>Use for a new mark</button>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {taken && <p className="ok" role="status">Now click the picture where you see it. The kind, size and note are filled in.</p>}
    </div>
  );
}
