import { readPdf } from './pdf';
import { useEffect, useState, type ReactNode } from 'react';
import { Busy } from './Busy';
import { checkNote, checkProfileProposal, normalizeBand, phrase, type Profile, type CheckResult, outsideHours, readLogger, recordText, layoutOf, modelKey, packText, peekTable, utc, daysNote, PACKED_MAX, type Analysis, type Verdict } from '@cg/engine-cold-verdict';
import { call } from './backend';
import { IssueLink } from './IssueLink';
import { sha256Hex } from '@cg/kit';
import { Chart } from './Chart';
import type { Ctx, Row } from './ctx';

const WORD: Record<string, string> = { release: 'Release', hold: 'Hold', reject: 'Reject', 'cannot-judge': 'Cannot judge' };
const hoursOf = (a: Analysis) => Object.entries(a.hoursByBand).filter(([, v]) => v > 0);
const when = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
const dur = (h: number) => (h < 2 ? `${Math.round(h * 60)} minutes` : `${Number(h.toFixed(1))} hours`);

export function Stamp({ v }: { v: Verdict }) {
  return <span className={`stamp ${v.verdict}`}>{WORD[v.verdict]}</span>;
}

/** The code's verdict, and beside it what a person then decided. */
export function Outcome({ ctx, row, v }: { ctx: Ctx; row: string; v: Verdict }) {
  const hold = ctx.state.holds.find((h) => h.ticket === row && h.status !== 'waiting');
  if (!hold) return <Stamp v={v} />;
  const released = hold.status === 'released';
  return (
    <span className="outcome">
      <span className={`stamp ${released ? 'release' : 'reject'}`}>{released ? 'Released' : 'Rejected'}</span>
      <span className="muted">by {hold.decidedBy} after a {WORD[hold.judged?.verdict ?? v.verdict].toLowerCase()}</span>
    </span>
  );
}

/** The verdict that stands: what a person decided, else what the code said. */
const effective = (ctx: Ctx, r: Row): string => {
  const h = ctx.state.holds.find((x) => x.ticket === r.meta.id && x.status !== 'waiting');
  return h ? (h.status === 'released' ? 'release' : 'reject') : r.result?.verdict.verdict ?? '';
};

/** Once a person decided, the line says the decision where the code said what to do. */
export function headlineOf(ctx: Ctx, row: Row): string {
  const r = row.result;
  if (!r) return '';
  const h = ctx.state.holds.find((x) => x.ticket === row.meta.id && x.status !== 'waiting');
  if (!h || r.verdict.verdict === 'cannot-judge') return r.numberLine;
  return `${r.numberLine.slice(0, r.numberLine.length - r.verdict.headline.length)}${r.verdict.words}. ${h.status === 'released' ? 'Released' : 'Rejected'} by ${h.decidedBy}.`;
}

export function TicketsScreen({ ctx, open, setOpen }: { ctx: Ctx; open: string | null; setOpen: (id: string | null) => void }) {
  const row = ctx.rows.find((r) => r.meta.id === open);
  return row ? <TicketDetail ctx={ctx} row={row} back={() => setOpen(null)} /> : <TicketList ctx={ctx} setOpen={setOpen} />;
}

/**
 * A first own file stops at "no allowance on file". The person types the hours from their own letter right here and gets the
 * verdict in one press. The app proposes no number: time above the upper limit given, and below the label range, is not allowed.
 */
