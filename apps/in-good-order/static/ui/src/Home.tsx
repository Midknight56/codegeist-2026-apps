import React, { useEffect, useState } from 'react';
import { invoke, router, view } from '@forge/bridge';
import type { HomeData } from './types';
import { bannerOf, copy, plainError } from './copy';

export function Home() {
  const [data, setData] = useState<HomeData | null>(null);
  const [project, setProject] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const d = (await invoke('home')) as HomeData;
      setData(d);
      if (!project && d.projects[0]) setProject(d.projects[0].key);
    } catch (e: any) {
      setError(plainError(e));
    }
  }
  useEffect(() => { load(); }, []);

  async function sample() {
    setBusy(true);
    setError(null);
    try {
      const s: any = await invoke('loadSample', { projectKey: project });
      await router.navigate(`/browse/${s.issueKey}`);
    } catch (e: any) {
      setError(plainError(e));
      setBusy(false);
    }
  }

  async function makeProject() {
    setBusy(true);
    setError(null);
    try {
      const s: any = await invoke('createSampleProject');
      await router.navigate(`/browse/${s.issueKey}`);
    } catch (e: any) {
      setError(plainError(e));
      setBusy(false);
    }
  }

  /** The app's own settings page, from this page's own address: ".../extension/<app>/<environment>/...". */
  async function openSettings() {
    const [app, env] = String(((await view.getContext()) as any)?.localId ?? '').split('extension/')[1]?.split('/') ?? [];
    await router.navigate(app && env ? `/jira/settings/apps/${app}/${env}` : '/jira/settings/apps');
  }

  if (!data) return <div className="muted">{error ? <div className="banner error">{error}</div> : 'Loading...'}</div>;
  const c = copy(!!data.presentation);

  return (
    <div>
      <div className="firstrun">
        <h1>In Good Order</h1>
        <p>{c.firstRunLine} Each file is checked, and the customer gets one message that says what to send again.</p>
        {error && <div className={bannerOf(error)} role="alert">{error}</div>}
        <div className="bigchoice">
          {c.homeSampleButton && (data.projects.length > 0 || !data.canMakeSampleProject) && (
          <div className="choice" style={{ position: 'relative' }}>
            <h3>{c.homeSampleButton}</h3>
            <p className="small muted">{c.homeChoiceSample}</p>
            <div className="row">
              <select value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project">
                {data.projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
              </select>
              <button className="primary" disabled={busy || !project} onClick={sample}>{busy ? 'Loading...' : c.homeSampleButton}</button>
            </div>
            {data.projects.length === 0 && <div className="small muted">No project found where you can create requests.</div>}
          </div>
          )}
          {c.homeMakeProject && data.canMakeSampleProject && (
          <div className="choice">
            <h3>{c.homeMakeProject}</h3>
            <p className="small muted">{c.homeMakeProjectHint}</p>
            <button className="primary" disabled={busy} onClick={makeProject}>{busy ? 'Making it...' : c.homeMakeProject}</button>
          </div>
          )}
          <div className="choice">
            <h3>What every file is checked for</h3>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>It opens, and it is not locked</li>
              <li>Enough pages, and none blank</li>
              <li>A photo is sharp and large enough</li>
              <li>The same file or picture is not sent twice</li>
              <li>It is the kind of file the document needs</li>
            </ul>
          </div>
          <div className="choice">
            <h3>Set up a document list</h3>
            <p className="small muted">{c.homeSetupHint}</p>
            {data.isAdmin ? <button onClick={openSettings}>Open the settings</button> : <p className="small muted">{c.homeAdminOnly}</p>}
          </div>
        </div>
      </div>

      <h2>Requests checked here</h2>
      {data.items.length === 0 ? (
        <div className="muted">No request has been checked yet.</div>
      ) : (
        <table className="table"><tbody>
          {data.items.map((it) => (
            <tr key={it.key}>
              <td><a href="#" onClick={(e) => { e.preventDefault(); router.navigate(`/browse/${it.key}`); }}>{it.key}</a></td>
              <td>{it.summary}{it.sample && c.sampleTag ? c.sampleTag : ''}</td>
              <td>{it.summaryLine ?? 'Not checked yet'}</td>
            </tr>
          ))}
        </tbody></table>
      )}
    </div>
  );
}
