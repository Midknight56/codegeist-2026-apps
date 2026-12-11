import { useMemo, useState } from 'react';
import { plain, unrecordedByFolder, addAssets, buildSample, computeRoll, diffBuilds, gate, headline, reviewDone, normalizePath, parseFileList, reconcileBuild } from '@cg/engine-made-by';
import { router } from '@forge/bridge';
import { call } from './backend';
import type { Ctx } from './ctx';

/** Each reason names the screen that fixes it, and takes you there. */
const FIX: Record<string, [string, string, string?]> = {
  placeholder: ['assets', 'Open Assets to replace or untick them', 'placeholder'],
  'missing-people': ['roll', 'Open The roll to add them'],
  review: ['roll', 'Open The roll to date the review'],
  audit: ['roll', 'Open The roll to check it'],
  'no-origin': ['assets', 'Open Assets to set the origin', 'none'],
  licence: ['assets', 'Open Assets to add the licence', 'bought'],
  'name-without-work': ['roll', 'Open The roll to confirm them'],
};

export function GateScreen({ ctx }: { ctx: Ctx }) {
  const { record, build, span, today } = ctx;
  const g = useMemo(() => gate(record, build, today, span), [record, build, today, span]);
  const h = useMemo(() => headline(record, build, span), [record, build, span]);
  const folders = useMemo(() => unrecordedByFolder(build?.files ?? [], g.unknownFiles), [build, g]);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  // One gold button on a STOP or CHECK screen. The example game: its guide leads. Your own game: the first reason's button, until you start typing a list.
  const mainReason = ctx.isSample || text.trim() ? undefined : g.reasons[0]?.code;
  const tone = (code: string) => (code === mainReason ? 'gold' : 'quiet');
  const sampleNext = ctx.isSample ? buildSample().builds.find((b) => !record.builds.some((x) => x.name === b.name)) : undefined;

  function addBuild(buildName: string, files: string[]) {
    setErr(null);
    if (!buildName.trim()) { setErr('Give the build a name, for example 0.43.'); return; }
    if (files.length === 0) { setErr('This file list has no names we know.'); return; }
    const known = new Set(record.assets.map((a) => (a.file ? normalizePath(a.file).toLowerCase() : '')));
    if (record.assets.some((a) => a.file) && !files.some((f) => known.has(f.toLowerCase()))) {
      setErr('This file list has no names we know.');
      return;
    }
    ctx.update((r) => reconcileBuild(r, { name: buildName.trim(), files }));
    ctx.setBuildName(buildName.trim());
    setNote(`Build ${buildName.trim()} checked. ${files.length} files read.`);
    setText(''); setName('');
  }

  async function readFile(f: File | undefined) {
    if (!f) return;
    setText(await f.text());
  }

  return (
    <section>
      <div className="numbers">
        <p className="bignum">{h.assets}</p>
        <p className="bignum">{h.people}</p>
      </div>

      {ctx.isSample && record.builds.length > 0 && <Guide ctx={ctx} shown={g.state} />}

      {record.builds.length === 0 ? (
        <div className="panel empty"><h2>No build file list yet</h2><p>Paste the list of files in a build, or drop the file that holds it. The list of file names is saved with the record.</p>{ctx.state.viewer.owner && <button className="gold" onClick={() => { const box = document.querySelector<HTMLTextAreaElement>('textarea'); box?.scrollIntoView({ block: 'center' }); box?.focus(); }}>Paste a file list</button>}</div>
      ) : (
        <>
          <div className="row">
            <label>Build
              <select value={ctx.buildName} onChange={(e) => ctx.setBuildName(e.target.value)}>
                {record.builds.map((b) => <option key={b.name}>{b.name}</option>)}
              </select>
            </label>
            {sampleNext && <button className={sampleNext && computeRoll(record, span).missing.length === 0 ? 'gold' : ''} onClick={() => addBuild(sampleNext.name, sampleNext.files)}>{ctx.t.nextBuild(sampleNext.name)}</button>}
          </div>
          <div className={`stamp ${g.state}`} role="status">
            <span className="stampword">{g.state === 'red' ? 'Stop' : g.state === 'amber' ? 'Check' : 'Clear'}</span>
            <span className="stamptext">{g.summary}</span>
          </div>
          {g.error && <p className="errline">{g.error}</p>}
          {ctx.state.released?.map((x) => (
            <p key={x.version} className={x.state === 'green' ? 'muted' : 'errline'}>
              A release named {x.version} went out on {x.at.slice(0, 10)} while this gate said {x.state === 'red' ? 'STOP' : x.state === 'amber' ? 'CHECK' : 'CLEAR'}.
              {x.workItem && <> Work item <button className="link" onClick={() => void router.open(`/browse/${x.workItem}`)}>{x.workItem}</button> was opened for it.</>}
              {x.problem && <> {x.problem}</>}
              {ctx.state.viewer.owner && <> <button className="link" aria-label={`Dismiss the notice of ${x.version}`} onClick={() => ctx.run('dismissRelease', { version: x.version })}>Dismiss</button></>}
            </p>
          ))}
          <ul className="reasons">
            {g.reasons.map((r) => (
              <li key={r.code} className={r.level}>
                <span className="dot" />
                <div>
                  <strong>{r.text}</strong>
                  {r.code === 'placeholder' && (
                    <ul className="files">
                      {record.assets.filter((a) => r.ids?.includes(a.id)).map((a) => <li key={a.id}><code>{a.file}</code> <span className="muted">{a.origin === 'made-ai' ? 'made with AI, placeholder' : a.origin === 'edited-ai' ? 'edited with AI, placeholder' : 'placeholder'}</span></li>)}
                    </ul>
                  )}
                  {r.code === 'untracked' && (
                    <>
                      {ctx.state.viewer.owner && <button className={`fix ${tone(r.code)}`} onClick={() => ctx.update((x) => addAssets(x, g.unknownFiles.map((file) => ({ file }))).record)}>Add {g.unknownFiles.length === 1 ? 'it' : 'them'} to the record, to set the origin</button>}
                      {g.unknownFiles.length > 12 ? (
                        <>
                          <ul className="files">{folders.slice(0, 8).map((x) => <li key={x.folder}><code>{x.folder}</code> <span className="muted">{x.unrecorded} of {x.total} files not in the record</span></li>)}</ul>
                          {folders.length > 8 && <p className="muted">and {folders.length - 8} more folders.</p>}
                          <details><summary>Show the file names</summary><ul className="files">{g.unknownFiles.slice(0, 100).map((f) => <li key={f}><code>{f}</code></li>)}</ul>{g.unknownFiles.length > 100 && <p className="muted">and {g.unknownFiles.length - 100} more.</p>}</details>
                        </>
                      ) : <ul className="files">{g.unknownFiles.map((f) => <li key={f}><code>{f}</code></li>)}</ul>}
                    </>
                  )}
                  {r.code === 'audit' && ctx.state.viewer.owner && <button className={`fix ${tone(r.code)}`} onClick={() => ctx.update((x) => ({ ...x, auditedOn: ctx.today }))}>Mark the roll as checked</button>}
                  {FIX[r.code] && <button className={`fix ${r.code === 'audit' ? 'quiet' : tone(r.code)}`} onClick={() => ctx.go(FIX[r.code][0], r.ids?.length && FIX[r.code][0] === 'assets' ? `ids:${r.ids.join(',')}` : FIX[r.code][2])}>{FIX[r.code][1]}</button>}
                </div>
              </li>
            ))}
          </ul>
          <WhatChanged ctx={ctx} />
        </>
      )}

      {(record.builds.length === 0 || (!ctx.isSample && g.state !== 'green')) && <Needs ctx={ctx} />}

      <fieldset disabled={!ctx.state.viewer.owner} className="plainset"><div className={over ? 'panel dropping' : 'panel'}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (ctx.state.viewer.owner) void readFile(e.dataTransfer.files[0]); }}>
        <h2>Drop the build's file list</h2>
        <div className="row">
          <input className="wide" placeholder="Build name, for example 0.43" value={name} onChange={(e) => setName(e.target.value)} />
          <input type="file" accept=".txt,.csv,.log,.lst" onChange={(e) => readFile(e.target.files?.[0])} />
        </div>
        <Releases ctx={ctx} onPick={setName} />
        <details>
          <summary>Where do I get this list?</summary>
          <p className="muted">From the folder you build, or from your repository. Any of these writes it to a file you can choose above.</p>
          <pre className="code">{'git ls-files > files.txt\nfind build -type f > files.txt\nGet-ChildItem build -Recurse -File -Name > files.txt'}</pre>
          <button onClick={() => saveText('example-build-files.txt', 'art/hero.png\nart/menu_bg.png\nsfx/jump.wav\nmusic/theme.ogg\ntext/story.json\n')}>Download an example list</button>
        </details>
        <textarea rows={5} placeholder="One file path per line. A zip listing works too." value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row"><button className={text.trim() ? 'gold' : ''} onClick={() => addBuild(name, parseFileList(text))}>Check this build</button>{note && <span className="ok">{note}</span>}{err && <span className="errline">{err}</span>}</div>
      </div></fieldset>
    </section>
  );
}