function QuickAllowance({ ctx, first }: { ctx: Ctx; first?: boolean }) {
  const [product, setProduct] = useState('My product');
  const [hours, setHours] = useState('');
  const [upTo, setUpTo] = useState('25');
  const [source, setSource] = useState('');
  const [err, setErr] = useState<string[]>([]);
  const me = ctx.state.viewer.name;
  function accept() {
    const labelRange = { min: 2, max: 8 };
    const top = Number(upTo);
    const band = (id: string, lo: number | null, hi: number | null, h: number | null) =>
      normalizeBand({ id, name: phrase(lo, hi), lo, loIncl: false, hi, hiIncl: false, hours: h, ...(h === null ? { notAllowed: true } : {}) }, labelRange);
    const bands = [band('b1', labelRange.max, top, hours.trim() === '' ? null : Number(hours)), band('b2', top, null, null), band('b3', null, labelRange.min, null)];
    const check = checkProfileProposal({ product, kind: 'fridge', labelRange, source, bands: bands.map((b) => ({ name: b.name, lo: b.lo, hi: b.hi, hours: b.hours, notAllowed: b.notAllowed })) });
    const wrong = [...(hours.trim() === '' ? ['Type the hours your letter allows'] : []), ...(check.ok ? [] : check.reasons)];
    if (wrong.length) { setErr(wrong); return; }
    setErr([]);
    const next: Profile = { product: product.trim(), kind: 'fridge', labelRange, bands, discard: null, source: source.trim(), version: 1, acceptedBy: me };
    ctx.save('saveProfile', { profile: next }, { profiles: [next], profile: next });
    if (first) ctx.tell('Allowance saved. Choose the file now: it is judged with these hours.');
  }
  return (
    <div className={first ? 'sub quick' : 'panel quick'}>
      <h2>{first ? "Your maker's hours first (optional)" : 'Get a verdict now'}</h2>
      <p>{first ? "Type what your maker's letter says and accept it. Then choose the file below, and the first answer is a verdict. The app invents no number." : "No allowance is on file, so the verdict is Hold. Type what your maker's letter says. The app invents no number."}</p>
      <div className="row">
        <label>Product <input aria-label="Product name for the allowance" value={product} onChange={(e) => setProduct(e.target.value)} /></label>
        <label>Hours allowed above 8 degrees <input className="n" type="number" min={0} aria-label="Hours allowed above 8 degrees" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
        <label>up to <input className="n" type="number" aria-label="Up to degrees" value={upTo} onChange={(e) => setUpTo(e.target.value)} /> degrees</label>
      </div>
      <label className="wide">The letter or label these hours are from <input aria-label="The letter or label these hours are from" value={source} onChange={(e) => setSource(e.target.value)} /></label>
      <p className="muted">For a label range of 2 to 8 degrees. Time above the upper number, or below 2 degrees, is not allowed and holds. More bands and handling rules are on Product.</p>
      {err.length > 0 && <ul className="errline">{err.map((e) => <li key={e}>{e}.</li>)}</ul>}
      <button className="primary" onClick={accept}>Accept as {me}{first ? '' : ' and judge'}</button>
    </div>
  );
}

/** The first held record and what its lot can still take, so the verdict is the first thing read. */
function HeldCallout({ ctx, setOpen }: { ctx: Ctx; setOpen: (id: string | null) => void }) {
  const row = ctx.rows.find((r) => effective(ctx, r) === 'hold');
  if (!row || !row.result) return null;
  const lot = ctx.lots[row.lotKey];
  const bands = (ctx.allowance[row.lotKey]?.bands ?? []).filter((b) => b.hours !== null);
  const v = row.result.verdict;
  const left = lot ? bands.map((b) => {
    const used = lot.ledger[b.id] ?? 0;
    const hours = b.hours as number;
    const more = Math.max(0, hours - used);
    return `${Number(more.toFixed(1))} more hours ${b.name}${used > hours ? ` (over by ${Number((used - hours).toFixed(1))})` : ''}`;
  }) : [];
  return (
    <div className="panel callout">
      <h2>Held: {row.meta.id}</h2>
      <p><strong>{v.headline}</strong> Rule {v.ruleLabel ?? v.ruleNo}. {v.rule}</p>
      {left.length > 0 && <p><strong>What this lot can still survive:</strong> {left.join('; ')}.</p>}
      <button className="primary" onClick={() => setOpen(row.meta.id)}>Open the record</button>
    </div>
  );
}

