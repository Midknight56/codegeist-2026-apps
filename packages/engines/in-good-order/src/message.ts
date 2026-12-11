import type { FileReport } from './types';
import { categoryOf, type RequestReport } from './run';
import { numbersIn, unknownNumbers } from './kit-local';
import { structureReasons } from './structure';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

interface Line {
  /** The name the customer must recognise: a file name or a slot name. */
  name: string;
  text: string;
  categories: string[];
  /** The pages (from 1) the tests found a fault on. A reword must give each of them. */
  pages: number[];
}

function lines(r: RequestReport): Line[] {
  const out: Line[] = [];
  for (const s of r.slots) {
    if (s.status === 'empty' && s.required) {
      out.push({ name: s.slotName, text: `${s.slotName}: we have not received it yet.`, categories: ['missing'], pages: [] });
    } else if (s.status === 'fail' && s.file) {
      out.push({
        name: s.file,
        text: `${s.file}: ${s.reasons.map(lowerFirst).join('; ')}.`,
        categories: s.failures.map((f) => categoryOf(f)),
        pages: [...new Set(s.failures.flatMap((f) => (f.page ? [f.page] : [])))],
      });
    }
  }
  for (const name of r.unsorted) {
    const f: FileReport | undefined = r.files.find((x) => x.name === name);
    if (f && f.verdict === 'fail') {
      out.push({ name, text: `${name}: ${f.failures.map((x) => lowerFirst(x.reason)).join('; ')}.`, categories: f.failures.map((x) => categoryOf(x)), pages: [...new Set(f.failures.flatMap((x) => (x.page ? [x.page] : [])))] });
    }
  }
  return out;
}

/** The message to the customer, built by code from a template. Null when there is nothing to send again. */
export function buildMessage(r: RequestReport): string | null {
  const ls = lines(r);
  if (ls.length === 0) return null;
  return ['Hello,', '', 'Thank you for your documents. Please send these again:', ...ls.map((l) => l.text), '', 'Thank you.'].join('\n');
}

/** A phrase that stands alone, also when it starts or ends with an accented letter. */
const phrase = (...alternatives: string[]) => new RegExp(`(?<![a-zà-ÿ])(?:${alternatives.join('|')})(?![a-zà-ÿ])`, 'i');

/**
 * Words that name a reason, in English, Spanish, French, German and Portuguese. A reword may use one only when the code found that
 * reason. Each is a phrase that says the reason, never a bare word such as "page" that an honest message needs.
 */
const CATEGORY_WORDS: Record<string, RegExp> = {
  blank: phrase('blank', 'empty', 'vac[ií][ao]s?', 'vides?', 'leer(?:e[nrs]?)?', 'vazi[ao]s?', 'blanc[oa]s?', 'blanch?es?'),
  locked: phrase('lock(?:ed)?', 'password', 'bloquead[oa]', 'contrase[nñ]a', 'verrouill\\w*', 'mot de passe', 'gesperrt', 'passwort', 'senha'),
  blurred: phrase('blur(?:red|ry)?', 'out of focus', 'unreadable', 'borros[oa]s?', 'flou\\w*', 'unscharf\\w*', 'desfocad[oa]s?'),
  copy: phrase('same file', 'duplicate', 'same copy', 'sent twice', 'is a copy', 'are copies', 'copy of another', 'copies of others', 'mismo archivo', 'duplicad[oa]', 'm[eê]me fichier', 'doublon', 'dieselbe datei', 'duplikat', 'mesmo arquivo', 'mesmo ficheiro'),
  small: phrase('too small', 'low resolution', 'resolution', 'tiny', 'demasiado peque[ñn][oa]', 'baja resoluci[oó]n', 'trop petite?', 'basse r[eé]solution', 'zu klein', 'niedrige aufl[oö]sung', 'muito pequen[oa]', 'baixa resolu[cç][aã]o'),
  open: phrase("does ?n[o']t open", "won't open", 'corrupt(?:ed)?', 'damaged', 'broken', 'no se abre', 'da[ñn]ad[oa]', 'corrupt[oa]', "ne s'ouvre pas", 'endommag[eé]e?', 'corrompu', 'besch[aä]digt', 'nicht ge[oö]ffnet', 'n[aã]o abre', 'danificad[oa]', 'corrompid[oa]'),
  pages: phrase('too few pages', 'not enough pages', 'more pages', 'page count', 'faltan p[aá]ginas', 'm[aá]s p[aá]ginas', 'pas assez de pages', 'plus de pages', 'zu wenige seiten', 'mehr seiten', 'poucas p[aá]ginas', 'mais p[aá]ginas'),
  kind: phrase('wrong (?:kind|type|format)', 'unsupported', 'not a pdf', 'not a photo', 'formato (?:incorrecto|equivocado|errado)', 'tipo (?:incorrecto|errado)', 'mauvais (?:format|type)', 'falsches (?:format|dateiformat)', 'formato n[aã]o suportado'),
  missing: phrase('missing', 'not received', 'have not received', 'did not receive', "haven't received", 'still need', 'no (?:lo )?hemos recibido', 'todav[ií]a no', 'pas (?:encore )?re[cç]u', 'manquante?', 'nicht erhalten', 'fehlt noch', 'n[aã]o recebemos', 'ainda n[aã]o'),
};

