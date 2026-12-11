import { useEffect, useState } from 'react';
import { checkProfileProposal, editBandHi, newBandId, normalizeBand, phrase, PROFILE_TEMPLATES, profileFromTemplate, type Band, type Kind, type Profile, type Handling, handlingWords, meaningOf, PUBLISHED_LABELS, profileFromLabel } from '@cg/engine-cold-verdict';
import type { Ctx } from './ctx';
import { call, type TeamRead } from './backend';

const KINDS: Kind[] = ['fridge', 'frozen', 'biologic', 'room', 'other'];
const num = (s: string): number | null => (s.trim() === '' ? null : Number(s));

function blank(taken: string[]): Profile {
  let name = 'New product';
  for (let n = 2; taken.includes(name); n++) name = `New product ${n}`;
  return { product: name, kind: 'fridge', labelRange: { min: 2, max: 8 }, bands: [], discard: null, source: '', version: 1 };
}

/** One line on what is accepted, above the table that edits it. */
function summaryOf(p: Profile): string {
  const bands = p.bands.map((b) => `${b.notAllowed ? 'not allowed' : b.hours === null ? 'hours not set' : `${b.hours} hours`} ${phrase(b.lo, b.hi)}`);
  const who = p.acceptedBy ? `Accepted by ${p.acceptedBy}` : 'Not accepted yet';
  return `${who}. ${bands.length ? bands.join('; ') : 'No bands yet'}${handlingWords(p.handling)}.${p.source.trim() ? ` Source: ${p.source.trim()}` : ' No source named.'}`;
}

