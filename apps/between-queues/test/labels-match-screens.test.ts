// Round 39 gate G1: every double-quoted screen label in the write-up, the judges' guide, Help and the gallery
// captions is printed word for word by the app's own code. Rounds 36, 37 and 38 each lost Design or Presentation
// points to a word in the text that the screen does not show. Numbers and work item keys are free (they change
// with the data); every word between them must be in the code, in order, close together.
// A quote that is not a screen label (Jira's own words, a person's words, a filter or project name from outside)
// goes in ALLOWED with its reason. An ALLOWED entry no document uses any more fails too, so the list stays honest.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DOCS } from './judge-docs';

const ROOT = path.resolve(__dirname, '../../..');

const CODE_DIRS = ['apps/between-queues/static/page/src', 'apps/between-queues/server', 'packages/engines/between-queues/src', 'packages/kit/src'];
const CODE_FILES = ['apps/between-queues/manifest.yml'];

export const ALLOWED: { quote: string; reason: string }[] = [
  { quote: "There are no work items here yet", reason: "Jira's own words on an empty search result, in live still 37 (Jira's own search for neither filter on the gallery 16 pair, taken by the project lead on the development site, 10 Dec 2026, 1:20 PM); not a screen of ours" },
  { quote: "Key highlights", reason: "a section heading on the Queue Coverage for JSM listing page, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Choose 1–10 queues and active status categories. Compare up to 200 visible requests using your current Jira permissions; incomplete reads cannot prove absence.", reason: "the Queue Coverage for JSM listing page's own words, kept exact with its dash, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Showing 598 matches", reason: "the Marketplace site's own result count, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Find active service requests outside your selected operation...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Find invalid, duplicate, and orphaned Jira JQL filters...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Find, audit, and optimize Jira filters with advanced search...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Find saved-filter cleanup needs, check supported dependencie...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Bulk Jira filter management: tag, reassign owners and safely...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Version history for your Jira saved filters", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Catch risky Jira board and saved-filter changes before teams...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Find configured components without an explicit lead...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: "Compare native service queue volumes and flag queues above a...", reason: "an app's card summary on the public Marketplace as the tile shows it, cut short by the site, from the 3 page hand search of 10 Dec 2026 (records/marketplace-hand-search-3-pages-2026-12-10.md)" },
  { quote: 'Questions for facilities', reason: "Jira's own data: a queue name on the development site's Facilities service desk, read from Jira, not a word the app writes" },
  { quote: 'BQL triage', reason: "Jira's own data: the second saved filter name made in Jira on the development site for gallery 16 and 16b, read from Jira" },
  { quote: 'BQL code labels', reason: "Jira's own data: the first saved filter name made in Jira on the development site for gallery 16, read from Jira" },
  { quote: "BQ common", reason: "Jira's own data: a saved filter name the component sample made on the development site" },
  { quote: "BQ every other component", reason: "Jira's own data: a saved filter name the component sample made on the development site" },
  { quote: "Filter for Community sites tickets", reason: "Jira's own data: a public saved filter's name on a public Jira site" },
  { quote: "Filter for Integration prioritisation", reason: "Jira's own data: a public saved filter's name on moodle.atlassian.net" },
  { quote: "Integration backlog", reason: "Jira's own data: a public saved filter's name on moodle.atlassian.net" },
  { quote: "bulk permissions", reason: "Atlassian's own name for the Jira REST call POST /rest/api/3/permissions/check" },
  { quote: "top assignee", reason: "Jira's own data: the words the public saved query text holds in place of a person's name" },
  { quote: "Permissions an admin approves", reason: "a section heading in listing.md, not a screen label" },
  { quote: "Not equals operator (!=) excludes results with empty values in JQL", reason: "Atlassian's own words: the title of its support article" },
  { quote: "Issues fixed with no component aren't counted or listed in release dashboards", reason: "a person's words: the title of the XWiki forum post of 11 Feb 2025" },
  { quote: "Only the ticket key, whether it had an owner and its story points are kept", reason: "our own words about the public data, quoted in SOURCES.md, not a screen label" },
  { quote: "Find active service requests outside your selected operational queues", reason: "an app's card summary on the public Marketplace, from the hand search of 10 Dec 2026 (records/marketplace-hand-search-2026-12-10.md)" },
  { quote: "Catch risky Jira board and saved-filter changes before teams lose trust", reason: "an app's card summary on the public Marketplace, from the hand search of 10 Dec 2026 (records/marketplace-hand-search-2026-12-10.md)" },
  { quote: "Find invalid, duplicate, and orphaned Jira JQL filters in seconds.", reason: "an app's card summary on the public Marketplace, from the hand search of 10 Dec 2026 (records/marketplace-hand-search-2026-12-10.md)" },
  { quote: "Prepare your own Jira filters for custom field renames", reason: "an app's card summary on the public Marketplace, from the hand search of 10 Dec 2026 (records/marketplace-hand-search-2026-12-10.md)" },
  { quote: "Unleash the power of JQL extensions. Discover new ways to search Jira, create reports and automate workflows", reason: "an app's card summary on the public Marketplace, from the hand search of 10 Dec 2026 (records/marketplace-hand-search-2026-12-10.md)" },
  { quote: "Showing 605 matches", reason: "the Marketplace search page's own count, in the hand search record of 10 Dec 2026" },
  { quote: "over 1,000 matches", reason: "the Marketplace search page's own count, in the hand search record of the prediction words, 10 Dec 2026" },
  { quote: "437 matches", reason: "the Marketplace search page's own count, in the hand search record of the prediction words, 10 Dec 2026" },
  { quote: "Showing over 1,000 matches", reason: "the Marketplace search page's own count, in the hand search record of 10 Dec 2026" },
  { quote: "No scheduled monitoring, alerts, Jira writes, AI", reason: "quote of an outside page, not a screen label: the Marketplace listing of JQL Contract Tests for Jira, read by the lead on 10 Dec 2026 (records/marketplace-hand-search-prediction-words-2026-12-10.md)" },
  { quote: "you must have Rovo activated", reason: "quote of an outside page, not a screen label: developer.atlassian.com, the Rovo agent and Rovo MCP guides (matched word for word, 10 Dec 2026)" },
  { quote: "you may not copy, frameset, enclose or otherwise sell, distribute, transmit or broadcast any part of the Platform (including Submissions posted by other users of the Platform", reason: "quote of an outside page, not a screen label: atlassian.com/legal/community-platform-terms-of-use, section 9" },
  { quote: "To add a new Agent to Rovo, you must have Rovo activated.", reason: "quote of an outside page, not a screen label: developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/ (matched word for word, 10 Dec 2026)" },
  { quote: "To expose tools to Rovo, you must have Rovo activated.", reason: "quote of an outside page, not a screen label: developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/ (matched word for word, 10 Dec 2026)" },
  { quote: "External MCP exposure is disabled by default.", reason: "quote of an outside page, not a screen label: developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ (matched word for word, 10 Dec 2026)" },
  { quote: "Create a sample project", reason: "an earlier build's button, named in a dated record of why it was removed (records/sample-without-project-scopes.md)" },
  { quote: "Create and edit issues in Jira, post comments as the user, create worklogs, and delete issues.", reason: "Atlassian's own words: the scope description on its install screen" },
  { quote: "Feedback requested: Optional Scopes in Forge", reason: "Atlassian's own words: the title of a developer community post" },
  { quote: "Failed. BQ-5 is in neither queue, it should be in the second queue. ...", reason: "a live line the engine builds from parts (packages/engines/between-queues/src/check.ts line 53: the key, word(f.got) and the queue), recorded by the self test" },
  { quote: "Removed 10 work items, 1 project, 3 items. Nothing else was touched.", reason: "a live line the morning build printed, built from parts by summarizeRemoval (packages/kit/src/sample.ts); today's build makes no project" },
  { quote: "Removed 2 items. Could not remove: 10 ... Jira does not let you delete work items in project BQ.", reason: "a live line built from parts by summarizeRemoval (packages/kit/src/sample.ts) and server/sample.ts line 120" },
  { quote: "The app no longer tracks the sample in project BQ. Its 10 tickets stay in Jira: BQ-1, ... BQ-10.", reason: "a live line built from parts in server/sample.ts lines 143 and 144" },
  { quote: "Not run to the end. A saved filter of this check is gone, so its queue could not be read. Filter 10315 is gone, or you cannot see it. No result is given until every ticket is read.", reason: "a verbatim live Rovo answer at about 19:02 UTC, in the app's older words; the record says the current words" },
  { quote: "Not run to the end.", reason: "the older words, quoted in the Rovo record's note that says the current words" },
];

