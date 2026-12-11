import { useEffect, useState } from 'react';
import { requestJira, router } from '@forge/bridge';
import { openLine, recordYearlyCheck, pageIdOf, plain, closeLoan, gateNeeds, moveTo, nextSteps, STEPS, STEP_LABEL, addPaper, removePaper, PAPER_LABEL, type PaperKind, type Loan, type Step } from '@cg/engine-loan-home';
import { call, type LinkedRead } from './backend';
import type { Ctx } from './ctx';
import { LISTING } from './listing';

/** A text is saved when the person leaves the box or presses Enter, not at every key; a date at once. */
function Field({ label, value, onChange, type = 'text' }: { label: string; value: string | undefined; onChange: (v: string) => void; type?: string }) {
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => setDraft(value ?? ''), [value]);
  const keep = (v: string) => { if (v !== (value ?? '')) onChange(v); };
  return <label className="field">{label}<input type={type} value={draft} onChange={(e) => { setDraft(e.target.value); if (type === 'date') keep(e.target.value); }} onBlur={() => keep(draft)} onKeyDown={(e) => { if (e.key === 'Enter') keep(draft); }} /></label>;
}
/** A group of fields. One that was filled in when the screen opened starts folded, except the key one. */
function Group({ title, filled, children, key1 = false }: { title: string; filled: boolean; children: React.ReactNode; key1?: boolean }) {
  // the key section (who has it and when) is always open; the others start folded once they are filled in
  const [open] = useState(key1 || !filled);
  return (
    <details className="group" open={open}>
      <summary><h3>{title}</h3>{filled && <span className="muted">filled in</span>}</summary>
      {children}
    </details>
  );
}
function Check({ label, value, onChange }: { label: string; value: boolean | undefined; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function LoanFile({ ctx }: { ctx: Ctx }) {
  const { loan, config, today } = ctx;
  const [msg, setMsg] = useState<{ title: string; problems: string[]; to: Step } | null>(null);
  const owner = ctx.state.viewer.owner;
  const admin = ctx.state.viewer.admin;
  const quiet = !!ctx.state.settings.presentation;
  // passing a gate is for a Jira admin, under their own name; the server checks that again
  const passing = { ...config, overriders: [ctx.state.viewer.name] };
  const [reason, setReason] = useState('');
  const [dropping, setDropping] = useState(false);
  // the file stays as a person left it when the loan moves on; it starts open only while the loan is being set up
  const [fileOpen, setFileOpen] = useState(loan.status === 'requested');
  const closed = loan.status === 'closed';
  const [why, setWhy] = useState('');
  const [badPage, setBadPage] = useState(false);
  const set = (patch: Partial<Loan>) => { ctx.update((l) => ({ ...l, ...patch })); setMsg(null); };
  const next = nextSteps(loan.status);
  const [linked, setLinked] = useState<LinkedRead | null>(null);
  const readLinked = () => call<LinkedRead>('readLinked', { ref: loan.reference }).then(setLinked).catch(() => setLinked({ pages: [], teams: [], from: 'none', couldNotRead: 'Could not read: linked papers. Try again in a moment.' }));

  // where the follow up work items stand, asked of the site when closing is the next step and the museum waits for them
  const [waiting, setWaiting] = useState<string[]>([]);
  const asksSite = !!config.waitForItems && next.includes('closed');
  const askSite = () => call<{ waiting: string[] }>('openWork', { ref: loan.reference }).then((r) => r.waiting ?? []).catch(() => [] as string[]);
  useEffect(() => {
    if (asksSite) void askSite().then(setWaiting);
    else setWaiting([]);
  }, [asksSite, loan.reference]);
  const seen = asksSite ? { ...loan, waiting } : loan;

  async function advance(to: Step, override = false) {
    // asked again at the press: a work item may have moved since the screen opened. The server asks for itself too.
    let now = loan;
    if (to === 'closed' && config.waitForItems) {
      const w = await askSite();
      setWaiting(w);
      now = { ...loan, waiting: w };
    }
    const r = to === 'closed'
      ? closeLoan(now, passing, today, override ? { by: ctx.state.viewer.name, reason } : undefined)
      : moveTo(now, to, passing, today, override ? { by: ctx.state.viewer.name, reason } : undefined);
    if (r.ok) { ctx.update(() => r.loan); setMsg(null); setReason(''); }
    else setMsg({ title: r.title, problems: r.problems, to });
  }

  return (
    <section>
      <div className="head">
        <div><h2 className="ref"><span className="tag">{loan.reference}</span> {loan.borrower}</h2><p className="muted">{loan.reason ? `${loan.reason}. ` : ''}From {loan.lender}. Step: <strong>{STEP_LABEL[loan.status]}</strong> since {loan.statusDate}.</p></div>
        <div>{owner && next.map((s) => <button key={s} className="primary" onClick={() => void advance(s)}>{s === 'closed' ? 'Close the loan' : `Move to ${STEP_LABEL[s]}`}</button>)}</div>
      </div>

      {closed && (
        <div className="panel">
          <h2>Closed and locked</h2>
          <p>Nothing on this loan changes any more.</p>
          {loan.reopened?.map((r, i) => <p key={i} className="muted">Opened again before by {r.by} on {r.on}: {r.reason}</p>)}
          {admin && <div className="row"><input className="wide" aria-label="Why it is opened again" placeholder="Why it must be opened again. It stays on the record." value={why} onChange={(e) => setWhy(e.target.value)} /><button disabled={!why.trim()} onClick={() => void ctx.send('reopenLoan', { reason: why })}>Open the loan again</button></div>}
        </div>
      )}

      {!msg && next.length > 0 && (
        <div className="panel nextstep">
          {next.map((s) => {
            const needs = gateNeeds(seen, s, config, today);
            return (
              <div key={s}>
                <h2>Next step: {STEP_LABEL[s]}</h2>
                {needs.length ? <ul className="need">{needs.map((n) => <li key={n}>{n}</li>)}</ul> : <p className="ok">Nothing is missing.</p>}
                {s === 'closed' && openLine(loan) && <p className="muted">Open marks by object: {openLine(loan)}.</p>}
              </div>
            );
          })}
        </div>
      )}

      {msg && (
        <div className="panel warn">
          <h2>{msg.title}</h2>
          <ul>{msg.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          {msg.problems.length > 0 && (admin ? (
            <div className="row">
              <span>Passed by {ctx.state.viewer.name}</span>
              <input className="wide" placeholder="The written reason. It is shown in the packet." value={reason} onChange={(e) => setReason(e.target.value)} />
              <button onClick={() => void advance(msg.to, true)}>Pass with an override</button>
            </div>
          ) : <p className="muted">{plain('A Jira admin can pass this with a written reason.', quiet)}</p>)}
        </div>
      )}

      {ctx.state.proposals.length > 0 && (
        <div className="panel">
          <h2>Fields suggested by the agent <span className="count">{ctx.state.proposals.length}</span></h2>
          <p className="muted">A suggestion changes nothing until a person accepts it.</p>
          <table className="grid"><tbody>
            {ctx.state.proposals.map((p) => (
              <tr key={p.id}><td>{Object.entries(p.fields).map(([k, v]) => `${k}: ${v}`).join('; ')}</td><td className="muted">Suggested on {p.at}</td>
                <td><button className="primary" onClick={() => ctx.send('acceptProposal', { id: p.id })}>Accept</button> <button onClick={() => ctx.send('rejectProposal', { id: p.id })}>Reject</button></td></tr>
            ))}
          </tbody></table>
        </div>
      )}

      <div className="panel">
        <h2>The gates</h2>
        <details>
        <summary>Every step and what it needs</summary>
        <table className="grid">
          <tbody>
            {STEPS.filter((s) => s !== 'requested').map((s) => {
              const needs = gateNeeds(seen, s, config, today);
              const passed = STEPS.indexOf(s) <= STEPS.indexOf(loan.status) && !(s === 'extended' && !loan.extension);
              return (
                <tr key={s}>
                  <td><strong>{STEP_LABEL[s]}</strong>{config.off.includes(s) && <span className="muted"> (switched off)</span>}</td>
                  <td>{s === 'extended' && !loan.extension ? <span className="muted">Not used on this loan</span> : needs.length === 0 ? <span className="ok">{passed ? 'Passed' : 'Ready'}</span> : <span className="need">{needs.length === 1 ? needs[0] : `Needs ${needs.length} things: ${needs.join('; ')}`}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </details>
        {config.custom.map((g) => (
          <label key={g.id} className="check"><input type="checkbox" disabled={!owner || closed} checked={!!loan.customDone[g.id]} onChange={(e) => set({ customDone: { ...loan.customDone, [g.id]: e.target.checked } })} />{g.need}, before {STEP_LABEL[g.to]}</label>
        ))}
        {loan.overrides.length > 0 && <p className="muted">Passed with an override: {loan.overrides.map((o) => `${STEP_LABEL[o.to]} by ${o.by} (${o.reason})`).join('; ')}</p>}
      </div>

      <details className="panel fold" key={loan.reference} open={fileOpen} onToggle={(e) => setFileOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary><h2>The loan file</h2><span className="muted"> borrower, dates, agreement, insurance, travel, facilities</span></summary>
        <fieldset disabled={!owner || closed} className="plainset">
        <Group key1 title="Borrower and dates" filled={!!(loan.borrower && loan.reason && loan.start && loan.end)}>
        <div className="fields">
          <Field label="Borrower" value={loan.borrower} onChange={(v) => set({ borrower: v })} />
          {owner
            ? <><Field label="Contact" value={loan.contact} onChange={(v) => set({ contact: v })} /><Field label="Address" value={loan.address} onChange={(v) => set({ address: v })} /></>
            : ctx.state.fairUse.ok ? <p className="muted">Only admins and named people see the borrower's contact and address.</p> : null}
          <Field label="Second venue, if the loan goes on to one" value={loan.secondVenue} onChange={(v) => set({ secondVenue: v.trim() || undefined })} />
          <Field label="Reason" value={loan.reason} onChange={(v) => set({ reason: v })} />
          <Field label="Begin date" type="date" value={loan.start} onChange={(v) => set({ start: v })} />
          <Field label="End date" type="date" value={loan.end} onChange={(v) => set({ end: v })} />
        </div>
        </Group>
        <Group title="Approval and agreement" filled={!!(loan.approvedBy && loan.approvalDate && loan.agreementSigned.lender && loan.agreementSigned.borrower)}>
        <div className="fields">
          <Field label="Approved by" value={loan.approvedBy} onChange={(v) => set({ approvedBy: v })} />
          <Field label="Approved on" type="date" value={loan.approvalDate} onChange={(v) => set({ approvalDate: v })} />
          <Field label="Agreement signed by the lender" type="date" value={loan.agreementSigned.lender} onChange={(v) => set({ agreementSigned: { ...loan.agreementSigned, lender: v } })} />
          <Field label="Agreement signed by the borrower" type="date" value={loan.agreementSigned.borrower} onChange={(v) => set({ agreementSigned: { ...loan.agreementSigned, borrower: v } })} />
        </div>
        </Group>
        <Group title="Insurance" filled={!!loan.insurance?.ref}>
        <div className="fields">
          <Field label="Insurance or indemnity reference" value={loan.insurance?.ref} onChange={(v) => set({ insurance: v || loan.insurance?.renewal ? { kind: loan.insurance?.kind ?? 'insurance', ref: v, date: loan.insurance?.date ?? today, renewal: loan.insurance?.renewal } : undefined })} />
          <Field label="Insurance renewal date" type="date" value={loan.insurance?.renewal} onChange={(v) => set({ insurance: loan.insurance || v ? { kind: 'insurance', ref: '', date: today, ...loan.insurance, renewal: v || undefined } : undefined })} />
        </div>
        </Group>
        <Group title="Travel and return" filled={!!(loan.dispatchDate && loan.receiptDate) && loan.status !== 'on-loan' && loan.status !== 'extended'}>
        <div className="fields">
          <Field label="Dispatch date" type="date" value={loan.dispatchDate} onChange={(v) => set({ dispatchDate: v })} />
          <Field label="Receipt date" type="date" value={loan.receiptDate} onChange={(v) => set({ receiptDate: v })} />
        </div>
        {(loan.status === 'on-loan' || loan.status === 'extended') && (
          <>
            <div className="row">
              <button onClick={() => ctx.update((l) => recordYearlyCheck(l, today))}>Record a yearly check today</button>
              {loan.yearlyChecks.length > 0 && <span className="muted">Last: {loan.yearlyChecks[loan.yearlyChecks.length - 1]}.</span>}
            </div>
            <div className="fields">
              <Field label="Extension asked on" type="date" value={loan.extension?.requestedOn} onChange={(v) => set({ extension: { ...loan.extension, requestedOn: v } })} />
              <Field label="Extension answered on" type="date" value={loan.extension?.answeredOn} onChange={(v) => set({ extension: { ...loan.extension, answeredOn: v } })} />
              <Field label="New end date" type="date" value={loan.extension?.newEnd} onChange={(v) => set({ extension: { ...loan.extension, newEnd: v } })} />
            </div>
            <Check label="The agreement was checked and is still current" value={loan.extension?.agreementCurrent} onChange={(v) => set({ extension: { ...loan.extension, agreementCurrent: v } })} />
          </>
        )}
        </Group>
        <Group title="Facilities and conditions" filled={(!loan.facilities?.asked || !!(loan.facilities.received && loan.facilities.checkedBy)) && !!loan.travellingReportMade && !!loan.costsSettled}>
        <Field label="Facilities report: open points" value={loan.facilities?.openPoints} onChange={(v) => set({ facilities: { ...loan.facilities, asked: loan.facilities?.asked ?? false, openPoints: v } })} />
        <Field label="Special conditions" value={loan.specialConditions} onChange={(v) => set({ specialConditions: v })} />
        <div className="row">
          <Check label="Facilities report asked for" value={loan.facilities?.asked} onChange={(v) => set({ facilities: { ...loan.facilities, asked: v } })} />
          <Check label="Facilities report received and checked" value={!!(loan.facilities?.received && loan.facilities?.checkedBy)} onChange={(v) => set({ facilities: { ...loan.facilities, asked: v || !!loan.facilities?.asked, received: v ? today : undefined, checkedBy: v ? ctx.state.viewer.name : undefined } })} />
          <Check label="Travelling report made" value={loan.travellingReportMade} onChange={(v) => set({ travellingReportMade: v })} />
          <Check label="Costs settled" value={loan.costsSettled} onChange={(v) => set({ costsSettled: v })} />
        </div>
        {loan.facilities?.received && loan.facilities.checkedBy && <p className="muted">Facilities report checked by {loan.facilities.checkedBy} on {loan.facilities.received}.</p>}
        {loan.facilities?.earlier?.map((e, i) => <p key={i} className="muted">Earlier check by {e.checkedBy}{e.received ? ` on ${e.received}` : ''}, taken off by {e.undoneBy} on {e.undoneOn}.</p>)}
        </Group>
        </fieldset>
        <p className="muted">Loan Home runs the work around a loan, between people. It does not replace the collections system.</p>
        {admin && loan.status === 'closed' && <p className="muted">A closed loan is removed only after it is opened again.</p>}
        {admin && loan.status !== 'closed' && (dropping
          ? <div className="row"><button onClick={() => void ctx.run('removeLoan')}>Yes, remove loan {loan.reference}, its objects and photos</button><button onClick={() => setDropping(false)}>Keep it</button></div>
          : <div className="row"><button className="link" onClick={() => setDropping(true)}>Remove this loan</button></div>)}
      </details>
      <Papers ctx={ctx} />
      {!LISTING && (
        <details className="panel fold" open={!!linked}>
          <summary><h2>Linked papers</h2></summary>
          <p className="muted">{plain("The papers linked to the loan's page, such as the agreement and the policy, and your teams. It asks the Teamwork Graph first, then the pages under the loan's page. Paste the address of this loan's page below.", !!ctx.state.settings.presentation)}</p>
          {owner && !closed && <Field label="This loan's page: paste its address or number" value={loan.pageId} onChange={(v) => { const id = pageIdOf(v); setBadPage(!!v.trim() && !id); if (id || !v.trim()) set({ pageId: id || undefined }); }} />}
          {badPage && <p className="errline">That is not a page address. Open the page and copy its address.</p>}
          <button onClick={readLinked}>Read the linked papers</button>
          {linked && (
            <div>
              <p>{linked.pages.length === 0 ? 'No linked papers found.' : `${linked.pages.length} papers, read from ${linked.from === 'graph' ? plain('the Teamwork Graph', !!ctx.state.settings.presentation) : 'the pages under the loan page'}:`}</p>
              {linked.pages.length > 0 && <ul>{linked.pages.map((x) => <li key={x.id}><button className="link" onClick={() => void router.open(`/wiki/pages/viewpage.action?pageId=${encodeURIComponent(x.id)}`)}>{x.title}</button></li>)}</ul>}
              {linked.teams.length > 0 && <p>Your teams: {linked.teams.join(', ')}.</p>}
              {linked.couldNotRead && <p className="errline">{plain(linked.couldNotRead, !!ctx.state.settings.presentation)}</p>}
            </div>
          )}
        </details>
      )}

    </section>
  );
}

/** The loan's papers. Each file is put on a work item in Jira, as the signed in person; the loan lists where it is. */
function Papers({ ctx }: { ctx: Ctx }) {
  const { loan } = ctx;
  const owner = ctx.state.viewer.owner && loan.status !== 'closed';
  const [kind, setKind] = useState<PaperKind>('agreement');
  const [key, setKey] = useState(loan.papers?.[0]?.workItem ?? '');
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState('');
  async function add(file: File) {
    const k = key.trim().toUpperCase();
    setSaid(''); setProblem('');
    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(k)) { setProblem('Give a work item key, for example ABC-12, then choose the file again.'); return; }
    setSaid('Putting the file on the work item');
    const body = new FormData();
    body.append('file', file, file.name);
    const res = await requestJira(`/rest/api/3/issue/${k}/attachments`, { method: 'POST', headers: { Accept: 'application/json', 'X-Atlassian-Token': 'no-check' }, body }).catch(() => null);
    const made = res?.ok ? ((await res.json().catch(() => null)) as { id?: string }[] | null) : null;
    const id = made?.[0]?.id;
    if (!id) { setSaid(''); setProblem(`Could not put it on ${k}. Check the key and that you may add files there.`); return; }
    const r = addPaper(loan, { kind, name: file.name, workItem: k, attachmentId: id }, ctx.today);
    if (!r.ok) { setSaid(''); setProblem(`${r.problem}.`); return; }
    ctx.update(() => r.loan);
    setSaid(`${file.name} is on ${k}.`);
  }
  return (
    <details className="panel fold" open={(loan.papers?.length ?? 0) > 0}>
      <summary><h2>Papers of this loan <span className="count">{loan.papers?.length ?? 0}</span></h2></summary>
      {loan.papers?.length ? (
        <ul>
          {loan.papers.map((p) => (
            <li key={p.attachmentId}>
              {PAPER_LABEL[p.kind]}: {p.name}, on <button className="link" onClick={() => void router.open(`/browse/${p.workItem}`)}>{p.workItem}</button>, added {p.on}.{' '}
              {owner && <button className="link" aria-label={`Take ${p.name} off the list`} onClick={() => ctx.update((l) => removePaper(l, p.attachmentId))}>Take off the list</button>}
            </li>
          ))}
        </ul>
      ) : <p className="muted">None yet.</p>}
      {owner && (
        <>
          <div className="row">
            <label>Kind <select aria-label="Kind of paper" value={kind} onChange={(e) => setKind(e.target.value as PaperKind)}>{Object.entries(PAPER_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
            <label>Work item <input aria-label="Work item for the paper" placeholder="ABC-12" value={key} onChange={(e) => setKey(e.target.value)} /></label>
            <label>File <input type="file" aria-label="Paper file" accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} /></label>
          </div>
          <p className="muted">{plain('The file is kept by Jira on the work item you name, so who can see it follows that project.', !!ctx.state.settings.presentation)}</p>
        </>
      )}
      {said && <p className="ok" role="status">{said}</p>}
      {problem && <p className="errline">{problem}</p>}
    </details>
  );
}
