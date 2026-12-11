// A built in backend for pictures made with no Jira (vite build --mode mock). It runs the real check code (server/core.ts)
// against a small fake site: an empty project BQL the person made, with the sample's public Hadoop week (real components as labels), and its two saved filters.
import { queueCheck, newRecord, runRecord, repairPreview, possibleTickets, possibleInScope, quickCompare, setCheck, setRepair, watchOf, futureGaps, deskCoverage, deskRun, type Reader, type SavedRecord, type CheckInput, type DeskRecord, type DeskQueue } from '../../../server/core';
import DESK from '../../../../../docs/reports/between-queues/receipts/v7-desk-coverage.json';
// ?redhat=1: Red Hat AMQ Broker's own "7.14.0 Fixed Issues" filter and its plain opposite, as Jira's public search answered
// the app's own check on 9 Dec 2026 (raw/redhat-pair-2026-12-09.json). The page replays those answers key by key.
import REDHAT from '../../../../../docs/submission/between-queues/raw/redhat-pair-2026-12-09.json';
const RH = REDHAT.results[0];
const replay = new Map<string, string[]>((REDHAT.requests as { jql: string; keys: string[] }[]).map((r) => [r.jql, r.keys]));
import { parseJql, evaluate, filterPairs, suggestKeep, quickFix } from '@cg/engine-between-queues';
import { HADOOP_WEEK, EXAMPLE as FIRST } from '@cg/engine-between-queues/fixtures';
// the earlier still 14 (before the first daily run): the saved check exactly as the real watch trigger (watchFn) left it on the development site
import HOURLY from '../../../../../docs/reports/between-queues/receipts/v7-hourly.json';

const issues = HADOOP_WEEK.tickets.map((t, n) => ({ key: `BQL-${n + 1}`, fields: { project: 'BQL', labels: t.components } }));
// a second project whose two filters split it cleanly: every ticket has an owner, so the scan shows a pair that passes
issues.push(...['me', 'ana', 'raj', 'me', 'ana', 'lee', 'raj', 'me'].map((who, n) => ({ key: `PLAT-${n + 1}`, fields: { project: 'PLAT', assignee: who } as any })));
// the Facilities service desk on our development site, as read on 9 Dec 2026 (receipts/v7-desk-coverage.json): its real
// queue rules, and its 21 open requests by key. No request has a region; 5 have a maintenance request type.
const MAINT = new Set(DESK.teamQueues.find((x) => x.name === 'Maintenance Requests')!.keys);
issues.push(...[...MAINT, ...DESK.inNoTeamQueue].map((key) => ({ key, fields: { project: 'FAC', resolution: 'Unresolved', issuetype: 'Service request', region: null, 'request type': MAINT.has(key) ? 'Report a maintenance issue (FAC)' : 'Get IT help (FAC)' } as any })));
const deskQueues: DeskQueue[] = [...DESK.skipped.map((x) => ({ name: x.name, jql: x.name === 'All open' ? DESK.scope : `${DESK.scope} AND assignee = currentUser()` })), ...DESK.teamQueues.map((x) => ({ name: x.name, jql: x.jql }))];
// the stand-in has no asset data, so a region set from iqlFunction("Name = AMER") reads as the region AMER
const plainSets = (jql: string) => jql.replace(/iqlFunction\("Name = (\w+)"\)/g, '($1)');
const SAMPLE = { first: 'labels = common', second: 'labels != common' };
// the sample's two filters first; then filters a team might also have, so the scan can show what it keeps and drops
const filters = new Map([
  ['10268', { id: '10268', name: 'BQL common', jql: `project = BQL AND ${SAMPLE.first}` }],
  ['10269', { id: '10269', name: 'BQL every other label', jql: `project = BQL AND ${SAMPLE.second}` }],
  ['10270', { id: '10270', name: 'PLAT my work', jql: 'project = PLAT AND assignee = currentUser()' }],
  ['10271', { id: '10271', name: "PLAT everyone else's work", jql: 'project = PLAT AND assignee != currentUser()' }],
  ['10272', { id: '10272', name: 'BQL no label', jql: 'project = BQL AND labels is EMPTY' }],
  ['10273', { id: '10273', name: 'SUP open', jql: 'project = SUP AND status = Open' }],
  ['10274', { id: '10274', name: 'SUP done', jql: 'project = SUP AND status = Done' }],
]);
const ROLES = ['first', 'second'];
const fails = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const reader: Reader = {
  async search(jql) {
    // ?jiraerror=1: Jira itself fails, as it does in an outage (the real check code turns it into "not counted")
    if (fails.has('jiraerror')) return { status: 503, json: { errorMessages: ['Service Unavailable'] } };
    if (fails.has('redhat')) { const keys = replay.get(jql); return keys ? { status: 200, json: { issues: keys.map((key) => ({ key })) } } : { status: 400, json: { errorMessages: ['Not in the Red Hat record.'] } }; }
    const q = parseJql(plainSets(jql));
    if (!q.ok) return { status: 400, json: { errorMessages: [q.reason] } };
    const keys = issues.filter((i) => { const r = evaluate(q.node, i, { viewer: 'me' }); return r.ok && r.match; }).map((i) => i.key);
    return { status: 200, json: { issues: keys.map((key) => ({ key })) } };
  },
  // ?noperm=1: the saved filters are shared with someone else, not with you: Jira's own 404 and its own words
  async filter(id) { const f = filters.get(id); return f && !fails.has('noperm') ? { status: 200, json: f } : { status: 404, json: { errorMessages: ['The selected filter is not available to you, perhaps it has been deleted or had its permissions changed.'] } }; },
  async queue() { return { status: 404, json: {} }; },
};

