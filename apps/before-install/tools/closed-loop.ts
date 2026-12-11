// One loop from end to end, with the app's own code: approve one starter package, write the files the app gives you, and
// run the app's build script, as a build would, on a lock file that also holds the package that was refused. What the
// script printed is kept for the picture. No package is run: the lock file is only read.
// Usage: npx vite-node apps/before-install/tools/closed-loop.ts <out.json>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { allowScriptsEntries, allowScriptsText, analyse, approve, approvedFile, BUILD_CHECK_SCRIPT, createRegistry, needsReason, refuse } from '../../../packages/engines/before-install/src';
import { gardenFetch, GARDEN, SEEDS } from '../../../packages/engines/before-install/src/fixtures';

const reg = createRegistry({ fetch: gardenFetch() });
const read = async (name: string, version: string) => { const { cur, prev } = await reg.pair(name, version); return analyse(cur, prev); };
const seeds = await read(SEEDS, '1.0.1');
const utils = await read(GARDEN, '2.3.1');
// the same words as the pictures of the app (tools/stills.mjs): one reason for the script, one for the command it runs
const why = (rule: string) => (rule.startsWith('X') ? 'It runs one fixed command, node --version, and takes no input from outside' : 'The script builds the seed list once, from rows inside the package. We read scripts/build.js');
const yes = approve(seeds, Object.fromEntries(needsReason(seeds).map((f) => [f.id, why(f.rule)])), 'Dana Okafor', new Date().toISOString());
if (!yes.ok) throw new Error(yes.refusal);
const no = refuse(utils, 'The install script gathers every environment variable and posts it to an outside host', 'Dana Okafor', new Date().toISOString());
if (!no.ok) throw new Error(no.refusal);

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-'));
const lock = { lockfileVersion: 3, packages: { '': { name: 'shop' }, [`node_modules/${SEEDS}`]: { version: '1.0.1', integrity: seeds.fingerprint, hasInstallScript: true }, [`node_modules/${GARDEN}`]: { version: '2.3.1', integrity: utils.fingerprint, hasInstallScript: true } } };
fs.writeFileSync(path.join(folder, 'before-install.approved.json'), approvedFile([yes.approval, no.approval]));
fs.writeFileSync(path.join(folder, 'package-lock.json'), JSON.stringify(lock, null, 2));
fs.writeFileSync(path.join(folder, 'check-approved.mjs'), BUILD_CHECK_SCRIPT);
let output = '';
let exit = 0;
try { output = execFileSync(process.execPath, ['check-approved.mjs'], { cwd: folder, encoding: 'utf8' }); } catch (e) { exit = (e as { status: number }).status; output = String((e as { stdout: string }).stdout); }
fs.rmSync(folder, { recursive: true, force: true });

const allowScripts = allowScriptsText(allowScriptsEntries([yes.approval], [{ name: SEEDS, version: '1.0.1', hasInstallScript: true }]));
fs.writeFileSync(process.argv[2], JSON.stringify({ findings: seeds.findings.map((f) => ({ rule: f.rule, file: f.file, line: f.line, text: f.text, isNew: f.isNew, atInstall: f.atInstall })), approved: `${SEEDS} 1.0.1`, by: yes.approval.approver, reason: Object.values(yes.approval.reasons)[0], allowScripts, command: 'node check-approved.mjs', output: output.trim(), exit }, null, 1) + '\n');
console.log(output.trim(), '| exit', exit);
