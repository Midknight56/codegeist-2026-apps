import { useMemo, useState } from 'react';
import { addAssets, applyMarks, isPlaceholder, matchesChip, ORIGINS, parseFileList, parseOriginList, readOriginMark, removeAsset, setAssetKind, setLicence, setOrigin, setPlaceholder, type Asset, type AssetKind, type Origin } from '@cg/engine-made-by';
import type { Ctx } from './ctx';

const LABEL: Record<Origin, string> = {
  handmade: 'Handmade', bought: 'Bought', 'edited-ai': 'Edited with AI', 'made-ai': 'Made with AI', placeholder: 'Placeholder', algorithm: 'Algorithm, no outside data set',
};
const KINDS: AssetKind[] = ['art', 'sound', 'narrative', 'localization', 'code', 'other'];
const PAGE = 40;
type Filter = Origin | 'none' | 'all';


export function AssetsScreen({ ctx, start = 'all' }: { ctx: Ctx; start?: string }) {
  const { record } = ctx;
  const ro = !ctx.state.viewer.owner;
  const [filter, setFilter] = useState<Filter>(start as Filter);
  const [shown, setShown] = useState(PAGE);
  // kind, in the game and Remove wait until the person asks for them
  const [more, setMore] = useState(false);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [added, setAdded] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<Origin>('handmade');
  const pickOne = (id: string, on: boolean) => setPicked((was) => { const next = new Set(was); if (on) next.add(id); else next.delete(id); return next; });
  const setMany = () => { ctx.update((r) => [...picked].reduce((x, id) => setOrigin(x, id, bulk), r)); setPicked(new Set()); };
  const [removing, setRemoving] = useState('');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const f of ['none', ...ORIGINS] as Filter[]) c[f] = record.assets.filter((a) => matchesChip(a, f)).length;
    return c;
  }, [record.assets]);

  const wanted = search.trim().toLowerCase();
  // a fix button of the gate may name exact assets, gone ones included
  const named = String(filter).startsWith('ids:') ? new Set(String(filter).slice(4).split(',')) : null;
  const list = record.assets.filter((a) => (named ? named.has(a.id) : matchesChip(a, filter)) && (!wanted || `${a.name} ${a.file ?? ''}`.toLowerCase().includes(wanted)));

  async function drop(files: FileList | null) {
    if (!files) return;
    const out: Mark[] = [];
    for (const f of Array.from(files)) {
      // the mark is plain text near the start of a picture, and near the start or the end of sound and video
      const part = 4 * 1024 * 1024;
      let mark = readOriginMark(new Uint8Array(await f.slice(0, part).arrayBuffer()));
      if (!mark.found && f.size > part) mark = readOriginMark(new Uint8Array(await f.slice(-part).arrayBuffer()));
      out.push({ name: f.name, message: mark.message, origin: mark.suggests ?? undefined });
    }
    setMarks(out);
    setAdded('');
  }
  function addMarked() {
    const r = applyMarks(ctx.record, marks.map((m) => ({ name: m.name, origin: m.origin })));
    ctx.update(() => r.record);
    setAdded(`Added ${r.added}. Set the origin of ${r.updated} already there. ${r.kept} unchanged.`);
    setMarks([]);
  }

  if (record.assets.length === 0) {
    return <fieldset disabled={ro} className="plainset"><div className="panel empty"><h2>No assets yet</h2><p>Paste a list of files, or drop the files themselves and add them.</p><AddFiles ctx={ctx} /><DropZone onFiles={drop} marks={marks} onAdd={addMarked} added={added} /></div></fieldset>;
  }

  const proposals = ctx.state.proposals.filter((p) => p.kind === 'origin');
  const proposalPanel = proposals.length > 0 && (
    <div className="panel">
      <h2>Suggested by the agent <span className="count">{proposals.length}</span></h2>
      <p className="muted">A suggestion changes nothing until a person accepts it.</p>
      <table className="grid"><tbody>
        {proposals.map((p) => (
          <tr key={p.id}><td>{p.targetName}</td><td><strong>{LABEL[p.value as Origin] ?? p.value}</strong>{p.placeholder && <span className="muted">, placeholder</span>}</td><td className="muted">{p.at}</td>
            <td><button className="gold" disabled={ro} onClick={() => ctx.run('acceptProposal', { id: p.id })}>Accept</button> <button disabled={ro} onClick={() => ctx.run('rejectProposal', { id: p.id })}>Reject</button></td></tr>
        ))}
      </tbody></table>
    </div>
  );

  return (
    <section>
      {proposalPanel}
      <div className="chips">
        <button className={filter === 'all' ? 'chip on' : 'chip'} onClick={() => setFilter('all')}>All {record.assets.length}</button>
        {ORIGINS.filter((o) => o !== 'placeholder').map((o) => <button key={o} className={filter === o ? 'chip on' : 'chip'} onClick={() => setFilter(o)}>{LABEL[o]} {counts[o]}</button>)}
        <button className={filter === 'none' ? 'chip on warn' : 'chip warn'} onClick={() => setFilter('none')}>No origin {counts.none}</button>
        <span className="replace">
          <span className="chipsep">Still to replace:</span>
          <button className={filter === 'placeholder' ? 'chip on' : 'chip'} onClick={() => setFilter('placeholder')}>Placeholder {counts.placeholder}</button>
        </span>
      </div>
      <label className="field">Search assets<input className="wide" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }} /></label>
      <fieldset disabled={ro} className="plainset">
        {named && <p className="muted">Showing the {named.size === 1 ? 'asset' : `${named.size} assets`} the gate named. <button className="link" onClick={() => setFilter('all')}>Show all</button></p>}
        <div className="row bulk">
          <button onClick={() => setPicked(new Set(list.map((a) => a.id)))}>Select all {list.length} shown by this filter</button>
          {picked.size > 0 && (
            <>
              <span>{picked.size} selected.</span>
              <label>Origin <select aria-label="Origin for the selected" value={bulk} onChange={(e) => setBulk(e.target.value as Origin)}>{ORIGINS.filter((o) => o !== 'placeholder').map((o) => <option key={o} value={o}>{LABEL[o]}</option>)}</select></label>
              <button className="gold" onClick={setMany}>Set the origin of {picked.size}</button>
              <button onClick={() => setPicked(new Set())}>Clear the selection</button>
            </>
          )}
        </div>
        <label className="check"><input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} />Show kind, in the game and Remove</label>
        <table className="grid assetlist">
          <thead><tr><th>Asset</th><th>Origin</th>{more && <th>Kind</th>}<th>Replace before ship</th>{more && <th>In the game</th>}{more && <th></th>}</tr></thead>
          <tbody>
            {list.slice(0, shown).map((a) => (
              <tr key={a.id} className={isPlaceholder(a) && !a.removedInBuild ? 'ph' : ''}>
                <td><input type="checkbox" className="pick" aria-label={`Select ${a.name}`} checked={picked.has(a.id)} onChange={(e) => pickOne(a.id, e.target.checked)} />{a.name}{a.removedInBuild && <span className="tag"> {isPlaceholder(a) ? 'placeholder, removed in' : 'removed in'} {a.removedInBuild}</span>}<br /><code>{a.file}</code>
                  {a.loggedBy && <span className="muted line">Logged by {a.loggedBy} on {a.loggedOn}</span>}
                  {!!a.history?.length && <span className="muted line">Was: {a.history.map((o) => LABEL[o]).join(', ')}</span>}
                </td>
                <td>
                  <select aria-label={`Origin: ${a.name}`} value={a.origin ?? ''} onChange={(e) => ctx.update((r) => setOrigin(r, a.id, (e.target.value || undefined) as Origin | undefined))}>
                    <option value="">No origin</option>
                    {a.origin === 'placeholder' && <option value="placeholder">Placeholder, source not set</option>}
                    {ORIGINS.filter((o) => o !== 'placeholder').map((o) => <option key={o} value={o}>{LABEL[o]}</option>)}
                  </select>
                  {a.origin === 'bought' && (
                    <span className="licence">
                      <label className="check"><input type="checkbox" checked={!!a.sellerStatesAi} onChange={(e) => ctx.update((r) => ({ ...r, assets: r.assets.map((x) => (x.id === a.id ? { ...x, sellerStatesAi: e.target.checked || undefined } : x)) }))} />The seller says AI made it</label>
                      <input className="wide" aria-label={`Licence of ${a.name}`} placeholder="Licence" defaultValue={a.licence?.text ?? ''} onBlur={(e) => ctx.update((r) => setLicence(r, a.id, { text: e.target.value, creditLine: r.assets.find((x) => x.id === a.id)?.licence?.creditLine ?? '' }))} />
                      <input className="wide" aria-label={`Credit line of ${a.name}`} placeholder="Credit line, if it asks for one" defaultValue={a.licence?.creditLine ?? ''} onBlur={(e) => ctx.update((r) => setLicence(r, a.id, { text: r.assets.find((x) => x.id === a.id)?.licence?.text ?? '', creditLine: e.target.value }))} />
                    </span>
                  )}
                </td>
                {more && <td><select aria-label={`Kind: ${a.name}`} value={a.kind} onChange={(e) => ctx.update((r) => setAssetKind(r, a.id, e.target.value as AssetKind))}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></td>}
                <td>{a.removedInBuild
                  ? <span className="muted">{isPlaceholder(a) ? 'replaced' : 'removed'}</span>
                  : <label className="check"><input type="checkbox" aria-label={`Placeholder: ${a.name}`} checked={isPlaceholder(a)} onChange={(e) => ctx.update((r) => setPlaceholder(r, a.id, e.target.checked))} />placeholder</label>}</td>
                {more && <td>{a.removedInBuild ? <span className="muted">Gone since {a.removedInBuild}</span> : <button className={a.ships === 'ships' ? 'pill on' : 'pill'} onClick={() => ctx.update((r) => ({ ...r, assets: r.assets.map((x) => (x.id === a.id ? { ...x, ships: x.ships === 'ships' ? 'behind' : 'ships' } : x)) }))}>{a.ships === 'ships' ? 'Ships in the game' : 'Behind the scenes'}</button>}</td>}
                {more && <td>{removing === a.id
                  ? <button onClick={() => { ctx.update((r) => removeAsset(r, a.id)); setRemoving(''); }}>Yes, remove</button>
                  : <button aria-label={`Remove ${a.name}`} onClick={() => setRemoving(a.id)}>Remove</button>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </fieldset>
      {list.length > shown && <button onClick={() => setShown(shown + PAGE)}>Show more ({list.length - shown} left)</button>}
      <fieldset disabled={ro} className="plainset">
        <AddFiles ctx={ctx} />
        <DropZone onFiles={drop} marks={marks} onAdd={addMarked} added={added} />
      </fieldset>
    </section>
  );
}

interface Mark { name: string; message: string; origin?: Origin }

function AddFiles({ ctx }: { ctx: Ctx }) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [origin, setOriginOf] = useState<Origin | ''>('');
  const [problems, setProblems] = useState<string[]>([]);
  function add() {
    // a line may carry its own origin ("path, origin" or an attribution file as JSON); the choice below fills in for the rest
    const read = parseOriginList(text);
    const r = addAssets(ctx.record, read.items.map((x) => ({ file: x.file, ...(x.origin ? { origin: x.origin } : origin ? { origin } : {}) })));
    ctx.update(() => r.record);
    setNote(`Added ${r.added}. ${r.skipped} ${r.skipped === 1 ? 'was' : 'were'} already there.`);
    setProblems(read.problems);
    setText('');
  }
  return (
    <div className="panel">
      <h2>Add assets</h2>
      <textarea rows={3} placeholder="One file path per line, for example art/hero.png. Or a path and its origin: art/hero.png, handmade. A JSON attribution file works too." value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row"><label>Their origin <select aria-label="Origin of the pasted files" value={origin} onChange={(e) => setOriginOf(e.target.value as Origin | '')}><option value="">Set later</option>{ORIGINS.filter((o) => o !== 'placeholder').map((o) => <option key={o} value={o}>{LABEL[o]}</option>)}</select></label><button className="gold" onClick={add} disabled={!text.trim()}>Add to the record</button>{note && <span className="ok">{note}</span>}</div>
      {problems.length > 0 && <ul className="errline">{problems.map((x) => <li key={x}>{x}</li>)}</ul>}
    </div>
  );
}

function DropZone({ onFiles, marks, onAdd, added }: { onFiles: (f: FileList | null) => void; marks: Mark[]; onAdd: () => void; added: string }) {
  return (
    <div className="panel" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
      <h2>Drop files</h2>
      <p className="muted">Pictures, sound, video and documents are read in this window for an origin mark (XMP) in their own data. A mark can be removed, so no mark does not mean the file is human made.</p>
      <input type="file" multiple accept="image/*,audio/*,video/*,.pdf,.psd,.svg" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      {marks.length > 0 && <ul className="files">{marks.map((m) => <li key={m.name}><code>{m.name}</code> {m.message}</li>)}</ul>}
      {marks.length > 0 && <button onClick={onAdd}>Add these to the record</button>}
      {added && <p className="ok" role="status">{added}</p>}
    </div>
  );
}
