import fs from 'node:fs';
import path from 'node:path';
// After the first daily run (10 Dec 2026): the check on project BQ could not be read by the daily run, yet its card
// showed the older PASSED badge from the person's own run, with no time, beside "could not read". A newer run that
// read nothing now shows a grey badge, the older line says it is the person's last run, and the watch line says why,
// naming a saved filter or queue by its id only, never its rule words (see 983d8dea).
import { describe, it, expect } from 'vitest';
import { cardBadge } from '../static/page/src/parts';
import { runRecord, watchOf, withKnown, type SavedRecord } from '../server/core';

const at = (h: number) => `2026-12-10T${String(h).padStart(2, '0')}:00:00.000Z`;
const time = (iso: string) => `T${iso.slice(11, 16)}`;

describe('the saved card badge follows the newest result', () => {
  it('an unread daily run newer than the person\'s own pass shows a grey "Not read", never Passed', () => {
    const b = cardBadge({ at: at(13), pass: null, daily: true }, { at: at(9), pass: true }, time);
    expect(b.tone).toBe('unread');
    expect(b.text).toBe('Not read');
    expect(b.text).not.toMatch(/pass/i);
    expect(b.lastLead).toBe('Your last run, T09:00:');
  });
  it('a run past the monthly fair use reads "Not run", also grey', () => {
    const b = cardBadge({ at: at(13), pass: null, notRun: true, daily: true }, { at: at(9), pass: true }, time);
    expect(b).toMatchObject({ tone: 'unread', text: 'Not run', lastLead: 'Your last run, T09:00:' });
  });
  it('a failed or passed daily run keeps its badge, and the person\'s older line gets no lead', () => {
    expect(cardBadge({ at: at(13), pass: false, daily: true }, { at: at(9), pass: true }, time)).toMatchObject({ tone: 'fail', text: '✗ Failed, daily', lastLead: null });
    expect(cardBadge({ at: at(13), pass: true, daily: true }, null, time)).toMatchObject({ tone: 'pass', text: '✓ Passed, daily', lastLead: null });
    expect(cardBadge({ at: at(13), pass: false, guard: { filterId: '1' } }, null, time).text).toBe('✗ Failed, on the edit');
  });
  it('the person\'s own run newer than the watch decides the badge', () => {
    expect(cardBadge({ at: at(9), pass: null, daily: true }, { at: at(13), pass: true }, time)).toMatchObject({ tone: 'pass', text: '✓ Passed', lastLead: null });
    expect(cardBadge(undefined, { at: at(13), pass: false }, time)).toMatchObject({ tone: 'fail', text: '✗ Failed' });
    expect(cardBadge(undefined, null, time)).toMatchObject({ tone: '', text: '' });
  });
});

const rec = (first: SavedRecord['first'], second: SavedRecord['second']) => ({
  id: 'c1', name: 'project = BQ split', scope: { source: 'live', jql: 'project = BQ', label: 'project = BQ' }, first, second,
  original: { first, second }, keep: 'second', cases: [{ key: 'BQ-1', was: 'neither', expect: 'second' }], createdAt: at(1),
}) as unknown as SavedRecord;
const keys = { status: 200, json: { issues: [{ key: 'BQ-1' }] } };
// a reader as the app: filter 10315 is gone, filter 10316 reads, the search answers as told
const reader = (search: (jql: string) => { status: number; json: any }) => ({
  search: async (jql: string) => search(jql),
  filter: async (id: string) => (id === '10315' ? { status: 404, json: { errorMessages: ['The selected filter "Zebra stripes" is not available to you.'] } } : { status: 200, json: { id, name: 'Zebra stripes', jql: 'labels = zebra' } }),
  queue: async () => ({ status: 404, json: {} }),
}) as any;