const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const state = {
  prefs: { presentation: q.get('presentation') !== '0' },
  checks: [] as SavedRecord[],
  desks: [] as DeskRecord[],
  undo: [] as { id: string; filterId: string; name: string; old: string; stored: string; at: string }[],
  sample: q.has('nosample') ? null : { projectKey: 'BQL', filters: [...filters.values()].slice(0, 2).map((f, n) => ({ ...f, role: ROLES[n] })), made: 13 },
};
const strip = (a: any) => { const { split: _s, ...rest } = a; return rest; };
const input = (p: any): CheckInput => ({
  scope: p?.scope?.source === 'live' ? { source: 'live', jql: p.scope.jql, label: p.scope.label } : Number(p?.scope?.sprintId) ? { source: 'public', sprintId: Number(p.scope.sprintId) } : p?.scope?.set === 'hadoop' ? { source: 'public', set: 'hadoop' } : { source: 'public' },
  first: p?.first ?? { kind: 'typed', jql: FIRST.first },
  second: p?.second ?? { kind: 'typed', jql: FIRST.second },
});
let n = 0;

/** ?watch=1: the saved check of the live write and undo run on the development site (docs/reports/between-queues/
 *  receipts/v6-write.json, the same run TEST-RUN.md records). The card shows that run's own watch records: passed after
 *  the write, then failed by key after the undo, with the rule change. Only the card is drawn here; nothing is re-made. */
async function seedWatch() {
  const [f1, f2] = state.sample!.filters;
  const i: CheckInput = { scope: { source: 'live', jql: 'project = BQL', label: 'The project BQL' }, first: { kind: 'filter', id: f1.id, name: f1.name }, second: { kind: 'filter', id: f2.id, name: f2.name } };
  const real = HOURLY.checks[0];
  const rec = newRecord({ ...i, name: real.name, keep: 'first' }, await queueCheck(reader, i, state.prefs), new Date(real.watch.lastPassed.at), 'c-watch');
  rec.lastRun = real.lastRun as SavedRecord['lastRun'];
  // the stand-in shows a run of the daily watch, which marks its runs daily (a run of the old hourly watch reads "Watch")
  rec.watch = { ...(real.watch as NonNullable<SavedRecord['watch']>), daily: true };
  state.checks = [rec];
}
/** ?guard=1: the guard's own steps on the sample, in this page: the check is saved, the repair goes into the filter and
 *  passes, then someone edits the filter back. The same functions as the server's guardFilter run the check at once and
 *  work out the tickets not made yet. Nothing here is a record from Jira. */
