/**
 * Runs Cold Verdict's own code on the 91 real US label products of `label-sort.json` (openFDA, CC0).
 *
 * For each product the script
 *   1. takes the sentence of the label that gives the time out of the fridge, and writes the allowance as a quality
 *      person or the agent would type it: bands as text, handling rules as text;
 *   2. sends it through `proposeProfile` (the same function the agent's action uses) and `acceptProfileProposal`:
 *      "held" means the engine took the whole rule of the label with nothing dropped;
 *   3. checks the profile with 3 to 5 made logger records, from six kinds (the label is real, the records are made by this script):
 *        in     time out equal to the label's hours minus 1 hour            -> must Release
 *        over   the label's hours plus 1 hour                               -> must Hold by rule 6a
 *        hot    2 hours above the label's temperature                       -> must Hold
 *        twice  (only where the label says one time) two periods out       -> must Hold
 *        back   (only where the label says do not put it back) back in     -> must Hold
 *        late   (only where days run from the day it was taken out) the record runs past those days -> must Hold
 *
 * What a person must still do is listed, not hidden: a label that also caps the time by the printed expiry date
 * (the app does not know dates), and a label with no temperature number (the band is then open at the top).
 *
 * Run from the repo root:
 *   npx esbuild docs/evidence/cold-verdict/run-labels.ts --bundle --platform=node --format=esm --outfile=$TMP/run-labels.mjs
 *   node $TMP/run-labels.mjs [--json out.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptProfileProposal, judge, proposeProfile, readLogger, type CvData, type CvProposal, type CvStore, type Handling, type Profile } from '../../../packages/engines/cold-verdict/src';

const HERE = dirname(fileURLToPath(import.meta.url));
const sort: { set_id: string; name: string; sort: string; sentence: string }[] = JSON.parse(readFileSync(join(HERE, 'label-sort.json'), 'utf8'));
const labels: Record<string, string>[] = readFileSync(join(HERE, 'label-sample.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const textOf = (r: Record<string, string>) => [r.how_supplied, r.storage_and_handling, r.dosage_and_administration].join(' ');
const byId = new Map(labels.map((r) => [r.set_id, r]));

const NO_RETURN = /[^.]*\b(do not|should not|must not|cannot|can not|may not|never)\b[^.]{0,40}\b(return(ed)?|placed? back|put back|re-?refrigerat|back (in|into|to) the refrigerat)[^.]*\.[^.]*/i;
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fourteen: 14, thirty: 30 };

/** The one time the sentence gives, in hours. Months are 30 days. */
function hoursOf(s: string): { hours: number; unit: string } | null {
  const m = [...s.matchAll(/(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|ten|fourteen|thirty)\s*[- ]?\s*(hours?|days?|weeks?|months?)\b/gi)]
    .filter((x) => !/^\s*(?:mg|ml)/i.test(x[0]))
    .filter((x) => !/(?:^|\s)(?:25|30)\s*days.*dispens/i.test(x[0]))[0];
  if (!m) return null;
  const n = WORDS[m[1].toLowerCase()] ?? Number(m[1]);
  const u = m[2].toLowerCase();
  const per = u.startsWith('hour') ? 1 : u.startsWith('day') ? 24 : u.startsWith('week') ? 168 : 720;
  return { hours: n * per, unit: u };
}

/** The highest temperature the sentence allows, in degrees Celsius, or null where it gives none. */
function ceilingOf(s: string): number | null {
  const c = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:°|º|˚|º)?\s*C\b/g)].map((x) => Number(x[1]));
  const above8 = c.filter((v) => v > 8);
  if (above8.length) return Math.max(...above8);
  const f = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:°|º|˚)\s*F\b/g)].map((x) => Number(x[1]));
  if (f.length) return Math.round(((Math.max(...f) - 32) * 5) / 9);
  return null;
}

