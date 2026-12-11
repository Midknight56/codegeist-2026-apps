import React, { useEffect, useMemo, useRef, useState } from 'react';
import { invoke, router, rovo } from '@forge/bridge';
import { DEFAULT_TEMPLATE, checkSection, draftMarks, firstDraft, marksIn, monthName, parseTemplate, splitSentences, strengthen, type Forgotten, type Ledger, type Section } from '@cg/engine-my-year';
import type { Loaded } from './types';
import { copy, scrub } from './copy';
import { listing } from './listing';
import { draftText, ledgerView, ownIt, questionsOf, sentenceFor, sizeWord } from './words';

const KIND_WORDS: Record<string, string> = {
  finished: 'finished', given: 'given', reported: 'reported', touched: 'touched', helped: 'helped', logged: 'time logged',
  'page-written': 'page written', 'page-improved': 'page improved', review: 'pull request', goal: 'goal', team: 'team',
};

/** A work item or a page as a link to open. The made up year has nothing to open. */
function ItemLink({ item, madeUp }: { item: Ledger['items'][number]; madeUp: boolean }) {
  const page = item.id.startsWith('page:') ? item.id.slice(5) : '';
  const words = page ? `page ${page}` : item.id;
  if (madeUp || item.source === 'graph') return <>{words}</>;
  const to = page ? `/wiki/pages/viewpage.action?pageId=${page}` : `/browse/${item.id}`;
  return <a href="#" onClick={(e) => { e.preventDefault(); router.navigate(to); }}>{words}</a>;
}

