import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  suggestKeep, splitSet, setHeadline, runSet,
  parseJql, printJql, evaluate, complement, withinScope, split, headline, runRules, makeCheck, runCheck, repairFor,
  possibleTickets, readVerdict, type Split,
} from '../src';
import { PUBLIC_SPRINTS, publicTickets, EXAMPLE, SAMPLE_PAIR, OWNER_EXAMPLE, TWO_FIELDS, OWNER_TRAP, PUBLIC_SOURCE, noOwnerShare, HADOOP_WEEK, XWIKI_RELEASE, XWIKI_AFTER, setTickets } from '../src/fixtures';

const sprint = (id: number) => publicTickets(id);
const run = (id: number, first: string, second: string, viewer?: string) => {
  const r = runRules(sprint(id), first, second, { viewer });
  if (!r.ok) throw new Error(r.reason);
  return r.split;
};

describe("the first screen: XWiki's own release notes filter, on the release's 90 tickets as public on 11 Feb 2025", () => {
  const rel = () => { const r = runRules(setTickets(XWIKI_RELEASE), EXAMPLE.first, EXAMPLE.second, {}); if (!r.ok) throw new Error(r.reason); return r.split; };
  it('the second queue is the filter the project saved, word for word, inside its scope', () => {
    expect(XWIKI_RELEASE.filter).toMatchObject({ id: '16837', name: 'Issues fixed in XWiki 16.10.0' });
    expect(XWIKI_RELEASE.filter.jql).toContain(EXAMPLE.second);
    expect(EXAMPLE.first).toBe(EXAMPLE.second.replace('!=', '='));
  });
  it('90 tickets: 22 for developers only, 65 counted, 3 with no component in neither, as the forum post said', () => {
    const s = rel();
    expect([s.total, s.first, s.second, s.neither.length, s.both.length]).toEqual([90, 22, 65, 3, 0]);
    expect(s.neither).toEqual(['XWIKI-22484', 'XWIKI-22627', 'XWIKI-22649']);
    expect(headline(s)).toBe('90 tickets. 3 missing. 0 in both queues.');
  });
  it('the repair takes the 3 tickets and nothing else', () => {
    const r = runRules(setTickets(XWIKI_RELEASE), EXAMPLE.first, `${EXAMPLE.second} OR component is EMPTY`, {});
    expect(r.ok && [r.split.neither.length, r.split.both.length, r.split.second]).toEqual([0, 0, 68]);
  });
  it('what happened next adds up: the numbers on the screen are the recorded ones', () => {
    const rec = JSON.parse(readFileSync(new URL('./recorded/xwiki-release-filters.json', import.meta.url), 'utf8'));
    const ok = rec.rows.filter((r: any) => !r.error);
    expect(ok.length).toBe(XWIKI_AFTER.releaseFilters);
    expect(ok.filter((r: any) => r.empty > 0).length).toBe(XWIKI_AFTER.filtersDroppingNow);
    expect(ok.reduce((n: number, r: any) => n + r.empty, 0)).toBe(XWIKI_AFTER.ticketsDroppedNow);
    for (const r of ok) expect(r.counted + r.dev + r.empty, r.dashboard).toBe(r.scope);
    expect(rec.facts.fixedNoComponentSinceRule).toBe(XWIKI_AFTER.fixedNoComponentSinceRule);
  });
});