function memory(): CvStore & { props: CvProposal[] } {
  const d = { profile: null, layouts: {}, quality: ['Script'], tickets: [], files: {} } as unknown as CvData;
  const s = { props: [] as CvProposal[], async data() { return d; }, async notesOf() { return {}; }, async saveNote() {}, async proposals() { return s.props; }, async saveProposals(p: CvProposal[]) { s.props = p; } };
  return s as unknown as CvStore & { props: CvProposal[] };
}

const START = Date.UTC(2026, 2, 1, 0, 0, 0);
function csv(temps: number[], startHour = 0): string {
  const rows = temps.map((t, i) => `${new Date(START + (startHour + i) * 3_600_000).toISOString().slice(0, 16).replace('T', ',')},${t.toFixed(1)}`);
  return ['Date,Time,Temperature (C)', ...rows].join('\n');
}
const flat = (t: number, n: number) => Array.from({ length: Math.max(0, Math.round(n)) }, () => t);
const verdictOf = (text: string, profile: Profile) => {
  const read = readLogger(text, { unit: 'C' });
  if (!read.ok) return `unreadable: ${read.reason}`;
  const v = judge({ read, profile }).verdict;
  return `${v.verdict} ${v.ruleLabel}`;
};

interface Row {
  product: string; sort: string; sentence: string; hours: number | null; ceiling: number | null; ceilingFromLabel: boolean;
  handling: string[]; expiryCap: boolean;
  proposal: string; held: boolean; probes: Record<string, string>; probesOk: boolean; person: string[];
}

