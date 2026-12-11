// The Teamwork Graph read is off in the shipped app: no query is sent, no screen says anything about it, and the manifest asks for no Graph permission.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildLedger } from '@cg/engine-my-year';

const input = (extra: object) => ({
  person: 'p', period: { start: '2026-01-01', end: '2026-12-09' }, inProgressStatuses: ['In Progress'], doneStatuses: ['Done'], finished: [], given: [], reported: [], touched: [],
  histories: {}, commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [], ...extra,
}) as any;

describe('the Graph is off', () => {
  it('a ledger built with the Graph off has no "could not read" line about it', () => {
    expect(buildLedger(input({ graphOn: false })).couldNotRead).toEqual([]);
  });
  it('the engine still reports an empty Graph answer when the Graph is on', () => {
    expect(buildLedger(input({ graphOn: true })).couldNotRead.map((x) => x.source)).toEqual(['reviews, goals and teams']);
  });
  it('the app does not read the Graph unless CG_GRAPH is 1, and the manifest asks for no Graph permission', () => {
    expect(readFileSync(new URL('../src/read.ts', import.meta.url), 'utf8')).toContain('graphOn() ? readGraph');
    expect(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')).not.toMatch(/graph/i);
  });
});