describe('the sample pair: one component and every other, on a real week of Apache Hadoop tickets', () => {
  const EXAMPLE = SAMPLE_PAIR;
  const week = () => { const r = runRules(setTickets(HADOOP_WEEK), EXAMPLE.first, EXAMPLE.second, {}); if (!r.ok) throw new Error(r.reason); return r.split; };
  it('10 open tickets made 6 to 12 May 2019: 2 in common, 4 in every other component, 4 with no component in neither', () => {
    expect(HADOOP_WEEK).toMatchObject({ project: 'HADOOP', from: '2019-05-06', to: '2019-05-12' });
    const s = week();
    expect([s.total, s.first, s.second, s.neither.length, s.both.length]).toEqual([10, 2, 4, 4, 0]);
    expect(s.neither).toEqual(['HADOOP-16295', 'HADOOP-16296', 'HADOOP-16297', 'HADOOP-16300']);
    expect(headline(s)).toBe('10 tickets. 4 missing. 0 in both queues.');
  });
  it('no viewer is needed: the answer is the same whoever looks', () => {
    for (const viewer of [undefined, 'you', 'someone']) {
      const r = runRules(setTickets(HADOOP_WEEK), EXAMPLE.first, EXAMPLE.second, { viewer });
      expect(r.ok && r.split.neither).toEqual(week().neither);
    }
  });
  it('a ticket with common and another component is in the first queue only: != means "does not contain"', () => {
    const s = week();
    expect(s.onlyFirst).toContain('HADOOP-16303');
    expect(s.onlySecond).not.toContain('HADOOP-16303');
  });
  it('the repair takes the 4 empty tickets and nothing else', () => {
    const r = runRules(setTickets(HADOOP_WEEK), EXAMPLE.first, `${EXAMPLE.second} OR component is EMPTY`, {});
    expect(r.ok && [r.split.neither.length, r.split.both.length, r.split.second]).toEqual([0, 0, 8]);
  });
});

describe("my work, and everyone else's work (public sprint 4, under Try other rules)", () => {
  it("the viewer owns none, so everyone else's work should hold all 12; it holds 5 and 7 are missing", () => {
    expect(OWNER_EXAMPLE).toMatchObject({ first: OWNER_TRAP.first, second: OWNER_TRAP.second, sprintId: 4 });
    const s = run(4, OWNER_EXAMPLE.first, OWNER_EXAMPLE.second, 'you');
    expect([s.total, s.first, s.second, s.neither.length, s.both.length]).toEqual([12, 0, 5, 7, 0]);
    expect(headline(s)).toBe('12 tickets. 7 missing. 0 in both queues.');
  });
  it('the share of tickets with no owner is a fact about the data: 45 of 61 rows, 32 of 44 tickets', () => {
    expect(noOwnerShare()).toEqual({ rows: 61, rowsNoOwner: 45, tickets: 44, ticketsNoOwner: 32 });
  });
});

describe('equal totals hide a bad split (two fields, public sprint 4)', () => {
  it('assigned and estimated: 1 first only, 3 second only, 4 both, 4 neither; queues 5 and 7', () => {
    const s = run(4, TWO_FIELDS.first, TWO_FIELDS.second);
    expect(s.total).toBe(12);
    expect(s.first).toBe(5);
    expect(s.second).toBe(7);
    expect(s.onlyFirst).toHaveLength(1);
    expect(s.onlySecond).toHaveLength(3);
    expect(s.both).toHaveLength(4);
    expect(s.neither).toHaveLength(4);
    expect(headline(s)).toBe('12 tickets. 4 missing. 4 in both queues.');
  });
  it('the two keys that explain it: 4660 has neither, 4662 has both', () => {
    const s = run(4, TWO_FIELDS.first, TWO_FIELDS.second);
    expect(s.neither).toContain('JSWSERVER-4660');
    expect(s.both).toContain('JSWSERVER-4662');
  });
});