/** Words that give a reason, in English, Spanish, French, German and Portuguese. A reword must give the reason of every failing file. */
const CUES: Record<string, RegExp> = {
  blank: /\b(blank|empty|vac[ií][ao]s?|vides?|leer(e[nrs]?)?|vazi[ao]s?|blanc[oa]s?|blanch?es?)\b/i,
  locked: /\b(lock(ed)?|password|bloquead[oa]|contrase[nñ]a|verrouill\w*|mot de passe|gesperrt|passwort|senha)\b/i,
  blurred: /\b(blur(red|ry)?|out of focus|unreadable|illegible|borros[oa]s?|flou(e?s)?|floue|unscharf(e[nrs]?)?|desfocad[oa]s?)\b/i,
  small: /\b(too small|resolution|pixels?|peque[ñn][oa]|trop petit\w*|zu klein|muito pequen\w*)\b/i,
  open: /\b(does ?n[o']t open|corrupt(ed)?|damaged|broken|no se abre|ne s'ouvre|nicht ge[oö]ffnet|n[aã]o abre)\b/i,
  pages: /\b(pages?|p[aá]ginas?|seiten?)\b/i,
  copy: /\b(same|duplicate|copy|copies|igual|duplicad[oa]|m[eê]me|doublon|gleiche?|kopie|c[oó]pia)\b/i,
  kind: /\b(wrong (kind|type|format)|unsupported|tipo|format|dateityp|type de fichier)\b/i,
  missing: /\b(not received|missing|have not received|did not receive|no hemos recibido|falta|manque|fehlt|nicht erhalten|ainda n[aã]o)\b/i,
};
CUES.wrongkind = CUES.kind;
CUES.cannot = /./;

/** Wording that says the documents are fine. It is never true while a document fails. English, Spanish, French, German and Portuguese. */
const ALL_FINE = /\b(todo (est[aá] )?bien|todo en orden|aprobad[oa]s?|tout est (bon|en ordre)|approuv\w*|alles (in )?ordnung|genehmigt|tudo (certo|bem)|aprovad[oa]s?|all (good|fine|ok(ay)?|set|clear)|everything( is| looks)? (fine|good|ok(ay)?|done|complete)|no (issues?|problems?)|nothing (is )?wrong|approved|looks good|you are done|all done)\b/i;

/**
 * Reassurance in other words (English only). Measured in test/reassurance-paraphrases.test.ts: added to a complete message, the list above
 * missed 10 of 12 such phrases. This list is still a list: a phrase in none of the lists, or in another language, is not caught here.
 */
const REASSURE = /\b(nothing to worry|no (need|reason) to worry|(are|is|looks?|seems?|was|were) (all )?(in order|fine|good|great|perfect|acceptable|satisfactory|sorted)(?! (to|for|with)\b)|(application|request|file|documents?|paperwork|submission)s?( is| are|'s) (now )?complete|(we )?(have|has|received) everything( we need)?|no (further|more|other) (action|steps?|documents?|files?) (is |are )?(needed|required|necessary)|nothing (else |more )?(is )?(missing|needed|required)|accepted|perfect|relax|satisfactory|happy with|good news|all clear|in good shape)\b/i;

/**
 * What the message says about each file: its own sentences, and those after them that name no file, up to the end of the paragraph.
 * A sentence that names several files and cannot be split belongs to all of them only when they share one reason and no page numbers
 * ("we have not received A, B and C"). Otherwise it belongs to none, so a page or a reason in it counts for no file.
 */
function clausesAbout(text: string, ls: Line[]): Map<string, string> {
  const names = ls.map((l) => l.name);
  const reasonOf = (name: string) => [...new Set(ls.find((l) => l.name === name)!.categories)].sort().join();
  const shared = (group: string[]) => group.every((n) => ls.find((l) => l.name === n)!.pages.length === 0 && reasonOf(n) === reasonOf(group[0]));
  const about = new Map<string, string>(names.map((n) => [n, '']));
  const named = (s: string) => names.filter((n) => s.toLowerCase().includes(n.toLowerCase()));
  for (const paragraph of text.split(/\n\s*\n/)) {
    let current: string | null = null;
    for (const sentence of paragraph.split(/(?<=[.!?;])\s+|\n+/)) {
      // A list of files is cut before each name, after a comma or the word for "and" in the five languages.
      const parts = named(sentence).length > 1 ? sentence.split(/,\s*(?:(?:and|et|und|y|e)\s+)?(?=[\w-]+\.\w{2,5})|\s+(?:and|et|und|y|e)\s+(?=[\w-]+\.\w{2,5})/i) : [sentence];
      for (const part of parts) {
        const inPart = named(part);
        if (inPart.length > 1) {
          if (shared(inPart)) for (const n of inPart) about.set(n, `${about.get(n)} ${part}`);
          current = null;
          continue;
        }
        if (inPart.length === 1) current = inPart[0];
        if (current) about.set(current, `${about.get(current)} ${part}`);
      }
    }
  }
  return about;
}

export type RewordCheck = { ok: true } | { ok: false; reasons: string[] };

/**
 * The agent may reword the message. The action keeps the reword only if it names every failing file, names no file or page or
 * number the code did not find, and names no reason the code did not find. Otherwise the template text is kept.
 */
export function checkReword(text: string, r: RequestReport): RewordCheck {
  const reasons: string[] = [];
  if (ALL_FINE.test(text) || REASSURE.test(text)) reasons.push('It says the documents are fine, but some do not pass');
  const ls = lines(r);
  const template = buildMessage(r) ?? '';
  const lower = text.toLowerCase();
  const failingNames = new Set(ls.map((l) => l.name.toLowerCase()));
  if (ls.length === 0) return { ok: false, reasons: ['Nothing is waiting to be sent again, so there is no message to reword'] };
  // The structure: every sentence maps to a finding, a request or a short courtesy. Anything else is refused whatever its phrasing.
  reasons.push(...structureReasons(text, { template, failingNames: ls.map((l) => l.name) }));

  for (const l of ls) {
    if (!lower.includes(l.name.toLowerCase())) reasons.push(`It leaves out '${l.name}'`);
  }
  const mentioned = text.match(/[A-Za-z0-9_][\w.-]*\.(?:pdf|jpe?g|png|gif|webp|heic|heif|bmp|tiff?|docx?|xlsx?|pptx?|csv|txt|rtf|odt|zip|rar|7z)\b/gi) ?? [];
  for (const m of new Set(mentioned.map((x) => x.toLowerCase()))) {
    if (!failingNames.has(m)) {
      const known = r.files.some((f) => f.name.toLowerCase() === m);
      reasons.push(known ? `It names '${m}', which does not fail` : `It names '${m}', which was not sent`);
    }
  }
  // Each page and each reason must stand with its own file. With one failing file, the whole message is about it.
  const about = clausesAbout(text, ls);
  for (const l of ls) {
    const said = ls.length === 1 ? text : about.get(l.name) ?? '';
    for (const pg of l.pages) {
      if (!new RegExp(`(^|[^0-9])${pg}([^0-9]|$)`).test(said.split(l.name).join(' '))) reasons.push(`It leaves out page ${pg} of '${l.name}'`);
    }
    const cats = l.categories.filter((c) => CUES[c]);
    if (cats.length > 0 && !cats.some((c) => CUES[c].test(said))) reasons.push(`It does not say why '${l.name}' must be sent again`);
  }
  // A clause that gives a file a reason the check did not find for that file is refused.
  for (const l of ls) {
    const clause = about.get(l.name) ?? '';
    const own = l.categories.map((c) => (c === 'wrongkind' ? 'kind' : c));
    const others = Object.keys(CATEGORY_WORDS).filter((c) => !own.includes(c) && CATEGORY_WORDS[c].test(clause));
    if (others.length > 0) reasons.push(`It gives the wrong reason for '${l.name}'`);
  }
  // Counting the documents is fine: how many fail, how many there are, how many pass.
  const counts = [ls.length, r.slots.length, r.slots.filter((s) => s.required).length, r.slots.filter((s) => s.status === 'pass').length];
  // A work item's own key and the numbers of a list are not claims about the files.
  const claims = text.replace(/\b[A-Z][A-Z0-9_]+-\d+\b/g, ' ').replace(/^\s*\d{1,2}[.)]\s+/gm, ' ');
  const bad = unknownNumbers(claims, [...numbersIn(template), ...numbersIn(counts.join(' '))]);
  if (bad.length) reasons.push(`It has a number the check did not find: ${[...new Set(bad)].join(', ')}`);

  const present = new Set(ls.flatMap((l) => l.categories.map((c) => (c === 'wrongkind' ? 'kind' : c))));
  for (const [cat, re] of Object.entries(CATEGORY_WORDS)) {
    if (re.test(text) && !present.has(cat)) reasons.push(`It names a reason the check did not find (${cat})`);
  }
  return reasons.length ? { ok: false, reasons } : { ok: true };
}