async function seedGuard() {
  const [f1, f2] = state.sample!.filters;
  const i: CheckInput = { scope: { source: 'live', jql: 'project = BQL', label: 'The project BQL' }, first: { kind: 'filter', id: f1.id, name: f1.name }, second: { kind: 'filter', id: f2.id, name: f2.name } };
  const broken = filters.get(f2.id)!.jql;
  const rec = newRecord({ ...i, name: 'project = BQL split', keep: 'first' }, await queueCheck(reader, i, state.prefs), new Date(Date.now() - 3 * 3600e3), 'c-guard');
  filters.get(f2.id)!.jql = 'project = BQL AND (labels != common OR labels is EMPTY)';
  const passed = watchOf(await runRecord(reader, rec, state.prefs), rec, new Date(Date.now() - 2 * 3600e3));
  filters.get(f2.id)!.jql = broken;
  const w = watchOf(await runRecord(reader, { ...rec, watch: passed }, state.prefs), { ...rec, watch: passed }, new Date());
  rec.watch = { ...w, guard: { filterId: f2.id, filterName: f2.name, by: null, future: w.rules ? futureGaps(w.rules.first, w.rules.second, 'project = BQL') : [] } };
  state.checks = [rec];
}
/** ?unread=1: a saved check that passed on the person's own run; then one of its saved filters is deleted, so the daily
 *  run reads nothing. The same runRecord and watchOf as the server's daily run fill the card: a grey badge, the reason
 *  with the filter's number only, and the person's own pass under "Your last run". */
async function seedUnread() {
  const [f1, f2] = state.sample!.filters;
  const i: CheckInput = { scope: { source: 'live', jql: 'project = BQL', label: 'The project BQL' }, first: { kind: 'filter', id: f1.id, name: f1.name }, second: { kind: 'filter', id: f2.id, name: f2.name } };
  const rec = newRecord({ ...i, name: 'project = BQL split', keep: 'first' }, await queueCheck(reader, i, state.prefs), new Date(Date.now() - 6 * 3600e3), 'c-unread');
  rec.lastRun = { at: new Date(Date.now() - 5 * 3600e3).toISOString(), pass: true, line: `Passed. All ${rec.cases.length} remembered tickets reach one queue each.` };
  const kept = filters.get(f2.id)!;
  filters.delete(f2.id);
  rec.watch = { ...watchOf(await runRecord(reader, rec, state.prefs), rec, new Date()), daily: true };
  filters.set(f2.id, kept);
  state.checks = [rec];
}
const coverage = () => deskCoverage(reader, { projectKey: 'FAC', name: 'Facilities' }, deskQueues);
/** ?deskguard=1: the Facilities desk saved as a check, the new queue the repair names added, then someone edits it so
 *  its empty guards come out. The same deskRun as the server's daily run fills the card. Nothing here is a
 *  record from Jira except the queue rules and the request keys. */
async function seedDeskGuard() {
  const at = Date.now();
  let rec = deskRun({ id: 'd-guard', serviceDeskId: '5', desk: 'Facilities', savedAt: new Date(at - 3 * 3600e3).toISOString(), queues: deskQueues.map((x) => ({ ...x })) }, await coverage(), deskQueues, new Date(at - 3 * 3600e3), 'saved');
  const fix = (await coverage()).repair;
  if (!fix?.ok) return;
  // Jira puts the desk's project in front of what a queue holds, as the live FAC queue showed on 9 Dec 2026
  const held = `project = FAC AND ${fix.queue}`;
  deskQueues.push({ name: 'Not in any team queue', jql: held });
  rec = deskRun(rec, await coverage(), deskQueues, new Date(at - 2 * 3600e3), 'daily');
  // the edit: someone tidies the new queue and takes out its "is EMPTY" guards, the words that made it work
  deskQueues[deskQueues.length - 1] = { name: 'Not in any team queue', jql: held.replace(/ OR region is EMPTY/g, '').replace(/ OR "Request Type" is EMPTY/g, '') };
  rec = deskRun(rec, await coverage(), deskQueues, new Date(at), 'daily');
  state.desks = [rec];
}
const ready = q.has('watch') ? seedWatch() : q.has('unread') ? seedUnread() : q.has('guard') ? seedGuard() : q.has('deskguard') ? seedDeskGuard() : Promise.resolve();

