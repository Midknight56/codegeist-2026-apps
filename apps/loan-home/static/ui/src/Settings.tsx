import { useState } from 'react';
import { call } from './backend';
import { plain, STEPS, STEP_LABEL } from '@cg/engine-loan-home';
import type { Ctx } from './ctx';
import { PeoplePicker } from './PeoplePicker';

export function SettingsScreen({ ctx }: { ctx: Ctx }) {
  const { config } = ctx;
  const owner = ctx.state.viewer.owner;
  const admin = ctx.state.viewer.admin;
  const quiet = !!ctx.state.settings.presentation;
  const [museum, setMuseum] = useState(ctx.state.meta?.museum ?? '');
  const [days, setDays] = useState(String(config.leadDays));
  const [need, setNeed] = useState('');
  const [before, setBefore] = useState<(typeof STEPS)[number]>('sent');
  const toggle = (s: (typeof STEPS)[number]) => ctx.saveConfig({ ...config, off: config.off.includes(s) ? config.off.filter((x) => x !== s) : [...config.off, s] });
  return (
    <section>
      <div className="panel">
        <h2>Gates</h2>
        <p className="muted">{plain('Each museum can switch a gate off. A gate that is off needs nothing. Only a Jira admin changes this.', quiet)}</p>
        <fieldset disabled={!admin} className="plainset">
          {STEPS.filter((s) => s !== 'requested').map((s) => <label key={s} className="check"><input type="checkbox" checked={!config.off.includes(s)} onChange={() => toggle(s)} />{STEP_LABEL[s]} is checked</label>)}
          <label className="check"><input type="checkbox" checked={!!config.waitForItems} onChange={() => ctx.saveConfig({ ...config, waitForItems: !config.waitForItems })} />Closing waits until every follow up work item is done</label>
        </fieldset>
      </div>
      <div className="panel">
        <h2>Your museum</h2>
        <fieldset disabled={!owner} className="plainset">
          <div className="row"><label className="field">Name of your museum<input value={museum} onChange={(e) => setMuseum(e.target.value)} /></label><button onClick={() => void ctx.send('saveMuseum', { museum })}>Save the name</button></div>
        </fieldset>
      </div>
      <Delegates ctx={ctx} />

      <div className="panel">
        <h2>Passing a gate, and notice of dates</h2>
        <p>{plain('A Jira admin can pass a gate with a written reason. Their name and the reason go in the packet.', quiet)}</p>
        <fieldset disabled={!admin} className="plainset">
          <label>Days of notice for dates that matter <input className="n" type="number" value={days} onChange={(e) => setDays(e.target.value)} onBlur={() => { if (Number(days) !== config.leadDays) ctx.saveConfig({ ...config, leadDays: Math.max(0, Number(days)) }); }} /></label>
          <p>Your own checks. A loan does not take the step until the box is ticked on its Loan file.</p>
          {config.custom.map((g) => <p key={g.id}>{g.need}, before {STEP_LABEL[g.to]}. <button className="link" onClick={() => ctx.saveConfig({ ...config, custom: config.custom.filter((x) => x.id !== g.id) })}>Remove</button></p>)}
          <div className="row">
            <input aria-label="What your own check needs" placeholder="Courier booked" value={need} onChange={(e) => setNeed(e.target.value)} />
            <label>Before <select aria-label="Before which step" value={before} onChange={(e) => setBefore(e.target.value as (typeof STEPS)[number])}>{STEPS.filter((s) => s !== 'requested').map((s) => <option key={s} value={s}>{STEP_LABEL[s]}</option>)}</select></label>
            <button disabled={!need.trim()} onClick={() => { ctx.saveConfig({ ...config, custom: [...config.custom, { id: `own-${Date.now().toString(36)}`, to: before, need: need.trim() }] }); setNeed(''); }}>Add the check</button>
          </div>
        </fieldset>
      </div>
      <Reminders ctx={ctx} />
      <details className="panel">
        <summary><h2>Privacy and fair use</h2></summary>
        <p>{plain("The app stores your loans, their objects and their marks. It stores the names of the people who checked and decided them, and of those who may change this app. Only a Jira admin, or a person an admin named, changes them, and the server checks that on every call. When an account is closed, the name stored for it is erased within a week. Names typed by hand stay until you change them. A photo you add is made smaller and kept in the app's storage in your site.", quiet)}</p>
        <p className="muted">Fair use this month: {ctx.state.fairUse.used} of {ctx.state.fairUse.cap} units.</p>
      </details>
      <details className="panel">
        <summary><h2>Help</h2></summary>
        <p>A site holds as many loans as you need. A loan moves one step at a time. Each step has a gate. Place marks on the pictures of an object before it leaves. At return, tick each old mark, add new marks and decide each new mark. The loan closes when every mark is accounted for.</p>
        <p className="muted">Built on common loan practice. It does not claim to follow any published standard.</p>
      </details>
      <div className="panel">
        <h2>{ctx.t.presentationTitle}</h2>
        <fieldset disabled={!owner} className="plainset">
        <label className="check"><input type="checkbox" checked={!!ctx.state.settings.presentation} onChange={(e) => ctx.setSettings({ ...ctx.state.settings, presentation: e.target.checked })} />{ctx.t.presentationTitle}</label>
        <p className="muted">{ctx.t.presentationNote}</p>
        </fieldset>
      </div>
      {ctx.isSample && owner && <div className="panel"><h2>{ctx.t.removeTitle}</h2><button onClick={() => ctx.run('removeSample')}>{ctx.t.removeButton}</button><p className="muted">{ctx.t.removedHint}</p></div>}
    </section>
  );
}