describe('repair preserves the counters', () => {
  it('keep the assigned queue, send the rest to the second: 5 and 7 again, nothing missing or twice', () => {
    const fix = repairFor(TWO_FIELDS.first, TWO_FIELDS.second, 'first');
    expect(fix.ok).toBe(true);
    if (!fix.ok) return;
    expect(fix.second).toBe('assignee is EMPTY');
    const s = run(4, fix.first, fix.second);
    expect([s.first, s.second, s.neither.length, s.both.length]).toEqual([5, 7, 0, 0]);
    expect(headline(s)).toBe('12 tickets. 0 missing. 0 in both queues.');
  });
  it('a saved check passes on the repair and fails again, on the same tickets, when the old rule comes back', () => {
    const before = run(4, TWO_FIELDS.first, TWO_FIELDS.second);
    const check = makeCheck({ name: 'Sprint 4 triage', scope: 'public:4', first: TWO_FIELDS.first, second: TWO_FIELDS.second, keep: 'first' }, before);
    expect(check.cases.map((c) => c.key)).toEqual(expect.arrayContaining(['JSWSERVER-4660', 'JSWSERVER-4662']));
    expect(check.cases).toHaveLength(8);
    expect(check.cases.find((c) => c.key === 'JSWSERVER-4660')!.expect).toBe('second');
    expect(check.cases.find((c) => c.key === 'JSWSERVER-4662')!.expect).toBe('first');
    const fix = repairFor(TWO_FIELDS.first, TWO_FIELDS.second, 'first');
    if (!fix.ok) throw new Error('no repair');
    const good = runCheck(check, run(4, fix.first, fix.second));
    expect(good.pass).toBe(true);
    expect(good.failing).toEqual([]);
    const again = runCheck(check, run(4, TWO_FIELDS.first, TWO_FIELDS.second));
    expect(again.pass).toBe(false);
    expect(again.failing.map((f) => f.key)).toEqual(expect.arrayContaining(['JSWSERVER-4660', 'JSWSERVER-4662']));
    expect(again.failing.find((f) => f.key === 'JSWSERVER-4660')!.got).toBe('neither');
    expect(again.failing.find((f) => f.key === 'JSWSERVER-4662')!.got).toBe('both');
  });
  it('a remembered ticket that left the scope is named, not counted as a pass', () => {
    const before = run(4, TWO_FIELDS.first, TWO_FIELDS.second);
    const check = makeCheck({ name: 'x', scope: 'public:4', first: TWO_FIELDS.first, second: TWO_FIELDS.second, keep: 'first' }, before);
    const gone: Split = { ...before, keys: before.keys.filter((k) => k !== 'JSWSERVER-4660'), neither: before.neither.filter((k) => k !== 'JSWSERVER-4660') };
    const r = runCheck(check, gone);
    expect(r.failing.find((f) => f.key === 'JSWSERVER-4660')!.got).toBe('gone');
  });
  it('keeping the second queue makes the first its complement instead', () => {
    const fix = repairFor(TWO_FIELDS.first, TWO_FIELDS.second, 'second');
    if (!fix.ok) throw new Error('no repair');
    const s = run(4, fix.first, fix.second);
    expect([s.second, s.neither.length, s.both.length]).toEqual([7, 0, 0]);
    expect(s.first).toBe(5);
  });
});

describe("the user's reported query: mine, and owner differs from me", () => {
  it('misses 7 of 12 in sprint 4 and 10 of 13 in sprint 5', () => {
    expect(run(4, OWNER_TRAP.first, OWNER_TRAP.second, 'me').neither).toHaveLength(7);
    const s5 = run(5, OWNER_TRAP.first, OWNER_TRAP.second, 'me');
    expect([s5.neither.length, s5.total]).toEqual([10, 13]);
  });
  it('across the five public sprints: 7/12, 10/13, 10/13, 7/10, 11/13 = 45 of 61, 32 distinct tickets', () => {
    const per = PUBLIC_SPRINTS.map((p) => run(p.sprintId, OWNER_TRAP.first, OWNER_TRAP.second, 'me'));
    expect(per.map((s) => `${s.neither.length}/${s.total}`)).toEqual(['7/12', '10/13', '10/13', '7/10', '11/13']);
    expect(per.reduce((n, s) => n + s.neither.length, 0)).toBe(45);
    expect(per.reduce((n, s) => n + s.total, 0)).toBe(61);
    expect(new Set(per.flatMap((s) => s.neither)).size).toBe(32);
  });
  it('the result does not depend on who the viewer is', () => {
    expect(run(4, OWNER_TRAP.first, OWNER_TRAP.second, 'someone').neither).toHaveLength(7);
  });
  it('including empty owners in the second rule restores coverage', () => {
    const fix = repairFor(OWNER_TRAP.first, OWNER_TRAP.second, 'first');
    if (!fix.ok) throw new Error('no repair');
    expect(fix.second).toBe('assignee != currentUser() OR assignee is EMPTY');
    for (const p of PUBLIC_SPRINTS) {
      const s = run(p.sprintId, fix.first, fix.second, 'me');
      expect([s.neither.length, s.both.length]).toEqual([0, 0]);
    }
  });
});

