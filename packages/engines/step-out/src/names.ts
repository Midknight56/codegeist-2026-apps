/**
 * Legal endings that are always dropped from the end of a name, however they are written.
 * "Willow Spa", "Valley Ag" and "Northwind SA" keep their last word: spa, ag, nv and sa are ordinary words or short names unless they are
 * written with dots (see DOTTED_ONLY).
 */
const LEGAL = new Set([
  'ltd', 'limited', 'inc', 'incorporated', 'llc', 'llp', 'lp', 'plc', 'gmbh', 'corp', 'corporation', 'company', 'co',
  'pty', 'pte', 'srl', 'sarl', 'bv', 'ulc', 'sdn', 'bhd',
]);
/** Endings that count only when written with dots: "S.A.", "A.G.", "N.V.", "S.p.A.". Written plainly they stay part of the name. */
const DOTTED_ONLY = new Set(['sa', 'ag', 'nv', 'spa', 'kg', 'ab', 'as']);

/**
 * A name made plain: lower case, no accents, no punctuation, no legal ending. "Northwind Ltd." and "NORTHWIND, L.L.C." become "northwind".
 * A name that is only a legal ending or only punctuation comes out empty, and an empty name never matches.
 */
export function plainName(name: string): string {
  const folded = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ');
  const tokens: { text: string; legal: boolean }[] = [];
  for (const chunk of folded.split(/\s+/)) {
    if (!chunk) continue;
    const dotted = chunk.match(/^((?:[a-z]\.){2,}[a-z]?\.?),?$/);
    if (dotted) {
      const letters = dotted[1].replace(/\./g, '');
      tokens.push({ text: letters, legal: LEGAL.has(letters) || DOTTED_ONLY.has(letters) });
      continue;
    }
    for (const part of chunk.replace(/[^a-z0-9]+/g, ' ').trim().split(' ')) {
      if (part) tokens.push({ text: part, legal: LEGAL.has(part) });
    }
  }
  while (tokens.length > 0 && tokens[tokens.length - 1].legal) tokens.pop();
  return tokens.map((t) => t.text).join(' ');
}

/**
 * Whether the name on a request is the firm of a declaration. They match when their plain names are equal, or when the plain name of the
 * request equals one of the other names the keeper accepted for that declaration. Nothing fuzzy decides.
 * The other names are compared with the request only, never with the declared name: an other name that equals the declared name
 * says nothing about a different firm.
 */
export function sameName(counterparty: string, declared: string, otherNames: string[] = []): boolean {
  const pa = plainName(counterparty);
  if (!pa) return false;
  const pd = plainName(declared);
  if (pd && pa === pd) return true;
  return otherNames.some((o) => {
    const po = plainName(o);
    return po !== '' && po === pa;
  });
}

/** How many letters must be added, dropped or swapped to turn one word into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** One name against one name: one is the other with words added ("Northwind Traders", "Northwind"), or one long word is spelled differently. */
function looksLikeOne(a: string, b: string): boolean {
  const pa = plainName(a);
  const pb = plainName(b);
  if (!pa || !pb || pa === pb) return false;
  const [short, long] = [pa.split(' '), pb.split(' ')].sort((x, y) => x.length - y.length);
  if (short.length < long.length) return short.join(' ').length >= 4 && short.every((w, i) => w === long[i]);
  const differ = short.map((w, i) => [w, long[i]]).filter(([x, y]) => x !== y);
  if (differ.length !== 1) return false;
  const [x, y] = differ[0];
  return Math.min(x.length, y.length) >= 5 && distance(x, y) <= (Math.min(x.length, y.length) >= 9 ? 2 : 1);
}

/** Words that say what kind of body it is, not which one. A name made only of them says nothing about the firm. */
const KIND_OF_BODY = new Set(['nhs', 'trust', 'foundation', 'ft', 'the', 'of', 'and', 'for']);
const GENERIC = new Set(['health', 'healthcare', 'care', 'medical', 'services', 'service', 'group', 'hospital', 'hospitals', 'university', 'community', 'centre', 'center', 'practice', 'surgery', 'clinic', 'partnership', 'network', 'primary', 'council', 'limited', 'company', 'national', 'general', 'teaching']);

