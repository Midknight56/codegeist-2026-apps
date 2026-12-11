// Round 44, from round 43 (A 17, B 18). Both judges read "3 steps, then press Use this repair" as 4 presses, the third
// round running; still 26 put an unrelated failed card under "Not counted to the end", because the Check tab matched a
// saved check by its scope alone; the criteria block was dense, Hadoop had two numbers and the daily run limit four
// wordings; TEST-RUN.md gave one count. Each test failed on main 60b045c0 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { samePair } from '../static/page/src/parts';

const ROOT = path.resolve(__dirname, '../../..');
const S = 'docs/submission/between-queues';
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, '');
const dev = read(`${S}/devpost.md`);
const parts = read('apps/between-queues/static/page/src/parts.tsx');
const app = read('apps/between-queues/static/page/src/App.tsx');
const shots = read('apps/between-queues/tools/gallery-shots.mjs');
// round 45: the daily run limit is now part of the one timing sentence
const DAILY = 'The daily run takes saved checks and saved service desks in turn, about 7 a run. On a site with 200 saved checks, each one has its turn about once in 29 days.';

describe('round 44 item 1: Use this repair is step 4, in the app and the picture', () => {
  const bar = JSON.parse(parts.match(/const names = (\[[^\]]+\])/)![1].replace(/'/g, '"')) as string[];
  it('the step bar has 4 names, the last Use this repair', () => expect(bar).toEqual(['See the gap', 'Preview the repair', 'Save as a check', 'Use this repair']));
  it('gallery 18 is cut into the bar\'s steps, numbered 1 to 4', () => {
    const cuts = [...shots.matchAll(/await cut\((\d+|null), '([^']+)'/g)].map((m) => [m[1], m[2]]);
    expect(cuts).toEqual(bar.map((n, i) => [String(i + 1), n]));
  });
});

describe('round 44 item 6: the Check tab shows only the saved check for this pair', () => {
  const f = (id: string) => ({ kind: 'filter', id });
  it('two saved filters must be the same two, in either order', () => {
    expect(samePair({ first: f('10268'), second: f('10269') }, { first: f('10268'), second: f('10269') })).toBe(true);
    expect(samePair({ first: f('10268'), second: f('10269') }, { first: f('10269'), second: f('10268') })).toBe(true);
    expect(samePair({ first: f('10268'), second: f('10272') }, { first: f('10331'), second: f('10333') })).toBe(false);
    expect(samePair({ first: f('10268'), second: f('10269') }, { first: f('10268'), second: f('10333') })).toBe(false);
  });
  it('a typed or public rule keeps the scope match, since its repair changes the rule text', () => {
    expect(samePair({ first: { kind: 'typed' }, second: { kind: 'typed' } }, { first: { kind: 'typed' }, second: { kind: 'typed' } })).toBe(true);
  });
  it('the page uses it', () => expect(app).toContain('const current = checks.find((c) => sameScope(c.scope, input.scope) && samePair(c, input));'));
});

describe('round 44 item 3: the unique part leads, and a test the judge can repeat replaces the search claim', () => {
  const opener = dev.slice(dev.indexOf('\n') + 1, dev.indexOf('![')).trim();
  it('the first paragraph says the prediction and the proved repair', () => {
    // round 47: the opener's third sentence, in plainer words
    expect(opener).toMatch(/says where tickets not made yet will land, and tests the fix on the same tickets/);
  });
  it('the write-up makes no "no app does this" claim from the hand search', () => {
    // round 48: the third hand search backs one sentence on what none of its cards says, always with its limit beside it
    expect(dev).not.toMatch(/No tile says|no app says/i);
    const none = dev.split(/(?<=\.) /).findIndex((x) => x.startsWith('None says it reads two queue rules together'));
    expect(none).toBeGreaterThan(0);
    expect(dev.split(/(?<=\.) /).slice(none, none + 3).join(' ')).toMatch(/This is not proof that no such app exists\./);
  });
  it('it gives a test to repeat, with gallery 16c and a ticket made after the check', () => {
    const t = dev.split('\n').find((l) => l.startsWith('A test you can repeat on your own site:'))!;
    expect(t).toContain('(gallery 16c, live)');
    expect(t).toMatch(/the app names it by key/);
  });
  it('the repeatable test points at the live prediction coming true, gallery 16d, built from stills 38, 40 and 39', () => {
    const t = dev.split('\n').find((l) => l.startsWith('A test you can repeat on your own site:'))!;
    expect(t).toContain('(gallery 16d, live)');
    expect(t).not.toContain('BQ-12');
    for (const n of ['38-before-zero-missing-prediction-live.png', '39-after-new-ticket-bql-12-missing-live.png', '40-jira-neither-rule-finds-bql-12-live.png']) expect(shots).toContain(`'${n}'`);
    expect(dev).toContain('(gallery/16d-live-prediction-comes-true.png)');
    const audit = read('docs/reports/between-queues/PICTURE-AUDIT.md');
    for (const f of ['gallery/16d-live-prediction-comes-true.png', 'stills/38-before-zero-missing-prediction-live.png', 'stills/39-after-new-ticket-bql-12-missing-live.png', 'stills/40-jira-neither-rule-finds-bql-12-live.png']) {
      expect(audit, f).toMatch(new RegExp(`^\\| ${f} \\|[^|]+\\| live \\| yes \\|`, 'm'));
    }
  });
  it('PROOF keeps the hand search, dated, with its limit', () => {
    const proof = read(`${S}/PROOF.md`);
    expect(proof).toContain('records/marketplace-hand-search-3-pages-2026-12-10.md');
    expect(proof).toMatch(/could be missed/);
  });
});

describe('round 44 item 4: a short criteria block, one Hadoop number, one daily run wording', () => {
  const block = dev.slice(dev.indexOf('## Judging criteria at a glance'), dev.indexOf('\n|', dev.indexOf('## Judging criteria at a glance')));
  const paras = block.split('\n').filter((l) => l.startsWith('**'));
  it('the block keeps its 5 criteria, each one short paragraph', () => {
    expect(paras.map((p) => p.match(/^\*\*(.+?)\.\*\*/)![1])).toEqual(['Technological Implementation', 'Design', 'Potential Impact', 'Innovation/Idea', 'Presentation']);
    for (const p of paras) expect(p.length, p.slice(0, 30)).toBeLessThan(660);
  });
  it('no test count in the block: the count is in TEST-RUN.md', () => expect(block).not.toMatch(/\d+ tests/));
  // round 48 (judge A): the write-up gives 975 beside 977 in its impact sentence; every other file keeps one figure
  it('one Hadoop figure, 977, outside PROOF and the impact sentence', () => {
    expect(dev.split('\n').filter((l) => /\b97[56]\b/.test(l)).map((l) => l.slice(0, 21))).toEqual(['**Potential Impact.**']);
    for (const f of ['apps/between-queues/JUDGES.md', `${S}/help.md`, `${S}/REAL-DATA.md`, `${S}/gallery/CAPTIONS.md`, `${S}/FILM.md`, `${S}/listing.md`]) {
      expect(read(f), f).not.toMatch(/\b97[56]\b/);
    }
    expect(dev).toMatch(/the app finds 977/);
  });
  it('the daily run limit has one wording: once in the write-up, the same words wherever else it is said', () => {
    expect(dev.split(DAILY)).toHaveLength(2);
    const lim = dev.slice(dev.indexOf('## Honest limits'));
    // round 46: the first bullet is the timing statement, the second this daily run limit (round-45.test.ts holds the first)
    expect(lim.split('\n').filter((l) => l.startsWith('- '))[1].startsWith(`- ${DAILY}`)).toBe(true);
    expect(dev).toMatch(/When it runs is the first line under Honest limits\./);
    for (const f of ['apps/between-queues/JUDGES.md', `${S}/help.md`, `${S}/PROOF.md`]) {
      const t = read(f);
      if (/29 days|about 7|20 seconds/.test(t)) expect(t, f).toContain(DAILY);
      expect(t, f).not.toMatch(/may wait more than a day/);
    }
  });
});

describe('round 44 item 5: TEST-RUN gives two counts and says the kit is not counted', () => {
  // TEST-RUN.md is written only when every test passes, so the tool's own source is what must hold the two counts;
  // the record is checked once it exists in the new form
  const tool = read('apps/between-queues/tools/test-run.mjs');
  const run = read(`${S}/TEST-RUN.md`);
  const fresh = run.includes('What they test:');
  it('the tool writes the two counts, the kit line and each file\'s kind', () => {
    expect(tool).toContain('| Product logic: the engine, the server and the page code | ${total - writeupN} |');
    expect(tool).toContain("| The write-up, the judge files, captions, picture counts and the public copy's rules | ${writeupN} |");
    expect(tool).toContain('has its own tests. They are not in these counts.');
    for (const n of tool.match(/const WRITEUP = new Set\((\[[^\]]+\])/)![1].match(/'([a-z0-9-]+)'/g)!) {
      expect(fs.existsSync(path.join(ROOT, 'apps/between-queues/test', `${n.slice(1, -1)}.test.ts`)), n).toBe(true);
    }
  });
  it('product logic and write-up counts add up to the total', () => {
    if (!fresh) return;
    const total = Number(/\| \*\*All\*\* \| \| \*\*(\d+)\*\* \|/.exec(run)![1]);
    const logic = Number(/\| Product logic: the engine, the server and the page code \| (\d+) \|/.exec(run)![1]);
    const words = Number(/\| The write-up, the judge files, captions, picture counts and the public copy's rules \| (\d+) \|/.exec(run)![1]);
    expect(logic + words).toBe(total);
    expect(logic).toBeGreaterThan(0);
    expect(words).toBeGreaterThan(0);
  });
  it('says the kit tests are not in the counts', () => fresh && expect(run).toMatch(/The shared kit \(`packages\/kit`[^)]*\) has its own tests\. They are not in these counts\./));
  it('each file says its kind', () => fresh && expect(run).toMatch(/\| `apps\/between-queues\/test\/round-44\.test\.ts` \| \d+ \| write-up or pictures \|/));
});
