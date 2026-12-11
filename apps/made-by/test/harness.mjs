// Runs an app's real screens and real server code in a headless browser, for the judge walks.
// Stood in: the Atlassian frame, app storage (in memory, 240 KiB per value) and the site's answers (`jira`).
// So a walk shows what the app's own code does. It does not prove anything inside Jira.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { cpSync, mkdtempSync, rmSync, writeFileSync , existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** @param app folder of the app. @param jira (url) => body for the site's REST answers. */
export async function harness(app, { jira = () => ({}), name = 'Dana Lee', viewport = { width: 1280, height: 900 }, scale = 1, listing = false, admin = true, context = {}, graph, wiki } = {}) {
  const work = mkdtempSync(join(tmpdir(), 'cg-walk-'));
  const stub = (file, code) => { const p = join(work, file); writeFileSync(p, code); return p; };
  const nodePaths = [join(app, '..', '..', 'node_modules')];
  const kvsStub = stub('kvs.js', `
const store = new Map();
const kvs = {
  async get(k) { const v = store.get(k); return v === undefined ? undefined : JSON.parse(v); },
  async set(k, v) { const s = JSON.stringify(v); if (Buffer.byteLength(s) > 240 * 1024) throw new Error('value too large: ' + k); store.set(k, s); },
  async delete(k) { store.delete(k); },
};
module.exports = { kvs, default: kvs };
`);
  const apiStub = stub('api.js', `
const answer = (body, ok = true) => ({ ok, status: ok ? 200 : 404, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), arrayBuffer: async () => { const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
const requestJira = async (url) => {
  const u = String(url);
  if (u.includes('mypermissions')) return answer({ permissions: { ADMINISTER: { havePermission: ${admin} } } });
  if (u.endsWith('/myself')) return answer({ displayName: ${JSON.stringify(name)} });
  const body = await globalThis.__site(u);
  return answer(body ?? {}, body !== undefined);
};
const none = async () => answer({}, false);
// a walk may stand in for the pages and the work graph; without that both answer "not there"
const requestConfluence = async (url) => { const body = globalThis.__wiki?.(String(url)); return body === undefined ? answer({}, false) : answer(body); };
const requestTeamworkGraph = async (query) => { const body = globalThis.__graph?.(String(query)); return body === undefined ? answer({}, false) : answer(body); };
const who = { requestJira, requestConfluence, requestTeamworkGraph };
exports.__esModule = true;
exports.default = { asUser: () => who, asApp: () => who };
exports.route = (s, ...v) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), '');
exports.webTrigger = { getUrl: async () => 'https://build-address.example.invalid/x1/abc', deleteUrl: async () => {} };
exports.privacy = { reportPersonalData: async (accounts) => accounts.filter((x) => (globalThis.__closed ?? []).includes(x.accountId)).map((x) => ({ accountId: x.accountId, status: 'closed' })) };
`);
  globalThis.__site = jira;
  globalThis.__graph = graph;
  globalThis.__wiki = wiki;
  const serverOut = join(work, 'server.cjs');
  await build({ entryPoints: [join(app, 'server', 'index.ts')], bundle: true, platform: 'node', format: 'cjs', target: 'node24', outfile: serverOut, logLevel: 'error', alias: { '@forge/kvs': kvsStub, '@forge/api': apiStub }, nodePaths });
  const server = createRequire(import.meta.url)(serverOut);
  const calls = [];
  const invoke = (functionKey, payload) => {
    calls.push(functionKey);
    return server.handler({ call: { functionKey, payload: payload ?? {} }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-dana' } });
  };

  const ui = join(work, 'ui');
  const bridge = stub('bridge.js', `export const invoke = (fn, payload) => window.__invoke(fn, payload); export const router = { open: async (u) => { window.__opened = u; } }; export const view = { getContext: async () => (${JSON.stringify(context)}) }; export const requestJira = async (u, init) => { window.__attached = { u, text: await init?.body?.get?.("file")?.text() }; return { ok: true, json: async () => [{ id: String(10000 + (window.__uploads = (window.__uploads ?? 0) + 1)) }] }; };`);
  await build({ entryPoints: [join(app, 'static', 'ui', 'src', 'main.tsx')], bundle: true, format: 'iife', target: 'es2022', jsx: 'automatic', outfile: join(ui, 'main.js'), define: { 'process.env.NODE_ENV': '"production"', ...(listing ? { __LISTING__: 'true' } : {}) }, alias: { '@forge/bridge': bridge }, logLevel: 'error', nodePaths });
  if (existsSync(join(app, 'static', 'ui', 'src', 'pdf-entry.ts'))) await build({ entryPoints: [join(app, 'static', 'ui', 'src', 'pdf-entry.ts')], bundle: true, format: 'iife', target: 'es2022', outfile: join(ui, 'pdf-reader.js'), logLevel: 'error', nodePaths });
  cpSync(join(app, 'static', 'ui', 'index.html'), join(ui, 'index.html'));
  writeFileSync(join(ui, 'frame.html'), '<!doctype html><body style="margin:0"><iframe src="index.html" style="border:0;width:100vw;height:100vh"></iframe>');

  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.exposeFunction('__invoke', invoke);
  await page.goto(pathToFileURL(join(ui, 'frame.html')).href);
  const f = page.frameLocator('iframe');
  const settle = () => page.waitForTimeout(400);
  return {
    page, f, errors, calls, settle, invoke,
    /** one action of the chat agent, as the signed in person */
    action: (name, payload) => server[name](payload, { principal: { accountId: 'acc-dana' } }),
    /** the weekly step, with these accounts closed */
    weekly: async (closed) => { globalThis.__closed = closed; await server.eraseClosedAccounts(); },
    press: async (label) => { await f.getByRole('button', { name: label }).first().click(); await settle(); },
    /** the folded settings of a screen, opened */
    unfold: async () => { await f.locator('details.advanced, details.connect, details.send, details.lookup, details.finder').evaluateAll((ds) => ds.forEach((d) => { d.open = true; })); await settle(); },
    tab: async (label) => { await f.locator('header nav button', { hasText: label }).first().click(); await settle(); },
    /** the visible text, or of one part of the screen */
    text: async (selector = 'body') => (await f.locator(selector).allInnerTexts()).join(' | ').replace(/\s*\n\s*/g, ' / '),
    close: async () => { await browser.close(); rmSync(work, { recursive: true, force: true }); },
  };
}
