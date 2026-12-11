import { addDays } from './format';
import { defaultRules } from './credits';
import type { Asset, AssetKind, Build, GameRecord, Group, Licence, Origin, Person, WorkEvent } from './types';

export const SAMPLE_TODAY = '2026-12-10';
export const SAMPLE_SPAN = { from: '2026-01-01', to: '2026-12-31' };
export const SAMPLE_GAME = 'Lanternfall';

const FIRST = ['Ada', 'Ben', 'Cora', 'Dev', 'Elin', 'Finn', 'Gia', 'Hugo', 'Ines', 'Jonas', 'Kai', 'Lena', 'Milo', 'Nora', 'Otis', 'Pia'];
const LAST = ['Arden', 'Bell', 'Cross', 'Dale', 'Ellis', 'Frost', 'Grey', 'Hale', 'Ives', 'Joss', 'Kerr', 'Lowe', 'Marsh', 'North', 'Orr', 'Pike'];

type Slot = [string, string, Group, number?];
function slots(): Slot[] {
  const s: Slot[] = [];
  const add = (d: string, role: string, g: Group, n = 1, lead?: number) => { for (let i = 0; i < n; i++) s.push([d, role, g, lead]); };
  add('Design', 'Lead Designer', 'creative-technical', 1, 0.8);
  add('Design', 'Game Designer', 'creative-technical', 3);
  add('Design', 'Level Designer', 'creative-technical', 2);
  add('Design', 'Narrative Designer', 'creative-technical');
  add('Design', 'Systems Designer', 'creative-technical');
  add('Art', 'Lead Artist', 'creative-technical', 1, 0.7);
  add('Art', 'Environment Artist', 'creative-technical', 4);
  add('Art', 'Character Artist', 'creative-technical', 3);
  add('Art', 'Concept Artist', 'creative-technical', 2);
  add('Art', 'Animator', 'creative-technical', 3);
  add('Art', 'UI Artist', 'creative-technical', 2);
  add('Art', 'Technical Artist', 'creative-technical');
  add('Engineering', 'Lead Engineer', 'creative-technical', 1, 0.9);
  add('Engineering', 'Gameplay Engineer', 'creative-technical', 4);
  add('Engineering', 'Tools Engineer', 'creative-technical', 2);
  add('Engineering', 'Build Engineer', 'creative-technical');
  add('Engineering', 'Graphics Engineer', 'creative-technical', 2);
  add('Engineering', 'Network Engineer', 'creative-technical');
  add('Engineering', 'UI Engineer', 'creative-technical');
  add('Audio', 'Lead Sound Designer', 'creative-technical', 1, 0.3);
  add('Audio', 'Sound Designer', 'creative-technical', 2);
  add('Audio', 'Composer', 'creative-technical');
  add('Audio', 'Audio Implementer', 'creative-technical');
  add('Production', 'Producer', 'creative-technical');
  add('Production', 'Associate Producer', 'creative-technical', 2);
  add('Production', 'Production Coordinator', 'creative-technical');
  add('QA', 'QA Tester', 'other-staff', 6);
  add('Marketing', 'Community Manager', 'other-staff', 2);
  add('Marketing', 'Marketing Manager', 'other-staff', 2);
  add('Finance', 'Accountant', 'other-staff', 2);
  add('Audio', 'Voice Actor', 'outside', 3);
  add('Localization', 'Localization Vendor', 'outside', 2);
  add('Art', 'Cover Illustrator', 'outside');
  add('Audio', 'Music Arranger', 'outside');
  return s;
}

const MISSING = new Set([5, 14, 22, 31, 40, 50, 58]);
const LEFT_MISSING = new Map<number, 'left' | 'let-go'>([[14, 'left'], [31, 'let-go'], [50, 'left']]);
const LEFT_LISTED = new Map<number, 'left' | 'let-go'>([[9, 'left'], [36, 'let-go']]);
const SHORT = new Set([3, 17, 27, 44, 52, 60]);

