import { useEffect, useRef, useState } from 'react';
import { alignment, alignOf, withAlign, answerConservator, editMark, viewOf, viewsOf, checkMark, countLoan, decideChanged, decideNewMark, followUpOf, inReturnPicture, MARK_KINDS, nextMarkId, pendingConservator, recordCheck, removeMark, setMarkState, type Decision, type Loan, type LoanObject, type MarkKind, type MarkState, type NewMark, type Point } from '@cg/engine-loan-home';
import { router } from '@forge/bridge';
import { call } from './backend';
import { ObjectTag } from './ObjectScreen';
import { Journey } from './Journey';
import { Pic, type PicMark } from './Pic';
import { AddPhoto } from './Photo';
import type { Ctx } from './ctx';

const STATE_LABEL: Record<MarkState, string> = { 'as-before': 'As before', changed: 'Changed', 'not-yet-seen': 'Not yet seen' };
const DECISION_LABEL: Record<Decision, string> = { 'missed-at-departure': 'Missed at departure', 'happened-on-loan': 'Happened on loan: borrower told', 'ask-conservator': 'Ask a conservator' };
const FOLLOW: Record<string, string> = {
  'tell-the-borrower': 'Tell the borrower at once and send a full report.',
  'open-a-work-item': 'Open a work item for it below.',
  'open-a-work-item-for-the-conservator': 'Open a work item for the conservator below. The loan stays open.',
};

function objectOpen(o: LoanObject): number {
  let n = 0;
  for (const m of o.marks) { const e = o.returnCheck?.entries[m.id]; if (!e || e.state === 'not-yet-seen' || (e.state === 'changed' && !e.decision)) n++; }
  for (const m of o.returnCheck?.newMarks ?? []) if (!m.decision) n++;
  return n;
}

/** Every object of a loan as its tag. Once the loan is home each tag says what is still open on it. */
export function ReturnTags({ loan, pick, home = true }: { loan: Loan; pick: (number: string) => void; home?: boolean }) {
  return (
    <div className="tags">
      {loan.objects.map((x) => {
        const open = objectOpen(x);
        return <div key={x.number} className="tagwrap"><ObjectTag o={x} onClick={() => pick(x.number)} />{home && <span className={open ? 'badge warn' : 'badge ok'}>{open ? `${open} open` : 'done'}</span>}</div>;
      })}
    </div>
  );
}

export function ReturnScreen({ ctx, number, setNumber }: { ctx: Ctx; number: string | null; setNumber: (n: string | null) => void }) {
  const c = countLoan(ctx.loan);
  const o = ctx.loan.objects.find((x) => x.number === number);
  if (!o) {
    return (
      <section>
        <p className="bignum">{c.line}</p>
        <ReturnTags loan={ctx.loan} pick={setNumber} />
      </section>
    );
  }
  // the next object with something still open, going round the list from this one
  const at = ctx.loan.objects.indexOf(o);
  const next = [...ctx.loan.objects.slice(at + 1), ...ctx.loan.objects.slice(0, at)].find((x) => objectOpen(x) > 0);
  return <Detail key={o.number} ctx={ctx} o={o} back={() => setNumber(null)} next={next ? { number: next.number, go: () => setNumber(next.number) } : undefined} />;
}

interface Project { key: string; name: string }

/** The conservator's answer decides the mark. Their words are kept with it. */
function Conservator({ ctx, number, markId, by, answer, item }: { ctx: Ctx; number: string; markId: string; by: string; answer?: string; item?: string }) {
  const [words, setWords] = useState('');
  const fromItem = () => call<{ comment: string | null }>('workItemStatus', { key: item }).then((r) => setWords(r.comment ?? '')).catch(() => undefined);
  if (answer) return <p className="ok">The conservator said: "{answer}"</p>;
  if (!ctx.state.viewer.owner) return null;
  const say = (d: 'missed-at-departure' | 'happened-on-loan') => ctx.update((l) => answerConservator(l, number, markId, d, words, by, ctx.today));
  return (
    <div className="row">
      <input aria-label="What the conservator said" placeholder="What the conservator said" value={words} onChange={(e) => setWords(e.target.value)} />
      {item && <button onClick={() => void fromItem()}>Take the last comment of {item}</button>}
      <button disabled={!words.trim() || !by.trim()} onClick={() => say('missed-at-departure')}>It was there before</button>
      <button disabled={!words.trim() || !by.trim()} onClick={() => say('happened-on-loan')}>It happened on loan</button>
    </div>
  );
}

