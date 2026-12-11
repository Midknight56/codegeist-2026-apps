// A work item holds at most 5 tracked links. At 5 the panel says so and offers no box for a sixth.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { routeView, type Route } from '@cg/engine-out-for-delivery';
import { PanelBody } from '../static/ui/src/Panel';
import SAVED from '../server/examples-saved.json';

const r0 = (SAVED as any).routes[0] as Route;
const row = (n: number) => ({ link: `${r0.url}${n}`, trackedLink: `${r0.url}${n}`, wake: true, wakeAt: 'registry', wokenAt: null, view: routeView(r0, { now: new Date((SAVED as any).readAt) }) });
const html = (count: number) => renderToStaticMarkup(
  <PanelBody data={{ issueKey: 'MP-1', done: false, presentation: false, trackers: Array.from({ length: count }, (_, n) => row(n)), field: null }} busy={false} link="" setLink={() => {}} act={async () => {}} note={null} />);
const FULL = 'This work item tracks 5 links, the most it can. Stop one to track another.';

describe('the panel at 5 links', () => {
  it('says it holds the most it can and shows no box for another', () => {
    expect(html(5)).toContain(FULL);
    expect(html(5)).not.toContain('Track another link');
    expect(html(5)).not.toContain('A public link to track on this work item');
  });
  it('offers another link below 5', () => {
    expect(html(4)).toContain('Track another link');
    expect(html(4)).not.toContain(FULL);
  });
});

describe('the panel when a written link was not tracked', () => {
  const draw = (refused: boolean) => renderToStaticMarkup(
    <PanelBody data={{ issueKey: 'MP-1', done: false, presentation: false, trackers: [], field: null, refused }} busy={false} link="" setLink={() => {}} act={async () => {}} note={null} />);
  const LINE = 'A link was not tracked, because its writer is not confirmed as someone who can edit this work item. An editor can add it with Track.';
  it('says so in one line', () => {
    expect(draw(true)).toContain(LINE);
    expect(draw(false)).not.toContain('was not tracked');
  });
});
