// Round 36: a saved service desk card says when it ran and what ran it, like a filter card, and its What changed box
// names the time the check last passed.
import { describe, it, expect } from 'vitest';
import { deskRun, type DeskRecord, type Coverage } from '../server/core';

const rec: DeskRecord = { id: 'd1', serviceDeskId: '3', desk: 'Facilities', savedAt: '2026-12-09T21:00:00.000Z', queues: [{ name: 'Everything else', jql: 'region = AMER OR region is EMPTY' }] as any };
const cov = (none: string[]) => ({ complete: true, none, line: '', queues: [], skipped: [], scope: '' }) as unknown as Coverage;

describe('round 36: a saved desk remembers when it last passed', () => {
  it('a pass stores its time, and a later failure keeps it for the What changed title', () => {
    const passed = deskRun(rec, cov([]), rec.queues, new Date('2026-12-09T22:00:00.000Z'), 'run');
    expect(passed.passedAt).toBe('2026-12-09T22:00:00.000Z');
    const failed = deskRun(passed, cov(['FAC-247']), [{ name: 'Everything else', jql: 'region = AMER' } as any], new Date('2026-12-09T22:05:00.000Z'), 'run');
    expect(failed.passedAt).toBe('2026-12-09T22:00:00.000Z');
    expect(failed.last?.changed[0]?.name).toBe('Everything else');
  });
});

describe('round 36: What changed names the pass it compares against, not this run', () => {
  it('a run stores the time of the pass before it, even when this run passes too', () => {
    const first = deskRun(rec, cov([]), rec.queues, new Date('2026-12-09T22:00:00.000Z'), 'run');
    expect(first.last?.since).toBeUndefined();
    const second = deskRun(first, cov([]), [{ name: 'Everything else', jql: 'region = AMER OR region is EMPTY OR region = EMEA' } as any], new Date('2026-12-09T22:15:00.000Z'), 'run');
    expect(second.last?.since).toBe('2026-12-09T22:00:00.000Z');
    expect(second.passedAt).toBe('2026-12-09T22:15:00.000Z');
  });
});

describe('round 39: the daily desk run names no request when Jira gives no permission answer', () => {
  const at = new Date('2026-12-10T09:00:00.000Z');
  it('a null answer names nothing and stores no key: every request counts as not named', () => {
    const r = deskRun(rec, cov(['HR-1', 'HR-2']), rec.queues, at, 'daily', null).last!;
    expect(r.line).toBe('Failed. 2 open requests reach no team queue.');
    expect(r.none).toEqual([]);
    expect(r.hidden).toBe(2);
  });
  it('an answer that clears one names only that one', () => {
    const r = deskRun(rec, cov(['HR-1', 'HR-2']), rec.queues, at, 'daily', new Set(['HR-2'])).last!;
    expect(r.line).toBe('Failed. 2 open requests reach no team queue: HR-2.');
    expect(r.none).toEqual(['HR-2']);
    expect(r.hidden).toBe(1);
  });
  it('a saved or hand run reads as the person, so it still names every request', () => {
    expect(deskRun(rec, cov(['HR-1', 'HR-2']), rec.queues, at, 'run').last!.none).toEqual(['HR-1', 'HR-2']);
    expect(deskRun(rec, cov(['HR-1', 'HR-2']), rec.queues, at, 'saved').last!.none).toEqual(['HR-1', 'HR-2']);
  });
});
