// Reads real build files with the app's own readers and rules, for a table of what they say. Nothing is run.
// Usage: npx vite-node apps/first-pass/tools/read-builds.ts <file.apk|.aab|.ipa> [...]
// With --table <out.md> it also writes what each file's rules said, with the file's fingerprint, so a run can be compared.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GUESSES, readApk, readIpa } from '../../../packages/engines/first-pass/src';
import { emptyState } from '../static/desk/src/model';
import { evaluate } from '../static/desk/src/model';

const argv = process.argv.slice(2);
const tableAt = argv.indexOf('--table');
const tableOut = tableAt >= 0 ? argv.splice(tableAt, 2)[1] : '';
const rows: string[] = [];
for (const file of argv) {
  const bytes = new Uint8Array(fs.readFileSync(file));
  const facts: any = { fileNames: [path.basename(file)] };
  if (file.endsWith('.ipa')) facts.ios = await readIpa(bytes);
  else facts.android = await readApk(bytes);
  console.log('=====', path.basename(file));
  console.log(JSON.stringify(facts, (k, v) => (k === 'libs' ? v.length : Array.isArray(v) && v.length > 12 ? [...v.slice(0, 12), `and ${v.length - 12} more`] : v), 1));
  const base = emptyState();
  const state = { ...base, facts, settings: { ...base.settings, stores: file.endsWith('.ipa') ? ['apple'] : ['google', 'amazon'] } } as any;
  const out = evaluate(state, []);
  const said = out.results.filter((r) => r.status !== 'cannot_tell' || !/Answer needed/.test(r.message));
  for (const r of said) console.log(r.ruleId, r.level, r.status, r.message.slice(0, 200));
  const kind = file.endsWith('.ipa') ? 'iPhone archive' : file.endsWith('.aab') ? 'Android app bundle' : 'Android package';
  const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  for (const r of said) rows.push(`| ${kind} ${sha} | ${r.ruleId}${GUESSES.has(r.ruleId) ? ' (judged from words)' : ''} | ${r.status} | ${r.message.replace(/\|/g, '/').slice(0, 160)} |`);
}
if (tableOut) fs.writeFileSync(tableOut, ['## Three public release files', '', `Read on ${new Date().toISOString().slice(0, 10)} with \`tools/read-builds.ts\`. Each file is named by the start of its SHA-256. Rules that only ask for a person's answer are left out.`, '', '| File | Rule | Result | What it said |', '| --- | --- | --- | --- |', ...rows, '', `Rules that judge from words or program text: ${[...GUESSES].join(', ')}. Every other rule reads an exact value or compares your answers.`, ''].join('\n'));