const walk = (d: string): string[] => fs.readdirSync(d).flatMap((n) => {
  const f = path.join(d, n);
  return fs.statSync(f).isDirectory() ? walk(f) : /\.(ts|tsx)$/.test(n) ? [f] : [];
});
const SEP = '\u0000';
const corpus = [...CODE_DIRS.flatMap((d) => walk(path.join(ROOT, d))), ...CODE_FILES.map((f) => path.join(ROOT, f))].map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  .replace(/\$\{/g, SEP)
  .replace(/<\/?[A-Za-z][^<>]*>/g, SEP)
  .replace(/\\"/g, '"')
  .replace(/[{}'`]/g, SEP)
  .replace(/\s+/g, ' ');

// a formatted date or time (month name, AM or PM) changes with the data, like a number
const FREE = /[A-Z][A-Z0-9]+-\d+|\d[\d,.:]*|\.\.\.|\u2026|\bN\b|\bKEY\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b|\b[AP]M\b/g;
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['\u2019]/g, "['\u2019\u0000]");
/** The tokens of a quote: words, and FREE where a number, a work item key, N, KEY or "..." stands. */
export function tokens(q: string): string[] {
  return q.replace(FREE, ' \u0001 ').split(/[^A-Za-z0-9'\u2019\u0001=!<>()-]+/).map((t) => t.replace(/^[()]+|[()]+$/g, '')).filter(Boolean);
}
/**
 * True when the quote's words are in the code in order. Two words next to each other in the quote must be next to each
 * other in the code (only spaces and punctuation between), unless a code boundary (a variable, a tag, a string end)
 * sits between them; then up to 160 characters may pass. A FREE token matches up to 160 characters.
 */
export function printed(q: string): boolean {
  const ts = tokens(q);
  const words = ts.filter((t) => t !== '\u0001');
  if (!words.some((w) => /[A-Za-z]{2,}/.test(w))) return true;
  let src = '';
  ts.forEach((t, k) => {
    if (k) src += t === '\u0001' || ts[k - 1] === '\u0001' ? '[^]{0,40}?' : '(?:[\\s.,:;!?"()-]*|[^]{0,30}?\u0000[^]{0,30}?)';
    if (t !== '\u0001') src += k === 0 ? `(?:${esc(t[0].toUpperCase() + t.slice(1))}|${esc(t[0].toLowerCase() + t.slice(1))})` : esc(t);
  });
  src = src.replace(/^\[\^\]\{0,40\}\?/, '');
  return new RegExp(src).test(corpus);
}
// The text also quotes test names ("server: ..."). A quoted test name must be a real test's title, word for word;
// "..." stands for the rest of the title. Rounds 38 and 39 found a renamed test still quoted by its old name.
const TEST_DIRS = ['apps/between-queues/test', 'packages/engines/between-queues/test'];
const testWalk = (d: string): string[] => fs.readdirSync(d).flatMap((n) => {
  const f = path.join(d, n);
  return fs.statSync(f).isDirectory() ? testWalk(f) : /\.test\.tsx?$/.test(n) ? [f] : [];
});
export const TITLES = TEST_DIRS.flatMap((d) => testWalk(path.join(ROOT, d))).flatMap((f) =>
  [...fs.readFileSync(f, 'utf8').matchAll(/\b(?:describe|it|test)(?:\.each\([^]*?\))?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2].replace(/\\(['"`])/g, '$1')));
export function testName(q: string): boolean {
  const parts = q.split(/\s*(?:\.\.\.|\u2026)\s*/).filter(Boolean);
  if (!parts.length) return false;
  return TITLES.some((t) => { let at = 0; for (const p of parts) { const i = t.indexOf(p, at); if (i < 0) return false; at = i + p.length; } return true; });
}
/** Double-quoted phrases outside code spans and outside markdown link targets. */
export function quotes(md: string): { line: number; quote: string }[] {
  const out: { line: number; quote: string }[] = [];
  // a quote may run over a line break: join lines until the straight quote marks pair up (a table row never wraps)
  const lines = md.split('\n').map((raw) => raw.replace(/`[^`]*`/g, ' ').replace(/\]\([^)]*\)/g, ']'));
  for (let n = 0; n < lines.length; n++) {
    let text = lines[n];
    const start = n;
    while ((text.match(/"/g) ?? []).length % 2 === 1 && n + 1 < lines.length && lines[n + 1].trim() && !lines[n + 1].startsWith('|')) text += ' ' + lines[++n].trim();
    for (const m of text.matchAll(/"([^"\n]{2,240})"|“([^”\n]{2,240})”/g)) out.push({ line: start + 1, quote: (m[1] ?? m[2]).replace(/\s+/g, ' ').trim() });
  }
  return out;
}

describe('round 39 gate G1: quoted screen labels are printed by the code', () => {
  const all = DOCS.flatMap((d) => quotes(fs.readFileSync(path.join(ROOT, d), 'utf8')).map((q) => ({ ...q, doc: d })));
  const allowed = new Set(ALLOWED.map((a) => a.quote));
  it('finds quotes to check', () => { expect(all.length).toBeGreaterThan(50); });
  it('0 misses: every quote is in the code or allowed with a reason', () => {
    const misses = all.filter((q) => !allowed.has(q.quote) && !printed(q.quote) && !testName(q.quote)).map((q) => `${q.doc}:${q.line} "${q.quote}"`);
    if (misses.length) console.log(`G1 misses: ${misses.length}\n${misses.join('\n')}`);
    else console.log(`G1 misses: 0 (${all.length} quotes checked, ${ALLOWED.length} allowed)`);
    expect(misses).toEqual([]);
  });
  it('every allowed quote has a reason and is still used', () => {
    for (const a of ALLOWED) expect(a.reason.length).toBeGreaterThan(10);
    const used = new Set(all.map((q) => q.quote));
    expect(ALLOWED.filter((a) => !used.has(a.quote)).map((a) => a.quote)).toEqual([]);
  });
  it('the matcher: numbers and keys are free, words are not', () => {
    expect(printed('Saved. Not fixed yet')).toBe(true);
    expect(printed('Saved. Not mended yet')).toBe(false);
    expect(printed('Try an example')).toBe(true);
    expect(testName('the sample pair: one component and every other, on a real week of Apache Hadoop tickets')).toBe(true);
    expect(testName('the first screen: one component and every other, on a real week of Apache Hadoop tickets')).toBe(false);
  });
});

describe('round 39: Help names the write button as the screen shows it', () => {
  const app = fs.readFileSync(path.join(ROOT, 'apps/between-queues/static/page/src/App.tsx'), 'utf8');
  it('round 41: says Use this repair and that it goes on with the filter name, and no old Write it into name', () => {
    const help = app.slice(app.indexOf('<p>Pick the queue that is right as it is.'));
    expect(help.slice(0, 600)).toContain('press <b>Use this repair</b>, which goes on with the filter\'s name');
    expect(app).not.toContain('<b>Write it into filter</b>');
    expect(app).not.toContain('<b>Write it into the filter</b>');
  });
});

describe('round 39: every "Press X" in the UI names a real button', () => {
  const srcs = ['apps/between-queues/static/page/src/App.tsx', 'apps/between-queues/static/page/src/parts.tsx'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const all = srcs.join('\n');
  const labels = new Set<string>();
  // a button's label: the text after its last '>' and every quoted string inside it (ternary labels)
  for (const m of all.matchAll(/<button\b[\s\S]*?<\/button>/g)) {
    const b = m[0].slice(0, -'</button>'.length);
    labels.add(b.slice(b.lastIndexOf('>') + 1).trim());
    for (const q of b.matchAll(/'([^'{}]+)'/g)) labels.add(q[1]);
  }
  for (const m of all.matchAll(/'([^'{}]+)'/g)) if (/^(Use this repair|Write it into)/.test(m[1])) labels.add(m[1]);
  const presses = [...all.matchAll(/[Pp]ress (?:<b>)?([A-Z][^.<:$]*?)(?:<\/b>|\.| to | and |, )/g)].map((m) => m[1].trim());
  it('finds the press phrases', () => { expect(presses.length).toBeGreaterThanOrEqual(3); });
  it('each pressed label is a button label', () => {
    const miss = presses.filter((p) => ![...labels].some((l) => l === p || l.startsWith(p + ' ')));
    console.log(`Press check: ${presses.length} press phrases, ${miss.length} misses`);
    expect(miss).toEqual([]);
  });
});