describe('the daily watch line says why it could not read a check', () => {
  it('names the gone saved filter by its id', async () => {
    const r = await runRecord(withKnown(reader(() => keys), { '10315': { jql: '', at: at(1), gone: true } }), rec({ kind: 'filter', id: '10315', name: 'Zebra stripes' }, { kind: 'filter', id: '10316', name: 'Zebra stripes' }));
    const w = watchOf(r, rec({ kind: 'filter', id: '10315' }, { kind: 'filter', id: '10316' }));
    expect(w.pass).toBeNull();
    expect(w.line).toBe('The daily run could not read this check to the end: saved filter 10315 is gone, or the app cannot see it. Run it yourself.');
  });
  it('says which part Jira would not search, from the status only', async () => {
    const r = await runRecord(reader((jql) => (jql.includes('zebra') ? { status: 400, json: { errorMessages: ["The value 'zebra' does not exist for the field 'labels'."] } } : keys)), rec({ kind: 'typed', jql: 'labels = zebra' }, { kind: 'filter', id: '10316' }));
    const w = watchOf(r, rec({ kind: 'typed', jql: 'labels = zebra' }, { kind: 'filter', id: '10316' }));
    expect(w.line).toBe("The daily run could not read this check to the end: Jira did not accept the search of the first rule. Run it yourself.");
  });
  it('a run that threw keeps the plain line', () => {
    expect(watchOf(null, rec({ kind: 'filter', id: '10315' }, { kind: 'filter', id: '10316' })).line).toBe('The daily run could not read this check to the end. Run it yourself.');
  });
  it('leaks no rule words, filter names or Jira\'s own words into the line', async () => {
    const cases = [
      reader(() => ({ status: 400, json: { errorMessages: ["The value 'zebra' does not exist for the field 'labels'."] } })),
      reader(() => ({ status: 403, json: { errorMessages: ['Zebra stripes: you may not browse project ZEB.'] } })),
      reader(() => ({ status: 500, json: { errorMessages: ['zebra'] } })),
    ];
    for (const rd of cases) {
      for (const first of [{ kind: 'filter', id: '10315', name: 'Zebra stripes' }, { kind: 'filter', id: '10316', name: 'Zebra stripes' }, { kind: 'typed', jql: 'labels = zebra' }] as const) {
        const c = rec(first, { kind: 'filter', id: '10316', name: 'Zebra stripes' });
        const w = watchOf(await runRecord(withKnown(rd, { '10316': { jql: 'labels = zebra', name: 'Zebra stripes', at: at(1) } }), c), c);
        expect(w.pass).toBeNull();
        expect(w.line).not.toMatch(/zebra|stripes|ZEB|labels/i);
        expect(w.line).toMatch(/^The daily run could not read this check to the end: .+\. Run it yourself\.$/);
      }
    }
  });
});

describe('round 41: right after Save as a check, the card says saved, not fixed yet, in amber', () => {
  const at = (h: number) => `2026-12-10T${String(h).padStart(2, '0')}:00:00.000Z`;
  const time = (iso: string) => iso.slice(11, 16);
  it('the person\'s own failing run under an open repair preview is amber: "Saved. Not fixed yet"', () => {
    expect(cardBadge(undefined, { at: at(9), pass: false }, time, true)).toMatchObject({ tone: 'waiting', text: 'Saved. Not fixed yet' });
  });
  it('the same run with no repair preview open is still a red failure', () => {
    expect(cardBadge(undefined, { at: at(9), pass: false }, time)).toMatchObject({ tone: 'fail', text: '✗ Failed' });
    expect(cardBadge(undefined, { at: at(9), pass: false }, time, false)).toMatchObject({ tone: 'fail' });
  });
  it('a newer daily run that fails stays red, even with the repair preview open', () => {
    expect(cardBadge({ at: at(13), pass: false, daily: true }, { at: at(9), pass: false }, time, true)).toMatchObject({ tone: 'fail', text: '✗ Failed, daily' });
  });
  it('a pass under the preview is still a pass', () => {
    expect(cardBadge(undefined, { at: at(9), pass: true }, time, true)).toMatchObject({ tone: 'pass', text: '✓ Passed' });
  });
  it('the card passes the preview to the badge, and the verdict under it says what to press', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'page', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('cardBadge(c.watch, last, timeOf, !!previewing)');
    const v = app.slice(app.indexOf('function Verdict('), app.indexOf('function RunResult('));
    expect(v).toContain('Saved. Not fixed yet: press ${previewing.press}.');
    expect(v).not.toContain('Failed because the repair is not used yet');
    const css = fs.readFileSync(path.join(__dirname, '..', 'static', 'page', 'src', 'styles.css'), 'utf8');
    expect(css).toMatch(/\.saved\.waiting \{[^}]*border-left: 6px solid var\(--warn\)/);
  });
});
