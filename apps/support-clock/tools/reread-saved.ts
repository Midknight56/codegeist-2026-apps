// Reads again, with the app's own file reader, the Dockerfile lines that the 1,000 repositories run saved in
// docs/submission/support-clock/public-repos.json, and checks that the reader gives the same product and version.
// Usage: npx vite-node apps/support-clock/tools/reread-saved.ts
import { readFileSync } from 'node:fs';
import { readFile } from '../../../packages/engines/support-clock/src';

const saved = JSON.parse(readFileSync(new URL('../../../docs/submission/support-clock/public-repos.json', import.meta.url), 'utf8'));
const rows = (saved.readings as { repo: string; file: string; where: string; product: string; version: string; ended?: string; past: boolean }[]).filter((r) => r.file === 'Dockerfile' && /^Dockerfile line \d+: FROM /.test(r.where) && !r.where.includes('${') && r.version !== undefined && r.version !== '');
let same = 0;
const different: string[] = [];
for (const r of rows) {
  const line = r.where.replace(/^Dockerfile line \d+: /, '');
  const got = readFile('Dockerfile', `${line}\n`);
  const hit = got.find((p) => String(p.version ?? '') === String(r.version));
  if (hit) same++; else different.push(`${r.repo}: ${line}`);
}
console.log(`Saved Dockerfile FROM lines that name a version (variables are left out, they need the lines before them): ${rows.length}. Read again by the reader: ${same} give the same version, ${rows.length - same} differ.`);
if (different.length) console.log(different.slice(0, 5).join('\n'));
console.log('');
console.log(`Five of them, past their end of support on the day of the run (${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}):`);
for (const r of rows.filter((x) => x.past).slice(0, 5)) console.log(`- ${r.repo} ${r.where}: ${r.product} ${r.version}, support ended ${r.ended}`);

// The same, for the other files of the sweep: package.json (engines.node), go.mod, .nvmrc, .python-version and pyproject.toml. The saved line says
// what was read; a small file holding that line is made and read again by the file reader.
console.log('');
const others = (saved.readings as { repo: string; file: string; where: string; product: string; version: string }[]).filter((r) => r.version);
const rebuild: Record<string, (r: { where: string }) => string | null> = {
  // engines.node, and a dependency or a development dependency with its range
  'package.json': (r) => {
    const e = /: engines\.(\w+) "(.*)"$/.exec(r.where);
    if (e) return JSON.stringify({ engines: { [e[1]]: e[2] } });
    const d = /: (dependencies|devDependencies|peerDependencies)\.(\S+) "(.*)"$/.exec(r.where);
    return d ? JSON.stringify({ [d[1]]: { [d[2]]: d[3] } }) : null;
  },
  'go.mod': (r) => { const m = /: go (\S+)$/.exec(r.where); return m ? `module x\n\ngo ${m[1]}\n` : null; },
  '.nvmrc': (r) => { const m = /"(.*)"/.exec(r.where); return m ? `${m[1]}\n` : null; },
  '.python-version': (r) => { const m = /"(.*)"/.exec(r.where); return m ? `${m[1]}\n` : null; },
  'pyproject.toml': (r) => { const m = /: (requires-python = .*)$/.exec(r.where); return m ? `[project]\n${m[1]}\n` : null; },
};
for (const [file, make] of Object.entries(rebuild)) {
  const list = others.filter((r) => r.file === file);
  let ok = 0; let skipped = 0; const bad: string[] = [];
  for (const r of list) {
    const text = make(r);
    if (text === null) { skipped++; continue; }
    const got = readFile(file, text);
    if (got.some((p) => p.product === r.product && String(p.version ?? '') === String(r.version))) ok++; else bad.push(`${r.repo}: ${r.where}`);
  }
  console.log(`${file}: ${list.length} saved lines, ${ok} give the same product and version when read again, ${bad.length} differ, ${skipped} could not be rebuilt from the saved words.${bad.length ? ` First: ${bad[0]}` : ''}`);
}