/** A decision that asks for follow up becomes a Jira work item in a project the person picks. */
function WorkItem({ ctx, number, markId, made, projects, project, setProject }: { ctx: Ctx; number: string; markId: string; made?: string; projects: Project[]; project: string; setProject: (k: string) => void }) {
  if (made) return <Made k={made} />;
  if (!ctx.state.viewer.owner) return null;
  return (
    <div className="row">
      <select aria-label="Project for the work item" value={project} onChange={(e) => setProject(e.target.value)}>
        <option value="">Project for the work item</option>
        {projects.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
      </select>
      <button disabled={!project} onClick={() => void ctx.send('openFollowUp', { number, markId, projectKey: project })}>Open a work item</button>
    </div>
  );
}

function Made({ k }: { k: string }) {
  const [status, setStatus] = useState<string | null>(null);
  const check = () => call<{ status: string | null }>('workItemStatus', { key: k }).then((r) => setStatus(r.status ?? 'not readable')).catch(() => setStatus('not readable'));
  return <p className="ok">Work item <button className="link" onClick={() => void router.open(`/browse/${k}`)}>{k}</button>. {status ? `It is ${status}.` : <button className="link" onClick={() => void check()}>Where does it stand?</button>}</p>;
}

function Detail({ ctx, o, back, next }: { ctx: Ctx; o: LoanObject; back: () => void; next?: { number: string; go: () => void } }) {
  const owner = ctx.state.viewer.owner;
  const [view, setView] = useState('Front');
  const [editing, setEditing] = useState<NewMark | null>(null);
  const frames = [o.pictures.find((p) => p.role === 'departure' && viewOf(p) === view), o.pictures.find((p) => p.role === 'return' && viewOf(p) === view)];
  // marks go only on a picture that is there
  const [dep, ret] = frames.map((p) => (p && (p.drawing || p.stored) ? p : undefined));
  const [mode, setMode] = useState<'side' | 'slider' | 'flick'>('side');
  const [slider, setSlider] = useState(50);
  const [flick, setFlick] = useState(false);
  const [auto, setAuto] = useState(false);
  const [by, setBy] = useState(ctx.state.viewer.name);
  const [nameless, setNameless] = useState(false);
  const [follow, setFollow] = useState<string[]>([]);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [kind, setKind] = useState<MarkKind>('chip');
  const [size, setSize] = useState(5);
  const [note, setNote] = useState('');
  const [errs, setErrs] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState('');
  // two points on each picture, clicked in turn: departure, return, departure, return
  const [points, setPoints] = useState<Point[] | null>(null);
  const [lineError, setLineError] = useState('');
  const aspect = (p: { width: number; height: number }) => p.height / p.width;
  // each view keeps its own line up
  const al = alignOf(o, view);
  const lined = al && dep && ret ? alignment(al.departure, al.back, aspect(ret), aspect(dep)) : null;
  const lay: React.CSSProperties | undefined = lined
    ? { transformOrigin: '0 0', height: 'auto', transform: `translate(${lined.shiftX * 100}%, ${lined.shiftY * 100}%) rotate(${lined.turn}rad) scale(${lined.scale})` }
    : undefined;
  const saveAlign = (value: LoanObject['align']) => ctx.update((l) => ({ ...l, objects: l.objects.map((x) => (x.number === o.number ? withAlign(x, view, value) : x)) }));
  function point(side: 'departure' | 'return', x: number, y: number) {
    if (!points || !dep || !ret) return;
    if ((points.length % 2 === 0) !== (side === 'departure')) return;
    const all = [...points, { x, y }];
    if (all.length < 4) { setPoints(all); return; }
    const value = { departure: [all[0], all[2]] as [Point, Point], back: [all[1], all[3]] as [Point, Point] };
    setPoints(null);
    if (!alignment(value.departure, value.back, aspect(ret), aspect(dep))) { setLineError('The two points are too close. Pick two points far apart'); return; }
    setLineError('');
    saveAlign(value);
    setMode('slider');
  }
  const asked = points ? `Click point ${Math.floor(points.length / 2) + 1} on the picture ${points.length % 2 === 0 ? 'at departure' : 'at return'}.` : '';
  const pointMarks = (side: 0 | 1): PicMark[] => (points ?? []).filter((_, i) => i % 2 === side).map((p, i) => ({ id: `point-${side}-${i}`, x: p.x, y: p.y, label: 'ABC'[i], tone: 'new' }));
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setFlick((f) => !f), 700);
    return () => clearInterval(t);
  }, [auto]);

  const rc = o.returnCheck;
  const needsItem = (d?: Decision) => d === 'happened-on-loan' || d === 'ask-conservator';
  const wantsProjects = owner && (Object.values(rc?.entries ?? {}).some((e) => needsItem(e.decision) && !e.workItem) || (rc?.newMarks ?? []).some((m) => needsItem(m.decision) && !m.workItem));
  useEffect(() => {
    if (wantsProjects && !projects.length) call<{ projects: Project[] }>('getProjects').then((r) => setProjects(r.projects ?? [])).catch(() => setProjects([]));
  }, [wantsProjects, projects.length]);

  const stateOf = (id: string): MarkState => rc?.entries[id]?.state ?? 'not-yet-seen';
  const here = (id: string) => (p: { pictureId: string }) => p.pictureId === id;
  const depMarks: PicMark[] = o.marks.map((m, i): PicMark => ({ id: m.id, x: m.x, y: m.y, label: String(i + 1), tone: 'old' })).filter((_, i) => here(dep?.id ?? '')(o.marks[i]));
  // an old mark sits at its place on the departure photo; on a lined up return photo the same spot is elsewhere
  const onReturn = (p: Point): Point => (lined && dep && ret ? inReturnPicture(p, lined, aspect(ret), aspect(dep)) : p);
  const retMarks: PicMark[] = [
    ...o.marks.map((m, i): PicMark => ({ id: m.id, ...onReturn({ x: m.x, y: m.y }), label: String(i + 1), tone: stateOf(m.id) === 'changed' ? 'changed' : stateOf(m.id) === 'as-before' ? 'ghost' : 'old' })).filter((_, i) => here(dep?.id ?? '')(o.marks[i])),
    ...(rc?.newMarks ?? []).map((m, i): PicMark => ({ id: m.id, x: m.x, y: m.y, label: `N${i + 1}`, tone: 'new' })).filter((_, i) => here(ret?.id ?? '')(rc!.newMarks[i])),
    ...(draft ? [{ id: 'draft', x: draft.x, y: draft.y, label: '+', tone: 'new' as const }] : []),
  ];

  /** every tick and decision carries a name */
  const named = () => { setNameless(!by.trim()); return !!by.trim(); };
  const apply = (fn: (l: Loan) => Loan) => ctx.update(fn);
  const setState = (id: string, s: MarkState) => { if (named()) apply((l) => setMarkState(l, o.number, id, s, by, ctx.today)); };
  const decideOld = (id: string, d: Decision | '') => {
    if (!d || !named()) return;
    apply((l) => decideChanged(l, o.number, id, d, by, ctx.today).loan);
    setFollow(followUpOf(d).map((f) => FOLLOW[f]));
  };
  const decideNew = (id: string, d: Decision | '') => {
    if (!d || !named()) return;
    apply((l) => decideNewMark(l, o.number, id, d, by, ctx.today).loan);
    setFollow(followUpOf(d).map((f) => FOLLOW[f]));
  };
  // one press for the marks nobody has looked at yet; a mark that changed, and every new mark, still needs a person's decision
  const unseen = o.marks.filter((m) => stateOf(m.id) === 'not-yet-seen');
  const tickAll = () => { if (named()) apply((l) => unseen.reduce((acc, m) => setMarkState(acc, o.number, m.id, 'as-before', by, ctx.today), l)); };
  // every open mark of this object decided the same way, in one press, by the signed in person
  const [bulk, setBulk] = useState<Decision | ''>('');
  const openNew = (rc?.newMarks ?? []).filter((m) => !m.decision);
  const openOld = o.marks.filter((m) => rc?.entries[m.id]?.state === 'changed' && !rc?.entries[m.id]?.decision);
  const openCount = openNew.length + openOld.length;
  const decideAll = () => {
    if (!bulk || !named()) return;
    apply((l) => {
      let next = openOld.reduce((acc, m) => decideChanged(acc, o.number, m.id, bulk, by, ctx.today).loan, l);
      next = openNew.reduce((acc, m) => decideNewMark(acc, o.number, m.id, bulk, by, ctx.today).loan, next);
      return next;
    });
    setBulk('');
  };
  const place = owner ? (x: number, y: number) => setDraft({ x, y }) : undefined;

  function addNew() {
    if (!draft || !ret || !named()) return;
    const id = nextMarkId((rc?.newMarks ?? []).map((x) => x.id), `${o.number}-n`);
    const m: NewMark = { id, pictureId: ret.id, x: draft.x, y: draft.y, kind, sizeMm: size, note, checker: by, date: ctx.today, reason: 'Check at return', checkId: `${o.number}-cr` };
    const f = checkMark(m);
    if (f.length) { setErrs(f); return; }
    setErrs([]);
    apply((l) => ({
      ...l,
      objects: l.objects.map((x) => x.number !== o.number ? x : { ...x, returnCheck: { checker: x.returnCheck?.checker ?? by, date: x.returnCheck?.date ?? ctx.today, entries: x.returnCheck?.entries ?? {}, newMarks: [...(x.returnCheck?.newMarks ?? []), m] } }),
    }));
    setDraft(null); setNote('');
  }

  const open = objectOpen(o);
  // old marks fold away once every one is ticked and decided: the open work is the new marks above
  const oldOpen = o.marks.some((m) => { const e = rc?.entries[m.id]; return !e || e.state === 'not-yet-seen' || (e.state === 'changed' && !e.decision); });
  const asking = pendingConservator({ ...ctx.loan, objects: [o] });
  const views = viewsOf(o);
  /** the view a mark sits on; pressing it shows that picture */
  const onView = (pictureId: string) => { const p = o.pictures.find((x) => x.id === pictureId); const v = p ? viewOf(p) : 'Front'; return <td><button className="link" onClick={() => { setView(v); setDraft(null); setPoints(null); }}>{v}</button></td>; };
  const item = { ctx, number: o.number, projects, project, setProject };
  return (
    <section>
      <div className="row"><button className="link" onClick={back}>All objects</button>{next && <button className={draft || editing ? '' : 'primary'} onClick={next.go}>Next open object: {next.number}</button>}</div>
      <div className="head">
        <div><ObjectTag o={o} on /><p className="muted">{open === 0 ? (asking ? `Every mark of this object is ticked and decided. ${asking} ${asking === 1 ? 'waits' : 'wait'} for a conservator.` : 'Every mark of this object is accounted for.') : `${open} ${open === 1 ? 'mark is' : 'marks are'} not yet accounted for on this object.`}</p></div>
        <div className="row">
          <label>Checker {ctx.state.viewer.name ? <input value={by} readOnly title="The signed in person" /> : <input value={by} disabled={!owner} onChange={(e) => { setBy(e.target.value); setNameless(false); }} />}</label>
        </div>
      </div>
      {nameless && <p className="errline">Write the checker's name first. Every tick and decision carries a name.</p>}

      {rc?.date ? <p className="ok">Return check by {rc.checker} on {rc.date}.</p> : owner && (
        <div className="row"><button onClick={() => { if (named()) ctx.update((l) => recordCheck(l, o.number, 'return', by, ctx.today)); }}>Record the return check</button></div>
      )}

      <div className="modes">
        {viewsOf(o).length > 1 && <><span className="muted">Picture</span>{viewsOf(o).map((v) => <button key={v} className={v === view ? 'chip on' : 'chip'} onClick={() => { setView(v); setDraft(null); setPoints(null); }}>{v}</button>)}<span className="muted sep">|</span></>}
        <span className="muted">Compare as</span>
        {(['side', 'slider', 'flick'] as const).map((m) => <button key={m} className={mode === m ? 'chip on' : 'chip'} onClick={() => setMode(m)}>{m === 'side' ? 'Side by side' : m === 'slider' ? 'Slider' : 'Flick'}</button>)}
      </div>
      {view !== 'Front' && (!dep || !ret) && <p className="muted">This view needs its photo before it left, added under Objects, and its photo on return, added here.</p>}
      <details className="fold more" open={!!points || !dep || !ret}>
        <summary>More: add a photograph, line up the pictures</summary>
        {dep && ret && owner && (
          <div className="modes">
            <span className="muted">Line up</span>
            {points
              ? <><strong>{asked}</strong><button onClick={() => setPoints(null)}>Cancel</button></>
              : <button onClick={() => { setPoints([]); setMode('side'); setDraft(null); setLineError(''); }}>Line up the pictures</button>}
            {al && !points && <button onClick={() => saveAlign(undefined)}>Undo the line up</button>}
            {lineError && <span className="errline">{lineError}.</span>}
          </div>
        )}
        <AddPhoto ctx={ctx} number={o.number} role="return" view={view} />
      </details>

      {dep && ret && mode === 'side' && (
        <div className="two">
          <Pic picture={dep} marks={[...depMarks, ...pointMarks(0)]} onPlace={points ? (x, y) => point('departure', x, y) : undefined} caption="At departure" />
          <Pic picture={ret} marks={[...retMarks, ...pointMarks(1)]} onPlace={points ? (x, y) => point('return', x, y) : place} caption={points || !owner ? 'At return' : 'At return. Click to add a new mark.'} />
        </div>
      )}
      {dep && ret && mode === 'slider' && (
        <div className="slide">
          <div className="stack">
            <Pic picture={dep} marks={depMarks} />
            <div className="over" style={{ clipPath: `inset(0 0 0 ${slider}%)` }}><Pic picture={ret} marks={retMarks} lay={lay} onPlace={place} /></div>
            <span className="cut" style={{ left: `${slider}%` }} />
            <span className="side left">At departure</span>
            <span className="side right">At return</span>
          </div>
          <input type="range" min={0} max={100} value={slider} onChange={(e) => setSlider(Number(e.target.value))} aria-label="Slider between the two pictures" />
          <p className="muted">Left of the line you see the object as it left, right of it at return. Move the line to compare.</p>
        </div>
      )}
      {dep && ret && mode === 'flick' && (
        <div className="slide">
          <div className="stack">
            <div style={{ visibility: flick ? 'hidden' : 'visible' }}><Pic picture={dep} marks={depMarks} /></div>
            {flick && <div className="over"><Pic picture={ret} marks={retMarks} lay={lay} onPlace={place} /></div>}
          </div>
          <p className="muted">{flick ? 'At return' : 'At departure'}</p>
          <div className="row"><button onClick={() => setFlick(!flick)}>Switch picture</button><label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Flick by itself</label></div>
        </div>
      )}

      {draft && (
        <div className="panel">
          <h2>New mark at return</h2>
          <div className="row">
            <label>Kind <select value={kind} onChange={(e) => setKind(e.target.value as MarkKind)}>{MARK_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>Size in mm <input className="n" type="number" value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
            <input className="wide" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {errs.length > 0 && <ul className="errline">{errs.map((e) => <li key={e}>{e}.</li>)}</ul>}
          <div className="row"><button className="primary" onClick={addNew}>Save the new mark</button><button onClick={() => setDraft(null)}>Cancel</button></div>
        </div>
      )}

      {owner && openCount >= 2 && (
        <div className="row">
          <label>Decide the open marks as <select aria-label="Decide the open marks as" value={bulk} onChange={(e) => setBulk(e.target.value as Decision | '')}>
            <option value="">Choose</option>
            {(Object.keys(DECISION_LABEL) as Decision[]).map((d) => <option key={d} value={d}>{DECISION_LABEL[d]}</option>)}
          </select></label>
          <button disabled={!bulk} onClick={decideAll}>Decide the {openCount} open marks</button>
          <span className="muted">One choice for all of them. Decide one by one when they differ.</span>
        </div>
      )}
      <div className="panel">
        <h2>New marks <span className="count">{rc?.newMarks.length ?? 0}</span></h2>
        {!rc || rc.newMarks.length === 0 ? <p className="muted">No new marks on this object.</p> : (
          <table className="grid"><thead><tr><th>No</th>{views.length > 1 && <th>View</th>}<th>Mark</th><th>One decision</th></tr></thead><tbody>
            {rc.newMarks.map((m, i) => (
              <tr key={m.id} className={m.decision ? '' : 'unseen'}>
                <td>N{i + 1}</td>
                {views.length > 1 && onView(m.pictureId)}
                <td>{m.kind}, {m.sizeMm} mm. {m.note}{owner && !m.decision && <> <button className="link" aria-label={`Edit mark N${i + 1}`} onClick={() => setEditing(m)}>Edit</button> <button className="link" aria-label={`Remove mark N${i + 1}`} onClick={() => apply((l) => removeMark(l, o.number, m.id))}>Remove</button></>}</td>
                <td><DecisionSelect disabled={!owner} value={m.decision} onChange={(d) => decideNew(m.id, d)} />{m.decidedBy && <span className="muted"> {m.decidedBy}, {m.decidedOn}</span>}{needsItem(m.decision) && <WorkItem {...item} markId={m.id} made={m.workItem} />}{(m.decision === 'ask-conservator' || m.answer) && <Conservator ctx={ctx} number={o.number} markId={m.id} by={by} answer={m.answer} item={m.workItem} />}</td>
              </tr>
            ))}
          </tbody></table>
        )}
        {editing && (
          <div className="row">
            <label>Kind <select aria-label="Kind of the new mark" value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as MarkKind })}>{MARK_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>Size in mm <input className="n" aria-label="Size of the new mark" type="number" value={editing.sizeMm} onChange={(e) => setEditing({ ...editing, sizeMm: Number(e.target.value) })} /></label>
            <input className="wide" aria-label="Note of the new mark" value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} />
            <button className="primary" onClick={() => { apply((l) => editMark(l, o.number, editing.id, editing)); setEditing(null); }}>Save the change</button>
            <button onClick={() => setEditing(null)}>Cancel</button>
          </div>
        )}
        {follow.length > 0 && <p className="ok">{follow.join(' ')}</p>}
      </div>
      <Fold title="Old marks" count={o.marks.length} open={o.marks.length === 0 || oldOpen}>
        {owner && unseen.length > 0 && <p><button onClick={tickAll}>Confirm the {unseen.length} old {unseen.length === 1 ? 'mark' : 'marks'} nobody has looked at {unseen.length === 1 ? 'is' : 'are'} unchanged</button> <span className="muted">Press it only when the object looks as it did. A mark that changed is ticked by hand.</span></p>}
        {o.marks.length === 0 ? <p className="muted">No marks at departure.</p> : (
          <table className="grid"><thead><tr><th>No</th>{views.length > 1 && <th>View</th>}<th>Mark</th><th>At return</th><th>Decision for a changed mark</th></tr></thead><tbody>
            {o.marks.map((m, i) => {
              const e = rc?.entries[m.id];
              return (
                <tr key={m.id} className={stateOf(m.id) === 'not-yet-seen' ? 'unseen' : ''}>
                  <td>{i + 1}</td>
                  {views.length > 1 && onView(m.pictureId)}
                  <td>{m.kind}, {m.sizeMm} mm. {m.note}</td>
                  <td><KeySafeSelect disabled={!owner} value={stateOf(m.id)} onPick={(v) => setState(m.id, v as MarkState)}>{(Object.keys(STATE_LABEL) as MarkState[]).map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}</KeySafeSelect></td>
                  <td>{stateOf(m.id) === 'changed'
                    ? <><DecisionSelect disabled={!owner} value={e?.decision} onChange={(d) => decideOld(m.id, d)} />{needsItem(e?.decision) && <WorkItem {...item} markId={m.id} made={e?.workItem} />}{(e?.decision === 'ask-conservator' || e?.answer) && <Conservator ctx={ctx} number={o.number} markId={m.id} by={by} answer={e?.answer} item={e?.workItem} />}</>
                    : <span className="muted">none needed</span>}</td>
                </tr>
              );
            })}
          </tbody></table>
        )}
      </Fold>

      <Journey ctx={ctx} o={o} />
    </section>
  );
}

