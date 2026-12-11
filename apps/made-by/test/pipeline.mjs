// A real build step against the app's own server code: the file list of build 0.41 is sent with curl, as a build step
// sends it, and what comes back is kept. STOP answers 409, so the step must fail.
// The address is served on this computer by the app's web trigger, with the replies written in the manifest.
// The send is the curl line of the command on the Settings screen; here the list is written by this script.
// Needs curl. Run: node apps/made-by/test/pipeline.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(app, '..', '..');
const docs = join(root, 'docs', 'submission', 'made-by');

// the replies exactly as the manifest writes them
const manifest = readFileSync(join(app, 'manifest.yml'), 'utf8').replace(/\r\n/g, '\n');
const replies = Object.fromEntries([...manifest.matchAll(/- key: (\w+)\n\s+statusCode: (\d+)\n\s+contentType: \S+\n\s+body: (.+)\n/g)].map((m) => [m[1], { status: Number(m[2]), body: m[3] }]));
assert.equal(replies.stop.status, 409);

const h = await harness(app, { viewport: { width: 1152, height: 648 }, scale: 5 / 3 });
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', async () => {
    const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, [].concat(v)]));
    const r = replies[(await h.action('buildIntake', { method: req.method, headers, body })).outputKey];
    res.writeHead(r.status, { 'content-type': 'text/plain' });
    res.end(r.body + '\n');
  });
});
const work = mkdtempSync(join(tmpdir(), 'build-step-'));

try {
  await h.press('Load Lanternfall');
  const state = await h.invoke('getState');
  const on = await h.invoke('intake', { gameId: state.gameId, op: 'new' });
  assert.ok(on.intakeKey, 'a key was made');

  // the example game's build 0.41 and the command, both from the engine the app runs
  const out = join(work, 'engine.mjs');
  await build({ entryPoints: [join(root, 'packages', 'engines', 'made-by', 'src', 'index.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  const engine = await import(pathToFileURL(out).href);
  const files = engine.buildSample().builds[0].files;
  const command = engine.buildStepCommand('Lanternfall', '0.41').split('\n');
  writeFileSync(join(work, 'build.json'), JSON.stringify({ game: 'Lanternfall', build: '0.41', files: files.join('\n') }));
  const send = command.slice(command.findIndex((l) => l.includes('curl'))).map((l) => l.trim().replace('--data-binary @-', '--data-binary @build.json'));

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const step = await new Promise((done) => {
    const args = ['--fail-with-body', '-sS', '-X', 'POST', `http://127.0.0.1:${server.address().port}`, '-H', `Authorization: Bearer ${on.intakeKey}`, '--data-binary', '@build.json'];
    const p = spawn('curl', args, { cwd: work });
    let text = '';
    p.stdout.on('data', (d) => { text += d; });
    p.stderr.on('data', (d) => { text += d; });
    p.on('close', (code) => done({ code, text: text.replace(/\r/g, '').trimEnd() }));
  });
  assert.notEqual(step.code, 0, `the step must fail on STOP: ${step.text}`);
  assert.match(step.text, /409/);
  assert.match(step.text, /STOP\. Open the gate in Made By for the reasons\./);
  // what is shown is what ran: the same options as the command on the screen
  for (const part of ['curl --fail-with-body -sS -X POST', '--data-binary @build.json']) assert.ok(send.join(' ').includes(part), part);

  const shown = [
    `# build.json: the game, build 0.41 and its ${files.length} file names`,
    ...send.map((l, i) => (i === 0 ? '$ ' : '    ') + l),
    ...step.text.split('\n'),
    `step failed: exit code ${step.code}`,
  ];
  writeFileSync(join(docs, 'BUILD-STEP.txt'), `A build step run against Made By's own web trigger code on the maker's computer, with build 0.41 of the example game.\nThe address was a local one. The key is not written here. Made by apps/made-by/test/pipeline.mjs.\n\n${shown.join('\n')}\n`);

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const rows = shown.map((l) => `<div class="${/STOP|409|failed/.test(l) ? 'bad' : ''}">${esc(l)}</div>`).join('');
  await h.page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:1152px;height:648px;background:#0d0d11;color:#e9e4d6;overflow:hidden}
    header{height:48px;background:#d6a847;color:#1a1405;font:600 23px/48px 'Segoe UI',sans-serif;text-align:center}
    main{margin:60px 40px;border:1px solid #3a3a44;border-radius:8px;background:#15151b;padding:30px 34px;font:20px/2 Consolas,monospace}
    main div{white-space:pre-wrap}
    .bad{color:#ff8a7a;font-weight:700}
    </style><header>A build step asks the gate. STOP answers 409, so the step fails.</header><main>${rows}</main>`);
  await h.page.screenshot({ path: join(root, 'docs', 'reviews', 'live', 'composed', 'build-step-stops.png') });
  console.log(shown.join('\n'));
  console.log('PASS');
} finally {
  server.close();
  await h.close();
  rmSync(work, { recursive: true, force: true });
}
