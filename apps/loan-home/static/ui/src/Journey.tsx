import { Fragment, useState } from 'react';
import { appearedWindow, doubtfulLooks, LOOK_LABEL, lookDate, recordHandover, removeHandover, setSince, type Leg, type LoanObject } from '@cg/engine-loan-home';
import type { Ctx } from './ctx';
import { PeoplePicker, type Found } from './PeoplePicker';

const FIRST: Leg[] = ['arrival', 'leaving'];
const SECOND: Leg[] = ['arrival2', 'leaving2'];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The stretches between the looks, in order, and what each is called on the strip. */
const STRETCH_WORDS: Record<string, string> = {
  out: 'on the way out', borrower: 'while the borrower had it', between: 'between the venues', borrower2: 'while the second venue had it', back: 'on the way back',
};
const STRETCHES_ONE = ['out', 'borrower', 'back'];
const STRETCHES_TWO = ['out', 'borrower', 'between', 'borrower2', 'back'];

/** A look made on the way: who and when. A person of the site is picked, and the server writes the name; a person without an account is typed. */
function Record({ ctx, number, at }: { ctx: Ctx; number: string; at: Leg }) {
  const [date, setDate] = useState(() => lookDate(ctx.loan, number, at, ctx.today));
  const [by, setBy] = useState('');
  const [account, setAccount] = useState<Found | null>(null);
  const [problem, setProblem] = useState('');
  const record = () => {
    try { recordHandover(ctx.loan, number, at, date, account?.name ?? by); } catch (e) { setProblem((e as Error).message); return; }
    setProblem('');
    if (account) void ctx.send('recordLook', { number, at, date, accountId: account.accountId });
    else ctx.update((l) => recordHandover(l, number, at, date, by));
  };
  return (
    <span className="record">
      {account
        ? <span className="ok">Made by {account.name}, an account on this site. <button className="link" onClick={() => setAccount(null)}>Choose another</button></span>
        : <details className="pick"><summary>Who looked: pick a person of this site</summary><PeoplePicker verb="Looked:" onPick={setAccount} /></details>}
      <input type="date" aria-label={`Date, ${LOOK_LABEL[at]}`} value={date} onChange={(e) => setDate(e.target.value)} />
      {!account && <input aria-label={`Checker, ${LOOK_LABEL[at]}`} placeholder="Or type a name: no account" value={by} onChange={(e) => setBy(e.target.value)} />}
      <button onClick={record}>Record this look</button>
      {problem && <span className="errline">{problem}.</span>}
    </span>
  );
}

/** The looks an object had on its journey, and from them the stretch each new or changed mark appeared in. */
export function Journey({ ctx, o }: { ctx: Ctx; o: LoanObject }) {
  const owner = ctx.state.viewer.owner;
  const rc = o.returnCheck;
  const departure = o.checks.find((c) => c.kind === 'departure');
  // the looks at a second venue show once the loan names one, or when one was already made
  const legs = ctx.loan.secondVenue || o.handovers?.some((h) => SECOND.includes(h.at)) ? [...FIRST, ...SECOND] : FIRST;
  const looks = [
    { at: 'departure' as const, seen: departure },
    ...legs.map((at) => ({ at, seen: o.handovers?.find((h) => h.at === at) })),
    { at: 'return' as const, seen: rc },
  ];
  const marks = [
    ...o.marks.map((m, i) => ({ id: m.id, name: `Mark ${i + 1}`, kind: m.kind, since: rc?.entries[m.id]?.since })),
    ...(rc?.newMarks ?? []).map((m, i) => ({ id: m.id, name: `N${i + 1}`, kind: m.kind, since: m.since })),
  ].flatMap((m) => { const w = appearedWindow(o, m.id); return w ? [{ ...m, w }] : []; });
  const doubts = doubtfulLooks(o);
  const stretchNames = looks.length === 6 ? STRETCHES_TWO : STRETCHES_ONE;
  // folded when no mark of this object is new or changed: there is nothing to place
  return (
    <details className="panel journey" open={marks.length > 0 || doubts.length > 0}>
      <summary><h2>When did it appear?</h2><span className="muted">{marks.length ? `${marks.length} new or changed ${marks.length === 1 ? 'mark' : 'marks'}, each with its answer below` : 'nothing new or changed on this object'}</span></summary>
      <div className="strip" aria-label="The journey of this object">
        {looks.map(({ at, seen }, i) => (
          <Fragment key={at}>
            <div className={seen ? 'node looked' : 'node nobody'}>
              <span className="dot" />
              <strong>{capital(LOOK_LABEL[at])}</strong>
              <span className="muted">{seen ? seen.date : 'nobody looked'}</span>
            </div>
            {i < looks.length - 1 && (
              <div className="seg" data-stretch={stretchNames[i]}>
                <span className="segname">{STRETCH_WORDS[stretchNames[i]]}</span>
                {marks.filter((m) => m.w.stretches.includes(stretchNames[i] as never)).map((m) => (
                  <span key={m.id} className={m.w.stretches.length > 1 ? 'slot maybe' : 'slot'} title={m.w.stretches.length > 1 ? 'Could be this stretch or another: nobody looked in between' : ''}>{m.name}{m.w.stretches.length > 1 ? '?' : ''}</span>
                ))}
              </div>
            )}
          </Fragment>
        ))}
      </div>
      {marks.map((m) => (
        <div key={m.id} className="appeared">
          <p><strong>{m.name}, {m.kind}.</strong> {m.w.words}</p>
          {owner && !!o.handovers?.length && (
            <label>First seen <select aria-label={`First seen, ${m.name}`} value={m.since ?? ''} onChange={(e) => ctx.update((l) => setSince(l, o.number, m.id, (e.target.value || undefined) as Leg | undefined))}>
              <option value="">{LOOK_LABEL.return}</option>
              {o.handovers.map((h) => <option key={h.at} value={h.at}>{LOOK_LABEL[h.at]}</option>)}
            </select></label>
          )}
        </div>
      ))}
      <details className="fold more looksfold" open={doubts.length > 0}>
        <summary>Details: who looked, and when</summary>
      <ol className="looks">
        {looks.map(({ at, seen }) => (
          <li key={at} className={seen ? 'looked' : 'nobody'}>
            <strong>{capital(LOOK_LABEL[at])}</strong>
            {seen ? <span>{seen.date}, {seen.checker}</span> : <span>Nobody recorded a look</span>}
            {doubts.filter((d) => d.at === at).map((d) => <span key={d.at} className="errline" role="note">{d.words}</span>)}
            {owner && at !== 'departure' && at !== 'return' && (seen
              ? <button className="link" aria-label={`Remove this look ${LOOK_LABEL[at]}`} onClick={() => ctx.update((l) => removeHandover(l, o.number, at))}>Remove this look</button>
              : <Record ctx={ctx} number={o.number} at={at} />)}
          </li>
        ))}
      </ol>
        <p className="muted">A look means a person checked the whole object and wrote down what they saw. The answer comes from those looks only. No program reads the pictures.</p>
      </details>
    </details>
  );
}
