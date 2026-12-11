// Run in a pipeline on the files of a pull request:
//   node check-pull-request.mjs --register register.csv Dockerfile services/api/Dockerfile .nvmrc
// It reads each runtime in the files, asks the public end of life list, and exits with 1 when a line is past its end of support
// and the register holds no current signature for it. Options: --today YYYY-MM-DD (default: today).
import { readFileSync } from 'node:fs';
import { createEolClient, memoryCache } from '../../../packages/engines/support-clock/src';
import { checkPullRequest } from './pr-check-core';

const args = process.argv.slice(2);
const take = (flag: string): string | undefined => { const i = args.indexOf(flag); if (i < 0) return undefined; const [, v] = args.splice(i, 2); return v; };
const register = take('--register');
const today = take('--today') ?? new Date().toISOString().slice(0, 10);
if (!register || !args.length) { console.error('Use: node check-pull-request.mjs --register register.csv <file> [<file> ...]'); process.exit(2); }

const eol = createEolClient({ cache: memoryCache() });
const result = await checkPullRequest({
  files: args.map((p) => ({ name: p, text: readFileSync(p, 'utf8') })),
  registerCsv: readFileSync(register, 'utf8'),
  today,
  product: (slug) => eol.product(slug).then((r) => r.data, () => undefined),
});
for (const l of result.lines) console.log(l);
console.log(`${result.read} runtimes read. ${result.past} past end of support, ${result.signed} signed for, ${result.failures.length} not signed for.`);
// exitCode, not process.exit: an exit while the network is closing crashes node on Windows
if (!result.ok) { console.error('Not passed: a runtime past its end of support has no signature on the register.'); process.exitCode = 1; }