describe('Jira empty value rules (support.atlassian.com, JQL operators)', () => {
  const t = (fields: Record<string, unknown>) => ({ key: 'X-1', fields });
  const yes = (jql: string, fields: Record<string, unknown>, viewer = 'me') => {
    const p = parseJql(jql);
    if (!p.ok) throw new Error(p.reason);
    const r = evaluate(p.node, t(fields), { viewer });
    if (!r.ok) throw new Error(r.reason);
    return r.match;
  };
  it('!= does not match an empty field', () => expect(yes('assignee != currentUser()', { assignee: null })).toBe(false));
  it('NOT field = value is the same as field != value, so it skips empty too', () => expect(yes('NOT assignee = currentUser()', { assignee: null })).toBe(false));
  it('not in skips empty', () => expect(yes('assignee not in (a, b)', { assignee: null })).toBe(false));
  it('is EMPTY and is not EMPTY', () => {
    expect(yes('assignee is EMPTY', { assignee: null })).toBe(true);
    expect(yes('assignee is not EMPTY', { assignee: null })).toBe(false);
    expect(yes('assignee IS NULL', { assignee: null })).toBe(true);
  });
  it('a zero point estimate counts as present, a missing one as absent', () => {
    expect(yes('"Story Points" is not EMPTY', { 'story points': 0 })).toBe(true);
    expect(yes('"Story Points" is EMPTY', { 'story points': null })).toBe(true);
    expect(yes('"Story Points" > 0', { 'story points': 0 })).toBe(false);
    expect(yes('"Story Points" >= 0', { 'story points': 0 })).toBe(true);
  });
  it('sprint 8 holds a zero point ticket and it counts as estimated', () => {
    const zero = sprint(8).find((x) => x.fields['story points'] === 0)!;
    expect(zero).toBeTruthy();
    expect(run(8, TWO_FIELDS.first, TWO_FIELDS.second).onlyFirst.concat(run(8, TWO_FIELDS.first, TWO_FIELDS.second).onlySecond, run(8, TWO_FIELDS.first, TWO_FIELDS.second).both)).toContain(zero.key);
  });
  it('AND binds tighter than OR, and parentheses change it', () => {
    expect(yes('assignee is EMPTY OR assignee = me AND "Story Points" is EMPTY', { assignee: 'me', 'story points': 3 })).toBe(false);
    expect(yes('(assignee is EMPTY OR assignee = me) AND "Story Points" is EMPTY', { assignee: null, 'story points': null })).toBe(true);
  });
  it('field names and keywords ignore case; ORDER BY is dropped', () => {
    const p = parseJql('Assignee IS not empty order by created DESC');
    expect(p.ok).toBe(true);
    if (p.ok) expect(printJql(p.node)).toBe('assignee is not EMPTY');
  });
});

describe('scope edges', () => {
  it('a parenthesised OR stays inside the selected sprint', () => {
    expect(withinScope('project = JSWSERVER AND sprint = 4', 'assignee is EMPTY OR "Story Points" is EMPTY'))
      .toBe('(project = JSWSERVER AND sprint = 4) AND (assignee is EMPTY OR "Story Points" is EMPTY)');
  });
  it('a rule with its own ORDER BY loses it inside the scope', () => {
    expect(withinScope('sprint = 4', 'assignee is EMPTY ORDER BY rank')).toBe('(sprint = 4) AND (assignee is EMPTY)');
  });
  it('split ignores keys a rule returns from outside the scope', () => {
    const s = split(['A-1', 'A-2'], ['A-1', 'Z-9'], ['A-2']);
    expect([s.total, s.first, s.second, s.neither.length, s.both.length]).toEqual([2, 1, 1, 0, 0]);
  });
});

describe('unsupported or partial results never look clean', () => {
  it('an unsupported expression is marked unevaluated, with the reason', () => {
    for (const q of ['summary ~ "login"', 'status WAS "Done"', 'assignee in membersOf("team")', 'updated > startOfWeek()']) {
      const r = runRules(sprint(4), q, TWO_FIELDS.second, {});
      expect(r.ok, q).toBe(false);
      if (!r.ok) expect(r.reason).toMatch(/cannot (read|be read)|not supported|unevaluated/i);
    }
  });
  it('a field the public sprint does not hold is unevaluated, not false', () => {
    const r = runRules(sprint(4), 'priority = High', TWO_FIELDS.second, {});
    expect(r.ok).toBe(false);
  });
  it('a partial read gives a partial verdict, never a clean one', () => {
    const clean = split(['A-1'], ['A-1'], []);
    expect(readVerdict(clean, { complete: true }).state).toBe('clean');
    for (const status of ['denied', 'filter-deleted', 'page-failed', 'capped'] as const) {
      const v = readVerdict(clean, { complete: false, status });
      expect(v.state).toBe('partial');
      expect(v.line).not.toMatch(/0 missing/);
    }
    expect(readVerdict(split(['A-1'], [], []), { complete: true }).state).toBe('faulty');
  });
});