/** Who may change the app: Jira admins, and the people an admin names. The server checks every call. */
function Delegates({ ctx }: { ctx: Ctx }) {
  const v = ctx.state.viewer;
  return (
    <div className="panel">
      <h2>Who may change this app</h2>
      <p>{plain('Jira admins, and the people an admin names here. The server asks Jira on every call whether the caller is an admin.', !!ctx.state.settings.presentation)}</p>
      {v.delegates.length > 0 && (
        <table className="grid"><tbody>
          {v.delegates.map((d) => (
            <tr key={d.accountId}><td>{d.name}</td><td>{v.admin && <button aria-label={`Remove ${d.name}`} onClick={() => void ctx.send('saveDelegates', { remove: d.accountId })}>Remove</button>}</td></tr>
          ))}
        </tbody></table>
      )}
      {v.admin
        ? <PeoplePicker verb="Add" onPick={(p) => void ctx.send('saveDelegates', { add: p })} />
        : <p className="muted">{plain('Only a Jira admin names people here.', !!ctx.state.settings.presentation)}</p>}
    </div>
  );
}

/** Dates that matter can open their own work items, once a day, when an admin names the project. */
function Reminders({ ctx }: { ctx: Ctx }) {
  const admin = ctx.state.viewer.admin;
  const now = ctx.state.reminders;
  const [projects, setProjects] = useState<{ key: string; name: string }[] | null>(null);
  const read = () => { if (!projects) call<{ projects: { key: string; name: string }[] }>('getProjects').then((r) => setProjects(r.projects ?? [])).catch(() => setProjects([])); };
  return (
    <div className="panel">
      <h2>Reminders</h2>
      <p>Once a day, each date inside the days of notice becomes a work item in the project you pick, once for each date.</p>
      <label>Open them in <select aria-label="Project for reminders" disabled={!admin} value={now?.projectKey ?? ''} onFocus={read} onMouseDown={read} onChange={(e) => void ctx.send('saveReminders', { projectKey: e.target.value })}>
        <option value="">Nowhere: switched off</option>
        {now && !projects?.some((p) => p.key === now.projectKey) && <option value={now.projectKey}>{now.projectKey}</option>}
        {(projects ?? []).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
      </select></label>
      {now?.problem && <p className="errline">{now.problem}</p>}
    </div>
  );
}