/** What came in since the build before the one on screen: new files, which the record does not know, which are made with AI. */
function WhatChanged({ ctx }: { ctx: Ctx }) {
  const names = ctx.record.builds.map((b) => b.name);
  const at = Math.max(0, names.indexOf(ctx.buildName));
  const before = names[at - 1];
  if (!before) return null;
  const d = diffBuilds(ctx.record, before, names[at]);
  if (!d.ok) return null;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return (
    <div className="panel">
      <h2>What changed since build {before}</h2>
      <p>{n(d.added.length, 'new file', 'new files')}, {d.removed.length} gone. {d.newUnrecorded.length} {d.newUnrecorded.length === 1 ? 'is' : 'are'} not in the record, {d.newAi.length} {d.newAi.length === 1 ? 'is' : 'are'} made or edited with AI, {d.newPlaceholders.length} {d.newPlaceholders.length === 1 ? 'is a placeholder' : 'are placeholders'}.</p>
      {d.newAi.length > 0 && <ul className="files">{d.newAi.slice(0, 8).map((a) => <li key={a.id}><code>{a.file}</code> made or edited with AI</li>)}</ul>}
      {d.newUnrecorded.length > 0 && <ul className="files">{d.newUnrecorded.slice(0, 8).map((f) => <li key={f}><code>{f}</code> not in the record</li>)}</ul>}
    </div>
  );
}