function TicketList({ ctx, setOpen }: { ctx: Ctx; setOpen: (id: string | null) => void }) {
  const profiles = ctx.state.profiles;
  const [lot, setLot] = useState(ctx.state.meta?.lot ?? '');
  const [summary, setSummary] = useState('');
  const [product, setProduct] = useState(profiles[0]?.product ?? '');
  const [find, setFind] = useState('');
  const [only, setOnly] = useState('');
  const wanted = find.trim().toLowerCase();
  const shown = ctx.rows.filter((r) => (!only || effective(ctx, r) === only) && (!wanted || `${r.meta.id} ${r.meta.lot} ${r.meta.summary} ${r.meta.fileName}`.toLowerCase().includes(wanted)));

  /** one file or many: each becomes its own record of the lot and product above */
  async function drop(files: File[]) {
    const read: string[] = [];
    const refused: string[] = [];
    for (const f of files) {
      if (!/\.pdf$/i.test(f.name)) { await take(await f.text(), f.name, undefined, undefined, files.length === 1); continue; }
      const r = await readPdf(f);
      if (!r.ok) { refused.push(`${f.name}: ${r.reason}`); continue; }
      await take(r.text, f.name, undefined, undefined, files.length === 1);
      read.push(`${f.name}: ${r.count} readings were read from the PDF. Check them against the report before you rely on the verdict.`);
    }
    if (refused.length) ctx.say(refused.join(' '));
    if (read.length) ctx.tell(read.join(' '));
  }
  async function take(text: string, fileName: string, issue?: string, itsLot?: string, show = true) {
    let n = 100 + ctx.state.tickets.length + 1;
    const prefix = ctx.isSample ? 'NWD' : 'REC';
    while (ctx.state.tickets.some((t) => t.id === `${prefix}-${n}`)) n++;
    const id = `${prefix}-${n}`;
    const fingerprint = await sha256Hex(new TextEncoder().encode(text));
    const meta = { id, summary: (show && summary.trim()) || fileName, lot: (itsLot ?? lot).trim(), fileName, fingerprint, hasText: true, product: product || undefined, ...(issue ? { issue } : {}) };
    const packed = await packText(text);
    if (packed.length > PACKED_MAX) { ctx.judgeOnce({ ...meta, hasText: false }, text); return; }
    // the server gives the number: two people may have counted to the same one
    const r = await call<{ id?: string; notice?: string }>('saveTicket', { ticket: meta, text: packed });
    if (r.notice) { ctx.say(r.notice); return; }
    const saved = r.id ?? id;
    ctx.addFile(saved, text);
    await ctx.run('getState');
    if (show) setOpen(saved);
  }

  const form = (
    <DropForm lot={lot} setLot={setLot} summary={summary} setSummary={setSummary} products={profiles.map((p) => p.product)} product={product} setProduct={setProduct} onFiles={drop} disabled={!ctx.state.viewer.owner}>
      {ctx.state.viewer.owner && <details className="fold more lookup"><summary>Or read a file from a work item</summary><FromWorkItem onFile={take} onPdf={async (f, issue) => { const r = await readPdf(f); if (!r.ok) { ctx.say(`${f.name}: ${r.reason}`); return; } await take(r.text, f.name, issue); ctx.tell(`${f.name}: ${r.count} readings were read from the PDF. Check them against the report before you rely on the verdict.`); }} /></details>}
    </DropForm>
  );

  if (ctx.rows.length === 0) {
    return (
      <>
        <Arrivals ctx={ctx} onFile={take} />
        <div className="panel empty">
          <h2>Attach or drop the logger's file</h2>
          <p>The file is read in this window and saved in the app's storage in your site. A long file is squeezed first.</p>
          {ctx.state.viewer.owner && profiles.length === 0 && <QuickAllowance ctx={ctx} first />}
          {form}
        </div>
      </>
    );
  }
  return (
    <section>
      <Arrivals ctx={ctx} onFile={take} />
      <HeldCallout ctx={ctx} setOpen={setOpen} />
      <details className="fold more finder">
        <summary>Find or filter the records</summary>
      <div className="row">
        <label>Find <input aria-label="Find a record" placeholder="Record, lot or file" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <label>Verdict <select aria-label="Show one verdict" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">All</option><option value="hold">Hold</option><option value="release">Release</option><option value="reject">Reject</option><option value="cannot-judge">Cannot judge</option></select></label>
        {shown.length !== ctx.rows.length && <span className="muted">{shown.length} of {ctx.rows.length} records</span>}
      </div>
      </details>
      <table className="grid tickets">
        <thead><tr><th>Record</th><th>Lot</th><th>What the record says</th><th>Verdict</th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.meta.id} onClick={() => setOpen(r.meta.id)} className="click">
              <td><strong>{r.meta.id}</strong><div className="muted">{r.meta.summary}{r.passing ? ' (not saved)' : ''}</div></td>
              <td>{r.meta.lot || <span className="errline">no lot number</span>}{profiles.length > 1 && <div className="muted">{r.profile?.product ?? 'no allowance'}</div>}</td>
              <td className="num">{headlineOf(ctx, r)}</td>
              <td>{r.result && <Outcome ctx={ctx} row={r.meta.id} v={r.result.verdict} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="fold more judge">
        <summary>Judge a file</summary>
        <div className="panel">
          {ctx.isSample && ctx.state.viewer.owner && <p className="loaded">A file added here is judged by the loaded product, {product || profiles[0]?.product}. For your own product, press "{ctx.t.removeButton}" in Settings first.</p>}
          {form}
        </div>
      </details>
    </section>
  );
}

