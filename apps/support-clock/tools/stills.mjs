// Takes pictures of the Custom UI built with `vite build --mode mock` (a fake backend), in a headless browser.
// No window opens and nothing plays. Usage: node tools/shot.mjs <out folder>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(process.argv[2], 'static', 'desk', 'build-mock');
const out = path.resolve(process.argv[3] ?? 'shots');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const asked = req.url.split('?')[0];
  const f = path.join(root, asked === '/' ? 'index.html' : asked);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;
const base = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const shell = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = path.join(base, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ executablePath: exe, args: ['--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 1120, height: 630 }, deviceScaleFactor: 1.72 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: path.join(out, n), fullPage: true });
await page.goto(url);
await page.waitForTimeout(700);
let n = 0;
let answers = [];
const files = [];
const still = async (name) => {
  const f = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase().replace(/^-|-$/g, '')}.png`;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, f) });
  files.push(f);
};
// a card or a form in the side drawer, whole: the drawer is let down from its fixed place and taken as one element, so nothing is cut off
const drawerWhole = async (name) => {
  const f = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase().replace(/^-|-$/g, '')}.png`;
  const aside = page.locator('aside.detail').first();
  await aside.evaluate((a) => { a.dataset.was = a.getAttribute('style') ?? ''; a.style.cssText += ';position:relative;top:auto;right:auto;bottom:auto;left:auto;max-height:none;height:auto;overflow:visible;width:780px;transform:none;margin:0'; a.querySelectorAll('*').forEach((e) => { if (getComputedStyle(e).position === 'sticky') e.style.position = 'static'; }); });
  await page.waitForTimeout(250);
  await aside.screenshot({ path: path.join(out, f) });
  await aside.evaluate((a) => { a.setAttribute('style', a.dataset.was); });
  files.push(f);
};
const whole = async (name) => { const file = `${String(++n).padStart(2, '0')}-${name}.png`; await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(out, file), fullPage: true }); files.push(file); };
const tabButton = async (name) => { await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(450); };
// a column shows its first five cards: open the rest before looking for one
const openCard = async (text) => {
  const card = page.locator('.card-mini', { hasText: text }).first();
  if (!(await card.count())) for (const b of await page.getByRole('button', { name: /^Show all/ }).all()) { await b.click(); if (await card.count()) break; }
  await card.click();
};
const intoDrawer = (text) => page.locator('aside.detail').getByText(text).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
await page.evaluate(() => localStorage.setItem('sc.presentation', '1'));
await page.reload(); await page.waitForTimeout(700); await still('first screen');
// the other pictures use the products' own names, so a typed line and what is read from it are the same words
await page.evaluate(() => localStorage.setItem('sc.presentation', '0'));
await page.reload(); await page.waitForTimeout(700);
await page.locator('summary', { hasText: 'Use my own project' }).click(); await page.locator('select').first().selectOption({ index: 1 }); await page.waitForTimeout(200);
await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
// the board is a tall page: a picture of its top, at a size a gallery can show, reads better than all of it small
await tabButton('Board'); await page.setViewportSize({ width: 1120, height: 900 }); await whole('board'); await page.setViewportSize({ width: 1120, height: 630 });
await tabButton('List'); await still('list, what ends first on top');
await tabButton('Board');
await openCard('billing service'); await page.waitForTimeout(600); await drawerWhole('a card past support');
await page.getByRole('button', { name: 'Exception', exact: true }).first().click();
await page.getByLabel('Reason').fill('The vendor ships the fix in March');
await intoDrawer('An exception may run at most'); await page.waitForTimeout(300); await drawerWhole('record an exception');
await page.getByRole('button', { name: 'Save the exception' }).click(); await page.waitForTimeout(500);
await intoDrawer('History'); await page.waitForTimeout(300); await drawerWhole('the entry and its history');
await page.getByRole('button', { name: /^Close/ }).first().click(); await page.waitForTimeout(300);
await tabButton('Board'); await page.setViewportSize({ width: 1120, height: 900 });
{ await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); const f = `${String(++n).padStart(2, '0')}-the-board-with-one-held-by-an-exception.png`; await page.screenshot({ path: path.join(out, f), fullPage: true }); files.push(f); }
await page.setViewportSize({ width: 1120, height: 630 });
await tabButton('Exceptions'); await still('exceptions');
await tabButton('Add');
// several files dropped at once, read in the browser: each runtime with its date, nothing added yet
const nl = String.fromCharCode(10);
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
await page.locator('.drop input[type=file]').setInputFiles([
  file('Dockerfile', ['FROM node:20-alpine', 'FROM postgres:13'].join(nl)),
  file('go.mod', ['module shop', '', 'go 1.22'].join(nl)),
  file('.python-version', '3.9'),
  file('runtime.txt', 'ruby-3.2.2'),
]); await page.waitForTimeout(1500);
await page.waitForTimeout(250); await whole('add-and-check-the-match');
await tabButton('Check a file'); await page.locator('textarea').fill(['FROM node:20-alpine', 'FROM postgres:13'].join(String.fromCharCode(10))); await page.getByRole('button', { name: 'Check it' }).click(); await page.waitForTimeout(900);
// the first picture of the gallery: the check that refuses, and names who signed
// kept for the picture that sets the answers beside their lines
answers = await page.locator('article.finding').evaluateAll((list) => list.map((a) => ({ line: a.querySelector('.muted').textContent.replace(/^.*?: /, ''), text: a.querySelector('.verdict').textContent, held: !!a.querySelector('.held-text') })));
{ const file = 'first-check-a-file.png'; await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(out, file), fullPage: true }); files.unshift(file); }
await tabButton('Settings'); await page.getByLabel(/Presentation view/).check(); await page.waitForTimeout(500); await whole('settings');
await page.getByLabel(/Presentation view/).uncheck(); await page.waitForTimeout(500);
await tabButton('Board');
await openCard('billing service').catch(() => {}); await page.waitForTimeout(500);
await page.getByRole('button', { name: /Show your teams/ }).first().click().catch(() => {}); await page.waitForTimeout(400);
await intoDrawer('From the graph').catch(() => {}); await drawerWhole('from the graph');
await page.setViewportSize({ width: 760, height: 430 }); await page.goto(`${url}?panel=1`); await page.waitForTimeout(900);
{ const file = `${String(++n).padStart(2, '0')}-on-the-upgrade-work-item.png`; await page.screenshot({ path: path.join(out, file) }); files.push(file); }
// the request and the approval: somebody who is no administrator asks, then an administrator decides
await page.setViewportSize({ width: 1120, height: 630 });
const loadAgain = async (query) => {
  await page.goto(url + query); await page.waitForTimeout(700);
  await page.locator('summary', { hasText: 'Use my own project' }).click(); await page.locator('select').first().selectOption({ index: 1 }); await page.waitForTimeout(200);
  await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
  await tabButton('Board');
};
await loadAgain('?member=1');
await openCard('billing service'); await page.waitForTimeout(600);
await page.getByRole('button', { name: 'Ask an administrator for an exception' }).click();
await page.getByLabel('Reason').fill('The vendor ships the fix in March');
await intoDrawer('An exception may run at most'); await page.waitForTimeout(300); await drawerWhole('a member asks for an exception');
await loadAgain('');
await tabButton('Exceptions');
await page.locator('td', { hasText: 'reporting jobs' }).first().click(); await page.waitForTimeout(600);
await intoDrawer('An exception is waiting'); await page.waitForTimeout(300); await drawerWhole('an administrator approves it');
// something typed, not part of the starter data: the date, the public list it came from and the day it was read
await page.setViewportSize({ width: 1120, height: 630 }); await loadAgain(''); await tabButton('Add');
await page.locator('input[placeholder^="A product and its version"]').fill('postgres 16'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
await whole('typed-in-with-its-source');
// a live read: nothing loaded, today's date, one line typed, the public list asked at this moment
await page.setViewportSize({ width: 1120, height: 630 });
await page.goto(`${url}?live=1`); await page.waitForTimeout(900);
await page.locator('summary', { hasText: 'Use my own project' }).click(); await page.getByRole('button', { name: 'Add what we run' }).click(); await page.waitForTimeout(500);
await tabButton('Add');
await page.locator('input[placeholder^="A product and its version"]').fill('postgres 14'); await page.keyboard.press('Enter');
await page.getByText(/at \d\d:\d\d UTC/).first().waitFor({ timeout: 30000 });
await whole('read-live-today');
// the same line, without and with: the right side is what the check on screen answered in the first picture
{
  const draw = await context.newPage();
  await draw.setViewportSize({ width: 1120, height: 630 });
  const cards = answers.map((a) => `<div class="card ${a.held ? 'held' : 'no'}"><code>${a.line}</code><p>${a.text}</p></div>`).join('');
  await draw.setContent(`<style>
    body{margin:0;background:#0b1730;color:#eaf0ff;font:16px/1.5 system-ui,'Segoe UI',sans-serif;padding:34px 40px}
    h1{margin:0 0 18px;font-size:24px;color:#ffb02e;border-bottom:1px solid #2a4478;padding-bottom:10px}
    .two{display:grid;grid-template-columns:1fr 1.25fr;gap:26px} h2{font-size:15px;text-transform:uppercase;letter-spacing:.8px;color:#9fb2d6;margin:0 0 10px}
    .card{background:#12254a;border:1px solid #2a4478;border-left:6px solid #7d8fb3;border-radius:6px;padding:12px 16px;margin-bottom:14px}
    .held{border-left-color:#6aa8ff}.no{border-left-color:#ff5a4d} code{font:15px Consolas,monospace;color:#ffb02e} p{margin:8px 0 0;font-weight:600}
    .held p{color:#6aa8ff}.no p{color:#ff5a4d}.plain p{color:#9fb2d6;font-weight:400}
  </style><h1>The same two lines, without and with Support Clock</h1>
  <div class="two">
    <div><h2>Without</h2>${answers.map((a) => `<div class="card plain"><code>${a.line}</code><p>The line goes into the file. Nothing there says whether your team agreed to this release, or refused it.</p></div>`).join('')}</div>
    <div><h2>With: the answer the assistant is given</h2>${cards}</div>
  </div>`);
  const file = `${String(files.length + 1).padStart(2, '0')}-without-and-with.png`;
  await draw.screenshot({ path: path.join(out, file) });
  files.push(file);
  await draw.close();
}
// what a coding assistant receives from the check before it writes a Dockerfile: the app's own answer, nothing typed by hand
{
  const call = JSON.parse(fs.readFileSync(path.join(out, '..', 'assistant-call.json'), 'utf8'));
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const draw = await context.newPage();
  await draw.setViewportSize({ width: 1120, height: 360 });
  await draw.setContent(`<style>
    body{margin:0;background:#0f1a2e;color:#e8edf7;font:15px/1.5 system-ui,'Segoe UI',sans-serif;padding:26px 34px}
    h1{font:700 20px system-ui;letter-spacing:1px;text-transform:uppercase;color:#e0b04a;margin:0 0 4px} .sub{margin:0 0 14px;color:#a9b6d0}
    .row{display:grid;grid-template-columns:5fr 7fr;gap:18px} .box{background:#16243d;border:1px solid #2c3f63;border-radius:6px;padding:12px 16px}
    .box b{display:block;font-size:13px;text-transform:uppercase;letter-spacing:1px;color:#a9b6d0;margin-bottom:6px} pre{margin:0;font:14px/1.5 Consolas,monospace;white-space:pre-wrap}
    .ans{border-left:4px solid #e0b04a;padding:6px 10px;margin:6px 0;background:#101c33} .ans.no{border-left-color:#ff6b5e} .where{font:13px Consolas,monospace;color:#a9b6d0}
  </style>
  <h1>An assistant asks before it writes a base image</h1>
  <p class="sub">The call and the answer are what the app's own check returned on ${esc(call.asOf)}, from the saved copy of the public list.</p>
  <div class="row">
    <div class="box"><b>The assistant calls ${esc(call.tool)}</b><pre>${esc(call.arguments.text)}</pre></div>
    <div class="box"><b>The answer it passes on</b>${call.answers.map((a, i) => `<div class="ans${/^Do not use/.test(a.answer) ? ' no' : ''}"><div class="where">${esc(a.line)}</div>${esc(a.answer)}</div>`).join('')}</div>
  </div>`);
  const file = '99-an-assistant-asks-before-it-writes.png';
  await draw.screenshot({ path: path.join(out, file) });
  files.push(file);
  await draw.close();
}
// the gallery's order: the file check first, then the rest as they were taken, numbered without gaps
{
  const compare = files.find((f) => f.endsWith('-without-and-with.png'));
  const order = ['first-check-a-file.png', compare, ...files.filter((f) => f !== 'first-check-a-file.png' && f !== compare)];
  const named = order.map((f, i) => `${String(i + 1).padStart(2, '0')}-${f.replace(/^(first|\d\d)-/, '')}`);
  order.forEach((f, i) => fs.renameSync(path.join(out, f), path.join(out, `~${named[i]}`)));
  named.forEach((f) => fs.renameSync(path.join(out, `~${f}`), path.join(out, f)));
  files.splice(0, files.length, ...named);
}
// a contact sheet of every still
const sheet = await context.newPage();
const cells = files.map((f) => `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(out, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
await sheet.setContent(`<style>body{margin:8px;background:#222;color:#eee;font:11px sans-serif;display:grid;grid-template-columns:repeat(3,420px);gap:8px}img{width:420px}figure{margin:0}</style>${cells}`);
await sheet.screenshot({ path: path.join(out, '00-contact-sheet.png'), fullPage: true });
console.log('stills:', files.length, files.join(' '), '| errors:', errors.length ? errors.slice(0, 2) : 'none');
await browser.close();
server.close();
