/**
 * The structural guard of a reworded message. The first guard (message.ts) is a list of phrases that say "all is fine", and a list can miss
 * a phrase. This one holds the other way round: a sentence is taken only if it maps to something the code found, and a word only if it is
 * on a closed list or the code used it itself. A sentence that says anything else is refused, whatever its phrasing.
 *
 *  - In English, every word must be a function word, a courtesy word, a word for sending a file again, a word for a reason a check can
 *    give, a word of the message the code built, or part of a file name. There is no word of praise or of a result on the list.
 *  - In another language the words cannot be listed here, so each sentence must name a failing file, or be a short courtesy of 6 words or fewer.
 *
 * The limit: a message in a language other than the five, or a long sentence that names a failing file, is held only by the first guard.
 */
const FUNCTION = `a an the and or but so if then than that this these those it its they them their we us our you your i me my who which what when where why how
not no yes all any each every some other another more one two three four five six seven eight nine ten first second third both also only just still again once soon now
there here is are was were be been being am do does did have has had will would shall should can could may might must need needs needed want wants like of to in on at by for
from with without about as into onto up out over under before after during while until since through between per via because please kindly`.split(/\s+/);

const COURTESY = `hello hi dear customer thanks thank regards best kind sincerely wishes team sorry apologies appreciate help sign yours`.split(/\s+/);
/** Two-word courtesies whose words alone say nothing a check found ("good" and "many" are not courtesy words by themselves). */
const TWO_WORD_COURTESY = /\b(good (?:morning|afternoon|evening)|many thanks|thanks (?:a lot|so much)|thank you (?:very|so) much)\b/gi;

const ASKS_AND_FILES = `too things thing ask asked asking send sent sending resend resent upload uploaded uploading attach attached attaching share provide supply replace replaced reply
check checked checking review look looks read open opened opening unlock unlocked remove removed save saved scan scanned take taken retake photograph photo photos picture
pictures image images copy copies file files document documents pdf page pages password protected locked blank empty blurred blurry unreadable sharp sharper clear clearer
clean legible readable large larger bigger small smaller size resolution version original new fresh kind type format supported unsupported corrupted damaged broken
duplicate duplicates same twice received receive receiving arrive arrives arrived missing request application case reference list required photo id front back
number numbers day days after later tomorrow today`.split(/\s+/);

const GREETING = /^(hello|hi|dear|good (morning|afternoon|evening)|thanks|thank you|kind regards|best regards|regards|best wishes|best|sincerely|yours)\b/i;
const FILE = /[A-Za-z0-9_][\w.-]*\.(?:pdf|jpe?g|png|gif|webp|heic|heif|bmp|tiff?|docx?|xlsx?|pptx?|csv|txt|rtf|odt|zip|rar|7z)\b/gi;

const VOCAB = new Set([...FUNCTION, ...COURTESY, ...ASKS_AND_FILES]);
const wordsOf = (s: string) => (s.toLowerCase().match(/[a-zà-ÿ']+/g) ?? []).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);

/** The sentences of a message: at each stop, question mark, exclamation mark and line end. A colon after "again" keeps its list together. */
export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
}

/** Words for what a check found wrong with a file. A sentence that uses one must name the failing file it is about. */
const FAULT_WORDS = new Set('blank blurred blurry locked password unreadable empty'.split(' '));
/** Words that say a file is fine. In a sentence that names no failing file they say it of some other file, which no check found. */
const GOOD_WORDS = new Set('sharp readable clear'.split(' '));

export interface StructureInput {
  /** The text the code itself built for this request (its words are allowed). */
  template: string;
  /** The names of the files the checks found a fault with. */
  failingNames: string[];
}

/** What the structural guard refuses: a word or a sentence that maps to nothing the code found. Empty when the message is taken. */
export function structureReasons(text: string, input: StructureInput): string[] {
  const own = new Set(wordsOf(input.template.replace(FILE, ' ')));
  const sentences = sentencesOf(text);
  const known = (w: string) => VOCAB.has(w) || own.has(w);
  const body = (s: string) => s.replace(FILE, ' ').replace(/[A-Z][A-Z0-9_]+-\d+/g, ' ').replace(TWO_WORD_COURTESY, 'hello');
  const all = sentences.flatMap((s) => wordsOf(body(s)));
  const english = all.length > 0 && all.filter(known).length / all.length >= 0.5;
  const out: string[] = [];
  let afterNamed = false;

  for (const s of sentences) {
    const names = input.failingNames.filter((n) => s.toLowerCase().includes(n.toLowerCase()));
    const courtesy = GREETING.test(s) || /^[A-Z][\p{L}'-]*(\s+[A-Z][\p{L}'-]*){0,2}$/u.test(s);
    if (!english) {
      if (names.length === 0 && wordsOf(s).length > 6 && !courtesy) out.push(`It has a sentence that does not map to a finding: '${s.slice(0, 60)}'`);
      continue;
    }
    // A name in a greeting or a sign off ("Hello Jo", "Kind regards, Priya") is a name, not a claim. Only a capitalised word right after one is read as a name.
    const ws = wordsOf(body(s));
    const raw = body(s).match(/[A-Za-zà-ÿ']+/g) ?? [];
    const isName = new Set<number>();
    const afterGreeting = /^(hello|hi|dear|good (?:morning|afternoon|evening))\b/i.exec(s);
    const signOff = /^(kind regards|best regards|regards|best wishes|sincerely|yours (?:sincerely|faithfully)|thanks|thank you|best)\b/i.exec(s);
    const start = afterGreeting ? afterGreeting[0].split(/\s+/).length : signOff && ws.length <= 7 ? signOff[0].split(/\s+/).length : -1;
    if (start >= 0) for (let i = start; i < Math.min(raw.length, start + 3) && /^[A-Z]/.test(raw[i]); i++) isName.add(i);
    if (/^[A-Z][\p{L}'-]*(\s+[A-Z][\p{L}'-]*){0,2}$/u.test(s)) raw.forEach((_, i) => isName.add(i));
    // A word for a fault in a sentence that names no failing file is a finding about some other file: nothing the checks found says it.
    // A fault said right after the sentence that names its file belongs to that file ("Please send a.pdf again. It is locked."); said alone, it does not.
    if (names.length === 0 && !courtesy && (ws.some((w) => GOOD_WORDS.has(w)) || (!afterNamed && ws.some((w) => FAULT_WORDS.has(w))))) out.push(`It says something about a file it does not name: '${s.slice(0, 60)}'`);
    afterNamed = names.length > 0 || (afterNamed && names.length === 0 && courtesy);
    const bad = [...new Set(ws.filter((w, i) => !known(w) && !isName.has(i)))];
    if (bad.length > 0) out.push(`It says something no check found (${bad.slice(0, 3).map((w) => `'${w}'`).join(', ')})`);
  }
  return out;
}
