import { plain, buildStepCommand } from '@cg/engine-made-by';
import { useEffect, useState } from 'react';
import { setGameName, setRoleList, type CreditRules } from '@cg/engine-made-by';
import { PeoplePicker } from './PeoplePicker';
import type { Ctx } from './ctx';
import { call, type AppState } from './backend';
import { LISTING } from './listing';

type Row = { key: keyof CreditRules; label: string; num?: { field: string; label: string; percent?: boolean } };
const ROWS: Row[] = [
  { key: 'whoIsCredited', label: 'Anyone with work on the game is credited', num: { field: 'minDays', label: 'least days' } },
  { key: 'tier', label: 'Main list from enough days, otherwise Additional', num: { field: 'mainMinDays', label: 'days for the main list' } },
  { key: 'leadTitle', label: 'Lead stays in a title if the person led for enough of the project', num: { field: 'minFraction', label: 'percent of the project', percent: true } },
  { key: 'keepLeft', label: 'People who left or were let go keep their credit' },
  { key: 'name', label: 'Names and roles are written as the person wants them' },
  { key: 'optOut', label: 'Opt out only by the person, recorded in writing' },
  { key: 'order', label: 'Order: creative and technical, other staff, outside people; leads first; then by last name' },
  { key: 'stackCap', label: 'Stacked credits per person', num: { field: 'max', label: 'at most' } },
  { key: 'review', label: 'The team sees the roll before it is final', num: { field: 'days', label: 'days' } },
  { key: 'audit', label: 'The roll is checked before launch', num: { field: 'monthsBefore', label: 'months before' } },
];

const RULES = 'The 10 credit rules';
/** The 10 rules in three groups, in the order a producer asks the questions. */
const RULE_GROUPS: [string, (keyof CreditRules)[]][] = [
  ['Who gets a place', ['whoIsCredited', 'tier', 'keepLeft', 'optOut']],
  ['How a credit is written', ['leadTitle', 'name', 'order', 'stackCap']],
  ['Before it ships', ['review', 'audit']],
];

/** Brings a heading into view, opening the folded part that holds it. */
function open(heading: string) {
  document.querySelectorAll('h2').forEach((h) => {
    if (h.textContent !== heading) return;
    const fold = h.closest('details');
    if (fold) fold.open = true;
    h.scrollIntoView({ block: 'start' });
  });
}

/** Off until an admin ticks it. The box answers at once; the server's word puts it right if it refuses. */
function ReleaseItem({ ctx }: { ctx: Ctx }) {
  const [on, setOn] = useState(!!ctx.state.releaseItem);
  useEffect(() => setOn(!!ctx.state.releaseItem), [ctx.state.releaseItem]);
  return (
    <div className="panel">
      <h2>When a release goes out</h2>
      <label className="check"><input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); void ctx.run('saveReleaseItem', { on: e.target.checked }); }} />Open one work item when a release goes out and the gate did not say CLEAR</label>
      <p className="muted">The work item goes to the project of the release and holds counts, no names of people. It is the only thing the app writes on your site by itself. The release is not stopped: the app is told after it.</p>
    </div>
  );
}

