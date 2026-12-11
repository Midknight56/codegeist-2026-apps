// Uploads real photos through the real screens and the real server code, in a headless browser.
//
// What is real: static/ui/src (the Photo component and all screens) and server/index.ts (every resolver).
// What is stood in: the Atlassian frame, app storage (in memory, with the 240 KiB limit of one value) and the two
// Jira calls (who is signed in, is that person an admin). So this does NOT prove the upload inside Jira.
//
// Run: npm run e2e:upload -w @cg/app-loan-home
//   PHOTO=<a jpeg of about 3000 by 2250>  CHROME=<chrome.exe>  SHOTS=<folder for pictures>
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { cpSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const PHOTO = process.env.PHOTO ?? process.env.LOAN_HOME_PHOTO;
if (!PHOTO) throw new Error('Set PHOTO to a large JPEG (about 4000 px wide) to upload');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SHOTS = process.env.SHOTS;
const VALUE_LIMIT = 240 * 1024; // one value in app storage
const PHOTO_MAX_CHARS = 800_000; // the engine's own limit, in up to 4 stored values
assert.ok(existsSync(PHOTO), `No photo at ${PHOTO}. Set PHOTO to a JPEG.`);

const work = mkdtempSync(join(tmpdir(), 'lh-upload-'));
const stub = (name, code) => { const p = join(work, name); writeFileSync(p, code); return p; };

// ---------- the real server code, with storage and Jira stood in
const kvsStub = stub('kvs.js', `
const store = new Map();
const kvs = {
  async get(k) { const v = store.get(k); return v === undefined ? undefined : JSON.parse(v); },
  async set(k, v) {
    const s = JSON.stringify(v);
    if (Buffer.byteLength(s) > ${VALUE_LIMIT}) throw new Error('value too large for ' + k + ': ' + Buffer.byteLength(s));
    store.set(k, s);
  },
  async delete(k) { store.delete(k); },
};
module.exports = { kvs, default: kvs, __store: store };
`);
const apiStub = stub('api.js', `
const answer = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
const jira = async (url) => String(url).includes('mypermissions')
  ? answer({ permissions: { ADMINISTER: { havePermission: true } } })
  : answer({ displayName: 'Dana Lee' });
const none = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' });
const who = { requestJira: jira, requestConfluence: none, requestTeamworkGraph: none };
const api = { asUser: () => who, asApp: () => who };
exports.__esModule = true;
exports.default = api;
exports.route = (s, ...v) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), '');
`);
const entry = stub('entry.ts', `
export { handler } from ${JSON.stringify(join(app, 'server', 'index.ts'))};
export { __store } from '@forge/kvs';
`);
const serverOut = join(work, 'server.cjs');
await build({
  entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', target: 'node24', outfile: serverOut, logLevel: 'error',
  alias: { '@forge/kvs': kvsStub, '@forge/api': apiStub },
  nodePaths: [join(app, '..', '..', 'node_modules')],
});
const server = createRequire(import.meta.url)(serverOut);
const calls = [];
const invoke = async (functionKey, payload) => {
  calls.push(functionKey);
  return server.handler({ call: { functionKey, payload: payload ?? {} }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-dana' } });
};

// ---------- the real screens, with the bridge pointed at that server
const ui = join(work, 'ui');
const bridge = stub('bridge.js', 'export const invoke = (fn, payload) => window.__invoke(fn, payload); export const router = { open: async () => {} }; export const requestJira = async () => ({ ok: false }); export const view = { getContext: async () => ({ extension: {} }) };');
await build({
  entryPoints: [join(app, 'static', 'ui', 'src', 'main.tsx')], bundle: true, format: 'iife', target: 'es2022', jsx: 'automatic',
  outfile: join(ui, 'main.js'), define: { 'process.env.NODE_ENV': '"production"' }, alias: { '@forge/bridge': bridge }, logLevel: 'error',
  nodePaths: [join(app, '..', '..', 'node_modules')],
});
cpSync(join(app, 'static', 'ui', 'index.html'), join(ui, 'index.html'));
// the screens call the server only from inside a frame, as in Jira
writeFileSync(join(ui, 'frame.html'), '<!doctype html><body style="margin:0"><iframe src="index.html" style="border:0;width:100vw;height:100vh"></iframe>');

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--allow-file-access-from-files'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.exposeFunction('__invoke', invoke);
  const open = async () => { await page.goto(pathToFileURL(join(ui, 'frame.html')).href); return page.frameLocator('iframe'); };
  let f = await open();
  const tab = async (name) => { await f.locator('header nav button', { hasText: name }).first().click(); };
  // one photo may be several values: they are added up under the picture's own name
  const stored = () => {
    const by = new Map();
    for (const [k, v] of server.__store.entries()) if (k.startsWith('lh:pic:') && !k.endsWith(':n')) {
      const key = k.split(':').slice(0, 3).join(':');
      by.set(key, (by.get(key) ?? 0) + JSON.parse(v).length);
    }
    return [...by].map(([key, chars]) => ({ key, chars }));
  };
  const shown = async (n) => {
    const img = f.locator('.pic img.photo').nth(n);
    await img.waitFor({ timeout: 15_000 });
    await page.waitForTimeout(200);
    return img.evaluate((i) => ({ width: i.naturalWidth, height: i.naturalHeight, onScreen: Math.round(i.getBoundingClientRect().width) }));
  };

  await f.locator('details.own').evaluate((d) => { d.open = true; });
  await f.getByRole('button', { name: 'Start a loan' }).click();
  await tab('Objects');
  await f.getByPlaceholder('Object number').fill('1994/12');
  await f.getByPlaceholder('What it is').fill('Glass float');
  await f.getByRole('button', { name: 'Add', exact: true }).click();
  await f.locator('.otag').first().click();
  assert.equal(await f.locator('input[type=file]').isDisabled(), true, 'the file field is off until the rights tick');

  // 1. the real 3000 by 2250 photo, at departure
  console.log(`photo 1: ${PHOTO} (${(statSync(PHOTO).size / 1e6).toFixed(1)} MB)`);
  await f.getByLabel('I may use this picture').check();
  await f.locator('input[type=file]').setInputFiles(PHOTO);
  const first = await shown(0);
  assert.equal(stored().length, 1, 'one photo is stored');
  assert.ok(stored()[0].chars <= PHOTO_MAX_CHARS, `stored ${stored()[0].chars} characters, limit ${PHOTO_MAX_CHARS}`);
  assert.ok(first.width > 0 && first.onScreen > 100, 'the photo shows');
  console.log(`  stored ${stored()[0].chars} characters; shows at ${first.width} x ${first.height}`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'upload-departure.png') });

  // 2. a photo of 26 MB or more, made here, at return
  const big = Buffer.from(await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 6000; c.height = 4500;
    const g = c.getContext('2d');
    const tile = g.createImageData(500, 500);
    const bytes = new Uint8Array(tile.data.buffer);
    for (let y = 0; y < c.height; y += 500) for (let x = 0; x < c.width; x += 500) {
      for (let i = 0; i < bytes.length; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
      for (let i = 3; i < bytes.length; i += 4) bytes[i] = 255;
      g.putImageData(tile, x, y);
    }
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.97));
    return await new Promise((r) => { const rd = new FileReader(); rd.onload = () => r(rd.result.split(',')[1]); rd.readAsDataURL(blob); });
  }), 'base64');
  console.log(`photo 2: made here (${(big.length / 1e6).toFixed(1)} MB)`);
  assert.ok(big.length >= 26e6, `the large photo is only ${(big.length / 1e6).toFixed(1)} MB`);
  await tab('Return check');
  await f.locator('.otag').first().click();
  await f.locator('details.more', { hasText: 'add a photograph' }).evaluate((d) => { d.open = true; });
  await f.getByLabel('I may use this picture').check();
  await f.locator('input[type=file]').setInputFiles({ name: 'large.jpg', mimeType: 'image/jpeg', buffer: big });
  await f.locator('.pic img.photo').nth(1).waitFor({ timeout: 60_000 });
  const second = await shown(1);
  assert.equal(stored().length, 2, 'two photos are stored');
  for (const s of stored()) assert.ok(s.chars <= PHOTO_MAX_CHARS, `stored ${s.chars} characters, limit ${PHOTO_MAX_CHARS}`);
  assert.ok(second.width > 0 && second.onScreen > 100, 'the large photo shows');
  console.log(`  stored ${stored().map((s) => s.chars).join(' and ')} characters; shows at ${second.width} x ${second.height}`);

  // 3. open the app afresh: both photos come back from storage through the server
  calls.length = 0;
  f = await open();
  await tab('Return check');
  await f.locator('.otag').first().click();
  for (const n of [0, 1]) assert.ok((await shown(n)).width > 0, `photo ${n + 1} shows after the app is opened again`);
  assert.ok(calls.filter((c) => c === 'getPicture').length >= 2, 'the photos were read from storage');
  console.log('opened again: both photos show, read from storage');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'upload-return.png') });

  assert.deepEqual(errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n')[0]);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
