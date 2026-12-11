// Rule 37: the first screen is about the person's own site. With nothing tracked, one "Track your first fix" box with one
// primary action comes first, above the public examples; the field hint and the starter project sit below. The gadget on
// a fresh install shows the live examples, marked as examples, instead of an empty box.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { routeView, type Route } from '@cg/engine-out-for-delivery';
import { Home, AdviceBox, type Page } from '../static/ui/src/App';
import { GadgetBody } from '../static/ui/src/Gadget';
import SAVED from '../server/examples-saved.json';

const NOW = new Date('2026-12-09T16:00:00Z');
const routes = (SAVED as { routes: Route[] }).routes;
const views = routes.map((r, i) => routeView(r, { presentation: false, now: NOW, ...((SAVED as any).history?.[i] ?? {}) }));
const page = (over: Partial<Page> = {}): Page => ({
  presentation: false,
  examples: views.map((v, i) => ({ link: routes[i].url, why: 'why', saved: true, view: v })),
  exampleSummary: '', tracked: [], summary: 'Nothing on your site is tracked yet.',
  reads: { thisHour: 0, cap: 1200, keys: false }, fairUse: { ok: true, used: 0, cap: 100 },
  isAdmin: true, settings: { moveTo: {} }, starter: null, canStart: true, ...over,
});
const home = (p: Page) => renderToStaticMarkup(<Home page={p} busy={false} found={false} onTry={() => {}} onTrack={() => {}} onSettings={() => {}} onChanged={() => {}} />);
const primaries = (html: string) => (html.match(/class="primary"/g) ?? []).length;

describe('rule 37: the first screen starts with the person\'s own site', () => {
  it('with nothing tracked: one "Track your first fix" box with one primary action, above the public examples', () => {
    const html = home(page());
    expect(html).toContain('Track your first fix');
    expect(primaries(html)).toBe(1);
    expect(html.indexOf('Track your first fix')).toBeLessThan(html.indexOf('Live examples'));
  });
  it('the field hint and the starter project come after the examples', () => {
    const html = home(page());
    const examples = html.indexOf('Live examples');
    expect(html.indexOf('Add it to a project')).toBeGreaterThan(examples);
    expect(html.indexOf('starter project')).toBeGreaterThan(examples);
  });
  it('with work items tracked, they come first and the first fix box is gone', () => {
    const html = home(page({ tracked: [{ workItem: 'KAN-1', summary: 'Our export', link: routes[0].url, wake: true, wokenAt: null, view: views[0] }] }));
    expect(html).not.toContain('Track your first fix');
    expect(html.indexOf('KAN-1')).toBeLessThan(html.indexOf('Live examples'));
  });
});