export function SettingsScreen({ ctx }: { ctx: Ctx }) {
  const { record, state } = ctx;

  const setRule = (key: keyof CreditRules, patch: Record<string, number | boolean>) =>
    ctx.update((r) => ({ ...r, rules: { ...r.rules, [key]: { ...r.rules[key], ...patch } } }));

  async function remove() {
    await ctx.run('removeSample');
  }

  const ro = !state.viewer.owner;
  // the headings in the order they stand on the screen; the buttons jump to them
  const sections = [...(ro ? [] : ['Games']), 'The game', 'The credit rule', 'Privacy and fair use', 'Help', 'Who may change this app', ctx.t.presentationTitle, RULES, ...(LISTING ? [] : ['Pages of the game']), 'Let your tools write to the record', ...(ctx.state.viewer.admin ? ['Let your build system ask the gate', 'When a release goes out'] : [])];
  const [roles, setRoles] = useState((record.roleList ?? []).join('\n'));
  const savedRoles = (record.roleList ?? []).join('\n');
  // a newer copy of the record replaces what was typed over the old one
  useEffect(() => setRoles(savedRoles), [savedRoles]);

  return (
    <section>
      <nav className="jumps">{sections.map((s) => <button key={s} className="link" onClick={() => open(s)}>{s}</button>)}</nav>
      <Games ctx={ctx} />
      <fieldset disabled={ro} className="plainset">
        <div className="panel">
          <h2>The game</h2>
          <div className="row">
            <label className="field">Name of the game<input key={`${record.game}-${record.rev ?? 0}`} defaultValue={record.game} onBlur={(e) => ctx.update((r) => setGameName(r, e.target.value))} /></label>
            <label className="field">Launch date<input type="date" value={record.launchDate ?? ''} onChange={(e) => ctx.update((r) => ({ ...r, launchDate: e.target.value || undefined, auditedOn: undefined }))} /></label>
          </div>
          <label className="field">Roles, one per line<textarea rows={5} value={roles} onChange={(e) => setRoles(e.target.value)} /></label>
          <button onClick={() => ctx.update((r) => setRoleList(r, roles))}>Save the roles</button>
        </div>
      </fieldset>
      <fieldset disabled={ro} className="plainset"><div className="panel">
        <h2>The credit rule</h2>
        <p>{record.rules.tier.on ? `${record.rules.tier.mainMinDays} days or more puts a person in the main list. ` : ''}{record.rules.keepLeft.on ? 'People who left keep their credit. ' : ''}{record.rules.review.on ? `The team sees the roll for ${record.rules.review.days} days before it is final.` : 'The team review is switched off.'}</p>
        <p className="muted">The defaults follow a published crediting guide. It is a recommendation, not a law. Every row can be switched off or changed.</p>
        <button onClick={() => open(RULES)}>Change the rules</button>
      </div></fieldset>

      <div className="panel">
        <h2>Privacy and fair use</h2>
        <p>Dropped files are read in this window. Nothing is uploaded. The app stores the record of this game. That is where each asset came from and who worked on it. It also holds the credit name and role each person asked for, and written opt out requests. Only the owner and the person themselves can see an opt out. When an account is closed, its entry is erased within a week.</p>
        <p className="muted">Fair use this month: {state.fairUse.used} of {state.fairUse.cap} units.{!state.fairUse.ok && ' Monthly fair use reached.'}</p>
      </div>

      <div className="panel">
        <h2>Help</h2>
        <p>A site holds as many games as you need. The gate turns red when a placeholder is still in the build, a person is missing from the roll, or the review is not done. It turns amber for a file the record does not know, a shipped asset with no origin, a bought asset with no licence line, a name with no work that is not confirmed, or a check of the roll that is due before launch.</p>
      </div>

      <Delegates ctx={ctx} />

      <div className="panel">
        <h2>{ctx.t.presentationTitle}</h2>
        <label className="check"><input type="checkbox" disabled={ro} checked={!!state.settings.presentation} onChange={(e) => ctx.setSettings({ ...state.settings, presentation: e.target.checked })} />{ctx.t.presentationTitle}</label>
        <p className="muted">{ctx.t.presentationNote}</p>
      </div>

      {ctx.state.viewer.admin && (
        <details className="panel fold more connect" open={!!state.intake?.on}>
          <summary>Connect your pipeline: build address and key, release work items, outside tools</summary>
          <ol className="muted">
            <li>Turn on the build address and make a key (shown once).</li>
            <li>Copy the command into your build system. A STOP answer fails the build step.</li>
            <li>Optionally open a work item when a release goes out, and connect outside tools.</li>
          </ol>
          <BuildAddress ctx={ctx} />
          <ReleaseItem ctx={ctx} />
          <Tools ctx={ctx} />
        </details>
      )}

      <details className="advanced">
        <summary>Advanced: the 10 credit rules, outside tools and keys, your build system, release work items</summary>
        <fieldset disabled={ro} className="plainset"><div className="panel">
        <h2>{RULES}</h2>
        {RULE_GROUPS.map(([heading, keys]) => (
          <div key={heading}>
            <h3>{heading}</h3>
            <table className="grid"><tbody>
              {ROWS.filter((row) => keys.includes(row.key)).map((row) => {
                const rule = record.rules[row.key] as unknown as Record<string, number | boolean>;
                return (
                  <tr key={row.key}>
                    <td><label className="check"><input type="checkbox" checked={!!rule.on} onChange={(e) => setRule(row.key, { on: e.target.checked })} />{row.label}</label></td>
                    <td>{row.num && <label className="num">{row.num.label} <input type="number" min={0} value={row.num.percent ? Math.round(Number(rule[row.num.field]) * 100) : Number(rule[row.num.field])} onChange={(e) => setRule(row.key, { [row.num!.field]: row.num!.percent ? Math.min(100, Number(e.target.value)) / 100 : Number(e.target.value) })} /></label>}{row.key === 'review' && <label className="check"><input type="checkbox" checked={!rule.warnOnly} onChange={(e) => setRule('review', { warnOnly: !e.target.checked })} />Stop a build while the review is open</label>}</td>
                  </tr>
                );
              })}
            </tbody></table>
          </div>
        ))}
        </div></fieldset>
        {!LISTING && <Pages ctx={ctx} />}
        {!ctx.state.viewer.admin && <Tools ctx={ctx} />}
      </details>

      {ctx.isSample && !ro && (
        <div className="panel">
          <h2>{ctx.t.removeTitle}</h2>
          <button onClick={remove}>{ctx.t.removeButton}</button>
          <p className="muted">{ctx.t.removedHint}</p>
        </div>
      )}
      {state.message && <p className="ok">{state.message}</p>}
    </section>
  );
}