describe('possible tickets (not yet created)', () => {
  it('lists each combination the rules read, with its assumptions, and no Jira key', () => {
    const rows = possibleTickets(TWO_FIELDS.first, TWO_FIELDS.second);
    expect(rows.ok).toBe(true);
    if (!rows.ok) return;
    expect(rows.rows.length).toBe(9); // owner: me, someone else, nobody x estimate: none, zero, some
    const lost = rows.rows.filter((r) => r.group === 'neither');
    expect(lost.length).toBeGreaterThan(0);
    for (const r of rows.rows) {
      expect(r).not.toHaveProperty('key');
      expect(r.label).toMatch(/^A possible ticket/);
    }
    expect(lost.every((r) => r.assumptions.assignee === 'nobody' && r.assumptions['story points'] === 'none')).toBe(true);
  });
  it('the repaired pair leaves no possible ticket out and none twice', () => {
    const fix = repairFor(OWNER_TRAP.first, OWNER_TRAP.second, 'first');
    if (!fix.ok) throw new Error('no repair');
    const rows = possibleTickets(fix.first, fix.second);
    if (!rows.ok) throw new Error(rows.reason);
    expect(rows.rows.every((r) => r.group === 'first' || r.group === 'second')).toBe(true);
  });
  it('a field it cannot predict is said plainly', () => {
    const rows = possibleTickets('priority = High', 'summary ~ "login"');
    expect(rows.ok).toBe(false);
    if (!rows.ok) expect(rows.reason).toMatch(/summary/);
  });
});

describe('complement under empty values', () => {
  it('matches exactly the tickets the rule does not, for every possible ticket', () => {
    const rules = ['assignee = currentUser()', 'assignee != currentUser()', '"Story Points" > 2', 'assignee is EMPTY AND "Story Points" is not EMPTY', 'NOT (assignee = currentUser() OR "Story Points" in (1, 2))'];
    const owners = ['me', 'other', null];
    const points = [null, 0, 2, 5];
    for (const q of rules) {
      const p = parseJql(q);
      if (!p.ok) throw new Error(p.reason);
      const c = complement(p.node);
      for (const a of owners) for (const sp of points) {
        const ticket = { key: 'X-1', fields: { assignee: a, 'story points': sp } };
        const m = evaluate(p.node, ticket, { viewer: 'me' });
        const n = evaluate(c, ticket, { viewer: 'me' });
        if (!m.ok || !n.ok) throw new Error('unreadable');
        expect(m.match !== n.match, `${q} / ${printJql(c)} on ${a},${sp}`).toBe(true);
      }
    }
  });
});

describe('the public source is pinned', () => {
  it('names the revision, the licence and the credit', () => {
    expect(PUBLIC_SOURCE.revision).toBe('8f00be06725ea5d017223bd88e66c2cd5298c97b');
    expect(PUBLIC_SOURCE.licence).toBe('CC BY 4.0');
    expect(PUBLIC_SOURCE.credit).toMatch(/Montgomery/);
    expect(PUBLIC_SPRINTS.map((s) => s.sprintId)).toEqual([4, 5, 6, 8, 12]);
    expect(PUBLIC_SPRINTS[0].start).toBe('2012-02-28');
  });
});

describe('a partial read lists no problem tickets', () => {
  it('says nothing about missing tickets when the scope was not read to the end', () => {
    const v = readVerdict(split(['A-1', 'A-2'], [], []), { complete: false, status: 'capped' });
    expect(v.line).not.toMatch(/missing|twice/);
  });
});