function makePeople(): { people: Person[]; work: WorkEvent[] } {
  const people: Person[] = [];
  const work: WorkEvent[] = [];
  slots().forEach(([discipline, role, group, lead], i) => {
    const days = SHORT.has(i) ? 8 + (i % 15) : 35 + ((i * 7) % 60);
    const start = addDays('2026-01-05', (i * 3) % 120);
    const id = `P${String(i + 1).padStart(2, '0')}`;
    const p: Person = {
      id,
      name: `${FIRST[i % 16]} ${LAST[(5 * Math.floor(i / 16) + 3 * (i % 16) + 48 * Math.floor(i / 16)) % 16]}`,
      role, discipline, group,
      listed: !MISSING.has(i),
    };
    if (lead !== undefined) p.leadFraction = lead;
    const left = LEFT_MISSING.get(i) ?? LEFT_LISTED.get(i);
    if (left) p.left = left;
    people.push(p);
    work.push({ personId: id, date: start, to: addDays(start, days - 1), source: 'items' });
  });
  return { people, work };
}

const PACK_TILES: Licence = { text: 'Pack licence, commercial use', creditLine: 'Tile art by Harbor Pixel Works', requiresCredit: true };
const PACK_SFX: Licence = { text: 'Sound pack licence, commercial use', creditLine: 'Sound effects by Quiet Room Audio', requiresCredit: true };
const PACK_FONT: Licence = { text: 'Font licence, commercial use' };

interface Spec { file: string; kind: AssetKind; origin: Origin; ships?: 'ships' | 'behind'; placeholder?: boolean; licence?: Licence; only42?: boolean }

function specials(): Spec[] {
  const s: Spec[] = [
    { file: 'ui/menu_bg_temp.png', kind: 'art', origin: 'made-ai', placeholder: true },
    { file: 'env/rock_07_placeholder.png', kind: 'art', origin: 'made-ai', placeholder: true },
    { file: 'ui/menu_bg.png', kind: 'art', origin: 'handmade', only42: true },
    { file: 'env/rock_07.png', kind: 'art', origin: 'handmade', only42: true },
    { file: 'env/mural_far_01.png', kind: 'art', origin: 'made-ai' },
    { file: 'env/mural_far_02.png', kind: 'art', origin: 'made-ai' },
    { file: 'music/menu_loop_alt.ogg', kind: 'sound', origin: 'made-ai' },
    { file: 'chars/crowd_skin_01.png', kind: 'art', origin: 'edited-ai' },
    { file: 'chars/crowd_skin_02.png', kind: 'art', origin: 'edited-ai' },
    { file: 'chars/crowd_skin_03.png', kind: 'art', origin: 'edited-ai' },
  ];
  for (let i = 1; i <= 4; i++) s.push({ file: `concept/harbour_study_0${i}.png`, kind: 'art', origin: 'made-ai', ships: 'behind' });
  return s;
}

const ART_STEMS = ['lantern', 'moth', 'reed', 'fog', 'dock', 'cart', 'well', 'bridge', 'crate', 'fence', 'tree', 'bush', 'stone', 'door', 'lamp', 'roof', 'sign', 'barrel', 'net', 'boat'];
const ART_DIRS = ['env', 'chars', 'ui', 'fx', 'props'];
const SOUND_STEMS = ['step', 'creak', 'wind', 'bell', 'rain', 'wave', 'gull', 'latch', 'hum', 'chime'];
const LANGS = ['fr', 'de', 'es', 'it', 'pt', 'ja', 'ko', 'pl', 'nl', 'sv'];
const COUNTS: Record<AssetKind, number> = { art: 118, sound: 58, narrative: 14, localization: 10, code: 8, other: 6 };