describe('rule 37: the gadget on a fresh install', () => {
  it('shows the live examples, marked as examples, with how to start', () => {
    const html = renderToStaticMarkup(<GadgetBody data={{ line: '', week: [], earlier: [], waiting: [], examples: views.map((v) => ({ workItem: '', at: null, install: null, view: v })) }} />);
    expect(html).toContain('Examples from public projects');
    for (const v of views) expect(html).toContain(v.title.slice(0, 30).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;'));
    expect(html).toContain('Track your first fix');
  });
  it('once something is tracked, the examples are not shown', () => {
    const row = { workItem: 'KAN-1', at: null, install: null, view: views[1] };
    const html = renderToStaticMarkup(<GadgetBody data={{ line: '', week: [], earlier: [], waiting: [row], examples: views.map((v) => ({ workItem: '', at: null, install: null, view: v })) }} />);
    expect(html).not.toContain('Examples from public projects');
  });
});

// Rule 41: the advice is one plain verdict and one reason line. The rest (the release rhythm, the past-case odds and
// "Not a promise") sits behind "Why", closed until opened.
describe('rule 41: the advice card is one verdict and one reason', () => {
  const byVerdict = (v: string) => views.find((x) => x.advice?.verdict === v)!;
  const outside = (html: string) => html.replace(/<details[\s\S]*<\/details>/, '');
  it('"Wait": the verdict and when the next release is due; the odds behind Why', () => {
    const html = renderToStaticMarkup(<AdviceBox view={byVerdict('Wait')} />);
    expect(outside(html)).toContain('Wait.');
    expect(outside(html)).toMatch(/next release is due/);
    expect(outside(html)).not.toMatch(/Not a promise|From its last/);
    expect(html).toMatch(/<details[^>]*><summary>Why<\/summary>[\s\S]*Not a promise/);
  });
  it('"Work around": the verdict and the project count; the base rate behind Why', () => {
    const html = renderToStaticMarkup(<AdviceBox view={byVerdict('Work around')} />);
    expect(outside(html)).toContain('Likely a long wait.'); // rule 56: shown as a forecast on an open issue
    expect(outside(html)).toMatch(/in 100/);
    expect(outside(html)).not.toMatch(/Not a promise|seldom fixed soon/);
  });
  it('one reason line outside Why, never more', () => {
    for (const v of views.filter((x) => x.advice)) {
      const html = outside(renderToStaticMarkup(<AdviceBox view={v} />));
      expect((html.match(/class="advice-why"/g) ?? []).length, v.source).toBe(1);
      expect(html).not.toContain('<li');
    }
  });
});

// Rule 42: a person who is not a Jira administrator gets a first path that needs no setup and no starter project.
describe('rule 42: a first path for someone who is not an administrator', () => {
  it('the first box says how to start with "Blocked by", and offers no starter project', () => {
    const html = home(page({ isAdmin: false, canStart: false }));
    const box = html.slice(html.indexOf('Start here'), html.indexOf('Live examples'));
    expect(box).toMatch(/Blocked by/);
    expect(box).toMatch(/no setup/i);
    expect(html).not.toContain('Create a starter project');
    expect(primaries(html)).toBe(1);
  });
});

// Rule 46: one main button and one label everywhere. With nothing tracked, the only primary button reads "Track your
// first fix", no example card offers a second "Track" button, and the write-up, the judges' guide and the help page name
// that same label.
describe('rule 46: one main button, one label', () => {
  const LABEL = 'Track your first fix';
  it('the only primary button on the first screen reads "Track your first fix"', () => {
    const html = home(page());
    const buttons = [...html.matchAll(/<button[^>]*class="primary"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
    expect(buttons).toEqual([LABEL]);
  });
  it('no example card offers its own "Track" button on the first screen', () => {
    const html = home(page());
    const track = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]).filter((t) => /track/i.test(t));
    expect(track).toEqual([LABEL]);
  });
  it('the write-up, JUDGES.md and help.md name the same label, and never the old one', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const root = resolve(__dirname, '../../..');
    for (const f of ['docs/submission/out-for-delivery/devpost.md', 'apps/out-for-delivery/JUDGES.md', 'docs/submission/out-for-delivery/help.md']) {
      const text = readFileSync(resolve(root, f), 'utf8');
      expect(text, f).toContain(LABEL);
      expect(text, f).not.toMatch(/Track a live fix|Track this one/);
    }
  });
});

// Rule 47: no placeholder is cut off. The link boxes sit in narrow places (the top bar beside two links, a Jira panel
// about 380 pixels wide), so every placeholder in the app is at most 36 characters.
describe('rule 47: placeholders fit', () => {
  it('every placeholder in the app is 36 characters or fewer', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(__dirname, '../static/ui/src');
    const long = readdirSync(dir).filter((f) => f.endsWith('.tsx')).flatMap((f) =>
      [...readFileSync(join(dir, f), 'utf8').matchAll(/placeholder="([^"]*)"/g)].map((m) => m[1]).filter((p) => p.length > 36).map((p) => `${f}: ${p}`));
    expect(long).toEqual([]);
  });
});

