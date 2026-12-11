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
const BAD = /\b(Jira|Atlassian|Forge|Rovo|GitHub|Confluence|npm|npmjs|Android|iOS|Apple|Google|Amazon|Microsoft|itch|Node\.js|PostgreSQL|Postgres|Ubuntu|Windows|MySQL|Kubernetes|Python|PHP|Ruby|Django|Debian|Redis|MongoDB|Angular|React|Rails|Laravel|Symfony|Grafana|RabbitMQ|Elasticsearch|Dockerfile|endoflife|nvmrc|left-pad|flatmap|sample|Sample|tests?|tested|fake|made up)\b/gi;
const found = new Map();
const look = async (where) => {
  const text = await page.evaluate(() => {
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll('[data-verbatim], script, style').forEach((n) => n.remove());
    const parts = [];
    const walk = (n) => { if (n.nodeType === 3) parts.push(n.nodeValue); else { if (n.getAttribute) for (const a of ['placeholder', 'title', 'aria-label']) { const v = n.getAttribute(a); if (v) parts.push(v); } n.childNodes.forEach(walk); parts.push(' '); } };
    walk(clone);
    return parts.join('');
  });
  for (const m of text.matchAll(BAD)) {
    const at = text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ');
    if (!found.has(`${where}|${m[0]}`)) found.set(`${where}|${m[0]}`, at);
  }
};
await page.goto(url);
await page.waitForTimeout(600);
const box = page.getByLabel(/Presentation view/);
let onFirst = false;
if (await box.count()) { await box.first().check(); onFirst = true; await page.waitForTimeout(200); await look('first run'); }
const load = page.getByRole('button', { name: /^Load/ });
if (await load.count()) { await load.first().click(); await page.waitForTimeout(2500); }
if (!onFirst) { const m = page.getByRole('button', { name: 'More', exact: true }); if (await m.count()) await m.click(); const s = page.getByRole('button', { name: 'Settings', exact: true }); if (await s.count()) { await s.click(); await page.getByLabel(/Presentation view/).first().check(); await page.waitForTimeout(300); } }
{ const m = page.getByRole('button', { name: 'More', exact: true }); if (await m.count()) await m.click(); }
const tabs = await page.locator('nav button').allInnerTexts();
for (const t of tabs) {
  await page.locator('nav button', { hasText: t }).first().click();
  await page.waitForTimeout(350);
  await look(t);
  const row = page.locator('td[title], .frow, tbody tr[style], .card[role=button], .chipbtn').first();
  if (await row.count()) { await row.click().catch(() => {}); await page.waitForTimeout(300); await look(`${t} (opened)`); const close = page.getByRole('button', { name: /^Close/ }).first(); if (await close.count()) await close.click().catch(() => {}); }
  await page.screenshot({ path: path.join(out, `presentation-${t.replace(/\W+/g, '-').toLowerCase()}.png`) });
}
console.log('tabs looked at:', tabs.join(', '));
console.log('words found:', found.size);
for (const [k, v] of [...found].slice(0, 25)) console.log(' ', k, '::', v);
console.log('page errors:', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
server.close();
