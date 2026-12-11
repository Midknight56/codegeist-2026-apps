import { plain, utc } from '@cg/engine-cold-verdict';
import { Busy } from './Busy';
import { useEffect, useState } from 'react';
import { call, type AppState, type TeamRead } from './backend';
import type { Ctx, Row } from './ctx';
import { IssueLink } from './IssueLink';
import { PeoplePicker, type Found } from './PeoplePicker';

const SAID: Record<string, string> = { hold: 'Hold for quality', release: 'Release', reject: 'Reject', 'cannot-judge': 'Cannot judge' };

export function HoldsScreen({ ctx }: { ctx: Ctx }) {
  const decided = ctx.state.holds.filter((h) => h.status !== 'waiting');
  // the hold a person came here to decide stands first
  const waiting = ctx.rows.filter((r) => !r.passing && r.result?.verdict.verdict === 'hold' && !r.result.duplicateOf && !decided.some((h) => h.ticket === r.meta.id)).sort((x, y) => Number(y.meta.id === ctx.holdFirst) - Number(x.meta.id === ctx.holdFirst));
  const [team, setTeam] = useState<TeamRead | null>(null);
  const [projects, setProjects] = useState<{ key: string; name: string }[]>([]);
  useEffect(() => { void call<{ projects?: { key: string; name: string }[] }>('getProjects').then((r) => setProjects(r.projects ?? [])).catch(() => undefined); }, []);
  const readTeam = () => call<TeamRead>('readQualityTeam').then(setTeam).catch(() => setTeam({ teams: [], from: 'none', couldNotRead: 'Could not read: teams. Try again in a moment.' }));
  const presentation = !!ctx.state.settings.presentation;
  return (
    <section>
      {waiting.length === 0 ? <div className="panel empty"><h2>No holds</h2><p>A hold waits here for a named quality person.</p></div> : waiting.map((r) => <Hold key={r.meta.id} ctx={ctx} row={r} projects={projects} team={team} readTeam={readTeam} />)}
      {waiting.length > 0 && <p className="muted">{plain('Jira admins, and the people an admin names in Settings, decide a hold.', presentation)}</p>}
      {decided.length > 0 && (
        <div className="panel">
          <h2>Decided <span className="count">{decided.length}</span></h2>
          <table className="grid"><thead><tr><th>Record</th><th>The code said</th><th>Decision</th><th>When</th><th>Reason</th><th>Work item</th></tr></thead><tbody>
            {decided.map((h) => <tr key={h.id}><td className="nowrap"><button className="link" onClick={() => ctx.openTicket(h.ticket)}>{h.ticket}</button> <span className="muted">lot {h.lot}</span></td><td>{h.judged ? `${SAID[h.judged.verdict] ?? h.judged.verdict}, rule ${h.judged.ruleLabel ?? h.judged.ruleNo}` : ''}</td><td>{h.status === 'released' ? 'Release' : 'Reject'} by {h.decidedBy}</td><td className="num">{h.decidedAt ? utc(h.decidedAt) : h.decidedOn}</td><td>{h.reason}</td><td>{h.workItem && <IssueLink k={h.workItem} />}</td></tr>)}
          </tbody></table>
        </div>
      )}
    </section>
  );
}

function Hold({ ctx, row, projects, team: found, readTeam }: { ctx: Ctx; row: Row; projects: { key: string; name: string }[]; team: TeamRead | null; readTeam(): Promise<unknown> }) {
  // the team the product's allowance names comes first, before any team is read
  const owning = row.profile?.team;
  const teams = [...new Set([...(owning ? [owning] : []), ...(found?.teams ?? [])])];
  const presentation = !!ctx.state.settings.presentation;
  const rejected = ctx.rejected[row.lotKey];
  const [decision, setDecision] = useState<'release' | 'reject' | ''>('');
  const [reason, setReason] = useState('');
  const [project, setProject] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [person, setPerson] = useState<Found | null>(null);
  const [team, setTeam] = useState(owning ?? '');
  const v = row.result!.verdict;
  const item = ctx.state.holds.find((h) => h.ticket === row.meta.id)?.workItem;
  /** The server decides who the quality person is, from the account that calls. The screen sends no name. */
  async function decide() {
    setErr(null);
    if (!decision) { setErr('Choose release or reject.'); return; }
    if (!reason.trim()) { setErr('Write the reason for the decision.'); return; }
    const r = await call<AppState>('decideHold', { ticket: row.meta.id, decision, reason });
    // a decision that is recorded but could not be written on a work item still shows as decided, and the line stays
    await ctx.run('getState');
    if (r.notice) { setErr(r.notice); ctx.say(r.notice); }
  }
  async function open() {
    setErr(null);
    const r = await call<AppState>('openHoldItem', { ticket: row.meta.id, projectKey: project, assignee: person?.accountId, team });
    if (r.notice) { setErr(r.notice); return; }
    await ctx.run('getState');
  }
  return (
    <div className="panel">
      <h2>{row.meta.id} <span className="muted">lot {row.meta.lot}</span></h2>
      <p className="bignum num">{row.result!.numberLine}</p>
      {rejected && <p className="errline">This lot was rejected on {rejected.ticket} by {rejected.by}. It cannot be released.</p>}
      <p className="rule">Rule {v.ruleLabel ?? v.ruleNo}. {v.rule}</p>
      {!ctx.state.viewer.owner ? (ctx.state.fairUse.ok ? <p className="muted">Only a quality person of this app decides a hold.</p> : null) : (
        <>
          <div className="sub">
            <h3>Decide this hold</h3>
            <div className="row">
              <label><input type="radio" name={`d-${row.meta.id}`} disabled={!!rejected} checked={decision === 'release'} onChange={() => setDecision('release')} /> Release</label>
              <label><input type="radio" name={`d-${row.meta.id}`} checked={decision === 'reject'} onChange={() => setDecision('reject')} /> Reject</label>
            </div>
            <textarea rows={2} placeholder="Write the reason. It is kept with the record, with your name." value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="row">
              <Busy className="primary" onClick={decide}>Record the decision</Busy>
              {err && <span className="errline" role="alert">{err}</span>}
            </div>
          </div>
          <details className="fold more send">
            <summary>Send it to a project (not needed to decide)</summary>
            <div className="sub">
            {item ? <p>Work item <IssueLink k={item} />. The decision is written there.</p> : (
              <>
                <div className="row">
                  <label>Project <select aria-label="Project for the work item" value={project} onChange={(e) => setProject(e.target.value)}><option value="">Pick a project</option>{projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}</select></label>
                  {person
                    ? <span>It goes to {person.name}. <button className="link" onClick={() => setPerson(null)}>Nobody</button></span>
                    : <PeoplePicker verb="Give it to" onPick={setPerson} />}
                  {teams.length > 0
                    ? <label>Team <select aria-label="Team named on the work item" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">None</option>{teams.map((x) => <option key={x}>{x}</option>)}</select></label>
                    : <Busy onClick={readTeam}>Find my team</Busy>}
                </div>
                {found && <p className="muted">{found.teams.length ? `${found.from === 'graph' ? 'Your team' : 'Your groups'}: ${found.teams.join(', ')}${found.more ? ` and ${found.more} more` : ''} (read from ${plain(found.from === 'graph' ? 'the Teamwork Graph' : 'the Jira groups', presentation)}).` : found.couldNotRead ? '' : 'No team found.'}{found.couldNotRead && <span> {plain(found.couldNotRead, presentation)}</span>}</p>}
                <div className="row"><Busy onClick={open} disabled={!project}>Open a work item</Busy>{!project && <span className="muted">Pick a project first.</span>}</div>
              </>
            )}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
