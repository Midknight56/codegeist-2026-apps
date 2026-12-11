// The whole loop once on a REAL package update, from the saved registry copies, with the app's own code: esbuild 0.25.12 (it runs a
// script at install) is read against 0.25.11, a reviewer's reasons approve it, the line for package.json is written, and the build script
// runs on a lock file that still holds 0.25.11. Nothing is run; the lock file is only read.
// Usage: npx vite-node apps/before-install/tools/closed-loop-real.ts
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { allowScriptsEntries, allowScriptsText, analyse, approve, approvedFile, BUILD_CHECK_SCRIPT, needsReason, readTgz } from '../../../packages/engines/before-install/src';

const dir = new URL('../../../packages/engines/before-install/test/saved/', import.meta.url);
const load = async (version: string) => {
  const record = JSON.parse(fs.readFileSync(new URL(`esbuild-${version}.json`, dir), 'utf8'));
  const a = await readTgz(new Uint8Array(fs.readFileSync(new URL(`esbuild-${version}.tgz`, dir))));
  return { name: 'esbuild', version, record, files: a.files, notes: a.notes, fingerprint: record.dist.integrity as string };
};
const check = analyse((await load('0.25.12')) as any, (await load('0.25.11')) as any);
console.log(check.line);
console.log(`Findings needing a reason: ${needsReason(check).length}`);
const reasons = Object.fromEntries(needsReason(check).map((f) => [f.id, 'The build tool downloads its own binary at install; it was there in the version before']));
const yes = approve(check, reasons, 'Dana Okafor', new Date().toISOString());
if (!yes.ok) throw new Error(yes.refusal);

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'real-loop-'));
const old = await load('0.25.11');
const lock = { lockfileVersion: 3, packages: { '': { name: 'shop' }, 'node_modules/esbuild': { version: '0.25.11', integrity: old.fingerprint, hasInstallScript: true } } };
fs.writeFileSync(path.join(folder, 'before-install.approved.json'), approvedFile([yes.approval]));
fs.writeFileSync(path.join(folder, 'package-lock.json'), JSON.stringify(lock, null, 2));
fs.writeFileSync(path.join(folder, 'check-approved.mjs'), BUILD_CHECK_SCRIPT);
let output = ''; let exit = 0;
try { output = execFileSync(process.execPath, ['check-approved.mjs'], { cwd: folder, encoding: 'utf8' }); } catch (e) { exit = (e as { status: number }).status; output = String((e as { stdout: string }).stdout); }
fs.rmSync(folder, { recursive: true, force: true });
console.log('Line for package.json:');
console.log(allowScriptsText(allowScriptsEntries([yes.approval], [{ name: 'esbuild', version: '0.25.12', hasInstallScript: true }])));
console.log(`Build script on a lock file that still holds esbuild 0.25.11 (exit ${exit}):`);
console.log(output.trim());
