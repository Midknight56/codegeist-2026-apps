import { plain } from '@cg/engine-cold-verdict';
import { useState } from 'react';
import { Busy } from './Busy';
import type { Ctx } from './ctx';
import { PeoplePicker } from './PeoplePicker';

export function SettingsScreen({ ctx }: { ctx: Ctx }) {
  const meta = ctx.state.meta!;
  const [company, setCompany] = useState(meta.company);
  return (
    <section>
      <fieldset disabled={!ctx.state.viewer.owner} className="plainset"><div className="panel">
        <h2>Company</h2>
        <div className="row"><label>Company name <input className="long" value={company} onChange={(e) => setCompany(e.target.value)} /></label><Busy onClick={() => ctx.run('saveCompany', { company })} disabled={!company.trim()}>Save the name</Busy></div>
      </div></fieldset>
      <Delegates ctx={ctx} />
      <Watch ctx={ctx} />
      <div className="panel">
        <h2>Privacy and fair use</h2>
        <p>Dropped files are read in this window. The app stores the records, the product profile, the names of the quality people who own the app, and each decision with the name of the person who made it. Notes the check turned down and the names of new logger files in watched projects are kept too. A temperature record holds no personal data. When an account is closed, its name is erased within a week.</p>
        <p className="muted">Fair use this month: {ctx.state.fairUse.used} of {ctx.state.fairUse.cap} units.</p>
      </div>
      <div className="panel">
        <h2>Help</h2>
        <p>Open a record to see the temperature line, the excursions and the rule that decided. Set the product allowance on the Product screen. A hold waits on the Holds screen for a named person.</p>
      </div>
      <div className="panel">
        <h2>{ctx.t.presentationTitle}</h2>
        <label className="check"><input type="checkbox" checked={!!ctx.state.settings.presentation} onChange={(e) => ctx.setSettings({ ...ctx.state.settings, presentation: e.target.checked })} />{ctx.t.presentationTitle}</label>
        <p className="muted">{ctx.t.presentationNote}</p>
      </div>
      {ctx.isSample && <div className="panel"><h2>{ctx.t.removeTitle}</h2><button onClick={() => ctx.run('removeSample')}>{ctx.t.removeButton}</button><p className="muted">{ctx.t.removedHint}</p></div>}
    </section>
  );
}

/** Who may change the app and decide a hold: Jira admins, and the people an admin names. The server checks every call. */
function Delegates({ ctx }: { ctx: Ctx }) {
  const v = ctx.state.viewer;
  return (
    <div className="panel">
      <h2>Who may accept a profile and decide a hold</h2>
      <p>{plain("Jira admins, and the people an admin names here. The server asks Jira on every call whether the caller is an admin. The name on a decision comes from the account. No one can decide a hold in another person's name.", !!ctx.state.settings.presentation)}</p>
      {v.delegates.length > 0 && (
        <table className="grid"><tbody>
          {v.delegates.map((d) => (
            <tr key={d.accountId}><td>{d.name}</td><td>{v.admin && <button onClick={() => ctx.run('saveDelegates', { remove: d.accountId })}>Remove</button>}</td></tr>
          ))}
        </tbody></table>
      )}
      {v.admin ? (
        <PeoplePicker verb="Add" onPick={(found) => void ctx.run('saveDelegates', { add: found })} />
      ) : <p className="muted">{plain('Only a Jira admin names people here.', !!ctx.state.settings.presentation)}</p>}
    </div>
  );
}

/** Where an attached logger file is noticed by itself. */
function Watch({ ctx }: { ctx: Ctx }) {
  const now = (ctx.state.watch ?? []).join(', ');
  const [keys, setKeys] = useState(now);
  const admin = ctx.state.viewer.admin;
  return (
    <div className="panel">
      <h2>Notice new logger files</h2>
      <p>In these projects, an attached CSV, TSV or TXT file is listed on Records and noted on its work item, until somebody judges it.</p>
      <div className="row">
        <label>Project keys <input className="long" aria-label="Projects to watch" placeholder="GOODS, QA" disabled={!admin} value={keys} onChange={(e) => setKeys(e.target.value)} /></label>
        <Busy disabled={!admin || keys === now} onClick={() => ctx.run('saveWatch', { projects: keys })}>Save the projects</Busy>
      </div>
      {now && <p className="ok">Watching {now}.</p>}
    </div>
  );
}
