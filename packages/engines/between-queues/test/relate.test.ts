import { describe, expect, it } from 'vitest';
import { possibleTickets, relate, quickFix, repairFor, dropsEmpty } from '../src';

describe('possible tickets on any field the rules name', () => {
  it('builds the kinds of ticket from the values the rules use, plus another value and empty', () => {
    const p = possibleTickets('priority = High', 'priority != High');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const where = Object.fromEntries(p.rows.map((r) => [r.assumptions.priority, r.group]));
    expect(where).toEqual({ High: 'first', 'another priority': 'second', empty: 'neither', 'not on this work type': 'neither' });
  });
  it('reads lists and numbers', () => {
    const p = possibleTickets('component in (Web, Mobile)', 'component not in (Web, Mobile)');
    if (!p.ok) throw new Error(p.reason);
    expect(p.rows.filter((r) => r.group === 'neither').map((r) => r.assumptions.component)).toEqual(['empty']);
    const n = possibleTickets('"Story Points" > 5', '"Story Points" <= 5');
    if (!n.ok) throw new Error(n.reason);
    expect(n.rows.filter((r) => r.group === 'neither').map((r) => r.assumptions['story points'])).toEqual(['none']);
  });
  it('says plainly when a rule cannot be predicted', () => {
    const p = possibleTickets('summary ~ "login"', 'summary !~ "login"');
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toMatch(/summary/);
    const q = possibleTickets('assignee in membersOf("team")', 'assignee not in membersOf("team")');
    expect(q.ok).toBe(false);
  });
});

describe('is this pair meant to split?', () => {
  it('mine and not mine split every owned ticket, and leak the ones with no owner', () => {
    const r = relate('assignee = currentUser()', 'assignee != currentUser()');
    expect(r.kind).toBe('split');
    if (r.kind !== 'split') return;
    expect(r.leaks.map((l) => l.label)).toEqual(['owner nobody']);
    expect(r.leaks[0].group).toBe('neither');
    expect(r.repair).toBe('assignee != currentUser() OR assignee is EMPTY');
  });
  it('a split with no leak says so', () => {
    const r = relate('assignee = currentUser()', 'assignee != currentUser() OR assignee is EMPTY');
    expect(r.kind).toBe('split');
    if (r.kind === 'split') { expect(r.leaks).toEqual([]); expect(r.repair).toBeUndefined(); }
  });
  it('two rules on different fields are not a split: a ticket with both values is in both', () => {
    expect(relate('assignee is not EMPTY', '"Story Points" is not EMPTY').kind).toBe('not-split');
  });
  it('two status queues that leave other statuses out are not a split', () => {
    expect(relate('status = Open', 'status = Done').kind).toBe('not-split');
  });
  it('a nested pair is not a split', () => {
    expect(relate('assignee is not EMPTY', 'assignee = currentUser()').kind).toBe('not-split');
  });
  it('a pair it cannot read is unknown, with the reason', () => {
    const r = relate('summary ~ "x"', 'summary !~ "x"');
    expect(r.kind).toBe('unknown');
  });
});

describe('when the usual quick fix is wrong', () => {
  it('for my work and everyone else, adding OR assignee is EMPTY is right, and the app says so', () => {
    const r = quickFix('assignee = currentUser()', 'assignee != currentUser()', 'second');
    expect(r?.rule).toBe('assignee != currentUser() OR assignee is EMPTY');
    expect(r?.both).toEqual([]);
    expect(r?.neither).toEqual([]);
  });
  it('on a rule with two parts, the quick fix counts tickets twice; the app\'s repair does not', () => {
    const first = 'assignee = currentUser() OR priority = Highest';
    const second = 'assignee != currentUser() AND priority != Highest';
    const r = quickFix(first, second, 'second');
    expect(r?.rule).toBe('assignee != currentUser() AND priority != Highest OR assignee is EMPTY OR priority is EMPTY');
    expect(r?.both).toEqual(expect.arrayContaining(['owner nobody, priority Highest', 'owner me, priority empty']));
    const fix = repairFor(first, second, 'first');
    if (!fix.ok) throw new Error(fix.reason);
    const p = possibleTickets(fix.first, fix.second);
    if (!p.ok) throw new Error(p.reason);
    // every kind reaches one queue, except a work type with no priority field, which no rule on priority can reach
    expect(p.rows.filter((x) => x.assumptions.priority !== 'not on this work type').every((x) => x.group === 'first' || x.group === 'second')).toBe(true);
    expect(p.rows.filter((x) => x.group === 'neither').every((x) => x.assumptions.priority === 'not on this work type')).toBe(true);
  });
  it('leaves the scope out first, so a filter\'s project part does not count as a field', () => {
    const r = quickFix('project = BQ AND assignee = currentUser()', 'project = BQ AND assignee != currentUser()', 'second', 'project = BQ');
    expect(r?.rule).toBe('assignee != currentUser() OR assignee is EMPTY');
    expect(r?.both).toEqual([]);
  });
});