export function ProductScreen({ ctx }: { ctx: Ctx }) {
  const profiles = ctx.state.profiles;
  const [chosen, setChosen] = useState(profiles[0]?.product ?? '');
  const p = profiles.find((x) => x.product === chosen) ?? null;
  const [draft, setDraft] = useState<Profile | null>(p);
  const [err, setErr] = useState<string[] | null>(null);
  const [sure, setSure] = useState(false);
  const [moreBands, setMoreBands] = useState(false);
  const [teams, setTeams] = useState<string[]>([]);
  const readTeams = () => void call<TeamRead>('readQualityTeam').then((r) => setTeams(r.teams)).catch(() => setTeams([]));
  // an allowance accepted elsewhere on the screen, such as a suggestion of the agent, replaces the draft
  const stored = p ? `${p.product} ${p.version} ${p.acceptedBy ?? ''}` : '';
  useEffect(() => { if (p) setDraft(p); }, [stored]); // eslint-disable-line react-hooks/exhaustive-deps
  // the signed in person accepts; the server writes the name from the account, whatever the screen sends
  const me = ctx.state.viewer.owner ? ctx.state.viewer.name : '';

  const profileProposals = ctx.state.proposals.filter((x) => x.kind === 'profile');
  const proposalPanel = profileProposals.length > 0 && (
    <div className="panel">
      <h2>Allowances suggested by the agent <span className="count">{profileProposals.length}</span></h2>
      <p className="muted">A suggestion is not used until a named quality person accepts it.</p>
      <table className="grid"><tbody>
        {profileProposals.map((x) => (
          <tr key={x.id}><td><strong>{x.target}</strong></td><td>{x.summary}<Proposed value={x.value} /></td>
            <td>{!ctx.state.viewer.owner ? (ctx.state.fairUse.ok ? <span className="errline">Only a quality person accepts</span> : null) : (<><button className="primary" onClick={() => { setChosen(x.target); ctx.run('acceptProposal', { id: x.id }); }}>Accept as {me}</button> <button onClick={() => ctx.run('rejectProposal', { id: x.id })}>Reject</button></>)}</td></tr>
        ))}
      </tbody></table>
    </div>
  );

  const add = () => { const next = blank(profiles.map((x) => x.product)); setChosen(''); setDraft(next); setErr(null); };
  const fromTemplate = (name: string) => { setChosen(''); setDraft(profileFromTemplate(name, profiles.map((x) => x.product))); setErr(null); };
  const fromLabel = (name: string) => { setChosen(''); setDraft(profileFromLabel(name, profiles.map((x) => x.product))); setErr(null); };
  const templates = (
    <>
      <div className="row"><span className="muted">Or start from a shape:</span>{PROFILE_TEMPLATES.map((t) => <button key={t.name} disabled={!me} onClick={() => fromTemplate(t.name)}>{t.name}</button>)}</div>
      <div className="row"><span className="muted">Or from a published label:</span>{PUBLISHED_LABELS.map((l) => <button key={l.name} disabled={!me} onClick={() => fromLabel(l.name)}>{l.name}</button>)}</div>
    </>
  );

  if (!draft) {
    return (
      <section>
        {proposalPanel}
        <div className="panel empty">
          <h2>No allowance on file</h2>
          <p>Verdicts will be Hold until a quality person has accepted an allowance: the app never invents a limit.</p>
          <ol className="steps">
            <li>1. Start from a shape or a published label, below, or start empty.</li>
            <li>2. Type the hours from the maker's letter for each band.</li>
            <li>3. Read "What this means", name the source, then accept.</li>
          </ol>
          {templates}
          <div className="row"><button disabled={!me} onClick={add}>Or start with an empty allowance</button></div>
          <p className="muted">Enter the bands from the maker's letter. The chat agent can suggest them from a letter you paste.</p>
        </div>
      </section>
    );
  }
  const set = (patch: Partial<Profile>) => setDraft({ ...draft, ...patch });
  // a rule that is switched off leaves nothing behind
  const handle = (patch: Handling) => {
    const next = Object.fromEntries(Object.entries({ ...(draft.handling ?? {}), ...patch }).filter(([, v]) => v !== undefined)) as Handling;
    set({ handling: Object.keys(next).length ? next : undefined });
  };
  const setBand = (i: number, patch: Partial<Band>) => set({ bands: draft.bands.map((b, k) => (k === i ? { ...b, ...patch } : b)) });

  function save(accept: boolean) {
    // a band left without a name takes it from its own numbers
    const bands = draft!.bands.map((b) => normalizeBand({ ...b, name: b.name.trim() || phrase(b.lo, b.hi) }, draft!.labelRange));
    const check = checkProfileProposal({
      product: draft!.product, kind: draft!.kind, labelRange: draft!.labelRange, source: draft!.source, totalHours: draft!.totalHours, handling: draft!.handling,
      bands: bands.map((b) => ({ name: b.name, lo: b.lo, hi: b.hi, hours: b.hours, notAllowed: b.notAllowed, maxStretchHours: b.maxStretchHours })),
    });
    // a draft that is not accepted may still lack its source or its bands, as on the server
    const wrong = check.ok ? [] : check.reasons.filter((x) => accept || !/no source|no bands/.test(x));
    if (wrong.length) { setErr(wrong); return; }
    const name = draft!.product.trim();
    if (name !== chosen && profiles.some((x) => x.product.toLowerCase() === name.toLowerCase())) { setErr([`There is already a product named ${name}`]); return; }
    setErr(null);
    const next: Profile = { ...draft!, bands, product: name, version: (p?.version ?? 0) + 1, acceptedBy: accept ? me : undefined };
    const list = p ? profiles.map((x) => (x.product === p.product ? next : x)) : [...profiles, next];
    ctx.save('saveProfile', { profile: next, previous: p?.product }, { profiles: list, profile: list[0] });
    setChosen(name);
    setDraft(next);
  }
  function remove() {
    const list = profiles.filter((x) => x.product !== chosen);
    ctx.save('saveProfile', { profile: null, product: chosen }, { profiles: list, profile: list[0] ?? null });
    setChosen(list[0]?.product ?? '');
    setDraft(list[0] ?? null);
  }

  return (
    <section>
      {proposalPanel}
      <div className="row">
        {profiles.length > 0 && <label>Product <select value={chosen} onChange={(e) => { setChosen(e.target.value); setDraft(profiles.find((x) => x.product === e.target.value) ?? null); setErr(null); }}>{!p && <option value="">New</option>}{profiles.map((x) => <option key={x.product}>{x.product}</option>)}</select></label>}
        <button disabled={!me} onClick={add}>Add another product</button>
      </div>
      {templates}
      {!p && draft.source.includes('openFDA set id') && <p className="muted">The hours and rules are from a published US label, named below. Read them against the document of your own product, then accept.</p>}
      {!p && draft.bands.length > 0 && draft.bands.some((b) => !b.notAllowed && b.hours === null) && <p className="muted">A shape gives the bands only. Type the hours from your maker's letter, name that letter, then accept.</p>}
      <fieldset disabled={!me} className="plainset"><div className="panel">
        <h2>{draft.product} <span className="muted">version {draft.version}</span></h2>
        <p className="accepted">{summaryOf(draft)}</p>
        <h3 className="step">Step 1. The product</h3>
        <div className="row">
          <label>Product name <input value={draft.product} onChange={(e) => set({ product: e.target.value })} /></label>
          <label>Kind <select value={draft.kind} onChange={(e) => set({ kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label>Label range <input className="n" type="number" value={draft.labelRange.min} onChange={(e) => set({ labelRange: { ...draft.labelRange, min: Number(e.target.value) } })} /> to <input className="n" type="number" value={draft.labelRange.max} onChange={(e) => set({ labelRange: { ...draft.labelRange, max: Number(e.target.value) } })} /> degrees</label>
        </div>
        <h3 className="step">Step 2. The bands: how many hours the maker allows in each</h3>
        <p className="muted">A band is a range of temperature. The allowance is the hours the maker's letter lets a lot spend in it over its whole life.</p>
        <table className="grid bands">
          <thead><tr><th>Band</th><th>Above</th><th>Up to</th><th>Allowed hours in the lot's life</th><th>Longest one stretch</th><th>Not allowed</th><th /></tr></thead>
          <tbody>
            {draft.bands.slice(0, 3).map((b, i) => (
              <tr key={b.id}>
                <td className="bandname"><input aria-label={`Name of band ${i + 1}`} placeholder={phrase(b.lo, b.hi)} value={b.name} onChange={(e) => setBand(i, { name: e.target.value })} /></td>
                <td><input className="n" aria-label={`Above, band ${i + 1}`} type="number" value={b.lo ?? ''} onChange={(e) => setBand(i, { lo: num(e.target.value) })} /></td>
                <td><input className="n" aria-label={`Up to, band ${i + 1}`} type="number" value={b.hi ?? ''} onChange={(e) => setBand(i, editBandHi(b, num(e.target.value)))} /></td>
                <td><input className="n" aria-label={`Hours of band ${i + 1}`} type="number" disabled={!!b.notAllowed} value={b.hours ?? ''} onChange={(e) => setBand(i, { hours: num(e.target.value) })} /></td>
                <td><input className="n" aria-label={`Longest stretch of band ${i + 1}`} type="number" placeholder="none" disabled={!!b.notAllowed} value={b.maxStretchHours ?? ''} onChange={(e) => setBand(i, { maxStretchHours: num(e.target.value) ?? undefined })} /></td>
                <td><input type="checkbox" aria-label={`Not allowed, band ${i + 1}`} checked={!!b.notAllowed} onChange={(e) => setBand(i, { notAllowed: e.target.checked, hours: e.target.checked ? null : b.hours, maxStretchHours: e.target.checked ? undefined : b.maxStretchHours })} /></td>
                <td><button onClick={() => set({ bands: draft.bands.filter((_, k) => k !== i) })}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {draft.bands.length > 3 && (
          <details className="fold more" open={moreBands} onToggle={(e) => setMoreBands((e.currentTarget as HTMLDetailsElement).open)}>
            <summary>More bands ({draft.bands.length - 3})</summary>
            <table className="grid bands"><tbody>
            {draft.bands.slice(3).map((b, j) => { const i = j + 3; return (
              <tr key={b.id}>
                <td className="bandname"><input aria-label={`Name of band ${i + 1}`} placeholder={phrase(b.lo, b.hi)} value={b.name} onChange={(e) => setBand(i, { name: e.target.value })} /></td>
                <td><input className="n" aria-label={`Above, band ${i + 1}`} type="number" value={b.lo ?? ''} onChange={(e) => setBand(i, { lo: num(e.target.value) })} /></td>
                <td><input className="n" aria-label={`Up to, band ${i + 1}`} type="number" value={b.hi ?? ''} onChange={(e) => setBand(i, editBandHi(b, num(e.target.value)))} /></td>
                <td><input className="n" aria-label={`Hours of band ${i + 1}`} type="number" disabled={!!b.notAllowed} value={b.hours ?? ''} onChange={(e) => setBand(i, { hours: num(e.target.value) })} /></td>
                <td><input className="n" aria-label={`Longest stretch of band ${i + 1}`} type="number" placeholder="none" disabled={!!b.notAllowed} value={b.maxStretchHours ?? ''} onChange={(e) => setBand(i, { maxStretchHours: num(e.target.value) ?? undefined })} /></td>
                <td><input type="checkbox" aria-label={`Not allowed, band ${i + 1}`} checked={!!b.notAllowed} onChange={(e) => setBand(i, { notAllowed: e.target.checked, hours: e.target.checked ? null : b.hours, maxStretchHours: e.target.checked ? undefined : b.maxStretchHours })} /></td>
                <td><button onClick={() => set({ bands: draft.bands.filter((_, k) => k !== i) })}>Remove</button></td>
              </tr>
            );})}
            </tbody></table>
          </details>
        )}
        <button onClick={() => { if (draft.bands.length >= 3) setMoreBands(true); set({ bands: [...draft.bands, { id: newBandId(draft.bands), name: '', lo: draft.labelRange.max, loIncl: false, hi: null, hiIncl: false, hours: null }] }); }}>Add a band</button>
        <details className="fold more" open={!!(draft.discard?.below !== undefined || draft.discard?.above !== undefined || draft.totalHours !== undefined || draft.maxNoDataMinutes !== undefined || draft.handling)}>
        <summary>More limits: discard readings, total hours, handling rules</summary>
        <div className="row">
          <label>Discard below <input className="n" type="number" value={draft.discard?.below ?? ''} onChange={(e) => set({ discard: { ...(draft.discard ?? {}), below: num(e.target.value) ?? undefined } })} /> degrees</label>
          <label>Discard above <input className="n" type="number" value={draft.discard?.above ?? ''} onChange={(e) => set({ discard: { ...(draft.discard ?? {}), above: num(e.target.value) ?? undefined } })} /> degrees</label>
          <label>Most hours outside the range in all <input className="n" type="number" min={0} placeholder="none" aria-label="Most hours outside the range in all" value={draft.totalHours ?? ''} onChange={(e) => set({ totalHours: num(e.target.value) ?? undefined })} /></label>
          <label>Most minutes with no readings <input className="n" type="number" min={0} placeholder="30" value={draft.maxNoDataMinutes ?? ''} onChange={(e) => set({ maxNoDataMinutes: e.target.value.trim() === '' ? undefined : Math.max(0, Number(e.target.value)) })} /></label>
        </div>
        <div className="row" role="group" aria-label="Rules about handling">
          <strong>Handling rules from the label</strong>
          <label><input type="checkbox" checked={!!draft.handling?.oneTime} onChange={(e) => handle({ oneTime: e.target.checked || undefined })} /> One time out only</label>
          <label><input type="checkbox" checked={!!draft.handling?.noReturn} onChange={(e) => handle({ noReturn: e.target.checked || undefined })} /> Not back in the fridge once out</label>
          <label>Use within <input className="n" type="number" min={0} placeholder="none" aria-label="Days to use it within" value={draft.handling?.useWithinHours === undefined ? '' : draft.handling.useWithinHours / 24} onChange={(e) => handle({ useWithinHours: e.target.value.trim() === '' ? undefined : Number(e.target.value) * 24 })} /> days of first leaving the range</label>
          {(draft.handling?.oneTime || draft.handling?.noReturn || draft.handling?.useWithinHours !== undefined) && (
            <label>A stretch under <input className="n" type="number" min={0} placeholder="60" aria-label="Minutes before it counts as taken out" value={draft.handling?.outMinutes ?? ''} onChange={(e) => handle({ outMinutes: e.target.value.trim() === '' ? undefined : Number(e.target.value) })} /> minutes is not counted</label>
          )}
        </div>
        </details>
        <h3 className="step">Step 3. The maker's document, the team, then accept</h3>
        <label className="wide">Source (the maker's own document) <textarea rows={2} value={draft.source} onChange={(e) => set({ source: e.target.value })} /></label>
        <div className="row">
          <label>Team that takes its holds <input aria-label="Team that takes its holds" list="teams" placeholder="none" value={draft.team ?? ''} onChange={(e) => set({ team: e.target.value || undefined })} /></label>
          <datalist id="teams">{teams.map((t) => <option key={t} value={t} />)}</datalist>
          <button onClick={readTeams}>Find my teams</button>
        </div>
        <div className="meaning" aria-label="What this allowance means">
          <h3>What this means</h3>
          <ul>{meaningOf({ ...draft, acceptedBy: p?.acceptedBy }).map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
        {p?.acceptedBy ? <p className="ok">Accepted by {p.acceptedBy}.</p> : <p className="errline">Not accepted. A profile is not used until a quality person accepts it.</p>}
        {err && <ul className="errline">{err.map((e) => <li key={e}>{e}.</li>)}</ul>}
        <div className="row">
          <button className="primary" onClick={() => save(true)} disabled={!me}>Save and accept{me ? ` as ${me}` : ''}</button>
          <button onClick={() => save(false)}>Save without accepting</button>
          {p && (sure
            ? <><button onClick={() => { setSure(false); remove(); }}>Yes, delete the allowance of {p.product}</button><button onClick={() => setSure(false)}>Keep it</button></>
            : <button onClick={() => setSure(true)}>Delete the allowance</button>)}
        </div>
      </div></fieldset>
    </section>
  );
}

/** Everything that would be accepted, shown before the button is pressed. */
function Proposed({ value }: { value: unknown }) {
  const v = value as { kind: string; labelRange: { min: number; max: number }; bands: { name: string; hours: number | null; notAllowed: boolean }[]; discard?: { below?: number; above?: number } | null };
  return (
    <ul className="facts">
      <li>Kind {v.kind}. Label range {v.labelRange.min} to {v.labelRange.max} degrees.</li>
      {v.bands.map((b) => <li key={b.name}>{b.name}: {b.notAllowed ? 'not allowed' : `${b.hours} hours`}</li>)}
      <li>{v.discard ? `Discard${v.discard.below !== undefined ? ` below ${v.discard.below}` : ''}${v.discard.above !== undefined ? ` above ${v.discard.above}` : ''} degrees` : 'No discard rule'}</li>
    </ul>
  );
}
