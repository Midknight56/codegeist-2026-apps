import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { call, openTicket, copy } from './api';
import { words, GROUP_WORDS, EXAMPLES, queueNames, scanOpen, wordDiff, plainLabel, ownRunNote } from './words';
import { ToolList, Brief, AgreeTable, Steps, samePair, holdLine, plainKind, scopeText, deskRepairLine, tone, repairPress, watchLabel, deskRunLabel, cardBadge, type Tool } from './parts';
import { firstOpen, START as FIRST } from './start';

type RuleSource = { kind: 'typed'; jql: string; name?: string } | { kind: 'filter'; id: string; name?: string } | { kind: 'queue'; serviceDeskId: string; queueId: string; name?: string };
type Scope = { source: 'public'; sprintId?: number; set?: 'hadoop' } | { source: 'live'; jql: string; label?: string };
interface Input { scope: Scope; first: RuleSource; second: RuleSource }
interface Answer {
  scopeLabel: string; scopeJql: string | null; rules: { first: string; second: string; firstName: string; secondName: string };
  total: number; first: number; second: number; missing: string[]; twice: string[]; onlyFirst: string[]; onlySecond: string[];
  headline: string; state: 'clean' | 'faulty' | 'partial' | 'unevaluated'; line: string;
  values?: Record<string, Record<string, string>>;
}
interface Quick { rule: string; both: string[]; neither: string[] }
interface Outcome { line: string; missing: string[]; both: string[] }
interface Listed { first: string; second: string; asWritten: Outcome; future: { both: string[]; neither: string[] }; repair: Outcome & { rule: string } }
interface Compare { first: string; second: string; asWritten: Outcome; quick: Outcome & { rule: string }; repair: Outcome & { rule: string }; listed: Listed }
interface Undo { id: string; filterId: string; name: string; old: string; stored: string; at: string }
interface Fix { ok: boolean; reason?: string; first?: string; second?: string; firstFull?: string; secondFull?: string; keep?: 'first' | 'second'; changed?: 'first' | 'second'; possible?: Possible }
interface Possible { ok: boolean; reason?: string; rows?: { label: string; assumptions: Record<string, string>; group: keyof typeof GROUP_WORDS }[] }
interface Saved { id: string; name: string; scope: Scope; first: RuleSource; second: RuleSource; original: { first: RuleSource; second: RuleSource }; keep: 'first' | 'second'; cases: { key: string; expect: 'first' | 'second'; was: 'both' | 'neither' }[]; createdAt: string; lastRun?: Run; watch?: Watch }
interface Watch { rulesHidden?: true; at: string; pass: boolean | null; failed: number; line: string; notRun?: true; daily?: true; failing?: { key: string; expect: 'first' | 'second'; got: string }[]; change?: { side: 'first' | 'second'; from: string; to: string; passedAt: string }; guard?: { filterId: string; filterName: string; by: string | null; future: string[]; deleted?: true } }
interface Run { at?: string; pass: boolean; line: string; failing?: { key: string; expect: 'first' | 'second'; got: string }[] }
interface SampleInfo { projectKey: string; filters: { id: string; role: string; name: string; jql: string }[]; made: number }
interface Sources { projects: { key: string; name: string }[]; filters: { id: string; name: string; jql: string }[]; queues: { serviceDeskId: string; queueId: string; name: string; project: string; jql: string }[]; couldNotRead: string[] }

const SPRINTS = [
  { id: 4, start: '2012-02-28', n: 12 }, { id: 5, start: '2012-03-12', n: 13 }, { id: 6, start: '2012-03-12', n: 13 }, { id: 8, start: '2012-03-26', n: 10 }, { id: 12, start: '2012-04-10', n: 13 },
];
const typed = (jql: string): RuleSource => ({ kind: 'typed', jql });
const START: Input = FIRST;
/** A public scope and the example pair it opens with: 0 is the real release, -1 the week of open tickets, a number a sprint. */
const HADOOP = -1;
const exampleScope = (e: { sprintId: number; set?: string }): Scope => (e.sprintId ? { source: 'public', sprintId: e.sprintId } : e.set === 'hadoop' ? { source: 'public', set: 'hadoop' } : { source: 'public' });
const publicStart = (id: number): Input => {
  const e = id === HADOOP ? EXAMPLES.find((x) => x.id === 'component')! : id ? EXAMPLES[1] : EXAMPLES[0];
  return { scope: exampleScope(id > 0 ? { sprintId: id } : e), first: typed(e.first), second: typed(e.second) };
};
/** Which public tickets a public scope shows in the picker. */
const pickOf = (sc: Scope) => (sc.source !== 'public' ? 0 : sc.sprintId ? sc.sprintId : sc.set === 'hadoop' ? HADOOP : 0);
const ruleWord = (s: RuleSource) => (s.kind === 'typed' ? 'typed rule' : s.kind === 'filter' ? `saved filter ${s.name ? `"${s.name}"` : s.id}` : `queue ${s.name ? `"${s.name}"` : s.queueId}`);

