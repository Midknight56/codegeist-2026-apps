// The note under a lot's allowance speaks about the lot on screen. It once named lot L-2291 on every lot, so a team saw
// our example under its own goods.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buildSample, judgeLot, lotHoursNote, readLogger, type LotResult } from '@cg/engine-cold-verdict';
import { sampleProfile, series } from '../../../packages/engines/cold-verdict/test/helpers';
import { LotScreen } from '../static/ui/src/Lot';

// the screen's calls go through the site's bridge, which is not here
vi.mock('../static/ui/src/backend', () => ({ call: async () => ({}) }));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { open: async () => {} }, view: { getContext: async () => ({}) }, requestJira: async () => ({}) }));

const RULE = 'Hours count the time between a reading in the range and one outside it as outside, so they can stand a little above the number of rows times the interval.';
const profile = sampleProfile();
const read = (temps: number[]) => ({ ok: true as const, readings: series(temps), unit: 'C' as const, notes: [] as string[] });
// lot B-77: 4 readings outside the range, every 30 minutes, so 5 intervals touch the outside
const own = judgeLot(profile, [{ id: 'REC-1', fingerprint: 'a', read: read([5, 9, 10, 9, 10, 5]) as any }]);

const screen = (name: string, res: LotResult) => renderToStaticMarkup(React.createElement(LotScreen, { ctx: {
  lots: { [name]: res }, allowance: { [name]: profile }, rejected: {}, openTicket: () => {},
  rows: res.tickets.map((t) => ({ meta: { id: t.id, summary: 'A trip' }, lotKey: name })),
  state: { holds: [], profile, profiles: [profile], tickets: [], layouts: {}, files: {}, digests: {}, viewer: { owner: false } },
} as any })).replace(/&#x27;/g, "'");

describe('the note under the allowance of a lot', () => {
  it('gives the two numbers of that lot, in these words', () => {
    expect(lotHoursNote(own)).toBe('Hours count the time between a reading in the range and one outside it as outside. On this lot that makes 2.5 hours, against 2 hours from its 4 readings outside the range times the time between readings.');
  });
  it('says one hour and one reading in the singular', () => {
    const one = judgeLot(profile, [{ id: 'REC-9', fingerprint: 'z', read: read([5, 9, 5]) as any }]);
    expect(lotHoursNote(one)).toBe('Hours count the time between a reading in the range and one outside it as outside. On this lot that makes 1 hour, against 0.5 hours from its 1 reading outside the range times the time between readings.');
  });
  it('is what the screen of that lot shows, with no other lot in it', () => {
    const html = screen('B-77', own);
    expect(html).toContain(lotHoursNote(own));
    expect(html).not.toContain('L-2291');
    expect(html).not.toContain('73.5');
  });
  it('gives 76 hours against 73.5 for the example lot, from its own files', () => {
    const s = buildSample();
    const lot = judgeLot(s.profile, s.tickets.map((t) => { const r = readLogger(t.text); if (!r.ok) throw new Error(r.reason); return { id: t.id, fingerprint: t.id, read: r }; }));
    expect(lotHoursNote(lot)).toBe('Hours count the time between a reading in the range and one outside it as outside. On this lot that makes 76 hours, against 73.5 hours from its 147 readings outside the range times the time between readings.');
  });
  it('counts a file sent twice once', () => {
    const twice = judgeLot(profile, ['REC-1', 'REC-2'].map((id) => ({ id, fingerprint: 'a', read: read([5, 9, 10, 9, 10, 5]) as any })));
    expect(lotHoursNote(twice)).toBe(lotHoursNote(own));
  });
  it('says only the rule when a record does not carry the count, or nothing was outside', () => {
    const old = { tickets: own.tickets.map((t) => { const { rowsOutside: _gone, ...analysis } = t.analysis!; return { ...t, analysis }; }) } as LotResult;
    expect(lotHoursNote(old)).toBe(RULE);
    expect(lotHoursNote(judgeLot(profile, [{ id: 'REC-3', fingerprint: 'c', read: read([5, 5, 5]) as any }]))).toBe(RULE);
  });
});