/** Who may change the app besides the Jira admins. Only an admin edits the list, and the server checks it. */
function Delegates({ ctx }: { ctx: Ctx }) {
  const v = ctx.state.viewer;
  return (
    <div className="panel">
      <h2>Who may change this app</h2>
      <p>{plain('Jira admins, and the people an admin names here. The server asks Jira on every call whether the caller is an admin.', !!ctx.state.settings.presentation)}</p>
      {v.delegates.length > 0 && (
        <table className="grid"><tbody>
          {v.delegates.map((d) => (
            <tr key={d.accountId}><td>{d.name}</td>
              <td>{v.admin && <button onClick={() => ctx.run('saveDelegates', { remove: d.accountId })}>Remove</button>}</td></tr>
          ))}
        </tbody></table>
      )}
      {v.admin ? (
        <PeoplePicker verb="Add" onPick={(found) => void ctx.run('saveDelegates', { add: found })} />
      ) : <p className="muted">{plain('Only a Jira admin names people here.', !!ctx.state.settings.presentation)}</p>}
    </div>
  );
}

/** A site holds several games. Each has its own record. */
function Games({ ctx }: { ctx: Ctx }) {
  const [name, setName] = useState('');
  const [sure, setSure] = useState(false);
  const v = ctx.state.viewer;
  if (!v.owner) return null;
  return (
    <div className="panel">
      <h2>Games</h2>
      <p className="muted">On this site: {ctx.state.games.map((g) => g.name).join(', ')}. Choose the one on screen at the top.</p>
      <div className="row">
        <label className="field">Name of another game<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button disabled={!name.trim()} onClick={() => ctx.run('startEmpty', { game: name })}>Add a game</button>
        {!ctx.isSample && <button onClick={() => ctx.run('loadSample')}>{ctx.t.loadSample}</button>}
      </div>
      {v.admin && (sure
        ? <div className="row"><button onClick={() => ctx.run('removeGame')}>Yes, remove {ctx.record.game} and its record</button><button onClick={() => setSure(false)}>Keep it</button></div>
        : <div className="row"><button onClick={() => setSure(true)}>Remove this game</button></div>)}
    </div>
  );
}

/** Where to look for people who wrote pages and have no work item. */
function Pages({ ctx }: { ctx: Ctx }) {
  const now = ctx.record.pagesSpace ?? ctx.state.settings.workSpaceKey;
  const [key, setKey] = useState(now);
  useEffect(() => setKey(now), [now]);
  const save = () => { if (key.trim() !== now) ctx.update((r) => ({ ...r, pagesSpace: key.trim() })); };
  return (
    <div className="panel">
      <h2>Pages of the game</h2>
      <fieldset disabled={!ctx.state.viewer.owner} className="plainset">
        <div className="row"><label className="field">Space key for people the tickets miss<input value={key} onChange={(e) => setKey(e.target.value)} onBlur={save} /></label><button onClick={save}>Save the key</button></div>
      </fieldset>
    </div>
  );
}

