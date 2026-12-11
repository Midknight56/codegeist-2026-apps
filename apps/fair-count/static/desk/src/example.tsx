// Two examples that need nothing from the site: the point on the first screen, and five public trackers read by the same rule.
import React, { useState } from 'react';
import { APACHE_HISTORY, FOLLOW_UPS, PUBLIC_TABLES, sampleTickets } from '@cg/engine-fair-count/fixtures';
import { Bars, CellPage, openPath } from './App';
import { analyse, buildTable, DEFAULT_SETTINGS, EVANS_2001, type Cell } from './model';
import PUBLIC_CASES from './public-cases.json';

const WORDS = { row: { one: 'release', many: 'releases' }, col: { one: 'component', many: 'components' } };
const none = () => {};

/** On the first screen, before anything is loaded: the same tickets by count and by share. */
export function FirstExample() {
  const table = buildTable(sampleTickets());
  const cells = analyse(table, EVANS_2001);
  return (
    <div className="example">
      <p className="muted small">An example, from tickets inside the app:</p>
      <Bars table={table} rules={EVANS_2001} kind="login loop" kinds={['login loop']} setKind={none} onOpen={none} cells={cells} counted={null} onSettings={none} words={{ row: WORDS.row, col: { one: 'kind', many: 'kinds' } }} />
    </div>
  );
}

const PROJECTS = ['KAFKA', 'SPARK', 'FLINK'];

/** Every case behind the figure on the page, worked out ahead (public-compute.ts): reading it costs nothing. */
export function publicCases() {
  return PUBLIC_CASES;
}

/** The components of a public tracker where the release with the most bugs is not the one with more than its share. */
export function publicKinds(project: string): string[] {
  return PUBLIC_CASES.filter((c) => c.project === project).map((c) => c.col);
}
const search = (project: string) => `https://issues.apache.org/jira/issues/?jql=${encodeURIComponent(`project = ${project} AND issuetype = Bug AND affectedVersion is not EMPTY AND component is not EMPTY AND created >= "2022-12-08" AND created < "2026-12-08"`)}`;

/** "share 7 of 18, count 2 of 20", or why it could not be followed. */
function followed(project: string, component: string): string {
  const r = FOLLOW_UPS.rows.find((x) => x.project === project && x.component === component);
  if (!r || !r.share || !r.most) return 'no released patch to compare';
  return `share ${r.share.fixedInPatch} of ${r.share.bugs}, count ${r.most.fixedInPatch} of ${r.most.bugs}`;
}

export function PublicAll() {
  const [all, setAll] = useState(false);
  const cases = publicCases();
  const trackers = [...new Set(cases.map((c) => c.project))];
  return (
    <div className="card">
      <h3>All {cases.length}, so you can check them</h3>
      <p className="muted small">Versions with at least 50 of these bugs are compared. The bugs behind each tracker: {trackers.map((p) => <a key={p} href={search(p)} onClick={(e) => void openPath(e, search(p))}>{p} </a>)}</p>
      <p>We asked what the project fixed next. {FOLLOW_UPS.followed} of the {FOLLOW_UPS.cases} could be followed to a released patch on both sides: in {FOLLOW_UPS.towardShare} the next patch fixed a larger part of the bugs of the release the share named, in {FOLLOW_UPS.towardCount} of the one the count named, and {FOLLOW_UPS.same} tied. That is no more than luck would give, so the next patch does not settle which is right. The share says where a kind is crowded, not what a team will fix.</p>
      <table className="grid">
        <thead><tr><th>Tracker</th><th>Component</th><th>Most bugs</th><th>More than its share</th><th>Next patch fixed</th></tr></thead>
        <tbody>{(all ? cases : cases.slice(0, 6)).map(({ project, col, b }) => (
          <tr key={`${project} ${col}`}><td>{project}</td><td>{col}</td><td>{b.byCount!.row}: {b.byCount!.a} of {b.totalOfKind}</td><td>{b.byShare!.row}: {b.byShare!.a} of its {b.byShare!.rowTotal}{b.byShare!.ratio === null ? ', only there' : `, ${b.byShare!.ratio.toFixed(1)} times`}</td><td>{followed(project, col)}</td></tr>
        ))}</tbody>
      </table>
      {cases.length > 6 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show the first 6' : `Show all ${cases.length}`}</button>}
    </div>
  );
}

export function PublicExample({ start }: { start?: { project?: string; kind?: string; row?: string } } = {}) {
  const [project, setProject] = useState(start?.project ?? 'KAFKA');
  const [kind, setKind] = useState(start?.kind ?? '');
  const [open, setOpen] = useState<Cell | null>(() => (start?.row ? analyse(PUBLIC_TABLES[start.project ?? 'KAFKA'], EVANS_2001).find((c) => c.row === start.row && c.col === start.kind) ?? null : null));
  const table = PUBLIC_TABLES[project];
  const kinds = publicKinds(project);
  const shown = kinds.includes(kind) ? kind : kinds[0];
  const cells = analyse(table, EVANS_2001);
  const publicState: any = { settings: { ...DEFAULT_SETTINGS, source: 'sample' }, book: {}, counted: null, ledger: null, sample: null, project: null };
  return (
    <section>
      <div className="banner">Real bugs from a public tracker, not your tickets: {project} on issues.apache.org, four years to 7 December 2026, read by the same rule. Rows are the versions a bug affects, kinds are components. Many cells are tested at once, so some results are chance.</div>
      <div className="row">
        <label className="inline">Tracker <select value={project} onChange={(e) => { setProject(e.target.value); setKind(''); }}>{PROJECTS.map((p) => <option key={p}>{p}</option>)}</select></label>
        <span className="muted small">In {kinds.length} of its components the count names another release than the share.</span>
      </div>
      <Bars table={table} rules={EVANS_2001} kind={shown} kinds={kinds} setKind={setKind} onOpen={setOpen} cells={cells} counted={null} onSettings={none} words={WORDS} />
      <p className="muted small">Click a bar to open its cell page, with the real counts, the trend over time and the bugs on the tracker.</p>
      {open && <div className="scrim" onClick={() => setOpen(null)} />}
      {open && <CellPage cell={open} cells={cells} state={publicState} close={() => setOpen(null)} openItem={none} real={{ project, earlier: (APACHE_HISTORY.history[project]?.[`${open.row}|${open.col}`] ?? []).slice(0, -1).map((ratio, i) => ({ on: APACHE_HISTORY.dates[i], ratio })) }} />}
      <PublicAll />
    </section>
  );
}
