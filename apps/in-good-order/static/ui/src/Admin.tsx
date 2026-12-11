import React, { useEffect, useState } from 'react';
import { invoke, view } from '@forge/bridge';
import type { Settings, Slot } from '@cg/engine-in-good-order';
import type { AdminData } from './types';
import bench from './bench-summary.json';
import { bannerOf, copy, plainError } from './copy';

const GROUPS: { title: string; keys: (keyof Settings)[] }[] = [
  { title: 'Photos: sharp enough, large enough, not a copy', keys: ['blurMinVariance', 'blurLookBelow', 'minLongSide', 'minShortSide', 'nearCopyMaxBits'] },
  { title: 'PDF pages: not blank', keys: ['blankInkShare'] },
  { title: 'Any file: size and the saved again sign', keys: ['maxServerBytes', 'savedAgainMinDays'] },
];

const LABELS: { key: keyof Settings; label: string; hint: string }[] = [
  { key: 'blurMinVariance', label: 'Blur: least sharpness score', hint: 'A photo scoring under this is "too blurred". Measured on real phone photos in REAL-PHOTOS.md.' },
  { key: 'blurLookBelow', label: 'Blur: look at photos up to this score', hint: 'A photo from the least score up to this is marked "cannot tell" and a person looks. Set it to the least score for no band.' },
  { key: 'minLongSide', label: 'Picture: least long side (pixels)', hint: 'The longer side of a photo must be at least this.' },
  { key: 'minShortSide', label: 'Picture: least short side (pixels)', hint: 'The shorter side must be at least this.' },
  { key: 'blankInkShare', label: 'Blank page: least share of ink', hint: `A page with a smaller share of marked pixels is blank. Bench: blank scans up to ${bench.blankMax}, pages with content from ${bench.contentMin}.` },
  { key: 'nearCopyMaxBits', label: 'Same picture: how alike two pictures may be (0 is identical)', hint: `Pictures that differ in this many bits or fewer count as nearly the same. Bench: copies up to ${bench.copyMax} bits, other pages from ${bench.otherMin}.` },
  { key: 'maxServerBytes', label: 'Largest file checked on the server (MB)', hint: 'Larger files are not checked here. They are marked "cannot tell" so a person can open them.' },
  { key: 'savedAgainMinDays', label: 'Saved again: report a change this many days after', hint: 'Information for the agent only. It does not fail a document.' },
];

const MB = 1024 * 1024;
/** The size limit is stored in bytes and shown in MB. */
const shown = (key: keyof Settings, v: number) => (key === 'maxServerBytes' ? Math.round((v / MB) * 10) / 10 : v);
const stored = (key: keyof Settings, v: number) => (key === 'maxServerBytes' ? Math.round(v * MB) : v);

const blank = (): Slot => ({ id: '', name: '', required: true, kinds: ['pdf', 'image'], keywords: [] });

/** Everything a proposed document asks for, in one line, so an admin knows what they accept. */
export function slotSentence(s: Slot): string {
  const kinds = s.kinds.length > 1 ? 'PDF or photo' : s.kinds[0] === 'pdf' ? 'PDF only' : 'photo only';
  const pages = s.minPages ? `, ${s.minPages} ${s.minPages === 1 ? 'page' : 'pages'} or more` : '';
  const words = s.keywords.length ? `. Found by the words: ${s.keywords.join(', ')}` : '';
  return `${s.name}: ${s.required ? 'required' : 'optional'}, ${kinds}${pages}${words}`;
}

