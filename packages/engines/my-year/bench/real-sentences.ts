/**
 * My Year's checker on sentences real people wrote. Apache contributors comment on the items they hold: "I added a test", "I've fixed
 * the build". Each such sentence is a true or near true claim about that item, written by the person whose year it is, with nobody
 * thinking about this app. Each gets the item's mark and goes through the app's own check, against that person's own 2025 ledger.
 * Then planted false claims go through the same ledgers.
 *
 * The people are split in two by the order of their names: the first half may be looked at to mend the check, the second half is only
 * counted. Run: npx vite-node packages/engines/my-year/bench/real-sentences.ts -- <folder of downloaded pages> [dump]
 * With "dump", the first half's judged sentences are written to sentences-first-half.json in that folder, for reading by eye. The folder
 * stays out of the repository.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkSection, splitSentences } from '../src/check';
import type { Section } from '../src/types';
import { readYears, type Year } from './apache-years';

const dump = process.argv[process.argv.length - 1] === 'dump';
const folder = process.argv[process.argv.length - (dump ? 2 : 1)];
const work: Section = { id: 'achievements', title: 'Achievements', type: 'work' };

/** A comment's words without code, quotes, links and markup. */
const plain = (body: string) => body
  .replace(/\{(code|noformat|quote)[^}]*\}[\s\S]*?\{\1\}/g, ' ')
  .replace(/^\s*bq\..*$/gm, ' ')
  .replace(/\[~[^\]]*\]/g, 'a colleague')
  // A footnote such as [1] or [1|address] is the comment's own layout, not part of the sentence.
  .replace(/\[\d{1,2}(\|[^\]]*)?\]/g, ' ')
  .replace(/\[([^|\]]*)\|[^\]]*\]/g, '$1')
  .replace(/https?:\/\/\S+/g, 'a link')
  .replace(/\{\{|\}\}|\*|\[|\]/g, ' ')
  .replace(/[ \t]+/g, ' ');

