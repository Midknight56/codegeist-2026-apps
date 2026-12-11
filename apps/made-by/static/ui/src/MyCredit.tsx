import { useState } from 'react';
import { checkRole, linkAccount, type Person } from '@cg/engine-made-by';
import { call, type AppState } from './backend';
import type { Ctx } from './ctx';
import { PeoplePicker, type Found } from './PeoplePicker';

/** "How I want to be credited": each person sets the name and role they want shown, or opts out in writing. */
export function MyCredit({ ctx }: { ctx: Ctx }) {
  const { record } = ctx;
  const linked = ctx.state.viewer.linkedPersonId;
  const mine = !ctx.state.viewer.owner;
  const [id, setId] = useState(mine ? linked ?? '' : record.people[0]?.id ?? '');
  const p = record.people.find((x) => x.id === id);
  const [name, setName] = useState(p?.wantedName ?? '');
  const [role, setRole] = useState('');
  const [find, setFind] = useState('');
  const [statement, setStatement] = useState('');
  // the signed in person is who writes the request down
  const [recordedBy, setRecordedBy] = useState(ctx.state.viewer.name || 'Producer');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  if (mine && !linked) {
    return (
      <div className="panel empty">
        <h2>Your account is not on the credits yet</h2>
        <p>This page is where you say how your name and role are shown. It opens once the owner has linked your account to your name.</p>
        <ol>
          <li>Ask the owner of the game record to open "My credit".</li>
          <li>They pick your name and press "Link" beside your account.</li>
          <li>Come back here. You set your name and role, or opt out in writing.</li>
        </ol>
        <p className="muted">Until then you can read the credits. You cannot change them.</p>
      </div>
    );
  }
  if (record.people.length === 0) return <div className="panel empty"><h2>No people yet</h2><p>The name from your account shows here, to confirm.</p></div>;
  if (!p) return null;

  const pick = (v: string) => { setId(v); setErr(null); setOk(null); setName(record.people.find((x) => x.id === v)?.wantedName ?? ''); setRole(''); setStatement(''); };
  function link(found: Found) {
    const r = linkAccount(record, id, found.accountId);
    if (!r.ok) { setErr(r.reason + '.'); return; }
    ctx.update(() => r.record);
    setErr(null); setOk(`Linked to ${found.name}. That account sets its own name and role now.`);
  }
  const patch = (fn: (x: Person) => Person) => ctx.update((r) => ({ ...r, people: r.people.map((x) => (x.id === p.id ? fn(x) : x)) }));
  const proposals = ctx.state.proposals.filter((x) => x.kind === 'role' && x.targetId === p.id);

  /** A person changes only their own entry, on the server. The owner may change any entry. */
  async function sendMine(input: Record<string, unknown>, done: string) {
    const r = await call<AppState>('saveMyCredit', { gameId: ctx.gameId, ...input });
    if (r.notice) { setErr(r.notice); return; }
    ctx.reload();
    setOk(done);
  }
  function save() {
    setErr(null); setOk(null);
    if (role.trim()) {
      const bad = checkRole(role, record.roleList ?? []);
      if (bad) { setErr(bad + '.'); return; }
    }
    if (mine) { void sendMine({ wantedName: name, wantedRole: role }, role && ![p!.role, ...(p!.roles ?? []), p!.wantedRole].includes(role) ? `Saved. The role ${role} is asked of the owner.` : 'Saved. The credits show this from now on.'); return; }
    // an emptied name goes back to the account name
    patch((x) => ({ ...x, wantedName: name.trim() || undefined, wantedRole: role.trim() || x.wantedRole }));
    setOk('Saved. The credits show this from now on.');
  }
  function optOut() {
    setErr(null); setOk(null);
    if (!statement.trim()) { setErr('An opt out needs the person\'s own written statement, or where it is kept.'); return; }
    if (mine) { void sendMine({ optOutStatement: statement }, 'Recorded. You are not listed.'); return; }
    if (!recordedBy.trim()) { setErr('Say who wrote the request down.'); return; }
    patch((x) => ({ ...x, optOut: { on: ctx.today, recordedBy: recordedBy.trim(), statement: statement.trim() } }));
    setOk('Recorded. This person is not listed.');
  }

  function undoOptOut() {
    setErr(null); setOk(null);
    if (mine) { void sendMine({ removeOptOut: true }, 'You are listed again.'); return; }
    patch((x) => { const { optOut: _o, ...rest } = x; return rest; });
    setOk('The opt out is removed. This person is listed again.');
  }

  return (
    <section>
      {!mine && <p className="muted">Each person sets how they are named. Pick a person, link their account, and from then on they set their own name and role here.</p>}
      {!mine && (
        <div className="row">
          <label>Find <input aria-label="Find a person on the record" placeholder="Name or role" value={find} onChange={(e) => { setFind(e.target.value); const hit = record.people.find((x) => `${x.name} ${x.role}`.toLowerCase().includes(e.target.value.trim().toLowerCase())); if (e.target.value.trim() && hit) pick(hit.id); }} /></label>
          <label>Person <select value={id} onChange={(e) => pick(e.target.value)}>{record.people.filter((x) => x.id === id || !find.trim() || `${x.name} ${x.role}`.toLowerCase().includes(find.trim().toLowerCase())).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        </div>
      )}
      <div className="panel">
        <h2>How I want to be credited</h2>
        <p>{p.accountId ? 'Account name' : 'Name on record'}: <strong>{p.name}</strong>. Role on record: <strong>{p.role}</strong>.{p.wantedName || p.wantedRole ? ` Shown as: ${p.wantedName ?? p.name}, ${p.wantedRole ?? p.role}.` : ''}</p>
        <div className="row">
          <label className="field">Name to show<input placeholder={p.name} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field">Role to show<select value={role} onChange={(e) => setRole(e.target.value)}><option value="">{p.wantedRole ?? p.role}</option>{(record.roleList ?? []).filter((r) => r !== (p.wantedRole ?? p.role)).map((r) => <option key={r}>{r}</option>)}</select></label>
        </div>
        <button className="gold" onClick={save}>Confirm</button>
        {!mine && (
          <>
            <p className="muted">{p.accountId ? 'An account is linked. Pick another to change it.' : 'Link their account, so they set their own name and role.'}</p>
            <PeoplePicker verb="Link" onPick={link} />
          </>
        )}
        {proposals.map((x) => (
          <p key={x.id} className="muted">{x.askedBy === 'self' ? 'Asked by the person: the role' : 'The agent suggests the role'} <strong>{x.value}</strong>. {x.askedBy === 'self' && mine ? 'The owner decides.' : <><button onClick={() => ctx.run('acceptProposal', { id: x.id })}>Accept</button> <button onClick={() => ctx.run('rejectProposal', { id: x.id })}>Reject</button></>}</p>
        ))}
        {err && <p className="errline">{err}</p>}{ok && <p className="ok">{ok}</p>}
      </div>
      <div className="panel">
        <h2>Opt out, in writing</h2>
        <p className="muted">Only the person can ask to opt out. Record their written request here, with its date.</p>
        {p.optOut ? (
          <>
            <p className="ok">Opted out on {p.optOut.on}. Recorded by {p.optOut.recordedBy}.</p>
            <p>The written statement: "{p.optOut.statement}"</p>
            <button onClick={undoOptOut}>Undo the opt out</button>
          </>
        ) : (
          <>
            <textarea rows={2} placeholder="The person's own words, or where the written request is kept" value={statement} onChange={(e) => setStatement(e.target.value)} />
            <div className="row">{!mine && <label className="field">Recorded by<input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} /></label>}<button onClick={optOut}>Record the opt out</button></div>
          </>
        )}
      </div>
    </section>
  );
}