export function Admin() {
  const [data, setData] = useState<AdminData | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [project, setProject] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [presentation, setPresentation] = useState(false);
  /** What is typed in each words box, kept as typed so a comma or a space can be entered. */
  const [typed, setTyped] = useState<Record<number, string>>({});
  /** Set on a project's own settings page: that project only. */
  const [fixed, setFixed] = useState(false);

  /** The request type being set up, or '' for all request types of the project. */
  const [requestType, setRequestType] = useState('');

  async function load(p = project, type = '') {
    try {
      const d = (await invoke('getAdmin', { projectKey: p, requestTypeId: type })) as AdminData;
      setData(d);
      setPresentation(!!d.presentation);
      setSettings(d.settings);
      setSlots(d.slots);
      setTyped({});
      if (!p && d.projects[0]) {
        setProject(d.projects[0].key);
        const d2 = (await invoke('getAdmin', { projectKey: d.projects[0].key })) as AdminData;
        setData(d2);
        setSlots(d2.slots);
      }
    } catch (e: any) {
      setError(plainError(e));
    }
  }
  useEffect(() => { (async () => {
    const own = String(((await view.getContext().catch(() => null)) as any)?.extension?.project?.key ?? '');
    if (own) { setFixed(true); setProject(own); }
    await load(own);
  })(); }, []);

  if (!data || !settings) return <div className="muted">{error ? <div className="banner error">{error}</div> : 'Loading...'}</div>;
  const c = copy(presentation);

  const typeName = data.requestTypes?.find((t) => t.id === requestType)?.name;
  async function useProjectList() {
    setError(null); setNote(null);
    try {
      await invoke('saveSlots', { projectKey: project, requestTypeId: requestType, slots: [] });
      setSlots([]);
      setNote(`"${typeName}" uses the list for all request types again.`);
    } catch (e: any) { setError(plainError(e)); }
  }
  async function useDefaultList() {
    setError(null); setNote(null);
    try {
      await invoke('saveSlots', { projectKey: project, slots: [] });
      setSlots([]);
      setTyped({});
      setNote(`${project} uses the default list again.`);
    } catch (e: any) { setError(plainError(e)); }
  }
  async function saveSlots() {
    setError(null); setNote(null);
    try {
      const out: any = await invoke('saveSlots', { projectKey: project, requestTypeId: requestType, slots: slots.map((s) => ({ ...s, keywords: s.keywords.length ? s.keywords : [s.name.toLowerCase()] })) });
      setSlots(out.slots);
      setNote(`Saved ${out.slots.length} documents for ${typeName ?? project}.`);
    } catch (e: any) { setError(plainError(e)); }
  }
  async function saveSettings() {
    setError(null); setNote(null);
    try {
      const out: any = await invoke('saveSettings', { settings });
      setSettings(out.settings);
      setNote('Saved the limits.');
    } catch (e: any) { setError(plainError(e)); }
  }
  const upd = (i: number, patch: Partial<Slot>) => setSlots(slots.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  return (
    <div>
      <h1>In Good Order: settings</h1>
      {error && <div className={bannerOf(error)} role="alert">{error}</div>}
      {note && <div className="banner info">{note}</div>}

      <section className="sheet">
      <h2>Documents for each project and request type</h2>
      <div className="row">
        <label>Project</label>
        <select value={project} disabled={fixed} onChange={(e) => { setProject(e.target.value); setRequestType(''); load(e.target.value); }}>
          {data.projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
        </select>
        {(data.requestTypes?.length ?? 0) > 0 && (
          <>
            <label>Request type</label>
            <select value={requestType} onChange={(e) => { setRequestType(e.target.value); load(project, e.target.value); }}>
              <option value="">All request types</option>
              {data.requestTypes!.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </>
        )}
      </div>
      <div className="small muted" style={{ margin: '6px 0 10px' }}>
        {slots.length === 0 ? (requestType ? 'No list of its own. This request type uses the list for all request types.' : 'No list saved. Requests in this project use a default list of 3 documents: Photo ID, Proof of address, Signed form.') : 'Words help the app guess which file is which. An agent can move a file to another slot.'}
      </div>
      {slots.length > 0 && <div className="slotedit slothead"><span>Document</span><span>Required</span><span>May be</span><span>Least pages</span><span>Words in the file</span><span /></div>}
      {slots.map((s, i) => (
        <div className="slotedit" key={i}>
          <input value={s.name} placeholder="Document name" onChange={(e) => upd(i, { name: e.target.value })} aria-label="Document name" />
          <label className="small"><input type="checkbox" checked={s.required} onChange={(e) => upd(i, { required: e.target.checked })} /> required</label>
          <select value={s.kinds.join('+')} onChange={(e) => upd(i, { kinds: e.target.value.split('+') as Slot['kinds'] })} aria-label="Kinds">
            <option value="pdf+image">PDF or photo</option><option value="pdf">PDF only</option><option value="image">Photo only</option>
          </select>
          <input type="number" min={1} value={s.minPages ?? ''} placeholder="pages" onChange={(e) => upd(i, { minPages: e.target.value ? Number(e.target.value) : undefined })} aria-label="Least pages" />
          <input value={typed[i] ?? s.keywords.join(', ')} placeholder="words in the file name, comma between" onChange={(e) => { setTyped({ ...typed, [i]: e.target.value }); upd(i, { keywords: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }); }} aria-label="Words" />
          <button className="quiet" onClick={() => { setSlots(slots.filter((_, k) => k !== i)); setTyped({}); }} aria-label="Remove this document">x</button>
        </div>
      ))}
      <div className="row">
        <button onClick={() => setSlots([...slots, blank()])}>Add a document</button>
        <button className="primary" onClick={saveSlots} disabled={!project || slots.length === 0}>Save the list</button>
        {requestType && slots.length > 0 && <button className="quiet" onClick={useProjectList}>Use the list for all request types</button>}
        {!requestType && slots.length > 0 && <button className="quiet" onClick={useDefaultList}>Back to the default list</button>}
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>{c.adminProposeTitle}</div>

      {data.proposal && (
        <div className="banner info" data-testid="proposal">
          <b>A list was proposed</b> for {data.proposal.requestTypeName ? `${data.proposal.requestTypeName} in ${project}` : project}. It is not in use until you accept it.
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{data.proposal.slots.map((x) => <li key={x.id}>{slotSentence(x)}</li>)}</ul>
          <div className="row" style={{ marginTop: 6 }}>
            <button className="primary" onClick={async () => { try { await invoke('acceptProposal', { projectKey: project }); setNote('The proposed list is now in use.'); const type = data.proposal?.requestTypeId ?? ''; setRequestType(type); load(project, type); } catch (e: any) { setError(plainError(e)); } }}>Accept the list</button>
            <button className="quiet" onClick={async () => { try { await invoke('rejectProposal', { projectKey: project }); load(project); } catch (e: any) { setError(plainError(e)); } }}>Reject it</button>
          </div>
        </div>
      )}
      </section>

      {data.siteAdmin !== false && (<>
      <section className="sheet">
      <h2>Limits for the checks</h2>
      <div className="small muted" style={{ marginBottom: 8 }}>{c.adminBench.replace('{files}', String(bench.files)).replace('{wrong}', String(bench.wrong)).replace('{judged}', String(bench.judged))}</div>
      <div className="small" style={{ marginBottom: 8 }}>The defaults suit most desks. Open Advanced only if a check fails too many good files or lets too many bad ones through.</div>
      <details className="advanced"><summary>Advanced: change the limits</summary>
      {GROUPS.map((g) => (
        <div className="limitgroup" key={g.title}>
          <h3>{g.title}</h3>
          <div className="fieldgrid">
            {LABELS.filter((l) => g.keys.includes(l.key)).map((l) => (
              <React.Fragment key={l.key}>
                <label>{l.label}</label>
                <input type="number" step="any" value={shown(l.key, settings[l.key])} onChange={(e) => setSettings({ ...settings, [l.key]: stored(l.key, Number(e.target.value)) })} />
                <span className="hint">{l.hint} Default {shown(l.key, data.defaults[l.key])}.</span>
              </React.Fragment>
            ))}
          </div>
        </div>
      ))}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="primary" onClick={saveSettings}>Save the limits</button>
        <button className="quiet" onClick={() => setSettings(data.defaults)}>Back to the defaults</button>
      </div>
      </details>
      </section>

      <h2>Privacy, help and fair use</h2>
      <div className="panel">
        <p style={{ marginTop: 0 }}><b>What is stored.</b> For each request: the check results and each file's fingerprint (a short code). {c.adminPrivacy}</p>
        <p><b>What the checks are.</b> Ten checks run on each file. A document must open, must not be locked, and must have enough pages with none blank. A photo must be sharp and large enough. The same file or picture sent twice is caught. A later edit is noted for you, and the kind of file must be one we can read.</p>
        <p><b>Presentation view.</b> <label><input type="checkbox" checked={presentation} onChange={async (e) => { try { const o: any = await invoke('setPresentation', { on: e.target.checked }); setPresentation(!!o.presentation); } catch (er: any) { setError(String(er?.message ?? er)); } }} /> Show plain words instead of product names. Numbers and behaviour do not change.</label></p>
        <p><b>Fair use.</b> This month: {data.fairUse.usedRuns} of {data.fairUse.capRuns} files checked. At that number checks stop and the screens still open. When the server time of the month is used up, every screen shows only that the app is paused. In both cases a request the app could not check can still move: open its Documents panel once.</p>
        {c.adminSample && <p style={{ marginBottom: 0 }}>{c.adminSample}</p>}
      </div>
      </>)}
    </div>
  );
}