function title(file: string): string {
  const base = file.split('/').pop()!.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function makeAssets(): { assets: Asset[]; only42: string[] } {
  const specs = specials();
  const used = new Set(specs.map((x) => x.file));
  const have: Record<AssetKind, number> = { art: 0, sound: 0, narrative: 0, localization: 0, code: 0, other: 0 };
  for (const x of specs) have[x.kind]++;
  const push = (file: string, kind: AssetKind, origin: Origin, licence?: Licence) => {
    if (used.has(file)) return false;
    used.add(file);
    specs.push({ file, kind, origin, licence });
    have[kind]++;
    return true;
  };
  for (let i = 1; have.art < COUNTS.art; i++) {
    const stem = ART_STEMS[i % ART_STEMS.length];
    const dir = ART_DIRS[i % ART_DIRS.length];
    const n = Math.floor(i / ART_STEMS.length) + 1;
    const bought = i % 5 === 0;
    push(`${dir}/${stem}_${String(n).padStart(2, '0')}.png`, 'art', bought ? 'bought' : 'handmade', bought ? PACK_TILES : undefined);
  }
  for (let i = 1; have.sound < COUNTS.sound; i++) {
    const stem = SOUND_STEMS[i % SOUND_STEMS.length];
    const n = Math.floor(i / SOUND_STEMS.length) + 1;
    const bought = i % 2 === 0;
    push(`sfx/${stem}_${String(n).padStart(2, '0')}.wav`, 'sound', bought ? 'bought' : 'handmade', bought ? PACK_SFX : undefined);
  }
  for (let i = 1; have.narrative < COUNTS.narrative; i++) push(`text/chapter_${String(i).padStart(2, '0')}.json`, 'narrative', 'handmade');
  for (let i = 0; have.localization < COUNTS.localization; i++) push(`loc/${LANGS[i]}.json`, 'localization', 'handmade');
  for (let i = 1; have.code < COUNTS.code; i++) push(`scripts/module_${String(i).padStart(2, '0')}.lua`, 'code', 'handmade');
  for (let i = 1; have.other < COUNTS.other; i++) push(`levels/seed_${String(i).padStart(2, '0')}.dat`, 'other', 'algorithm');
  // one font with a licence that asks for no credit line
  const font = specs.find((x) => x.file === 'ui/lamp_09.png' || x.kind === 'art' && x.origin === 'handmade' && !x.placeholder && !x.only42 && x.file.startsWith('ui/'));
  if (font) { font.origin = 'bought'; font.licence = PACK_FONT; }

  const assets = specs.map((x, i): Asset => {
    const a: Asset = { id: `A${String(i + 1).padStart(3, '0')}`, name: title(x.file), file: x.file, kind: x.kind, origin: x.origin, ships: x.ships ?? 'ships' };
    if (x.placeholder) a.placeholder = true;
    if (x.licence) a.licence = x.licence;
    return a;
  });
  return { assets, only42: specs.filter((x) => x.only42).map((x) => x.file) };
}

export interface Sample { record: GameRecord; builds: Build[] }

/** Lanternfall: a made up game by a made up studio. 214 assets, builds 0.41 and 0.42, a cast of 64 people. */
export function buildSample(): Sample {
  const { people, work } = makePeople();
  const { assets, only42 } = makeAssets();
  const shipping = assets.filter((a) => a.ships === 'ships');
  const placeholders = new Set(assets.filter((a) => a.placeholder).map((a) => a.file!));
  const b41: Build = { name: '0.41', files: shipping.filter((a) => !only42.includes(a.file!)).map((a) => a.file!) };
  const b42: Build = { name: '0.42', files: shipping.filter((a) => !placeholders.has(a.file!)).map((a) => a.file!) };
  const roleList = [...new Set(slots().map((x) => x[1]))];
  const record: GameRecord = {
    game: SAMPLE_GAME,
    assets,
    people,
    work,
    builds: [b41],
    rules: defaultRules(),
    disciplineOrder: ['Design', 'Art', 'Engineering', 'Audio', 'Production'],
    roleList,
    reviewStartedOn: '2026-11-01',
    launchDate: '2027-02-12',
    auditedOn: '2026-11-16',
    span: SAMPLE_SPAN,
  };
  return { record, builds: [b41, b42] };
}
