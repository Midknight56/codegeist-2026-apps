// Every picture that a write-up of an app names (stills/, gallery/, listing/, marketplace/ files) must exist in the submission folder.
// Reads docs/submission/<app>/*.md and apps/<app>/JUDGES.md. Run from the repo root: node tools/pictures-check-sp.mjs [made-by|cold-verdict|loan-home ...]
// With --fix, a numbered still that moved (the numbers follow the order of the row) is found again by its name and the text is rewritten.
// Exit code 1 and the list of missing pictures when any is missing.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const fix = process.argv.includes('--fix');
const args = process.argv.slice(2).filter((a) => a !== '--fix');
const apps = args.length ? args : ['made-by', 'cold-verdict', 'loan-home'];
let missing = 0;
for (const app of apps) {
  const dir = join(root, 'docs', 'submission', app);
  const files = [...readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => join(dir, f)), join(root, 'apps', app, 'JUDGES.md')].filter(existsSync);
  for (const f of files) {
    let text = readFileSync(f, 'utf8');
    if (fix) {
      const fixed = text.replace(/stills\/\d+-([A-Za-z0-9._-]+\.(?:png|jpg|jpeg|gif))/g, (all, rest) => {
        if (existsSync(join(dir, all))) return all;
        const now = existsSync(join(dir, 'stills')) ? readdirSync(join(dir, 'stills')).find((x) => /^\d+-/.test(x) && x.slice(x.indexOf('-') + 1) === rest) : undefined;
        return now ? `stills/${now}` : all;
      });
      if (fixed !== text) { writeFileSync(f, fixed); text = fixed; }
    }
    for (const m of text.matchAll(/(?:stills|gallery|listing|marketplace)\/[A-Za-z0-9._-]+\.(?:png|jpg|jpeg|gif)/g)) {
      if (!existsSync(join(dir, m[0]))) { missing++; console.log(`${app}: ${f.slice(root.length + 1)} names ${m[0]}, which is not there`); }
    }
  }
}
console.log(missing ? `${missing} missing picture${missing === 1 ? '' : 's'}` : 'every named picture exists');
process.exit(missing ? 1 : 0);