export async function mockCall(name: string, p: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 60));
  await ready;
  try {
    switch (name) {
      case 'deskCoverage': return { ok: true, coverage: await coverage() };
      case 'saveDesk': {
        const rec = deskRun({ id: `d${++n}`, serviceDeskId: '5', desk: 'Facilities', savedAt: new Date().toISOString(), queues: deskQueues.map((x) => ({ ...x })) }, await coverage(), deskQueues, new Date(), 'saved');
        state.desks = [rec];
        return { ok: true, desk: rec };
      }
      case 'runDesk': { const c = await coverage(); state.desks = state.desks.map((d) => (d.id === p.id ? deskRun(d, c, deskQueues, new Date(), 'run') : d)); return { ok: true, desk: state.desks.find((d) => d.id === p.id), coverage: c }; }
      case 'deleteDesk': state.desks = state.desks.filter((d) => d.id !== p.id); return { ok: true, desks: state.desks };
      case 'getState': return { ok: true, prefs: state.prefs, checks: state.checks, desks: state.desks, undo: state.undo, sample: state.sample, fairUse: { ok: true } };
      case 'setPrefs': state.prefs = { presentation: !!p.presentation }; return { ok: true, prefs: state.prefs };
      case 'check': return { ok: true, answer: strip(await queueCheck(reader, input(p), state.prefs)) };
      case 'opening': {
        if (q.has('redhat')) {
          const i: CheckInput = { scope: { source: 'live', jql: RH.scope, label: 'Red Hat AMQ Broker 7.14.0: its stories, epics, bugs and vulnerabilities' }, first: { kind: 'typed', jql: RH.first, name: 'Our opposite: documentation and testing' }, second: { kind: 'typed', jql: RH.second, name: 'Red Hat: 7.14.0 Fixed Issues' } };
          return { ok: true, read: 1, pairs: 1, checked: 1, open: { input: i, answer: strip(await queueCheck(reader, i, state.prefs)) } };
        }
        // ?own=1: a site with saved filters, so the page opens on the pair that loses the most tickets; else an empty site
        if (!q.has('own')) return { ok: true, read: 0, pairs: 0, checked: 0, open: null };
        const pairs = filterPairs([...filters.values()]);
        let best: any = null;
        for (const x of pairs.filter((y) => y.leaks)) {
          const i: CheckInput = { scope: { source: 'live', jql: x.scope, label: x.scope }, first: { kind: 'filter', id: x.first.id, name: x.first.name }, second: { kind: 'filter', id: x.second.id, name: x.second.name } };
          const a = await queueCheck(reader, i, state.prefs);
          if (a.state === 'faulty' && (!best || a.missing.length + a.twice.length > best.answer.missing.length + best.answer.twice.length)) best = { input: i, answer: strip(a) };
        }
        return { ok: true, read: filters.size, pairs: pairs.length, checked: pairs.filter((y) => y.leaks).length, open: best };
      }
      case 'repair': {
        const i = input(p);
        const before = await queueCheck(reader, i, state.prefs);
        // the same choice the server makes: with no queue named, keep the one that names what it takes
        const named = p.keep === 'second' || p.keep === 'first' ? p.keep : null;
        const suggested = named ? null : suggestKeep(before.rules.first, before.rules.second);
        const keep = named ?? suggested!.keep;
        const fix = repairPreview(before, keep);
        if (!fix.ok) return { ok: true, before: strip(before), fix, keep, why: suggested?.why ?? null };
        const after = await queueCheck(reader, { scope: i.scope, first: { kind: 'typed', jql: fix.first }, second: { kind: 'typed', jql: fix.second } }, state.prefs);
        const quick = quickFix(before.rules.first, before.rules.second, keep === 'first' ? 'second' : 'first', before.scopeJql ?? undefined);
        return { ok: true, before: strip(before), fix, after: strip(after), quick, keep, why: suggested?.why ?? null };
      }
      case 'possible': return { ok: true, possible: possibleInScope(p.first, p.second, p.scope ?? '') };
      case 'quickCompare': return { ok: true, ...quickCompare() };
      case 'checkSet': return { ok: true, set: await setCheck(reader, { scope: p.scope, queues: p.queues }, state.prefs) };
      case 'repairSet': return { ok: true, repair: await setRepair(reader, { scope: p.scope, queues: p.queues }, state.prefs) };
      case 'writeRepair': {
        // the same steps as the server: work the repair out again, write only the text the person confirmed, keep ORDER BY, read back
        const i = input(p);
        const before = await queueCheck(reader, i, state.prefs);
        const fix = repairPreview(before, p.keep === 'second' ? 'second' : 'first');
        if (!fix.ok) return { ok: false, error: fix.reason };
        const src = i[fix.changed];
        if (src.kind !== 'filter') return { ok: false, error: 'This rule is a typed rule, not saved in Jira, so there is nothing to write. Copy it instead.' };
        const full = fix.changed === 'first' ? fix.firstFull : fix.secondFull;
        if (p.confirm !== full) return { ok: false, error: 'The repair changed since you looked, so nothing was written. Preview the repair again.' };
        const f = filters.get(src.id)!;
        const order = /\border\s+by\b[\s\S]*$/i.exec(f.jql)?.[0] ?? '';
        const rec = { id: `u${++n}`, filterId: f.id, name: f.name, old: f.jql, stored: order ? `${full} ${order}` : full, at: new Date().toISOString() };
        f.jql = rec.stored;
        state.undo = [rec, ...state.undo];
        return { ok: true, written: rec, sameAsAsked: true, after: strip(await queueCheck(reader, i, state.prefs)) };
      }
      case 'undoRepair': {
        const rec = state.undo.find((u) => u.id === p.id);
        if (!rec) return { ok: false, error: 'That repair is not in your list, so there is nothing to undo.' };
        const f = filters.get(rec.filterId)!;
        if (f.jql !== rec.stored) return { ok: false, error: `Filter "${rec.name}" was changed after the repair, so it is left as it is.` };
        f.jql = rec.old;
        state.undo = state.undo.filter((u) => u.id !== p.id);
        return { ok: true, restored: { filterId: f.id, name: f.name, jql: f.jql }, undo: state.undo };
      }
      case 'saveCheck': {
        const i = input(p);
        const a = await queueCheck(reader, i, state.prefs);
        const rec = newRecord({ ...i, name: p.name, keep: p.keep === 'second' ? 'second' : 'first' }, a, new Date('2026-12-08T15:00:00Z'), `c${++n}`);
        const r = await runRecord(reader, rec, state.prefs);
        rec.lastRun = { at: new Date().toISOString(), pass: r.pass, line: r.line, failing: r.failing };
        state.checks = [rec, ...state.checks];
        return { ok: true, check: rec };
      }
      case 'runCheck': {
        const k = state.checks.findIndex((c) => c.id === p.id);
        const r = await runRecord(reader, state.checks[k], state.prefs);
        state.checks[k] = { ...state.checks[k], lastRun: { at: new Date().toISOString(), pass: r.pass, line: r.line, failing: r.failing } };
        return { ok: true, check: state.checks[k], run: { pass: r.pass, line: r.line, failing: r.failing }, answer: strip(r.answer) };
      }
      case 'setCheckRules': {
        const k = state.checks.findIndex((c) => c.id === p.id);
        const rec = state.checks[k];
        state.checks[k] = p.restore ? { ...rec, first: rec.original.first, second: rec.original.second } : { ...rec, ...(p.first ? { first: p.first } : {}), ...(p.second ? { second: p.second } : {}) };
        return { ok: true, check: state.checks[k] };
      }
      case 'deleteCheck': state.checks = state.checks.filter((c) => c.id !== p.id); return { ok: true, checks: state.checks };
      case 'sources': return { ok: true, projects: [{ key: 'BQL', name: 'Between Queues sprint' }, { key: 'PLAT', name: 'Platform' }], filters: [...filters.values()], queues: [{ serviceDeskId: '5', queueId: '1', name: 'All open', project: 'FAC Facilities' }], couldNotRead: [] };
      case 'scanPairs': return { ok: true, read: filters.size, pairs: filterPairs([...filters.values()]).map((x) => ({ scope: x.scope, why: x.why, leaks: x.leaks, repair: x.repair, changed: x.changed, more: x.more, first: { kind: 'filter', id: x.first.id, name: x.first.name }, second: { kind: 'filter', id: x.second.id, name: x.second.name } })) };
      case 'applyToSampleFilter': filters.get(p.id)!.jql = p.jql; return { ok: true, id: p.id, jql: p.jql };
      case 'createSample': return { ok: true, sample: state.sample };
      case 'removeSample': state.sample = null; return { ok: true, line: 'Removed 10 work items, 2 items. Nothing else was touched.' };
    }
    return { ok: false, error: `no mock for ${name}` };
  } catch (e) {
    return { ok: false, error: String((e as Error).message) };
  }
}
