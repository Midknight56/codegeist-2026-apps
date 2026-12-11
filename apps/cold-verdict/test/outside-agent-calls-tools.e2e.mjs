// An outside agent's calls of the app's tools, written out as a transcript. The calls reach the same functions the
// site's MCP server calls (the manifest's rovo:mcp tools), with the sample lot. It does not go through Atlassian's
// OAuth connection: that needs a signed in site admin. Writes docs/submission/cold-verdict/MCP-TRANSCRIPT.txt.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(app, '..', '..', 'docs', 'submission', 'cold-verdict', 'MCP-TRANSCRIPT.txt');
const manifest = readFileSync(join(app, 'manifest.yml'), 'utf8');
const h = await harness(app, { jira: () => ({}) });
const lines = [
  'An outside agent calls the tools of Cold Verdict, as a warehouse agent might before sending a truck.',
  'Lot L-2291 has three shipments and is held at 76 of 72 allowed hours. The calls reach the same functions the site\'s MCP server calls.',
  'This is not the OAuth connection of Atlassian\'s MCP server: that needs a signed in site admin.',
  '',
];
const call = async (tool, fn, args) => {
  const raw = await h.action(fn, args);
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
  lines.push(`-> tools/call ${tool} ${JSON.stringify(args)}`, `<- ${text}`, '');
  return text;
};
let failed = false;
try {
  await h.press('Load lot L-2291');
  await h.settle();
  const tools = [...manifest.split('rovo:mcp:')[1].split('  action:')[0].matchAll(/^\s+- ([a-z-]+)$/gm)].map((m) => m[1]);
  assert.ok(tools.includes('simulate-excursion'), 'the tool is in the manifest');
  lines.push(`tools/list -> ${tools.join(', ')}`, '');
  const lots = await call('list-lots', 'listLotsAction', {});
  assert.match(lots, /L-2291/);
  const judged = await call('judge-record', 'judgeRecordAction', { ticket: 'NWD-103' });
  assert.match(judged, /6a/);
  const ahead = await call('simulate-excursion', 'simulateAction', { lot: 'L-2291', hours: 5, temperature: 10 });
  assert.match(ahead, /Nothing was recorded/);
  const after = await call('list-lots', 'listLotsAction', {});
  assert.equal(after, lots, 'the look ahead recorded nothing');
  lines.push('The second list-lots answer is the same as the first: the look ahead changed nothing.');
  writeFileSync(out, lines.join('\n') + '\n');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