/** Logger files noticed on watched work items that nobody has judged yet. */
function Arrivals({ ctx, onFile }: { ctx: Ctx; onFile(text: string, name: string, issue: string, itsLot: string): Promise<void> }) {
  const [note, setNote] = useState('');
  const [lots, setLots] = useState<Record<string, string>>({});
  const waiting = ctx.state.arrivals ?? [];
  if (!waiting.length || !ctx.state.viewer.owner) return null;
  async function judge(issue: string, name: string) {
    setNote('');
    const list = await call<{ files?: { id: string; name: string }[]; notice?: string }>('issueFiles', { key: issue });
    const file = list.files?.find((f) => f.name === name);
    if (!file) { setNote(list.notice ?? `${name} is no longer on ${issue}.`); return; }
    const r = await call<{ name?: string; text?: string; notice?: string }>('readIssueFile', { key: issue, id: file.id });
    if (r.text === undefined) { setNote(r.notice ?? 'Could not read the file.'); return; }
    await onFile(r.text, name, issue, lots[issue + name] ?? '');
  }
  return (
    <div className="panel">
      <h2>Arrived, not judged yet <span className="count">{waiting.length}</span></h2>
      <p className="muted">Give each file its lot number and judge it, or dismiss one that is no temperature record.</p>
      {waiting.map((a) => (
        <div key={a.issue + a.name} className="row">
          <IssueLink k={a.issue} /> <span className="muted">{utc(a.at)}</span>
          <label>Lot <input aria-label={`Lot of ${a.name} from ${a.issue}`} value={lots[a.issue + a.name] ?? ''} onChange={(e) => setLots({ ...lots, [a.issue + a.name]: e.target.value })} /></label>
          <Busy disabled={!(lots[a.issue + a.name] ?? '').trim()} onClick={() => judge(a.issue, a.name)}>Judge {a.name} from {a.issue}</Busy>
          <Busy onClick={() => ctx.run('dismissArrival', { issue: a.issue, name: a.name })}>Dismiss</Busy>
        </div>
      ))}
      {note && <p className="errline">{note}</p>}
    </div>
  );
}

/** A logger file already attached to a work item is judged from there. */
function FromWorkItem({ onFile, onPdf }: { onFile(text: string, name: string, issue: string): Promise<void>; onPdf(file: File, issue: string): Promise<void> }) {
  const [key, setKey] = useState('');
  const [found, setFound] = useState<{ key: string; files: { id: string; name: string }[] } | null>(null);
  const [note, setNote] = useState('');
  async function list() {
    setNote(''); setFound(null);
    const r = await call<{ key?: string; files: { id: string; name: string }[]; notice?: string }>('issueFiles', { key });
    if (r.notice) setNote(r.notice);
    if (r.key) setFound({ key: r.key, files: r.files ?? [] });
  }
  async function judge(id: string) {
    const r = await call<{ name?: string; text?: string; pdf?: string; notice?: string }>('readIssueFile', { key: found!.key, id });
    if (r.pdf !== undefined) {
      const bytes = Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0));
      await onPdf(new File([bytes], r.name ?? 'attached.pdf', { type: 'application/pdf' }), found!.key);
      return;
    }
    if (r.text === undefined) { setNote(r.notice ?? 'Could not read the file.'); return; }
    await onFile(r.text, r.name ?? 'attached.csv', found!.key);
  }
  return (
    <div>
      <div className="row">
        <label>Or read one from a work item <input aria-label="Work item key" placeholder="ABC-12" value={key} onChange={(e) => setKey(e.target.value)} /></label>
        <Busy disabled={!key.trim()} onClick={list}>List its files</Busy>
        {found?.files.map((f) => <Busy key={f.id} onClick={() => judge(f.id)}>Judge {f.name}</Busy>)}
      </div>
      {note && <p className="errline">{note}</p>}
    </div>
  );
}

/** A mistyped lot, summary or product is put right, or the ticket removed. A decided ticket stays. */
function Correct({ ctx, row, back }: { ctx: Ctx; row: Row; back: () => void }) {
  const [lot, setLot] = useState(row.meta.lot);
  const [summary, setSummary] = useState(row.meta.summary);
  const [product, setProduct] = useState(row.profile?.product ?? '');
  const [sure, setSure] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div className="panel">
      <h2>Correct this record</h2>
      <div className="row">
        <label>Lot <input aria-label="Lot of this record" value={lot} onChange={(e) => setLot(e.target.value)} /></label>
        <label>What it is <input className="long" value={summary} onChange={(e) => setSummary(e.target.value)} /></label>
        {ctx.state.profiles.length > 0 && <label>Product <select aria-label="Product of this record" value={product} onChange={(e) => setProduct(e.target.value)}><option value="">No product named</option>{ctx.state.profiles.map((p) => <option key={p.product}>{p.product}</option>)}</select></label>}
        <Busy onClick={async () => { setSaved(false); await ctx.run('editTicket', { id: row.meta.id, lot, summary, ...(ctx.state.profiles.length ? { product } : {}) }); setSaved(true); }}>Save the record</Busy>
        {saved && <span className="ok" role="status">Saved.</span>}
        {sure
          ? <><button onClick={() => { void ctx.run('removeTicket', { id: row.meta.id }); back(); }}>Yes, remove {row.meta.id} and its file</button><button onClick={() => setSure(false)}>Keep it</button></>
          : <button onClick={() => setSure(true)}>Remove this record</button>}
      </div>
    </div>
  );
}