describe('one rule on its own: does it drop tickets where a field is empty?', () => {
  it('component != Test drops every ticket with no component', () => {
    expect(dropsEmpty('project = X AND component != Test ORDER BY created DESC')).toEqual({ ok: true, fields: ['component'] });
  });
  it('the same rule with OR component is EMPTY does not', () => {
    expect(dropsEmpty('project = X AND (component != Test OR component is EMPTY)')).toEqual({ ok: true, fields: [] });
  });
  it('a positive clause on the same field already leaves empty tickets out, so the != adds no loss', () => {
    expect(dropsEmpty('labels = prioritize AND labels != triaged')).toEqual({ ok: true, fields: [] });
  });
  it('a rule that names the empty value on purpose is not counted', () => {
    expect(dropsEmpty('assignee != currentUser() AND assignee is not EMPTY')).toEqual({ ok: true, fields: [] });
    expect(dropsEmpty('fixVersion != EMPTY')).toEqual({ ok: true, fields: [] });
  });
  it('watching but not mine drops the watched tickets nobody owns', () => {
    expect(dropsEmpty('watcher = currentUser() AND assignee != currentUser() ORDER BY updated DESC')).toEqual({ ok: true, fields: ['assignee'] });
  });
  it('status is never empty in Jira, so status != Done loses nothing to emptiness', () => {
    expect(dropsEmpty('assignee = currentUser() AND status != Done')).toEqual({ ok: true, fields: [] });
  });
  it('a text search on another field is a free yes or no, so the component loss is still found', () => {
    expect(dropsEmpty('project = LIN8 AND summary !~ Security AND issuetype = Bug AND component != Test ORDER BY created DESC')).toEqual({ ok: true, fields: ['component'] });
    expect(dropsEmpty('updated >= -24h AND assignee != X')).toEqual({ ok: true, fields: ['assignee'] });
  });
  it('a text search on the field itself is said so, not guessed', () => {
    expect(dropsEmpty('component ~ UI AND component != Web').ok).toBe(false);
  });
  it('a rule it cannot parse is said so', () => {
    expect(dropsEmpty('component != "UI').ok).toBe(false);
  });
});

describe('built-in kinds for priority, component, labels and fixVersion', () => {
  const rows = (a: string, b: string) => { const p = possibleTickets(a, b); if (!p.ok) throw new Error(p.reason); return p.rows; };
  const find = (r: ReturnType<typeof rows>, words: string) => r.find((x) => x.label.endsWith(words));
  it('two components on one ticket reach both queues of a component split', () => {
    const r = rows('component = Backend', 'component = Frontend');
    expect(find(r, 'component Backend and Frontend')?.group).toBe('both');
    expect(find(r, 'component empty')?.group).toBe('neither');
  });
  it('!= on a field with many values means "does not contain", as Jira does (measured on Apache Hadoop: 1,259 fs, 22 also common, 1,237 fs and != common)', () => {
    const r = rows('component = UI', 'component != UI');
    expect(find(r, 'component UI and another component')?.group).toBe('first');
    expect(find(r, 'component another component')?.group).toBe('second');
  });
  it('labels have the same two-at-once kind', () => {
    expect(find(rows('labels = triage', 'labels = done'), 'labels triage and done')?.group).toBe('both');
  });
  it('priority needs no value named in the rule, and a work type without priority reaches neither queue, not even is EMPTY', () => {
    const r = rows('priority is not EMPTY', 'priority is EMPTY');
    expect(find(r, 'priority not on this work type')?.group).toBe('neither');
    expect(find(r, 'priority another priority')?.group).toBe('first');
    expect(find(r, 'priority empty')?.group).toBe('second');
  });
  it('the repair cannot reach a work type without priority, and says nothing false about it', () => {
    const fix = repairFor('priority = High', 'priority != High', 'first');
    if (!fix.ok) throw new Error(fix.reason);
    expect(find(rows(fix.first, fix.second), 'priority not on this work type')?.group).toBe('neither');
    expect(find(rows(fix.first, fix.second), 'priority empty')?.group).toBe('second');
  });
  it('fixVersion with releasedVersions() and unreleasedVersions(), no version named', () => {
    const r = rows('fixVersion in unreleasedVersions()', 'fixVersion in releasedVersions()');
    expect(find(r, 'fixversion an unreleased version')?.group).toBe('first');
    expect(find(r, 'fixversion a released version')?.group).toBe('second');
    expect(find(r, 'fixversion empty')?.group).toBe('neither');
    expect(find(r, 'fixversion a released version and an unreleased version')?.group).toBe('both');
  });
  it('a named version beside releasedVersions() cannot be told apart, so it is said so', () => {
    const p = possibleTickets('fixVersion = "3.4"', 'fixVersion in releasedVersions()');
    expect(p.ok).toBe(false);
  });
  it('Jira names like fixVersions and components fold to one field', () => {
    expect(find(rows('components = A', 'component != A'), 'component empty')?.group).toBe('neither');
  });
});