describe('a repair inside a scope', () => {
  it('drops the parts of the kept rule that the scope already fixes', () => {
    const fix = repairFor('project = BQ AND assignee is not EMPTY', 'project = BQ AND "Story point estimate" is not EMPTY', 'first', 'project = BQ');
    expect(fix.ok && fix.second).toBe('assignee is EMPTY');
    expect(fix.ok && fix.secondFull).toBe('project = BQ AND assignee is EMPTY');
  });
  it('keeps every part when the scope does not hold it', () => {
    const fix = repairFor('project = BQ AND assignee = currentUser()', 'x is EMPTY', 'first', 'sprint = 4');
    expect(fix.ok && fix.second).toBe('project != BQ OR assignee != currentUser() OR assignee is EMPTY');
  });
  it('wraps an OR in brackets inside the scope', () => {
    const fix = repairFor('assignee = currentUser()', 'x is EMPTY', 'first', 'project = BQ');
    expect(fix.ok && fix.secondFull).toBe('project = BQ AND (assignee != currentUser() OR assignee is EMPTY)');
  });
  it('keeps a function it cannot run, so Jira can', () => {
    const fix = repairFor('sprint in openSprints()', 'x is EMPTY', 'first');
    expect(fix.ok && fix.second).toBe('sprint not in openSprints() OR sprint is EMPTY');
  });
});

describe('which queue to keep: the one that names what it takes', () => {
  it('keeps the queue with no "not" and says why in one line', () => {
    const k = suggestKeep('project = BQ AND component = common', 'project = BQ AND component != common');
    expect(k.keep).toBe('first');
    expect(k.why).toMatch(/second.*component/);
  });
  it('keeps the second when the first is the "everything else" queue', () => {
    expect(suggestKeep('assignee != currentUser()', 'assignee = currentUser()').keep).toBe('second');
  });
  it('both written the same way: keeps the first and says so', () => {
    const k = suggestKeep('labels = a', 'labels = b');
    expect(k.keep).toBe('first');
    expect(k.why).toMatch(/same way/);
  });
});

describe("the reader agrees with Jira: 10 rules, run by jira.xwiki.org itself on 166 fixed tickets of 3 recent releases", () => {
  // recorded with packages/engines/between-queues/tools/extract-xwiki.py (public, no sign in); 4 of the tickets have no component
  const rec = JSON.parse(readFileSync(new URL('./recorded/xwiki-jira-rules.json', import.meta.url), 'utf8')) as {
    tickets: { key: string; type: string; components: string[] }[]; answers: { rule: string; keys: string[] }[];
  };
  const live = rec.tickets.map((t) => ({ key: t.key, fields: { component: t.components, issuetype: t.type } }));
  it('holds 166 tickets, 4 with no component, and Jira\'s answer for 10 rules', () => {
    expect(rec.tickets).toHaveLength(166);
    expect(rec.tickets.filter((t) => !t.components.length)).toHaveLength(4);
    expect(rec.answers).toHaveLength(10);
  });
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    it(`rule ${i + 1}: the reader picks the same tickets Jira picked`, () => {
      const r = rec.answers[i]!;
      const p = parseJql(r.rule);
      if (!p.ok) throw new Error(p.reason);
      const mine = live.filter((t) => { const e = evaluate(p.node, t); if (!e.ok) throw new Error(e.reason); return e.match; }).map((t) => t.key).sort();
      expect(mine, r.rule).toEqual(r.keys);
    });
  }
});

