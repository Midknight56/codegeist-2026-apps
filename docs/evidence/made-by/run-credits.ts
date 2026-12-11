/**
 * Runs Made By's roll on the real history of an open game and compares it with that game's published credits.
 *
 * Project: Battle for Wesnoth (github.com/wesnoth/wesnoth), commit af72251ec08c2a1b8a99b0048e34bef12d0b9bfd, GPL-2.0+.
 *   work     every commit is a day of work by its author (git author date, UTC day). Authors are told apart by e-mail.
 *   credits  `data/core/about.cfg` of the same commit: the credits the game shows. The names in it are matched to authors.
 * The roll is Made By's own `computeRoll` with its default rules: a person with 1 or more days is owed a place on the
 * credits; the main part of the list is for 30 or more days.
 * No person is named in any output of this script that is saved. A name appears only in the hand check on screen.
 *
 * Needs a bare partial clone and the credits file (no file contents of the game are kept):
 *   git clone --bare --filter=blob:none --no-tags https://github.com/wesnoth/wesnoth.git repo.git
 *   git -C repo.git show af72251ec08c2a1b8a99b0048e34bef12d0b9bfd:data/core/about.cfg > about.cfg
 *   git -C repo.git log --format=%ae%x09%an%x09%ad --date=format:%Y-%m-%d af72251ec08c2a1b8a99b0048e34bef12d0b9bfd > log.tsv
 * Run from the repo root:
 *   npx esbuild docs/evidence/made-by/run-credits.ts --bundle --platform=node --format=esm --target=node20 --outfile=docs/evidence/made-by/.run-credits.mjs
 *   node docs/evidence/made-by/.run-credits.mjs <log.tsv> <about.cfg> [--json out.json] [--record record.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { computeRoll, emptyRecord, mergeWork } from '../../../packages/engines/made-by/src';

const [logPath, aboutPath] = process.argv.slice(2);
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const sortedTokens = (s: string) => norm(s).split(' ').filter(Boolean).sort().join(' ');

// ---- the work: one day per author per commit day ----
const byEmail = new Map<string, { names: Map<string, number>; days: Set<string> }>();
for (const line of readFileSync(logPath, 'utf8').split('\n')) {
  const [email, name, day] = line.split('\t');
  if (!email || !name || !day) continue;
  const key = email.trim().toLowerCase();
  const e = byEmail.get(key) ?? { names: new Map(), days: new Set() };
  e.names.set(name.trim(), (e.names.get(name.trim()) ?? 0) + 1);
  e.days.add(day.trim());
  byEmail.set(key, e);
}
const authors = [...byEmail].map(([email, e]) => ({ email, name: [...e.names].sort((a, b) => b[1] - a[1])[0][0], days: [...e.days].sort() }));
// the same person under two e-mail addresses is kept as two: a limit of this reading, said in REAL-DATA.md
const isBot = (a: { name: string; email: string }) => /\bbot\b|weblate|transifex|github-actions|\[bot\]|noreply@github\.com$/i.test(`${a.name} ${a.email}`);

// ---- the credits the game shows ----
const cfg = readFileSync(aboutPath, 'utf8');
const entries = [...cfg.matchAll(/\[entry\]([\s\S]*?)\[\/entry\]/g)].map((m) => m[1]);
const credited = new Set<string>();
const creditedTokens = new Set<string>();
for (const body of entries) {
  const name = /^\s*name\s*=\s*"([^"]*)"/m.exec(body)?.[1] ?? '';
  const wiki = /^\s*wikiuser\s*=\s*"([^"]*)"/m.exec(body)?.[1] ?? '';
  const real = name.replace(/\([^)]*\)/g, ' ');
  const nicks = [...name.matchAll(/\(([^)]*)\)/g)].flatMap((m) => m[1].split(/[\/,]/));
  for (const s of [real, wiki, ...nicks]) if (norm(s)) { credited.add(norm(s)); credited.add(sortedTokens(s)); }
  for (const t of norm(real).split(' ')) if (t.length > 3) creditedTokens.add(t);
}
const isCredited = (a: { name: string; email: string }) => {
  const local = norm(a.email.split('@')[0].replace(/^\d+\+/, ''));
  return credited.has(norm(a.name)) || credited.has(sortedTokens(a.name)) || (local.length > 2 && credited.has(local));
};

// ---- Made By's roll ----
let record = emptyRecord('Battle for Wesnoth');
const humans = authors.filter((a) => !isBot(a));
record = mergeWork(record, humans.map((a) => ({ accountId: a.email, name: a.name, dates: a.days }))).record;
const idOf = new Map(record.people.map((p) => [p.accountId, p.id]));
const creditedIds = new Set(humans.filter(isCredited).map((a) => idOf.get(a.email)!));
record = { ...record, people: record.people.map((p) => ({ ...p, listed: creditedIds.has(p.id) })) };
const span = { from: '2000-01-01', to: '2026-12-31' };
const roll = computeRoll(record, span);

const days = (id: string) => humans.find((a) => idOf.get(a.email) === id)!.days.length;
const missing = roll.missing.map((m) => ({ ...m, days: days(m.id) }));
const count = (min: number) => ({ people: humans.filter((a) => a.days.length >= min).length, credited: humans.filter((a) => a.days.length >= min && isCredited(a)).length, missing: missing.filter((m) => m.days >= min).length });
const result = {
  commit: 'af72251ec08c2a1b8a99b0048e34bef12d0b9bfd',
  authorsByEmail: authors.length, botsLeftOut: authors.length - humans.length, creditsEntries: entries.length,
  atLeast1Day: count(1), atLeast30Days: count(30), atLeast100Days: count(100),
  // a missing author whose family or given name (4 letters or more) is in the credits under another spelling or e-mail
  missingWithAKnownNameWord: missing.filter((m) => norm(record.people.find((p) => p.id === m.id)!.name).split(' ').some((t) => t.length > 3 && creditedTokens.has(t))).length,
  daysOfMissingTop10: missing.sort((a, b) => b.days - a.days).slice(0, 10).map((m) => m.days),
};
console.log(JSON.stringify(result, null, 1));
console.log('--- on screen only: the 10 missing authors with most days, and whether a word of the name is in the credits');
for (const m of missing.slice(0, 10)) {
  const p = record.people.find((x) => x.id === m.id)!;
  console.log(`${m.days} days | ${p.name} | word in credits: ${norm(p.name).split(' ').some((t) => t.length > 3 && creditedTokens.has(t))}`);
}
const i = process.argv.indexOf('--json');
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(result, null, 1) + '\n');

// ---- the same record with every name replaced, to put through the app itself (shoot-wesnoth-roll.mjs) ----
const r = process.argv.indexOf('--record');
if (r > 0) {
  const alias = new Map(record.people.map((p, n) => [p.id, `Author ${n + 1}`]));
  writeFileSync(process.argv[r + 1], JSON.stringify({
    people: record.people.map((p) => ({ ...p, name: alias.get(p.id)!, accountId: `a-${p.id}` })),
    work: record.work,
  }));
}

// ---- hand check (on screen only): for each missing author with 30 or more days, the credit lines that share a word ----
if (process.argv.includes('--check')) {
  const lines = entries.map((b) => /^\s*name\s*=\s*"([^"]*)"/m.exec(b)?.[1] ?? '').filter(Boolean);
  for (const m of missing.filter((x) => x.days >= 30)) {
    const p = record.people.find((x) => x.id === m.id)!;
    const a = humans.find((h) => h.email === p.accountId)!;
    const words = [...norm(p.name).split(' '), norm(a.email.split('@')[0].replace(/^\d+\+/, ''))].filter((t) => t.length > 3);
    const hits = lines.filter((l) => words.some((w) => norm(l).includes(w))).slice(0, 3);
    console.log(`${m.days} days | ${p.name} <${a.email.replace(/^[^@]*/, '')}> | ${hits.length ? hits.join(' ; ') : 'NO CREDIT LINE SHARES A WORD'}`);
  }
}
