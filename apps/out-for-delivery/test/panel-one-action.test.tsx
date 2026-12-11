// Rule 72: the work item panel shows one main action for each state. With nothing tracked: "Track", with the "Blocked by"
// hint. A tracked fix that does not wake yet: "Track". Tracking and waking: no main button, and adding
// another link is folded. The administrator's "Add to N screens" is the main button only when nothing else is.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { routeView, type Route } from '@cg/engine-out-for-delivery';
import { PanelBody } from '../static/ui/src/Panel';
import SAVED from '../server/examples-saved.json';

const NOW = new Date((SAVED as any).readAt);
const r0 = (SAVED as any).routes[0] as Route;
const row = (wake: boolean) => ({ link: r0.url, trackedLink: r0.url, wake, wakeAt: 'registry', wokenAt: null, view: routeView(r0, { now: NOW }) });
const field = { projectKey: 'MOBL', missing: 2, screens: 2 };
const html = (trackers: any[], withField = false) => renderToStaticMarkup(
  <PanelBody data={{ issueKey: 'MP-1', done: false, presentation: false, trackers, field: withField ? field : null }} busy={false} link="" setLink={() => {}} act={async () => {}} note={null} />);
const primaries = (h: string) => [...h.matchAll(/<button[^>]*class="primary"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);

describe('rule 72: one main action in each panel state', () => {
  it('nothing tracked: the one main button is Track, and the panel says "Blocked by"', () => {
    for (const f of [false, true]) {
      const h = html([], f);
      expect(primaries(h)).toEqual(['Track']);
      expect(h).toContain('Blocked by');
    }
  });
  it('a tracked fix that does not wake yet: the one main button is "Track"', () => {
    for (const f of [false, true]) expect(primaries(html([row(false)], f))).toEqual(['Track']);
  });
  it('tracking and waking: no main button; adding another link is folded; the field button is main only for an admin who needs it', () => {
    const h = html([row(true)]);
    expect(primaries(h)).toEqual([]);
    expect(h).toMatch(/<details[^>]*><summary>Track another link<\/summary>/);
    expect(primaries(html([row(true)], true))).toEqual(['Add to 2 screens']);
  });
});
