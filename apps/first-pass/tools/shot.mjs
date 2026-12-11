// Takes pictures of the Custom UI built with `vite build --mode mock` (a fake backend), in a headless browser.
// No window opens and nothing plays. Usage: node tools/shot.mjs <out folder>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'static', 'desk', 'build-mock');
const out = path.resolve(process.argv[2] ?? 'shots');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const f = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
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
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: path.join(out, n), fullPage: true });
await page.goto(url);
await page.getByText('Load the starter data').waitFor();
await shot('01-first-run.png');
await page.getByText('Load the starter data').click();
await page.locator('.stamp-word', { hasText: 'DO NOT SEND' }).waitFor();
await shot('02-release-desk-red.png');
console.log('headline:', await page.locator('.stamp-line').innerText());
await page.getByRole('button', { name: 'Build check' }).click();
await page.getByText('What differs from your answers').waitFor();
await shot('03-build-check.png');
await page.getByRole('button', { name: 'Answers' }).click();
await page.getByText('Apple App Store').waitFor();
await shot('04-answers.png');
// the fix: the data form now declares ad data
await page.locator('[id="google.dataFormAds"]').selectOption('true');
await page.getByRole('button', { name: 'Build check' }).click();
await page.getByRole('button', { name: 'pocket-garden-2.4.0.ipa (with faults)' }).waitFor();
// drop the clean build: use the file input with a clean IPA made by the engine's own script
const clean = path.join(out, 'pocket-garden-2.4.0-clean.ipa');
if (fs.existsSync(clean)) await page.setInputFiles('input[type=file]', clean);
await page.getByRole('button', { name: 'Release desk' }).click();
await page.locator('.stamp-word').waitFor();
console.log('after fix:', await page.locator('.stamp-line').innerText());
await shot('05-release-desk-green.png');
await page.getByRole('button', { name: 'Rejections' }).click();
await shot('06-rejections.png');
await page.getByRole('button', { name: 'Release notes' }).click();
await shot('07-release-notes.png');
await page.getByRole('button', { name: 'Settings' }).click();
await shot('08-settings.png');
// Presentation view: plain words, and no outside name anywhere on the page
await page.getByLabel('Presentation view').check();
await page.getByRole('button', { name: 'Release desk' }).click();
await page.locator('.stamp-word').waitFor();
const pageText = await page.locator('body').innerText();
const OUTSIDE = new RegExp(String.raw`(Apple|App Store|Google|Amazon|Appstore|Fire OS|Meta|Horizon|Quest|Steam|Microsoft|Windows|itch|Atlassian|Jira|Confluence|Rovo|Forge|Android|iOS|iPhone|Firebase|Unity)|android.permission`);
console.log('presentation view outside names on the desk:', pageText.match(OUTSIDE)?.[0] ?? 'none');
await shot('10-presentation-view.png');
await page.getByRole('button', { name: 'Build check' }).click();
await page.getByRole('button', { name: 'pocket-garden-2.4.0.apk' }).click();
await page.getByText('Kits found').waitFor();
const buildText = await page.locator('body').innerText();
console.log('presentation view outside names on the build check:', buildText.match(OUTSIDE)?.[0] ?? 'none');
await page.getByRole('button', { name: 'Settings' }).click();
await page.getByLabel('Presentation view').uncheck();
await page.getByRole('button', { name: 'Remove the starter data' }).click();
await page.getByRole('button', { name: 'Yes, remove it' }).click();
await page.getByText(/^Removed /).waitFor();
console.log('removal:', await page.locator('.banner.ok').innerText());
await shot('09-removed.png');
console.log('page errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
