// Takes the Marketplace listing pictures from the page built with `vite build --mode mock` (the real check code on a
// small fake site), in a headless browser. No window opens and nothing plays.
//   node tools/listing-shots.mjs <out folder>
// highlight-N.png: 1840 x 900 (1472 x 720 at 1.25x). crop-N.png: 580 x 330.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'static', 'page', 'build-mock');
const out = path.resolve(process.argv[2] ?? 'listing');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?presentation=1`;
const base = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const shell = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = path.join(base, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ executablePath: exe, args: ['--mute-audio'] });
const errors = [];
const open = async (scale) => {
  const page = await browser.newPage({ viewport: scale > 1 ? { width: 1472, height: 720 } : { width: 920, height: 450 }, deviceScaleFactor: scale, timezoneId: 'UTC' });
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
};
const idle = (page) => page.waitForFunction(() => !document.querySelector('.busy') && ![...document.querySelectorAll('.pair-line')].some((e) => e.textContent.includes('Checking')), null, { timeout: 15000 });
// each picture: how to get there, and what to put at the top of the frame
const scenes = [
  { n: 1, query: '', go: async (p) => { await p.locator('.headline').waitFor(); }, top: '.scope', hide: '.own-site, .try-example' },
  { n: 2, query: '&own=1', go: async (p) => { await p.locator('.opened').waitFor(); await p.getByRole('button', { name: 'Try an example', exact: true }).click(); await p.locator('.tasks').getByRole('button', { name: 'Find leaking pairs in my filters', exact: true }).click(); await p.locator('.pairs li').first().waitFor(); }, top: '.traps', pad: true },
  { n: 3, query: '&guard=1', go: async (p) => { await p.locator('.headline').waitFor(); await p.getByRole('button', { name: /Saved checks/ }).click(); await p.locator('.watch.future').waitFor(); }, top: 'header' },
];
const crops = { 1: '.result', 2: '.pairs li', 3: '.watch.bad' };
for (const s of scenes) {
  for (const scale of [1.25, 1]) {
    const page = await open(scale);
    await page.goto(url + s.query);
    await s.go(page);
    await idle(page);
    await page.waitForTimeout(200);
    if (scale > 1) {
      // nothing cut at an edge: hide what sits below the subject, or end the frame at the subject's bottom
      if (s.hide) await page.addStyleTag({ content: `${s.hide} { display: none !important; }` });
      // the page ends at the pairs: room below lets the frame start at a whole box
      if (s.pad) await page.addStyleTag({ content: 'body { padding-bottom: 400px !important; }' });
      const y = s.bottom
        ? await page.locator(s.bottom).first().evaluate((e) => e.getBoundingClientRect().bottom + window.scrollY - window.innerHeight + 24)
        : await page.locator(s.top).first().evaluate((e) => e.getBoundingClientRect().top + window.scrollY - 8);
      await page.evaluate((v) => window.scrollTo(0, Math.max(0, v)), y);
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(out, `highlight-${s.n}.png`) });
    } else {
      await page.setViewportSize({ width: 920, height: 1400 });
      const b = await page.locator(crops[s.n]).first().boundingBox();
      await page.screenshot({ path: path.join(out, `crop-${s.n}.png`), clip: { x: Math.max(0, b.x - 8), y: Math.max(0, b.y - 8), width: 580, height: 330 }, fullPage: true });
    }
    await page.close();
  }
  console.log('listing', s.n, 'taken');
}
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
