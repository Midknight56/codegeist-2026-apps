// A picture of the second place the signature reaches: the pull request check, run on a Dockerfile with one signed and one unsigned runtime, reading the live
// public list. The words are what the script printed. Usage: node apps/support-clock/tools/pr-check-still.mjs <out folder>
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from '../../../docs/reports/gallery-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const out = path.resolve(process.argv[2] ?? 'shots');
const run = spawnSync(process.execPath, [path.join(here, 'check-pull-request.mjs'), '--register', 'docs/submission/support-clock/pr-check/register.csv', '--today', '2026-12-15', 'docs/submission/support-clock/pr-check/Dockerfile'], { cwd: repo, encoding: 'utf8' });
const text = `$ node check-pull-request.mjs --register register.csv --today 2026-12-15 Dockerfile\n${run.stdout}${run.stderr}exit code: ${run.status}`.replaceAll('docs/submission/support-clock/pr-check/', '');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const g = await start({ root: path.join(here, '..', 'static', 'desk', 'build-mock'), out, viewport: { width: 760, height: 1000 }, bg: '#0b1730', ink: '#ffb02e', band: '#ffb02e' });
const rows = text.split('\n').map((l) => `<div class="${/^FAIL/.test(l) ? 'bad' : /^pass/.test(l) ? 'ok' : /^(Not passed|exit code: 1)/.test(l) ? 'bad' : ''}">${esc(l)}</div>`).join('');
await g.drawn('21-the-pull-request-check.png', 'The same answer in a pull request check', `<style>body{margin:0;background:#0b1730;padding:20px}#w{width:900px;background:#050c1c;border:1px solid #2a4478;border-radius:6px;padding:18px 22px;font:17px/1.5 Consolas,monospace;color:#eaf0ff;white-space:pre-wrap;word-break:break-word}.ok{color:#6aa8ff}.bad{color:#ff5a4d;font-weight:700}</style><div id="w">${rows}</div>`, '#w');
await g.done();
console.log(text);
