/**
 * What Step Out's name matching does not catch. A looser reader of names proposes pairs the app did not exact match and did not ask
 * about: the two names share two words of three or more letters, or half of the shorter name's words including one that few of the body's
 * suppliers use. A person then reads each pair and says
 * whether it is the same firm. This is the recall figure for the app's two steps together (exact, and "may be one firm: ask").
 * The proposer only sees pairs that share words, so a miss with no word in common (an abbreviation, a trading name) is not in the count.
 *
 * Run: npx vite-node packages/engines/step-out/bench/registers-missed.ts -- <folder with spend.json> <folder with the register files>
 * Writes missed-pairs.json beside the register files (firm names, for reading by eye; not kept in the repository).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { looksLike, plainName, sameName } from '../src/names';

const [spendFolder, registerFolder] = process.argv.slice(2).filter((a) => a !== '--');
// A body whose register was not read is left out.
const spend: { register: string; name: string; suppliers: Record<string, number> }[] = (JSON.parse(readFileSync(join(spendFolder, 'spend.json'), 'utf8')) as { register: string; name: string; suppliers: Record<string, number> }[]).filter((b) => existsSync(join(registerFolder, `${b.register}.json`)));
const NAMING = /^(interest with|outside employer|private practice name|body\/organisation\/individual name|company name that shares are with|name of individual sponsor or organisation)$/i;
const NOT_A_NAME = /^(self|myself|n\/?a|none|nil|me|my (father|mother|husband|wife|partner|spouse|son|daughter|brother|sister)|father|mother|husband|wife|partner|spouse|son|daughter|brother|sister|secondary private employment|private practice|other)$/i;
/** Words that say what kind of body it is, not which one. */
const COMMON = new Set('health healthcare medical services service group limited trust nhs foundation hospital hospitals university council practice surgery care community partnership centre center clinic national general london england yorkshire leeds bradford wakefield kirklees calderdale huddersfield cambridge cambridgeshire wirral warrington halton west north south east united kingdom primary network alliance solutions consulting associates holdings international systems technologies pharma pharmaceuticals'.split(' '));
const STOP = new Set('and the of for with at in on to by a an ltd limited llp plc cic'.split(' '));
const tokens = (s: string) => new Set(plainName(s).split(' ').filter((w) => w.length >= 3 && !STOP.has(w)));

const out: { body: string; declared: string; paid: string }[] = [];
let looked = 0;
for (const body of spend) {
  // Payment lines that are descriptions with codes, not names of firms.
  const paid = Object.keys(body.suppliers).filter((s) => !/\d{4,}|schedule id|^(cpqwo|wysc|fn )/i.test(s));
  const own = tokens(body.name);
  const byToken = new Map<string, string[]>();
  for (const s of paid) for (const t of tokens(s)) byToken.set(t, [...(byToken.get(t) ?? []), s]);
  const file = join(registerFolder, `${body.register}.json`);
  const declared = new Set<string>();
  for (const d of JSON.parse(readFileSync(file, 'utf8')).declarations as { fields: Record<string, string> }[]) {
    const key = Object.keys(d.fields).find((k) => NAMING.test(k));
    const firm = key ? d.fields[key].trim() : '';
    if (firm && !NOT_A_NAME.test(firm) && plainName(firm)) declared.add(firm);
  }
  for (const firm of declared) {
    looked++;
    if (paid.some((s) => sameName(s, firm) || looksLike(s, firm))) continue;
    // The body's own name is not a firm it pays.
    if ([...tokens(firm)].filter((t) => own.has(t)).length >= 2) continue;
    const found = new Set<string>();
    const mine = tokens(firm);
    const candidates = new Set<string>();
    for (const t of mine) for (const s of byToken.get(t) ?? []) candidates.add(s);
    for (const s of candidates) {
      const theirs = tokens(s);
      const shared = [...mine].filter((t) => theirs.has(t));
      const rare = shared.some((t) => (byToken.get(t) ?? []).length <= 2 && !COMMON.has(t));
      if (shared.length >= 2 || (rare && shared.length / Math.min(mine.size, theirs.size) >= 0.5)) found.add(s);
    }
    for (const s of found) out.push({ body: body.register, declared: firm, paid: s });
  }
}
console.log(JSON.stringify({ distinctDeclaredFirmsLookedAt: looked, pairsProposedForReading: out.length, distinctDeclaredFirmsInThem: new Set(out.map((o) => o.body + o.declared)).size }));
writeFileSync(join(registerFolder, 'missed-pairs.json'), JSON.stringify(out, null, 1));