function DropForm(p: { lot: string; setLot(s: string): void; summary: string; setSummary(s: string): void; products: string[]; product: string; setProduct(s: string): void; onFiles(files: File[]): void; disabled: boolean; children?: ReactNode }) {
  const [over, setOver] = useState(false);
  return (
    <fieldset
      disabled={p.disabled} className={over ? 'drop on' : 'drop'}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!p.disabled) p.onFiles(Array.from(e.dataTransfer.files)); }}
    >
      <div className="row">
        <label>Lot <input placeholder="Lot number" value={p.lot} onChange={(e) => p.setLot(e.target.value)} /></label>
        <label>Record <input className="long" placeholder="What is this record" value={p.summary} onChange={(e) => p.setSummary(e.target.value)} /></label>
        {p.products.length > 0 && <label>Product <select aria-label="Product of this file" value={p.product} onChange={(e) => p.setProduct(e.target.value)}>{p.products.map((x) => <option key={x}>{x}</option>)}</select></label>}
        <input type="file" multiple accept=".csv,.txt,.tsv,.pdf" onChange={(e) => { p.onFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </div>
      <p className="muted">Choose one or more logger files (CSV, text or a PDF with a table of readings), drop them here, or read one from a work item. The lot and product above are used for each.</p>
      {p.children}
    </fieldset>
  );
}