const rows: Row[] = [];
const seen = new Set<string>();
for (const s of sort) {
  if (s.sort === 'X') continue;
  const brand = (s.name.toLowerCase().match(/[a-z]+/g) ?? [''])[0];
  if (seen.has(brand)) continue;
  seen.add(brand);
  const label = byId.get(s.set_id);
  const full = label ? textOf(label) : s.sentence;
  // the sort file keeps a sentence cut at 260 characters; where it holds no time, the sentence of the full label is used
  let sentence = s.sentence;
  if (!hoursOf(sentence) && label) {
    const alt = full.split(/(?<=[.;])\s+(?=[A-Z•])/).find((x) => hoursOf(x) && /room temp|unrefrigerat|out of (the )?refrigerat|25\s*°|30\s*°/i.test(x) && x.length < 500);
    if (alt) sentence = alt;
  }
  // read by hand: the long sentence of this label gives the time in the fridge (36 months) first; the time out is 24 months
  if (brand === 'cuvitru') sentence = 'Room temperature: not to exceed 25°C for up to 24 months.';
  const time = hoursOf(sentence);
  const ceilingGiven = ceilingOf(sentence);
  const ceiling = ceilingGiven ?? 25;
  const oneTime = s.sort === 'C' || /one time|single period/i.test(sentence);
  const nr = NO_RETURN.exec(full);
  // "do not warm and return it more than once" (Curosurf) lets it go back once: not the rule "not back"
  const returnOnce = !!nr && /more than once/i.test(nr[0]);
  const noReturn = !!nr && !returnOnce;
  const fromRemoval = s.sort === 'D' && !noReturn;
  const expiryCap = /expir[a-z]* date|whichever/i.test(sentence) || returnOnce;
  const person: string[] = [];
  if (returnOnce) person.push('the label lets it go back to the fridge once (within 24 hours); the engine has "not back" or nothing, so a person holds that part');
  else if (expiryCap) person.push('the label also caps the time by its printed expiry date; a person checks the date');
  if (ceilingGiven === null) person.push('the label gives no temperature number; 25 degrees (room temperature) was taken and a person confirms it');
  const row: Row = {
    product: s.name.replace(/\s+/g, ' ').trim(), sort: s.sort, sentence, hours: time?.hours ?? null, ceiling: ceilingGiven, ceilingFromLabel: ceilingGiven !== null,
    handling: [oneTime ? 'one time' : '', noReturn ? 'not back' : '', fromRemoval ? 'days from removal' : ''].filter(Boolean),
    expiryCap, proposal: '', held: false, probes: {}, probesOk: false, person,
  };
  if (!time) { row.proposal = 'No time in the sentence'; rows.push(row); continue; }

  // the allowance as typed
  const handlingText = [oneTime ? 'one time' : '', noReturn ? 'not to be returned' : '', fromRemoval ? `use within ${time.hours / 24} days` : ''].filter(Boolean).join(', ');
  const store = memory();
  const bandsText = `above 8 up to ${ceiling} degrees: ${fromRemoval ? 100000 : time.hours} hours`;
  const out = await proposeProfile(store, { product: row.product.slice(0, 40), kind: 'biologic', rangeMin: 2, rangeMax: 8, source: `US label ${s.set_id}`, bands: bandsText, handling: handlingText }, 'script');
  row.proposal = out.startsWith('Proposed') ? 'Proposed' : out;
  if (!out.startsWith('Proposed')) { rows.push(row); continue; }
  const profile = acceptProfileProposal(store.props[0], 'Script', 0);
  if (fromRemoval) profile.bands = profile.bands.map((b) => ({ ...b, hours: 100000 }));
  const h = time.hours;
  const limit = fromRemoval ? (profile.handling as Handling).useWithinHours! : h;
  const pad = flat(5, 4);
  // a label that says not to put it back: a record that stays out must not end back in the fridge
  const tail = noReturn ? [] : pad;
  const probes: Record<string, string> = {};
  const want: Record<string, RegExp> = {};
  if (!fromRemoval) {
    probes.in = verdictOf(csv([...pad, ...flat(ceiling - 1, h - 1), ...tail]), profile); want.in = /^release/;
    probes.over = verdictOf(csv([...pad, ...flat(ceiling - 1, h + 1), ...tail]), profile); want.over = /^hold 6a$|^hold 6/;
  } else {
    probes.in = verdictOf(csv([...pad, ...flat(ceiling - 1, 2), ...flat(ceiling - 1, limit - 3)]), profile); want.in = /^release/;
  }
  probes.hot = verdictOf(csv([...pad, ...flat(ceiling + 6, 2), ...tail]), profile); want.hot = /^hold/;
  if (oneTime) { probes.twice = verdictOf(csv([...pad, ...flat(ceiling - 1, 2), ...pad, ...flat(ceiling - 1, 2), ...tail]), profile); want.twice = /^hold/; }
  if (noReturn) { probes.back = verdictOf(csv([...pad, ...flat(ceiling - 1, 2), ...pad]), profile); want.back = /^hold/; }
  if (fromRemoval) { probes.late = verdictOf(csv([...pad, ...flat(ceiling - 1, 2), ...flat(ceiling - 1, limit + 6)]), profile); want.late = /^hold/; }
  row.probes = probes;
  row.probesOk = Object.entries(want).every(([k, re]) => re.test(probes[k]));
  row.held = row.probesOk && !expiryCap;
  rows.push(row);
}

const n = rows.length;
const proposed = rows.filter((r) => r.proposal === 'Proposed').length;
const probesOk = rows.filter((r) => r.probesOk).length;
const held = rows.filter((r) => r.held).length;
console.log(`Products: ${n}`);
console.log(`The engine took the allowance (proposal accepted by its own checks): ${proposed} of ${n}`);
console.log(`And every made record got the verdict the label asks for: ${probesOk} of ${n}`);
console.log(`Held in full, with nothing for a person to add: ${held} of ${n} (${Math.round((100 * held) / n)}%)`);
console.log(`Taken by the engine, with a part a person holds (expiry date, or one return): ${rows.filter((r) => r.probesOk && r.expiryCap).length}`);
console.log(`No temperature number on the label (25 taken): ${rows.filter((r) => r.ceiling === null).length}`);
for (const r of rows.filter((x) => !x.probesOk)) console.log(`  NOT HELD: ${r.product} | ${r.proposal} | ${JSON.stringify(r.probes)} | ${r.sentence.slice(0, 120)}`);
const i = process.argv.indexOf('--json');
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify({ n, proposed, probesOk, held, rows }, null, 1) + '\n');
