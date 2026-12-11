import { describe, expect, it } from 'vitest';
import { possibleTickets, deskRepair, evaluate, parseJql } from '../src';

// The Facilities desk on our development site: its 5 team queues as Jira hands them back (read 9 Dec 2026,
// docs/reports/between-queues/receipts/v7-desk-coverage.json).
const SCOPE = 'project = FAC AND resolution = Unresolved';
const TEAM = [
  'project = FAC AND resolution = Unresolved AND issuetype = "Questions for facilities"',
  'project = FAC AND resolution = Unresolved AND Region in iqlFunction("Name = AMER")',
  'project = FAC AND resolution = Unresolved AND Region in iqlFunction("Name = EMEA")',
  'project = FAC AND resolution = Unresolved AND Region in iqlFunction("Name = APAC")',
  'project = FAC AND resolution = Unresolved AND "request type" in ("Report a maintenance issue (FAC)", "Routine maintenance (FAC)")',
];

describe('a service desk: the repair, and requests not made yet', () => {
  it('predicts kinds of ticket on a field a Jira function fills, one kind per function', () => {
    const p = possibleTickets('Region in iqlFunction("Name = AMER") OR Region in iqlFunction("Name = EMEA")', 'Region is EMPTY');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const words = p.rows.map((r) => `${r.assumptions.region}: ${r.group}`);
    expect(words).toContain('from iqlFunction("Name = AMER"): first');
    expect(words).toContain('another value: neither');
    expect(words).toContain('empty: second');
  });
  it('still refuses a real ticket on a rule with an unknown function', () => {
    const p = parseJql('Region in iqlFunction("Name = AMER")');
    expect(p.ok && evaluate(p.node, { key: 'X-1', fields: { region: 'AMER' } })).toMatchObject({ ok: false });
  });
  it('adds one queue that takes every open request no team queue takes, empty fields included', () => {
    const r = deskRepair(TEAM, SCOPE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rule).toMatch(/region is EMPTY/i);
    expect(r.rule).not.toContain('project = FAC');
    expect(r.full.startsWith('project = FAC AND resolution = Unresolved AND')).toBe(true);
    // before: the kinds of request no team queue takes, by name
    expect(r.before.length).toBeGreaterThan(0);
    expect(r.before.some((w) => /region empty/.test(w))).toBe(true);
    // after: every kind reaches a team queue or the new one, and no kind reaches both
    expect(r.after).toEqual({ neither: 0, both: 0 });
  });
});

describe('round 36: the rule to paste into a service desk queue leaves out the project', () => {
  it('Jira filters a queue by its project already, so the queue text has no project clause', () => {
    const fix = deskRepair(['region = AMER', 'region = EMEA'], 'project = FAC AND resolution = Unresolved');
    if (!fix.ok) throw new Error(fix.reason);
    expect(fix.queue).not.toMatch(/project/i);
    expect(fix.queue).toBe(`resolution = Unresolved AND (${fix.rule})`);
    expect(fix.full).toMatch(/^project = FAC AND /);
  });
  it('a scope that is only the project gives the rule alone', () => {
    const fix = deskRepair(['region = AMER'], 'project = FAC');
    if (!fix.ok) throw new Error(fix.reason);
    expect(fix.queue).toBe(fix.rule);
  });
});

