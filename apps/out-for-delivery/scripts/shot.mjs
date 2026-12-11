// Pictures of the screen from the picture copy (vite build --mode mock), headless: no window, no sound.
//   node apps/out-for-delivery/scripts/shot.mjs <out folder> [query ...]     e.g. "" "dark" "presentation"
// Listing size: SHOT_W=1150 SHOT_H=563 SHOT_DSF=1.6 SHOT_FULL=0 gives a 1840x900 picture of the top of the page.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../static/ui/build-mock/', import.meta.url));
const out = process.argv[2] ?? 'shots';
const queries = process.argv.length > 3 ? process.argv.slice(3) : [''];
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

const server = createServer((req, res) => {
  const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html');
  if (!existsSync(path)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
  res.end(readFileSync(path));
}).listen(0);
const port = server.address().port;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
for (const q of queries) {
  const narrow = /panel|gadget/.test(q);
  const W = Number(process.env.SHOT_W || 0), H = Number(process.env.SHOT_H || 0), DSF = Number(process.env.SHOT_DSF || 1);
  const page = await browser.newPage({ viewport: { width: W || (narrow ? 420 : 1280), height: H || (narrow ? 520 : 900) }, deviceScaleFactor: DSF });
  await page.goto(`http://localhost:${port}/index.html${q ? `?${q}` : ''}`);
  await page.waitForSelector('.card, .empty');
  if (/settings/.test(q)) await page.click('text=Settings');
  if (/fieldkey=/.test(q)) { await page.fill('input[aria-label="Project key for the field"]', q.split('fieldkey=')[1].split('&')[0]); await page.click('text=Check its screens'); await page.waitForSelector('.field-add .screens'); }
  if (/help/.test(q)) await page.click('text=Help');
  if (/track=/.test(q)) { await page.fill('input[aria-label="A public issue or pull request link"]', decodeURIComponent(q.split('track=')[1].split('&')[0])); await page.click('text=Show the route'); await page.waitForSelector('.track'); if (/presentation/.test(q)) await page.fill('input[aria-label="A public issue or pull request link"]', ''); await page.fill('input[aria-label="Work item key"]', 'OFDS-3'); }
  // refused: type a link to an issue that does not exist (GitHub answers 404) in the panel and press Track
  // firstfix: a new install: press "Track your first fix", name a work item, press "Track"
  if (/firstfix/.test(q)) { await page.click('text=Track your first fix'); await page.waitForSelector('.track'); await page.fill('input[aria-label="Work item key"]', 'KAN-12'); await page.click('form.track button:text-is("Track")'); await page.waitForTimeout(600); }
  if (/refused/.test(q) && await page.$('summary:text-is("Track another link")')) await page.click('summary:text-is("Track another link")');
  if (/refused/.test(q)) { await page.fill('input[aria-label="A public link to track on this work item"]', 'https://github.com/pydantic/pydantic/issues/99999999'); await page.click('form button:text-is("Track")'); await page.waitForSelector('[role=status]'); }
  await page.waitForTimeout(300);
  const name = join(out, `page${q ? `-${q.replace(/[^a-z0-9]+/gi, '-')}` : ''}.png`);
  await page.screenshot({ path: name, fullPage: process.env.SHOT_FULL !== '0' });
  console.log(name);
  await page.close();
}
await browser.close();
server.close();