function TicketDetail({ ctx, row, back }: { ctx: Ctx; row: Row; back: () => void }) {
  const r = row.result;
  const lot = ctx.lots[row.lotKey];
  const profile = row.profile;
  const a = r?.analysis;
  const hold = ctx.state.holds.find((h) => h.ticket === row.meta.id && h.status !== 'waiting');
  const [copied, setCopied] = useState('');
  const [wrote, setWrote] = useState('');
  // the whole file is fetched only for the record on screen
  const missing = row.text === undefined && row.meta.hasText && !row.passing;
  useEffect(() => { if (missing) void ctx.loadFile(row.meta.id); }, [row.meta.id, missing]); // eslint-disable-line react-hooks/exhaustive-deps
  const readings = row.read.ok && 'readings' in row.read ? row.read.readings : null;
  const refused = ctx.state.refused?.[row.meta.id] ?? [];
  const rejected = ctx.rejected[row.lotKey];
  const workItem = ctx.state.holds.find((h) => h.ticket === row.meta.id)?.workItem ?? row.meta.issue;
  async function write() {
    const w = await call<{ written?: string; notice?: string }>('writeRecord', { ticket: row.meta.id });
    setWrote(w.notice ?? `Written on ${w.written}.`);
  }
  const record = r ? recordText(row.meta, r, profile, ctx.state.holds.find((h) => h.ticket === row.meta.id), rejected) : '';
  function copy() {
    const no = () => setCopied('The browser would not copy. Select the text below and copy it.');
    if (!navigator.clipboard) { no(); return; }
    navigator.clipboard.writeText(record).then(() => setCopied('Copied.'), no);
  }
  // one main action: set up the allowance, else decide the waiting hold, else write the record where the work is
  const owner = ctx.state.viewer.owner;
  const setup = r?.verdict.ruleNo === 2 && owner && !hold;
  const quick = setup && ctx.state.profiles.length === 0 && !row.passing;
  const decide = !setup && !hold && owner && !row.passing && r?.verdict.verdict === 'hold' && !r.duplicateOf;
  const writable = !!workItem && owner && !row.passing;
  const writeFirst = writable && !setup && !decide;
  const canCorrect = owner && !hold && !row.passing;
  const noteCheck = !!(r && row.read.ok && r.verdict.verdict !== 'cannot-judge');
  const folded = [r && row.read.ok ? 'copy' : '', canCorrect ? 'correct or remove' : '', noteCheck ? 'check a note' : '', row.read.ok && a ? 'supporting numbers' : ''].filter(Boolean);
  return (
    <section>
      <button className="link" onClick={back}>All records</button>
      <div className="head">
        <div><h2 className="ticket">{row.meta.id}</h2><p className="muted">{row.meta.summary}. Lot {row.meta.lot || 'not set'}. {profile ? `${profile.product}. ` : ''}File {row.meta.fileName}.</p>{row.meta.issue && <p className="muted">Read from <IssueLink k={row.meta.issue} /></p>}</div>
        {r && <Outcome ctx={ctx} row={row.meta.id} v={r.verdict} />}
      </div>
      {rejected && rejected.ticket !== row.meta.id && <p className="banner">Rejected lot. {rejected.by} rejected it on {rejected.ticket}. Do not release it.</p>}
      {row.passing && <p className="errline">This file is too large to keep here. It is judged now and not saved.</p>}

      {!row.read.ok && (missing ? <p className="muted">Reading the file</p> : <Mapper ctx={ctx} row={row} />)}
      {quick && <QuickAllowance ctx={ctx} />}
      {ctx.state.proposals.filter((p) => p.kind === 'columns' && p.target === row.meta.id).map((p) => (
        <div key={p.id} className="panel">
          <h2>Columns suggested by the agent</h2>
          <p>{p.summary}. A suggestion changes nothing until a person confirms it.</p>
          <div className="row"><button className="primary" onClick={() => ctx.run('acceptProposal', { id: p.id })}>Use these columns</button><button onClick={() => ctx.run('rejectProposal', { id: p.id })}>Reject</button></div>
        </div>
      ))}
      {ctx.state.notes[row.meta.id] && (
        <div className="panel">
          <h2>Deviation note</h2>
          <p>{ctx.state.notes[row.meta.id]}</p>
          <p className="muted">Written by the agent and checked by code: every number and the verdict word come from the result above.</p>
          <button className="link" onClick={() => ctx.run('clearNote', { ticket: row.meta.id })}>Remove the note</button>
        </div>
      )}

      {refused.length > 0 && (
        <div className="panel refused">
          <h2>Notes the check turned down</h2>
          {refused.map((x) => (
            <div key={x.at}>
              <p className="muted">{utc(x.at)}. The agent tried to save: "{x.text}"</p>
              <p className="errline">{x.answer}</p>
            </div>
          ))}
          <p className="muted">Nothing of it was kept on the record.</p>
        </div>
      )}

      {r && row.read.ok && (
        <div className={`verdict ${hold ? (hold.status === 'released' ? 'release' : 'reject') : r.verdict.verdict}`}>
          <p className="bignum num">{headlineOf(ctx, row)}</p>
          {r.verdict.verdict !== 'cannot-judge' && <p className="rule">{hold && r.verdict.verdict === 'hold' ? 'The code held it by rule' : 'Rule'} {r.verdict.ruleLabel ?? r.verdict.ruleNo}. {r.verdict.rule}</p>}
          {daysNote(profile).map((line) => <p key={line} className="muted">{line}</p>)}
          {r.duplicateOf && <p className="muted">The same file is on record {r.duplicateOf}. It is counted once.</p>}
          {hold && <p className="decided">Decided by {hold.decidedBy}{hold.decidedAt ? ` at ${utc(hold.decidedAt)}` : ''}: {hold.status === 'released' ? 'Release' : 'Reject'}. {hold.reason}</p>}
          {hold?.judged && hold.judged.verdict !== r.verdict.verdict && <p className="muted">When it was decided the code said {WORD[hold.judged.verdict].toLowerCase()}, by rule {hold.judged.ruleLabel ?? hold.judged.ruleNo}{hold.judged.version ? `, under version ${hold.judged.version} of the allowance` : ''}. The line above is what the allowance says now.</p>}
          {(setup || decide || writeFirst) && (
            <div className="row">
              {setup && <button className={quick ? '' : 'primary'} onClick={ctx.goProduct}>Set up the allowance</button>}
              {decide && <button className="primary" onClick={() => ctx.goHolds(row.meta.id)}>Decide this hold</button>}
              {writeFirst && <Busy className="primary" onClick={write}>Write the record on {workItem}</Busy>}
              {wrote && <span className="ok" role="status">{wrote}</span>}
            </div>
          )}
        </div>
      )}

      {row.read.ok && a && (
        <>
          <div className="panel flush">{readings ? <Chart readings={readings} profile={profile} analysis={a} /> : <p className="muted">Reading the file</p>}</div>
          {'notes' in row.read && row.read.notes.map((n) => <p key={n} className="muted">{n}</p>)}

          {profile && (profile.bands.some((b) => b.hours !== null) || profile.totalHours !== undefined) && (
            <div className="panel">
              <h2>The lot's allowance</h2>
              <LotBars profile={profile} ledger={r?.ledgerAfter ?? {}} />
              <p className="muted">Over all records of lot {row.meta.lot || 'not set'} up to this one. The whole lot so far: {Object.entries(lot.ledger).map(([k, v]) => `${Number(v.toFixed(1))} hours ${k.startsWith('uncovered:') ? 'where the profile has no band' : 'in ' + (profile.bands.find((b) => b.id === k)?.name ?? k)}`).join('; ') || 'no time outside the range'}.</p>
            </div>
          )}

          <div className="panel">
            <h2>Excursions <span className="count">{a.excursions.length}</span></h2>
            {a.excursions.length === 0 ? <p className="muted">No time outside the range.</p> : (
              <table className="grid"><thead><tr><th>Start</th><th>End</th><th>How long</th><th>Peak</th></tr></thead><tbody>
                {a.excursions.map((e, i) => <tr key={i}><td className="num">{when(e.start)}</td><td className="num">{when(e.end)}</td><td className="num">{dur(e.hours)}</td><td className="num">{Number(e.peak.toFixed(1))} degrees</td></tr>)}
              </tbody></table>
            )}
          </div>

        </>
      )}

      {folded.length > 0 && (
        <details className="more" key={row.meta.id}>
          <summary>More: {folded.join(', ')}</summary>
          {r && row.read.ok && (
            <div className="row">
              <button onClick={copy}>Copy the record</button>
              {writable && !writeFirst && <Busy onClick={write}>Write the record on {workItem}</Busy>}
              {copied && <span className="ok" role="status">{copied}</span>}
              {!(setup || decide || writeFirst) && wrote && <span className="ok" role="status">{wrote}</span>}
            </div>
          )}
          {copied.startsWith('The browser') && <pre className="record">{record}</pre>}
          {noteCheck && r && (
            <CheckANote key={row.meta.id} check={(text) => checkNote(text, r, profile, { lot: row.meta.lot, ticket: row.meta.id, decision: hold?.status, lotRejected: rejected })} word={r.verdict.verdict} />
          )}
          {row.read.ok && a && (
          <div className="panel">
            <h2>Supporting numbers</h2>
            <ul className="facts num">
              <li>Readings: {a.n}. Span: {dur(a.spanHours)}.</li>
              <li>Peak {Number(a.peak.toFixed(1))} degrees. Lowest {Number(a.lowest.toFixed(1))} degrees. Mean {a.mean.toFixed(2)} degrees.</li>
              {a.above40 > 0 && <li>{a.above40} readings above 40 degrees.</li>}
              <li>{a.noData.minutes === 0 ? 'No gaps with no readings.' : `${Math.round(a.noData.minutes)} minutes with no readings in ${a.noData.gaps.length} gaps.`}</li>
              {hoursOfList(a, (id) => profile?.bands.find((b) => b.id === id)?.name ?? id)}
              <li className={a.heat.greyed ? 'grey' : ''}>Mean kinetic temperature {a.heat.value.toFixed(2)} degrees{a.heat.note ? <span className="note"> {ctx.t.heatNote}</span> : null}</li>
            </ul>
            <p className="muted">The mean kinetic temperature is a supporting number. It never decides the verdict.</p>
          </div>
          )}
          {canCorrect && <Correct ctx={ctx} row={row} back={back} />}
        </details>
      )}
    </section>
  );
}