/** A panel that starts open or folded and then stays as the person leaves it. */
function Fold({ title, count, open, children }: { title: string; count: number; open: boolean; children: React.ReactNode }) {
  const [start] = useState(open);
  return (
    <details className="panel fold" open={start}>
      <summary><h2>{title} <span className="count">{count}</span></h2>{!start && <span className="muted">all ticked and decided</span>}</summary>
      {children}
    </details>
  );
}

/**
 * A list that saves a choice a person has made, not each step on the way to it. Arrow keys only move through the list; Enter or
 * leaving the list saves the one showing. A pick with the mouse saves at once.
 */
function KeySafeSelect({ value, onPick, disabled, children }: { value: string; onPick: (v: string) => void; disabled?: boolean; children: React.ReactNode }) {
  const [held, setHeld] = useState<string | null>(null);
  const keyed = useRef(false);
  const commit = () => { keyed.current = false; if (held !== null) { const v = held; setHeld(null); onPick(v); } };
  return (
    <select
      disabled={disabled} value={held ?? value}
      onPointerDown={() => { keyed.current = false; }}
      onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') keyed.current = true; else if (e.key === 'Enter') commit(); }}
      onBlur={commit}
      onChange={(e) => { if (keyed.current) setHeld(e.target.value); else onPick(e.target.value); }}
    >{children}</select>
  );
}

function DecisionSelect({ value, onChange, disabled }: { value: Decision | undefined; onChange: (d: Decision | '') => void; disabled?: boolean }) {
  return (
    <KeySafeSelect disabled={disabled} value={value ?? ''} onPick={(v) => onChange(v as Decision | '')}>
      <option value="">Decide</option>
      {(Object.keys(DECISION_LABEL) as Decision[]).map((d) => <option key={d} value={d}>{DECISION_LABEL[d]}</option>)}
    </KeySafeSelect>
  );
}