/** The words of a name, plain, with apostrophes closed up: "Queen's" is "queens". */
/** Short forms people write for one word: "St Thomas" is "Saint Thomas". A whole word only, never part of one. */
const SHORT_FORMS: Record<string, string> = { st: 'saint', mt: 'mount', univ: 'university', hosp: 'hospital', hosps: 'hospitals', dept: 'department', intl: 'international' };
const words = (name: string) => plainName(name.replace(/['’`]/g, '')).split(' ').filter(Boolean).map((w) => SHORT_FORMS[w] ?? w);
const sameWord = (x: string, y: string) => x === y || (Math.min(x.length, y.length) >= 5 && distance(x, y) <= (Math.min(x.length, y.length) >= 9 ? 2 : 1));
/** Whether the name says which firm: one word of five letters or more that is not a kind-of-body word. */
const distinct = (w: string[]) => w.some((x) => x.length >= 5 && !KIND_OF_BODY.has(x) && !GENERIC.has(x));

/** The long name with each run of words that spells one of the short name's initials ("primary care network", "pcn") shortened to them. */
function withInitials(long: string[], short: string[]): string[] {
  let out = long;
  for (const t of short) {
    if (!/^[a-z]{2,5}$/.test(t)) continue;
    for (let i = 0; i + t.length <= out.length; i++) {
      if (out.slice(i, i + t.length).map((w) => w[0]).join('') === t) { out = [...out.slice(0, i), t, ...out.slice(i + t.length)]; break; }
    }
  }
  // "(PCN)" after the long form leaves the initials twice.
  return out.filter((w, i) => i === 0 || w !== out[i - 1]);
}

/** The short name's words all appear in the long name, in the same order, each spelled alike. */
function inOrder(short: string[], long: string[]): boolean {
  let at = 0;
  for (const w of short) {
    const found = long.findIndex((x, i) => i >= at && sameWord(w, x));
    if (found < 0) return false;
    at = found + 1;
  }
  return true;
}

/** The parts of a declared or paid name that may be firms of their own: "Pfizer and Bayer", "Sanofi t/a Aventis", "Acme, Apex". */
function parts(name: string): string[] {
  const pieces = name.split(/\s+(?:trading as|t\/a|with|and|&)\s+|\s*[/,;]\s*/i).map((p) => p.trim()).filter(Boolean);
  return pieces.length > 1 ? [name, ...pieces] : [name];
}

/**
 * Two names that are not the same but may be one firm. It only ever raises a question for the keeper. It never decides a match.
 * They may be: one name with words added or dropped, in the same order ("Leeds Teaching Hospital Trust", "Leeds Teaching Hospitals NHS
 * Trust"), one long word spelled differently, a long form and its initials ("Primary Care Network", "PCN"), or two firms written as one
 * ("Pfizer and Bayer", "Bayer Plc"). Names that share only kind-of-body words ("NHS Foundation Trust") are never alike.
 */
export function looksLike(a: string, b: string): boolean {
  if (sameName(a, b)) return false;
  const [pa, pb] = [parts(a), parts(b)];
  // A piece of one name is the whole of the other, letter for letter: "Bayer" in "Pfizer and Bayer", and "Bayer Plc".
  if (pa.slice(1).some((p) => plainName(p) === plainName(b) && distinct(words(p)))) return true;
  if (pb.slice(1).some((p) => plainName(p) === plainName(a) && distinct(words(p)))) return true;
  if (looksLikeOne(a, b)) return true;
  const [wa, wb] = [words(a), words(b)];
  // The same words once apostrophes are closed up: "Queen's" and "Queens".
  if (wa.join(' ') === wb.join(' ') && distinct(wa)) return true;
  // The same words in another order: "Bradford University", "University of Bradford".
  const bare = (w: string[]) => w.filter((x) => x !== 'of' && x !== 'the').sort().join(' ');
  if (wa.length >= 2 && bare(wa) === bare(wb) && distinct(wa)) return true;
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  if (short.length < 2 || !distinct(short)) return false;
  if (short.join(' ') === long.join(' ')) return false;
  if (inOrder(short, withInitials(long, short))) return true;
  // A trading name that begins with another word ("HCA Christie", "The Christie Clinic (HCA)"): every word of the shorter name is in the
  // longer one, in another order, and the longer one adds at most three words.
  if (long.length - short.length <= 3 && short.every((w) => long.some((x) => sameWord(w, x)))) return true;
  // The words that name the firm, with the kind-of-body words left out ("NHS", "Foundation Trust"), in any order: "Liverpool University
  // Hospital Foundation Trust" and "Liverpool University Hospitals NHS FT".
  const [ds, dl] = [wa.filter((w) => !KIND_OF_BODY.has(w)), wb.filter((w) => !KIND_OF_BODY.has(w))].sort((x, y) => x.length - y.length);
  if (ds.length < 2 || !distinct(ds) || !ds.every((w) => dl.some((x) => sameWord(w, x)))) return false;
  // Every word of the longer one is matched too, so only the spelling, the order or the kind of body differs: "The London Clinic" is
  // not "Schoen Clinic London", and "University of Liverpool" is not "Liverpool University Hospitals".
  return dl.every((x) => ds.some((w) => sameWord(w, x)));
}