describe('the reader agrees with Jira: the Hadoop week rules, run by Jira itself on the same 10 public tickets', () => {
  // recorded with packages/engines/between-queues/tools/jira-vs-reader.py from issues.apache.org (public, no sign in)
  const rec = JSON.parse(readFileSync(new URL('./recorded/hadoop-week-jira-rules.json', import.meta.url), 'utf8')) as {
    fields: { status: number; tickets: { key: string; type: string; components: string[] }[] };
    rules: { rule: string; status: number; keys: string[] }[];
  };
  const live = rec.fields.tickets.map((t) => ({ key: t.key, fields: { component: t.components, issuetype: t.type } }));
  it('holds Jira\'s answer for all 8 rules, each HTTP 200', () => {
    expect(rec.fields.status).toBe(200);
    expect(rec.fields.tickets).toHaveLength(10);
    expect(rec.rules).toHaveLength(8);
    for (const r of rec.rules) expect(r.status, r.rule).toBe(200);
  });
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
    it(`rule ${i + 1}: the reader picks the same tickets Jira picked`, () => {
      const r = rec.rules[i]!;
      const p = parseJql(r.rule);
      if (!p.ok) throw new Error(p.reason);
      const mine = live.filter((t) => { const e = evaluate(p.node, t); if (!e.ok) throw new Error(e.reason); return e.match; }).map((t) => t.key);
      expect(mine, r.rule).toEqual(r.keys);
    });
  }
  it('the component split on the public week is the same in the archive and on Jira today', () => {
    const arch = setTickets(HADOOP_WEEK);
    for (const rule of ['component = common', 'component != common', 'component != common OR component is EMPTY']) {
      const p = parseJql(rule);
      if (!p.ok) throw new Error(p.reason);
      const fromArchive = arch.filter((t) => { const e = evaluate(p.node, t); return e.ok && e.match; }).map((t) => t.key).sort();
      expect(fromArchive, rule).toEqual(rec.rules.find((r) => r.rule === rule)!.keys);
    }
  });
});

describe('a queue set: three or more queues that must cover one scope', () => {
  it('names each ticket in no queue and each ticket in more than one, with the queues', () => {
    const s = splitSet(['A-1', 'A-2', 'A-3', 'A-4'], [['A-1'], ['A-1', 'A-2'], ['A-3']]);
    expect(s.counts).toEqual([1, 2, 1]);
    expect(s.neither).toEqual(['A-4']);
    expect(s.several).toEqual([{ key: 'A-1', queues: [0, 1] }]);
    expect(setHeadline(s)).toBe('4 tickets. 1 missing. 1 in more than one queue.');
  });
  it('three teams on the real week: "not in" drops the 4 tickets with no component', () => {
    const r = runSet(setTickets(HADOOP_WEEK), ['component = common', 'component in (build, security, util)', 'component not in (common, build, security, util)']);
    if (!r.ok) throw new Error(r.reason);
    expect(r.split.counts).toEqual([2, 3, 1]);
    expect(r.split.neither).toEqual(['HADOOP-16295', 'HADOOP-16296', 'HADOOP-16297', 'HADOOP-16300']);
    expect(r.split.several).toEqual([]);
  });
  it('a rule it cannot read names the queue', () => {
    const r = runSet(setTickets(HADOOP_WEEK), ['component = common', 'component = ', 'component != common']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/^Queue 2:/);
  });
});

describe('a queue set is repaired, not only checked', () => {
  const THREE = ['component = common', 'component in (build, security, util)', 'component not in (common, build, security, util)'];
  it('rewrites the "everything else" queue and leaves no ticket out, on the real week', async () => {
    const { repairSet, runSet } = await import('../src');
    const fix = repairSet(THREE);
    if (!fix.ok) throw new Error(fix.reason);
    expect(fix.changed).toBe(2);
    expect(fix.rules.slice(0, 2)).toEqual(THREE.slice(0, 2));
    const before = runSet(setTickets(HADOOP_WEEK), THREE);
    const after = runSet(setTickets(HADOOP_WEEK), fix.rules);
    expect(before.ok && before.split.neither.length).toBe(4);
    expect(after.ok && [after.split.neither.length, after.split.several.length]).toEqual([0, 0]);
  });
  it('keeps the scope out of the new rule, and leaves an overlap between kept queues for the person', async () => {
    const { repairSet } = await import('../src');
    const fix = repairSet(['project = X AND labels = a', 'project = X AND labels = b', 'project = X AND labels not in (a, b)'], 'project = X');
    if (!fix.ok) throw new Error(fix.reason);
    expect(fix.rule).not.toContain('project');
    expect(fix.full.startsWith('project = X AND')).toBe(true);
    expect(repairSet(['a = 1', 'b = 2']).ok).toBe(false);
    // "is not EMPTY" is not a "not": with no "!=" or "not in", the last queue is the one rewritten
    const pos = repairSet(['assignee is not EMPTY', '"Story Points" is not EMPTY', 'assignee is EMPTY AND "Story Points" is EMPTY']);
    expect(pos.ok && pos.changed).toBe(2);
  });
});