// Rule 50: the verdict reads as advice, not a promise: the first words of every advice line say it comes from the
// project's own history, on the card and in the gadget.
describe('rule 50: the verdict says it is advice from the project\'s history, first', () => {
  const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").trim();
  it('every advice card opens with "Advice from this project\'s history"', () => {
    const withAdvice = views.filter((v) => v.advice);
    expect(withAdvice.length).toBeGreaterThan(1);
    for (const v of withAdvice) expect(text(renderToStaticMarkup(<AdviceBox view={v} short />)), v.source).toMatch(/^Advice from this project's history: /);
  });
  it('every gadget row with a verdict says "Advice:" before it', () => {
    const rows = views.map((v, i) => ({ workItem: `OFDS-${i + 1}`, at: null, install: null, view: v }));
    const html = renderToStaticMarkup(<GadgetBody data={{ line: '', week: [], earlier: [], waiting: rows.filter((r) => r.view.advice) } as any} />);
    const verdicts = html.match(/<strong>(Wait|Work around|Likely a long wait|No need to wait|Not sure)\.<\/strong>/g) ?? [];
    expect(verdicts.length).toBeGreaterThan(0);
    expect((html.match(/Advice: <strong>/g) ?? []).length).toBe(verdicts.length);
  });
});

// Rule 56: for an open issue, the age based verdict is shown as a forecast, "Likely a long wait", not as an order: study
// S8 found it no better than the plain rule that old issues are seldom fixed soon. "Work around" stays where it is a
// fact: the fix was closed as not planned, or its release was withdrawn.
import { shownVerdict, adviceOf } from '@cg/engine-out-for-delivery';
describe('rule 56: an open issue gets a forecast, not an order', () => {
  const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'");
  it('the open TypeScript issue reads "Likely a long wait", on the card and in the gadget', () => {
    const v = views.find((x) => x.advice?.verdict === 'Work around')!;
    expect(v.group).not.toBe('stopped');
    expect(text(renderToStaticMarkup(<AdviceBox view={v} short />))).toMatch(/history: Likely a long wait\./);
    expect(text(renderToStaticMarkup(<AdviceBox view={v} short />))).not.toMatch(/Work around/);
    // a forecast, so the neutral colour, not the red of "Work around"
    expect(renderToStaticMarkup(<AdviceBox view={v} short />)).toMatch(/class="advice unsure"/);
    const g = renderToStaticMarkup(<GadgetBody data={{ line: '', week: [], earlier: [], waiting: [{ workItem: 'OFDS-4', at: null, install: null, view: v }] } as any} />);
    expect(g).toContain('<strong>Likely a long wait.</strong>');
  });
  it('a fix closed as not planned still reads "Work around"', () => {
    const a = adviceOf({ ...routes[0], end: 'wontfix', stop: 'reported' } as Route, { now: NOW })!;
    expect(a.verdict).toBe('Work around');
    expect(shownVerdict(a, true)).toBe('Work around');
    expect(shownVerdict({ verdict: 'Work around', why: [] } as any, false)).toBe('Likely a long wait');
  });
});

// Rule 63: a first-time person reaches the result without the guide, with one clear next action. The "Start here" box
// says how a work item wakes ("Blocked by" and a public link) to everyone, admins too; the admin extras (starter
// project, the field on screens) are folded away under one closed heading below the examples.
describe('rule 63: one next action on the first screen', () => {
  const firstBox = (html: string) => html.slice(html.indexOf('<div class="first">'), html.indexOf('</div>', html.indexOf('<div class="first">')));
  it('the Start here box says "Blocked by" and a public link, for an admin and for anyone', () => {
    for (const p of [page(), page({ isAdmin: false, canStart: false })]) {
      const box = firstBox(home(p));
      expect(box).toMatch(/Blocked by/);
      expect(box).toMatch(/public/);
    }
  });
  it('the starter project and the field hint are inside one closed "For Jira administrators" fold', () => {
    const html = home(page());
    const at = html.indexOf('<details class="admin-fold">');
    expect(at).toBeGreaterThan(-1);
    const fold = html.slice(at, html.indexOf('</details>', at) + 10);
    expect(fold).toMatch(/<summary>For Jira administrators<\/summary>/);
    expect(fold).toMatch(/Create a starter project/);
    expect(fold).toMatch(/Add it to a project/);
    expect(fold).not.toMatch(/<details[^>]* open/);
    expect(html.replace(fold, '')).not.toMatch(/Create a starter project/);
  });
});

// Rule 75: beside the open issue verdict, the card says what the backtest found (STUDIES.md, S8): no better than the
// plain rule "open over 30 days". The other verdicts carry no such line.
describe('rule 75: the long wait verdict says what the backtest found', () => {
  const longWait = { advice: { verdict: 'Work around', why: ['Issues open this long are seldom fixed soon in any project.'] }, group: 'notFixed' } as any;
  const wait = { advice: { verdict: 'Wait', why: ['By its usual gap, the next release is due in about 6 days.'] }, group: 'onTheWay' } as any;
  it('"Likely a long wait" carries the backtest line, in the card and in the short panel form', () => {
    for (const short of [false, true]) {
      const h = renderToStaticMarkup(<AdviceBox view={longWait} short={short} />);
      expect(h).toContain('Likely a long wait');
      expect(h).toContain('Tested on past cases, this was no better than the plain rule &quot;open over 30 days&quot;.');
    }
  });
  it('"Wait" carries no such line', () => {
    expect(renderToStaticMarkup(<AdviceBox view={wait} />)).not.toContain('Tested on past cases');
  });
});

// Rule 85: the sentence over the first screen's button names that button. With no live link (Presentation view) the
// button is "Create a starter project", so the sentence must not offer a live fix.
describe('rule 85: the first screen sentence matches its button', () => {
  it('with a live example: "Or try a live fix now:" over "Track your first fix"', () => {
    const html = home(page());
    expect(html).toContain('Or try a live fix now:');
    expect(html).toContain('Track your first fix');
  });
  it('with no live link: "Or make a starter project:" over its button, and no live fix offered', () => {
    const html = home(page({ examples: views.map((v) => ({ link: '', why: 'why', saved: true, view: v })) }));
    expect(html).not.toContain('Or try a live fix now:');
    expect(html).toContain('Or make a starter project:');
    expect(html).toContain('Create a starter project');
  });
});