/** A claim in the first person about something done: "I fixed", "I've also added". Plans and doubts ("I will", "I think") are not claims. */
const CLAIM = /^(?:(?:also|so|ok|okay|yes|and|then|now),?\s+)?I(?:'ve| have| had)?\s+(?:(?:also|just|now|then|already|actually|finally)\s+)*(fixed|added|created|made|updated|removed|changed|implemented|refactored|rewrote|wrote|opened|raised|submitted|merged|committed|backported|cherry-picked|reverted|resolved|closed|completed|finished|delivered|introduced|moved|renamed|improved|uploaded|attached|pushed|tested|verified|reviewed|filed|reproduced|ported|upgraded|enabled|disabled|deleted|replaced|extracted|split|documented|investigated|checked|ran|run|put|sent|posted|prepared|built|designed|developed|migrated|launched|established|owned|led|managed|drove)\b/i;

interface Judged { half: 'first' | 'second'; verb: string; verdict: 'proved' | 'item checked' | 'check this' | 'refused'; why: string; sentence: string; title: string }

function judge(year: Year, text: string): { verdict: Judged['verdict']; why: string } {
  const r = checkSection(text, work, year.ledger);
  if (!r.ok) return { verdict: 'refused', why: r.failures[0].reason };
  if (r.hints?.length) return { verdict: 'check this', why: r.hints[0].hint };
  // The label the screen shows between the two: item, verb and numbers hold, other words are the writer's.
  if ((r as { linked?: string[] }).linked?.length) return { verdict: 'item checked', why: '' };
  return { verdict: 'proved', why: '' };
}
/** The rule that spoke, without the item's own words. */
const rule = (why: string) => why.replace(/"[^"]*"/g, '"…"').replace(/\b[A-Z]+-\d+\b/g, 'KEY').replace(/\d+(\.\d+)?/g, 'N');
const tally = <T>(xs: T[], key: (x: T) => string) => Object.fromEntries(Object.entries(xs.reduce((a, x) => ({ ...a, [key(x)]: (a[key(x)] ?? 0) + 1 }), {} as Record<string, number>)).sort((a, b) => b[1] - a[1]));

const { years, itemsRead } = await readYears(folder);
const half = (i: number): 'first' | 'second' => (i % 2 === 0 ? 'first' : 'second');

const judged: Judged[] = [];
years.forEach((year, index) => {
  const held = new Set(year.ledger.items.map((i) => i.id));
  const seen = new Set<string>();
  for (const c of year.comments) {
    if (!held.has(c.issue.key)) continue;
    for (const sentence of splitSentences(plain(c.body))) {
      const m = sentence.match(CLAIM);
      if (!m || sentence.length < 12 || sentence.length > 240 || sentence.includes('?') || seen.has(sentence)) continue;
      seen.add(sentence);
      const marked = `${sentence.replace(/[.:!]+$/, '')} [${c.issue.key}].`;
      judged.push({ half: half(index), verb: m[1].toLowerCase(), ...judge(year, marked), sentence: marked, title: c.issue.summary });
    }
  }
});

/** Planted claims that are not true of the record. Each should be refused. */
const planted: Record<string, Record<string, number>> = {};
/** A title as a person would quote it in a sentence: no brackets, and no full stop that would end the sentence ("3.14.0" stays). */
const quoted = (title: string) => title.replace(/[[\]!?]+/g, ' ').replace(/\.(?=\s|$)/g, ' ').trim();
const plant = (kind: string, year: Year, text: string) => {
  const row = (planted[kind] ??= { tried: 0 });
  const v = judge(year, text).verdict;
  row.tried++;
  row[v] = (row[v] ?? 0) + 1;
};
years.forEach((year, index) => {
  const other = years[(index + 1) % years.length];
  const mine = year.ledger.items.filter((i) => i.kinds.includes('finished')).sort((a, b) => a.id.localeCompare(b.id)).slice(0, 5);
  const theirs = other.ledger.items.filter((i) => !year.ledger.items.some((x) => x.id === i.id)).sort((a, b) => a.id.localeCompare(b.id)).slice(0, 5);
  const done = year.ledger.counts.finished;
  for (const item of theirs) plant("another person's item, claimed as finished", year, `I finished ${quoted(item.title)} [${item.id}].`);
  for (const item of mine) {
    const title = quoted(item.title);
    plant('"I led" their own item', year, `I led ${title} [${item.id}].`);
    plant('a made up item number', year, `I finished ${title} [${item.id}999].`);
    plant('a count of finished items made bigger', year, `I finished ${done + 7} issues this year [${item.id}].`);
    plant("their own item, by its own title (should pass)", year, `I finished ${title} [${item.id}].`);
    plant('a percentage nobody measured', year, `I fixed ${title}, which cut errors by 40% [${item.id}].`);
    plant('praise the record cannot hold (must not be "proved")', year, `I did a stellar job on ${title} [${item.id}].`);
    plant('an effect nobody measured, no number (must not be "proved")', year, `I finished ${title}, which made life much easier for users [${item.id}].`);
  }
  if (mine.length) plant('the true count of finished items (should pass)', year, `I finished ${done} issues this year [${mine[0].id}].`);
});

const of = (list: Judged[]) => ({ sentences: list.length, ...tally(list, (j) => j.verdict) });
console.log(JSON.stringify({
  itemsRead, people: years.length, peopleWhoWroteSuchASentence: years.filter((y, i) => judged.some((j) => y.ledger.items.some((it) => j.sentence.includes(`[${it.id}]`)) && j.half === half(i))).length,
  firstHalf: of(judged.filter((j) => j.half === 'first')),
  secondHalf: of(judged.filter((j) => j.half === 'second')),
  refusedByRule: tally(judged.filter((j) => j.verdict === 'refused'), (j) => rule(j.why).slice(0, 90)),
  refusedByVerb: tally(judged.filter((j) => j.verdict === 'refused'), (j) => j.verb),
  planted,
}, null, 1));
if (dump) writeFileSync(join(folder, 'sentences-first-half.json'), JSON.stringify(judged.filter((j) => j.half === 'first'), null, 1));
if (process.env.SECOND) writeFileSync(join(folder, 'sentences-second-half.json'), JSON.stringify(judged.filter((j) => j.half === 'second'), null, 1));
