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
const files = [];
const still = async (name) => {
  const f = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase().replace(/^-|-$/g, '')}.png`;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, f) });
  files.push(f);
};
// the first screen has no Presentation switch, so it is not a gallery picture
await page.evaluate(() => localStorage.setItem('fc.view', JSON.stringify({ presentation: true })));
await page.reload(); await page.waitForTimeout(700); await still('first screen');
await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
// the cell page is the heart of the app: its picture holds it alone, at its full height, not a corner of a dimmed screen
const cellPage = async (name) => {
  await page.addStyleTag({ content: '.detail{position:absolute!important;top:0!important;left:0!important;right:auto!important;bottom:auto!important;width:720px!important;max-height:none!important;box-shadow:none!important}' });
  const file = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase()}.png`;
  await page.locator('aside.detail').screenshot({ path: path.join(out, file) });
  files.push(file);
};
const tabButton = async (name) => { const b = page.locator('nav button', { hasText: name }).first(); if (!(await b.count())) { await page.locator('nav button', { hasText: 'More' }).click(); await page.waitForTimeout(250); } await b.click(); await page.waitForTimeout(450); };
await tabButton('Two bars'); await still('two bars');
await tabButton('Heat map'); await still('heat map');
await page.setViewportSize({ width: 1600, height: 900 }); await page.locator('td', { hasText: '4.1' }).first().click(); await page.waitForTimeout(400);
// a wrong note, refused by the same check the agent's note goes through
await page.locator('.notecheck input').fill('5.2 has 5 times the login loops'); await page.getByRole('button', { name: 'Check the note' }).click(); await page.waitForTimeout(300);
await cellPage('the hot cell');
await page.getByRole('button', { name: /^Close/ }).first().click(); await page.setViewportSize({ width: 1120, height: 630 });
await tabButton('New since last time'); await still('new since last time');
await page.getByRole('button', { name: 'Mark these as seen' }).click().catch(() => {}); await page.waitForTimeout(400); await still('known results');
await tabButton('Two bars'); await page.locator('select').first().selectOption({ label: 'crash on launch' }); await page.waitForTimeout(400);
console.log('another kind:', await page.locator('.headline').innerText());
await still('a kind no release is over');
const whole = async (name) => { const file = `${String(++n).padStart(2, '0')}-${name}.png`; await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(out, file), fullPage: true }); files.push(file); };
await tabButton('Method'); await whole('method');
await tabButton('Settings'); await whole('settings');
await page.setViewportSize({ width: 700, height: 190 }); await page.goto(`${url}?panel=1`); await page.waitForTimeout(900);
{ const file = `${String(++n).padStart(2, '0')}-on-a-work-item.png`; await page.screenshot({ path: path.join(out, file) }); files.push(file); }
await page.setViewportSize({ width: 600, height: 150 }); await page.goto(`${url}?gadget=1`); await page.waitForTimeout(900);
{ const file = `${String(++n).padStart(2, '0')}-on-a-dashboard.png`; await page.screenshot({ path: path.join(out, file) }); files.push(file); }
// once the tickets are in the project, a teal cell leads on to a work item. The button that writes them is not shown in
// Presentation view, so the view is switched on in Settings afterwards (the mock forgets everything on a reload).
await page.setViewportSize({ width: 1600, height: 900 }); await page.goto(url);
await page.evaluate(() => localStorage.setItem('fc.view', JSON.stringify({ presentation: false }))); await page.reload(); await page.waitForTimeout(700);
await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
await page.getByRole('button', { name: /^Write the 424/ }).click(); await page.waitForTimeout(6000);
await tabButton('Settings'); await page.getByLabel(/Presentation view/).check(); await page.waitForTimeout(500);
await tabButton('Heat map'); await page.locator('td', { hasText: '4.1' }).first().click(); await page.waitForTimeout(700);
await page.getByRole('button', { name: 'Open a work item for the owning team' }).click(); await page.waitForTimeout(900); await cellPage('the hot cell on your own tickets');
// three public trackers, read by the same rule, inside the app
await page.setViewportSize({ width: 1120, height: 630 }); await page.getByRole('button', { name: /^Close/ }).first().click(); await page.waitForTimeout(300);
await tabButton('Public trackers'); await whole('a-public-tracker-count-against-share');
// a cell of a real tracker opened like any cell: real counts, the trend over eight counts, the bugs on the tracker
await page.setViewportSize({ width: 1600, height: 900 });
await page.locator('select').last().selectOption({ index: 4 }); await page.waitForTimeout(300);
await page.locator('.bars').nth(1).locator('button.bar', { hasText: '3.8.0' }).click(); await page.waitForTimeout(500);
await cellPage('a cell of a real tracker with its trend');
// a contact sheet of every still
const sheet = await context.newPage();
const cells = files.map((f) => `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(out, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
await sheet.setContent(`<style>body{margin:8px;background:#222;color:#eee;font:11px sans-serif;display:grid;grid-template-columns:repeat(3,420px);gap:8px}img{width:420px}figure{margin:0}</style>${cells}`);
await sheet.screenshot({ path: path.join(out, '00-contact-sheet.png'), fullPage: true });
console.log('stills:', files.length, files.join(' '), '| errors:', errors.length ? errors.slice(0, 2) : 'none');
await browser.close();
server.close();