/** The example game walks a newcomer from STOP to CLEAR in three steps. Each step says whether it is done. */
function Guide({ ctx, shown }: { ctx: Ctx; shown: 'red' | 'amber' | 'green' }) {
  const roll = computeRoll(ctx.record, ctx.span);
  const next = buildSample().builds.find((b) => !ctx.record.builds.some((x) => x.name === b.name));
  const steps: [boolean, string, string][] = [
    [roll.missing.length === 0, 'Add the people who are missing', 'roll'],
    [!next, 'Check the next build', ''],
  ];
  if (steps.every(([done]) => done)) {
    // done is said only above a CLEAR build: an older build picked again may still say STOP
    if (shown !== 'green') return null;
    return (
      <div className="panel guide" role="note">
        <h2>From STOP to CLEAR: done</h2>
        <p>Next: read what the game can say about itself. <button className="gold" onClick={() => ctx.go('outputs')}>Open Outputs</button></p>
      </div>
    );
  }
  steps.push([false, 'Read what the game can say about itself', 'outputs']);
  const first = steps.findIndex(([done]) => !done);
  return (
    <div className="panel guide" role="note">
      <h2>Three steps from STOP to CLEAR</h2>
      <ol className="needs">
        {steps.map(([done, words, screen], i) => (
          <li key={words} className={done ? 'done' : ''}>
            <span aria-hidden="true">{done ? '\u2713' : '\u25cb'}</span> {words}
            {!done && screen && <button className={i === first ? 'gold' : 'link quiet'} onClick={() => ctx.go(screen)}>Open {screen === 'roll' ? 'The roll' : 'Outputs'}</button>}
            {!done && !screen && <span className="muted"> {next ? `Press "${ctx.t.nextBuild(next.name)}" below.` : ''}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The five things a clear gate rests on, with what is done. Each one opens the screen that does it. */
function Needs({ ctx }: { ctx: Ctx }) {
  const { record, span, today } = ctx;
  const roll = computeRoll(record, span);
  const [key, setKey] = useState(ctx.state.projectKey ?? '');
  // with no work read yet, the people are read right here, so a first result needs only this screen
  const readHere = roll.counts.worked === 0 && ctx.state.viewer.owner;
  const rows: [boolean, string, string, string?][] = [
    [record.assets.length > 0, 'Assets are on the record', 'assets'],
    [record.assets.length > 0 && record.assets.every((a) => a.origin !== undefined), 'Every asset has an origin', 'assets'],
    [roll.counts.worked > 0 && roll.missing.length === 0, 'Everyone who worked is on the roll', 'roll'],
    [reviewDone(record, today), 'The credits review is done', 'roll'],
    [record.builds.length > 0, 'A build file list is checked', ''],
  ];
  // the first thing not done is the one button that stands out

  return (
    <div className="panel">
      <h2>What a clear gate needs</h2>
      <ul className="needs">
        {rows.map(([done, words, screen]) => (
          <li key={words} className={done ? 'done' : ''}>
            <span aria-hidden="true">{done ? '\u2713' : '\u25cb'}</span> {words}
            {!done && screen && !(readHere && words === 'Everyone who worked is on the roll') && <button className="link quiet" onClick={() => ctx.go(screen)}>Open {screen === 'assets' ? 'Assets' : 'The roll'}</button>}
            {!done && readHere && words === 'Everyone who worked is on the roll' && <span className="row"><input aria-label="Project key to read" placeholder="Project key" value={key} onChange={(e) => setKey(e.target.value)} /><button disabled={!key.trim()} onClick={() => ctx.run('readWork', { projectKey: key })}>Read the work</button></span>}
            {!done && !screen && <span className="muted"> Below.</span>}
          </li>
        ))}
      </ul>
      {ctx.state.message && <p className="ok" role="status">{plain(ctx.state.message, !!ctx.state.settings.presentation)}</p>}
    </div>
  );
}

function saveText(name: string, content: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** A build can take its name from a release of the project, so the gate and the release carry the same word. */
function Releases({ ctx, onPick }: { ctx: Ctx; onPick: (name: string) => void }) {
  const [key, setKey] = useState(ctx.state.projectKey ?? '');
  const [found, setFound] = useState<{ name: string; released: boolean; date: string }[] | null>(null);
  const [note, setNote] = useState('');
  async function list() {
    setNote('');
    const r = await call<{ releases: { name: string; released: boolean; date: string }[]; notice?: string }>('readReleases', { projectKey: key });
    setFound(r.releases ?? []);
    setNote(r.notice ?? (r.releases?.length ? '' : 'That project has no releases yet.'));
  }
  return (
    <div className="releases">
      <div className="row">
        <label>Or take the name from a release of project <input aria-label="Project of the releases" placeholder="ABC" value={key} onChange={(e) => setKey(e.target.value)} /></label>
        <button disabled={!key.trim()} onClick={() => void list()}>Read the releases</button>
        {found?.map((v) => <button key={v.name} className="chip" onClick={() => onPick(v.name)}>{v.name}{v.released ? '' : ', not out yet'}</button>)}
      </div>
      {note && <p className="muted">{note}</p>}
    </div>
  );
}
