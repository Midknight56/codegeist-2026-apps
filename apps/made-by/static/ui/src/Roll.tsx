import { useMemo, useState } from 'react';
import { call, type PeopleRead } from './backend';
import { addPagePeople, addPerson, computeRoll, daysOnGame, editPerson, headline, plain, removePerson, type Group, type Person } from '@cg/engine-made-by';
import { plural } from '@cg/kit';
import type { Ctx } from './ctx';
import { LISTING } from './listing';

const GROUPS: [Group, string][] = [['creative-technical', 'Creative and technical'], ['other-staff', 'Other staff'], ['outside', 'Outside people']];

export function RollScreen({ ctx }: { ctx: Ctx }) {
  const { record, span, build } = ctx;
  const ro = !ctx.state.viewer.owner;
  const roll = useMemo(() => computeRoll(record, span), [record, span]);
  const h = useMemo(() => headline(record, build, span), [record, build, span]);
  const [editing, setEditing] = useState('');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(80);
  // the roll shows names and days; role, part and Edit wait until the person asks
  const [detail, setDetail] = useState(false);
  const person = record.people.find((p) => p.id === editing);

  const addIds = (ids: string[]) =>
    ctx.update((r) => ({ ...r, people: r.people.map((p) => (ids.includes(p.id) ? { ...p, listed: true } : p)) }));
  const confirmNoWork = (id: string) =>
    ctx.update((r) => ({ ...r, people: r.people.map((p) => (p.id === id ? { ...p, confirmedNoWork: true } : p)) }));
  const edit = (id: string, name: string) => <button aria-label={`Edit ${name}`} disabled={ro} onClick={() => setEditing(id)}>Edit</button>;

  // people on the record who are neither on the credits nor owed a place there yet
  const placed = new Set([...roll.entries.map((e) => e.id), ...roll.missing.map((m) => m.id), ...roll.optedOut]);
  const waiting = record.people.filter((p) => !placed.has(p.id));
  const wanted = search.trim().toLowerCase();
  const matching = roll.entries.filter((e) => !wanted || `${e.displayName} ${e.roles.join(' ')}`.toLowerCase().includes(wanted));
  const editor = person && <PersonEditor key={person.id} ctx={ctx} person={person} done={() => setEditing('')} />;

  if (record.people.length === 0) {
    return <section><div className="panel empty"><h2>No people yet</h2><p>Read the work of a project, or add a person by hand.</p></div><fieldset disabled={ro} className="plainset"><AddPeople ctx={ctx} /><PagePeople ctx={ctx} /><Review ctx={ctx} /></fieldset></section>;
  }

  return (
    <section>
      <p className="bignum">{h.people}</p>
      <p className="muted">Days on the game is a count of days with work by that person on the game's items. It is a stand in. The producer can set the real number for any person, and the screen says which numbers were set by hand.</p>
      {editor}

      {roll.missing.length > 0 ? (
        <div className="panel">
          <h2>Missing from the credits <span className="count">{roll.missing.length}</span></h2>
          <p className="muted">A lead for a person to check, not a finding: days with work stand in for effort. Add a name only when you agree.</p>
          <table className="grid">
            <thead><tr><th>Name</th><th>Role</th><th>Part</th><th>Days</th><th></th><th></th></tr></thead>
            <tbody>
              {roll.missing.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td>{record.people.find((p) => p.id === m.id)?.role}</td>
                  <td className="muted">{record.people.find((p) => p.id === m.id)?.discipline}</td>
                  <td className="muted">{plural(m.days, 'day')}</td>
                  <td>{m.left ? <span className="tag">left the studio</span> : null}</td>
                  <td><button disabled={ro} onClick={() => addIds([m.id])}>Add</button> {edit(m.id, m.name)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="gold" disabled={ro} onClick={() => addIds(roll.missing.map((m) => m.id))}>Add all {roll.missing.length}</button>
        </div>
      ) : (
        <div className="panel ok"><h2>Nobody is missing</h2><p>Everyone with work on the game is on the credits.</p></div>
      )}

      {waiting.length > 0 && (
        <div className="panel">
          <h2>On the record, not on the credits <span className="count">{waiting.length}</span></h2>
          <p className="muted">The credit rule does not owe them a place yet.</p>
          <table className="grid"><tbody>
            {waiting.slice(0, 40).map((p) => <tr key={p.id}><td>{p.name}</td><td className="muted">{plural(daysOnGame(p, record.work, span), 'day')}</td><td><button disabled={ro} onClick={() => addIds([p.id])}>Add</button> {edit(p.id, p.name)}</td></tr>)}
          </tbody></table>
        </div>
      )}

      {roll.namesWithoutWork.length > 0 && (
        <div className="panel">
          <h2>Names without work <span className="count">{roll.namesWithoutWork.length}</span></h2>
          <p className="muted">On the credits, with no work found. Not an error. Confirm each one.</p>
          <table className="grid"><tbody>
            {roll.namesWithoutWork.map((n) => <tr key={n.id}><td>{n.name}</td><td><button disabled={ro} onClick={() => confirmNoWork(n.id)}>Confirm</button> {edit(n.id, n.name)}</td></tr>)}
          </tbody></table>
        </div>
      )}

      <fieldset disabled={ro} className="plainset"><Review ctx={ctx} /><AddPeople ctx={ctx} /><PagePeople ctx={ctx} /></fieldset>

      {roll.issues.length > 0 && <div className="panel err"><h2>To check</h2><ul>{roll.issues.map((i) => <li key={i}>{i}</li>)}</ul></div>}
      {roll.optedOut.length > 0 && <p className="muted">{roll.optedOut.length === 1 ? '1 person' : `${roll.optedOut.length} people`} opted out in writing and {roll.optedOut.length === 1 ? 'is' : 'are'} not listed.</p>}

      <div className="panel">
        <h2>On the roll <span className="count">{roll.entries.length}</span></h2>
        <div className="row">
          <label className="field">Search the roll<input value={search} onChange={(e) => { setSearch(e.target.value); setShown(80); }} /></label>
          <label className="check"><input type="checkbox" checked={detail} onChange={(e) => setDetail(e.target.checked)} />Show role, part and Edit</label>
        </div>
        <table className="grid">
          <thead><tr><th>Name</th>{detail && <th>Role</th>}{detail && <th>Part</th>}<th>Days</th>{detail && <th></th>}</tr></thead>
          <tbody>
            {matching.slice(0, shown).map((e) => (
              <tr key={e.id}><td>{e.displayName}{e.left && <span className="tag"> left the studio</span>}</td>{detail && <td>{e.roles.join(' / ')}</td>}{detail && <td>{e.tier === 'main' ? e.discipline : e.tier === 'additional' ? 'Additional' : 'Special Thanks'}</td>}<td className="muted">{e.days}{e.daysByHand ? ' (set by hand)' : ''}</td>{detail && <td>{edit(e.id, e.displayName)}</td>}</tr>
            ))}
          </tbody>
        </table>
        {matching.length > shown && <button onClick={() => setShown(shown + 80)}>Show more ({matching.length - shown} left)</button>}
      </div>
    </section>
  );
}

/** Everything the credit rule reads about one person. */
function PersonEditor({ ctx, person, done }: { ctx: Ctx; person: Person; done: () => void }) {
  const { record } = ctx;
  const [role, setRole] = useState(person.role);
  const [discipline, setDiscipline] = useState(person.discipline);
  const [group, setGroup] = useState<Group>(person.group);
  const [days, setDays] = useState(person.daysByHand === undefined ? '' : String(person.daysByHand));
  const [left, setLeft] = useState<string>(person.left ?? '');
  const [lead, setLead] = useState(person.leadFraction === undefined ? '' : String(Math.round(person.leadFraction * 100)));
  const [thanks, setThanks] = useState(!!person.specialThanks);
  const [problem, setProblem] = useState('');
  const roles = [...new Set([person.role, ...(record.roleList ?? [])])];
  const [more, setMore] = useState((person.roles ?? []).filter((x) => x !== person.role).join(', '));
  const [sure, setSure] = useState(false);
  function save() {
    const r = editPerson(record, person.id, {
      role, moreRoles: more.split(','), discipline, group, specialThanks: thanks,
      days: days.trim() === '' ? null : Number(days),
      left: (left || null) as 'left' | 'let-go' | null,
      leadFraction: lead.trim() === '' ? null : Number(lead) / 100,
    });
    if (!r.ok) { setProblem(r.reason + '.'); return; }
    ctx.update(() => r.record);
    done();
  }
  return (
    <div className="panel editor">
      <h2>{person.name}</h2>
      <div className="row">
        <label className="field">Role<select value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="field">Other roles, separated by commas<input value={more} onChange={(e) => setMore(e.target.value)} /></label>
        <label className="field">Discipline<input list="disciplines" value={discipline} onChange={(e) => setDiscipline(e.target.value)} /></label>
        <datalist id="disciplines">{record.disciplineOrder.map((d) => <option key={d} value={d} />)}</datalist>
        <label className="field">Group<select value={group} onChange={(e) => setGroup(e.target.value as Group)}>{GROUPS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
      </div>
      <div className="row">
        <label className="field">Days set by hand<input className="n" type="number" min={0} placeholder="counted" value={days} onChange={(e) => setDays(e.target.value)} /></label>
        <label className="field">Left the studio<select value={left} onChange={(e) => setLeft(e.target.value)}><option value="">No</option><option value="left">Left</option><option value="let-go">Let go</option></select></label>
        <label className="field">Share of the project they led, percent<input className="n" type="number" min={0} max={100} value={lead} onChange={(e) => setLead(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={thanks} onChange={(e) => setThanks(e.target.checked)} />Special thanks</label>
      </div>
      <div className="row">
        <button className="gold" onClick={save}>Save the person</button><button onClick={done}>Cancel</button>
        {person.listed && <button onClick={() => { ctx.update((r) => ({ ...r, people: r.people.map((p) => (p.id === person.id ? { ...p, listed: false } : p)) })); done(); }}>Take off the credits</button>}
        {sure
          ? <><button onClick={() => { ctx.update((r) => removePerson(r, person.id)); done(); }}>Yes, remove {person.name} and their days</button><button onClick={() => setSure(false)}>Keep them</button></>
          : <button onClick={() => setSure(true)}>Remove from the record</button>}
        {problem && <span className="errline">{problem}</span>}
      </div>
    </div>
  );
}

/** People who wrote pages and have no work item. The listing copy works in Jira only and leaves this out. */
function PagePeople({ ctx }: { ctx: Ctx }) {
  const presentation = !!ctx.state.settings.presentation;
  const [found, setFound] = useState<PeopleRead | null>(null);
  const [busy, setBusy] = useState(false);
  if (LISTING) return null;
  const readPeople = () => { setBusy(true); call<PeopleRead>('readPeople', { gameId: ctx.gameId }).then(setFound).catch(() => setFound({ people: [], from: 'none', couldNotRead: 'Could not read: people. Try again in a moment.', pages: 0 })).finally(() => setBusy(false)); };
  const known = new Set(ctx.record.people.map((p) => p.name.toLowerCase()));
  const accounts = new Set(ctx.record.people.map((p) => p.accountId).filter(Boolean));
  const outside = found ? found.people.filter((n) => !known.has(n.name.toLowerCase()) && !(n.accountId && accounts.has(n.accountId))) : [];
  return (
    <div className="panel">
      <h2>People the tickets miss</h2>
      <p className="muted">{plain("Reads who worked on the pages of the game's space. It asks the Teamwork Graph first, then the authors of the pages. Choose the space in Settings.", presentation)}</p>
      <button onClick={readPeople} disabled={busy}>{busy ? 'Reading' : 'Find people in the pages'}</button>
      {found && (
        <div>
          <p>{found.people.length === 0 ? 'No people found.' : `${found.people.length} ${found.people.length === 1 ? 'person' : 'people'} on ${found.pages} ${found.pages === 1 ? 'page' : 'pages'}, read from ${found.from === 'graph' ? plain('the Teamwork Graph', presentation) : 'the page authors'}. ${outside.length} ${outside.length === 1 ? 'is' : 'are'} not on the record: ${outside.map((n) => n.name).join(', ') || 'none'}.`}</p>
          {outside.length > 0 && <button className="gold" onClick={() => ctx.update((r) => addPagePeople(r, outside))}>Add {outside.length} to the credits</button>}
          {found.couldNotRead && <p className="errline">{plain(found.couldNotRead, presentation)}</p>}
        </div>
      )}
    </div>
  );
}

/** The team gets some days to see the roll before it is final. The gate waits for them. */
function Review({ ctx }: { ctx: Ctx }) {
  const { record } = ctx;
  return (
    <div className="panel">
      <h2>Credits review</h2>
      <label className="field">The team has seen the roll since<input type="date" value={record.reviewStartedOn ?? ''} onChange={(e) => ctx.update((r) => ({ ...r, reviewStartedOn: e.target.value || undefined }))} /></label>
      <p className="muted">{record.rules.review.on ? `The gate asks for ${record.rules.review.days} days from that date.` : 'The review rule is switched off.'}</p>
    </div>
  );
}

/** Where the people come from: the work items of a project, or the producer's own list. */
function AddPeople({ ctx }: { ctx: Ctx }) {
  const { record } = ctx;
  const [key, setKey] = useState(ctx.state.projectKey ?? '');
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [days, setDays] = useState('');
  const [problem, setProblem] = useState('');
  function add() {
    const r = addPerson(record, { name, role, days: days.trim() === '' ? undefined : Number(days) });
    if (!r.ok) { setProblem(r.reason); return; }
    ctx.update(() => r.record);
    setName(''); setDays(''); setProblem('');
  }
  return (
    <div className="panel">
      <h2>Add people</h2>
      <div className="row">
        <input className="wide" placeholder="Project key, for example ABC" value={key} onChange={(e) => setKey(e.target.value)} />
        <button onClick={() => ctx.run('readWork', { projectKey: key })} disabled={!key.trim()}>Read the work</button>
        {ctx.state.olderWork && <button onClick={() => ctx.run('readWork', { projectKey: ctx.state.olderWork!, older: true })}>Read older work of {ctx.state.olderWork}</button>}
      </div>
      <div className="row">
        <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="Role of the new person" value={role} onChange={(e) => setRole(e.target.value)}><option value="">Role</option>{(record.roleList ?? []).map((r) => <option key={r}>{r}</option>)}</select>
        <input className="n" type="number" min={0} placeholder="Days" value={days} onChange={(e) => setDays(e.target.value)} />
        <button onClick={add} disabled={!name.trim()}>Add the person</button>
      </div>
      {ctx.state.message && <p className="ok">{ctx.state.message}</p>}
      {problem && <p className="errline">{problem}.</p>}
    </div>
  );
}