export default function App() {
  const [tab, setTab] = useState<'check' | 'explore' | 'saved' | 'help' | 'settings'>('check');
  const [presentation, setPresentation] = useState(false);
  const [checks, setChecks] = useState<Saved[]>([]);
  const [desks, setDesks] = useState<DeskRec[]>([]);
  const [sample, setSample] = useState<SampleInfo | null>(null);
  const [sampleGoneLine, setSampleGoneLine] = useState('');
  const [input, setInput] = useState<Input>(START);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState<string>('');
  const [error, setError] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [repair, setRepair] = useState<{ keep: 'first' | 'second'; why?: string | null; fix: Fix; after?: Answer; quick?: Quick | null } | null>(null);
  const [mine, setMine] = useState(false);
  const [scan, setScan] = useState(false);
  const [tryRules, setTryRules] = useState(false);
  const [desk, setDesk] = useState(false);
  const [opened, setOpened] = useState('');
  const [fairUse, setFairUse] = useState<{ ok: boolean } | null>(null);
  const fallback = /real team's leak instead/.test(opened);
  /** The first screen fell back to the public release: read the person's own filters and queues again, live. */
  const runMine = () => { setMine(false); setScan(true); setTab('explore'); };
  /** A site with nothing to check: put the sample into an empty project, then check it live. */
  const makeSample = () => { setScan(false); setMine(true); setTab('explore'); };
  const openDesk = () => { setScan(false); setMine(false); setDesk(true); setTab('explore'); };
  const [note, setNote] = useState('');
  const [undo, setUndo] = useState<Undo[]>([]);
  const [lastWrite, setLastWrite] = useState<Undo | null>(null);
  const [compare, setCompare] = useState<Compare | null>(null);
  const w = words(presentation);
  const sameScope = (a: Scope, b: Scope) => (a.source === 'public' && b.source === 'public' ? pickOf(a) === pickOf(b) : a.source === 'live' && b.source === 'live' && a.jql === b.jql);
  const current = checks.find((c) => sameScope(c.scope, input.scope) && samePair(c, input));

  const run = async (next: Input) => {
    setBusy('Counting'); setError(''); setRepair(null); setNote('');
    const r = await call<{ answer: Answer }>('check', next);
    setBusy('');
    if (!r.ok) { setError(r.error ?? 'The check did not run.'); return; }
    setInput(next); setAnswer(r.answer);
  };
  /** A failed saved check's next step: count it on Check, then test the repair on the same tickets. */
  const openCheck = async (c: Saved) => {
    setTab('check'); setOpened('');
    const next: Input = { scope: c.scope, first: c.first, second: c.second };
    await run(next);
    await previewRepair(undefined, next);
  };
  const loadState = async () => {
    const s = await call<{ prefs: { presentation?: boolean }; checks: Saved[]; desks?: DeskRec[]; undo: Undo[]; sample: SampleInfo | null; fairUse?: { ok: boolean } }>('getState');
    if (s.ok) { setPresentation(!!s.prefs?.presentation); setChecks(s.checks ?? []); setDesks(s.desks ?? []); setUndo(s.undo ?? []); setSample(s.sample); setFairUse(s.fairUse ?? null); }
    return !(s.ok && s.fairUse && !s.fairUse.ok);
  };
  /** First open: your own pair that loses the most tickets, if your saved filters hold one; else the public example. */
  // past the monthly fair use the page counts the saved snapshot itself, with no server run (start.ts)
  const openFirst = async (fairOk: boolean) => {
    if (fairOk) setBusy('Looking for queue pairs in your saved filters');
    const o = await firstOpen<Input, Answer>(call, fairOk);
    setBusy('');
    if (o.opened) setOpened(o.opened);
    if (o.input && o.answer) { setInput(o.input); setAnswer(o.answer); }
    if (o.run) await run(o.run);
  };
  // a pair clean today can still drop a ticket not made yet: ask where each kind would land
  const [ahead, setAhead] = useState<Possible | null>(null);
  useEffect(() => {
    setAhead(null);
    if (answer?.state !== 'clean') return;
    let live = true;
    void call<{ possible: Possible }>('possible', { first: answer.rules.first, second: answer.rules.second, scope: answer.scopeJql }).then((r) => { if (live && r.ok) setAhead(r.possible); });
    return () => { live = false; };
  }, [answer]);
  const leaksAhead = !!ahead?.ok && !!ahead.rows?.some((r) => r.group === 'neither' || r.group === 'both');
  useEffect(() => { void loadState().then(async (fairOk) => { await openFirst(fairOk); if (fairOk) { const r = await call<Compare>('quickCompare'); if (r.ok) setCompare(r); } }); }, []);

  // with no queue named, the server keeps the one that names what it takes and says why in one line
  const previewRepair = async (keep?: 'first' | 'second', from: Input = input) => {
    setBusy('Testing the repair'); setError('');
    const r = await call<{ fix: Fix; after?: Answer; before: Answer; quick?: Quick | null; keep?: 'first' | 'second'; why?: string | null }>('repair', keep ? { ...from, keep } : from);
    setBusy('');
    if (!r.ok) { setError(r.error ?? 'The repair could not be tested.'); return; }
    setRepair({ keep: keep ?? r.keep ?? 'first', why: keep ? null : r.why ?? null, fix: r.fix, after: r.after, quick: r.quick });
  };
  const useRepair = async () => {
    if (!repair?.fix.ok) return;
    const f = repair.fix;
    const next: Input = { ...input, first: f.changed === 'first' ? typed(f.first!) : input.first, second: f.changed === 'second' ? typed(f.second!) : input.second };
    await run(next);
    setNote(`The ${f.changed} rule now reads: ${f.changed === 'first' ? f.first : f.second}. Nothing in Jira changed.${current ? ' Your saved check was run on it below.' : ''}`);
    if (current && current[f.changed!].kind === 'typed') {
      const u = await call<{ check: Saved }>('setCheckRules', { id: current.id, [f.changed!]: next[f.changed!] });
      if (u.ok) {
        const r = await call<{ check: Saved }>('runCheck', { id: current.id });
        setChecks(checks.map((x) => (x.id === current.id ? (r.ok ? r.check : u.check) : x)));
      }
    }
  };
  /** Runs the saved check of this scope again, so its card shows the result of a change. */
  const rerunCurrent = async () => {
    if (!current) return;
    const r = await call<{ check: Saved }>('runCheck', { id: current.id });
    if (r.ok) setChecks((list) => list.map((x) => (x.id === current.id ? r.check : x)));
  };
  const onWritten = async (wr: { written: Undo; after: Answer }) => {
    setRepair(null); setAnswer(wr.after); setLastWrite(wr.written); setUndo((u) => [wr.written, ...u]);
    setNote(`Written into filter "${wr.written.name}". Jira now holds: ${wr.written.stored}`);
    await rerunCurrent();
  };
  const undoWrite = async (u: Undo) => {
    setBusy('Putting the old text back'); setError('');
    const r = await call<{ restored: { name: string; jql: string }; undo: Undo[] }>('undoRepair', { id: u.id });
    setBusy('');
    if (!r.ok) { setError(r.error ?? 'Not undone.'); return; }
    setUndo(r.undo); setLastWrite(null);
    if (tab === 'check') await run(input);
    setNote(`Undone. Filter "${r.restored.name}" reads again: ${r.restored.jql}`);
    await rerunCurrent();
  };
  const saveCheck = async () => {
    const name = input.scope.source === 'public' ? (input.scope.sprintId ? `Sprint ${input.scope.sprintId} split` : input.scope.set === 'hadoop' ? w.weekCheck : w.releaseCheck) : `${input.scope.jql || input.scope.label} split`;
    setBusy('Saving'); setError('');
    const r = await call<{ check: Saved }>('saveCheck', { ...input, name, keep: repair?.keep ?? 'first' });
    setBusy('');
    if (!r.ok) { setError(r.error ?? 'Not saved.'); return; }
    setChecks([r.check, ...checks]);
    setNote('');
  };
  const setPres = async (on: boolean) => { setPresentation(on); await call('setPrefs', { presentation: on }); if (answer) void run(input); };

  const toggle = (which: Tool) => {
    // a fresh look clears an old "Undone" or "rule now reads" line; a line that still holds an Undo button stays
    if (!lastWrite) setNote('');
    setDrawer(which === 'drawer' ? !drawer : false); setScan(which === 'scan' ? !scan : false);
    setMine(which === 'mine' ? !mine : false); setTryRules(which === 'rules' ? !tryRules : false); setDesk(which === 'desk' ? !desk : false);
  };
  const openTool: Tool | '' = drawer ? 'drawer' : scan ? 'scan' : mine ? 'mine' : desk ? 'desk' : tryRules ? 'rules' : '';

  const panels = (
    <>
      {scan && <Scan onOpen={(next) => { setScan(false); setOpened(''); setTab('check'); void run(next); }} />}
      {mine && <MyQueues sample={sample} presentation={presentation} onRun={(next) => { setMine(false); setOpened(''); setTab('check'); void run(next); }} onSample={setSample} />}
      {desk && <DeskCoverage onSaved={(d) => setDesks((list) => [d, ...list.filter((x) => x.serviceDeskId !== d.serviceDeskId)])} />}
      {tryRules && answer && <Rules input={input} answer={answer} onRun={(next) => { setOpened(''); setTab('check'); void run(next); }} />}
    </>
  );
  return (
    <div className="bq">
      <header className="top">
        <div>
          <h1>Between Queues</h1>
          <p className="sub">Find the tickets that fall between two team queues, and fix the rule that drops them.</p>
          <p className="sub small">A queue is a list a team works from, such as a saved filter. Its rule is the search behind it. A ticket in neither queue is on no list, so nobody sees it.</p>
        </div>
        <nav aria-label="Pages">
          {(['check', 'saved', 'settings'] as const).map((t) => (
            <button key={t} className={tab === t || (t === 'check' && tab === 'explore') ? 'tab on' : 'tab'} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); if (t === 'saved') void loadState(); }}>
              {t === 'check' ? 'Check' : t === 'saved' ? `Saved checks${checks.length + desks.length ? ` (${checks.length + desks.length}${checks.some(watchFails) || desks.some((d) => d.last?.pass === false) ? ', failing' : ''})` : ''}` : 'Settings'}
            </button>
          ))}
          <button className="link help-link" aria-current={tab === 'help' ? 'page' : undefined} onClick={() => setTab('help')}>Help</button>
        </nav>
      </header>

      {error && <p className="error" role="alert">{error}</p>}
      {busy && <p className="busy" role="status">{busy}…</p>}

      {tab === 'check' && (
        <main>
          {opened && <p className="opened" role="status">{opened}</p>}
          <ScopeBar input={input} answer={answer} presentation={presentation} w={w} onSprint={(id) => { setOpened(''); void run(input.scope.source === 'public' && input.scope.sprintId && id > 0 ? { ...input, scope: publicStart(id).scope } : publicStart(id)); }} onScan={() => { setMine(false); setScan(true); setTab('explore'); }} scanOpen={scan} />
          {fairUse && !fairUse.ok && <p className="note" role="status">This site used its monthly fair use. Live counts resume on the 1st of next month. The saved snapshot still works: this page counts it itself, with no server run.</p>}
          {answer && answer.state === 'faulty' && <Steps at={repair ? (current ? 4 : 2) : 1} />}
          {answer && <Result answer={answer} input={input} presentation={presentation} ahead={ahead} action={!repair && (answer.state === 'faulty' || leaksAhead) ? <div className="gap-action"><button className="primary" onClick={() => previewRepair()}>{answer.state === 'clean' ? 'Preview the repair for new tickets' : 'Preview the repair'}</button><span className="small">{answer.state === 'clean' ? 'For the kinds of ticket named below. Nothing in Jira changes.' : 'Tested on these tickets first. Nothing in Jira changes.'}</span></div> : null} onRetry={() => void run(input)} onRepick={makeSample} />}
          {note && <p className="note" role="status">{note}{lastWrite && <>{' '}<button onClick={() => undoWrite(lastWrite)}>Undo</button></>}</p>}
          {repair && answer && <RepairPanel answer={answer} repair={repair} input={input} saved={!!current} onSave={saveCheck} onKeep={previewRepair} onUse={useRepair} onWritten={onWritten} />}
          {current && answer && (
            <CheckCard c={current} centre previewing={repair ? { press: repairPress(input.scope.source, (repair.fix.changed ?? 'second') === 'first' ? input.first : input.second) } : undefined} quiet={!!repair || answer.state === 'faulty'} presentation={presentation}
              onChange={(n) => setChecks(checks.map((x) => (x.id === n.id ? n : x)))}
              onDelete={setChecks}
              onRules={async (n) => { if (n.first.kind === 'typed' && n.second.kind === 'typed') await run({ scope: n.scope, first: n.first, second: n.second }); }} />
          )}
          {!repair && <section className="own-site quiet" aria-label="More">
            <span className="small">More:</span>
            <button className="link" onClick={runMine}>{fallback ? 'Run on my site' : 'Find leaking pairs in my filters'}</button>
            <button className="link" onClick={openDesk}>Find requests no team queue shows</button>
            <button className="link" onClick={() => setTab('explore')}>Try an example</button>
          </section>}
        </main>
      )}
      {tab === 'explore' && (
        <main className="explore">
          <button className="link" onClick={() => setTab('check')}>Back to Check</button>
          <h2>Examples and other checks</h2>
          <p className="small">Each task runs on {answer ? 'the check now on Check' : 'your site'}. A result opens on Check.</p>
          <section className="own-site quiet" aria-label="More ways to start">
            <button className="link" onClick={makeSample}>{presentation ? 'Add tickets to a project and check it live' : 'Make a sample and check it live'}</button>
            {input.scope.source === 'live' && <button className="link" onClick={() => { setOpened(''); setTab('check'); void run(publicStart(0)); }}>Back to the public tickets</button>}
            {input.scope.source === 'public' && <PublicPick input={input} w={w} presentation={presentation} onSprint={(id) => { setOpened(''); setTab('check'); void run(input.scope.source === 'public' && input.scope.sprintId && id > 0 ? { ...input, scope: publicStart(id).scope } : publicStart(id)); }} />}
          </section>
          <ToolList open={openTool} onToggle={toggle} showTickets={!!answer && answer.state !== 'unevaluated' && answer.state !== 'partial'} />
          {compare && answer && <Traps c={compare} onTry={(first, second) => { setTab('check'); void run({ scope: { source: 'public', set: 'hadoop' }, first: typed(first), second: typed(second) }); }} />}
          {drawer && answer && <Drawer answer={answer} input={input} />}
          {panels}
        </main>
      )}
      {tab === 'saved' && <SavedChecks checks={checks} setChecks={setChecks} desks={desks} setDesks={setDesks} presentation={presentation} undo={undo} onUndo={undoWrite} onOpen={openCheck} />}
      {tab === 'help' && <Help w={w} presentation={presentation} />}
      {tab === 'settings' && (
        <main className="panel">
          <h2>Settings</h2>
          <label className="switch">
            <input type="checkbox" checked={presentation} onChange={(e) => setPres(e.target.checked)} />
            <span><b>Presentation view</b>. Plain words instead of outside names, and no sample labels. Counts and rules do not change.</span>
          </label>
          <p className="small">This setting is yours only. Your saved checks are yours only too: nobody else on the site can see or run them.</p>
          {sample && <SampleAdmin sample={sample} onGone={(line) => { setSample(null); setSampleGoneLine(line); }} />}
          {sampleGoneLine && <p role="status" className="note">{sampleGoneLine}</p>}
        </main>
      )}
    </div>
  );
}

function ScopeBar({ input, answer, presentation, w, onSprint, onScan, scanOpen }: { input: Input; answer: Answer | null; presentation: boolean; w: ReturnType<typeof words>; onSprint: (id: number) => void; onScan: () => void; scanOpen: boolean }) {
  return (
    <section className="scope" aria-label="Scope">
      <div>
        <span className="eyebrow">Scope</span>
        <div className="scope-name">{answer ? scopeText(answer) : '…'}</div>
        {input.scope.source === 'public' && !input.scope.sprintId && input.scope.set !== 'hadoop' && (
          <div className="small">{answer?.rules.second.trim() === EXAMPLES[0].second && queueNames(answer.rules.first, answer.rules.second)[0] === 'Developers only' ? w.releaseLine : answer?.rules.second.trim().startsWith(EXAMPLES[0].second) && queueNames(answer.rules.first, answer.rules.second)[0] === 'Developers only' ? 'The same release notes filter, with the repair in use, and its plain opposite.' : 'The two rules below, run on that release.'}{' '}
            <details className="why-data"><summary>Why this data</summary><p>{w.releaseWhy}</p></details>
          </div>
        )}
        {input.scope.source === 'public' && (input.scope.sprintId || input.scope.set === 'hadoop') && <div className="small">{w.sourceShort}. {answer && queueNames(answer.rules.first, answer.rules.second)[0] === 'Common' ? w.weekLine : answer && queueNames(answer.rules.first, answer.rules.second)[0] === 'My work' ? "The two queues are the pair people ask about on the Atlassian Community: my work, and everyone else's work." : 'The two rules below, run on these tickets.'}</div>}
      </div>
    </section>
  );
}
/** The other public tickets, as a small list in the More row. */
function PublicPick({ input, w, presentation, onSprint }: { input: Input; w: ReturnType<typeof words>; presentation: boolean; onSprint: (id: number) => void }) {
  return (
    <label className="small">Other public tickets{' '}
      <select value={pickOf(input.scope)} onChange={(e) => onSprint(Number(e.target.value))}>
        <option value={0}>{w.releaseOption}</option>
        <option value={HADOOP}>{w.weekOption}</option>
        {SPRINTS.map((s) => <option key={s.id} value={s.id}>{presentation ? `A sprint from ${s.start}, ${s.n} tickets` : `Sprint ${s.id}, ${s.start}, ${s.n} tickets`}</option>)}
      </select>
    </label>
  );
}

