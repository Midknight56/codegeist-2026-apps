import { useState } from 'react';
import { router } from '@forge/bridge';
import { closeLoan, countLoan, damageByStretch, dueItems, endLine, gateNeeds, pendingConservator, STEPS, STEP_LABEL, type DueItem, openLine, type Loan } from '@cg/engine-loan-home';
import { call } from './backend';
import type { Ctx } from './ctx';
import { ReturnTags } from './ReturnScreen';

export function Board({ ctx }: { ctx: Ctx }) {
  const { loan, config, today } = ctx;
  const c = countLoan(loan);
  const owner = ctx.state.viewer.owner;
  // the open loan's card counts from the loan on screen, so it never lags behind a change just made
  const loans = ctx.state.loans.map((l) => (l.reference === loan.reference ? { ...l, borrower: loan.borrower, reason: loan.reason, status: loan.status, line: endLine(loan, today), open: c.unaccounted } : l));
  const at = STEPS.indexOf(loan.status);
  const [find, setFind] = useState('');
  const [current, setCurrent] = useState(false);
  const wanted = find.trim().toLowerCase();
  // the loan on screen is always shown; the others as asked
  const shown = loans.filter((l) => l.reference === loan.reference || ((!current || l.status !== 'closed') && (!wanted || `${l.reference} ${l.borrower} ${l.reason}`.toLowerCase().includes(wanted))));
  const due = loans.flatMap((l) => (l.reference === loan.reference ? dueItems(loan, today, config.leadDays) : l.due ?? []).map((d) => ({ ...d, ref: l.reference }))).sort((a, b) => a.date.localeCompare(b.date));
  const ready = loan.status === 'returned' && c.unaccounted === 0;
  // a single loan needs no columns: its card lies across the screen under the line of steps
  const alone = loans.length === 1;
  const card = (l: (typeof loans)[number]) => (
    <button key={l.reference} className={l.reference === loan.reference && !alone ? 'card active' : 'card'} aria-pressed={l.reference === loan.reference} onClick={() => ctx.open(l.reference, l.reference === loan.reference ? 'loan' : 'board')}>
      <span className="tag">{l.reference}</span>
      {l.borrower && <strong>To {l.borrower}</strong>}
      <span className="muted">{l.reason}</span>
      <span className="muted">{l.line}</span>
      {l.open > 0 && l.status === 'returned' && <span className="muted">{l.open} to account for</span>}
    </button>
  );
  // the step for a loan that runs over is drawn only when a loan on the board has used it
  const extended = (!!loan.extension && at >= STEPS.indexOf('extended')) || shown.some((l) => l.status === 'extended');
  const steps = STEPS.filter((s) => s !== 'extended' || extended);
  const home = loan.status === 'returned' || loan.status === 'closed';
  const needs = ready ? gateNeeds(loan, 'closed', config, today) : [];
  const close = () => { const r = closeLoan(loan, config, today); if (r.ok) ctx.update(() => r.loan); else ctx.go('loan'); };
  return (
    <section>
      {loans.length > 1 && <p className="muted">Loan {loan.reference}. Press another card to see it here, or the marked card to open its file. <button className="link" onClick={() => ctx.go('loan')}>Open the file</button></p>}
      {loans.length > 1 && (
        <div className="row">
          <label>Find a loan <input aria-label="Find a loan" placeholder="Number, borrower or reason" value={find} onChange={(e) => setFind(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={current} onChange={(e) => setCurrent(e.target.checked)} />Hide closed loans</label>
          {shown.length !== loans.length && <span className="muted">{shown.length} of {loans.length} loans</span>}
        </div>
      )}
      {loan.objects.length
        ? <p className="bignum">{c.line}</p>
        : (
          <div className="panel empty">
            <h2>This loan has no objects yet</h2>
            <p>Add them one at a time, or paste a list.</p>
            {ctx.state.viewer.owner && <button className="primary" onClick={() => ctx.go('object')}>Add objects</button>}
          </div>
        )}
      <div className={alone ? 'steps line' : 'steps'} style={{ '--cols': steps.map((s) => (!alone && shown.some((l) => l.status === s) ? 'minmax(0, 2.4fr)' : 'minmax(0, 1fr)')).join(' ') } as React.CSSProperties}>
        {steps.map((s) => (
          <div key={s} className={s === loan.status ? 'col on' : STEPS.indexOf(s) < at ? 'col done' : 'col'}>
            <h3>{STEP_LABEL[s]}</h3>
            {!alone && shown.filter((l) => l.status === s).map(card)}
          </div>
        ))}
      </div>
      {alone && <div className="alone">{shown.map(card)}</div>}
      {extended && <p className="muted">Extended: a loan that runs past its first end date.</p>}
      {c.unaccounted > 0 && loan.status === 'returned' && (
        <div className="panel warn"><h2>It cannot close yet</h2><p>{c.unaccounted} {c.unaccounted === 1 ? 'mark is' : 'marks are'} not accounted for. By object: {openLine(loan)}.</p><button className="primary" onClick={() => ctx.go('return')}>Open the return check</button></div>
      )}
      {ready && (
        <div className="panel good">
          <h2>{needs.length ? 'Almost ready to close' : 'Ready to close'}</h2>
          <p>{needs.length ? `${pendingConservator(loan) ? 'Every mark is ticked and decided.' : 'Every mark is accounted for.'} Still needed: ${needs.join('; ')}.` : 'Every mark is accounted for. Closing writes the return packet.'}</p>
          {owner && (needs.length
            ? <button className="primary" onClick={() => ctx.go('loan')}>Open the loan file</button>
            : <button className="primary" onClick={close}>Close the loan</button>)}
        </div>
      )}
      {home && <Stretches loan={loan} />}
      {loan.objects.length > 0 && (
        <div className="panel onboard">
          <h2>{loan.objects.length === 1 ? 'The object' : `The ${loan.objects.length} objects`} of {loan.reference}</h2>
          <ReturnTags loan={loan} home={home} pick={(n) => ctx.go(home ? 'return' : 'object', n)} />
        </div>
      )}
      {due.length > 0 && <Dates ctx={ctx} due={due} />}
      {owner && <div className="row"><button onClick={() => void ctx.send('startEmpty').then(() => ctx.go('loan'))}>Start another loan</button></div>}
    </section>
  );
}

/** Where on the journey the damage of this loan happened, the busiest stretch first. */
function Stretches({ loan }: { loan: Loan }) {
  const by = damageByStretch(loan);
  if (!by.length) return null;
  const most = by[0].marks.length;
  const total = by.reduce((n, x) => n + x.marks.length, 0);
  return (
    <div className="panel stretches">
      <h2>Where the damage happened <span className="count">{total} {total === 1 ? 'mark' : 'marks'}</span></h2>
      <p className="muted">New or changed marks at return, by the stretch of the journey they appeared in. A longer bar is more marks.</p>
      {by.map((x) => (
        <div key={x.where} className="stretch">
          <span>{x.where[0].toUpperCase() + x.where.slice(1)}</span>
          <span className="bar"><span style={{ width: `${(x.marks.length / most) * 100}%` }} /></span>
          <span>{x.marks.length} {x.marks.length === 1 ? 'mark' : 'marks'}: {x.marks.join('; ')}</span>
        </div>
      ))}
    </div>
  );
}

/** The dates that matter of every loan. A date can become a work item, so somebody is told. */
function Dates({ ctx, due }: { ctx: Ctx; due: (DueItem & { ref: string })[] }) {
  const [projects, setProjects] = useState<{ key: string; name: string }[] | null>(null);
  const [project, setProject] = useState('');
  const made = ctx.state.dueItems ?? {};
  const many = ctx.state.loans.length > 1;
  const readProjects = () => { if (!projects) call<{ projects: { key: string; name: string }[] }>('getProjects').then((r) => setProjects(r.projects ?? [])).catch(() => setProjects([])); };
  return (
    <div className="panel">
      <h2>Dates that matter</h2>
      {ctx.state.reminders && <p className="muted">Each of these opens its own work item in {ctx.state.reminders.projectKey}, checked once a day.</p>}
      {ctx.state.viewer.owner && (
        <label>Work items go to <select aria-label="Project for dates" value={project} onFocus={readProjects} onMouseDown={readProjects} onChange={(e) => setProject(e.target.value)}><option value="">Pick a project</option>{(projects ?? []).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
      )}
      <ul>{due.map((d) => {
        const k = made[`${d.ref}|${d.kind}|${d.date}`];
        return (
          <li key={d.ref + d.kind + d.date}>{many ? `${d.ref}. ` : ''}{d.label}: {d.date} ({d.daysLeft >= 0 ? `in ${d.daysLeft} days` : `${-d.daysLeft} days late`}){' '}
            {k ? <button className="link" onClick={() => void router.open(`/browse/${k}`)}>{k}</button>
              : ctx.state.viewer.owner && <button className="link" disabled={!project} onClick={() => void ctx.send('openDueItem', { ref: d.ref, kind: d.kind, date: d.date, projectKey: project })}>Open a work item</button>}
          </li>
        );
      })}</ul>
    </div>
  );
}
