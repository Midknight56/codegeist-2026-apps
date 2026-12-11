// Round 42, faults F1, F3, F4 and F5 of round 41 (both judges at 3 for presentation and design):
// F1 the write-up said "three steps" and "four steps", the guide 4, the step bar 3; F3 "the first table in Help"
// pointed at help.md, which had no table; F4 a 1,454 character install address sat inside step 1; F5 the text before
// the first picture was dense, with JQL, iqlFunction, Presentation view and numbers a reader cannot place yet.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { agreeRows, unreadRows } from '../static/page/src/parts';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, '');
const S = 'docs/submission/between-queues';
const dev = read(`${S}/devpost.md`);
const judges = read('apps/between-queues/JUDGES.md');
const help = read(`${S}/help.md`);
const parts = read('apps/between-queues/static/page/src/parts.tsx');
const STEP_NAMES = JSON.parse(parts.match(/export function Steps[\s\S]*?const names = (\[[^\]]*\]);/)![1].replace(/'/g, '"')) as string[];
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const criteria = dev.slice(dev.indexOf('## Judging criteria at a glance'), dev.indexOf('\n|', dev.indexOf('## Judging criteria at a glance')));

describe('round 42 F1: one step count everywhere, the step bar\'s', () => {
  // round 44: Use this repair is step 4 in the bar (both judges read the old 3 steps plus a press as 4, three rounds running)
  it('the step bar has 4 steps', () => expect(STEP_NAMES).toEqual(['See the gap', 'Preview the repair', 'Save as a check', 'Use this repair']));
  it('every "N steps" in the write-up, the guide, Help and the listing is the step bar\'s count', () => {
    for (const f of [`${S}/devpost.md`, 'apps/between-queues/JUDGES.md', `${S}/help.md`, `${S}/listing.md`, 'apps/between-queues/README.md']) {
      for (const m of read(f).matchAll(/\b(\d+|one|two|three|four|five|six) steps\b/gi)) {
        const n = WORDS[m[1].toLowerCase()] ?? Number(m[1]);
        expect(n, `${f}: "${m[0]}"`).toBe(STEP_NAMES.length);
      }
    }
  });
  it('the write-up\'s try list is the step bar, in order, by name', () => {
    const top = dev.slice(0, dev.indexOf('## Judging criteria at a glance'));
    expect([...top.matchAll(/^\d+\. \*\*(.+?)\.\*\*/gm)].map((m) => m[1])).toEqual(STEP_NAMES);
  });
  it('the guide\'s first minute has 4 numbered steps', () => {
    const minute = judges.slice(judges.indexOf('## One minute'), judges.indexOf('One more press'));
    expect(minute).toMatch(/^## One minute: install, then 4 steps$/m);
    expect([...minute.matchAll(/^(\d)\. /gm)].map((m) => m[1])).toEqual(['1', '2', '3', '4']);
  });
});

describe('round 42 F3: each "Check it:" names a thing a judge can open', () => {
  const checks: Record<string, () => void> = {
    'the first table in Help, in the app and in help.md': () => {
      const tables = help.split('\n\n').filter((b) => b.startsWith('| '));
      const rows = tables[0].split('\n').slice(2).map((l) => l.split('|').map((c) => c.trim()));
      expect(rows.map((r) => [r[1].replace(/^`|`$/g, ''), Number(r[2]), Number(r[3]), r[4]])).toEqual(agreeRows().map((r) => [r.rule, r.jira, r.reader, r.same ? 'yes' : 'no']));
      const unread = tables[1].split('\n').slice(2).map((l) => l.split('|').map((c) => c.trim()));
      expect(unread.map((r) => [r[1].replace(/^`|`$/g, ''), r[2]])).toEqual(unreadRows().map((r) => [r.rule, r.reason]));
      // and on the app's Help page it is the first table
      const app = read('apps/between-queues/static/page/src/App.tsx');
      const helpPage = app.slice(app.indexOf('function Help('));
      expect(helpPage.indexOf('<AgreeTable')).toBeGreaterThan(0);
      expect(helpPage.indexOf('<AgreeTable')).toBeLessThan(helpPage.indexOf('<table') < 0 ? Infinity : helpPage.indexOf('<table'));
    },
    'the four steps above, and the picture above them': () => {
      const top = dev.slice(0, dev.indexOf('## Judging criteria at a glance'));
      expect(top.indexOf('![')).toBeGreaterThan(0);
      expect(top.indexOf('![')).toBeLessThan(top.indexOf('1. **'));
      expect([...top.matchAll(/^\d+\. \*\*/gm)]).toHaveLength(STEP_NAMES.length);
    },
    'every number has its raw record in the proof pack': () => expect(fs.existsSync(path.join(ROOT, S, 'PROOF.md'))).toBe(true),
    'the table below': () => expect(dev.slice(dev.indexOf('## Judging criteria at a glance')).split('\n## ')[0]).toMatch(/\n\| \| Reads the queues' rules, not the tickets \| Says where tickets not made yet land \|/),
    "the judge's guide": () => expect(judges).toMatch(/^## One minute/m),
  };
  const pointers = [...criteria.matchAll(/Check it: ([^\n]+?)\.(?:\n|$)/g)].map((m) => m[1]);
  it('there is one pointer for each of the 5 criteria', () => expect(pointers).toHaveLength(5));
  for (const p of pointers) it(`"${p}"`, () => { expect(Object.keys(checks), `no check for: ${p}`).toContain(p); checks[p](); });
});

describe('round 42 F4: the install line is short', () => {
  const url = read('docs/submission/INSTALL-LINKS.md').match(/^\| between-queues \| (\S+) \|$/m)![1];
  for (const [name, text] of [['devpost', dev], ['JUDGES', judges]] as const) {
    it(`${name}: the address is written once, at the end, as [install], and no step holds it`, () => {
      expect(text.split(url)).toHaveLength(2);
      expect(text.trimEnd().endsWith(`[install]: ${url}`)).toBe(true);
      expect(text).toMatch(/\[install link for Between Queues\]\[install\]/);
      const firstScreen = name === 'devpost' ? text.slice(0, text.indexOf('## Judging criteria')) : text.slice(0, text.indexOf('One more press'));
      expect(firstScreen).not.toMatch(/https?:\/\//);
      for (const line of firstScreen.split('\n')) expect(line.length, line.slice(0, 60)).toBeLessThan(700);
    });
  }
});

describe('round 42 F5: the first screen of the write-up is plain', () => {
  const before = dev.slice(dev.indexOf('\n') + 1, dev.indexOf('!['));
  // round 47 (both judges): the plain opener, then the line that says what a queue and its rule are
  it('two paragraphs come before the first picture, the opener and the words, and the try steps right after it', () => {
    expect(before.trim().split('\n\n')).toHaveLength(2);
    const after = dev.slice(dev.indexOf('!['));
    expect(after.split('\n\n')[1]).toMatch(/^\*\*Try it in 60 seconds\.\*\*/);
  });
  it('the first picture is the whole path, open to Passed', () => expect(dev.slice(dev.indexOf('![')).split('\n')[0]).toMatch(/\(gallery\/18-first-use-open-to-passed\.png\)$/));
  it('no jargon or unplaced numbers before it', () => {
    for (const w of [/\bJQL\b/, /iqlFunction/, /Presentation view/i, /stand-in/i, /\b394\b/, /\b166\b/, /10 of 10/, /https?:/, /`/]) expect(before, String(w)).not.toMatch(w);
    expect(before.length).toBeLessThan(800);
  });
  // round 43: the definitions moved below the try steps (round-43.test.ts); the opener only says who, what broke, what it does
  // round 46: the opening sentence says it (round-46.test.ts)
  it('the write-up says what a queue and a rule are, right after the opener', () => expect(before.trim().split('\n\n')[1]).toBe('A queue is a list a team works from, such as a saved filter. Its rule is the search behind it.'));
});
