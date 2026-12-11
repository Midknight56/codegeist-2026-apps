import { useEffect, useMemo, useState } from 'react';
import { checkStatementText, awardStatement, computeRoll, creditsRoll, creditsText, itchStatement, licensedLines, staleReasons, steamText, storeStatement } from '@cg/engine-made-by';
import type { Ctx } from './ctx';

export function OutputsScreen({ ctx }: { ctx: Ctx }) {
  const { record, span } = ctx;
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!playing) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlaying(false); if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [playing]);
  const [guard, setGuard] = useState(record.guardrailText ?? '');
  useEffect(() => setGuard(record.guardrailText ?? ''), [record.guardrailText]);

  const store = useMemo(() => storeStatement(record, { build: ctx.buildName }), [record, ctx.buildName]);
  const indie = useMemo(() => itchStatement(record, { build: ctx.buildName }), [record, ctx.buildName]);
  const award = useMemo(() => awardStatement(record, ctx.buildName || 'now'), [record, ctx.buildName]);
  const roll = useMemo(() => computeRoll(record, span), [record, span]);
  const lic = useMemo(() => licensedLines(record), [record]);
  const text = useMemo(() => creditsText(roll, lic), [roll, lic]);
  const frames = useMemo(() => creditsRoll(roll, lic), [roll, lic]);
  const [copied, setCopied] = useState<{ at: string; text: string } | null>(null);
  const copy = (at: string, t: string) => {
    const failed = () => setCopied({ at, text: 'The browser would not copy. Select the text above and copy it.' });
    if (!navigator.clipboard) { failed(); return; }
    navigator.clipboard.writeText(t).then(() => setCopied({ at, text: 'Copied.' }), failed);
  };
  const said = (at: string) => copied?.at === at && <span className="ok" role="status"> {copied.text}</span>;

  return (
    <section>
      {ctx.buildName && <p className="muted">These statements speak about build {ctx.buildName}. Choose another on The gate.</p>}
      <div className="panel">
        <h2>Store statement</h2>
        <p className="statement">{store.text}</p>
        {store.notes.map((n) => <p key={n} className="muted">{n}</p>)}
        <label className="check">
          <input type="checkbox" disabled={!ctx.state.viewer.owner} checked={!!record.generatesAtRuntime} onChange={(e) => ctx.update((r) => ({ ...r, generatesAtRuntime: e.target.checked }))} />
          The game makes content while it runs
        </label>
        {record.generatesAtRuntime && (
          <textarea rows={2} disabled={!ctx.state.viewer.owner} placeholder="Paste your guardrail text. The app does not write one for you." value={guard} onChange={(e) => setGuard(e.target.value)} onBlur={() => ctx.update((r) => ({ ...r, guardrailText: guard }))} />
        )}
        {store.needs.length > 0 && <p className="errline">Needs: {store.needs.join(', ')}.</p>}
        <button onClick={() => copy('store', store.text)}>Copy</button>{said('store')}
        <Saved ctx={ctx} kind="store" copy={copy} said={said} />
      </div>

      <div className="panel">
        <h2>Indie page tag</h2>
        <p className="statement">Tag: <strong>{indie.tag ? 'Yes' : 'No'}</strong>. {indie.sentence}</p>
        <button onClick={() => copy('indie', indie.sentence)}>Copy</button>{said('indie')}
        <Saved ctx={ctx} kind="itch" copy={copy} said={said} />
      </div>

      <div className="panel">
        <h2>Award statement</h2>
        <p className="statement">{award.lines.map((l) => <span key={l} className="line">{l}</span>)}</p>
        {!award.noAi && <p className="muted">"No generative AI" is written only when no asset ever had an AI origin, placeholders included.</p>}
        <button onClick={() => copy('award', award.text)}>Copy</button>{said('award')}
        <Saved ctx={ctx} kind="award" copy={copy} said={said} />
      </div>

      <div className="panel">
        <h2>For the AI form of a store</h2>
        <pre className="code">{steamText(record, ctx.buildName)}</pre>
        <button onClick={() => copy('form', steamText(record, ctx.buildName))}>Copy the form text</button>{said('form')}
      </div>

      {(ctx.state.refused?.length ?? 0) > 0 && (
        <div className="panel refused">
          <h2>Texts the check turned down</h2>
          {ctx.state.refused!.map((x) => (
            <div key={x.at}>
              <p className="muted">{x.at.slice(0, 16).replace('T', ' ')} UTC. Asked to save: "{x.text}"</p>
              <p className="errline">{x.answer}</p>
            </div>
          ))}
          <p className="muted">Nothing of it was kept.</p>
        </div>
      )}

      <CheckAText ctx={ctx} />

      <div className="panel">
        <h2>Credits</h2>
        {roll.missing.length > 0 && <p className="errline">{roll.missing.length === 1 ? '1 person is' : `${roll.missing.length} people are`} still missing from the roll.</p>}
        {roll.entries.length === 0 ? <p className="muted">No one is on the credits yet.</p> : <pre className="credits">{text}</pre>}
        <div className="row">
          <button className="gold" disabled={frames.length === 0} onClick={() => { setPaused(false); setPlaying(true); }}>Play the credits</button>
          <button onClick={() => save(`credits-${record.game}.txt`, text, 'text/plain')}>Download as text</button>
          <button onClick={() => save(`credits-${record.game}.json`, JSON.stringify(creditsDataOf(roll, lic), null, 2), 'application/json')}>Download as data</button>
          <button onClick={() => copy('credits', text)}>Copy as text</button>
          <button onClick={() => copy('credits', JSON.stringify(creditsDataOf(roll, lic), null, 2))}>Copy as data</button>
          {said('credits')}
        </div>
      </div>

      {playing && (
        <div className="curtain" onClick={() => setPlaying(false)} role="dialog" aria-label="Credits">
          <div className="rollbox">
            <div className="roll" style={{ animationDuration: `${Math.max(12, frames.length * 0.9)}s`, animationPlayState: paused ? 'paused' : 'running' }} onAnimationEnd={() => setPlaying(false)}>
              <div className="rolltitle">{record.game}</div>
              {frames.map((f, i) => <div key={i} className={`f ${f.kind}`}>{f.text}</div>)}
            </div>
          </div>
          <div className="curtainbar">
            <button onClick={(e) => { e.stopPropagation(); setPaused(!paused); }}>{paused ? 'Go on' : 'Pause'}</button>
            <button className="close" onClick={() => setPlaying(false)}>Close</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** The check every rewritten statement of the agent must pass, for a person to try. Nothing typed here is kept. */
function CheckAText({ ctx }: { ctx: Ctx }) {
  const [kind, setKind] = useState<'store' | 'itch' | 'award'>('award');
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<ReturnType<typeof checkStatementText> | null>(null);
  const clear = () => setAnswer(null);
  return (
    <div className="panel">
      <h2>Check a text</h2>
      <p className="muted">A statement the agent rewrites is kept only if its counts and kinds match the record. Try the same check on your own words. Nothing is saved.</p>
      <label>As <select aria-label="Which statement" value={kind} onChange={(e) => { setKind(e.target.value as 'store' | 'itch' | 'award'); clear(); }}><option value="award">an award statement</option><option value="store">a store statement</option><option value="itch">an indie page sentence</option></select></label>
      <textarea aria-label="Text to check" rows={3} value={text} onChange={(e) => { setText(e.target.value); clear(); }} />
      <div className="row">
        <button disabled={!text.trim()} onClick={() => setAnswer(checkStatementText(kind, text, ctx.record, ctx.buildName || 'now'))}>Check the text</button>
        <button className="link" onClick={() => { setText('No generative AI was used.'); clear(); }}>Try: no generative AI was used</button>
      </div>
      {answer && (answer.ok
        ? <p className="ok" role="status">The check passes this text.</p>
        : <div className="errline" role="status"><p>The check turns this text down:</p><ul>{answer.reasons.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
    </div>
  );
}

/** A file of the credits, saved by the browser. */
function save(name: string, content: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name.replace(/[^A-Za-z0-9._-]+/g, '-');
  document.body.appendChild(a);
  a.click();
  a.remove();
}

import { creditsData, type Roll } from '@cg/engine-made-by';
function creditsDataOf(roll: Roll, lic: string[]) { return creditsData(roll, lic); }

/** The text the agent rewrote and the code accepted. The code's own text above is always there. */
function Saved({ ctx, kind, copy, said }: { ctx: Ctx; kind: 'store' | 'itch' | 'award'; copy: (at: string, t: string) => void; said: (at: string) => React.ReactNode }) {
  const text = ctx.state.statements[kind];
  if (!text) return null;
  const stale = staleReasons(kind, text, ctx.record, ctx.buildName);
  return (
    <div className="saved">
      <h3>{stale.length ? 'Rewritten text, out of date' : 'Rewritten text, checked by code'}</h3>
      <p className={stale.length ? 'statement muted' : 'statement'}>{text}</p>
      {stale.length > 0
        ? <p className="errline">The record changed since it was saved, so do not use it. {stale.join('. ')}.</p>
        : <><button onClick={() => copy(`saved-${kind}`, text)}>Copy the rewritten text</button>{said(`saved-${kind}`)}</>}
      {ctx.state.viewer.owner && <button onClick={() => ctx.run('clearStatement', { kind })}>Use the code's text again</button>}
    </div>
  );
}