function hoursOfList(a: Analysis, nameOf: (id: string) => string) {
  const parts = hoursOf(a);
  return parts.length ? <li>Time in each band: {parts.map(([k, v]) => `${Number(v.toFixed(1))} hours ${nameOf(k)}`).join(', ')}.</li> : null;
}

/** The check every note of the agent must pass, for a person to try. Nothing typed here is kept. */
function CheckANote({ check, word }: { check: (text: string) => CheckResult; word: string }) {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<CheckResult | null>(null);
  // a sentence that is wrong for this record, whatever its verdict
  const wrong = word === 'release' ? 'The lot must be rejected.' : 'The lot may be released.';
  const label = word === 'release' ? 'Try: the lot must be rejected' : 'Try: the lot may be released';
  return (
    <div className="panel">
      <h2>Check a note</h2>
      <p className="muted">A note from the agent is kept only if its numbers and its verdict word match the result above. Try the same check here. Nothing is saved.</p>
      <textarea aria-label="Note to check" rows={3} value={text} onChange={(e) => { setText(e.target.value); setAnswer(null); }} />
      <div className="row">
        <button disabled={!text.trim()} onClick={() => setAnswer(check(text))}>Check the note</button>
        <button className="link" onClick={() => { setText(wrong); setAnswer(null); }}>{label}</button>
      </div>
      {answer && (answer.ok
        ? <p className="ok" role="status">The check passes this note.</p>
        : <div className="errline" role="status"><p>The check turns this note down:</p><ul>{answer.reasons.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
    </div>
  );
}

/** One bar for each band the allowance gives hours for, and one for all together when it caps the total. */
export function LotBars({ profile, ledger }: { profile: NonNullable<Row['profile']>; ledger: Record<string, number> }) {
  return (
    <>
      {profile.bands.filter((b) => b.hours !== null).map((b) => <LotBar key={b.id} name={b.name} used={ledger[b.id] ?? 0} allowed={b.hours as number} />)}
      {profile.totalHours !== undefined && <LotBar name="all bands together" used={outsideHours(ledger)} allowed={profile.totalHours} />}
    </>
  );
}

export function LotBar({ name, used, allowed }: { name: string; used: number; allowed: number }) {
  // the allowance mark stands at one place on every bar, unless the hours used run past it
  const max = Math.max(allowed * 1.15, used * 1.04) || 1;
  const over = used > allowed;
  return (
    <div className="lotbar">
      <div className="lotname">{name}</div>
      <div className="track">
        <div className={over ? 'fill over' : 'fill'} style={{ width: `${(used / max) * 100}%` }} />
        <div className="mark" style={{ left: `${(allowed / max) * 100}%` }} title={`Allowed: ${allowed} hours`} />
        <div className="marklabel num" style={{ left: `${(allowed / max) * 100}%` }}>{Number(allowed.toFixed(1))} h allowed</div>
      </div>
      <div className={over ? 'lottext num over' : 'lottext num'}>{Number(used.toFixed(1))} of {allowed} allowed hours used</div>
    </div>
  );
}

export function Mapper({ ctx, row }: { ctx: Ctx; row: Row }) {
  const text = row.text ?? '';
  const sniff = text ? peekTable(text) : null;
  const cols = sniff?.columns ?? [];
  // start from the reader's own guess; a guess with no time column means date and time share one
  const g0 = !row.read.ok ? row.read.guess : undefined;
  const [date, setDate] = useState(g0?.date ?? 0);
  const [time, setTime] = useState(g0?.temperature !== undefined ? g0.time ?? -1 : cols.length > 2 ? 1 : -1);
  const [temp, setTemp] = useState(g0?.temperature ?? (cols.length > 2 ? 2 : 1));
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const twoWays = !row.read.ok && row.read.code === 'date-order';
  const [order, setOrder] = useState<'' | 'day' | 'month'>('');
  const [blanks, setBlanks] = useState(!row.read.ok ? row.read.blankRows ?? 0 : 0);
  const [leaveOut, setLeaveOut] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!text || cols.length < 2) {
    return <div className="panel err"><h2>Cannot judge</h2><p>{row.read.ok ? '' : row.read.reason}</p></div>;
  }
  const guess = !row.read.ok ? row.read : null;

  function confirm() {
    const mapping = { date, time: time < 0 ? null : time, temperature: temp };
    if (twoWays && !order) { setMsg('Say whether the day or the month comes first.'); return; }
    const r = readLogger(text, { mapping, unit, leaveBlanksOut: leaveOut, ...(order ? { dayFirst: order === 'day' } : {}) });
    if (!r.ok) {
      if (r.blankRows) setBlanks(r.blankRows);
      setMsg(r.code === 'not-rising' ? 'These columns do not give rising times.' : r.reason.replace('Cannot judge: ', ''));
      return;
    }
    const layouts = { ...ctx.state.layouts, [modelKey(text)]: layoutOf(r) };
    ctx.save('saveLayouts', { layouts }, { layouts });
  }

  return (
    <div className="panel err">
      <h2>{guess?.reason ?? 'Cannot judge'}</h2>
      <p className="muted">Say which column is which. The choice is saved for this logger model. The chat agent can suggest them too.</p>
      <div className="row">
        <label>Date <select value={date} onChange={(e) => setDate(Number(e.target.value))}>{cols.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
        <label>Time <select value={time} onChange={(e) => setTime(Number(e.target.value))}><option value={-1}>In the date column</option>{cols.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
        <label>Temperature <select value={temp} onChange={(e) => setTemp(Number(e.target.value))}>{cols.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
        <label>Unit <select value={unit} onChange={(e) => setUnit(e.target.value as 'C' | 'F')}><option value="C">Celsius</option><option value="F">Fahrenheit</option></select></label>
        {twoWays && <label>Date order <select aria-label="Date order" value={order} onChange={(e) => setOrder(e.target.value as 'day' | 'month')}><option value="">Choose</option><option value="day">Day first</option><option value="month">Month first</option></select></label>}
        {blanks > 0 && <label><input type="checkbox" checked={leaveOut} onChange={(e) => setLeaveOut(e.target.checked)} /> Leave out the {blanks} {blanks === 1 ? 'row' : 'rows'} with no temperature</label>}
        <button className="primary" onClick={confirm}>Use these columns</button>
      </div>
      <pre className="record">{text.split(/\r?\n/).slice(sniff!.headerRow, sniff!.headerRow + 6).join('\n')}</pre>
      {msg && <p className="errline">{msg}</p>}
    </div>
  );
}