/** An art tool or a build script can write to the record and read the gate. */
function Tools({ ctx }: { ctx: Ctx }) {
  const [said, setSaid] = useState('');
  // the address names the maker of the site, which Presentation view keeps off the screen
  const url = ctx.state.settings.presentation ? 'shown when Presentation view is off' : `https://mcp.atlassian.com/forge/${ctx.state.appId || 'APP-ID'}`;
  const game = ctx.record.game;
  const text = [
    `Server address: ${url}`,
    '',
    'Tool: submit-build',
    JSON.stringify({ game, build: ctx.buildName || '1.0', files: 'art/hero.png\nsfx/jump.wav' }),
    '',
    'Tool: log-asset-origin',
    JSON.stringify({ game, asset: 'art/hero.png', origin: 'made-ai', tool: 'my art tool' }),
    '',
    'Tool: asset-origin',
    JSON.stringify({ game, asset: 'art/hero.png' }),
    '',
    'Tool: release-gate',
    JSON.stringify({ game, build: ctx.buildName || '1.0' }),
    '',
    'Tool: who-is-missing',
    JSON.stringify({ game }),
  ].join('\n');
  const copy = () => { navigator.clipboard?.writeText(text).then(() => setSaid('Copied.'), () => setSaid('The browser would not copy. Select the text and copy it.')); };
  return (
    <div className="panel">
      <h2>Let your tools write to the record</h2>
      <p>An art tool can log where a file came from as it makes it, and a build agent can send a build's file list and read the gate. 1. An admin opens the site's connected apps and switches on the outside tools of Made By. 2. Add the server address below to your tool as a remote MCP server and sign in. 3. It then finds these five tools. Their arguments for this game:</p>
      <pre className="code">{text}</pre>
      <button onClick={copy}>Copy the address and arguments</button> {said && <span className="ok">{said}</span>}
    </div>
  );
}

/** An address a build system calls with a build's file list. Off until a Jira admin turns it on. */
function BuildAddress({ ctx }: { ctx: Ctx }) {
  const [made, setMade] = useState('');
  const [sure, setSure] = useState('');
  const [failed, setFailed] = useState('');
  const [copied, setCopied] = useState('');
  const [strict, setStrict] = useState(!!ctx.state.intakeStrict);
  useEffect(() => setStrict(!!ctx.state.intakeStrict), [ctx.state.intakeStrict]);
  const [now, setNow] = useState(ctx.state.intake ?? null);
  async function send(op: 'new' | 'off') {
    setSure(''); setFailed('');
    const r = await call<AppState>('intake', { gameId: ctx.gameId, op });
    if (r.notice) { setFailed(r.notice); return; }
    setNow(r.intake ?? null);
    setMade(r.intakeKey ?? '');
  }
  // the address names the maker of the site, which Presentation view keeps off the screen
  const url = ctx.state.settings.presentation ? 'shown when Presentation view is off' : now?.url ?? '';
  const command = buildStepCommand(ctx.record.game, ctx.buildName || '1.0');
  return (
    <div className="panel">
      <h2>Let your build system ask the gate</h2>
      <p>A private address your build system calls with a build's file list. The build goes into the record. The reply is CLEAR, CHECK or STOP, and STOP fails the build step. Anyone who holds the address and the key can send a build list, so keep the key in your build system's secret store. No reply carries data from your site.</p>
      {!now?.on && <button onClick={() => send('new')}>Turn on and make a key</button>}
      {now?.on && (
        <>
          <p>On since {now.madeAt.slice(0, 10)}. Address: <code>{url}</code></p>
          {made && <div className="panel ok"><p>The key, shown this once: <code className="secret">{made}</code></p></div>}
          <pre className="code">{command}</pre>
          <p className="row"><button onClick={() => { navigator.clipboard?.writeText(command).then(() => setCopied('Copied.'), () => setCopied('The browser would not copy. Select the text and copy it.')); }}>Copy the command</button>{copied && <span className="ok">{copied}</span>}</p>
          <label className="check"><input type="checkbox" checked={strict} onChange={(e) => { setStrict(e.target.checked); void ctx.run('saveIntakeStrict', { on: e.target.checked }); }} />Fail the build step on CHECK as well as on STOP (HTTP 409). Off, CHECK answers 200 and a pipeline reads it as a pass.</label>
          {sure === '' && <p className="row"><button onClick={() => setSure('new')}>Make a new key</button><button onClick={() => setSure('off')}>Turn off</button></p>}
          {sure === 'new' && <p className="row">The old key stops working at once. <button className="gold" onClick={() => send('new')}>Yes, make a new key</button><button onClick={() => setSure('')}>Keep it</button></p>}
          {sure === 'off' && <p className="row">Calls are refused from now on. <button className="gold" onClick={() => send('off')}>Yes, turn it off</button><button onClick={() => setSure('')}>Keep it on</button></p>}
          {now.calls.length > 0 && <ul>{now.calls.map((c) => <li key={c.at}>{c.at.slice(0, 16).replace('T', ' ')} UTC: build {c.build}, {c.files} files, {c.answer === 'amber' ? 'CHECK' : c.answer === 'checkfail' ? 'CHECK, build failed' : c.answer.toUpperCase()}</li>)}</ul>}
        </>
      )}
      {failed && <p className="errline">{failed}</p>}
    </div>
  );
}