export function LedgerTab({ ledger }: { ledger: Ledger }) {
  const [month, setMonth] = useState('');
  const [kind, setKind] = useState('');
  const months = [...new Set(ledger.items.map((i) => i.date.slice(0, 7)))].sort();
  const { rows, graph } = ledgerView(ledger, month, kind);
  if (ledger.items.length === 0) return <div className="muted">Nothing found in this period. Try a longer one.</div>;
  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month"><option value="">All months</option>{months.map((m) => <option key={m} value={m}>{monthName(m)} {m.slice(0, 4)}</option>)}</select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="">All kinds</option>{Object.entries(KIND_WORDS).filter(([k]) => !listing() || !k.startsWith('page-')).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <span className="small muted">{rows.length + graph.length} rows</span>
      </div>
      {ledger.noHistory ? <div className="small muted" data-testid="no-history-note" style={{ marginBottom: 8 }}>{ledger.noHistory} {ledger.noHistory === 1 ? 'item was' : 'items were'} moved in with no change history (marked "imported, no history"). {ledger.noHistory === 1 ? 'It is' : 'They are'} counted because {ledger.noHistory === 1 ? 'it is' : 'they are'} assigned to you and resolved in this period, by the day resolved.</div> : null}
      <table className="table">
        <thead><tr><th>Date</th><th>Kind</th><th>Item</th><th>Title</th><th>Size ({sizeWord(ledger.sizeMode)})</th></tr></thead>
        <tbody>
          {rows.slice(0, 300).map((i) => (
            <tr key={i.id}>
              <td>{i.date}</td>
              <td>{i.kinds.map((k) => <span key={k} className="pill kind">{KIND_WORDS[k]}</span>)}</td>
              <td><ItemLink item={i} madeUp={ledger.person === 'sample-sam'} /></td>
              <td>{i.title}{i.noHistory ? <span className="pill kind" title="Moved in with no change history. Counted by the day it was resolved.">imported, no history</span> : null}</td>
              <td>{i.sizeKnown ? i.size : 'not known'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 300 && <div className="small muted">Showing the first 300 of {rows.length} rows.</div>}
      {graph.length > 0 && (
        <>
          <h2>From the graph</h2>
          <table className="table"><thead><tr><th>Date</th><th>Kind</th><th>Title</th><th>Proof mark</th></tr></thead>
            <tbody>{graph.map((i) => <tr key={i.id}><td>{i.date}</td><td>{i.kinds.map((k) => KIND_WORDS[k]).join(', ')}</td><td>{i.title}</td><td className="small">[{i.id}]</td></tr>)}</tbody></table>
        </>
      )}
    </div>
  );
}

/** What a sentence cites, so it can be read beside the claim without leaving the draft. */
function Cited({ sentence, ledger }: { sentence: string; ledger: Ledger }) {
  const items = marksIn(sentence).map((id) => ledger.items.find((i) => i.id === id)).filter((i) => !!i).slice(0, 3) as Ledger['items'];
  if (items.length === 0) return null;
  const size = (i: Ledger['items'][number]) => (i.sizeKnown ? `, ${i.size} ${sizeWord(ledger.sizeMode)}` : '');
  return <span className="cited">{items.map((i) => <span key={i.id}>{i.title}: {i.kinds.map((k) => KIND_WORDS[k]).join(', ')}, {i.date}{size(i)}</span>)}</span>;
}

export function DraftTab({ onNext, openSection, data, setData, onError, present, onSaved, stored }: { onNext?: () => void; openSection?: string; data: Loaded; setData: (d: Loaded) => void; onError: (e: string | null) => void; present: boolean; onSaved?: (sections: Record<string, string>) => void; stored?: string }) {
  const c = copy(present);
  const [sectionId, setSectionId] = useState(openSection ?? data.template[0].id);
  const [filter, setFilter] = useState<'finished' | 'page' | 'graph' | 'all'>('finished');
  const [find, setFind] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const section = data.template.find((s) => s.id === sectionId) ?? data.template[0];
  const text = data.draft.sections[section.id] ?? '';
  const checks = useMemo(() => Object.fromEntries(data.template.map((s) => [s.id, checkSection(data.draft.sections[s.id] ?? '', s, data.ledger)])), [data]);
  const result = checks[section.id];
  const [chat, setChat] = useState(false);
  useEffect(() => { if (data.mode === 'mine') Promise.resolve(rovo?.isEnabled?.()).then((on) => setChat(!!on)).catch(() => setChat(false)); }, [data.mode]);
  const titleOf = (id: string) => data.template.find((s) => s.id === id)?.title ?? id;
  /** What this screen opened with or last saved: a section equal to it was not touched here. */
  const base = (): Record<string, string> => JSON.parse(stored ?? '{}');
  async function askAssistant() {
    onError(null);
    try {
      await rovo.open({ type: 'forge', agentKey: 'my-year-agent', agentName: 'My Year', prompt: `Draft the section "${section.title}" (section id ${section.id}) of my review from my own work for the period ${data.periodKind}, show it to me, then save it when I agree.` });
    } catch (e: any) { onError(String(e?.message ?? e)); }
  }
  async function getSaved() {
    onError(null);
    try {
      const now = (((await invoke('start')) as { draft: { sections: Record<string, string> } | null }).draft?.sections) ?? {};
      const opened = base();
      const merged = { ...data.draft.sections };
      for (const [id, text] of Object.entries(now)) if ((merged[id] ?? '') === (opened[id] ?? '')) merged[id] = text;
      setData({ ...data, draft: { ...data.draft, sections: merged } });
      onSaved?.(now);
      setSaved('Up to date with what is saved.');
    } catch (e: any) { onError(String(e?.message ?? e)); }
  }
  /** A first draft of this question by plain code, for what the draft does not name yet. */
  const first = useMemo(() => firstDraft(data.ledger, section, draftMarks(data.draft, data.template, data.ledger)), [data, section]);
  const failing = new Map(result.failures.map((f) => [f.sentence, f.reason]));
  const hinted = new Map((result.hints ?? []).map((h) => [h.sentence, h.hint]));
  const linked = new Set(result.linked ?? []);

  const set = (t: string) => { setData({ ...data, draft: { ...data.draft, sections: { ...data.draft.sections, [section.id]: t } } }); setSaved(null); };
  const insert = (id: string) => {
    const mark = id.startsWith('page:') ? `[page ${id.slice(5)}]` : `[${id}]`;
    const el = ref.current;
    const pos = el ? el.selectionStart : text.length;
    const before = text.slice(0, pos);
    const sep = before && !/\s$/.test(before) ? ' ' : '';
    set(before + sep + mark + text.slice(pos));
    setTimeout(() => el?.focus(), 0);
  };
  const list = data.ledger.items.filter((i) => filter === 'all' || (filter === 'finished' ? i.kinds.includes('finished') : filter === 'graph' ? i.source === 'graph' : i.id.startsWith('page:')));
  const sorted = [...list]
    .filter((i) => !find.trim() || `${i.id} ${i.title}`.toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => b.size - a.size || a.date.localeCompare(b.date));

  /** "Say it stronger": under a proved sentence, the person adds what the work changed, in their own words. They are marked "(my words)". */
  const [strong, setStrong] = useState<{ sentence: string; words: string } | null>(null);
  function strongUi(s: string) {
    const proved = section.type === 'work' && !failing.has(s) && !hinted.has(s) && !linked.has(s) && marksIn(s).length === 1 && !/\(my words\)/i.test(s);
    if (!proved) return null;
    if (strong?.sentence !== s) return <button className="quiet stronger" onClick={() => setStrong({ sentence: s, words: '' })}>Say it stronger</button>;
    const out = strong.words.trim() ? strengthen(s, strong.words, section, data.ledger) : null;
    return (
      <div className="strongform">
        <label className="small">What did it change? Your own words, one sentence. A figure of your own needs (my figure) after it.
          <input autoFocus value={strong.words} onChange={(e) => setStrong({ sentence: s, words: e.target.value })} aria-label="What it changed, in your words" />
        </label>
        {out && out.ok && <div className="small"><b>Your sentence:</b> {out.sentence}</div>}
        {out && !out.ok && <div className="small why">{out.reason}</div>}
        <div className="row">
          <button className="primary" disabled={!out || !out.ok} onClick={() => { if (out && out.ok) { set(text.replace(s, out.sentence)); setStrong(null); } }}>Use this sentence</button>
          <button className="quiet" onClick={() => setStrong(null)}>Cancel</button>
        </div>
      </div>
    );
  }

  async function save() {
    onError(null);
    if (data.mode === 'sample') { setSaved(c.sampleDraftNotSaved ?? 'Not saved.'); return; }
    try {
      const o: any = await invoke('saveDraft', { sections: data.draft.sections, base: base() });
      const sections = o?.sections ?? data.draft.sections;
      setData({ ...data, draft: { ...data.draft, sections } });
      onSaved?.(sections);
      setSaved(o?.clashed?.length ? `Saved. ${o.clashed.map(titleOf).join(', ')} had also changed elsewhere; your words were kept.` : 'Saved.');
    } catch (e: any) { onError(String(e?.message ?? e)); }
  }

  /** One main button at a time: start, then save, then on to the export. */
  const mainIsNext = !(first && !text.trim()) && !(text.trim() && !saved);
  const at = Math.max(0, data.template.findIndex((s) => s.id === section.id));
  const proved = data.template.filter((s) => (data.draft.sections[s.id] ?? '').trim() && checks[s.id].ok).length;
  return (
    <div className="draft">
      <div className="secbar">
        <button className="quiet" disabled={at === 0} onClick={() => setSectionId(data.template[at - 1].id)}>Previous question</button>
        <select value={section.id} onChange={(e) => setSectionId(e.target.value)} aria-label="Question">
          {data.template.map((s, i) => <option key={s.id} value={s.id}>{(data.draft.sections[s.id] ?? '').trim() ? (checks[s.id].ok ? '\u2713 ' : '\u2715 ') : ''}{i + 1}. {s.title}</option>)}
        </select>
        <button className="quiet" disabled={at === data.template.length - 1} onClick={() => setSectionId(data.template[at + 1].id)}>Next question</button>
        <span className="small muted">{proved} of {data.template.length} questions answered and proved. {'\u2713'} All proved. {'\u2715'} Has a refused line. No mark: Empty.</span>
      </div>
      <div>
        <h2 style={{ margin: 0 }}>{section.title}</h2>
        <div className="small muted" style={{ margin: '4px 0 6px' }}>{section.type === 'work' ? c.draftForMeTitle : 'A section of opinion. A sentence may have no mark, but it may not name a count.'}</div>
        {!text.trim() && <div className="small muted">{first ? 'Nothing here yet. Press "Start from my work", or write a sentence and add its proof mark.' : 'Nothing here yet. Write a sentence, then add its proof mark.'}</div>}
        <textarea ref={ref} rows={7} value={text} onChange={(e) => set(e.target.value)} aria-label={section.title} />
        <div className="row" style={{ margin: '8px 0' }}>
          {first && !text.trim() && <button className="primary" title="One sentence for each of your largest pieces of work this draft does not name, each with its proof" onClick={() => set(first)}>Start from my work</button>}
          {text.trim() && !saved && <button className="primary" onClick={save}>Save my draft</button>}
          {onNext && <button className={mainIsNext ? 'primary' : 'quiet'} onClick={onNext}>Next: export your draft</button>}
          {(chat || data.mode === 'mine' || (first && text.trim())) && (
            <details className="morebuttons"><summary>More</summary>
              <div className="row">
                {first && text.trim() && <button title="One sentence for each of your largest pieces of work this draft does not name, each with its proof" onClick={() => set(`${text.trimEnd()}\n${first}`)}>Start from my work</button>}
                {chat && <button onClick={askAssistant}>{c.askDraft}</button>}
                {data.mode === 'mine' && <button className="quiet" onClick={getSaved}>Get what the assistant saved</button>}
              </div>
            </details>
          )}
          {saved && <span className="small">{saved}</span>}
          <span className="small muted">{result.ok && hinted.size > 0 ? `${hinted.size} ${hinted.size === 1 ? 'sentence needs' : 'sentences need'} a look.` : result.ok ? (text.trim() ? (linked.size ? 'Every sentence is tied to your work. "Backed by your work": the work and the numbers match, the other words are yours.' : 'Every sentence is backed by your work.') : '') : `${result.failures.length} ${result.failures.length === 1 ? 'sentence is' : 'sentences are'} refused.`}</span>
        </div>
        {result.failures.some((f) => f.reason.startsWith('The number ')) && <div className="small muted">A figure of your own, such as 35%, passes with (my figure) after it.</div>}
        {splitSentences(text).length > 0 && <details className="small muted answers-legend"><summary>What the answers mean</summary><b>Backed by your work</b>: the work item is yours and the numbers match; the other words are yours to vouch for. <b>Needs a look</b>: the item's title does not show the claim, so check it or say it is yours. <b>Refused</b>: not in your ledger, or a number no count holds.</details>}
        {splitSentences(text).map((s, i) => (
          <div key={i} className={`sent ${failing.has(s) ? 'bad' : hinted.has(s) ? 'look' : ''}`}><span className={`pill state ${failing.has(s) ? 'missing' : hinted.has(s) ? 'look' : 'in'}`} title={hinted.has(s) || failing.has(s) ? undefined : linked.has(s) ? 'The item is yours and the numbers match. The other words are yours to vouch for.' : marksIn(s).length ? 'Every word comes from the item.' : undefined}>{failing.has(s) ? 'Refused' : hinted.has(s) ? 'Needs a look' : linked.has(s) || marksIn(s).length ? 'Backed by your work' : 'Your view'}</span> {s}{failing.has(s) && <span className="why">Refused: {failing.get(s)}</span>}{failing.has(s) && /add \(my words\)/.test(failing.get(s) ?? '') && <button className="quiet stronger" onClick={() => set(text.replace(s, ownIt(s)))}>This claim is mine: add (my words)</button>}{hinted.get(s) && <span className="hint">{hinted.get(s)}{/[.!?]$/.test(hinted.get(s) ?? '') ? '' : '.'} Next: use the item's own words, or say the claim is yours.</span>}{hinted.has(s) && !failing.has(s) && <button className="quiet stronger" onClick={() => set(text.replace(s, ownIt(s)))}>This claim is mine: add (my words)</button>}{linked.has(s) && !hinted.has(s) && !failing.has(s) && <span className="small muted" data-testid="item-and-numbers"> Item and numbers match; the other words are yours.</span>}<Cited sentence={s} ledger={data.ledger} />{strongUi(s)}</div>
        ))}
      </div>
      <div>
        <h2 style={{ marginTop: 0 }}>Your ledger</h2>
        <div className="row" style={{ marginBottom: 6 }}>
          <select value={filter} onChange={(e) => setFilter(e.target.value as any)} aria-label="Show"><option value="finished">Finished, largest first</option>{!listing() && <option value="page">Pages</option>}{data.ledger.items.some((i) => i.source === 'graph') && <option value="graph">Pull requests, goals, teams</option>}<option value="all">All work</option></select>
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search" aria-label="Search your work" />
        </div>
        <div className="ledgerlist">
          {sorted.slice(0, 120).map((i) => <button key={i.id} onClick={() => insert(i.id)} title="Add the proof mark"><b>{i.id.startsWith('page:') ? `page ${i.id.slice(5)}` : i.source === 'graph' ? KIND_WORDS[i.kinds[0]] : i.id}</b> {i.title}<br /><span className="muted">{i.date}{i.sizeKnown ? `, ${i.size} ${sizeWord(data.ledger.sizeMode)}` : ''}</span></button>)}
        </div>
      </div>
    </div>
  );
}

export function ForgottenTab({ forgotten, line, onAdd, sizeMode, madeUp = false }: { forgotten: Forgotten; line: string; onAdd?: (sentence: string, item: Forgotten['largest'][number]['item']) => void; sizeMode?: Ledger['sizeMode']; madeUp?: boolean }) {
  const max = Math.max(1, ...forgotten.byMonth.map((m) => m.done));
  return (
    <div>
      <div className="big" style={{ marginBottom: 8 }}>{line}</div>
      {sizeMode === 'held' && <div className="small muted" style={{ marginBottom: 6 }}>No step here marks work as in progress, so size is the days each item was yours before it was done. It is for ordering, not a count to claim.</div>}
      {forgotten.largest.length === 0 ? <div className="muted">Nothing was finished in this period.</div> : (
        <table className="table">
          <thead><tr><th>#</th><th>Item</th><th>Title</th><th>Date</th><th>Size ({sizeWord(sizeMode)})</th><th>In the draft</th></tr></thead>
          <tbody>{forgotten.largest.map((x, i) => (
            <tr key={x.item.id}><td>{i + 1}</td><td><ItemLink item={x.item} madeUp={madeUp} /></td><td>{x.item.title}</td><td>{x.item.date}</td><td>{x.item.sizeKnown ? x.item.size : 'not known'}</td>
              <td><span className={`pill ${x.inDraft ? 'in' : 'missing'}`}>{x.inDraft ? 'in the draft' : 'missing'}</span>
                {!x.inDraft && onAdd && <button className="quiet" style={{ marginLeft: 6 }} onClick={() => onAdd(sentenceFor(x.item), x.item)}>Add to draft</button>}</td></tr>
          ))}</tbody>
        </table>
      )}
      {forgotten.pagesMissing.length > 0 && !listing() && (
        <>
          <h2>Pages you wrote that your draft does not name</h2>
          <table className="table"><tbody>{forgotten.pagesMissing.map((p) => (
            <tr key={p.id}><td><ItemLink item={p} madeUp={madeUp} /></td><td>{p.title}</td><td>{p.date}</td>
              <td>{onAdd && <button className="quiet" onClick={() => onAdd(sentenceFor(p), p)}>Add to draft</button>}</td></tr>
          ))}</tbody></table>
        </>
      )}
      <h2>By month</h2>
      <div className="small muted">Dark: items finished. Gold: items the draft names. A draft that comes from the last weeks has gold only at the right.</div>
      <div className="bars">
        {forgotten.byMonth.map((m) => (
          <div className="m" key={m.month}>
            <small className="muted">{m.done}</small>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 120 }}>
              <i style={{ height: `${(m.done / max) * 110}px` }} title={`${m.done} finished`} />
              <i className="named" style={{ height: `${(m.named / max) * 110}px` }} title={`${m.named} named`} />
            </div>
            {monthName(m.month).slice(0, 3)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TemplateTab({ data, setData, onError, usingDefault, present, formFrom, canSetForAll, onForm }: { data: Loaded; setData: (d: Loaded) => void; onError: (e: string | null) => void; usingDefault: boolean; present: boolean; formFrom: 'own' | 'company' | 'default'; canSetForAll: boolean; onForm?: (start: unknown) => void }) {
  const c = copy(present);
  const [text, setText] = useState(() => questionsOf(data.template));
  const [msg, setMsg] = useState<string | null>(null);
  const [forEveryone, setForEveryone] = useState(false);
  async function apply() {
    onError(null);
    const parsed = text.trim() ? parseTemplate(text, data.template) : DEFAULT_TEMPLATE;
    // Text under a question the new form drops stays stored; the person is told, so it does not seem lost.
    const hidden = data.template.filter((s) => (data.draft.sections[s.id] ?? '').trim() && !parsed.some((p) => p.id === s.id)).map((s) => s.title);
    if (data.mode === 'mine') {
      try { await invoke('saveTemplate', { text, forEveryone }); onForm?.(await invoke('start')); } catch (e: any) { onError(String(e?.message ?? e)); return; }
    }
    setData({ ...data, template: parsed });
    const unsaved = data.mode === 'sample' ? (c.sampleFormNotSaved ?? ' (Not saved.)') : '';
    setMsg(`The form has ${parsed.length} questions.${forEveryone && data.mode === 'mine' ? ' Everyone with no form of their own now starts with it.' : unsaved}${hidden.length ? ` What you wrote under ${hidden.join(', ')} is kept, and shows again if that question comes back.` : ''}`);
  }
  async function toDefault() {
    onError(null);
    if (data.mode === 'mine') {
      try { await invoke('saveTemplate', { text: '' }); } catch (e: any) { onError(String(e?.message ?? e)); return; }
    }
    // With a company form, "no form of my own" is the company's, so it is read back.
    const now = data.mode === 'mine' ? ((await invoke('start')) as { template?: Section[]; formFrom?: string }) : undefined;
    const next = now?.template?.length ? now.template : DEFAULT_TEMPLATE;
    setText(questionsOf(next));
    setData({ ...data, template: next });
    if (now) onForm?.(now);
    setMsg(now?.formFrom === 'company' ? "Back to your company's form." : 'Back to the default form.');
  }
  return (
    <div>
      <div className="small muted" style={{ marginBottom: 6 }}>{formFrom === 'company' ? 'This is your company\'s form.' : formFrom === 'default' && questionsOf(data.template) === questionsOf(DEFAULT_TEMPLATE) ? 'This is the default form of ten sections.' : 'This is your own form.'} Paste your firm's own questions, one on each line. End a line with (reflection) for a question of opinion.</div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={'What did you deliver?\nHow did you help others?\nWhat will you do next year? (reflection)'} aria-label="The firm's questions" />
          <div className="row" style={{ marginTop: 6 }}><button className="primary" onClick={apply}>Use these questions</button><button className="quiet" onClick={toDefault}>Back to the default</button>{msg && <span className="small">{msg}</span>}</div>
          {canSetForAll && data.mode === 'mine' && <label className="small"><input type="checkbox" checked={forEveryone} onChange={(e) => setForEveryone(e.target.checked)} /> Make this the form for everyone here (site admin)</label>}
        </div>
        <ol style={{ flex: 1, minWidth: 260, margin: 0 }}>{data.template.map((s) => <li key={s.id}>{s.title} <span className="small muted">{s.type === 'reflection' ? '(opinion)' : '(proof needed)'}</span></li>)}</ol>
      </div>
    </div>
  );
}

export function ExportTab({ data, present }: { data: Loaded; present: boolean }) {
  const c = copy(present);
  const [copied, setCopied] = useState(false);
  const [space, setSpace] = useState('');
  const [title, setTitle] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [refused, setRefused] = useState<string[]>([]);
  const [spaces, setSpaces] = useState<{ key: string; name: string }[] | null>(null);
  const [page, setPage] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const writes = data.mode === 'mine' && !listing();
  const blocked = draftText(data.template, data.draft, data.ledger);
  useEffect(() => {
    if (writes) invoke('spaces').then((o: any) => setSpaces(o?.spaces ?? [])).catch(() => setSpaces([]));
  }, [writes]);
  const body = data.template.map((s) => `${s.title}\n${(data.draft.sections[s.id] ?? '').trim() || '(nothing written)'}`).join('\n\n');
  async function copyText() {
    setCopied(false);
    setCopyFailed(false);
    const out = draftText(data.template, data.draft, data.ledger);
    setRefused(out.ok ? [] : out.refused);
    if (!out.ok) return;
    try { await navigator.clipboard.writeText(out.text); setCopied(true); } catch { setCopyFailed(true); }
  }
  async function toPage() {
    setMsg(null);
    setPage(null);
    setFailed(null);
    // A refused sentence is named here, before anything is sent.
    const out = draftText(data.template, data.draft, data.ledger);
    if (!out.ok) { setFailed(`Not exported. ${out.refused.join('; ')}.`); return; }
    try { const o: any = await invoke('exportPage', { spaceKey: space, title, sections: data.draft.sections, kind: data.periodKind, since: data.since, sizeMode: data.ledger.sizeMode }); setMsg(`Written: ${o.title}`); setPage(o.url ?? null); } catch (e: any) { setFailed(scrub(String(e?.message ?? e), present)); }
  }
  return (
    <div>
      <div className="small muted" style={{ marginBottom: 6 }}>{listing() ? 'You choose what leaves the app. Copy the text.' : data.mode === 'sample' ? 'You choose what leaves the app. Copy the text. With your own work counted, you can also write it to a page.' : 'You choose what leaves the app. Copy the text, or write it to a page you pick.'}</div>
      <textarea readOnly rows={14} value={body} aria-label="The draft as text" onFocus={(e) => e.currentTarget.select()} />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="primary" onClick={copyText}>Copy the text</button>
        {copied && <span className="small">Copied.</span>}
        {copyFailed && <span className="small" role="alert">Your browser did not let the app copy. Click in the text above, which selects it all, then copy it.</span>}
      </div>
      {refused.length === 0 && !blocked.ok && (
        <div className="banner tint">
          <b>{blocked.refused.length === 1 ? 'One sentence is refused' : `${blocked.refused.length} sentences are refused`} and cannot leave the app until fixed:</b>
          <ul style={{ margin: '4px 0 0' }}>{blocked.refused.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {refused.length > 0 && (
        <div className="banner error" role="alert">
          <b>Not copied. {refused.length === 1 ? 'This sentence is' : `These ${refused.length} sentences are`} refused:</b>
          <ul style={{ margin: '4px 0 0' }}>{refused.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {writes && spaces && spaces.length === 0 && <div className="small muted" style={{ marginTop: 10 }}>No space to write a page in was found. Copy the text instead.</div>}
      {writes && (spaces === null || spaces.length > 0) && (
        <div className="row" style={{ marginTop: 10 }}>
          <select value={space} onChange={(e) => setSpace(e.target.value)} aria-label="Space">
            <option value="">{spaces ? 'Pick a space' : 'Reading your spaces...'}</option>
            {(spaces ?? []).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
          <input placeholder="Page title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Page title" />
          <button title={c.confluenceButtonTitle} onClick={toPage} disabled={!space.trim()}>{c.confluenceButton}</button>
          {msg && <span className="small">{msg}</span>}
          {page && <button className="quiet" onClick={() => router.open(`/wiki${page}`)}>Open the page</button>}
        </div>
      )}
      {failed && <div className="banner error" role="alert">{failed}</div>}
    </div>
  );
}

export function PrivacyTab({ data, maxRuns, onDeleted, present, onPresent }: { data: Loaded; maxRuns: number; onDeleted: () => void; present: boolean; onPresent: (on: boolean) => void }) {
  const c = copy(present);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="panel">
      <p style={{ marginTop: 0 }}><b>Only you can see this.</b> {c.privacyOnly}</p>
      <p><b>What is stored.</b> {c.privacyStored}</p>
      <p><b>What leaves the app.</b> {listing() ? 'Nothing, unless you copy it.' : 'Nothing, unless you copy it or write it to a page.'}</p>
      <p><b>Fair use.</b> {maxRuns} full counts a person a day{data.runsToday ? `, ${data.runsToday} used today` : ''}.</p>
      <p><label><input type="checkbox" checked={present} onChange={async (e) => { try { const o: any = await invoke('setPresentation', { on: e.target.checked }); onPresent(!!o.presentation); } catch { /* keep the old setting */ } }} /> <b>Presentation view.</b> {c.presentationLabel}</label></p>
      {data.mode === 'mine' ? (
        sure ? (
          <button className="primary" onClick={async () => { const o: any = await invoke('deleteDraft'); setMsg(o.message); onDeleted(); setSure(false); }}>Yes, erase my draft</button>
        ) : <button onClick={() => setSure(true)}>Delete my draft</button>
      ) : c.sampleLooking && <div className="small muted">{c.sampleLooking}</div>}
      {msg && <div className="banner info" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}
void (null as unknown as Section);
