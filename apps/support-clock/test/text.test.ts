// Behaviour held here: text.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { P, setPresentation, OUTSIDE } from '../static/desk/src/model';
import { SAMPLE_COMPONENTS, SAMPLE_PRODUCT_LABELS } from './helpers-text';

describe('Presentation view: kinds and versions', () => {
  it('the lead\'s three examples', () => {
    setPresentation(true);
    expect(P('Ubuntu 20.04 on the build agents')).toBe('Operating system 20.04 on the build agents');
    expect(P('PostgreSQL 13 behind billing')).toBe('Database 13 behind billing');
    expect(P('Node.js 20')).toBe('Web runtime 20');
    setPresentation(false);
    expect(P('Node.js 20')).toBe('Node.js 20');
  });
  it('no component name and no product label of the sample keeps an outside name', () => {
    setPresentation(true);
    const all = [...SAMPLE_COMPONENTS.map((c) => c.name), ...SAMPLE_PRODUCT_LABELS];
    expect(all.length).toBeGreaterThan(60);
    for (const t of all) {
      expect(P(t), t).not.toMatch(OUTSIDE);
      expect(P(P(t)), t).toBe(P(t));
    }
    setPresentation(false);
  });
  it('dates and numbers are untouched', () => {
    setPresentation(true);
    const t = '61 components. 14 are past end of support. 9 more end within 90 days. Ends 2026-04-30, 23 work items.';
    expect(P(t)).toBe(t);
    setPresentation(false);
  });
  it('the other words of the review: practice data, the public list, file names and tool names', () => {
    setPresentation(true);
    for (const t of ['Load the sample', 'a made up firm', 'Database 9.7 for the test lab', 'https://endoflife.date/nodejs', 'read the public list at endoflife.date.', 'for example "postgres 13" or "node 20.11"', 'package.json, .nvmrc, Dockerfile, runtime.txt, manifest.yml. Read in your browser.', 'Only a Jira administrator can approve an exception.']) {
      expect(P(t), t).not.toMatch(OUTSIDE);
    }
    setPresentation(false);
  });
  it('the product column of the list: the slugs become kinds', () => {
    setPresentation(true);
    expect(P('php 8.1.2')).toBe('Language runtime 8.1.2');
    expect(P('windows 10-22h2')).toBe('Desktop system 10-22h2');
    expect(P('react 19')).toBe('Interface library 19');
    expect(P('People react to open windows.')).toBe('People react to open windows.');
    for (const c of SAMPLE_COMPONENTS) expect(P(`${c.product} 1.0`), c.product).not.toContain(`${c.product} 1.0`);
    setPresentation(false);
  });
  it('"Go" the language is replaced only where it names the language', () => {
    setPresentation(true);
    expect(P('Go to Settings.')).toBe('Go to Settings.');
    expect(P('Go 1.22 workers')).toBe('Language runtime 1.22 workers');
    setPresentation(false);
  });
});

describe("Presentation view: a maker's codename never shows", () => {
  it('goes from a release label, in quotes or in brackets; the version and "LTS" stay', () => {
    setPresentation(true);
    expect(P("Ubuntu 20.04 'Focal Fossa' (LTS)")).toBe('Operating system 20.04 (LTS)');
    expect(P("Ubuntu 25.10 'Questing Quokka'")).toBe('Operating system 25.10');
    expect(P('Debian 11 (Bullseye)')).toBe('Operating system 11');
    expect(P("Android 12.1 'Snow Cone v2' (aka 12L)")).toBe('Phone system 12.1 (aka 12L)');
    expect(P('macOS 11 (Big Sur)')).not.toContain('Big Sur');
    expect(P("Fedora 19 (Schrödinger's Cat)")).not.toContain('Cat');
    expect(P("History: upgraded to 24.04 'Noble Numbat' (LTS) on 6 Dec 2026.")).toBe('History: upgraded to 24.04 (LTS) on 6 Dec 2026.');
    for (const keep of ['20 (LTS)', '9 (Upcoming ELS)', '8.2 (Rapid Release)', 'Windows Server 2022 (LTSC)', '2026-12-06 (saved copy)']) expect(P(keep), keep).toContain('(');
    setPresentation(false);
    expect(P("Ubuntu 20.04 'Focal Fossa' (LTS)")).toBe("Ubuntu 20.04 'Focal Fossa' (LTS)");
  });
});

describe('links can be read on the dark panels', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'styles.css'), 'utf8');
  const colour = (name: string) => new RegExp(String.raw`--${name}:\s*(#[0-9a-f]{6})`, 'i').exec(css)![1];
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it('a link takes a colour of the look that reaches 4.5 to 1 on every background', () => {
    const rule = /(?:^|\n)a, a:visited \{ color: var\(--([a-z0-9]+)\);/.exec(css);
    expect(rule, 'styles.css gives links no colour').not.toBeNull();
    const ink = light(colour(rule![1]));
    for (const back of ['bg', 'panel', 'panel2']) {
      const under = light(colour(back));
      expect((Math.max(ink, under) + 0.05) / (Math.min(ink, under) + 0.05), back).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Presentation view: a swapped name at the start of a sentence keeps the capital', () => {
  it('capital at the start, small in the middle', () => {
    setPresentation(true);
    expect(P('Jira keeps it. Rovo reads it.')).toBe('The work tracker keeps it. The assistant reads it.');
    expect(P('Is it in Jira? Atlassian says so.')).toBe('Is it in the work tracker? The platform says so.');
    expect(P('Ask a Jira administrator.')).toBe('Ask a work tracker administrator.');
    setPresentation(false);
  });
});

describe('Presentation view never changes a name a person typed', () => {
  it('swaps no lone word: test, sample, fake and made up stay in real names', () => {
    setPresentation(true);
    for (const name of ['system tests', 'Selenium test grid', 'Tested gateway', 'tested images', 'fake SMTP server', 'Sample rate converter', 'audio sample store', 'Report made up of three jobs']) {
      expect(P(name), name).toBe(name);
    }
    setPresentation(false);
  });
  it('still rewrites the app\'s own sentences', () => {
    setPresentation(true);
    const own: [string, string][] = [
      ['Making the sample.', 'Making the starter data.'],
      ['The sample is out of the app.', 'The starter data is out of the app.'],
      ['No sample is loaded. Loading it keeps what you entered.', 'No starter data is loaded. Loading it keeps what you entered.'],
      ['marked with a sample label', 'marked with a starter label'],
      ['Harbour, a made up firm with 61 components', 'Harbour, an example firm with 61 components'],
      ['Database 9.7 for the test lab', 'Database 9.7 for the staging lab'],
    ];
    for (const [said, shown] of own) expect(P(said), said).toBe(shown);
    setPresentation(false);
  });
  it('writes the Settings heading by the view, not by swapping the word', () => {
    expect(fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8')).toContain("isPresentation() ? 'Starter data' : 'Sample'");
  });
});