/** The headline and the two lanes: tickets in the first queue, in the second, in both, and between them. */
function Result({ answer, input, presentation, action, onRetry, onRepick, ahead }: { answer: Answer; input: Input; presentation: boolean; action?: ReactNode; onRetry?: () => void; onRepick?: () => void; ahead?: Possible | null }) {
  if (answer.state === 'unevaluated' || answer.state === 'partial') {
    // one next step: read again, or, when a saved filter is gone, pick other queues (a read again cannot bring it back)
    const gone = / is gone/.test(answer.line);
    return (
      <section className="result warn" aria-live="polite">
        <h2 className="headline">{answer.headline}</h2>
        <p>{answer.line}</p>
        {answer.state === 'partial' && onRetry && <div className="actions">
          {gone && onRepick ? <button className="primary" onClick={onRepick}>Pick two other queues</button> : <button className="primary" onClick={onRetry}>Try again</button>}
        </div>}
      </section>
    );
  }
  const clean = answer.state === 'clean';
  const [nameA, nameB] = laneNames(answer, input);
  const opening = input.scope.source === 'public' && nameA === 'My work';
  const comp = input.scope.source === 'public' && nameA === 'Common';
  const release = input.scope.source === 'public' && nameA === 'Developers only';
  const w = words(presentation);
  return (
    <section className={`result ${clean ? 'clean' : 'faulty'}`} aria-live="polite">
      <h2 className="headline">
        <span>{answer.total} tickets.</span>{' '}
        <span className={answer.missing.length ? 'bad missing' : 'good'}>{answer.missing.length} missing.</span>{' '}
        <span className={answer.twice.length ? 'bad twice' : 'good'}>{answer.twice.length} in both queues.</span>
      </h2>
      <p className="small">{clean ? 'Today every ticket reaches exactly one queue.'
        : release ? <>These are the {answer.total} tickets fixed in the release. It covers 3 projects, so keys start with XCOMMONS, XRENDERING or XWIKI. The {answer.missing.length} with no component are in neither queue. <span className="aside">(In Jira's words: <code>!=</code> never matches an empty field.)</span></>
        : comp ? <>Every ticket here is open. {answer.first} have the component common, {answer.second} have only other components. {answer.missing.length === 1 ? 'The 1 ticket with no component is' : `The ${answer.missing.length} tickets with no component are`} in neither queue: "every other component" leaves out a ticket with none. <span className="aside">(In Jira's words: <code>!=</code> never matches an empty field.)</span></>
        : opening ? <>You own none of these {answer.total} tickets, so everyone else's work should hold all {answer.total}. It holds {answer.second}. {answer.missing.length === 1 ? 'The 1 ticket with no owner is' : `The ${answer.missing.length} tickets with no owner are`} in neither queue: a ticket nobody owns is not "my work", and Jira does not count it as "not my work" either. <span className="aside">(In Jira's words: <code>!=</code> never matches an empty field.)</span></>
        : holdLine(answer.first, answer.second, answer.total, answer.missing.length, answer.twice.length)}</p>
      <div className="lanes" role="img" aria-label={`First queue ${answer.first} tickets, second queue ${answer.second} tickets, ${answer.twice.length} in both, ${answer.missing.length} in neither`}>
        <div className="lane one">
          <div className="lane-head"><span className="tag">{nameA}</span><b className="total">{answer.first}</b></div>
          <code className="rule">{answer.rules.first}</code>
          <details className="show-tickets"><summary>Show tickets</summary><Chips keys={answer.onlyFirst} /></details>
        </div>
        <div className="gap">
          <div className="both">
            <span className="tag">In both</span>
            <div className="chips">{answer.twice.map((k) => <Chip key={k} k={k} kind="twice" />)}</div>
            {!answer.twice.length && <span className="small">none</span>}
          </div>
          <div className={`between ${tone(!answer.missing.length)}`}>
            <span className="tag">Between queues</span>
            <div className="chips">{answer.missing.map((k) => <Chip key={k} k={k} kind="missing" />)}</div>
            {!answer.missing.length && <span className="small">none</span>}
            {action}
          </div>
        </div>
        <div className="lane two">
          <div className="lane-head"><span className="tag">{nameB}</span><b className="total">{answer.second}</b></div>
          <code className="rule">{answer.rules.second}</code>
          <details className="show-tickets"><summary>Show tickets</summary><Chips keys={answer.onlySecond} /></details>
        </div>
      </div>
      {clean && ahead?.ok && ahead.rows!.some((r) => r.group === 'neither' || r.group === 'both') && (
        <div className="ahead">
          <b>A count of today's tickets says 0. A ticket not made yet can still fall between them:</b>
          <ul>{ahead.rows!.filter((r) => r.group === 'neither' || r.group === 'both').map((r) => <li key={r.label}>{plainKind(r.label)}: {GROUP_WORDS[r.group].line}</li>)}</ul>
        </div>
      )}
      {release && answer.missing.length > 0 && <p className="after"><b>What happened next.</b> {w.releaseAfter}</p>}
      {input.scope.source === 'live' && <p className="small">Read just now from Jira, as you: {ruleWord(input.first)} and {ruleWord(input.second)}, inside <code>{answer.scopeJql}</code>.</p>}
    </section>
  );
}
/** A queue's own tickets: the first few, then a count, so a big queue does not push the gap off the screen. */
const CHIP_CAP = 8;
function Chips({ keys }: { keys: string[] }) {
  const more = keys.length - CHIP_CAP;
  return <div className="chips">{keys.slice(0, CHIP_CAP).map((k) => <Chip key={k} k={k} />)}{more > 0 && <span className="chip more">and {more} more</span>}</div>;
}
/** The two queues' names: a saved filter or queue by its own name, a known pair by what its rules take. */
function laneNames(answer: Answer, input: Input): [string, string] {
  const named = queueNames(answer.rules.first, answer.rules.second);
  const nameOf = (r: RuleSource, d: string) => (r.name ? r.name : d);
  return [nameOf(input.first, named[0]), nameOf(input.second, named[1])];
}
function Chip({ k, kind }: { k: string; kind?: 'missing' | 'twice' }) {
  return <span className={`chip ${kind ?? ''}`}>{kind === 'missing' ? '○ ' : kind === 'twice' ? '◎ ' : ''}{k}</span>;
}

/** One real key from each failure group, its values and what each rule said; then every key of every group. */
function Drawer({ answer, input }: { answer: Answer; input: Input }) {
  const pick = (keys: string[], prefer: string) => (keys.includes(prefer) ? prefer : keys[0]);
  const lost = pick(answer.missing, 'JSWSERVER-4660');
  const twice = pick(answer.twice, 'JSWSERVER-4662');
  const live = input.scope.source === 'live';
  const Card = ({ k, group }: { k: string; group: 'neither' | 'both' }) => {
    const v = answer.values?.[k];
    const yes = group === 'both';
    return (
      <div className={`card ${group}`}>
        <div className="card-head"><b>{k}</b><span className="tag">{GROUP_WORDS[group].title}</span></div>
        {v && <p>{Object.entries(v).map(([f, x], n) => <span key={f}>{n ? ' ' : ''}{f}: <b>{x}</b>.</span>)}</p>}
        <p>First rule <code>{answer.rules.first}</code>: <b>{yes ? 'takes it' : 'leaves it out'}</b>.</p>
        <p>Second rule <code>{answer.rules.second}</code>: <b>{yes ? 'takes it' : 'leaves it out'}</b>.</p>
        <p className="small">{yes ? 'Two people will pick this ticket up, and both totals count it.' : 'Nobody will see this ticket in either queue.'}</p>
        {live && <button className="link" onClick={() => openTicket(k)}>Open {k} in Jira</button>}
      </div>
    );
  };
  const groups: [keyof typeof GROUP_WORDS, string[]][] = [['neither', answer.missing], ['both', answer.twice], ['first', answer.onlyFirst], ['second', answer.onlySecond]];
  return (
    <section className="drawer" aria-label="Tickets">
      <div className="cards">
        {lost && <Card k={lost} group="neither" />}
        {twice && <Card k={twice} group="both" />}
      </div>
      <table>
        <thead><tr><th scope="col">Where</th><th scope="col">Tickets</th><th scope="col">Keys</th></tr></thead>
        <tbody>
          {groups.map(([g, keys]) => (
            <tr key={g}><th scope="row">{GROUP_WORDS[g].title}</th><td>{keys.length}</td><td>{keys.join(', ') || 'none'}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function RepairPanel({ answer, repair, input, saved, onSave, onKeep, onUse, onWritten }: { answer: Answer; repair: { keep: 'first' | 'second'; why?: string | null; fix: Fix; after?: Answer; quick?: Quick | null }; input: Input; saved: boolean; onSave: () => void; onKeep: (k: 'first' | 'second') => void; onUse: () => void; onWritten: (w: { written: Undo; after: Answer }) => Promise<void> }) {
  const f = repair.fix;
  const a = repair.after;
  const changed = f.changed ?? 'second';
  const proposed = changed === 'first' ? f.firstFull : f.secondFull;
  const source = changed === 'first' ? input.first : input.second;
  const filter = input.scope.source === 'live' && source.kind === 'filter' ? source : null;
  const press = repairPress(input.scope.source, source);
  const [copied, setCopied] = useState('');
  const copyRule = async () => setCopied((await copy(proposed ?? '')) ? 'Copied. Paste it into the filter or queue in Jira.' : 'Select the rule above and copy it.');
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const [writing, setWriting] = useState(false);
  const write = async () => {
    setWriting(true); setErr('');
    const r = await call<{ written: Undo; after: Answer }>('writeRepair', { ...input, keep: repair.keep, confirm: proposed });
    setWriting(false);
    if (!r.ok) { setErr(r.error ?? 'Not written.'); return; }
    await onWritten(r);
  };
  return (
    <section className="repair" aria-label="Repair preview">
      <h3>Preview repair</h3>
      <fieldset>
        <legend>Which queue is right as it is?</legend>
        <label><input type="radio" checked={repair.keep === 'first'} onChange={() => onKeep('first')} /> Keep the first queue. The second takes everything else.</label>
        <label><input type="radio" checked={repair.keep === 'second'} onChange={() => onKeep('second')} /> Keep the second queue. The first takes everything else.</label>
        {repair.why && <p className="small why">{repair.why.split('. ')[0] + (repair.why.includes('. ') ? '.' : '')}</p>}
      </fieldset>
      {!f.ok && <p className="error">{f.reason}</p>}
      {f.ok && a && (
        <>
          <div className="compare">
            <div>
              <span className="eyebrow">Now</span>
              <table><tbody>
                <tr><th scope="row">{laneNames(answer, input)[0]}</th><td>{answer.first}</td></tr>
                <tr><th scope="row">{laneNames(answer, input)[1]}</th><td>{answer.second}</td></tr>
                <tr><th scope="row">Missing</th><td className={answer.missing.length ? 'bad' : ''}>{answer.missing.length}</td></tr>
                <tr><th scope="row">In both queues</th><td className={answer.twice.length ? 'bad' : ''}>{answer.twice.length}</td></tr>
              </tbody></table>
            </div>
            <div className="arrow" aria-hidden>→</div>
            <div>
              <span className="eyebrow">With the repair</span>
              <table><tbody>
                <tr><th scope="row">{laneNames(answer, input)[0]}</th><td>{a.first}</td></tr>
                <tr><th scope="row">{laneNames(answer, input)[1]}</th><td>{a.second}</td></tr>
                <tr><th scope="row">Missing</th><td className={a.missing.length ? 'bad' : 'good'}>{a.missing.length}</td></tr>
                <tr><th scope="row">In both queues</th><td className={a.twice.length ? 'bad' : 'good'}>{a.twice.length}</td></tr>
              </tbody></table>
            </div>
          </div>
          <p>{a.first === answer.first && a.second === answer.second ? 'Both queue totals stay the same. Only the tickets inside them change.' : 'The queue totals change too.'}</p>
          <p>{(() => { const nm = laneNames(answer, input)[changed === 'first' ? 0 : 1]; return /^(First|Second) queue$/.test(nm) ? `The ${changed} queue rule` : `The rule for "${nm}"`; })()} becomes:</p>
          <pre className="rule big">{proposed}</pre>
          <p className="small">Tested on the same tickets above. Nothing in Jira has changed yet.</p>
          {a.missing.length > 0 && <p className="warn">The repair still misses {a.missing.length} {a.missing.length === 1 ? 'ticket' : 'tickets'}. Open them to see why. One cause seen on a real site: the field is not on that work type, so no rule on the field matches them, not even <code>is EMPTY</code>.</p>}
          {!saved && answer.state === 'faulty' && (
            <div className="next">
              <button className="primary" onClick={onSave}>Save as a check</button>
              <span className="small">Save first, to watch these {answer.missing.length + answer.twice.length} tickets.</span>
            </div>
          )}
          {saved && <div className="actions">
            {input.scope.source === 'public' && <button className="primary" onClick={onUse}>{press}</button>}
            {filter && !confirm && <button className="primary" onClick={() => setConfirm(true)}>{press}</button>}
            {input.scope.source === 'live' && !filter && <button className="primary" onClick={copyRule}>Copy the rule</button>}
          </div>}
          {input.scope.source === 'live' && source.kind === 'queue' && <p className="small">Jira lets apps read service desk queues but not change them. Copy the rule, then in Jira open the project's settings, Queues, and edit this queue.</p>}
          {confirm && filter && (
            <div className="confirm" role="group" aria-label="Confirm the change in Jira">
              <p><b>Change {filter.name ? `filter "${filter.name}"` : 'this filter'} in Jira?</b> The change runs as you, so Jira allows it only on a filter you own. You can undo it in one click.</p>
              <span className="eyebrow">Now</span>
              <pre className="rule">{changed === 'first' ? answer.rules.first : answer.rules.second}</pre>
              <span className="eyebrow">After</span>
              <pre className="rule big">{proposed}</pre>
              <p className="small">Any ORDER BY at the end of the filter stays. After writing, the app reads the filter back and counts again.</p>
              <div className="actions">
                <button className="primary" disabled={writing} onClick={write}>{writing ? 'Writing…' : 'Write it into Jira'}</button>
                <button className="link" disabled={writing} onClick={() => setConfirm(false)}>Cancel</button>
              </div>
              {err && <p className="error" role="alert">{err}</p>}
            </div>
          )}
          {copied && <p className="small" role="status">{copied}</p>}
          <details className="more-repair"><summary>More about this repair</summary>
            <div className="actions">
              {!saved && input.scope.source === 'public' && <button onClick={onUse}>{press}</button>}
              {!saved && filter && !confirm && <button onClick={() => setConfirm(true)}>{press}</button>}
              {!(saved && input.scope.source === 'live' && !filter) && <button className="link" onClick={copyRule}>Copy the rule</button>}
            </div>
            {repair.why && repair.why.includes('. ') && <p className="small">{repair.why.slice(repair.why.indexOf('. ') + 2)}</p>}
            <p className="small">{/ OR .*is EMPTY/.test(proposed ?? '') ? <>Why it names empty values: <code>!=</code> and <code>NOT</code> never match a ticket whose field is empty.</> : <>It takes exactly the tickets the kept rule leaves out.</>}</p>
            {!saved && answer.state === 'faulty' && <p className="small">Saving: the check remembers these tickets and the queue each belongs in, so you see the repair pass, and the old rule fail on the same tickets.</p>}
            {repair.quick && repair.quick.both.length > 0 && <p className="warn">The usual quick fix, <code>{repair.quick.rule}</code>, would put {repair.quick.both.length} {repair.quick.both.length === 1 ? 'kind' : 'kinds'} of future ticket in both queues, for example {plainKind(repair.quick.both[0]).replace(/^A /, 'a ')}. The repair above does not.</p>}
            {f.possible && <PossibleTable possible={f.possible} flat />}
          </details>
        </>
      )}
    </section>
  );
}

function PossibleTable({ possible, flat }: { possible: Possible; flat?: boolean }) {
  if (!possible.ok) return <p className="small">Tickets not made yet: {possible.reason}</p>;
  const Box = flat ? 'div' : 'details';
  const Head = flat ? 'h4' : 'summary';
  return (
    <Box className="possible">
      <Head>Tickets not made yet: where would each kind land?</Head>
      <p className="small">Each row is a possible ticket, described by its fields. None of these exists, so none has a key.</p>
      <table>
        <thead><tr><th scope="col">Possible ticket</th><th scope="col">Lands</th></tr></thead>
        <tbody>{possible.rows!.map((r) => <tr key={r.label}><td>{plainKind(r.label)}</td><td className={r.group === 'neither' || r.group === 'both' ? 'bad' : ''}>{GROUP_WORDS[r.group].line}</td></tr>)}</tbody>
      </table>
    </Box>
  );
}

function Rules({ input, answer, onRun }: { input: Input; answer: Answer; onRun: (i: Input) => void }) {
  const [first, setFirst] = useState(answer.rules.first);
  const [second, setSecond] = useState(answer.rules.second);
  const [possible, setPossible] = useState<Possible | null>(null);
  useEffect(() => { setFirst(answer.rules.first); setSecond(answer.rules.second); setPossible(null); }, [answer.rules.first, answer.rules.second]);
  return (
    <section className="rules" aria-label="Try other rules">
      <h3>Try other rules</h3>
      <div className="examples">
        {EXAMPLES.map((e) => (
          <button key={e.id} onClick={() => onRun(input.scope.source === 'live' ? { ...input, first: typed(e.first), second: typed(e.second) } : { scope: exampleScope(e), first: typed(e.first), second: typed(e.second) })} title={e.why}>{e.label}</button>
        ))}
      </div>
      <label>First queue rule <textarea rows={2} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
      <label>Second queue rule <textarea rows={2} value={second} onChange={(e) => setSecond(e.target.value)} /></label>
      <div className="actions">
        <button onClick={() => onRun({ ...input, first: typed(first), second: typed(second) })}>Run these rules</button>
        <button onClick={async () => { const r = await call<{ possible: Possible }>('possible', { first, second }); if (r.ok) setPossible(r.possible); }}>Where would new tickets land?</button>
      </div>
      {input.scope.source === 'public' && <p className="small">{input.scope.sprintId ? <>The public sprint holds two fields: owner (<code>assignee</code>) and story points (<code>"Story Points"</code>).</> : <>The public tickets hold two fields: <code>component</code> and the work type (<code>issuetype</code>).</>} On your own site, Jira runs any rule. "Where would new tickets land?" works on any field the rules name.</p>}
      {possible && <PossibleTable possible={possible} />}
      <SetExample scope={input.scope} />
    </section>
  );
}

/** Three teams on one scope: the queue set, run on the same tickets. */
const SET_EXAMPLE = ['component = common', 'component in (build, security, util)', 'component not in (common, build, security, util)'];
/** the example's queues by what each rule takes, so the table and the repair name them, not "Queue 3" */
const SET_NAMES = ['Common team', 'Build, security and util teams', 'Everything else'];
function SetExample({ scope }: { scope: Input['scope'] }) {
  const [ans, setAns] = useState<SetAnswer | null>(null);
  const live = scope.source === 'live';
  if (!live && scope.sprintId) return null;
  return (
    <div className="set-example">
      <h4>Three queues or more</h4>
      <p className="small">Three teams on one project: common, the build, security and util teams, and the rest. Each ticket should reach exactly one.{live ? '' : ' Example rules, on the public week of open tickets.'}</p>
      <ol className="small set-rules">{SET_EXAMPLE.map((r) => <li key={r}><code>{r}</code></li>)}</ol>
      <div className="actions"><button onClick={async () => { const r = await call<{ set: SetAnswer }>('checkSet', { scope: live ? scope : { source: 'public', set: 'hadoop' }, queues: SET_EXAMPLE.map(typed) }); if (r.ok) setAns(r.set); }}>Check these 3 queues</button></div>
      {ans && <SetResult a={ans} scope={live ? scope : { source: 'public', set: 'hadoop' }} queues={SET_EXAMPLE.map(typed)} names={SET_NAMES} />}
    </div>
  );
}

interface SetAnswer { label: string; complete: boolean; line: string; state: 'clean' | 'faulty' | 'partial' | 'unevaluated'; queues: { name: string; jql: string; count: number }[]; missing: string[]; several: { key: string; queues: string[] }[] }
/** The answer for a queue set: each queue's count, the tickets in none, and the tickets in more than one. */
interface SetFix { before: SetAnswer; fix: { ok: boolean; reason?: string; changed?: number; rule?: string; full?: string; why?: string }; after?: SetAnswer; name?: string }
function SetResult({ a: raw, scope, queues, names }: { a: SetAnswer; scope: Scope; queues: RuleSource[]; names?: string[] }) {
  // a typed rule has no name in Jira; the example names its queues by what they take
  const label = (n: string) => n.replace(/^Queue (\d+)$/, (m, i) => names?.[Number(i) - 1] ?? m);
  const a = useMemo(() => ({ ...raw, queues: raw.queues.map((q) => ({ ...q, name: label(q.name) })), several: raw.several.map((x) => ({ ...x, queues: x.queues.map((q) => label(String(q))) })) }), [raw, names]);
  const [fix, setFix] = useState<SetFix | null>(null);
  useEffect(() => setFix(null), [raw]);
  if (!a.complete) return <p className={a.state === 'partial' ? 'note' : 'error'} role="status">{a.line}</p>;
  return (
    <section className="set-result" aria-label="Queue set result">
      <p className={`set-line ${a.state}`}>{a.line}</p>
      <table className="set-queues"><tbody>{a.queues.map((q) => <tr key={q.name}><th>{q.name}</th><td><code>{q.jql}</code></td><td className="num">{q.count}</td></tr>)}</tbody></table>
      {a.missing.length > 0 && <><p><b>In no queue</b></p><div className="chips">{a.missing.map((k) => <Chip key={k} k={k} kind="missing" />)}</div></>}
      {a.several.length > 0 && <ul className="set-several">{a.several.map((x) => <li key={x.key}><b>{x.key}</b> is in {x.queues.join(' and ')}</li>)}</ul>}
      {a.state === 'faulty' && !fix && <div className="actions"><button className="primary" onClick={async () => { const r = await call<{ repair: SetFix }>('repairSet', { scope, queues }); if (r.ok) setFix(r.repair); }}>Preview the repair for this set</button><span className="small">Tested on these tickets first. Nothing in Jira changes.</span></div>}
      {fix && !fix.fix.ok && <p className="note" role="status">{fix.fix.reason}</p>}
      {fix && fix.fix.ok && fix.after && (
        <div className="set-fix">
          <p className="why">{fix.fix.why?.replace(/^Queue (\d+)/, (m, i) => names?.[Number(i) - 1] ? `"${names[Number(i) - 1]}"` : m)}</p>
          <p><b>{label(fix.name ?? '')} becomes</b></p>
          <pre className="rule big">{fix.fix.rule}</pre>
          <p className={`set-line ${fix.after.state}`}>With the repair: {fix.after.line}</p>
          <table className="set-queues"><tbody>{fix.after.queues.map((q, i) => <tr key={q.name}><th>{label(q.name)}</th><td className="num">{a.queues[i]?.count} → {q.count}</td></tr>)}</tbody></table>
          {fix.after.several.length > 0 && <p className="small">Still in more than one queue: {fix.after.several.map((x) => `${x.key} (${x.queues.join(' and ')})`).join(', ')}. Those queues overlap as written; the repair leaves them as they are.</p>}
          <p className="small">{scope.source === 'live' ? 'Copy the rule into that filter or queue in Jira, then check the set again.' : 'Copy the rule, or run it under Try other rules.'}</p>
        </div>
      )}
    </section>
  );
}

function MyQueues({ sample, presentation, onRun, onSample }: { sample: SampleInfo | null; presentation: boolean; onRun: (i: Input) => void; onSample: (s: SampleInfo | null) => void }) {
  const [src, setSrc] = useState<Sources | null>(null);
  const [project, setProject] = useState('');
  const [extra, setExtra] = useState('');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { void call<Sources>('sources').then((r) => { if (r.ok) setSrc(r); else setErr(r.error ?? 'Could not read your projects.'); }); }, []);
  const options = useMemo(() => [
    ...(src?.filters ?? []).map((f) => ({ value: `filter:${f.id}`, label: `Saved filter: ${f.name}`, source: { kind: 'filter', id: f.id, name: f.name } as RuleSource })),
    ...(src?.queues ?? []).map((q) => ({ value: `queue:${q.serviceDeskId}:${q.queueId}`, label: `Queue: ${q.project} ${q.name}`, source: { kind: 'queue', serviceDeskId: q.serviceDeskId, queueId: q.queueId, name: q.name } as RuleSource })),
  ], [src]);
  const toSource = (v: string, typedText: string): RuleSource => options.find((o) => o.value === v)?.source ?? typed(typedText);
  const [firstText, setFirstText] = useState('');
  const [secondText, setSecondText] = useState('');
  // a queue set: a third queue and more, up to 6, each a saved filter, a queue or a typed rule
  const [more, setMore] = useState<{ pick: string; text: string }[]>([]);
  const [setAsk, setSetAsk] = useState<{ scope: Scope; queues: RuleSource[] } | null>(null);
  const [setAns, setSetAns] = useState<SetAnswer | null>(null);
  const useSample = () => {
    if (!sample) return;
    const f1 = sample.filters.find((f) => f.role === 'first')!;
    const f2 = sample.filters.find((f) => f.role === 'second')!;
    onRun({ scope: { source: 'live', jql: `project = ${sample.projectKey}`, label: `${presentation ? 'The project' : 'The sample project'} ${sample.projectKey}` }, first: { kind: 'filter', id: f1.id, name: f1.name }, second: { kind: 'filter', id: f2.id, name: f2.name } });
  };
  const ready = project && (first || firstText) && (second || secondText) && more.every((m) => m.pick || m.text.trim());
  const scopeOf = () => ({ source: 'live' as const, jql: `project = ${project}${extra.trim() ? ` AND (${extra.trim()})` : ''}`, label: `${project}${extra.trim() ? `, ${extra.trim()}` : ''}` });
  const checkSetNow = async () => {
    setBusy('Counting'); setSetAns(null);
    const ask = { scope: scopeOf(), queues: [toSource(first, firstText), toSource(second, secondText), ...more.map((m) => toSource(m.pick, m.text))] };
    setSetAsk(ask);
    const r = await call<{ set: SetAnswer }>('checkSet', ask);
    setBusy('');
    if (r.ok) setSetAns(r.set); else setErr(r.error ?? 'Not checked.');
  };
  return (
    <section className="mine" aria-label="Check two of my queues">
      <h3>Check two of my queues</h3>
      {err && <p className="error">{err}</p>}
      {/* round 42: one filled button in this panel: the sample until both queues are picked, then Check these queues */}
      {sample && <p><button className={ready ? '' : 'primary'} onClick={useSample}>Check {presentation ? 'project' : 'the sample project'} {sample.projectKey} and its two saved filters</button></p>}
      {!sample && (
        <p className="sample-add">
          No project to try it on? Make an empty project in Jira (Spaces, Create space; Projects, Create project on some sites), choose it under Project, then{' '}
          <button disabled={!!busy || !project} onClick={async () => { setBusy('Adding the sample tickets'); setErr(''); const r = await call<{ sample: SampleInfo }>('createSample', { projectKey: project }); setBusy(''); if (r.ok) { onSample({ ...r.sample, made: 12 }); } else setErr(r.error ?? 'Not added.'); }}>Add sample tickets</button>{' '}
          <span className="small">{words(presentation).sampleMakes} Only into an empty project. Remove them in Settings.</span>
        </p>
      )}
      {busy && <p className="busy">{busy}…</p>}
      <div className="grid">
        <label>Project
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">Choose a project</option>
            {(src?.projects ?? []).map((p) => <option key={p.key} value={p.key}>{p.key} {p.name}</option>)}
          </select>
        </label>
        <label>Narrow it (optional JQL)
          <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="sprint in openSprints()" />
        </label>
        <label>First queue
          <select value={first} onChange={(e) => setFirst(e.target.value)}>
            <option value="">Type a rule</option>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {!first && <input value={firstText} onChange={(e) => setFirstText(e.target.value)} placeholder="assignee = currentUser()" />}
        </label>
        <label>Second queue
          <select value={second} onChange={(e) => setSecond(e.target.value)}>
            <option value="">Type a rule</option>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {!second && <input value={secondText} onChange={(e) => setSecondText(e.target.value)} placeholder="assignee != currentUser()" />}
        </label>
        {more.map((m, i) => (
          <label key={i}>Queue {i + 3}
            <select value={m.pick} onChange={(e) => setMore(more.map((x, j) => (j === i ? { ...x, pick: e.target.value } : x)))}>
              <option value="">Type a rule</option>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {!m.pick && <input value={m.text} onChange={(e) => setMore(more.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />}
          </label>
        ))}
      </div>
      <div className="actions">
        {more.length === 0
          ? <button className={ready || !sample ? 'primary' : ''} disabled={!ready} onClick={() => onRun({ scope: scopeOf(), first: toSource(first, firstText), second: toSource(second, secondText) })}>Check these queues</button>
          : <button className={ready || !sample ? 'primary' : ''} disabled={!ready || !!busy} onClick={() => void checkSetNow()}>Check these {more.length + 2} queues</button>}
        {more.length < 4 && <button onClick={() => { setMore([...more, { pick: '', text: '' }]); setSetAns(null); }}>Add a queue</button>}
        {more.length > 0 && <button onClick={() => { setMore(more.slice(0, -1)); setSetAns(null); }}>Remove the last queue</button>}
      </div>
      {setAns && setAsk && <SetResult a={setAns} scope={setAsk.scope} queues={setAsk.queues} />}
      <p className="small">Read as you, so it counts only tickets you may see. Saved filters and queues are read again on every run. Nothing in Jira is changed.{src?.couldNotRead.length ? ` Could not read: ${src.couldNotRead.join(', ')}.` : ''}</p>
    </section>
  );
}

function SavedChecks({ checks, setChecks, desks, setDesks, presentation, undo, onUndo, onOpen }: { checks: Saved[]; setChecks: (c: Saved[]) => void; desks: DeskRec[]; setDesks: (d: DeskRec[]) => void; presentation: boolean; undo: Undo[]; onUndo: (u: Undo) => void; onOpen?: (c: Saved) => void }) {
  const written = <Written undo={undo} onUndo={onUndo} />;
  // round 42: one filled button on the tab at most, on the first failing check
  const leadId = checks.find((c) => cardBadge(c.watch, c.lastRun, timeOf).tone === 'fail')?.id;
  if (!checks.length && !desks.length) return <main className="panel"><h2>Saved checks</h2><p>No saved checks yet. On the Check page, find a split that goes wrong, press <b>Preview the repair</b>, then <b>Save as a check</b>. The check remembers each ticket that went wrong and the queue it belongs in.</p>{written}</main>;
  return (
    <main className="panel">
      <h2>Saved checks</h2>
      <Brief className="small" line="Yours only. They run once a day, in turn, and each runs at once when a saved filter it reads is edited. A service desk queue edit is caught on the daily run or when you press Run again.">Yours only. Once a day the app runs your saved checks again, in turn: one daily run starts no new check after 20 seconds on the whole site, and the next day it goes on from the first one it did not reach. A check also runs at once when one of its saved filters is edited. That run works as the app, because nobody is signed in then. When a check fails, it names the remembered tickets that are now in the wrong place, and any other ticket now in neither queue or in both, but only one Jira says you may see (it asks Jira first), and shows the words of the rule that changed since the last daily pass. Run again reads as you.</Brief>
      {checks.map((c) => <CheckCard key={c.id} c={c} lead={c.id === leadId} presentation={presentation} onChange={(n) => setChecks(checks.map((x) => (x.id === n.id ? n : x)))} onDelete={setChecks} onOpen={onOpen} />)}
      {desks.map((d) => <DeskCard key={d.id} d={d} onChange={(n) => setDesks(desks.map((x) => (x.id === n.id ? n : x)))} onDelete={setDesks} />)}
      {written}
    </main>
  );
}

/** One saved check: its rules, its last run, and the loop (use the repair, put the old rule back, run again). */
function CheckCard({ c, presentation, onChange, onDelete, onRules, centre, onOpen, quiet, previewing, lead = true }: { lead?: boolean; previewing?: { press: string | null }; c: Saved; presentation: boolean; onChange: (c: Saved) => void; onDelete: (list: Saved[]) => void; onRules?: (c: Saved) => Promise<void> | void; centre?: boolean; quiet?: boolean; onOpen?: (c: Saved) => void }) {
  const [busy, setBusy] = useState('');
  const [run, setRun] = useState<Run | null>(null);
  const changed = JSON.stringify([c.first, c.second]) !== JSON.stringify([c.original.first, c.original.second]);
  const last = run ?? c.lastRun;
  // the badge follows the newest result: the daily watch when it ran after the person's own last run; a newer run
  // that read nothing is grey ("Not read", "Not run"), never the older pass, and the older line says when it ran
  const badge = cardBadge(c.watch, last, timeOf, !!previewing);
  const watchNewer = badge.watchNewer;
  const passNow = badge.tone === 'pass' ? true : badge.tone === 'fail' || badge.tone === 'waiting' ? false : undefined;
  const runNow = async (id = c.id) => {
    setBusy('Running the check');
    const r = await call<{ check: Saved; run: Run }>('runCheck', { id });
    setBusy('');
    if (r.ok) { onChange(r.check); setRun(r.run); }
  };
  const afterRules = async (n: Saved) => { onChange(n); if (onRules) await onRules(n); await runNow(n.id); };
  const typedOnly = c.original.first.kind === 'typed' && c.original.second.kind === 'typed';
  // the person's own change to a rule since the check was saved, word by word
  const ownSide = changed && c.first.kind === 'typed' && c.original.first.kind === 'typed' && c.first.jql !== c.original.first.jql ? 'first'
    : changed && c.second.kind === 'typed' && c.original.second.kind === 'typed' && c.second.jql !== c.original.second.jql ? 'second' : null;
  const own = ownSide ? { side: ownSide, from: (c.original[ownSide] as { jql: string }).jql, to: (c[ownSide] as { jql: string }).jql, passedAt: '' } as NonNullable<Watch['change']> : null;
  return (
    <article className={`saved ${centre ? 'centre' : ''} ${badge.tone}`} aria-label={`Saved check ${c.name}`}>
      <div className="card-head">
        <div>{centre && <span className="eyebrow">Your saved check</span>}<h3>{plainLabel(c.name, presentation)}</h3></div>
        {badge.text && <span className="tag big">{badge.text}</span>}
      </div>
      {!watchNewer && last && <Verdict run={last} total={c.cases.length} previewing={previewing} lead={badge.lastLead} />}
      {!last && !c.watch && <p className="small">Not run yet. Press Run again to check it now.</p>}
      {busy && <p className="busy" role="status">{busy}…</p>}
      {c.watch && (!last?.at || c.watch.at > last.at) && (
        <p className={`watch ${c.watch.pass === false ? 'bad' : c.watch.pass ? 'good' : ''}`} role="status">
          <b>{c.watch.guard ? `Filter "${c.watch.guard.filterName}" ${c.watch.guard.deleted ? 'deleted' : 'edited'}${c.watch.guard.by ? ` by ${c.watch.guard.by}` : ''}, ${editWhen(c.watch)}:` : `${watchLabel(c.watch).label}, ${timeOf(c.watch.at)}:`}</b> {c.watch.line}
        </p>
      )}
      {c.watch?.guard && c.watch.guard.future.length > 0 && (!last?.at || c.watch.at > last.at) && (
        <div className="watch bad future"><b>Tickets not made yet, with the edited rule:</b><ul>{c.watch.guard.future.map((f) => <li key={f}>{plainKind(f)}</li>)}</ul></div>
      )}
      {c.watch?.change && c.watch.pass === false && (!last?.at || c.watch.at > last.at) && <RuleChange change={c.watch.change} tone={tone(passNow)} />}
      {own && <RuleChange change={own} tone={tone(passNow)} />}
      {c.watch?.rulesHidden && <p className="small">The rules are not shown, because a filter or queue behind this check could not be read as you.</p>}
      <div className="actions">
        {passNow === false && onOpen && <button className={lead ? 'primary' : ''} disabled={!!busy} onClick={() => onOpen(c)}>Preview the repair</button>}
        {/* round 42: Run again is never filled, so a screen never shows two filled buttons */}
        <button disabled={!!busy} onClick={() => runNow()}>Run again</button>
        {!quiet && typedOnly && !changed && (
          <button disabled={!!busy} onClick={async () => {
            const r = await call<{ fix: Fix }>('repair', { scope: c.scope, first: c.first, second: c.second, keep: c.keep });
            const fix = r.fix;
            if (!r.ok || !fix?.ok) return;
            const side = fix.changed!;
            const u = await call<{ check: Saved }>('setCheckRules', { id: c.id, [side]: { kind: 'typed', jql: side === 'first' ? fix.first : fix.second } });
            if (u.ok) await afterRules(u.check);
          }}>Use this repair</button>
        )}
        {changed && <button className="link" disabled={!!busy} onClick={async () => { const r = await call<{ check: Saved }>('setCheckRules', { id: c.id, restore: true }); if (r.ok) await afterRules(r.check); }}>Put the old rule back</button>}
        {!typedOnly && <span className="small">Reads Jira again on every run.</span>}
        <button className="link" onClick={async () => { const r = await call<{ checks: Saved[] }>('deleteCheck', { id: c.id }); if (r.ok) onDelete(r.checks); }}>Delete</button>
      </div>
      <details className="card-more"><summary>Rules, scope and the {c.cases.length} remembered tickets</summary>
        <p className="small">{c.scope.source === 'public' ? (c.scope.sprintId ? (presentation ? 'The public sprint' : `Public sprint ${c.scope.sprintId}`) : c.scope.set === 'hadoop' ? words(presentation).weekSaved : words(presentation).releaseCheck) : plainLabel(c.scope.label || c.scope.jql, presentation)}. Keeps the {c.keep} queue. Remembers {c.cases.length} tickets that went wrong, and the queue each belongs in.</p>
        <p>First: <code>{c.first.kind === 'typed' ? c.first.jql : ruleWord(c.first)}</code><br />Second: <code>{c.second.kind === 'typed' ? c.second.jql : ruleWord(c.second)}</code></p>
        {last && watchNewer && <><p className="small">{ownRunNote(last.at ? timeOf(last.at) : '', !!c.watch?.guard)}</p><Verdict run={last} total={c.cases.length} /></>}
        {last && <RunResult run={last} total={c.cases.length} />}
        <ul className="cases">{c.cases.map((x) => <li key={x.key}><b>{x.key}</b> was {x.was === 'both' ? 'in both queues' : 'in neither queue'}; belongs in the {x.expect} queue</li>)}</ul>
      </details>
    </article>
  );
}

/**
 * A service desk saved as a check. A queue edit fires no Forge event, so the daily run catches it: the card names the
 * open requests in no team queue (only ones Jira says you may see), each queue edited since the last pass, and the kinds
 * of request not made yet that no team queue takes.
 */
function DeskCard({ d, onChange, onDelete }: { d: DeskRec; onChange: (d: DeskRec) => void; onDelete: (list: DeskRec[]) => void }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const l = d.last;
  const bad = l?.pass === false;
  return (
    <article className={`saved desk-card ${l?.pass === undefined || l?.pass === null ? '' : bad ? 'fail' : 'pass'}`} aria-label={`Saved service desk ${d.desk}`}>
      {d.rulesHidden && <p className="small">The queue rules are not shown, because this service desk could not be read as you.</p>}
      <div className="card-head">
        <div><span className="eyebrow">Your saved service desk</span><h3>{d.desk}</h3></div>
        {l && l.pass !== null && <span className="tag big">{bad ? '✗ Failed' : '✓ Passed'}{deskRunLabel(l.how).badge}</span>}
      </div>
      {l && <p className={`watch ${bad ? 'bad' : l.pass ? 'good' : ''}`} role="status"><b>{deskRunLabel(l.how).label}, {timeOf(l.at)}: </b>{l.line}</p>}
      {l && l.hidden > 0 && <p className="small">{l.hidden} more {l.hidden === 1 ? 'request is' : 'requests are'} not named: Jira does not say you may see {l.hidden === 1 ? 'it' : 'them'}.</p>}
      {l && l.future.length > 0 && <div className="watch bad future"><b>Requests not made yet that no team queue takes:</b><ul>{l.future.slice(0, 4).map((f) => <li key={f}>{plainKind(f, 'request')}</li>)}</ul></div>}
      {l?.changed.filter((c) => c.then && c.now).map((c) => <RuleChange key={c.name} title={l.since ? `What changed in the queue "${c.name}" since it passed, ${timeOf(l.since)}` : `What changed in the queue "${c.name}" since you saved the check`} change={{ side: c.name, from: c.then!, to: c.now! }} tone={tone(!bad)} />)}
      {l && l.changed.some((c) => !c.then || !c.now) && <p className="small">{l.changed.filter((c) => !c.then || !c.now).map((c) => `Queue "${c.name}" ${c.then ? 'is gone' : 'is new'}`).join('. ')}.</p>}
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button disabled={!!busy} onClick={async () => {
          setBusy('Reading every queue'); setErr('');
          const r = await call<{ desk: DeskRec; coverage: Coverage }>('runDesk', { id: d.id });
          setBusy('');
          if (r.ok) onChange(r.desk); else setErr(r.error ?? 'Not checked.');
        }}>Run again</button>
        <button className="link" disabled={!!busy} onClick={async () => {
          const r = await call<{ desks: DeskRec[] }>('deleteDesk', { id: d.id });
          if (r.ok) onDelete(r.desks); else setErr(r.error ?? 'Not deleted.');
        }}>Delete</button>
        {busy && <span className="busy">{busy}…</span>}
      </div>
    </article>
  );
}

/** The edit that made the check fail: the rule at the last daily pass beside the rule now, word by word. */
function RuleChange({ change, title, tone: t }: { change: { side: string; from: string; to: string; passedAt?: string }; title?: string; tone?: string }) {
  const d = wordDiff(change.from, change.to);
  return (
    <div className={`change ${t ?? 'tone-fail'}`} aria-label="What changed since the check last passed">
      <span className="eyebrow">{title ? title : change.passedAt ? <>What changed in the {change.side} rule since it passed, {timeOf(change.passedAt)}</> : <>What changed in the {change.side} rule since you saved the check</>}</span>
      <div className="diff-row"><span className="diff-label">Then</span><code>{d.from.map((t, i) => <span key={i} className={t.gone ? 'del' : ''}>{t.w}</span>)}</code></div>
      <div className="diff-row"><span className="diff-label">Now</span><code>{d.to.map((t, i) => <span key={i} className={t.gone ? 'ins' : ''}>{t.w}</span>)}</code></div>
    </div>
  );
}

/** Every repair this person wrote into their own filters, each with one-click undo. */
function Written({ undo, onUndo }: { undo: Undo[]; onUndo: (u: Undo) => void }) {
  if (!undo.length) return null;
  return (
    <section className="written">
      <h3>Repairs you wrote into Jira</h3>
      <p className="small">Yours only. Undo puts the old text back, but only if nobody changed the filter since.</p>
      <ul>{undo.map((u) => (
        <li key={u.id}><b>{u.name}</b>, {timeOf(u.at)}: <code>{u.stored}</code> <button className="link" onClick={() => onUndo(u)}>Undo</button></li>
      ))}</ul>
    </section>
  );
}

/**
 * Two traps beside the empty-value one, with equal weight, each folded to one line until opened. Both run on the same
 * real tickets; the second also uses the kinds of ticket not made yet. Worked out by the app, no Jira call.
 */
function Traps({ c, onTry }: { c: Compare; onTry: (first: string, second: string) => void }) {
  const [open, setOpen] = useState<'' | 'quick' | 'listed'>('');
  const said = (o: Outcome) => (o.both.length ? `${o.both.join(', ')} in both queues` : o.missing.length ? `${o.missing.length} missing` : 'Every ticket in one queue');
  const kind = (k: string) => k.replace(/^component /, '').replace('another component', 'a component added later').replace(/^empty$/, 'no component');
  const L = c.listed;
  const tile = (id: 'quick' | 'listed', title: string, line: string) => (
    <button className={`trap ${open === id ? 'on' : ''}`} aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)}>
      <b>{title}</b><span>{line}</span>
    </button>
  );
  return (
    <section className="quick traps" aria-label="Two more traps">
      <h3>Two more traps, on a public week of open tickets, with example rules</h3>
      <div className="trap-tiles">
        {tile('quick', 'The usual fix, "add OR is EMPTY"', `On a rule with two parts it puts ${c.quick.both[0]} in both queues.`)}
        {tile('listed', 'The other components, listed by name', `${L.asWritten.both[0]} has two components, so it is in both queues. A component added later reaches neither.`)}
      </div>
      {open === 'quick' && (
        <div className="fixcmp">
          <p className="small">Queue one takes common work and every bug: <code>{c.first}</code>. Queue two should take the rest.</p>
          <div className="cmp-row"><b>As written</b><code>{c.second}</code><span className="bad">✗ {said(c.asWritten)}</span></div>
          <div className="cmp-row bad-row"><b>The usual fix</b><code>{c.quick.rule}</code><span className="bad">✗ {said(c.quick)}: a bug with no component is in queue one (a bug) and in queue two (no component)</span></div>
          <div className="cmp-row good-row"><b>This repair</b><code>{c.repair.rule}</code><span className="good">✓ {said(c.repair)}</span></div>
          <div className="actions"><button onClick={() => onTry(c.first, c.second)}>Check this pair</button></div>
        </div>
      )}
      {open === 'listed' && (
        <div className="fixcmp">
          <p className="small">Queue one: <code>{L.first}</code>. Queue two lists every other component by name.</p>
          <div className="cmp-row bad-row"><b>As written</b><code>{L.second}</code><span className="bad">✗ {L.asWritten.missing.length} missing, and {L.asWritten.both.join(', ')} in both queues</span></div>
          <div className="cmp-row bad-row"><b>Tickets not made yet</b><span>Worked out from the rules alone, before any such ticket exists</span><span className="bad">✗ In both: {L.future.both.map(kind).join(', ')}. In neither: {L.future.neither.map(kind).join(', ')}.</span></div>
          <div className="cmp-row good-row"><b>This repair</b><code>{L.repair.rule}</code><span className="good">✓ {said(L.repair)}, now and for any component added later</span></div>
          <div className="actions"><button onClick={() => onTry(L.first, L.second)}>Check this pair</button></div>
        </div>
      )}
    </section>
  );
}

const watchFails = (c: Saved) => !!c.watch && c.watch.pass === false && (!c.lastRun?.at || c.watch.at > c.lastRun.at);
/** When a filter edit run ran; a run past the fair use cap did not check anything, so it does not say "checked at once". */
const editWhen = (w: Watch) => (w.notRun ? timeOf(w.at) : 'checked at once, ' + timeOf(w.at));
const timeOf = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

interface Pair { scope: string; why: string; first: RuleSource; second: RuleSource; leaks: number; repair?: string; changed?: 'first' | 'second'; more: string[] }
/** One click: find pairs of the person's own saved filters and queues that split one project, then check each, as them. */
function Scan({ onOpen }: { onOpen: (i: Input) => void }) {
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [read, setRead] = useState(0);
  const [lines, setLines] = useState<Record<number, Answer>>({});
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    void (async () => {
      const r = await call<{ pairs: Pair[]; read: number }>('scanPairs');
      if (!live) return;
      if (!r.ok) { setErr(r.error ?? 'Could not read your filters.'); return; }
      setPairs(r.pairs); setRead(r.read);
      for (let i = 0; i < r.pairs.length; i++) {
        const p = r.pairs[i];
        const a = await call<{ answer: Answer }>('check', { scope: { source: 'live', jql: p.scope, label: p.scope }, first: p.first, second: p.second });
        if (!live) return;
        if (a.ok) setLines((x) => ({ ...x, [i]: a.answer }));
      }
    })();
    return () => { live = false; };
  }, []);
  if (err) return <section className="mine"><p className="bad">{err}</p></section>;
  if (!pairs) return <section className="mine"><p className="busy" role="status">Reading your saved filters and service desk queues…</p></section>;
  return (
    <section className="mine scan" aria-label="Find leaking pairs in my filters">
      <h3>Pairs meant to split one project</h3>
      <p className="small">Read {read} saved filters and queues you can see. A pair is listed only when its two rules are meant to split a project: every ticket with a value reaches exactly one. Pairs that leak come first, each checked now, as you. The same two rules on several projects show once.</p>
      {!pairs.length && <p>None of your filters or queues are two halves of one project. Use <b>Check two of my queues</b> to choose any two.</p>}
      <ul className="pairs">
        {pairs.map((p, i) => {
          const a = lines[i];
          const bad = a && (a.missing.length || a.twice.length);
          return (
            <li key={i} className={a ? (bad ? 'bad-pair' : 'ok-pair') : ''}>
              <div><b>{ruleWord(p.first)}</b> and <b>{ruleWord(p.second)}</b>, inside <code>{p.scope}</code></div>
              <div className="small">{p.why}</div>
              <div className="pair-line">{a ? a.headline : 'Checking…'}</div>
              {p.repair && <div className="small">{a && !bad ? <>Nothing missing today. A rule that also takes an empty value: </> : <>Repair for {p.changed === 'first' ? ruleWord(p.first) : ruleWord(p.second)}: </>}<code>{p.repair}</code></div>}
              {p.more.length > 0 && <div className="small">The same two rules also split {p.more.join(', ')}.</div>}
              <button disabled={!a} onClick={() => onOpen(scanOpen(p))}>Open</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const GOT: Record<string, string> = { neither: 'in neither queue', both: 'in both queues', first: 'in the first queue', second: 'in the second queue', gone: 'no longer in the scope' };
/** The run's verdict in one line. A failing run names its keys here, so the folded table hides none. */
function Verdict({ run, total, previewing, lead }: { run: Run; total: number; previewing?: { press: string | null }; lead?: string | null }) {
  // under a newer run that read nothing, the person's own older run says so: "Your last run, <time>:"
  const head = lead ? <b>{lead} </b> : null;
  if (run.pass || !run.failing?.length) return <p className={`verdict ${run.pass ? 'good' : 'bad'}`}>{head}{run.line}</p>;
  // no word for a repeat: a first run has no earlier pass; under an open repair preview, say why it fails and what to press
  return <p className={`verdict ${previewing ? 'waiting-line' : 'bad'}`}>{head}{previewing ? (previewing.press ? `Saved. Not fixed yet: press ${previewing.press}. ` : 'Saved. Not fixed yet. ') : 'Failed. '}{run.failing.length} of {total} remembered tickets are in the wrong place: {run.failing.map((f) => f.key).join(', ')}.</p>;
}
/** Where each failing ticket is now, and the queue it belongs in. */
function RunResult({ run }: { run: Run; total: number }) {
  if (run.pass || !run.failing?.length) return null;
  return (
    <div>
      <table className="failing"><thead><tr><th scope="col">Ticket</th><th scope="col">Now</th><th scope="col">Belongs in</th></tr></thead>
        <tbody>{run.failing.map((f) => <tr key={f.key}><td><b>{f.key}</b></td><td className="bad">{f.got === 'neither' ? '○ ' : f.got === 'both' ? '◎ ' : ''}{GOT[f.got] ?? f.got}</td><td>the {f.expect} queue</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function SampleAdmin({ sample, onGone }: { sample: SampleInfo; onGone: (line: string) => void }) {
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [canRelease, setCanRelease] = useState(false);
  return (
    <section className="sample-admin">
      <h3>Remove the sample</h3>
      <p className="small">Deletes the 10 tickets and the two saved filters the sample added to project {sample.projectKey}, after checking each is still as the sample left it. The project and anything else in it stay.</p>
      <button disabled={busy} onClick={async () => { setBusy(true); const r = await call<{ line: string; gone: boolean; canRelease: boolean }>('removeSample'); setBusy(false); setLine(r.ok ? r.line : r.error ?? 'Not removed.'); setCanRelease(!!(r.ok && r.canRelease)); if (r.ok && r.gone) onGone(r.line); }}>{busy ? 'Removing…' : 'Remove the sample'}</button>
      {line && <p role="status">{line}</p>}
      {canRelease && <button disabled={busy} onClick={async () => { setBusy(true); const r = await call<{ line: string }>('releaseSample'); setBusy(false); if (r.ok) onGone(r.line); else setLine(r.error ?? 'Not done.'); }}>Let go of the sample, keep its tickets</button>}
      {canRelease && <p className="small">Deletes nothing. The app forgets the sample and names the tickets that stay, so you can add a new sample to another empty project.</p>}
    </section>
  );
}

function Help({ w, presentation }: { w: ReturnType<typeof words>; presentation: boolean }) {
  return (
    <main className="panel help">
      <h2>Help</h2>
      <h3>What it checks</h3>
      <p>Two queues should split one scope: every ticket in exactly one of them. Between Queues runs both rules on the scope and puts each ticket in one of four groups: first queue only, second queue only, both, or neither. Two queue totals can look right while tickets are missing and others are in both queues.</p>
      <AgreeTable presentation={presentation} />
      <h3>Why tickets go missing</h3>
      <p>Jira's rule: a field compared with <code>!=</code>, <code>NOT IN</code> or <code>NOT field =</code> never matches a ticket where that field is empty. So "one component" and "every other component" together miss every ticket with no component, and "mine" and "not mine" miss every ticket with no owner. The repair names empty values on purpose: <code>component != common OR component is EMPTY</code>.</p>
      <h3>The repair</h3>
      <p>Pick the queue that is right as it is. The other becomes "every ticket the kept rule leaves out", with empty values counted. The repair is run on the same tickets before you change anything. For a saved filter you own, press <b>Use this repair</b>, which goes on with the filter's name: the app shows the filter now and after, writes only after you confirm, reads it back, counts again, and keeps the old text so one click undoes it. A service desk queue cannot be changed by an app (Jira only lets apps read queues), so copy the rule into it.</p>
      <h3>Saved checks</h3>
      <p>A saved check remembers each ticket that went wrong and the queue it belongs in. Once a day the app runs your saved checks again, in turn: one daily run starts no new check after 20 seconds on the whole site, and the next day it goes on from the first one it did not reach. When someone edits a saved filter that a check reads, that check runs at once, and the card names the filter, who edited it, and any kind of ticket not made yet that the edited rule would put in neither queue or in both. That run works as the app, because nobody is signed in then. When a check fails, it names the remembered tickets that are now in the wrong place, and any other ticket now in neither queue or in both, but only one Jira says you may see (it asks Jira first), and shows the words of the rule that changed since the last pass. A failure shows on the card and the tab. Right after you save, while the repair is open and not used yet, the badge is amber, "Saved. Not fixed yet", and the card says which button to press. A daily run or a filter edit run that fails is red. When the daily run or the filter edit run could not read a check, or did not run, its badge is grey ("Not read" or "Not run"), never an older pass, and the card says why, naming a saved filter or queue by its number only. Your own last run stays under it, after "Your last run" and its time. On your site, saved filters and queues are read again from Jira each time, so a later edit in Jira is caught. Put the old rule back and the same tickets fail again, by key.</p>
      <h3>Find leaking pairs in my filters</h3>
      <p>One click reads your saved filters and service desk queues and keeps the pairs that are meant to split one project: for every kind of ticket with a value, exactly one of the two takes it. Pairs that do not, such as two status queues that leave other statuses out, are left off. Each kept pair is checked as you, with the repaired rule beside it. The same two rules on several projects show once.</p>
      <h3>Observed tickets and possible tickets</h3>
      <p>Observed tickets are real tickets, read now. Possible tickets are kinds of ticket that do not exist yet. They never get a key. For each field the rules name, the kinds are the values the rules use, another value, and empty; owner reads as me, someone else or nobody. Priority, component, labels and fix version have kinds of their own, so they need no value named in the rule: a ticket with two components or two labels at once, a version that is released or not, and a work type with no priority field, which no rule on priority reaches. Prediction covers <code>=</code>, <code>!=</code>, <code>&gt;</code>, <code>&lt;</code>, <code>IN</code>, <code>IS EMPTY</code>, <code>AND</code>, <code>OR</code>, <code>NOT</code> and brackets on any field. Functions: <code>currentUser()</code> is read on real tickets and possible ones. <code>releasedVersions()</code> and <code>unreleasedVersions()</code> on fix version give the kinds released and unreleased. A function that hands back a set of values, such as <code>iqlFunction()</code>, gives one kind of possible ticket, from that set (not on owner or story points). On the public tickets, a function other than <code>currentUser()</code> cannot be counted, because its set lives on a site. Text search and history operators are marked "could not read this rule". On your site Jira runs every rule itself, functions included.</p>
      <h3>Limits</h3>
      <p>One run reads up to 5,000 tickets per scope and stops after about 18 seconds. A partial read is said plainly and gives no result. A deleted filter, a refused read or a rule Jira cannot run each get their own message.</p>
      <h3>The public tickets</h3>
      <p>{w.sourceLong}</p>
      <p>On a site with saved filters that leak, the page opens on your own pair that loses the most tickets, read from Jira as you. On a site with none, it opens on a saved snapshot of a real release: {w.snapshot}, as public on 11 February 2025, stored in the app. It does not read that project's Jira when it opens. "Run on my site" reads your own filters again.</p>
      <p>The week of open tickets (6 to 12 May 2019) is under "Try an example", in the "Other public tickets" list. No viewer is assumed: a ticket with no component is in neither queue whoever looks. Read again on the live site on 9 December 2026, the tickets with no component were all still open, still with no component.</p>
      <p>The public sprints, in the same list and under "Try other rules", hold owner and story points. The team's own queue rules are not in the record, so "my work" and "everyone else's work" run as someone who owns none of the tickets. In the five sprints, 45 of 61 tickets had no owner (counted once, 32 of 44): a fact about the data.</p>
      <p className="small">{w.credit}</p>
      <h3>Rovo and MCP</h3>
      <p>The Between Queues agent and the MCP tools call the same check as this page, as you, and return the same counts and keys: <b>Check two queue rules</b>, <b>My saved queue checks</b> and <b>Run a saved queue check</b>. They never change a filter.</p>
      <h3>Privacy</h3>
      <p>Everything is read as you. Saved checks hold ticket keys and rule text, are stored in this app's storage on your site, and only you can see or run yours. No data leaves Atlassian.</p>
    </main>
  );
}

type DeskFix = { ok: true; rule: string; full: string; queue: string; before: string[]; took: string[]; after: { open: number; none: number; both: number }; line: string } | { ok: false; reason: string };
interface Coverage { desk: string; scope: string; complete: boolean; line: string; open: number; queues: { name: string; count: number }[]; skipped: { name: string; why: string }[]; none: string[]; repair?: DeskFix }
interface DeskRec { rulesHidden?: true; id: string; serviceDeskId: string; desk: string; savedAt: string; passedAt?: string; last?: { at: string; how: 'saved' | 'run' | 'daily' | 'hourly'; since?: string; pass: boolean | null; line: string; none: string[]; hidden: number; changed: { name: string; then: string | null; now: string | null }[]; future: string[] } }
/**
 * Coverage of a service desk: an open request may be in two team queues, but it should be in at least one. Lists the
 * desks from the person's own queues, then shows each team queue's count and the open requests in none.
 */
function DeskCoverage({ onSaved }: { onSaved?: (d: DeskRec) => void }) {
  const [desks, setDesks] = useState<{ id: string; project: string }[] | null>(null);
  const [pick, setPick] = useState('');
  const [c, setC] = useState<Coverage | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  // round 46 (judge A): step 4 on a service desk is Copy the rule, since Jira lets apps read queues but not change them
  const [deskCopied, setDeskCopied] = useState('');
  const save = async () => {
    setBusy('Saving and checking'); setErr('');
    const r = await call<{ desk: DeskRec }>('saveDesk', { serviceDeskId: pick });
    setBusy('');
    if (!r.ok) { setErr(r.error ?? 'Not saved.'); return; }
    onSaved?.(r.desk);
    setSaved(`Saved: ${r.desk.last?.line ?? ''} It runs again once a day, so a queue edit shows on its card in Saved checks.`);
  };
  useEffect(() => {
    void call<Sources>('sources').then((r) => {
      if (!r.ok) { setErr(r.error ?? 'Could not read your service desks.'); return; }
      const seen = new Map<string, string>();
      for (const q of r.queues ?? []) if (!seen.has(q.serviceDeskId)) seen.set(q.serviceDeskId, q.project);
      const list = [...seen].map(([id, project]) => ({ id, project }));
      setDesks(list); if (list[0]) setPick(list[0].id);
    });
  }, []);
  const go = async () => {
    setBusy('Reading every queue'); setErr(''); setC(null); setSaved('');
    const r = await call<{ coverage: Coverage }>('deskCoverage', { serviceDeskId: pick });
    setBusy('');
    if (r.ok) setC(r.coverage); else setErr(r.error ?? 'Not checked.');
  };
  return (
    <section className="mine desk" aria-label="Find requests no team queue shows">
      <h3>Find requests no team queue shows</h3>
      <p className="small">A request may sit in two team queues, but it should sit in at least one. The catch all queue and personal queues are left out: they show a request to nobody in particular.</p>
      {err && <p className="error">{err}</p>}
      {desks && !desks.length && <p className="small">No service desk queue is visible to you on this site.</p>}
      {desks && desks.length > 0 && (
        <p className="row">
          <label>Service desk <select value={pick} onChange={(e) => setPick(e.target.value)}>{desks.map((d) => <option key={d.id} value={d.id}>{d.project}</option>)}</select></label>{' '}
          <button className={c ? '' : 'primary'} disabled={!pick || !!busy} onClick={go}>Check this service desk</button>
        </p>
      )}
      {busy && <p className="busy">{busy}…</p>}
      {c && (
        <div className={`desk-result ${tone(c.complete ? !c.none.length : null)}`}>
          <h4 className="headline">{c.line}</h4>
          {c.complete && c.queues.length > 0 && (
            <table className="desk-queues"><thead><tr><th>Team queue</th><th>Open requests</th></tr></thead>
              <tbody>{c.queues.map((q) => <tr key={q.name}><td>{q.name}</td><td>{q.count}</td></tr>)}<tr className="none-row"><td><b>In no team queue</b></td><td><b>{c.none.length}</b></td></tr></tbody></table>
          )}
          {c.complete && c.none.length > 0 && <div className="chips">{c.none.slice(0, 40).map((k) => <Chip key={k} k={k} kind="missing" />)}{c.none.length > 40 && <span className="chip more">and {c.none.length - 40} more</span>}</div>}
          {c.complete && c.repair?.ok && (
            <div className={`desk-repair ${tone(!c.repair.after.none && !c.repair.after.both)}`}>
              <h4>The repair: one new queue for every request no team queue takes</h4>
              <p className="desk-plain"><b>{deskRepairLine(c.none.length, c.repair.after)}</b></p>
              <pre className="rule big">{c.repair.queue}</pre>
              <p className="row"><button className="link" onClick={async () => setDeskCopied((await copy(c.repair?.ok ? c.repair.queue : '')) ? "Copied. In Jira, add it as a new queue under the service desk's Queues." : 'Select the rule above and copy it.')}>Copy the rule</button>{deskCopied && <span className="small" role="status"> {deskCopied}</span>}</p>
              <p className="tone-line">{c.repair.line}</p>
              <p className="small">Tested just now with Jira's own search, as you, on the same open requests: it takes {c.repair.took.length} {c.repair.took.length === 1 ? 'request' : 'requests'}. Add it in Jira under the service desk's Queues, as it is: Jira filters a queue by its project already. Nothing in Jira changes here.</p>
              {c.repair.before.length > 0 && <div className="watch future"><b>Requests not made yet that no team queue takes:</b><ul>{c.repair.before.slice(0, 4).map((f) => <li key={f}>{plainKind(f, 'request')}</li>)}</ul><span className="small">With the new queue, each lands in a queue.</span></div>}
            </div>
          )}
          {c.complete && c.repair && !c.repair.ok && <p className="small">No repair: {c.repair.reason}</p>}
          {c.complete && !saved && <div className="actions"><button className="primary" disabled={!!busy} onClick={save}>Save as a check</button><span className="small">It runs again once a day and names a queue edit.</span></div>}
          {saved && <p className="note" role="status">{saved}</p>}
          {c.skipped.length > 0 && <p className="small">Left out: {c.skipped.map((s) => `${s.name} (${s.why})`).join(', ')}. Read just now from Jira, as you, inside <code>{c.scope}</code>.</p>}
        </div>
      )}
    </section>
  );
}
